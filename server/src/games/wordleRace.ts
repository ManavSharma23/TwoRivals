import crypto from 'node:crypto';
import { z } from 'zod';
import {
  GameEngine,
  isValidWordleWord,
  MoveResult,
  PlayerRole,
  WORDLE_TARGET_WORDS,
} from '@tworivals/shared';

export const MAX_GUESSES = 6;
export const MATCH_DURATION_MS = 120_000; // 120-second shared match clock

export type TileState = 'correct' | 'present' | 'absent';
export type LetterEval = TileState;
export type WordleDifficulty = 'easy' | 'medium' | 'hard';
export type WordleEndReason =
  | 'solved'
  | 'most_greens'
  | 'fewest_guesses'
  | 'earliest_best_row'
  | 'draw';

export interface WordleGuess {
  word: string;
  evals: TileState[];
}

export interface WordleRaceState {
  target: string;
  guesses: { A: WordleGuess[]; B: WordleGuess[] };
  hints?: Partial<Record<PlayerRole, { index: number; letter: string }>>;
  clockStarted?: boolean;
  matchDeadlineMs: number;
  difficulty: WordleDifficulty;
  winner: PlayerRole | 'draw' | null;
  endReason?: WordleEndReason;
}

export interface WordleRacePublicState {
  myGuesses: WordleGuess[];
  oppEvals: TileState[][];
  myHint?: { index: number; letter: string } | null;
  clockStarted?: boolean;
  matchDeadlineMs: number;
  difficulty: WordleDifficulty;
  winner: PlayerRole | 'draw' | null;
  endReason?: WordleEndReason;
  /** Only revealed once the match has ended (winner !== null) */
  targetWord?: string;
}

const GuessMoveSchema = z.object({
  word: z.string().trim().toUpperCase().regex(/^[A-Z]{5}$/),
});

const ActionMoveSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('restart'),
    difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  }),
  z.object({ action: z.literal('start_clock') }),
  z.object({ action: z.literal('hint') }),
  z.object({ action: z.literal('round_timeout') }),
  z.object({ action: z.literal('timeout') }),
]);

const MoveSchema = z.union([GuessMoveSchema, ActionMoveSchema]);

/** Exact two-pass duplicate-letter-safe tile evaluation */
export function evaluateGuess(guess: string, target: string): TileState[] {
  const g = guess.toUpperCase();
  const t = target.toUpperCase();
  const result: TileState[] = Array(5).fill('absent');
  const remaining: Record<string, number> = {};

  // Pass 1: Mark exact matches (green) and count unmatched target letters
  for (let i = 0; i < 5; i++) {
    if (g[i] === t[i]) {
      result[i] = 'correct';
    } else {
      remaining[t[i]] = (remaining[t[i]] || 0) + 1;
    }
  }

  // Pass 2: Mark misplaced letters (yellow) only if count remains > 0
  for (let i = 0; i < 5; i++) {
    if (result[i] === 'correct') continue;
    const ch = g[i];
    if (remaining[ch] && remaining[ch] > 0) {
      result[i] = 'present';
      remaining[ch]--;
    }
  }

  return result;
}

export function countUniqueGreens(guesses: WordleGuess[]): number {
  const locked = new Set<number>();
  for (const g of guesses) {
    for (let i = 0; i < 5; i++) {
      if (g.evals[i] === 'correct') locked.add(i);
    }
  }
  return locked.size;
}

function earliestBestRow(guesses: WordleGuess[]): number {
  let bestCount = -1;
  let bestRow = Infinity;
  guesses.forEach((g, idx) => {
    const greens = g.evals.filter((e) => e === 'correct').length;
    if (greens > bestCount) {
      bestCount = greens;
      bestRow = idx;
    }
  });
  return bestCount > 0 ? bestRow : Infinity;
}

export function resolveTieBreak(state: WordleRaceState): {
  winner: PlayerRole | 'draw';
  reason: WordleEndReason;
} {
  const greensA = countUniqueGreens(state.guesses.A);
  const greensB = countUniqueGreens(state.guesses.B);
  if (greensA !== greensB) {
    return { winner: greensA > greensB ? 'A' : 'B', reason: 'most_greens' };
  }

  const lenA = state.guesses.A.length;
  const lenB = state.guesses.B.length;
  if (lenA !== lenB) {
    return { winner: lenA < lenB ? 'A' : 'B', reason: 'fewest_guesses' };
  }

  const rowA = earliestBestRow(state.guesses.A);
  const rowB = earliestBestRow(state.guesses.B);
  if (rowA !== rowB) {
    return { winner: rowA < rowB ? 'A' : 'B', reason: 'earliest_best_row' };
  }

  return { winner: 'draw', reason: 'draw' };
}

function createInitialState(
  difficulty: WordleDifficulty = 'medium',
  nowMs = Date.now()
): WordleRaceState {
  const target = WORDLE_TARGET_WORDS[crypto.randomInt(0, WORDLE_TARGET_WORDS.length)];
  return {
    target,
    guesses: { A: [], B: [] },
    hints: {},
    clockStarted: false,
    matchDeadlineMs: nowMs + MATCH_DURATION_MS,
    difficulty,
    winner: null,
  };
}

