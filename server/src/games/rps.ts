import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

export type RpsChoice = 'rock' | 'paper' | 'scissors';

export interface RpsState {
  round: number;
  scores: { A: number; B: number };
  locked: Partial<Record<PlayerRole, RpsChoice>>;
  lastRound: { A: RpsChoice; B: RpsChoice; winner: PlayerRole | 'draw' } | null;
  winner: PlayerRole | null;
}

export interface RpsPublicState {
  round: number;
  scores: { A: number; B: number };
  myChoice: RpsChoice | null;
  oppLocked: boolean;
  lastRound: { A: RpsChoice; B: RpsChoice; winner: PlayerRole | 'draw' } | null;
  winner: PlayerRole | null;
}

const MoveSchema = z.object({ choice: z.enum(['rock', 'paper', 'scissors']) });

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

export const rpsEngine: GameEngine<RpsState, { choice: RpsChoice }, RpsPublicState> = {
  id: 'rps',
  init(): RpsState {
    return { round: 1, scores: { A: 0, B: 0 }, locked: {}, lastRound: null, winner: null };
  },
  validateAndApplyMove(state, player, rawMove): MoveResult<RpsState> {
    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.locked[player]) return { state, valid: false, error: 'ALREADY_LOCKED' };
    const parsed = MoveSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_MOVE' };

    const locked = { ...state.locked, [player]: parsed.data.choice };
    if (!locked.A || !locked.B) {
      return { state: { ...state, locked }, valid: true, nextTurn: locked.A ? 'B' : 'A' };
    }

    const rw = rpsWinner(locked.A, locked.B);
    const scores = { ...state.scores };
    if (rw === 'A') scores.A += 1;
    if (rw === 'B') scores.B += 1;

    const matchWinner: PlayerRole | null = scores.A >= 3 ? 'A' : scores.B >= 3 ? 'B' : null;
    return {
      state: {
        round: state.round + 1,
        scores,
        locked: {},
        lastRound: { A: locked.A, B: locked.B, winner: rw },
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
      scores: state.scores,
      myChoice: state.locked[player] ?? null,
      oppLocked: Boolean(state.locked[opp]),
      lastRound: state.lastRound,
      winner: state.winner,
    };
  },
  getCurrentTurn(state) {
    if (state.winner) return null;
    if (!state.locked.A && !state.locked.B) return 'both';
    return state.locked.A ? 'B' : 'A';
  },
};
