import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

export interface TicTacToeState {
  board: (PlayerRole | null)[];
  turn: PlayerRole;
  subRound: number;
  winner: PlayerRole | null;
  winLine?: number[] | null;
  winReason?: string | null;
}

const MoveSchema = z.object({ index: z.number().int().min(0).max(8) });

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function checkWinner(board: (PlayerRole | null)[]): { winner: PlayerRole; line: number[] } | null {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a]!, line };
    }
  }
  return null;
}

export const ticTacToeEngine: GameEngine<TicTacToeState, { index: number }, TicTacToeState> = {
  id: 'tic_tac_toe',
  init(): TicTacToeState {
    return { board: Array(9).fill(null), turn: 'A', subRound: 1, winner: null, winLine: null, winReason: null };
  },
  validateAndApplyMove(state, player, rawMove): MoveResult<TicTacToeState> {
    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };
    const parsed = MoveSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_MOVE' };
    const { index } = parsed.data;
    if (state.board[index] !== null) return { state, valid: false, error: 'CELL_OCCUPIED' };

    const board = [...state.board];
    board[index] = player;
    const win = checkWinner(board);
    if (win) {
      return {
        state: { ...state, board, winner: win.winner, winLine: win.line, winReason: 'Three in a row' },
        valid: true,
        winner: win.winner,
        nextTurn: null,
      };
    }

    if (board.every((c) => c !== null)) {
      // Instant auto-replay on draw
      return {
        state: {
          board: Array(9).fill(null),
          turn: player === 'A' ? 'B' : 'A',
          subRound: state.subRound + 1,
          winner: null,
        },
        valid: true,
        nextTurn: player === 'A' ? 'B' : 'A',
      };
    }

    const nextTurn: PlayerRole = player === 'A' ? 'B' : 'A';
    return {
      state: { ...state, board, turn: nextTurn },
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
