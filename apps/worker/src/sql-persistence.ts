import type {
  ChatRow,
  GameEventKind,
  GameEventRow,
  Persistence,
  PlayerRow,
  RoomMeta,
  Snapshot,
  TimerRow,
} from '@walk-the-plank/engine';

/**
 * `Persistence` backed by a Durable Object's SQLite storage
 * (`ctx.storage.sql`). Mirrors `MemoryPersistence`'s semantics exactly, so
 * `RoomEngine` behaves identically whether it's under test or running in a
 * real `RoomDO`.
 */
export class SqlPersistence implements Persistence {
  constructor(private readonly sql: SqlStorage) {
    this.migrate();
  }

  private migrate(): void {
    this.sql.exec(`CREATE TABLE IF NOT EXISTS meta (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      code TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      lastActivityAt INTEGER NOT NULL,
      phase TEXT NOT NULL,
      gameId TEXT,
      seed INTEGER NOT NULL,
      rev INTEGER NOT NULL
    )`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      seat INTEGER NOT NULL,
      name TEXT NOT NULL,
      avatar TEXT NOT NULL,
      tokenHash TEXT NOT NULL,
      isHost INTEGER NOT NULL,
      connected INTEGER NOT NULL,
      lastSeen INTEGER NOT NULL
    )`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS chat (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      playerId TEXT NOT NULL,
      text TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      replyTo TEXT
    )`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS events (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL,
      actor TEXT,
      body TEXT NOT NULL,
      at INTEGER NOT NULL
    )`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS snapshot (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      gameId TEXT NOT NULL,
      rev INTEGER NOT NULL,
      state TEXT NOT NULL
    )`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS timers (
      id TEXT PRIMARY KEY,
      at INTEGER NOT NULL
    )`);
  }

  loadMeta(): RoomMeta | null {
    const row = this.sql
      .exec<{
        code: string;
        createdAt: number;
        lastActivityAt: number;
        phase: string;
        gameId: string | null;
        seed: number;
        rev: number;
      }>('SELECT code, createdAt, lastActivityAt, phase, gameId, seed, rev FROM meta WHERE id = 1')
      .toArray()[0];
    if (!row) return null;
    return {
      code: row.code,
      createdAt: row.createdAt,
      lastActivityAt: row.lastActivityAt,
      phase: row.phase as RoomMeta['phase'],
      gameId: row.gameId,
      seed: row.seed,
      rev: row.rev,
    };
  }

  saveMeta(meta: RoomMeta): void {
    this.sql.exec(
      `INSERT INTO meta (id, code, createdAt, lastActivityAt, phase, gameId, seed, rev)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         code = excluded.code, createdAt = excluded.createdAt,
         lastActivityAt = excluded.lastActivityAt, phase = excluded.phase,
         gameId = excluded.gameId, seed = excluded.seed, rev = excluded.rev`,
      meta.code,
      meta.createdAt,
      meta.lastActivityAt,
      meta.phase,
      meta.gameId,
      meta.seed,
      meta.rev,
    );
  }

  loadPlayers(): PlayerRow[] {
    const rows = this.sql
      .exec<{
        id: string;
        seat: number;
        name: string;
        avatar: string;
        tokenHash: string;
        isHost: number;
        connected: number;
        lastSeen: number;
      }>('SELECT * FROM players ORDER BY seat ASC')
      .toArray();
    return rows.map((r) => ({
      id: r.id,
      seat: r.seat,
      name: r.name,
      avatar: r.avatar,
      tokenHash: r.tokenHash,
      isHost: r.isHost === 1,
      connected: r.connected === 1,
      lastSeen: r.lastSeen,
    }));
  }

  savePlayer(row: PlayerRow): void {
    this.sql.exec(
      `INSERT INTO players (id, seat, name, avatar, tokenHash, isHost, connected, lastSeen)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         seat = excluded.seat, name = excluded.name, avatar = excluded.avatar,
         tokenHash = excluded.tokenHash, isHost = excluded.isHost,
         connected = excluded.connected, lastSeen = excluded.lastSeen`,
      row.id,
      row.seat,
      row.name,
      row.avatar,
      row.tokenHash,
      row.isHost ? 1 : 0,
      row.connected ? 1 : 0,
      row.lastSeen,
    );
  }

  loadChat(limit: number): ChatRow[] {
    const rows = this.sql
      .exec<{
        id: number;
        playerId: string;
        text: string;
        createdAt: number;
        replyTo: string | null;
      }>('SELECT * FROM chat ORDER BY id DESC LIMIT ?', limit)
      .toArray();
    return rows.reverse().map((r) => ({
      id: r.id,
      playerId: r.playerId,
      text: r.text,
      createdAt: r.createdAt,
      ...(r.replyTo !== null ? { replyTo: r.replyTo } : {}),
    }));
  }

  appendChat(row: Omit<ChatRow, 'id'>): ChatRow {
    this.sql.exec(
      'INSERT INTO chat (playerId, text, createdAt, replyTo) VALUES (?, ?, ?, ?)',
      row.playerId,
      row.text,
      row.createdAt,
      row.replyTo ?? null,
    );
    const id = this.sql.exec<{ id: number }>('SELECT last_insert_rowid() AS id').one().id;
    return { ...row, id };
  }

  loadEvents(): GameEventRow[] {
    const rows = this.sql
      .exec<{ seq: number; kind: string; actor: string | null; body: string; at: number }>(
        'SELECT * FROM events ORDER BY seq ASC',
      )
      .toArray();
    return rows.map((r) => ({
      seq: r.seq,
      kind: r.kind as GameEventKind,
      body: JSON.parse(r.body) as unknown,
      at: r.at,
      ...(r.actor !== null ? { actor: r.actor } : {}),
    }));
  }

  appendEvent(row: Omit<GameEventRow, 'seq'>): GameEventRow {
    this.sql.exec(
      'INSERT INTO events (kind, actor, body, at) VALUES (?, ?, ?, ?)',
      row.kind,
      row.actor ?? null,
      JSON.stringify(row.body),
      row.at,
    );
    const seq = this.sql.exec<{ seq: number }>('SELECT last_insert_rowid() AS seq').one().seq;
    return { ...row, seq };
  }

  loadSnapshot(): Snapshot | null {
    const row = this.sql
      .exec<{ gameId: string; rev: number; state: string }>('SELECT * FROM snapshot WHERE id = 1')
      .toArray()[0];
    if (!row) return null;
    return { gameId: row.gameId, rev: row.rev, state: JSON.parse(row.state) as unknown };
  }

  saveSnapshot(snapshot: Snapshot): void {
    this.sql.exec(
      `INSERT INTO snapshot (id, gameId, rev, state) VALUES (1, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         gameId = excluded.gameId, rev = excluded.rev, state = excluded.state`,
      snapshot.gameId,
      snapshot.rev,
      JSON.stringify(snapshot.state),
    );
  }

  clearGameState(): void {
    this.sql.exec('DELETE FROM events');
    this.sql.exec('DELETE FROM snapshot');
  }

  loadTimers(): TimerRow[] {
    return this.sql.exec<{ id: string; at: number }>('SELECT * FROM timers').toArray();
  }

  upsertTimer(row: TimerRow): void {
    this.sql.exec(
      `INSERT INTO timers (id, at) VALUES (?, ?)
       ON CONFLICT(id) DO UPDATE SET at = excluded.at`,
      row.id,
      row.at,
    );
  }

  deleteTimer(id: string): void {
    this.sql.exec('DELETE FROM timers WHERE id = ?', id);
  }
}
