import crypto from 'node:crypto';
import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

const FRUITS = [
  'apple',
  'banana',
  'cherry',
  'grape',
  'lemon',
  'mango',
  'orange',
  'peach',
  'watermelon',
  'strawberry',
  'pineapple',
  'kiwi',
  'coconut',
  'blueberry',
  'pear',
  'avocado',
  'melon',
  'plum',
] as const;

export type FruitType = (typeof FRUITS)[number];
export type MatchingGridSize = '4x3' | '4x4' | '6x4' | '6x6';
export type MatchingDifficulty = 'easy' | 'medium' | 'hard';

export const GRID_DIMENSIONS: Record<MatchingGridSize, { cols: number; rows: number; pairs: number }> = {
  '4x3': { cols: 4, rows: 3, pairs: 6 },
  '4x4': { cols: 4, rows: 4, pairs: 8 },
  '6x4': { cols: 6, rows: 4, pairs: 12 },
  '6x6': { cols: 6, rows: 6, pairs: 18 },
};

export interface MatchingFruitState {
  tiles: FruitType[];
  matched: boolean[];
  matchedBy: (PlayerRole | null)[];
  lastMatchedPair?: [number, number] | null;
  flipped: number[];
  seenIndices: number[];
  pendingReset: boolean;
  lastOutcome: 'match' | 'mismatch' | null;
  moves: number;
  peekActive?: boolean;
  peekUsed?: boolean;
  scores: { A: number; B: number };
  turn: PlayerRole;
  gridSize: MatchingGridSize;
  difficulty: MatchingDifficulty;
  winner: PlayerRole | 'draw' | null;
}

export interface MaskedTile {
  status: 'hidden' | 'flipped' | 'matched';
  fruit?: FruitType;
  owner?: PlayerRole | null;
}

export interface MatchingFruitPublicState {
  tiles: MaskedTile[];
  scores: { A: number; B: number };
  turn: PlayerRole;
  pendingReset: boolean;
  lastOutcome: 'match' | 'mismatch' | null;
  lastMatchedPair?: [number, number] | null;
  peekActive?: boolean;
  peekUsed?: boolean;
  moves: number;
  gridSize: MatchingGridSize;
  difficulty: MatchingDifficulty;
  winner: PlayerRole | 'draw' | null;
}

const FlipSchema = z.object({ index: z.number().int().min(0).max(35) });
const PeekSchema = z.object({ action: z.literal('peek') });
const RestartSchema = z.object({
  action: z.literal('restart'),
  gridSize: z.enum(['4x3', '4x4', '6x4', '6x6']).optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
});
const MoveSchema = z.union([FlipSchema, PeekSchema, RestartSchema]);

