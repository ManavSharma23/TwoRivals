import crypto from 'node:crypto';
import { PlayerRole } from '@tworivals/shared';
import { C4_COLS, C4_ROWS, Connect4Difficulty, dropRow, findWinLine } from '../games/connect4.js';

type Grid = (PlayerRole | null)[][];

const CENTER_ORDER = [3, 2, 4, 1, 5, 0, 6];

function validCols(grid: Grid): number[] {
  return CENTER_ORDER.filter((c) => grid[0][c] === null);
}

function play(grid: Grid, col: number, p: PlayerRole): Grid {
  const g = grid.map((r) => [...r]);
  g[dropRow(g, col)][col] = p;
  return g;
}

function winningCol(grid: Grid, p: PlayerRole): number | null {
  for (const c of validCols(grid)) {
    if (findWinLine(play(grid, c, p))?.player === p) return c;
  }
  return null;
}

function scoreWindow(cells: (PlayerRole | null)[], me: PlayerRole, opp: PlayerRole): number {
  const mine = cells.filter((x) => x === me).length;
  const theirs = cells.filter((x) => x === opp).length;
  const empty = cells.filter((x) => x === null).length;
  if (mine === 4) return 1000;
  if (mine === 3 && empty === 1) return 6;
  if (mine === 2 && empty === 2) return 2;
  if (theirs === 3 && empty === 1) return -8;
  if (theirs === 2 && empty === 2) return -1;
  return 0;
}

function evaluate(grid: Grid, me: PlayerRole): number {
  const opp: PlayerRole = me === 'A' ? 'B' : 'A';
  let score = 0;
  for (let r = 0; r < C4_ROWS; r++) if (grid[r][3] === me) score += 3;
  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c < C4_COLS; c++) {
      if (c + 3 < C4_COLS)
        score += scoreWindow([0, 1, 2, 3].map((k) => grid[r][c + k]), me, opp);
      if (r + 3 < C4_ROWS)
        score += scoreWindow([0, 1, 2, 3].map((k) => grid[r + k][c]), me, opp);
      if (r + 3 < C4_ROWS && c + 3 < C4_COLS)
        score += scoreWindow([0, 1, 2, 3].map((k) => grid[r + k][c + k]), me, opp);
      if (r + 3 < C4_ROWS && c - 3 >= 0)
        score += scoreWindow([0, 1, 2, 3].map((k) => grid[r + k][c - k]), me, opp);
    }
  }
  return score;
}

function minimax(
  grid: Grid,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  me: PlayerRole
): number {
  const opp: PlayerRole = me === 'A' ? 'B' : 'A';
  const win = findWinLine(grid);
  if (win) return win.player === me ? 100_000 + depth : -100_000 - depth;
  const cols = validCols(grid);
  if (cols.length === 0) return 0;
  if (depth === 0) return evaluate(grid, me);

  if (maximizing) {
    let best = -Infinity;
    for (const c of cols) {
      best = Math.max(best, minimax(play(grid, c, me), depth - 1, alpha, beta, false, me));
      alpha = Math.max(alpha, best);
      if (alpha >= beta) break;
    }
    return best;
  }
  let best = Infinity;
  for (const c of cols) {
    best = Math.min(best, minimax(play(grid, c, opp), depth - 1, alpha, beta, true, me));
    beta = Math.min(beta, best);
    if (alpha >= beta) break;
  }
  return best;
}

export function pickConnect4Col(
  grid: Grid,
  me: PlayerRole,
  difficulty: Connect4Difficulty = 'medium'
): number | null {
  const cols = validCols(grid);
  if (cols.length === 0) return null;
  const opp: PlayerRole = me === 'A' ? 'B' : 'A';

  if (difficulty === 'easy') {
    // Takes an obvious win half the time, otherwise plays randomly.
    const win = winningCol(grid, me);
    if (win !== null && crypto.randomInt(0, 2) === 0) return win;
    return cols[crypto.randomInt(0, cols.length)];
  }

  if (difficulty === 'medium') {
    const win = winningCol(grid, me);
    if (win !== null) return win;
    const block = winningCol(grid, opp);
    if (block !== null) return block;
    // Avoid handing the opponent a win directly above our disc.
    const safe = cols.filter((c) => winningCol(play(grid, c, me), opp) === null);
    const pool = safe.length > 0 ? safe : cols;
    // Lean toward the centre with a bit of randomness.
    const weighted = pool.flatMap((c) => Array(4 - Math.min(3, Math.abs(3 - c))).fill(c));
    return weighted[crypto.randomInt(0, weighted.length)];
  }

  // hard: alpha-beta minimax
  let bestCol = cols[0];
  let bestScore = -Infinity;
  for (const c of cols) {
    const s = minimax(play(grid, c, me), 5, -Infinity, Infinity, false, me);
    if (s > bestScore) {
      bestScore = s;
      bestCol = c;
    }
  }
  return bestCol;
}
