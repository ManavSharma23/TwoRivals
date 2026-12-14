import crypto from 'node:crypto';
import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

export interface GreedDiceState {
  scores: { A: number; B: number };
  turnPoints: number;
  lastRoll: number | null;
  busted: boolean;
  turn: PlayerRole;
  round: number;
  turnsInRound: 0 | 1;
  bustNumber: number;
  startingPlayer?: PlayerRole;
  lastEvent?: { player: PlayerRole; type: 'roll' | 'bank' | 'bust'; value: number } | null;
  winner: PlayerRole | null;
}

const MoveSchema = z.union([
  z.object({ action: z.enum(['roll', 'bank']) }),
  z.object({ action: z.literal('restart'), firstPlayer: z.enum(['A', 'B']).optional() }),
]);

export function bustNumberForRound(round: number): number {
  return ((round - 1) % 6) + 1;
}

function advanceTurn(
  state: GreedDiceState,
  opp: PlayerRole,
  updates: {
    scores: { A: number; B: number };
    lastRoll: number | null;
    busted: boolean;
    winner: PlayerRole | null;
  }
): GreedDiceState {
  if (updates.winner) {
    return {
      ...state,
      scores: updates.scores,
      turnPoints: 0,
      lastRoll: updates.lastRoll,
      busted: updates.busted,
      winner: updates.winner,
    };
  }

  if (state.turnsInRound === 0) {
    return {
      ...state,
      scores: updates.scores,
      turnPoints: 0,
      lastRoll: updates.lastRoll,
      busted: updates.busted,
      turn: opp,
      turnsInRound: 1,
    };
  }

  const nextRound = state.round + 1;
  return {
    ...state,
    scores: updates.scores,
    turnPoints: 0,
    lastRoll: updates.lastRoll,
    busted: updates.busted,
    turn: opp,
    round: nextRound,
    turnsInRound: 0,
    bustNumber: bustNumberForRound(nextRound),
  };
}

export const greedDiceEngine: GameEngine<
  GreedDiceState,
  { action: 'roll' | 'bank' } | { action: 'restart'; firstPlayer?: PlayerRole },
  GreedDiceState
> = {
  id: 'greed_dice',
  init(): GreedDiceState {
    return {
      scores: { A: 0, B: 0 },
      turnPoints: 0,
      lastRoll: null,
      busted: false,
      turn: 'A',
      round: 1,
      turnsInRound: 0,
      bustNumber: 1,
      startingPlayer: 'A',
      lastEvent: null,
      winner: null,
    };
  },
  validateAndApplyMove(state, player, rawMove): MoveResult<GreedDiceState> {
    const parsed = MoveSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_MOVE' };
    if (parsed.data.action === 'restart') {
      const nextStarter: PlayerRole =
        parsed.data.firstPlayer ?? ((state.startingPlayer ?? 'A') === 'A' ? 'B' : 'A');
      return {
        state: {
          ...greedDiceEngine.init(),
          turn: nextStarter,
          startingPlayer: nextStarter,
        },
        valid: true,
        nextTurn: nextStarter,
      };
    }

    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };

    const opp: PlayerRole = player === 'A' ? 'B' : 'A';
    if (parsed.data.action === 'roll') {
      const roll = crypto.randomInt(1, 7);
      if (roll === state.bustNumber) {
        return {
          state: {
            ...advanceTurn(state, opp, {
              scores: state.scores,
              lastRoll: roll,
              busted: true,
              winner: null,
            }),
            lastEvent: { player, type: 'bust', value: roll },
          },
          valid: true,
          nextTurn: opp,
        };
      }
      const turnPoints = state.turnPoints + roll;
      if (state.scores[player] + turnPoints >= 50) {
        const scores = { ...state.scores, [player]: state.scores[player] + turnPoints };
        return {
          state: {
            ...state,
            scores,
            turnPoints: 0,
            lastRoll: roll,
            busted: false,
            lastEvent: { player, type: 'roll', value: roll },
            winner: player,
          },
          valid: true,
          winner: player,
          nextTurn: null,
        };
      }
      return {
        state: {
          ...state,
          turnPoints,
          lastRoll: roll,
          busted: false,
          lastEvent: { player, type: 'roll', value: roll },
        },
        valid: true,
        nextTurn: player,
      };
    }

    // bank
    const bankedVal = state.turnPoints;
    const scores = { ...state.scores, [player]: state.scores[player] + state.turnPoints };
    const winner = scores[player] >= 50 ? player : null;
    return {
      state: {
        ...advanceTurn(state, opp, {
          scores,
          lastRoll: null,
          busted: false,
          winner,
        }),
        lastEvent: { player, type: 'bank', value: bankedVal },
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
