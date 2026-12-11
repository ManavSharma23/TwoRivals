import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

// 4x4 dots = 3x3 boxes (9 boxes), 12 horizontal edges + 12 vertical edges = 24 edges
export interface DotsAndBoxesState {
  hEdges: boolean[][]; // 4 rows x 3 cols
  vEdges: boolean[][]; // 3 rows x 4 cols
  boxes: (PlayerRole | null)[][]; // 3 rows x 3 cols
  scores: { A: number; B: number };
  turn: PlayerRole;
  winner: PlayerRole | null;
}

const MoveSchema = z.object({
  type: z.enum(['h', 'v']),
  row: z.number().int().min(0).max(3),
  col: z.number().int().min(0).max(3),
});

export const dotsAndBoxesEngine: GameEngine<
  DotsAndBoxesState,
  { type: 'h' | 'v'; row: number; col: number },
  DotsAndBoxesState
> = {
  id: 'dots_and_boxes',
  init(): DotsAndBoxesState {
    return {
      hEdges: Array.from({ length: 4 }, () => Array(3).fill(false)),
      vEdges: Array.from({ length: 3 }, () => Array(4).fill(false)),
      boxes: Array.from({ length: 3 }, () => Array(3).fill(null)),
      scores: { A: 0, B: 0 },
      turn: 'A',
      winner: null,
    };
  },
  validateAndApplyMove(state, player, rawMove): MoveResult<DotsAndBoxesState> {
    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };
    const parsed = MoveSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_MOVE' };

    const { type, row, col } = parsed.data;
    const hEdges = state.hEdges.map((r) => [...r]);
    const vEdges = state.vEdges.map((r) => [...r]);
    const boxes = state.boxes.map((r) => [...r]);

    if (type === 'h') {
      if (row > 3 || col > 2 || hEdges[row][col]) return { state, valid: false, error: 'INVALID_EDGE' };
      hEdges[row][col] = true;
    } else {
      if (row > 2 || col > 3 || vEdges[row][col]) return { state, valid: false, error: 'INVALID_EDGE' };
      vEdges[row][col] = true;
    }

    let closed = 0;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (boxes[r][c] === null && hEdges[r][c] && hEdges[r + 1][c] && vEdges[r][c] && vEdges[r][c + 1]) {
          boxes[r][c] = player;
          closed++;
        }
      }
    }

    const scores = { ...state.scores, [player]: state.scores[player] + closed };
    const totalClosed = scores.A + scores.B;
    const winner: PlayerRole | null =
      totalClosed === 9 ? (scores.A > scores.B ? 'A' : 'B') : null;
    const nextTurn: PlayerRole = closed > 0 ? player : player === 'A' ? 'B' : 'A';

    return {
      state: { hEdges, vEdges, boxes, scores, turn: nextTurn, winner },
      valid: true,
      winner,
      nextTurn: winner ? null : nextTurn,
    };
  },
  maskStateForPlayer(state) {
    return state;
  },
  getCurrentTurn(state) {
    return state.winner ? null : state.turn;
  },
};
