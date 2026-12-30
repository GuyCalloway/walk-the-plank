import type { ZodType } from 'zod';

export type PlayerId = string;
export type Phase = 'lobby' | 'secret' | 'play' | 'reveal' | 'vote' | 'results';

export interface GameMeta {
  id: string;
  name: string;
  /** Credit line shown on the game card. */
  origin: string;
  players: { min: number; max: number };
  /** Can this game run "by post" with long turn timers? */
  async: boolean;
  inputs: Array<'draw' | 'tap' | 'type'>;
  howToPlay: { purpose: string; start: string; play: string; end: string };
  defaultConfig: Record<string, unknown>;
}

export interface PlayerInfo {
  id: PlayerId;
  name: string;
  avatar: string;
  seat: number;
  connected: boolean;
}

export type GameConfig = Record<string, unknown>;

export interface Ctx {
  /** Supplied by the room; rules code never reads the clock itself. */
  now: number;
  /** Seeded per room; advances monotonically so replay is deterministic. */
  rng: () => number;
  players: PlayerInfo[];
  config: GameConfig;
}

/**
 * `pass`/`flag` matches the moderation pipeline's verdicts (PLAN.md,
 * "Safety, privacy and compliance"). The moderation worker lands in M6;
 * until then the room auto-passes every `moderate` effect. See
 * DECISIONS.md.
 */
export type Verdict = 'pass' | 'flag';

export interface ModerationInput {
  kind: 'text' | 'drawing';
  text?: string;
  /** Opaque to the engine — whatever the moderation worker needs. */
  payload?: unknown;
}

export interface Results {
  winners: PlayerId[];
  scores?: Record<PlayerId, number>;
  summary?: string;
}

export interface GameDefinition<S, I, V> {
  meta: GameMeta;
  intentSchema: ZodType<I>;
  setup(ctx: Ctx): Result<S>;
  reduce(state: S, intent: I, actor: PlayerId, ctx: Ctx): Result<S>;
  onTimer(state: S, timerId: string, ctx: Ctx): Result<S>;
  onLeave(state: S, player: PlayerId, ctx: Ctx): Result<S>;
  onVerdict(state: S, itemId: string, verdict: Verdict, ctx: Ctx): Result<S>;
  /** The ONLY game data a client receives. */
  view(state: S, viewer: PlayerId): V;
  /** Values this viewer must never receive. */
  secretsFor(state: S, viewer: PlayerId): string[];
  phase(state: S): Phase;
  isOver(state: S): boolean;
  results(state: S): Results;
}

export type Result<S> =
  | { ok: true; state: S; effects: Effect[] }
  | { ok: false; error: { code: string; message: string } };

export type Effect =
  | { kind: 'timer.set'; id: string; at: number }
  | { kind: 'timer.clear'; id: string }
  | { kind: 'moderate'; itemId: string; input: ModerationInput }
  | { kind: 'notify'; to: PlayerId[]; template: string }
  | { kind: 'event'; name: string; data: Record<string, unknown> };

/** A type-erased `GameDefinition`, for registries that hold many games. */
// biome-ignore lint/suspicious/noExplicitAny: a registry of heterogeneous games needs an erased GameDefinition.
export type AnyGameDefinition = GameDefinition<any, any, any>;
