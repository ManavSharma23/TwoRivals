import crypto from 'node:crypto';
import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

const WORDS = [
  'APPLE', 'BRAVE', 'CRANE', 'DWARF', 'EAGLE', 'FLAME', 'GRAPE', 'HEART', 'IVORY', 'JOKER',
  'KNIGHT', 'LEMON', 'MANGO', 'NOBLE', 'OCEAN', 'PEARL', 'QUEST', 'RIVER', 'STORM', 'TIGER',
  'ULTRA', 'VIVID', 'WHALE', 'XENON', 'YACHT', 'ZEBRA', 'ALERT', 'BLAZE', 'CHARM', 'DRIFT',
  'EMBER', 'FROST', 'GLORY', 'HONOR', 'IMAGE', 'JOLLY', 'KARMA', 'LUCKY', 'MAGIC', 'NERVE',
  'ORBIT', 'PRIDE', 'QUICK', 'ROAST', 'SHINE', 'TRAIN', 'UNITY', 'VALOR', 'WORLD', 'YOUTH',
].filter((w) => w.length === 5);

export type LetterEval = 'correct' | 'present' | 'absent';

export interface WordleGuess {
  word: string;
  evals: LetterEval[];
}

export interface WordleRaceState {
  target: string;
  guesses: { A: WordleGuess[]; B: WordleGuess[] };
  solvedAtMs: Partial<Record<PlayerRole, number>>;
  winner: PlayerRole | 'draw' | null;
}

export interface WordleRacePublicState {
  myGuesses: WordleGuess[];
  oppEvals: LetterEval[][];
  winner: PlayerRole | 'draw' | null;
}

const MoveSchema = z.object({
  word: z.string().trim().toUpperCase().regex(/^[A-Z]{5}$/),
});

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

export const wordleRaceEngine: GameEngine<
  WordleRaceState,
  { word: string },
  WordleRacePublicState
> = {
  id: 'wordle_race',
  init(): WordleRaceState {
    const target = WORDS[crypto.randomInt(0, WORDS.length)];
    return { target, guesses: { A: [], B: [] }, solvedAtMs: {}, winner: null };
  },
  validateAndApplyMove(state, player, rawMove, nowMs): MoveResult<WordleRaceState> {
    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };
    if (state.guesses[player].length >= 6) return { state, valid: false, error: 'NO_GUESSES_LEFT' };
    const parsed = MoveSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_WORD' };

    const word = parsed.data.word;
    const evals = evaluateGuess(word, state.target);
    const myGuesses = [...state.guesses[player], { word, evals }];
    const guesses = { ...state.guesses, [player]: myGuesses };

    let winner: PlayerRole | 'draw' | null = null;
    const solvedAtMs = { ...state.solvedAtMs };
    if (word === state.target) {
      solvedAtMs[player] = nowMs;
      winner = player;
    } else if (guesses.A.length >= 6 && guesses.B.length >= 6) {
      winner = 'draw';
    }

    return {
      state: { ...state, guesses, solvedAtMs, winner },
      valid: true,
      winner,
      nextTurn: winner ? null : 'both',
    };
  },
  maskStateForPlayer(state, player): WordleRacePublicState {
    const opp: PlayerRole = player === 'A' ? 'B' : 'A';
    return {
      myGuesses: state.guesses[player],
      oppEvals: state.guesses[opp].map((g) => g.evals),
      winner: state.winner,
    };
  },
  getCurrentTurn(state) {
    return state.winner ? null : 'both';
  },
};
