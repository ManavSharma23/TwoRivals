import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

export type RpsChoice = 'rock' | 'paper' | 'scissors';
export type RpsBestOf = 1 | 3 | 5;

export interface RpsRoundRecord {
  round: number;
  A: RpsChoice;
  B: RpsChoice;
  winner: PlayerRole | 'draw';
}

export interface RpsState {
  round: number;
  bestOf: RpsBestOf;
  scores: { A: number; B: number };
  locked: Partial<Record<PlayerRole, RpsChoice>>;
  lastRound: { A: RpsChoice; B: RpsChoice; winner: PlayerRole | 'draw' } | null;
  history: (PlayerRole | 'draw')[];
  roundLog: RpsRoundRecord[];
  playerAHistory: RpsChoice[];
  winner: PlayerRole | null;
}

export interface RpsPublicState {
  round: number;
  bestOf: RpsBestOf;
  scores: { A: number; B: number };
  myChoice: RpsChoice | null;
  oppLocked: boolean;
  lastRound: { A: RpsChoice; B: RpsChoice; winner: PlayerRole | 'draw' } | null;
  history: (PlayerRole | 'draw')[];
  roundLog: RpsRoundRecord[];
  winner: PlayerRole | null;
}

const ChoiceSchema = z.object({ choice: z.enum(['rock', 'paper', 'scissors']) });
const RestartSchema = z.object({
  action: z.literal('restart'),
  bestOf: z.union([z.literal(1), z.literal(3), z.literal(5)]).optional(),
});
const MoveSchema = z.union([ChoiceSchema, RestartSchema]);

function rpsWinner(a: RpsChoice, b: RpsChoice): PlayerRole | 'draw' {
  if (a === b) return 'draw';
  if (
    (a === 'rock' && b === 'scissors') ||
    (a === 'paper' && b === 'rock') ||
    (a === 'scissors' && b === 'paper')
  ) {
    return 'A';
  }
  return 'B';
}

function createInitialState(bestOf: RpsBestOf = 3): RpsState {
  return {
    round: 1,
    bestOf,
    scores: { A: 0, B: 0 },
    locked: {},
    lastRound: null,
    history: [],
    roundLog: [],
    playerAHistory: [],
    winner: null,
  };
}

export const rpsEngine: GameEngine<RpsState, unknown, RpsPublicState> = {
  id: 'rps',
  init(): RpsState {
    return createInitialState(3);
  },
  validateAndApplyMove(state, player, rawMove): MoveResult<RpsState> {
    const parsed = MoveSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_MOVE' };

    if ('action' in parsed.data) {
      const next = createInitialState(parsed.data.bestOf ?? state.bestOf ?? 3);
      return { state: next, valid: true, nextTurn: 'both' };
    }

    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.locked[player]) return { state, valid: false, error: 'ALREADY_LOCKED' };

    const locked = { ...state.locked, [player]: parsed.data.choice };
    if (!locked.A || !locked.B) {
      return { state: { ...state, locked }, valid: true, nextTurn: locked.A ? 'B' : 'A' };
    }

    const rw = rpsWinner(locked.A, locked.B);
    const scores = { ...state.scores };
    if (rw === 'A') scores.A += 1;
    if (rw === 'B') scores.B += 1;

    const bestOf = state.bestOf ?? 3;
    const needed = Math.ceil(bestOf / 2);
    const matchWinner: PlayerRole | null =
      scores.A >= needed ? 'A' : scores.B >= needed ? 'B' : null;

    // A tie replays the round without advancing the round counter
    const nextRound = rw === 'draw' ? state.round : state.round + 1;
    const roundRecord: RpsRoundRecord = {
      round: state.round,
      A: locked.A,
      B: locked.B,
      winner: rw,
    };

    return {
      state: {
        round: nextRound,
        bestOf,
        scores,
        locked: {},
        lastRound: { A: locked.A, B: locked.B, winner: rw },
        history: [...(state.history ?? []), rw],
        roundLog: [...(state.roundLog ?? []), roundRecord],
        playerAHistory: [...(state.playerAHistory ?? []), locked.A],
        winner: matchWinner,
      },
      valid: true,
      winner: matchWinner,
      nextTurn: matchWinner ? null : 'both',
    };
  },
  maskStateForPlayer(state, player): RpsPublicState {
    const opp: PlayerRole = player === 'A' ? 'B' : 'A';
    return {
      round: state.round,
      bestOf: state.bestOf ?? 3,
      scores: state.scores,
      myChoice: state.locked[player] ?? null,
      oppLocked: Boolean(state.locked[opp]),
      lastRound: state.lastRound,
      history: state.history ?? [],
      roundLog: state.roundLog ?? [],
      winner: state.winner,
    };
  },
  getCurrentTurn(state) {
    if (state.winner) return null;
    if (!state.locked.A && !state.locked.B) return 'both';
    return state.locked.A ? 'B' : 'A';
  },
};
