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
export const MAX_FAILED_ROUNDS = 3;
export const ROUND_DURATION_MS = 180_000;

export type LetterEval = 'correct' | 'present' | 'absent';
export type WordleDifficulty = 'easy' | 'medium' | 'hard';

export interface WordleGuess {
  word: string;
  evals: LetterEval[];
}

export interface WordleRoundResult {
  winner: PlayerRole | null;
  answer: string;
  round: number;
}

export interface WordleRaceState {
  target: string;
  usedTargets: string[];
  guesses: { A: WordleGuess[]; B: WordleGuess[] };
  scores: { A: number; B: number };
  failedRounds: number;
  missedWords: string[];
  round: number;
  roundDeadlineMs: number;
  pendingNextRound: boolean;
  roundResult: WordleRoundResult | null;
  difficulty: WordleDifficulty;
  winner: PlayerRole | 'draw' | null;
}

export interface WordleRacePublicState {
  myGuesses: WordleGuess[];
  oppEvals: LetterEval[][];
  scores: { A: number; B: number };
  failedRounds: number;
  missedWords: string[];
  round: number;
  roundDeadlineMs: number;
  pendingNextRound: boolean;
  roundResult: WordleRoundResult | null;
  difficulty: WordleDifficulty;
  winner: PlayerRole | 'draw' | null;
}

const GuessMoveSchema = z.object({
  word: z.string().trim().toUpperCase().regex(/^[A-Z]{5}$/),
});

const ActionMoveSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('restart'),
    difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  }),
  z.object({ action: z.literal('round_timeout') }),
]);

const MoveSchema = z.union([GuessMoveSchema, ActionMoveSchema]);

function pickNextWord(usedTargets: string[]): string {
  const unused = WORDLE_TARGET_WORDS.filter((w) => !usedTargets.includes(w));
  const pool = unused.length > 0 ? unused : WORDLE_TARGET_WORDS;
  return pool[crypto.randomInt(0, pool.length)];
}

function evaluateGuess(guess: string, target: string): LetterEval[] {
  const res: LetterEval[] = Array(5).fill('absent');
  const counts: Record<string, number> = {};
  for (let i = 0; i < 5; i++) {
    if (guess[i] === target[i]) {
      res[i] = 'correct';
    } else {
      counts[target[i]] = (counts[target[i]] ?? 0) + 1;
    }
  }
  for (let i = 0; i < 5; i++) {
    if (res[i] === 'correct') continue;
    if ((counts[guess[i]] ?? 0) > 0) {
      res[i] = 'present';
      counts[guess[i]] -= 1;
    }
  }
  return res;
}

function createInitialState(
  difficulty: WordleDifficulty = 'medium',
  nowMs = Date.now()
): WordleRaceState {
  const target = pickNextWord([]);
  return {
    target,
    usedTargets: [target],
    guesses: { A: [], B: [] },
    scores: { A: 0, B: 0 },
    failedRounds: 0,
    missedWords: [],
    round: 1,
    roundDeadlineMs: nowMs + ROUND_DURATION_MS,
    pendingNextRound: false,
    roundResult: null,
    difficulty,
    winner: null,
  };
}

function endRound(
  state: WordleRaceState,
  roundWinner: PlayerRole | null
): MoveResult<WordleRaceState> {
  const roundResult: WordleRoundResult = {
    winner: roundWinner,
    answer: state.target,
    round: state.round,
  };

  if (roundWinner) {
    const scores = { ...state.scores, [roundWinner]: state.scores[roundWinner] + 1 };
    const seriesWin = scores[roundWinner] >= 3 ? roundWinner : null;
    if (seriesWin) {
      return {
        state: {
          ...state,
          scores,
          failedRounds: 0,
          roundResult,
          pendingNextRound: false,
          winner: seriesWin,
        },
        valid: true,
        winner: seriesWin,
        nextTurn: null,
      };
    }

    return {
      state: {
        ...state,
        scores,
        failedRounds: 0,
        roundResult,
        pendingNextRound: true,
      },
      valid: true,
      winner: null,
      nextTurn: null,
      scheduleMs: 3200,
    };
  }

  const failedRounds = state.failedRounds + 1;
  const missedWords = [...state.missedWords, state.target];
  if (failedRounds >= MAX_FAILED_ROUNDS) {
    return {
      state: {
        ...state,
        failedRounds,
        missedWords,
        roundResult,
        pendingNextRound: false,
        winner: 'draw',
      },
      valid: true,
      winner: 'draw',
      nextTurn: null,
    };
  }

  return {
    state: {
      ...state,
      failedRounds,
      missedWords,
      roundResult,
      pendingNextRound: true,
    },
    valid: true,
    winner: null,
    nextTurn: null,
    scheduleMs: 3400,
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
      if (parsed.data.action === 'round_timeout') {
        if (state.winner || state.pendingNextRound) return { state, valid: false, error: 'ROUND_ENDED' };
        if (nowMs < state.roundDeadlineMs) return { state, valid: false, error: 'TIMER_NOT_EXPIRED' };
        return endRound(state, null);
      }
    }

    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.pendingNextRound) return { state, valid: false, error: 'ROUND_TRANSITION' };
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
    const updatedState = { ...state, guesses };

    if (word === state.target) {
      return endRound(updatedState, player);
    }

    if (guesses.A.length >= MAX_GUESSES && guesses.B.length >= MAX_GUESSES) {
      return endRound(updatedState, null);
    }

    return {
      state: updatedState,
      valid: true,
      winner: null,
      nextTurn: 'both',
    };
  },
  onScheduledTick(state, nowMs): MoveResult<WordleRaceState> {
    if (!state.pendingNextRound || state.winner) return { state, valid: true };
    const nextTarget = pickNextWord(state.usedTargets);
    return {
      state: {
        ...state,
        target: nextTarget,
        usedTargets: [...state.usedTargets, nextTarget],
        guesses: { A: [], B: [] },
        round: state.round + 1,
        roundDeadlineMs: nowMs + ROUND_DURATION_MS,
        pendingNextRound: false,
        roundResult: null,
      },
      valid: true,
      nextTurn: 'both',
    };
  },
  maskStateForPlayer(state, player): WordleRacePublicState {
    const opp: PlayerRole = player === 'A' ? 'B' : 'A';
    return {
      myGuesses: state.guesses[player],
      oppEvals: state.guesses[opp].map((g) => g.evals),
      scores: state.scores,
      failedRounds: state.failedRounds,
      missedWords: state.missedWords,
      round: state.round,
      roundDeadlineMs: state.roundDeadlineMs,
      pendingNextRound: state.pendingNextRound,
      roundResult: state.roundResult,
      difficulty: state.difficulty,
      winner: state.winner,
    };
  },
  getCurrentTurn(state) {
    return state.winner || state.pendingNextRound ? null : 'both';
  },
};
