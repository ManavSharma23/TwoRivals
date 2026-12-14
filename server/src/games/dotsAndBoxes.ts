import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

export type DotsSize = 3 | 4 | 5;
export type DotsDifficulty = 'easy' | 'medium' | 'hard';

export interface DotsEdgeMove {
  type: 'h' | 'v';
  row: number;
  col: number;
}

export interface DotsHistoryEntry extends DotsEdgeMove {
  player: PlayerRole;
  closed: number;
}

export interface DotsAndBoxesState {
  size: DotsSize;
  hEdges: (PlayerRole | null)[][]; // (size + 1) rows x size cols
  vEdges: (PlayerRole | null)[][]; // size rows x (size + 1) cols
  boxes: (PlayerRole | null)[][]; // size rows x size cols
  scores: { A: number; B: number };
  turn: PlayerRole;
  startingPlayer: PlayerRole;
  round: number;
  winner: PlayerRole | 'draw' | null;
  winReason?: string | null;
  lastEdge: (DotsEdgeMove & { player: PlayerRole }) | null;
  lastClosedCount: number;
  lastCapturedBoxes?: [number, number][];
  history: DotsHistoryEntry[];
  difficulty: DotsDifficulty;
}

const EdgeMoveSchema = z.object({
  type: z.enum(['h', 'v']),
  row: z.number().int().min(0).max(5),
  col: z.number().int().min(0).max(5),
});

const ActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('undo') }),
  z.object({
    action: z.literal('restart'),
    firstPlayer: z.enum(['A', 'B']).optional(),
    size: z.union([z.literal(3), z.literal(4), z.literal(5)]).optional(),
    difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  }),
]);

const MoveSchema = z.union([EdgeMoveSchema, ActionSchema]);

function createEmptyBoard(
  size: DotsSize = 3,
  difficulty: DotsDifficulty = 'medium',
  startingPlayer: PlayerRole = 'A',
  round = 1
): DotsAndBoxesState {
  return {
    size,
    hEdges: Array.from({ length: size + 1 }, () => Array(size).fill(null)),
    vEdges: Array.from({ length: size }, () => Array(size + 1).fill(null)),
    boxes: Array.from({ length: size }, () => Array(size).fill(null)),
    scores: { A: 0, B: 0 },
    turn: startingPlayer,
    startingPlayer,
    round,
    winner: null,
    winReason: null,
    lastEdge: null,
    lastClosedCount: 0,
    history: [],
    difficulty,
  };
}

export const dotsAndBoxesEngine: GameEngine<
  DotsAndBoxesState,
  unknown,
  DotsAndBoxesState
> = {
  id: 'dots_and_boxes',
  init(): DotsAndBoxesState {
    return createEmptyBoard(4, 'medium');
  },
  validateAndApplyMove(state, player, rawMove): MoveResult<DotsAndBoxesState> {
    const parsed = MoveSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_MOVE' };

    if ('action' in parsed.data) {
      const act = parsed.data;
      if (act.action === 'restart') {
        const swapFirst = act.size === undefined && act.difficulty === undefined;
        const nextStarter: PlayerRole =
          act.firstPlayer ??
          (swapFirst
            ? (state.startingPlayer ?? 'A') === 'A'
              ? 'B'
              : 'A'
            : 'A');
        const nextRound = swapFirst ? (state.round ?? 1) + 1 : 1;
        const next = createEmptyBoard(
          act.size ?? state.size ?? 3,
          act.difficulty ?? state.difficulty ?? 'medium',
          nextStarter,
          nextRound
        );
        return { state: next, valid: true, nextTurn: next.turn };
      }

      // undo: allow rolling back the requesting player's last non-capturing move
      if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
      if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };
      const history = state.history ?? [];
      const lastPlayerIdx = history.map((h) => h.player).lastIndexOf(player);
      if (lastPlayerIdx === -1) return { state, valid: false, error: 'NOTHING_TO_UNDO' };
      if (history[lastPlayerIdx].closed > 0) {
        return { state, valid: false, error: 'CANNOT_UNDO_CAPTURE' };
      }

      const trimmed = history.slice(0, lastPlayerIdx);
      const rebuilt = createEmptyBoard(state.size ?? 3, state.difficulty ?? 'medium');
      let cur = rebuilt;
      for (const h of trimmed) {
        cur = dotsAndBoxesEngine.validateAndApplyMove(
          cur,
          h.player,
          { type: h.type, row: h.row, col: h.col },
          0
        ).state;
      }
      return {
        state: { ...cur, turn: player },
        valid: true,
        nextTurn: player,
      };
    }

    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };

    const size = state.size ?? 3;
    const { type, row, col } = parsed.data;
    const hEdges = state.hEdges.map((r) => [...r]);
    const vEdges = state.vEdges.map((r) => [...r]);
    const boxes = state.boxes.map((r) => [...r]);

    if (type === 'h') {
      if (row > size || col >= size || hEdges[row][col] !== null) {
        return { state, valid: false, error: 'INVALID_EDGE' };
      }
      hEdges[row][col] = player;
    } else {
      if (row >= size || col > size || vEdges[row][col] !== null) {
        return { state, valid: false, error: 'INVALID_EDGE' };
      }
      vEdges[row][col] = player;
    }

    let closed = 0;
    const capturedBoxes: [number, number][] = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (
          boxes[r][c] === null &&
          hEdges[r][c] !== null &&
          hEdges[r + 1][c] !== null &&
          vEdges[r][c] !== null &&
          vEdges[r][c + 1] !== null
        ) {
          boxes[r][c] = player;
          capturedBoxes.push([r, c]);
          closed++;
        }
      }
    }

    const scores = { ...state.scores, [player]: state.scores[player] + closed };
    const totalClosed = scores.A + scores.B;
    const totalBoxes = size * size;
    let winner: PlayerRole | 'draw' | null = null;
    let winReason: string | null = null;
    if (totalClosed === totalBoxes) {
      winner = scores.A > scores.B ? 'A' : scores.B > scores.A ? 'B' : 'draw';
      const hi = Math.max(scores.A, scores.B);
      const lo = Math.min(scores.A, scores.B);
      winReason = winner === 'draw' ? `${hi}–${lo} draw` : `${hi}–${lo} boxes`;
    }
    const nextTurn: PlayerRole = closed > 0 ? player : player === 'A' ? 'B' : 'A';
    const history = [...(state.history ?? []), { type, row, col, player, closed }];

    return {
      state: {
        ...state,
        size,
        hEdges,
        vEdges,
        boxes,
        scores,
        turn: nextTurn,
        winner,
        winReason,
        lastEdge: { type, row, col, player },
        lastClosedCount: closed,
        lastCapturedBoxes: capturedBoxes,
        history,
      },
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
