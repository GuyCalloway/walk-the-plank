import type { ChatIn, Hello, Intent, RoomSnapshot, ServerMessage } from '@walk-the-plank/protocol';
import { containsBlockedWord } from './blocklist.js';
import type {
  GameEventKind,
  GameEventRow,
  Persistence,
  PlayerRow,
  RoomMeta,
} from './persistence.js';
import { createSeededRng, seedFromString } from './rng.js';
import type { AnyGameDefinition, Ctx, Effect, PlayerId, PlayerInfo, Verdict } from './types.js';

export interface OutboundMessage {
  to: 'all' | PlayerId;
  message: ServerMessage;
}

export interface JoinOk {
  ok: true;
  playerId: PlayerId;
  token?: string;
  outbound: OutboundMessage[];
}
export interface JoinErr {
  ok: false;
  error: { code: string; message: string };
}
export type JoinResult = JoinOk | JoinErr;

export interface ActionResult {
  outbound: OutboundMessage[];
  /** Set when the room has expired and its Durable Object should delete all storage. */
  deleteAll?: boolean;
}

const HOST_HANDOVER_MS = 60_000;
const EXPIRE_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
const SNAPSHOT_EVERY = 50;
const CHAT_RATE_LIMIT_COUNT = 5;
const CHAT_RATE_LIMIT_WINDOW_MS = 5000;
const CHAT_HISTORY = 50;

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Orchestrates one room: the lobby, host handover, chat, and (once a game
 * starts) routing intents and timers through the active `GameDefinition`.
 * Pure w.r.t. I/O — everything durable goes through `Persistence`, and
 * nothing here touches a WebSocket directly, so it's unit-testable without
 * a Workers runtime. `apps/worker`'s `RoomDO` is the thin adapter that wires
 * real storage and sockets into this.
 */
export class RoomEngine {
  private meta: RoomMeta;
  private liveState: unknown;
  private rng: () => number;
  private chatTimestamps = new Map<PlayerId, number[]>();

  constructor(
    private readonly code: string,
    private readonly persistence: Persistence,
    private readonly registry: ReadonlyMap<string, AnyGameDefinition>,
    now: number,
  ) {
    const existing = persistence.loadMeta();
    this.meta = existing ?? {
      code,
      createdAt: now,
      lastActivityAt: now,
      phase: 'lobby',
      gameId: null,
      seed: seedFromString(code),
      rev: 0,
    };
    if (!existing) {
      this.persistence.saveMeta(this.meta);
    }
    this.rng = createSeededRng(this.meta.seed);
    this.liveState = this.rebuildLiveState();
  }

  private rebuildLiveState(): unknown {
    if (this.meta.phase !== 'game' || !this.meta.gameId) return undefined;
    const def = this.registry.get(this.meta.gameId);
    if (!def) return undefined;
    const snapshot = this.persistence.loadSnapshot();
    const events = this.persistence.loadEvents();
    let state: unknown = snapshot?.state;
    const sinceRev = snapshot?.rev ?? 0;
    const toReplay = events.filter((e) => e.seq > sinceRev);
    if (state === undefined) {
      const setupResult = def.setup(this.buildCtx());
      if (!setupResult.ok) return undefined;
      state = setupResult.state;
    }
    for (const event of toReplay) {
      state = this.applyEvent(def, state, event);
    }
    return state;
  }