export const wordleRaceEngine: GameEngine<
  WordleRaceState,
  unknown,
  WordleRacePublicState
> = {
  id: 'wordle_race',
  init(): WordleRaceState {
    return createInitialState('medium');
  },
  validateAndApplyMove(state, player, rawMove, nowMs): MoveResult<WordleRaceState> {
    const parsed = MoveSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_WORD' };

    if ('action' in parsed.data) {
      if (parsed.data.action === 'restart') {
        const next = createInitialState(
          parsed.data.difficulty ?? state.difficulty ?? 'medium',
          nowMs
        );
        return { state: next, valid: true, nextTurn: 'both' };
      }
      if (parsed.data.action === 'start_clock') {
        if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
        if (state.clockStarted || state.guesses.A.length > 0 || state.guesses.B.length > 0) {
          return { state: { ...state, clockStarted: true }, valid: true, nextTurn: 'both' };
        }
        return {
          state: {
            ...state,
            clockStarted: true,
            matchDeadlineMs: nowMs + MATCH_DURATION_MS,
          },
          valid: true,
          nextTurn: 'both',
        };
      }
      if (parsed.data.action === 'hint') {
        if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
        const existing = state.hints ?? {};
        if (existing[player]) return { state, valid: false, error: 'HINT_ALREADY_USED' };
        if (state.guesses[player].length >= MAX_GUESSES) {
          return { state, valid: false, error: 'NO_GUESSES_LEFT' };
        }
        const unlockedIndices = [0, 1, 2, 3, 4].filter(
          (idx) => !state.guesses[player].some((g) => g.evals[idx] === 'correct')
        );
        const pool = unlockedIndices.length > 0 ? unlockedIndices : [0, 1, 2, 3, 4];
        const chosenIdx = pool[crypto.randomInt(0, pool.length)];
        const newDeadline = Math.max(nowMs + 1000, state.matchDeadlineMs - 15_000);
        return {
          state: {
            ...state,
            clockStarted: true,
            matchDeadlineMs: newDeadline,
            hints: { ...existing, [player]: { index: chosenIdx, letter: state.target[chosenIdx] } },
          },
          valid: true,
          nextTurn: 'both',
        };
      }
      if (parsed.data.action === 'timeout' || parsed.data.action === 'round_timeout') {
        if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
        if (nowMs < state.matchDeadlineMs) {
          return { state, valid: false, error: 'TIMER_NOT_EXPIRED' };
        }
        const resolved = resolveTieBreak(state);
        return {
          state: { ...state, winner: resolved.winner, endReason: resolved.reason },
          valid: true,
          winner: resolved.winner,
          nextTurn: null,
        };
      }
    }

    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };

    if (nowMs >= state.matchDeadlineMs) {
      const resolved = resolveTieBreak(state);
      return {
        state: { ...state, winner: resolved.winner, endReason: resolved.reason },
        valid: true,
        winner: resolved.winner,
        nextTurn: null,
      };
    }

    if (state.guesses[player].length >= MAX_GUESSES) {
      return { state, valid: false, error: 'NO_GUESSES_LEFT' };
    }

    const word = (parsed.data as { word: string }).word;
    if (!isValidWordleWord(word)) {
      return { state, valid: false, error: 'NOT_IN_WORD_LIST' };
    }
    const evals = evaluateGuess(word, state.target);
    const myGuesses = [...state.guesses[player], { word, evals }];
    const guesses = { ...state.guesses, [player]: myGuesses };
    const updated = { ...state, clockStarted: true, guesses };

    // 1. First to solve wins immediately
    if (word === state.target) {
      return {
        state: { ...updated, winner: player, endReason: 'solved' },
        valid: true,
        winner: player,
        nextTurn: null,
      };
    }

    // 2. If both players have used all 6 guesses without solving -> tie-break
    if (guesses.A.length >= MAX_GUESSES && guesses.B.length >= MAX_GUESSES) {
      const resolved = resolveTieBreak(updated);
      return {
        state: { ...updated, winner: resolved.winner, endReason: resolved.reason },
        valid: true,
        winner: resolved.winner,
        nextTurn: null,
      };
    }

    return {
      state: updated,
      valid: true,
      winner: null,
      nextTurn: 'both',
    };
  },
  maskStateForPlayer(state, player): WordleRacePublicState {
    const opp: PlayerRole = player === 'A' ? 'B' : 'A';
    return {
      myGuesses: state.guesses[player],
      oppEvals: state.guesses[opp].map((g) => g.evals),
      myHint: state.hints?.[player] ?? null,
      clockStarted: Boolean(state.clockStarted),
      matchDeadlineMs: state.matchDeadlineMs,
      difficulty: state.difficulty,
      winner: state.winner,
      endReason: state.endReason,
      ...(state.winner ? { targetWord: state.target } : {}),
    };
  },
  getCurrentTurn(state) {
    return state.winner ? null : 'both';
  },
};
