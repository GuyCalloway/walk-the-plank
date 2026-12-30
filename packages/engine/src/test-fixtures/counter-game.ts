import { z } from 'zod';
import type { GameDefinition, PlayerId, Result } from '../types.js';

/**
 * A minimal `GameDefinition` used only by this package's own tests, to
 * exercise `RoomEngine`'s generic game-hosting logic without depending on
 * a real game from `packages/games`.
 */
export interface CounterState {
  count: number;
  turnOf: PlayerId;
  order: PlayerId[];
  target: number;
}

export const IncIntentSchema = z.object({ amount: z.number().int().min(1).max(3) });
export type IncIntent = z.infer<typeof IncIntentSchema>;

export const counterGame: GameDefinition<CounterState, IncIntent, CounterState> = {
  meta: {
    id: 'counter-fixture',
    name: 'Counter (test fixture)',
    origin: 'internal test fixture',
    players: { min: 1, max: 8 },
    async: false,
    inputs: ['tap'],
    howToPlay: { purpose: '', start: '', play: '', end: '' },
    defaultConfig: { target: 10 },
  },
  intentSchema: IncIntentSchema,
  setup(ctx) {
    const order = ctx.players.map((p) => p.id);
    const target = typeof ctx.config.target === 'number' ? ctx.config.target : 10;
    return { ok: true, state: { count: 0, turnOf: order[0] ?? '', order, target }, effects: [] };
  },
  reduce(state, intent, actor): Result<CounterState> {
    if (actor !== state.turnOf) {
      return { ok: false, error: { code: 'not_your_turn', message: 'Wait your turn.' } };
    }
    const count = state.count + intent.amount;
    const idx = state.order.indexOf(actor);
    const turnOf = state.order[(idx + 1) % state.order.length] ?? actor;
    return { ok: true, state: { ...state, count, turnOf }, effects: [] };
  },
  onTimer(state) {
    return { ok: true, state, effects: [] };
  },
  onLeave(state) {
    return { ok: true, state, effects: [] };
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
    return state.count >= state.target ? 'results' : 'play';
  },
  isOver(state) {
    return state.count >= state.target;
  },
  results(state) {
    return { winners: [state.turnOf] };
  },
};
