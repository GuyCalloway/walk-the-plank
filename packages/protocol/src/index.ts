import { z } from 'zod';

/**
 * Bumped whenever a message shape changes in a way older clients can't
 * handle. The room closes sockets below its minimum with `upgradeRequired`.
 */
export const PROTOCOL_VERSION = 1;

export const PlayerIdSchema = z.string().min(1);
export const RoomCodeSchema = z
  .string()
  .length(4)
  .regex(/^[BCDFGHJKLMNPQRSTVWXZ]{4}$/);

/**
 * `name`/`avatar` extend the plan's sketch of `hello` (PLAN.md only lists
 * `{roomCode, token?, protocolVersion}`) so a first-time joiner can supply
 * their display name and avatar in the same message that creates their
 * seat, instead of a separate join step. See DECISIONS.md.
 */
export const HelloSchema = z.object({
  type: z.literal('hello'),
  roomCode: RoomCodeSchema,
  token: z.string().optional(),
  protocolVersion: z.number().int(),
  name: z.string().trim().min(1).max(24).optional(),
  avatar: z.string().min(1).max(16).optional(),
});

export const ChatSchema = z.object({
  type: z.literal('chat'),
  text: z.string().min(1).max(200),
  replyTo: z.string().optional(),
});

export const IntentSchema = z.object({
  type: z.literal('intent'),
  seq: z.number().int().nonnegative(),
  body: z.unknown(),
});

export const PingSchema = z.object({
  type: z.literal('ping'),
});

export const StartGameSchema = z.object({
  type: z.literal('startGame'),
  gameId: z.string().min(1),
});

export const ClientMessageSchema = z.discriminatedUnion('type', [
  HelloSchema,
  ChatSchema,
  IntentSchema,
  PingSchema,
  StartGameSchema,
]);

export type ClientMessage = z.infer<typeof ClientMessageSchema>;
export type Hello = z.infer<typeof HelloSchema>;
export type ChatIn = z.infer<typeof ChatSchema>;
export type Intent = z.infer<typeof IntentSchema>;
export type StartGame = z.infer<typeof StartGameSchema>;

export interface PlayerSummary {
  id: string;
  name: string;
  avatar: string;
  seat: number;
  isHost: boolean;
  connected: boolean;
}

export interface RoomSnapshot {
  rev: number;
  phase: 'lobby' | 'game';
  gameId: string | null;
  players: PlayerSummary[];
  chat: ChatMessageOut[];
  view: unknown;
}

export interface ChatMessageOut {
  id: number;
  playerId: string;
  text: string;
  createdAt: number;
  replyTo?: string;
}

export type ServerMessage =
  | { type: 'welcome'; playerId: string; token?: string; snapshot: RoomSnapshot }
  | { type: 'room'; snapshot: RoomSnapshot }
  | { type: 'chat'; message: ChatMessageOut }
  | { type: 'timer'; id: string; endsAt: number }
  | { type: 'error'; code: string; message: string; seq?: number }
  | { type: 'upgradeRequired' };
