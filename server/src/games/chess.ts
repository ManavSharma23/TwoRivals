import { Chess } from 'chess.js';
import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

export type ChessDifficulty = 'easy' | 'medium' | 'hard';
export type ChessEndReason =
  | 'checkmate'
  | 'timeout'
  | 'resignation'
  | 'stalemate'
  | 'draw_agreement'
  | 'insufficient_material'
  | 'threefold_repetition'
  | 'fifty_move';

export interface ChessTimeControl {
  baseMs: number;
  incMs: number;
  label: string;
}

export interface ChessState {
  fen: string;
  clocksMs: { A: number; B: number };
  lastMoveAtMs: number;
  turn: PlayerRole;
  moves: string[];
  fenHistory: string[];
  lastMove?: { from: string; to: string };
  drawOfferFrom?: PlayerRole | null;
  winner: PlayerRole | 'draw' | null;
  endReason?: ChessEndReason;
  difficulty: ChessDifficulty;
  timeControl: ChessTimeControl;
  playerAColor: 'w' | 'b';
  ranked: boolean;
}

const BoardMoveSchema = z.object({
  from: z.string().min(2).max(2),
  to: z.string().min(2).max(2),
  promotion: z.enum(['q', 'r', 'b', 'n']).optional(),
});

const ActionMoveSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('resign') }),
  z.object({ action: z.literal('offer_draw') }),
  z.object({ action: z.literal('accept_draw') }),
  z.object({ action: z.literal('takeback') }),
  z.object({ action: z.literal('timeout') }),
  z.object({
    action: z.literal('restart'),
    difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
    playerColor: z.enum(['w', 'b']).optional(),
    ranked: z.boolean().optional(),
    timeControl: z
      .object({
        baseMs: z.number().int().min(15_000).max(1_800_000),
        incMs: z.number().int().min(0).max(60_000),
        label: z.string().min(1).max(12),
      })
      .optional(),
  }),
]);

const MoveSchema = z.union([BoardMoveSchema, ActionMoveSchema]);

export type ChessMove =
  | z.infer<typeof BoardMoveSchema>
  | z.infer<typeof ActionMoveSchema>;

const DEFAULT_TIME_CONTROL: ChessTimeControl = {
  baseMs: 120_000,
  incMs: 1_000,
  label: '2+1',
};

