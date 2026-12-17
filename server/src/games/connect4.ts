import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

export type Connect4Difficulty = 'easy' | 'medium' | 'hard';
export type Connect4Mode = 'classic' | 'pop_out';

export interface Connect4State {
  grid: (PlayerRole | null)[][]; // 6 rows x 7 cols, row 0 = top
  turn: PlayerRole;
  winner: PlayerRole | 'draw' | null;
  lastMove: { row: number; col: number } | null;
  winLine: [number, number][] | null;
  winDirection?: 'horizontal' | 'vertical' | 'diagonal' | null;
  winReason?: string | null;
  history: { row: number; col: number; player: PlayerRole }[];
  startingPlayer: PlayerRole;
  difficulty: Connect4Difficulty;
  mode?: Connect4Mode;
  turnTimerSec?: 0 | 10;
  draws: number;
}

export const C4_ROWS = 6;
export const C4_COLS = 7;

const DropSchema = z.object({ col: z.number().int().min(0).max(6) });
const ActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('undo') }),
  z.object({ action: z.literal('pop_out'), col: z.number().int().min(0).max(6) }),
  z.object({
    action: z.literal('restart'),
    firstPlayer: z.enum(['A', 'B']).optional(),
    mode: z.enum(['classic', 'pop_out']).optional(),
    turnTimerSec: z.union([z.literal(0), z.literal(10)]).optional(),
  }),
  z.object({ action: z.literal('set_difficulty'), difficulty: z.enum(['easy', 'medium', 'hard']) }),
  z.object({ action: z.literal('set_timer'), turnTimerSec: z.union([z.literal(0), z.literal(10)]) }),
]);

function emptyGrid(): (PlayerRole | null)[][] {
  return Array.from({ length: C4_ROWS }, () => Array(C4_COLS).fill(null));
}

export type Connect4WinDirection = 'horizontal' | 'vertical' | 'diagonal';

export function findWinLine(
  grid: (PlayerRole | null)[][],
  preferPlayer?: PlayerRole
): { player: PlayerRole; line: [number, number][]; direction: Connect4WinDirection } | null {
  const dirs: [number, number, Connect4WinDirection][] = [
    [0, 1, 'horizontal'],
    [1, 0, 'vertical'],
    [1, 1, 'diagonal'],
    [1, -1, 'diagonal'],
  ];
  let fallback: { player: PlayerRole; line: [number, number][]; direction: Connect4WinDirection } | null = null;
  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c < C4_COLS; c++) {
      const p = grid[r][c];
      if (!p) continue;
      for (const [dr, dc, direction] of dirs) {
        const line: [number, number][] = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= C4_ROWS || nc < 0 || nc >= C4_COLS || grid[nr][nc] !== p) break;
          line.push([nr, nc]);
        }
        if (line.length === 4) {
          if (!preferPlayer || p === preferPlayer) return { player: p, line, direction };
          if (!fallback) fallback = { player: p, line, direction };
        }
      }
    }
  }
  return fallback;
}

export function dropRow(grid: (PlayerRole | null)[][], col: number): number {
  for (let r = C4_ROWS - 1; r >= 0; r--) {
    if (grid[r][col] === null) return r;
  }
  return -1;
}

