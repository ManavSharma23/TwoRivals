import crypto from 'node:crypto';
import { PlayerRole } from '@tworivals/shared';
import { DotsAndBoxesState, DotsEdgeMove } from '../games/dotsAndBoxes.js';

function countBoxSides(
  hEdges: (PlayerRole | null)[][],
  vEdges: (PlayerRole | null)[][],
  r: number,
  c: number
): number {
  let count = 0;
  if (hEdges[r][c] !== null) count++;
  if (hEdges[r + 1][c] !== null) count++;
  if (vEdges[r][c] !== null) count++;
  if (vEdges[r][c + 1] !== null) count++;
  return count;
}

function getAllAvailableEdges(state: DotsAndBoxesState): DotsEdgeMove[] {
  const size = state.size ?? 3;
  const moves: DotsEdgeMove[] = [];
  for (let r = 0; r <= size; r++) {
    for (let c = 0; c < size; c++) {
      if (state.hEdges[r][c] === null) moves.push({ type: 'h', row: r, col: c });
    }
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size; c++) {
      if (state.vEdges[r][c] === null) moves.push({ type: 'v', row: r, col: c });
    }
  }
  return moves;
}

function adjacentBoxes(edge: DotsEdgeMove, size: number): [number, number][] {
  const res: [number, number][] = [];
  if (edge.type === 'h') {
    if (edge.row > 0) res.push([edge.row - 1, edge.col]);
    if (edge.row < size) res.push([edge.row, edge.col]);
  } else {
    if (edge.col > 0) res.push([edge.row, edge.col - 1]);
    if (edge.col < size) res.push([edge.row, edge.col]);
  }
  return res;
}

function simulateChainLength(
  hEdgesIn: (PlayerRole | null)[][],
  vEdgesIn: (PlayerRole | null)[][],
  size: number,
  firstEdge: DotsEdgeMove
): number {
  const hEdges = hEdgesIn.map((r) => [...r]);
  const vEdges = vEdgesIn.map((r) => [...r]);
  if (firstEdge.type === 'h') hEdges[firstEdge.row][firstEdge.col] = 'B';
  else vEdges[firstEdge.row][firstEdge.col] = 'B';

  let captured = 0;
  let progress = true;
  while (progress) {
    progress = false;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (countBoxSides(hEdges, vEdges, r, c) === 3) {
          if (hEdges[r][c] === null) hEdges[r][c] = 'B';
          else if (hEdges[r + 1][c] === null) hEdges[r + 1][c] = 'B';
          else if (vEdges[r][c] === null) vEdges[r][c] = 'B';
          else if (vEdges[r][c + 1] === null) vEdges[r][c + 1] = 'B';
          captured++;
          progress = true;
        }
      }
    }
  }
  return captured;
}

export function pickDotsAndBoxesMove(state: DotsAndBoxesState): DotsEdgeMove | null {
  const size = state.size ?? 3;
  const moves = getAllAvailableEdges(state);
  if (moves.length === 0) return null;

  const diff = state.difficulty ?? 'medium';

  // 1. Capturing moves (box already has 3 sides)
  const capturingMoves = moves.filter((m) =>
    adjacentBoxes(m, size).some(([r, c]) => countBoxSides(state.hEdges, state.vEdges, r, c) === 3)
  );

  // Safe moves (do not create a 3-sided box)
  const safeMoves = moves.filter((m) =>
    adjacentBoxes(m, size).every(([r, c]) => countBoxSides(state.hEdges, state.vEdges, r, c) < 2)
  );

  if (diff === 'easy') {
    if (capturingMoves.length > 0) {
      return capturingMoves[crypto.randomInt(0, capturingMoves.length)];
    }
    return moves[crypto.randomInt(0, moves.length)];
  }

  if (diff === 'medium') {
    if (capturingMoves.length > 0) {
      return capturingMoves[crypto.randomInt(0, capturingMoves.length)];
    }
    if (safeMoves.length > 0) {
      return safeMoves[crypto.randomInt(0, safeMoves.length)];
    }
    return moves[crypto.randomInt(0, moves.length)];
  }

  // Hard: double-cross sacrifice when no safe moves remain and taking a chain of 2+
  if (capturingMoves.length > 0) {
    // If no safe moves remain and exactly 2 boxes left in current chain and more chains exist,
    // consider double-cross if capturing the first leaves a 2-box chain to sacrifice.
    if (safeMoves.length === 0 && capturingMoves.length === 1 && moves.length > 3) {
      const cap = capturingMoves[0];
      const chainTotal = simulateChainLength(state.hEdges, state.vEdges, size, cap);
      if (chainTotal === 2) {
        // Double-cross: look for a non-capturing edge that gives away 2 boxes so bot wins the bigger chain
        const sacrifice = moves.find((m) => m !== cap);
        if (sacrifice) {
          const oppGain = simulateChainLength(state.hEdges, state.vEdges, size, sacrifice);
          if (oppGain <= 2) return sacrifice;
        }
      }
    }
    return capturingMoves[crypto.randomInt(0, capturingMoves.length)];
  }

  if (safeMoves.length > 0) {
    return safeMoves[crypto.randomInt(0, safeMoves.length)];
  }

  // Forced to open a chain: pick the move that yields the shortest chain for opponent
  let bestMove = moves[0];
  let bestChain = Infinity;
  for (const m of moves) {
    const chain = simulateChainLength(state.hEdges, state.vEdges, size, m);
    if (chain < bestChain) {
      bestChain = chain;
      bestMove = m;
    }
  }
  return bestMove;
}
