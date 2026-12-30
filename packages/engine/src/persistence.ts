import type { PlayerId } from './types.js';

export interface PlayerRow {
  id: PlayerId;
  seat: number;
  name: string;
  avatar: string;
  tokenHash: string;
  isHost: boolean;
  connected: boolean;
  lastSeen: number;
}

export interface ChatRow {
  id: number;
  playerId: PlayerId;
  text: string;
  createdAt: number;
  replyTo?: string;
}

export type GameEventKind = 'intent' | 'timer' | 'leave' | 'verdict';

export interface GameEventRow {
  seq: number;
  kind: GameEventKind;
  actor?: PlayerId;
  body: unknown;
  at: number;
}

export interface RoomMeta {
  code: string;
  createdAt: number;
  lastActivityAt: number;
  phase: 'lobby' | 'game';
  gameId: string | null;
  seed: number;
  rev: number;
}

export interface TimerRow {
  id: string;
  at: number;
}

export interface Snapshot {
  gameId: string;
  rev: number;
  state: unknown;
}

/**
 * What `RoomEngine` needs to persist. `apps/worker`'s `RoomDO` implements
 * this over `ctx.storage.sql`; tests use the in-memory fake in
 * `memory-persistence.ts`, so engine logic is tested without a Workers
 * runtime.
 */
export interface Persistence {
  loadMeta(): RoomMeta | null;
  saveMeta(meta: RoomMeta): void;
  loadPlayers(): PlayerRow[];
  savePlayer(row: PlayerRow): void;
  loadChat(limit: number): ChatRow[];
  appendChat(row: Omit<ChatRow, 'id'>): ChatRow;
  loadEvents(): GameEventRow[];
  appendEvent(row: Omit<GameEventRow, 'seq'>): GameEventRow;
  loadSnapshot(): Snapshot | null;
  saveSnapshot(snapshot: Snapshot): void;
  /** Starting a new game resets the event log and snapshot. */
  clearGameState(): void;
  loadTimers(): TimerRow[];
  upsertTimer(row: TimerRow): void;
  deleteTimer(id: string): void;
}
