import type { Effect, GameDefinition, PlayerId, Result } from '@walk-the-plank/engine';
import { z } from 'zod';

/**
 * Thirty-One: players take turns saying 1-3 consecutive numbers counting
 * up from the last total; whoever is forced to say 31 loses. The engine
 * test game for M2 — chosen because its rules are trivial, so it exercises
 * turns, timers and replay without any secrets or drawing.
 */
export interface ThirtyOneState {
  total: number;
  turnOf: PlayerId;
  order: PlayerId[];
  loserId: PlayerId | null;
  lastMove: { playerId: PlayerId; from: number; to: number } | null;
}

const TURN_TIMER_ID = 'turn';
const TURN_SECONDS = 15;

export const SayIntentSchema = z.object({ amount: z.number().int().min(1).max(3) });
export type SayIntent = z.infer<typeof SayIntentSchema>;

function nextSeat(order: PlayerId[], current: PlayerId): PlayerId {
  const idx = order.indexOf(current);
  return order[(idx + 1) % order.length] ?? current;
}

function applyMove(
  state: ThirtyOneState,
  actor: PlayerId,
  amount: number,
  now: number,
): Result<ThirtyOneState> {
  const to = state.total + amount;
  if (to > 31) {
    return {
      ok: false,
      error: { code: 'too_high', message: `31 is the limit — try a smaller number.` },
    };
  }
  const loserId = to === 31 ? actor : null;
  const nextState: ThirtyOneState = {
    total: to,
    turnOf: loserId ? actor : nextSeat(state.order, actor),
    order: state.order,
    loserId,
    lastMove: { playerId: actor, from: state.total, to },
  };
  const effects: Effect[] = loserId
    ? [{ kind: 'timer.clear', id: TURN_TIMER_ID }]
    : [
        { kind: 'timer.clear', id: TURN_TIMER_ID },
        { kind: 'timer.set', id: TURN_TIMER_ID, at: now + TURN_SECONDS * 1000 },
      ];
  return { ok: true, state: nextState, effects };
}

export const thirtyOne: GameDefinition<ThirtyOneState, SayIntent, ThirtyOneState> = {
  meta: {
    id: 'thirty-one',
    name: 'Thirty-One',
    origin: 'traditional counting game; engine test game for Walk the Plank',
    players: { min: 2, max: 8 },
    async: false,
    inputs: ['tap'],
    howToPlay: {
      purpose: 'Avoid being the one who has to say 31.',
      start: 'Starting from 0, the first player says 1, 2 or 3 numbers, counting up.',
      play: 'Each turn, say 1 to 3 more numbers, continuing the count. Whoever says "31" loses.',
      end: 'The round ends the moment someone says 31.',
    },
    defaultConfig: {},
  },
  intentSchema: SayIntentSchema,
  setup(ctx) {
    const order = ctx.players.map((p) => p.id);
    const turnOf = order[0];
    if (!turnOf) {
      return {
        ok: false,
        error: { code: 'no_players', message: 'Thirty-One needs at least one player.' },
      };
    }
    const state: ThirtyOneState = { total: 0, turnOf, order, loserId: null, lastMove: null };
    return {
      ok: true,
      state,
      effects: [{ kind: 'timer.set', id: TURN_TIMER_ID, at: ctx.now + TURN_SECONDS * 1000 }],
    };
  },
  reduce(state, intent, actor, ctx) {
    if (state.loserId !== null) {
      return { ok: false, error: { code: 'game_over', message: 'This round is already over.' } };
    }
    if (actor !== state.turnOf) {
      return { ok: false, error: { code: 'not_your_turn', message: "It isn't your turn." } };
    }
    return applyMove(state, actor, intent.amount, ctx.now);
  },
  onTimer(state, timerId, ctx) {
    if (timerId !== TURN_TIMER_ID || state.loserId !== null) {
      return { ok: true, state, effects: [] };
    }
    // No rule in PLAN.md specifies a Thirty-One timeout; a minimal forced
    // move (say just one more number) keeps the game moving without
    // deciding the round for the timed-out player. See DECISIONS.md.
    const amount = 1;
    return applyMove(state, state.turnOf, amount, ctx.now);
  },
  onLeave(state, player, ctx) {
    if (state.loserId !== null || player !== state.turnOf) {
      return { ok: true, state, effects: [] };
    }
    const amount = 1;
    return applyMove(state, player, amount, ctx.now);
  },
  onVerdict(state) {
    return { ok: true, state, effects: [] };
  },
  view(state) {
    return state;
  },
  secretsFor() {
    return [];
  },
  phase(state) {
    return state.loserId !== null ? 'results' : 'play';
  },
  isOver(state) {
    return state.loserId !== null;
  },
  results(state) {
    return {
      winners: state.order.filter((id) => id !== state.loserId),
      ...(state.loserId ? { summary: `${state.loserId} said 31.` } : {}),
    };
  },
};
