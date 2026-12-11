import { z } from 'zod';
import { ALL_GAME_IDS } from './types.js';

export const GameIdSchema = z.enum(ALL_GAME_IDS);
export const MatchFormatSchema = z.enum(['bo1', 'bo3', 'bo5']);
export const ReactionIdSchema = z.enum(['gg', 'nice', 'close', 'wow', 'rematch']);

export const JoinQueueSchema = z.object({
  turnstileToken: z.string().max(4096).optional(),
  preferBot: z.boolean().optional(),
  gameId: GameIdSchema.optional(),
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

export const ClientEventSchemas = {
  join_queue: JoinQueueSchema,
  cancel_queue: CancelQueueSchema,
  create_room: CreateRoomSchema,
  join_room: JoinRoomSchema,
  vote_format: VoteFormatSchema,
  draft_action: DraftActionSchema,
  make_move: MakeMoveSchema,
  send_reaction: SendReactionSchema,
  rematch_vote: RematchVoteSchema,
  leave_room: LeaveRoomSchema,
} as const;
