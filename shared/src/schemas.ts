import { z } from 'zod';
import { ALL_GAME_IDS } from './types.js';

/** Strip control chars and HTML angle brackets for safe plain-text display */
export function sanitizeDisplayText(raw: string, maxLen: number): string {
  return raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export const GameIdSchema = z.enum(ALL_GAME_IDS);
export const MatchFormatSchema = z.enum(['bo1', 'bo3', 'bo5']);
export const ReactionIdSchema = z.enum(['gg', 'nice', 'close', 'wow', 'rematch']);

export const JoinQueueSchema = z.object({
  turnstileToken: z.string().max(4096).optional(),
  preferBot: z.boolean().optional(),
  gameId: GameIdSchema.optional(),
  format: MatchFormatSchema.optional(),
});

export const CancelQueueSchema = z.object({});

export const CreateRoomSchema = z.object({
  format: MatchFormatSchema,
  turnstileToken: z.string().max(4096).optional(),
});

export const JoinRoomSchema = z.object({
  roomCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-HJ-NP-Z2-9]{6}$/, 'Invalid 6-character room code'),
});

export const VoteFormatSchema = z.object({
  roomId: z.string().uuid(),
  format: MatchFormatSchema,
});

export const DraftActionSchema = z.object({
  roomId: z.string().uuid(),
  gameId: GameIdSchema,
});

export const MakeMoveSchema = z.object({
  roomId: z.string().uuid(),
  move: z.unknown(),
});

export const SendReactionSchema = z.object({
  roomId: z.string().uuid(),
  reactionId: ReactionIdSchema,
});

export const RematchVoteSchema = z.object({
  roomId: z.string().uuid(),
});

export const LeaveRoomSchema = z.object({
  roomId: z.string().uuid(),
});

export const DraftControlSchema = z.object({
  roomId: z.string().uuid(),
  action: z.enum(['toggle_pause', 'auto_finish', 'start_series', 'reroll_pool']),
});

export const NextSeriesGameSchema = z.object({
  roomId: z.string().uuid(),
});

export const SeriesSimOutcomeSchema = z.object({
  roomId: z.string().uuid(),
  outcome: z.enum(['win', 'loss', 'draw']),
});

export const RoomChatSchema = z.object({
  roomId: z.string().uuid(),
  text: z
    .string()
    .transform((s) => sanitizeDisplayText(s, 200))
    .refine((s) => s.length >= 1, 'Empty message'),
});

export const RoomEmoteSchema = z.object({
  roomId: z.string().uuid(),
  emote: z
    .string()
    .transform((s) => sanitizeDisplayText(s, 16))
    .refine((s) => s.length >= 1, 'Empty emote'),
});

export const ClientEventSchemas = {
  join_queue: JoinQueueSchema,
  cancel_queue: CancelQueueSchema,
  create_room: CreateRoomSchema,
  join_room: JoinRoomSchema,
  vote_format: VoteFormatSchema,
  draft_action: DraftActionSchema,
  draft_control: DraftControlSchema,
  next_series_game: NextSeriesGameSchema,
  series_sim_outcome: SeriesSimOutcomeSchema,
  make_move: MakeMoveSchema,
  send_reaction: SendReactionSchema,
  'room:chat': RoomChatSchema,
  'room:emote': RoomEmoteSchema,
  rematch_vote: RematchVoteSchema,
  leave_room: LeaveRoomSchema,
} as const;
