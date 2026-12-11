import crypto from 'node:crypto';
import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

const FRUITS = ['apple', 'banana', 'cherry', 'grape', 'lemon', 'mango', 'orange', 'peach'] as const;
export type FruitType = (typeof FRUITS)[number];

export interface MatchingFruitState {
  tiles: FruitType[]; // 16 tiles
  matched: boolean[];
  flipped: number[]; // up to 2 indices currently flipped
  pendingReset: boolean;
  scores: { A: number; B: number };
  turn: PlayerRole;
  winner: PlayerRole | 'draw' | null;
}

export interface MaskedTile {
  status: 'hidden' | 'flipped' | 'matched';
  fruit?: FruitType;
}

export interface MatchingFruitPublicState {
  tiles: MaskedTile[];
  scores: { A: number; B: number };
  turn: PlayerRole;
  winner: PlayerRole | 'draw' | null;
}

const MoveSchema = z.object({ index: z.number().int().min(0).max(15) });

export const matchingFruitEngine: GameEngine<
  MatchingFruitState,
  { index: number },
  MatchingFruitPublicState
> = {
  id: 'matching_fruit',
  init(): MatchingFruitState {
    const deck: FruitType[] = [...FRUITS, ...FRUITS];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return {
      tiles: deck,
      matched: Array(16).fill(false),
      flipped: [],
      pendingReset: false,
      scores: { A: 0, B: 0 },
      turn: 'A',
      winner: null,
    };
  },
  validateAndApplyMove(state, player, rawMove): MoveResult<MatchingFruitState> {
    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.pendingReset) return { state, valid: false, error: 'WAIT_FOR_FLIP_BACK' };
    if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };
    const parsed = MoveSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_MOVE' };

    const { index } = parsed.data;
    if (state.matched[index] || state.flipped.includes(index)) {
      return { state, valid: false, error: 'TILE_ALREADY_OPEN' };
    }

    const flipped = [...state.flipped, index];
    if (flipped.length === 1) {
      return { state: { ...state, flipped }, valid: true, nextTurn: player };
    }

    const [i1, i2] = flipped;
    if (state.tiles[i1] === state.tiles[i2]) {
      const matched = [...state.matched];
      matched[i1] = true;
      matched[i2] = true;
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
          flipped: [],
          scores,
          winner,
        },
        valid: true,
        winner,
        nextTurn: winner ? null : player,
      };
    }

    // Mismatch: keep flipped for 1200ms then flip back
    return {
      state: { ...state, flipped, pendingReset: true },
      valid: true,
      nextTurn: null,
      scheduleMs: 1200,
    };
  },
  onScheduledTick(state): MoveResult<MatchingFruitState> {
    if (!state.pendingReset) return { state, valid: true };
    const nextTurn: PlayerRole = state.turn === 'A' ? 'B' : 'A';
    return {
      state: { ...state, flipped: [], pendingReset: false, turn: nextTurn },
      valid: true,
      nextTurn,
    };
  },
  maskStateForPlayer(state): MatchingFruitPublicState {
    return {
      tiles: state.tiles.map((fruit, idx) => {
        if (state.matched[idx]) return { status: 'matched', fruit };
        if (state.flipped.includes(idx)) return { status: 'flipped', fruit };
        return { status: 'hidden' };
      }),
      scores: state.scores,
      turn: state.turn,
      winner: state.winner,
    };
  },
  getCurrentTurn(state) {
    return state.winner || state.pendingReset ? null : state.turn;
  },
};
