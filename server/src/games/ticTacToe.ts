import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

export type TicTacToeVariant = 'classic' | 'fading';

export interface TicTacToeState {
  board: (PlayerRole | null)[];
  turn: PlayerRole;
  xPlayer: PlayerRole;
  startingPlayer: PlayerRole;
  subRound: number;
  variant: TicTacToeVariant;
  moveOrder: { A: number[]; B: number[] };
  moveHistory?: { index: number; player: PlayerRole; mark: 'X' | 'O' }[];
  lastMove: number | null;
  winner: PlayerRole | null;
  winLine?: number[] | null;
  winReason?: string | null;
}

const CellMoveSchema = z.object({ index: z.number().int().min(0).max(8) });
const RestartMoveSchema = z.object({
  action: z.literal('restart'),
  firstPlayer: z.enum(['A', 'B']).optional(),
  variant: z.enum(['classic', 'fading']).optional(),
});
const MoveSchema = z.union([CellMoveSchema, RestartMoveSchema]);

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function checkWinner(board: (PlayerRole | null)[]): { winner: PlayerRole; line: number[]; reason: string } | null {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a]!, line, reason: 'Three in a row' };
    }
  }
  return null;
}

function createInitialTtt(
  firstPlayer: PlayerRole = 'A',
  variant: TicTacToeVariant = 'classic',
  subRound = 1,
): TicTacToeState {
  return {
    board: Array(9).fill(null),
    turn: firstPlayer,
    xPlayer: firstPlayer,
    startingPlayer: firstPlayer,
    subRound,
    variant,
    moveOrder: { A: [], B: [] },
    moveHistory: [],
    lastMove: null,
    winner: null,
    winLine: null,
    winReason: null,
  };
}

export const ticTacToeEngine: GameEngine<TicTacToeState, unknown, TicTacToeState> = {
  id: 'tic_tac_toe',
  init(): TicTacToeState {
    return createInitialTtt('A', 'classic', 1);
  },
  validateAndApplyMove(state, player, rawMove): MoveResult<TicTacToeState> {
    const parsed = MoveSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_MOVE' };

    if ('action' in parsed.data) {
      const nextFirst: PlayerRole =
        parsed.data.firstPlayer ?? ((state.startingPlayer ?? 'A') === 'A' ? 'B' : 'A');
      const nextVariant: TicTacToeVariant = parsed.data.variant ?? state.variant ?? 'classic';
      const next = createInitialTtt(nextFirst, nextVariant, 1);
      return { state: next, valid: true, nextTurn: next.turn };
    }

    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };
    const { index } = parsed.data;
    if (state.board[index] !== null) return { state, valid: false, error: 'CELL_OCCUPIED' };

    const board = [...state.board];
    const variant = state.variant ?? 'classic';
    const moveOrder = {
      A: [...(state.moveOrder?.A ?? [])],
      B: [...(state.moveOrder?.B ?? [])],
    };

    if (variant === 'fading' && moveOrder[player].length >= 3) {
      const oldest = moveOrder[player].shift()!;
      board[oldest] = null;
    }

    board[index] = player;
    moveOrder[player].push(index);
    const mark: 'X' | 'O' = player === (state.xPlayer ?? 'A') ? 'X' : 'O';
    const moveHistory = [...(state.moveHistory ?? []), { index, player, mark }];

    const win = checkWinner(board);
    if (win) {
      return {
        state: {
          ...state,
          board,
          moveOrder,
          moveHistory,
          lastMove: index,
          winner: win.winner,
          winLine: win.line,
          winReason: win.reason,
        },
        valid: true,
        winner: win.winner,
        nextTurn: null,
      };
    }

    if (variant === 'classic' && board.every((c) => c !== null)) {
      // Auto-replay on draw and alternate who plays X each sub-round
      const nextStarter: PlayerRole = (state.xPlayer ?? 'A') === 'A' ? 'B' : 'A';
      return {
        state: createInitialTtt(nextStarter, variant, state.subRound + 1),
        valid: true,
        nextTurn: nextStarter,
      };
    }

    const nextTurn: PlayerRole = player === 'A' ? 'B' : 'A';
    return {
      state: { ...state, board, moveOrder, moveHistory, lastMove: index, turn: nextTurn },
      valid: true,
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