function buildDeck(gridSize: MatchingGridSize): FruitType[] {
  const { pairs } = GRID_DIMENSIONS[gridSize];
  const chosen = FRUITS.slice(0, pairs);
  const deck: FruitType[] = [...chosen, ...chosen];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function createInitialState(
  gridSize: MatchingGridSize = '4x4',
  difficulty: MatchingDifficulty = 'medium'
): MatchingFruitState {
  const deck = buildDeck(gridSize);
  return {
    tiles: deck,
    matched: Array(deck.length).fill(false),
    matchedBy: Array(deck.length).fill(null),
    flipped: [],
    seenIndices: [],
    pendingReset: false,
    lastOutcome: null,
    moves: 0,
    scores: { A: 0, B: 0 },
    turn: 'A',
    gridSize,
    difficulty,
    winner: null,
  };
}

export const matchingFruitEngine: GameEngine<
  MatchingFruitState,
  unknown,
  MatchingFruitPublicState
> = {
  id: 'matching_fruit',
  init(): MatchingFruitState {
    return createInitialState('4x4', 'medium');
  },
  validateAndApplyMove(state, player, rawMove): MoveResult<MatchingFruitState> {
    const parsed = MoveSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_MOVE' };

    if ('action' in parsed.data) {
      if (parsed.data.action === 'peek') {
        if (state.winner || state.pendingReset || state.peekActive || state.peekUsed || state.moves > 0 || state.flipped.length > 0) {
          return { state, valid: false, error: 'PEEK_UNAVAILABLE' };
        }
        return {
          state: { ...state, peekActive: true, peekUsed: true },
          valid: true,
          nextTurn: null,
          scheduleMs: 1100,
        };
      }
      const next = createInitialState(
        parsed.data.gridSize ?? state.gridSize ?? '4x4',
        parsed.data.difficulty ?? state.difficulty ?? 'medium'
      );
      return { state: next, valid: true, nextTurn: next.turn };
    }

    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.pendingReset || state.peekActive) return { state, valid: false, error: 'WAIT_FOR_FLIP_BACK' };
    if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };

    const { index } = parsed.data;
    if (index < 0 || index >= state.tiles.length) {
      return { state, valid: false, error: 'INVALID_MOVE' };
    }
    if (state.matched[index] || state.flipped.includes(index)) {
      return { state, valid: false, error: 'TILE_ALREADY_OPEN' };
    }

    const seenSet = new Set(state.seenIndices ?? []);
    seenSet.add(index);
    const seenIndices = Array.from(seenSet);

    const flipped = [...state.flipped, index];
    if (flipped.length === 1) {
      return {
        state: { ...state, flipped, seenIndices, lastOutcome: null },
        valid: true,
        nextTurn: player,
      };
    }

    const [i1, i2] = flipped;
    const moves = (state.moves ?? 0) + 1;
    if (state.tiles[i1] === state.tiles[i2]) {
      const matched = [...state.matched];
      matched[i1] = true;
      matched[i2] = true;
      const matchedBy = [...(state.matchedBy ?? Array(state.tiles.length).fill(null))];
      matchedBy[i1] = player;
      matchedBy[i2] = player;
      const scores = { ...state.scores, [player]: state.scores[player] + 1 };
      const allMatched = matched.every(Boolean);
      let winner: PlayerRole | 'draw' | null = null;
      if (allMatched) {
        winner = scores.A > scores.B ? 'A' : scores.B > scores.A ? 'B' : 'draw';
      }
      return {
        state: {
          ...state,
          matched,
          matchedBy,
          flipped: [],
          seenIndices,
          lastOutcome: 'match',
          lastMatchedPair: [i1, i2],
          moves,
          scores,
          winner,
        },
        valid: true,
        winner,
        nextTurn: winner ? null : player,
      };
    }

    // Mismatch: keep flipped for 1100ms then flip back
    return {
      state: {
        ...state,
        flipped,
        seenIndices,
        pendingReset: true,
        lastOutcome: 'mismatch',
        moves,
      },
      valid: true,
      nextTurn: null,
      scheduleMs: 1100,
    };
  },
  onScheduledTick(state): MoveResult<MatchingFruitState> {
    if (state.peekActive) {
      return {
        state: { ...state, peekActive: false },
        valid: true,
        nextTurn: state.turn,
      };
    }
    if (!state.pendingReset) return { state, valid: true };
    const nextTurn: PlayerRole = state.turn === 'A' ? 'B' : 'A';
    return {
      state: {
        ...state,
        flipped: [],
        pendingReset: false,
        lastOutcome: null,
        turn: nextTurn,
      },
      valid: true,
      nextTurn,
    };
  },
  maskStateForPlayer(state): MatchingFruitPublicState {
    const matchedBy = state.matchedBy ?? Array(state.tiles.length).fill(null);
    return {
      tiles: state.tiles.map((fruit, idx) => {
        if (state.matched[idx]) {
          return { status: 'matched', fruit, owner: matchedBy[idx] };
        }
        if (state.peekActive || state.flipped.includes(idx)) return { status: 'flipped', fruit };
        return { status: 'hidden' };
      }),
      scores: state.scores,
      turn: state.turn,
      pendingReset: state.pendingReset,
      lastOutcome: state.lastOutcome ?? null,
      lastMatchedPair: state.lastMatchedPair ?? null,
      peekActive: Boolean(state.peekActive),
      peekUsed: Boolean(state.peekUsed),
      moves: state.moves ?? 0,
      gridSize: state.gridSize ?? '4x4',
      difficulty: state.difficulty ?? 'medium',
      winner: state.winner,
    };
  },
  getCurrentTurn(state) {
    return state.winner || state.pendingReset || state.peekActive ? null : state.turn;
  },
};
