import crypto from 'node:crypto';
import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

export interface GreedDiceState {
  scores: { A: number; B: number };
  turnPoints: number;
  lastRoll: number | null;
  turn: PlayerRole;
  winner: PlayerRole | null;
}

const MoveSchema = z.object({ action: z.enum(['roll', 'bank']) });

export const greedDiceEngine: GameEngine<
  GreedDiceState,
  { action: 'roll' | 'bank' },
  GreedDiceState
> = {
  id: 'greed_dice',
  init(): GreedDiceState {
    return { scores: { A: 0, B: 0 }, turnPoints: 0, lastRoll: null, turn: 'A', winner: null };
  },
  validateAndApplyMove(state, player, rawMove): MoveResult<GreedDiceState> {
    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };
    const parsed = MoveSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_MOVE' };

    const opp: PlayerRole = player === 'A' ? 'B' : 'A';
    if (parsed.data.action === 'roll') {
      const roll = crypto.randomInt(1, 7);
      if (roll === 1) {
        return {
          state: { ...state, turnPoints: 0, lastRoll: 1, turn: opp },
          valid: true,
          nextTurn: opp,
        };
      }
      const turnPoints = state.turnPoints + roll;
      return {
        state: { ...state, turnPoints, lastRoll: roll },
        valid: true,
        nextTurn: player,
      };
    }

    // bank
    const scores = { ...state.scores, [player]: state.scores[player] + state.turnPoints };
    const winner = scores[player] >= 50 ? player : null;
    return {
      state: {
        scores,
        turnPoints: 0,
        lastRoll: null,
        turn: winner ? player : opp,
        winner,
      },
      valid: true,
      winner,
      nextTurn: winner ? null : opp,
    };
  },
  maskStateForPlayer(state) {
    return state;
  },
  getCurrentTurn(state) {
    return state.winner ? null : state.turn;
  },
};
