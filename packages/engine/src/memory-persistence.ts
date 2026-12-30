import type {
  ChatRow,
  GameEventRow,
  Persistence,
  PlayerRow,
  RoomMeta,
  Snapshot,
  TimerRow,
} from './persistence.js';

/** An in-memory `Persistence`, for testing `RoomEngine` without a Workers runtime. */
export class MemoryPersistence implements Persistence {
  private meta: RoomMeta | null = null;
  private players = new Map<string, PlayerRow>();
  private chat: ChatRow[] = [];
  private nextChatId = 1;
  private events: GameEventRow[] = [];
  private nextSeq = 1;
  private snapshot: Snapshot | null = null;
  private timers = new Map<string, TimerRow>();

  loadMeta(): RoomMeta | null {
    return this.meta;
  }

  saveMeta(meta: RoomMeta): void {
    this.meta = meta;
  }

  loadPlayers(): PlayerRow[] {
    return [...this.players.values()].sort((a, b) => a.seat - b.seat);
  }

  savePlayer(row: PlayerRow): void {
    this.players.set(row.id, row);
  }

  loadChat(limit: number): ChatRow[] {
    return this.chat.slice(-limit);
  }

  appendChat(row: Omit<ChatRow, 'id'>): ChatRow {
    const full = { ...row, id: this.nextChatId++ };
    this.chat.push(full);
    return full;
  }

  loadEvents(): GameEventRow[] {
    return [...this.events];
  }

  appendEvent(row: Omit<GameEventRow, 'seq'>): GameEventRow {
    const full = { ...row, seq: this.nextSeq++ };
    this.events.push(full);
    return full;
  }

  loadSnapshot(): Snapshot | null {
    return this.snapshot;
  }

  saveSnapshot(snapshot: Snapshot): void {
    this.snapshot = snapshot;
  }

  clearGameState(): void {
    this.events = [];
    this.nextSeq = 1;
    this.snapshot = null;
  }

  loadTimers(): TimerRow[] {
    return [...this.timers.values()];
  }

  upsertTimer(row: TimerRow): void {
    this.timers.set(row.id, row);
  }

  deleteTimer(id: string): void {
    this.timers.delete(id);
  }
}