  private buildCtx(now = this.meta.lastActivityAt): Ctx {
    const players: PlayerInfo[] = this.persistence
      .loadPlayers()
      .sort((a, b) => a.seat - b.seat)
      .map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        seat: p.seat,
        connected: p.connected,
      }));
    const def = this.meta.gameId ? this.registry.get(this.meta.gameId) : undefined;
    return { now, rng: this.rng, players, config: def?.meta.defaultConfig ?? {} };
  }

  private applyEvent(def: AnyGameDefinition, state: unknown, event: GameEventRow): unknown {
    const ctx = this.buildCtx(event.at);
    let result: ReturnType<AnyGameDefinition['reduce']>;
    switch (event.kind) {
      case 'intent':
        result = def.reduce(state, event.body, event.actor as PlayerId, ctx);
        break;
      case 'timer':
        result = def.onTimer(state, event.body as string, ctx);
        break;
      case 'leave':
        result = def.onLeave(state, event.actor as PlayerId, ctx);
        break;
      case 'verdict': {
        const { itemId, verdict } = event.body as { itemId: string; verdict: Verdict };
        result = def.onVerdict(state, itemId, verdict, ctx);
        break;
      }
    }
    if (!result.ok) return state;
    this.runEffects(def, result.effects, ctx);
    return result.state;
  }

  private runEffects(_def: AnyGameDefinition, effects: Effect[], ctx: Ctx): void {
    for (const effect of effects) {
      if (effect.kind === 'timer.set') {
        this.persistence.upsertTimer({ id: effect.id, at: effect.at });
      } else if (effect.kind === 'timer.clear') {
        this.persistence.deleteTimer(effect.id);
      } else if (effect.kind === 'moderate') {
        // No moderation worker until M6 — auto-pass, so play isn't blocked.
        this.recordAndApply(
          'verdict',
          undefined,
          { itemId: effect.itemId, verdict: 'pass' },
          ctx.now,
        );
      }
      // 'notify' (push, M9) and 'event' (analytics) have no local effect yet.
    }
  }

  private persistEvent(
    kind: GameEventKind,
    actor: PlayerId | undefined,
    body: unknown,
    at: number,
  ): GameEventRow {
    const row = this.persistence.appendEvent({
      kind,
      body,
      at,
      ...(actor !== undefined ? { actor } : {}),
    });
    return row;
  }

  private recordAndApply(
    kind: GameEventKind,
    actor: PlayerId | undefined,
    body: unknown,
    at: number,
  ): void {
    if (!this.meta.gameId) return;
    const def = this.registry.get(this.meta.gameId);
    if (!def) return;
    const row = this.persistEvent(kind, actor, body, at);
    this.liveState = this.applyEvent(def, this.liveState, row);
    if (row.seq % SNAPSHOT_EVERY === 0) {
      this.persistence.saveSnapshot({
        gameId: this.meta.gameId,
        rev: row.seq,
        state: this.liveState,
      });
    }
  }

  private touch(now: number): void {
    this.meta.lastActivityAt = now;
    this.persistence.saveMeta(this.meta);
    this.persistence.upsertTimer({ id: 'expire', at: now + EXPIRE_AFTER_MS });
  }

  private bumpRev(): number {
    this.meta.rev += 1;
    this.persistence.saveMeta(this.meta);
    return this.meta.rev;
  }

  private broadcastRoom(): OutboundMessage[] {
    this.bumpRev();
    const players = this.persistence.loadPlayers();
    return players.map((p) => ({
      to: p.id,
      message: { type: 'room', snapshot: this.snapshotFor(p.id) },
    }));
  }

  snapshotFor(playerId: PlayerId): RoomSnapshot {
    const players = this.persistence
      .loadPlayers()
      .sort((a, b) => a.seat - b.seat)
      .map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        seat: p.seat,
        isHost: p.isHost,
        connected: p.connected,
      }));
    const def = this.meta.gameId ? this.registry.get(this.meta.gameId) : undefined;
    const view = def ? def.view(this.liveState, playerId) : null;
    return {
      rev: this.meta.rev,
      phase: this.meta.phase,
      gameId: this.meta.gameId,
      players,
      chat: this.persistence.loadChat(CHAT_HISTORY),
      view,
    };
  }

  async handleHello(hello: Hello, now: number): Promise<JoinResult> {
    if (hello.roomCode !== this.code) {
      return {
        ok: false,
        error: { code: 'wrong_room', message: 'This link is for a different room.' },
      };
    }
    this.touch(now);

    if (hello.token) {
      const tokenHash = await sha256Hex(hello.token);
      const existing = this.persistence.loadPlayers().find((p) => p.tokenHash === tokenHash);
      if (!existing) {
        return {
          ok: false,
          error: { code: 'invalid_token', message: 'Could not restore your seat.' },
        };
      }
      existing.connected = true;
      existing.lastSeen = now;
      this.persistence.savePlayer(existing);
      if (existing.isHost) {
        this.persistence.deleteTimer('host-handover');
      }
      const outbound = this.broadcastRoom();
      return {
        ok: true,
        playerId: existing.id,
        outbound: [
          {
            to: existing.id,
            message: {
              type: 'welcome',
              playerId: existing.id,
              snapshot: this.snapshotFor(existing.id),
            },
          },
          ...outbound.filter((m) => m.to !== existing.id),
        ],
      };
    }

    if (!hello.name) {
      return {
        ok: false,
        error: { code: 'name_required', message: 'A name is required to join.' },
      };
    }
    const players = this.persistence.loadPlayers();
    const token = randomToken();
    const tokenHash = await sha256Hex(token);
    const playerId = crypto.randomUUID();
    const isHost = players.length === 0;
    const row: PlayerRow = {
      id: playerId,
      seat: players.length,
      name: hello.name,
      avatar: hello.avatar ?? 'default',
      tokenHash,
      isHost,
      connected: true,
      lastSeen: now,
    };
    this.persistence.savePlayer(row);
    const outbound = this.broadcastRoom();
    return {
      ok: true,
      playerId,
      token,
      outbound: [
        {
          to: playerId,
          message: { type: 'welcome', playerId, token, snapshot: this.snapshotFor(playerId) },
        },
        ...outbound.filter((m) => m.to !== playerId),
      ],
    };
  }

  handleDisconnect(playerId: PlayerId, now: number): ActionResult {
    const player = this.persistence.loadPlayers().find((p) => p.id === playerId);
    if (!player) return { outbound: [] };
    player.connected = false;
    this.persistence.savePlayer(player);
    if (player.isHost) {
      this.persistence.upsertTimer({ id: 'host-handover', at: now + HOST_HANDOVER_MS });
    }
    if (this.meta.gameId) {
      this.recordAndApply('leave', playerId, undefined, now);
    }
    return { outbound: this.broadcastRoom() };
  }

  handleChat(playerId: PlayerId, chat: ChatIn, now: number): ActionResult {
    this.touch(now);
    const timestamps = (this.chatTimestamps.get(playerId) ?? []).filter(
      (t) => now - t < CHAT_RATE_LIMIT_WINDOW_MS,
    );
    if (timestamps.length >= CHAT_RATE_LIMIT_COUNT) {
      return {
        outbound: [
          {
            to: playerId,
            message: { type: 'error', code: 'rate_limited', message: 'Slow down a little.' },
          },
        ],
      };
    }
    timestamps.push(now);
    this.chatTimestamps.set(playerId, timestamps);

    if (containsBlockedWord(chat.text)) {
      return {
        outbound: [
          {
            to: playerId,
            message: { type: 'error', code: 'blocked', message: 'Message removed.' },
          },
        ],
      };
    }
    const row = this.persistence.appendChat({
      playerId,
      text: chat.text,
      createdAt: now,
      ...(chat.replyTo !== undefined ? { replyTo: chat.replyTo } : {}),
    });
    const players = this.persistence.loadPlayers();
    return {
      outbound: players.map((p) => ({ to: p.id, message: { type: 'chat', message: row } })),
    };
  }

  handleStartGame(playerId: PlayerId, gameId: string, now: number): ActionResult | JoinErr {
    const host = this.persistence.loadPlayers().find((p) => p.isHost);
    if (!host || host.id !== playerId) {
      return { ok: false, error: { code: 'not_host', message: 'Only the host can start a game.' } };
    }
    const def = this.registry.get(gameId);
    if (!def) {
      return { ok: false, error: { code: 'unknown_game', message: `No game "${gameId}".` } };
    }
    this.persistence.clearGameState();
    this.meta.phase = 'game';
    this.meta.gameId = gameId;
    this.persistence.saveMeta(this.meta);
    const ctx = this.buildCtx(now);
    const setupResult = def.setup(ctx);
    if (!setupResult.ok) {
      return { ok: false, error: setupResult.error };
    }
    this.liveState = setupResult.state;
    this.persistence.saveSnapshot({ gameId, rev: 0, state: this.liveState });
    this.runEffects(def, setupResult.effects, ctx);
    this.touch(now);
    return { outbound: this.broadcastRoom() };
  }

  handleIntent(playerId: PlayerId, intent: Intent, now: number): ActionResult | JoinErr {
    this.touch(now);
    if (!this.meta.gameId) {
      return { ok: false, error: { code: 'no_game', message: 'No game is running.' } };
    }
    const def = this.registry.get(this.meta.gameId);
    if (!def) {
      return {
        ok: false,
        error: { code: 'unknown_game', message: 'The active game is not registered.' },
      };
    }
    const parsed = def.intentSchema.safeParse(intent.body);
    if (!parsed.success) {
      return { ok: false, error: { code: 'bad_intent', message: parsed.error.message } };
    }
    const ctx = this.buildCtx(now);
    const result = def.reduce(this.liveState, parsed.data, playerId, ctx);
    if (!result.ok) {
      return { ok: false, error: result.error };
    }
    const row = this.persistEvent('intent', playerId, parsed.data, now);
    this.liveState = result.state;
    this.runEffects(def, result.effects, ctx);
    if (row.seq % SNAPSHOT_EVERY === 0) {
      this.persistence.saveSnapshot({
        gameId: this.meta.gameId,
        rev: row.seq,
        state: this.liveState,
      });
    }
    return { outbound: this.broadcastRoom() };
  }

  nextAlarmAt(): number | null {
    const timers = this.persistence.loadTimers();
    if (timers.length === 0) return null;
    return Math.min(...timers.map((t) => t.at));
  }

  fireTimer(id: string, now: number): ActionResult {
    const timers = this.persistence.loadTimers();
    const row = timers.find((t) => t.id === id);
    if (!row) return { outbound: [] }; // already handled — alarms fire at-least-once
    this.persistence.deleteTimer(id);

    if (id === 'expire') {
      return { outbound: [], deleteAll: true };
    }
    if (id === 'host-handover') {
      return { outbound: this.handoverHost(now) };
    }
    if (!this.meta.gameId) return { outbound: [] };
    this.recordAndApply('timer', undefined, id, now);
    return { outbound: this.broadcastRoom() };
  }

  private handoverHost(now: number): OutboundMessage[] {
    const players = this.persistence.loadPlayers().sort((a, b) => a.seat - b.seat);
    const host = players.find((p) => p.isHost);
    if (!host || host.connected) return []; // reconnected before the timer fired
    const next = players.find((p) => p.connected && p.id !== host.id);
    if (!next) return [];
    host.isHost = false;
    next.isHost = true;
    this.persistence.savePlayer(host);
    this.persistence.savePlayer(next);
    void now;
    return this.broadcastRoom();
  }
}
