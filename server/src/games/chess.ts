import { Chess } from 'chess.js';
import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

export interface ChessState {
  fen: string;
  clocksMs: { A: number; B: number };
  lastMoveAtMs: number;
  turn: PlayerRole;
  winner: PlayerRole | 'draw' | null;
}

const MoveSchema = z.object({
  from: z.string().min(2).max(2),
  to: z.string().min(2).max(2),
  promotion: z.enum(['q', 'r', 'b', 'n']).optional(),
});

export const chessEngine: GameEngine<
  ChessState,
  { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' },
  ChessState
> = {
  id: 'chess',
  init(): ChessState {
    const chess = new Chess();
    return {
      fen: chess.fen(),
      clocksMs: { A: 180_000, B: 180_000 },
      lastMoveAtMs: Date.now(),
      turn: 'A',
      winner: null,
    };
  },
  validateAndApplyMove(state, player, rawMove, nowMs): MoveResult<ChessState> {
    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };
    const parsed = MoveSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_MOVE' };

    const elapsed = Math.max(0, nowMs - state.lastMoveAtMs);
    const clocksMs = { ...state.clocksMs, [player]: Math.max(0, state.clocksMs[player] - elapsed) };
    const opp: PlayerRole = player === 'A' ? 'B' : 'A';

    if (clocksMs[player] <= 0) {
      return {
        state: { ...state, clocksMs, winner: opp },
        valid: true,
        winner: opp,
        nextTurn: null,
      };
    }

    const chess = new Chess(state.fen);
    try {
      const move = chess.move(parsed.data);
      if (!move) return { state, valid: false, error: 'ILLEGAL_MOVE' };
    } catch {
      return { state, valid: false, error: 'ILLEGAL_MOVE' };
    }

    let winner: PlayerRole | 'draw' | null = null;
    if (chess.isCheckmate()) {
      winner = player;
    } else if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) {
      winner = 'draw';
    }

    const nextTurn = winner ? null : opp;
    return {
      state: {
        fen: chess.fen(),
        clocksMs,
        lastMoveAtMs: nowMs,
        turn: opp,
        winner,
      },
      valid: true,
      winner,
      nextTurn,
    };
  },
  maskStateForPlayer(state) {
    return state;
  },
  getCurrentTurn(state) {
    return state.winner ? null : state.turn;
  },
};
