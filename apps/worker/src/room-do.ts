import { DurableObject } from 'cloudflare:workers';
import type { ActionResult, JoinErr, OutboundMessage } from '@walk-the-plank/engine';
import { RoomEngine } from '@walk-the-plank/engine';
import { thirtyOne } from '@walk-the-plank/game-thirty-one';
import { ClientMessageSchema } from '@walk-the-plank/protocol';
import type { Env } from './index.js';
import { SqlPersistence } from './sql-persistence.js';

const registry = new Map([[thirtyOne.meta.id, thirtyOne]]);

/**
 * A socket that never completes `hello` is closed after this long. Enforced
 * with a plain `setTimeout`, not a Durable Object alarm — the single alarm
 * slot is reserved for `RoomEngine`'s unified timer queue (host handover,
 * room expiry, per-game timers). A known gap: if the object hibernates
 * before this fires, the timeout is lost along with the JS timer. Acceptable
 * for the local MVP; revisit if it matters once this runs on real traffic.
 */
const HELLO_TIMEOUT_MS = 5000;

interface SocketAttachment {
  playerId?: string;
}

function readAttachment(ws: WebSocket): SocketAttachment {
  return (ws.deserializeAttachment() as SocketAttachment | null) ?? {};
}

/**
 * The Durable Object that owns one room. A thin adapter: all the actual
 * lobby/chat/game logic lives in `RoomEngine` (`@walk-the-plank/engine`),
 * tested without a Workers runtime. This class only wires that engine to
 * real SQLite storage and the WebSocket Hibernation API.
 */
export class RoomDO extends DurableObject<Env> {
  private engine: RoomEngine | undefined;
  private persistence: SqlPersistence | undefined;
  private code: string | undefined;

  private async getCode(): Promise<string> {
    if (this.code) return this.code;
    const stored = await this.ctx.storage.get<string>('roomCode');
    if (!stored) {
      throw new Error('Room code unknown — the request did not carry ?code=.');
    }
    this.code = stored;
    return stored;
  }

  private async getEngine(): Promise<RoomEngine> {
    if (!this.engine) {
      const code = await this.getCode();
      this.persistence = new SqlPersistence(this.ctx.storage.sql);
      this.engine = new RoomEngine(code, this.persistence, registry, Date.now());
    }
    return this.engine;
  }

  private async scheduleAlarm(): Promise<void> {
    const at = this.engine?.nextAlarmAt() ?? null;
    if (at === null) {
      await this.ctx.storage.deleteAlarm();
    } else {
      await this.ctx.storage.setAlarm(at);
    }
  }

  private broadcast(outbound: OutboundMessage[]): void {
    if (outbound.length === 0) return;
    const sockets = this.ctx.getWebSockets();
    for (const entry of outbound) {
      for (const ws of sockets) {
        const { playerId } = readAttachment(ws);
        if (entry.to === 'all' || playerId === entry.to) {
          ws.send(JSON.stringify(entry.message));
        }
      }
    }
  }

  private sendError(ws: WebSocket, code: string, message: string, seq?: number): void {
    ws.send(
      JSON.stringify({ type: 'error', code, message, ...(seq !== undefined ? { seq } : {}) }),
    );
  }

  /**
   * Called once by `POST /api/rooms` right after it picks a random 4-letter
   * code, via the Worker's `env.ROOM.getByName(code).createRoom(code)`.
   * Returns `{ ok: false }` if this DO already has a (different, or the
   * same but already-created) room, so the Worker can retry with a new
   * code — the actual collision check PLAN.md calls for.
   */
  async createRoom(code: string): Promise<{ ok: boolean }> {
    const existingCode = await this.ctx.storage.get<string>('roomCode');
    if (existingCode && existingCode !== code) return { ok: false };
    const persistence = new SqlPersistence(this.ctx.storage.sql);
    if (persistence.loadMeta()) return { ok: false };
    await this.ctx.storage.put('roomCode', code);
    this.code = code;
    return { ok: true };
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const codeParam = url.searchParams.get('code');
    if (codeParam && !(await this.ctx.storage.get('roomCode'))) {
      await this.ctx.storage.put('roomCode', codeParam);
    }
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected a WebSocket upgrade.', { status: 400 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({} satisfies SocketAttachment);
    setTimeout(() => {
      const { playerId } = readAttachment(server);
      if (!playerId) {
        server.close(4000, 'No hello received in time.');
      }
    }, HELLO_TIMEOUT_MS);

    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(message);
    } catch {
      this.sendError(ws, 'bad_json', 'Message was not valid JSON.');
      return;
    }
    const result = ClientMessageSchema.safeParse(parsed);
    if (!result.success) {
      this.sendError(ws, 'bad_message', result.error.message);
      return;
    }
    const msg = result.data;
    const now = Date.now();
    const engine = await this.getEngine();

    if (msg.type === 'hello') {
      const joined = await engine.handleHello(msg, now);
      if (!joined.ok) {
        this.sendError(ws, joined.error.code, joined.error.message);
        return;
      }
      ws.serializeAttachment({ playerId: joined.playerId } satisfies SocketAttachment);
      this.broadcast(joined.outbound);
      await this.scheduleAlarm();
      return;
    }

    const { playerId } = readAttachment(ws);
    if (!playerId) {
      this.sendError(ws, 'hello_required', 'Send hello before anything else.');
      return;
    }

    if (msg.type === 'ping') {
      ws.send(JSON.stringify({ type: 'room', snapshot: engine.snapshotFor(playerId) }));
      return;
    }

    if (msg.type === 'chat') {
      const chatResult = engine.handleChat(playerId, msg, now);
      this.broadcast(chatResult.outbound);
      return;
    }

    if (msg.type === 'startGame') {
      const startResult = engine.handleStartGame(playerId, msg.gameId, now);
      if (!(await this.applyActionOrError(ws, startResult))) return;
      await this.scheduleAlarm();
      return;
    }

    if (msg.type === 'intent') {
      const intentResult = engine.handleIntent(playerId, msg, now);
      if (!(await this.applyActionOrError(ws, intentResult, msg.seq))) return;
      await this.scheduleAlarm();
      return;
    }
  }

  /** Broadcasts on success, sends an `error` and returns false on failure. */
  private async applyActionOrError(
    ws: WebSocket,
    result: ActionResult | JoinErr,
    seq?: number,
  ): Promise<boolean> {
    if ('ok' in result && !result.ok) {
      this.sendError(ws, result.error.code, result.error.message, seq);
      return false;
    }
    this.broadcast((result as ActionResult).outbound);
    return true;
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    const { playerId } = readAttachment(ws);
    if (!playerId) return;
    const engine = await this.getEngine();
    const result = engine.handleDisconnect(playerId, Date.now());
    this.broadcast(result.outbound);
    await this.scheduleAlarm();
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  override async alarm(): Promise<void> {
    const engine = await this.getEngine();
    const persistence = this.persistence;
    if (!persistence) return;
    const now = Date.now();
    const due = persistence.loadTimers().filter((t) => t.at <= now);
    for (const timer of due) {
      const result = engine.fireTimer(timer.id, now);
      if (result.deleteAll) {
        await this.ctx.storage.deleteAll();
        return;
      }
      this.broadcast(result.outbound);
    }
    await this.scheduleAlarm();
  }
}