export const connect4Engine: GameEngine<Connect4State, unknown, Connect4State> = {
  id: 'connect_4',
  init(): Connect4State {
    return {
      grid: emptyGrid(),
      turn: 'A',
      winner: null,
      lastMove: null,
      winLine: null,
      winDirection: null,
      winReason: null,
      history: [],
      startingPlayer: 'A',
      difficulty: 'medium',
      mode: 'classic',
      turnTimerSec: 0,
      draws: 0,
    };
  },
  validateAndApplyMove(state, player, rawMove): MoveResult<Connect4State> {
    const action = ActionSchema.safeParse(rawMove);
    if (action.success) {
      const a = action.data;
      if (a.action === 'set_difficulty') {
        return {
          state: { ...state, difficulty: a.difficulty },
          valid: true,
          nextTurn: state.winner ? null : state.turn,
        };
      }
      if (a.action === 'set_timer') {
        return {
          state: { ...state, turnTimerSec: a.turnTimerSec },
          valid: true,
          nextTurn: state.winner ? null : state.turn,
        };
      }
      if (a.action === 'restart') {
        const first: PlayerRole =
          a.firstPlayer ?? (state.startingPlayer === 'A' ? 'B' : 'A');
        return {
          state: {
            ...state,
            grid: emptyGrid(),
            turn: first,
            winner: null,
            lastMove: null,
            winLine: null,
            winDirection: null,
            winReason: null,
            history: [],
            startingPlayer: first,
            mode: a.mode ?? state.mode ?? 'classic',
            turnTimerSec: a.turnTimerSec ?? state.turnTimerSec ?? 0,
          },
          valid: true,
          nextTurn: first,
        };
      }
      if (a.action === 'pop_out') {
        if ((state.mode ?? 'classic') !== 'pop_out') {
          return { state, valid: false, error: 'NOT_POP_OUT_MODE' };
        }
        if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
        if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };
        const col = a.col;
        if (state.grid[C4_ROWS - 1][col] !== player) {
          return { state, valid: false, error: 'CANNOT_POP_COLUMN' };
        }
        const grid = state.grid.map((r) => [...r]);
        for (let r = C4_ROWS - 1; r > 0; r--) {
          grid[r][col] = grid[r - 1][col];
        }
        grid[0][col] = null;
        const win = findWinLine(grid, player);
        if (win) {
          return {
            state: {
              ...state,
              grid,
              lastMove: { row: C4_ROWS - 1, col },
              winner: win.player,
              winLine: win.line,
              winDirection: win.direction,
              winReason: `Four in a row (${win.direction})`,
            },
            valid: true,
            winner: win.player,
            nextTurn: null,
          };
        }
        const nextTurn: PlayerRole = player === 'A' ? 'B' : 'A';
        return {
          state: {
            ...state,
            grid,
            turn: nextTurn,
            lastMove: { row: C4_ROWS - 1, col },
          },
          valid: true,
          nextTurn,
        };
      }
      // undo: roll back to before the requesting player's most recent disc
      if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
      if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };
      const idx = state.history.map((h) => h.player).lastIndexOf(player);
      if (idx === -1) return { state, valid: false, error: 'NOTHING_TO_UNDO' };
      const history = state.history.slice(0, idx);
      const grid = emptyGrid();
      for (const h of history) grid[h.row][h.col] = h.player;
      const last = history[history.length - 1];
      return {
        state: {
          ...state,
          grid,
          history,
          turn: player,
          lastMove: last ? { row: last.row, col: last.col } : null,
          winLine: null,
        },
        valid: true,
        nextTurn: player,
      };
    }

    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };
    const parsed = DropSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_MOVE' };
    const { col } = parsed.data;

    const row = dropRow(state.grid, col);
    if (row === -1) return { state, valid: false, error: 'COLUMN_FULL' };

    const grid = state.grid.map((r) => [...r]);
    grid[row][col] = player;
    const history = [...state.history, { row, col, player }];
    const base = { ...state, grid, history, lastMove: { row, col } };

    const win = findWinLine(grid);
    if (win) {
      return {
        state: {
          ...base,
          winner: win.player,
          winLine: win.line,
          winDirection: win.direction,
          winReason: `Four in a row (${win.direction})`,
        },
        valid: true,
        winner: win.player,
        nextTurn: null,
      };
    }
    if (grid[0].every((c) => c !== null)) {
      return {
        state: {
          ...base,
          winner: 'draw',
          winDirection: null,
          winReason: 'Board full, draw',
          draws: state.draws + 1,
        },
        valid: true,
        winner: 'draw',
        nextTurn: null,
      };
    }

    const nextTurn: PlayerRole = player === 'A' ? 'B' : 'A';
    return { state: { ...base, turn: nextTurn }, valid: true, nextTurn };
  },
  maskStateForPlayer(state) {
    return state;
  },
  getCurrentTurn(state) {
    return state.winner ? null : state.turn;
  },
};
