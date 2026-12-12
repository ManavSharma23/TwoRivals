import crypto from 'node:crypto';
import { Chess } from 'chess.js';
import { DraftState, GameId } from '@tworivals/shared';
import { getRemainingPool } from './draft.js';
import { GodsTrumpState } from '../games/godsTrumpClash.js';
import { TicTacToeState } from '../games/ticTacToe.js';
import { Connect4State } from '../games/connect4.js';
import { MatchingFruitState } from '../games/matchingFruit.js';
import { DotsAndBoxesState } from '../games/dotsAndBoxes.js';
import { MiniBattleshipState } from '../games/miniBattleship.js';
import { GreedDiceState } from '../games/greedDice.js';
import { WORDLE_TARGET_WORDS } from '@tworivals/shared';
import { WordleRaceState } from '../games/wordleRace.js';
import { pickConnect4Col } from './connect4Ai.js';

export function pickBotDraftGame(draft: DraftState): GameId | null {
  const remaining = getRemainingPool(draft);
  if (remaining.length === 0) return null;
  return remaining[crypto.randomInt(0, remaining.length)];
}

export function pickBotMove(gameId: GameId, state: any): unknown {
  switch (gameId) {
    case 'gods_trump_clash': {
      const s = state as GodsTrumpState;
      const hand = s.hands.B;
      if (hand.length === 0) return null;
      const best = [...hand].sort((a, b) => b[s.trait] - a[s.trait])[0];
      return { cardId: best.id };
    }
    case 'chess': {
      const chess = new Chess(state.fen);
      const moves = chess.moves({ verbose: true });
      if (moves.length === 0) return null;
      const diff = (state.difficulty as 'easy' | 'medium' | 'hard' | undefined) ?? 'medium';
      if (diff === 'easy') {
        const m = moves[crypto.randomInt(0, moves.length)];
        return { from: m.from, to: m.to, promotion: m.promotion };
      }

      const PIECE_VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
      const scoreMove = (m: typeof moves[number]) => {
        let s = 0;
        if (m.captured) s += (PIECE_VAL[m.captured] ?? 1) * 10 - (PIECE_VAL[m.piece] ?? 1);
        if (m.san.includes('#')) s += 10_000;
        else if (m.san.includes('+')) s += 6;
        if (m.promotion) s += 8;
        if (['d4', 'd5', 'e4', 'e5'].includes(m.to)) s += 2;
        return s;
      };

      const ranked = [...moves].sort((a, b) => scoreMove(b) - scoreMove(a));
      if (diff === 'medium') {
        const topPool = ranked.slice(0, Math.min(3, ranked.length));
        const m = topPool[crypto.randomInt(0, topPool.length)];
        return { from: m.from, to: m.to, promotion: m.promotion };
      }
      // hard: pick among tied best moves
      const bestScore = scoreMove(ranked[0]);
      const bestMoves = ranked.filter((m) => scoreMove(m) === bestScore);
      const m = bestMoves[crypto.randomInt(0, bestMoves.length)];
      return { from: m.from, to: m.to, promotion: m.promotion };
    }
    case 'tic_tac_toe': {
      const s = state as TicTacToeState;
      const empty = s.board.map((v, i) => (v === null ? i : -1)).filter((i) => i !== -1);
      if (empty.length === 0) return null;
      return { index: empty[crypto.randomInt(0, empty.length)] };
    }
    case 'connect_4': {
      const s = state as Connect4State;
      const col = pickConnect4Col(s.grid, 'B', s.difficulty ?? 'medium');
      return col === null ? null : { col };
    }
    case 'matching_fruit': {
      const s = state as MatchingFruitState;
      const avail = s.tiles
        .map((_, i) => i)
        .filter((i) => !s.matched[i] && !s.flipped.includes(i));
      if (avail.length === 0) return null;

      const diff = s.difficulty ?? 'medium';
      const recallChance = diff === 'hard' ? 100 : diff === 'medium' ? 60 : 15;
      const remembered = (s.seenIndices ?? []).filter((idx) =>
        avail.includes(idx)
      );

      if (remembered.length > 0 && crypto.randomInt(0, 100) < recallChance) {
        // If 1 card is already flipped, look for its matching partner in memory
        if (s.flipped.length === 1) {
          const targetFruit = s.tiles[s.flipped[0]];
          const matchIdx = remembered.find((idx) => s.tiles[idx] === targetFruit);
          if (matchIdx !== undefined) return { index: matchIdx };
        } else {
          // If 0 cards are flipped, look for any known pair in memory
          const byFruit = new Map<string, number>();
          for (const idx of remembered) {
            const f = s.tiles[idx];
            if (byFruit.has(f)) {
              return { index: byFruit.get(f)! };
            }
            byFruit.set(f, idx);
          }
        }
      }

      // Prefer unseen cards when exploring so bot gathers new info
      const unseen = avail.filter((i) => !(s.seenIndices ?? []).includes(i));
      const pool = unseen.length > 0 && diff !== 'easy' ? unseen : avail;
      return { index: pool[crypto.randomInt(0, pool.length)] };
    }
    case 'rps': {
      const choices = ['rock', 'paper', 'scissors'] as const;
      return { choice: choices[crypto.randomInt(0, 3)] };
    }
    case 'dots_and_boxes': {
      const s = state as DotsAndBoxesState;
      const moves: { type: 'h' | 'v'; row: number; col: number }[] = [];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 3; c++) {
          if (!s.hEdges[r][c]) moves.push({ type: 'h', row: r, col: c });
        }
      }
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          if (!s.vEdges[r][c]) moves.push({ type: 'v', row: r, col: c });
        }
      }
      return moves.length ? moves[crypto.randomInt(0, moves.length)] : null;
    }
    case 'mini_battleship': {
      const s = state as MiniBattleshipState;
      if (s.phase === 'place' && !s.ships.B) {
        return {
          action: 'place',
          ships: [
            { id: 1, cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }] },
            { id: 2, cells: [{ x: 0, y: 2 }, { x: 1, y: 2 }] },
            { id: 3, cells: [{ x: 4, y: 4 }, { x: 4, y: 5 }] },
          ],
        };
      }
      const shotSet = new Set(s.shots.B.map((sh) => `${sh.x},${sh.y}`));
      const targets: { x: number; y: number }[] = [];
      for (let x = 0; x < 6; x++) {
        for (let y = 0; y < 6; y++) {
          if (!shotSet.has(`${x},${y}`)) targets.push({ x, y });
        }
      }
      if (targets.length === 0) return null;
      const t = targets[crypto.randomInt(0, targets.length)];
      return { action: 'fire', x: t.x, y: t.y };
    }
    case 'greed_dice': {
      const s = state as GreedDiceState;
      if (s.turnPoints >= 15 || (s.turnPoints > 0 && s.scores.B + s.turnPoints >= 50)) {
        return { action: 'bank' };
      }
      return { action: 'roll' };
    }
    case 'wordle_race': {
      const s = state as WordleRaceState;
      if (s.pendingNextRound || s.winner || s.guesses.B.length >= 6) return null;
      const used = new Set(s.guesses.B.map((g) => g.word));
      let candidates = WORDLE_TARGET_WORDS.filter((w) => !used.has(w));
      const diff = s.difficulty ?? 'medium';

      if (diff !== 'easy' && s.guesses.B.length > 0) {
        const filtered = candidates.filter((cand) => {
          for (const g of s.guesses.B) {
            for (let i = 0; i < 5; i++) {
              const ch = g.word[i];
              const ev = g.evals[i];
              if (ev === 'correct' && cand[i] !== ch) return false;
              if (ev === 'present' && (!cand.includes(ch) || cand[i] === ch)) return false;
              if (
                diff === 'hard' &&
                ev === 'absent' &&
                !g.word.split('').some((c2, j) => c2 === ch && g.evals[j] !== 'absent') &&
                cand.includes(ch)
              ) {
                return false;
              }
            }
          }
          return true;
        });
        if (filtered.length > 0) candidates = filtered;
      }

      if (candidates.length === 0) return null;
      return { word: candidates[crypto.randomInt(0, candidates.length)] };
    }
  }
}
