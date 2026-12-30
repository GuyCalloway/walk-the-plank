import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryPersistence } from './memory-persistence.js';
import type { Persistence } from './persistence.js';
import { hashState } from './replay.js';
import type { JoinOk } from './room-engine.js';
import { RoomEngine } from './room-engine.js';
import { counterGame } from './test-fixtures/counter-game.js';
import type { AnyGameDefinition } from './types.js';

const CODE = 'BCDF';
const registry = new Map<string, AnyGameDefinition>([[counterGame.meta.id, counterGame]]);

function makeEngine(persistence: Persistence, now = 0): RoomEngine {
  return new RoomEngine(CODE, persistence, registry, now);
}

async function join(
  engine: RoomEngine,
  name: string,
  now: number,
  token?: string,
): Promise<JoinOk> {
  const result = await engine.handleHello(
    { type: 'hello', roomCode: CODE, protocolVersion: 1, name, ...(token ? { token } : {}) },
    now,
  );
  if (!result.ok) throw new Error(`join failed: ${result.error.code}`);
  return result;
}

describe('RoomEngine lobby', () => {
  let store: MemoryPersistence;

  beforeEach(() => {
    store = new MemoryPersistence();
  });

  it('makes the first joiner the host and issues a token', async () => {
    const engine = makeEngine(store);
    const joined = await join(engine, 'Alice', 0);
    expect(joined.token).toBeDefined();
    const welcome = joined.outbound.find((m) => m.message.type === 'welcome');
    expect(welcome?.message).toMatchObject({ type: 'welcome', playerId: joined.playerId });
    const snapshot =
      joined.outbound[0]?.message.type === 'welcome' ? joined.outbound[0].message.snapshot : null;
    expect(snapshot?.players).toHaveLength(1);
    expect(snapshot?.players[0]).toMatchObject({ name: 'Alice', isHost: true });
  });

  it('does not make the second joiner the host, and both see each other', async () => {
    const engine = makeEngine(store);
    const alice = await join(engine, 'Alice', 0);
    const bob = await join(engine, 'Bob', 1);
    expect(bob.token).toBeDefined();
    const bobWelcome = bob.outbound.find((m) => m.message.type === 'welcome');
    const snapshot = bobWelcome?.message.type === 'welcome' ? bobWelcome.message.snapshot : null;
    expect(snapshot?.players).toHaveLength(2);
    expect(snapshot?.players.find((p) => p.id === bob.playerId)?.isHost).toBe(false);
    expect(snapshot?.players.find((p) => p.id === alice.playerId)?.isHost).toBe(true);
    // Alice should also get a `room` broadcast about Bob joining.
    const aliceNotified = bob.outbound.some((m) => m.to === alice.playerId);
    expect(aliceNotified).toBe(true);
  });

  it('rejects a hello for the wrong room code', async () => {
    const engine = makeEngine(store);
    const result = await engine.handleHello(
      { type: 'hello', roomCode: 'ZZZZ', protocolVersion: 1, name: 'Eve' },
      0,
    );
    expect(result.ok).toBe(false);
  });

  it('requires a name for a brand-new player', async () => {
    const engine = makeEngine(store);
    const result = await engine.handleHello(
      { type: 'hello', roomCode: CODE, protocolVersion: 1 },
      0,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('name_required');
  });
});

describe('RoomEngine reconnection', () => {
  it('restores the same playerId and a full snapshot when reconnecting with a token', async () => {
    const store = new MemoryPersistence();
    const engine = makeEngine(store);
    const alice = await join(engine, 'Alice', 0);

    engine.handleDisconnect(alice.playerId, 10);
    const reconnected = await join(engine, 'Alice', 20, alice.token);
    expect(reconnected.playerId).toBe(alice.playerId);
    const welcome = reconnected.outbound.find((m) => m.message.type === 'welcome');
    expect(welcome?.message).toMatchObject({ type: 'welcome', playerId: alice.playerId });
  });

  it('rejects an unknown token', async () => {
    const store = new MemoryPersistence();
    const engine = makeEngine(store);
    await join(engine, 'Alice', 0);
    const result = await engine.handleHello(
      { type: 'hello', roomCode: CODE, protocolVersion: 1, token: 'not-a-real-token' },
      5,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('invalid_token');
  });
});

describe('RoomEngine host handover', () => {
  it('passes host to the next connected seat after the grace period', async () => {
    const store = new MemoryPersistence();
    const engine = makeEngine(store);
    const alice = await join(engine, 'Alice', 0);
    const bob = await join(engine, 'Bob', 1);

    engine.handleDisconnect(alice.playerId, 1000);
    expect(engine.nextAlarmAt()).toBe(1000 + 60_000);

    const fired = engine.fireTimer('host-handover', 1000 + 60_000);
    const bobIsHost = fired.outbound.some(
      (m) =>
        m.to === bob.playerId &&
        m.message.type === 'room' &&
        m.message.snapshot.players.find((p) => p.id === bob.playerId)?.isHost === true,
    );
    expect(bobIsHost).toBe(true);
  });

  it('cancels the handover if the host reconnects first', async () => {
    const store = new MemoryPersistence();
    const engine = makeEngine(store);
    const alice = await join(engine, 'Alice', 0);
    await join(engine, 'Bob', 1);

    engine.handleDisconnect(alice.playerId, 1000);
    await join(engine, 'Alice', 1500, alice.token);

    // The timer row was deleted on reconnect, so firing it now is a no-op.
    const fired = engine.fireTimer('host-handover', 1000 + 60_000);
    expect(fired.outbound).toEqual([]);
  });

  it('is a no-op if the timer fires twice', async () => {
    const store = new MemoryPersistence();
    const engine = makeEngine(store);
    const alice = await join(engine, 'Alice', 0);
    await join(engine, 'Bob', 1);
    engine.handleDisconnect(alice.playerId, 1000);

    engine.fireTimer('host-handover', 61_000);
    const second = engine.fireTimer('host-handover', 61_000);
    expect(second.outbound).toEqual([]);
  });
});

describe('RoomEngine expiry', () => {
  it('schedules an expire timer on activity, and fireTimer signals deleteAll', async () => {
    const store = new MemoryPersistence();
    const engine = makeEngine(store);
    await join(engine, 'Alice', 0);
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    expect(engine.nextAlarmAt()).toBe(sevenDaysMs);
    const fired = engine.fireTimer('expire', sevenDaysMs);
    expect(fired.deleteAll).toBe(true);
  });
});

describe('RoomEngine chat', () => {
  it('broadcasts chat to everyone and persists it in the snapshot', async () => {
    const store = new MemoryPersistence();
    const engine = makeEngine(store);
    const alice = await join(engine, 'Alice', 0);
    const bob = await join(engine, 'Bob', 1);

    const result = engine.handleChat(alice.playerId, { type: 'chat', text: 'hello all' }, 2);
    expect(result.outbound.some((m) => m.to === bob.playerId && m.message.type === 'chat')).toBe(
      true,
    );
    expect(engine.snapshotFor(bob.playerId).chat.map((c) => c.text)).toContain('hello all');
  });

  it('rejects a blocked word without broadcasting it', async () => {
    const store = new MemoryPersistence();
    const engine = makeEngine(store);
    const alice = await join(engine, 'Alice', 0);

    const result = engine.handleChat(alice.playerId, { type: 'chat', text: 'you are a cunt' }, 2);
    expect(result.outbound).toHaveLength(1);
    expect(result.outbound[0]?.message).toMatchObject({ type: 'error', code: 'blocked' });
    expect(engine.snapshotFor(alice.playerId).chat).toHaveLength(0);
  });

  it('rate-limits after 5 messages within the window', async () => {
    const store = new MemoryPersistence();
    const engine = makeEngine(store);
    const alice = await join(engine, 'Alice', 0);

    for (let i = 0; i < 5; i++) {
      engine.handleChat(alice.playerId, { type: 'chat', text: `msg ${i}` }, 100 + i);
    }
    const sixth = engine.handleChat(alice.playerId, { type: 'chat', text: 'one too many' }, 104);
    expect(sixth.outbound[0]?.message).toMatchObject({ type: 'error', code: 'rate_limited' });
  });
});

describe('RoomEngine games', () => {
  it('only lets the host start a game', async () => {
    const store = new MemoryPersistence();
    const engine = makeEngine(store);
    const alice = await join(engine, 'Alice', 0);
    const bob = await join(engine, 'Bob', 1);

    const result = engine.handleStartGame(bob.playerId, counterGame.meta.id, 2);
    expect(result).toMatchObject({ ok: false, error: { code: 'not_host' } });

    const started = engine.handleStartGame(alice.playerId, counterGame.meta.id, 2);
    expect('outbound' in started).toBe(true);
  });

  it('rejects starting an unknown game', async () => {
    const store = new MemoryPersistence();
    const engine = makeEngine(store);
    const alice = await join(engine, 'Alice', 0);
    const result = engine.handleStartGame(alice.playerId, 'no-such-game', 1);
    expect(result).toMatchObject({ ok: false, error: { code: 'unknown_game' } });
  });

  it('routes intents through the active game and updates the snapshot view', async () => {
    const store = new MemoryPersistence();
    const engine = makeEngine(store);
    const alice = await join(engine, 'Alice', 0);
    const bob = await join(engine, 'Bob', 1);
    engine.handleStartGame(alice.playerId, counterGame.meta.id, 2);

    const result = engine.handleIntent(
      alice.playerId,
      { type: 'intent', seq: 0, body: { amount: 3 } },
      3,
    );
    expect('outbound' in result).toBe(true);
    const view = engine.snapshotFor(bob.playerId).view as { count: number; turnOf: string };
    expect(view.count).toBe(3);
    expect(view.turnOf).toBe(bob.playerId);
  });

  it('rejects an intent out of turn', async () => {
    const store = new MemoryPersistence();
    const engine = makeEngine(store);
    const alice = await join(engine, 'Alice', 0);
    const bob = await join(engine, 'Bob', 1);
    engine.handleStartGame(alice.playerId, counterGame.meta.id, 2);

    const result = engine.handleIntent(
      bob.playerId,
      { type: 'intent', seq: 0, body: { amount: 1 } },
      3,
    );
    expect(result).toMatchObject({ ok: false, error: { code: 'not_your_turn' } });
  });
});

describe('RoomEngine recovery (eviction/rebuild)', () => {
  it('reconstructs identical live state from a fresh instance over the same persistence', async () => {
    const store = new MemoryPersistence();
    const engineA = makeEngine(store, 0);
    const alice = await join(engineA, 'Alice', 0);
    const bob = await join(engineA, 'Bob', 1);
    engineA.handleStartGame(alice.playerId, counterGame.meta.id, 2);
    engineA.handleIntent(alice.playerId, { type: 'intent', seq: 0, body: { amount: 2 } }, 3);
    engineA.handleIntent(bob.playerId, { type: 'intent', seq: 1, body: { amount: 3 } }, 4);

    const liveView = engineA.snapshotFor(alice.playerId).view;

    // Simulate the Durable Object being evicted and woken: a brand-new
    // RoomEngine over the SAME persistence must rebuild identical state.
    const engineB = makeEngine(store, 5);
    const rebuiltView = engineB.snapshotFor(alice.playerId).view;

    expect(hashState(rebuiltView)).toBe(hashState(liveView));
  });
});
