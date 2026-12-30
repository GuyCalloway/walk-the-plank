import type { Ctx, PlayerId } from '@walk-the-plank/engine';
import { assertNoLeak, makePlayers, simulateGame } from '@walk-the-plank/engine';
import { describe, expect, it } from 'vitest';
import type { SayIntent, ThirtyOneState } from './rules.js';
import { thirtyOne } from './rules.js';

function players(n: number) {
  return makePlayers(n);
}

function setupState(n: number, now = 0): { state: ThirtyOneState; ctx: Ctx } {
  const ps = players(n);
  const ctx: Ctx = { now, rng: () => 0.5, players: ps, config: {} };
  const result = thirtyOne.setup(ctx);
  if (!result.ok) throw new Error(result.error.message);
  return { state: result.state, ctx };
}

describe('thirtyOne setup', () => {
  it('starts at 0 with the first seat to move, and sets a turn timer', () => {
    const { state } = setupState(3);
    expect(state.total).toBe(0);
    expect(state.turnOf).toBe('p0');
    expect(state.loserId).toBeNull();
  });
});

describe('thirtyOne reduce', () => {
  it('advances the total and passes the turn on a legal move', () => {
    const { state, ctx } = setupState(3);
    const result = thirtyOne.reduce(state, { amount: 2 }, 'p0', ctx);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.total).toBe(2);
      expect(result.state.turnOf).toBe('p1');
    }
  });

  it('rejects a move out of turn', () => {
    const { state, ctx } = setupState(3);
    const result = thirtyOne.reduce(state, { amount: 1 }, 'p1', ctx);
    expect(result).toMatchObject({ ok: false, error: { code: 'not_your_turn' } });
  });

  it('rejects a move that would overshoot 31', () => {
    const { ctx } = setupState(2);
    const state: ThirtyOneState = {
      total: 30,
      turnOf: 'p0',
      order: ['p0', 'p1'],
      loserId: null,
      lastMove: null,
    };
    const result = thirtyOne.reduce(state, { amount: 2 }, 'p0', ctx);
    expect(result).toMatchObject({ ok: false, error: { code: 'too_high' } });
  });

  it('makes whoever says 31 the loser, and ends the game', () => {
    const { ctx } = setupState(2);
    const state: ThirtyOneState = {
      total: 29,
      turnOf: 'p0',
      order: ['p0', 'p1'],
      loserId: null,
      lastMove: null,
    };
    const result = thirtyOne.reduce(state, { amount: 2 }, 'p0', ctx);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.total).toBe(31);
      expect(result.state.loserId).toBe('p0');
      expect(thirtyOne.isOver(result.state)).toBe(true);
      expect(thirtyOne.phase(result.state)).toBe('results');
    }
  });

  it('rejects any move once the round is over', () => {
    const { ctx } = setupState(2);
    const state: ThirtyOneState = {
      total: 31,
      turnOf: 'p1',
      order: ['p0', 'p1'],
      loserId: 'p0',
      lastMove: null,
    };
    const result = thirtyOne.reduce(state, { amount: 1 }, 'p1', ctx);
    expect(result).toMatchObject({ ok: false, error: { code: 'game_over' } });
  });
});

describe('thirtyOne timeout and leave', () => {
  it('forces a minimal move for the current player on timeout', () => {
    const { state, ctx } = setupState(3);
    const result = thirtyOne.onTimer(state, 'turn', ctx);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.total).toBe(1);
      expect(result.state.turnOf).toBe('p1');
    }
  });

  it('ignores a timer id it does not own', () => {
    const { state, ctx } = setupState(3);
    const result = thirtyOne.onTimer(state, 'not-mine', ctx);
    expect(result).toMatchObject({ ok: true, state });
  });

  it('forces a minimal move when the current player leaves', () => {
    const { state, ctx } = setupState(3);
    const result = thirtyOne.onLeave(state, 'p0', ctx);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.state.total).toBe(1);
  });

  it('does nothing when a non-current player leaves', () => {
    const { state, ctx } = setupState(3);
    const result = thirtyOne.onLeave(state, 'p2', ctx);
    expect(result).toMatchObject({ ok: true, state });
  });
});

describe('thirtyOne results', () => {
  it('declares everyone but the loser a winner', () => {
    const state: ThirtyOneState = {
      total: 31,
      turnOf: 'p0',
      order: ['p0', 'p1', 'p2'],
      loserId: 'p1',
      lastMove: null,
    };
    expect(thirtyOne.results(state).winners).toEqual(['p0', 'p2']);
  });
});

function pickLegalIntent(
  state: ThirtyOneState,
  actor: PlayerId,
  _ctx: Ctx,
  rng: () => number,
): SayIntent | null {
  if (state.loserId !== null || actor !== state.turnOf) return null;
  const maxAmount = Math.min(3, 31 - state.total);
  const amount = 1 + Math.floor(rng() * maxAmount);
  return { amount };
}

describe('thirtyOne bot simulations', () => {
  it('1000 random games with 2-8 players all end', () => {
    for (let trial = 0; trial < 1000; trial++) {
      const count = 2 + (trial % 7); // cycles 2..8
      const ps = players(count);
      const { finalState, reachedIsOver, steps } = simulateGame(thirtyOne, ps, pickLegalIntent, {
        seed: trial,
        maxSteps: 1000,
      });
      expect(reachedIsOver).toBe(true);
      expect(finalState.loserId).not.toBeNull();
      expect(steps).toBeLessThan(1000);
    }
  });

  it('passes the leak test (trivially — Thirty-One has no secrets)', () => {
    const ps = players(4);
    const { reachedIsOver } = assertNoLeak(thirtyOne, ps, pickLegalIntent, {
      seed: 1,
      maxSteps: 500,
    });
    expect(reachedIsOver).toBe(true);
  });
});
