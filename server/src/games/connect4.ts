import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

export interface Connect4State {
  grid: (PlayerRole | null)[][]; // 6 rows x 7 cols
  turn: PlayerRole;
  winner: PlayerRole | 'draw' | null;
}

const MoveSchema = z.object({ col: z.number().int().min(0).max(6) });

function checkConnect4Winner(grid: (PlayerRole | null)[][]): PlayerRole | null {
  const rows = 6;
  const cols = 7;
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = grid[r][c];
      if (!p) continue;
      for (const [dr, dc] of dirs) {
        let count = 1;
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || grid[nr][nc] !== p) break;
          count++;
        }
        if (count === 4) return p;
      }
    }
  }
  return null;
}

export const connect4Engine: GameEngine<Connect4State, { col: number }, Connect4State> = {
  id: 'connect_4',
  init(): Connect4State {
    return {
      grid: Array.from({ length: 6 }, () => Array(7).fill(null)),
      turn: 'A',
      winner: null,
    };
  },
  validateAndApplyMove(state, player, rawMove): MoveResult<Connect4State> {
    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };
    const parsed = MoveSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_MOVE' };
    const { col } = parsed.data;

    let targetRow = -1;
    for (let r = 5; r >= 0; r--) {
      if (state.grid[r][col] === null) {
        targetRow = r;
        break;
      }
    }
    if (targetRow === -1) return { state, valid: false, error: 'COLUMN_FULL' };

    const grid = state.grid.map((row) => [...row]);
    grid[targetRow][col] = player;

    const win = checkConnect4Winner(grid);
    if (win) {
      return { state: { ...state, grid, winner: win }, valid: true, winner: win, nextTurn: null };
    }
    if (grid[0].every((c) => c !== null)) {
      return { state: { ...state, grid, winner: 'draw' }, valid: true, winner: 'draw', nextTurn: null };
    }

    const nextTurn: PlayerRole = player === 'A' ? 'B' : 'A';
    return { state: { ...state, grid, turn: nextTurn }, valid: true, nextTurn };
  },
  maskStateForPlayer(state) {
    return state;
  },
  getCurrentTurn(state) {
    return state.winner ? null : state.turn;
  },
};
