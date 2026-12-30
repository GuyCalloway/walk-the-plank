import { createSeededRng } from './rng.js';
import type { AnyGameDefinition, Ctx, PlayerId, PlayerInfo } from './types.js';

export type IntentPicker<S, I> = (
  state: S,
  actor: PlayerId,
  ctx: Ctx,
  rng: () => number,
) => I | null;

export function makePlayers(count: number): PlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i}`,
    name: `Player ${i}`,
    avatar: 'default',
    seat: i,
    connected: true,
  }));
}

export interface SimulationResult<S> {
  finalState: S;
  steps: number;
  reachedIsOver: boolean;
}

/**
 * Drives `def` with bots that each try `pickIntent` in seat order every
 * step, applying the first legal one found. Mirrors `tools/bots`' job
 * (PLAN.md, M2) without the WebSocket round trip, so thousands of games run
 * in milliseconds.
 */
export function simulateGame<S, I, V>(
  def: AnyGameDefinition & { view: (s: S, v: PlayerId) => V },
  players: PlayerInfo[],
  pickIntent: IntentPicker<S, I>,
  opts: { seed?: number; maxSteps?: number } = {},
): SimulationResult<S> {
  const rng = createSeededRng(opts.seed ?? 1);
  const ctx0: Ctx = { now: 0, rng, players, config: def.meta.defaultConfig };
  const setup = def.setup(ctx0);
  if (!setup.ok) throw new Error(setup.error.message);
  let state = setup.state as S;
  const maxSteps = opts.maxSteps ?? 10_000;
  let steps = 0;
  while (!def.isOver(state) && steps < maxSteps) {
    steps++;
    const ctx: Ctx = { ...ctx0, now: steps };
    let applied = false;
    for (const p of players) {
      const intent = pickIntent(state, p.id, ctx, rng);
      if (intent === null) continue;
      const result = def.reduce(state, intent, p.id, ctx);
      if (result.ok) {
        state = result.state as S;
        applied = true;
        break;
      }
    }
    if (!applied) break;
  }
  return { finalState: state, steps, reachedIsOver: def.isOver(state) };
}

/**
 * The leak test required of every game (PLAN.md, Core contracts): bots play
 * a full game while every frame sent to every player is recorded, then
 * asserts no string from `secretsFor(state, player)` ever appears in that
 * player's frames.
 */
export function assertNoLeak<S, I, V>(
  def: AnyGameDefinition & { view: (s: S, v: PlayerId) => V },
  players: PlayerInfo[],
  pickIntent: IntentPicker<S, I>,
  opts: { seed?: number; maxSteps?: number } = {},
): SimulationResult<S> {
  const rng = createSeededRng(opts.seed ?? 1);
  const ctx0: Ctx = { now: 0, rng, players, config: def.meta.defaultConfig };
  const setup = def.setup(ctx0);
  if (!setup.ok) throw new Error(setup.error.message);
  let state = setup.state as S;
  const framesByPlayer = new Map<PlayerId, string[]>();
  const leaks: string[] = [];

  const checkAndRecord = (s: S) => {
    for (const p of players) {
      const frame = JSON.stringify(def.view(s, p.id));
      const frames = framesByPlayer.get(p.id) ?? [];
      frames.push(frame);
      framesByPlayer.set(p.id, frames);
      for (const secret of def.secretsFor(s, p.id)) {
        if (secret.length > 0 && frames.some((f) => f.includes(secret))) {
          leaks.push(`player ${p.id} saw secret ${JSON.stringify(secret)}`);
        }
      }
    }
  };
  checkAndRecord(state);

  const maxSteps = opts.maxSteps ?? 10_000;
  let steps = 0;
  while (!def.isOver(state) && steps < maxSteps) {
    steps++;
    const ctx: Ctx = { ...ctx0, now: steps };
    let applied = false;
    for (const p of players) {
      const intent = pickIntent(state, p.id, ctx, rng);
      if (intent === null) continue;
      const result = def.reduce(state, intent, p.id, ctx);
      if (result.ok) {
        state = result.state as S;
        applied = true;
        checkAndRecord(state);
        break;
      }
    }
    if (!applied) break;
  }
  if (leaks.length > 0) {
    throw new Error(`Leak test failed:\n${leaks.join('\n')}`);
  }
  return { finalState: state, steps, reachedIsOver: def.isOver(state) };
}