export const chessEngine: GameEngine<ChessState, ChessMove, ChessState> = {
  id: 'chess',
  init(): ChessState {
    const chess = new Chess();
    const fen = chess.fen();
    return {
      fen,
      clocksMs: { A: DEFAULT_TIME_CONTROL.baseMs, B: DEFAULT_TIME_CONTROL.baseMs },
      lastMoveAtMs: Date.now(),
      turn: 'A',
      moves: [],
      fenHistory: [fen],
      drawOfferFrom: null,
      winner: null,
      difficulty: 'medium',
      timeControl: DEFAULT_TIME_CONTROL,
      playerAColor: 'w',
      ranked: false,
    };
  },
  validateAndApplyMove(state, player, rawMove, nowMs): MoveResult<ChessState> {
    const parsed = MoveSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_MOVE' };

    const opp: PlayerRole = player === 'A' ? 'B' : 'A';

    if ('action' in parsed.data) {
      const act = parsed.data;
      if (act.action === 'restart') {
        const chess = new Chess();
        const fen = chess.fen();
        const tc = act.timeControl ?? state.timeControl ?? DEFAULT_TIME_CONTROL;
        const playerAColor = act.playerColor ?? state.playerAColor ?? 'w';
        const firstTurn: PlayerRole = playerAColor === 'w' ? 'A' : 'B';
        return {
          state: {
            fen,
            clocksMs: { A: tc.baseMs, B: tc.baseMs },
            lastMoveAtMs: nowMs,
            turn: firstTurn,
            moves: [],
            fenHistory: [fen],
            drawOfferFrom: null,
            winner: null,
            endReason: undefined,
            difficulty: act.difficulty ?? state.difficulty ?? 'medium',
            timeControl: tc,
            playerAColor,
            ranked: act.ranked ?? state.ranked ?? false,
          },
          valid: true,
          nextTurn: firstTurn,
        };
      }

      if (state.winner) return { state, valid: false, error: 'GAME_OVER' };

      if (act.action === 'resign') {
        return {
          state: { ...state, winner: opp, endReason: 'resignation', drawOfferFrom: null },
          valid: true,
          winner: opp,
          nextTurn: null,
        };
      }

      if (act.action === 'timeout') {
        if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };
        return {
          state: {
            ...state,
            clocksMs: { ...state.clocksMs, [player]: 0 },
            winner: opp,
            endReason: 'timeout',
            drawOfferFrom: null,
          },
          valid: true,
          winner: opp,
          nextTurn: null,
        };
      }

      if (act.action === 'offer_draw') {
        if (state.drawOfferFrom === opp) {
          return {
            state: { ...state, winner: 'draw', endReason: 'draw_agreement', drawOfferFrom: null },
            valid: true,
            winner: 'draw',
            nextTurn: null,
          };
        }
        return {
          state: { ...state, drawOfferFrom: player },
          valid: true,
          nextTurn: state.turn,
        };
      }

      if (act.action === 'accept_draw') {
        if (state.drawOfferFrom !== opp) {
          return { state, valid: false, error: 'NO_DRAW_OFFER' };
        }
        return {
          state: { ...state, winner: 'draw', endReason: 'draw_agreement', drawOfferFrom: null },
          valid: true,
          winner: 'draw',
          nextTurn: null,
        };
      }

      if (act.action === 'takeback') {
        if (state.ranked) return { state, valid: false, error: 'RANKED_NO_TAKEBACK' };
        const moves = state.moves ?? [];
        const fenHistory = state.fenHistory ?? [state.fen];
        if (moves.length === 0) return { state, valid: false, error: 'NOTHING_TO_UNDO' };
        // Roll back 2 plies if it's player's turn and >=2 plies exist; otherwise 1 ply
        const pliesBack = state.turn === player && moves.length >= 2 ? 2 : 1;
        const nextMoves = moves.slice(0, moves.length - pliesBack);
        const nextFenHistory = fenHistory.slice(0, fenHistory.length - pliesBack);
        const nextFen = nextFenHistory[nextFenHistory.length - 1] ?? new Chess().fen();
        const nextTurn: PlayerRole = pliesBack === 2 ? state.turn : opp;
        return {
          state: {
            ...state,
            fen: nextFen,
            moves: nextMoves,
            fenHistory: nextFenHistory,
            lastMove: undefined,
            lastMoveAtMs: nowMs,
            turn: nextTurn,
            drawOfferFrom: null,
          },
          valid: true,
          nextTurn,
        };
      }
    }

    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };

    // Clock only starts draining after the first move has been played
    const hasStarted = (state.moves?.length ?? 0) > 0;
    const elapsed = hasStarted ? Math.max(0, nowMs - state.lastMoveAtMs) : 0;
    const clocksMs = { ...state.clocksMs, [player]: Math.max(0, state.clocksMs[player] - elapsed) };

    if (clocksMs[player] <= 0) {
      return {
        state: { ...state, clocksMs, winner: opp, endReason: 'timeout' },
        valid: true,
        winner: opp,
        nextTurn: null,
      };
    }

    const chess = new Chess(state.fen);
    let san = '';
    try {
      const move = chess.move(
        parsed.data as { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' }
      );
      if (!move) return { state, valid: false, error: 'ILLEGAL_MOVE' };
      san = move.san;
    } catch {
      return { state, valid: false, error: 'ILLEGAL_MOVE' };
    }

    let winner: PlayerRole | 'draw' | null = null;
    let endReason: ChessEndReason | undefined;
    if (chess.isCheckmate()) {
      winner = player;
      endReason = 'checkmate';
    } else if (chess.isStalemate()) {
      winner = 'draw';
      endReason = 'stalemate';
    } else if (chess.isThreefoldRepetition()) {
      winner = 'draw';
      endReason = 'threefold_repetition';
    } else if (chess.isInsufficientMaterial()) {
      winner = 'draw';
      endReason = 'insufficient_material';
    } else if (chess.isDraw()) {
      winner = 'draw';
      endReason = 'fifty_move';
    }

    if (!winner) {
      clocksMs[player] += state.timeControl?.incMs ?? DEFAULT_TIME_CONTROL.incMs;
    }

    const newFen = chess.fen();
    const nextTurn = winner ? null : opp;
    return {
      state: {
        ...state,
        fen: newFen,
        clocksMs,
        lastMoveAtMs: nowMs,
        turn: opp,
        moves: [...(state.moves ?? []), san],
        fenHistory: [...(state.fenHistory ?? [state.fen]), newFen],
        lastMove: {
          from: (parsed.data as { from: string }).from,
          to: (parsed.data as { to: string }).to,
        },
        drawOfferFrom: null,
        winner,
        endReason,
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
