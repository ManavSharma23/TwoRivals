import crypto from 'node:crypto';
import { DraftState, GameId, PlayerRole } from '@tworivals/shared';
import { getRemainingPool } from './draft.js';
import { getBestChessMove } from '../bot/chessEngine.js';
import { GodsTrumpState } from '../games/godsTrumpClash.js';
import { TicTacToeState } from '../games/ticTacToe.js';
import { Connect4State } from '../games/connect4.js';
import { MatchingFruitState } from '../games/matchingFruit.js';
import { DotsAndBoxesState } from '../games/dotsAndBoxes.js';
import { MiniBattleshipState } from '../games/miniBattleship.js';
import { GreedDiceState } from '../games/greedDice.js';
import { WORDLE_TARGET_WORDS } from '@tworivals/shared';
import { evaluateGuess, WordleRaceState } from '../games/wordleRace.js';
import { RpsChoice, RpsState } from '../games/rps.js';
import { pickDotsAndBoxesMove } from './dotsAndBoxesAi.js';
import { pickConnect4Col } from './connect4Ai.js';

export function pickBotDraftGame(draft: DraftState): GameId | null {
  const remaining = getRemainingPool(draft);
  if (remaining.length === 0) return null;
  return remaining[crypto.randomInt(0, remaining.length)];
}

export function pickBotMove(gameId: GameId, state: any, asRole: PlayerRole = 'B'): unknown {
  switch (gameId) {
    case 'gods_trump_clash': {
      const s = state as GodsTrumpState;
      const hand = s.hands.B;
      if (hand.length === 0) return null;

      // "+18 Demolition" trait pick: choose the trait with AtlasBot's highest single-card stat
      if (s.pendingTraitChooser === 'B') {
        const traits = ['atk', 'def', 'int', 'pwr'] as const;
        let bestTrait: (typeof traits)[number] = 'atk';
        let bestPeak = -1;
        let bestSum = -1;
        for (const trait of traits) {
          const peak = Math.max(...hand.map((c) => c[trait]));
          const sum = hand.reduce((acc, c) => acc + c[trait], 0);
          if (peak > bestPeak || (peak === bestPeak && sum > bestSum)) {
            bestPeak = peak;
            bestSum = sum;
            bestTrait = trait;
          }
        }
        return { action: 'choose_trait', trait: bestTrait };
      }

      if (s.pendingTraitChooser !== null) return null;

      const sorted = [...hand].sort((a, b) => b[s.trait] - a[s.trait]);
      const best = sorted[0];
      const weakest = sorted[sorted.length - 1];

      let chosenCard = best;
      let relicId: GodsTrumpState['relics']['B'][number] | undefined;

      const availRelics = s.relics.B;
      if (availRelics.length > 0 && (s.pot > 0 || s.suddenDeath || s.round >= 2) && crypto.randomInt(0, 10) < 5) {
        if (best[s.trait] < 72 && availRelics.includes('loki_trick')) {
          relicId = 'loki_trick';
        } else if (weakest[s.trait] < 65 && availRelics.includes('pandora_box')) {
          chosenCard = weakest;
          relicId = 'pandora_box';
        } else if (best.godClass === 'warrior' && availRelics.includes('ruyi_staff')) {
          relicId = 'ruyi_staff';
        } else if ((s.pot > 0 || best[s.trait] >= 88) && availRelics.includes('amrit_kalash')) {
          relicId = 'amrit_kalash';
        } else {
          const offensivePool = availRelics.filter((r) => r !== 'loki_trick' && r !== 'pandora_box');
          const pool = offensivePool.length > 0 ? offensivePool : availRelics;
          relicId = pool[crypto.randomInt(0, pool.length)];
        }
      }

      return relicId ? { cardId: chosenCard.id, relicId } : { cardId: chosenCard.id };
    }
    case 'chess': {
      const elapsed = state.lastMoveAtMs ? Math.max(0, Date.now() - state.lastMoveAtMs) : 0;
      const botTimeLeftMs = Math.max(0, (state.clocksMs?.B ?? 120_000) - elapsed);
      const best = getBestChessMove(state.fen, botTimeLeftMs, { fenHistory: state.fenHistory });
      return best ? { from: best.from, to: best.to, promotion: best.promotion } : null;
    }
    case 'tic_tac_toe': {
      const s = state as TicTacToeState;
      const empty = s.board.map((v, i) => (v === null ? i : -1)).filter((i) => i !== -1);
      if (empty.length === 0) return null;
      return { index: empty[crypto.randomInt(0, empty.length)] };
    }
    case 'connect_4': {
      const s = state as Connect4State;
      const col = pickConnect4Col(s.grid, asRole, s.difficulty ?? 'medium');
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
      const s = state as RpsState;
      const choices: RpsChoice[] = ['rock', 'paper', 'scissors'];
      const hist = s.playerAHistory ?? [];
      // 70% unpredictable uniform random, 30% counter player's most frequent recent move
      if (hist.length >= 2 && crypto.randomInt(0, 10) < 3) {
        const recent = hist.slice(-4);
        const counts: Record<RpsChoice, number> = { rock: 0, paper: 0, scissors: 0 };
        for (const c of recent) counts[c] += 1;
        const fav = (Object.keys(counts) as RpsChoice[]).sort((a, b) => counts[b] - counts[a])[0];
        const counter: Record<RpsChoice, RpsChoice> = {
          rock: 'paper',
          paper: 'scissors',
          scissors: 'rock',
        };
        return { choice: counter[fav] };
      }
      return { choice: choices[crypto.randomInt(0, 3)] };
    }
    case 'dots_and_boxes': {
      return pickDotsAndBoxesMove(state as DotsAndBoxesState);
    }
    case 'mini_battleship': {
      const s = state as MiniBattleshipState;
      if (s.phase === 'place' && !s.ships.B) {
        const occupied = new Set<string>();
        const specs = [
          { id: 1, len: 3 },
          { id: 2, len: 2 },
          { id: 3, len: 2 },
        ];
        const ships: { id: number; cells: { x: number; y: number }[] }[] = [];
        for (const spec of specs) {
          let placed = false;
          for (let attempt = 0; attempt < 80 && !placed; attempt++) {
            const horiz = crypto.randomInt(0, 2) === 0;
            const maxX = horiz ? 6 - spec.len : 5;
            const maxY = horiz ? 5 : 6 - spec.len;
            const sx = crypto.randomInt(0, maxX + 1);
            const sy = crypto.randomInt(0, maxY + 1);
            const cells = Array.from({ length: spec.len }, (_, i) => ({
              x: horiz ? sx + i : sx,
              y: horiz ? sy : sy + i,
            }));
            if (cells.every((c) => !occupied.has(`${c.x},${c.y}`))) {
              cells.forEach((c) => occupied.add(`${c.x},${c.y}`));
              ships.push({ id: spec.id, cells });
              placed = true;
            }
          }
          if (!placed) {
            return {
              action: 'place',
              ships: [
                { id: 1, cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }] },
                { id: 2, cells: [{ x: 0, y: 2 }, { x: 1, y: 2 }] },
                { id: 3, cells: [{ x: 4, y: 4 }, { x: 4, y: 5 }] },
              ],
            };
          }
        }
        return { action: 'place', ships };
      }
      const shotSet = new Set(s.shots.B.map((sh) => `${sh.x},${sh.y}`));
      // Hunt-and-target: check orthogonal neighbors of hit cells on unsunk ships
      const playerAShips = s.ships.A ?? [];
      const sunkShipIds = new Set(s.shots.B.map((sh) => sh.sunkShipId).filter(Boolean));
      const unsunkHitCells = s.shots.B.filter((sh) => {
        if (!sh.hit) return false;
        const ship = playerAShips.find((sp) =>
          sp.cells.some((c) => c.x === sh.x && c.y === sh.y),
        );
        return ship ? !sunkShipIds.has(ship.id) : true;
      });

      const priorityTargets: { x: number; y: number }[] = [];
      for (const h of unsunkHitCells) {
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = h.x + dx;
          const ny = h.y + dy;
          if (nx >= 0 && nx < 6 && ny >= 0 && ny < 6 && !shotSet.has(`${nx},${ny}`)) {
            priorityTargets.push({ x: nx, y: ny });
          }
        }
      }
      if (priorityTargets.length > 0) {
        const t = priorityTargets[crypto.randomInt(0, priorityTargets.length)];
        return { action: 'fire', x: t.x, y: t.y };
      }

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
      if (s.winner || s.guesses.B.length >= 6) return null;
      const used = new Set(s.guesses.B.map((g) => g.word));
      let candidates = WORDLE_TARGET_WORDS.filter((w) => !used.has(w));
      const diff = s.difficulty ?? 'medium';

      if (s.guesses.B.length === 0) {
        if (diff === 'hard') {
          const strongOpeners = ['CRANE', 'ALERT', 'HEART', 'TRAIN', 'ROAST', 'PRIDE', 'FLAME'].filter((w) =>
            candidates.includes(w)
          );
          if (strongOpeners.length > 0) {
            return { word: strongOpeners[crypto.randomInt(0, strongOpeners.length)] };
          }
        }
        return candidates.length > 0 ? { word: candidates[crypto.randomInt(0, candidates.length)] } : null;
      }

      if (diff === 'easy') {
        // Casual filtering: respects locked greens and avoids obvious repeated grays
        const filtered = candidates.filter((cand) => {
          for (const g of s.guesses.B) {
            for (let i = 0; i < 5; i++) {
              const ch = g.word[i];
              const ev = g.evals[i];
              if (ev === 'correct' && cand[i] !== ch) return false;
              if (ev === 'present' && cand[i] === ch) return false;
            }
          }
          return true;
        });
        if (filtered.length > 0) candidates = filtered;
      } else {
        // Medium & Hard: exact duplicate-safe Wordle clue filtering
        const filtered = candidates.filter((cand) => {
          for (const g of s.guesses.B) {
            const sim = evaluateGuess(g.word, cand);
            for (let i = 0; i < 5; i++) {
              if (sim[i] !== g.evals[i]) return false;
            }
          }
          return true;
        });
        if (filtered.length > 0) candidates = filtered;
      }

      if (candidates.length === 0) return null;

      if (diff === 'hard' && candidates.length > 1) {
        // Score remaining candidates by unique common letter frequency across the pool
        const freq: Record<string, number> = {};
        for (const w of candidates) {
          for (const ch of new Set(w.split(''))) {
            freq[ch] = (freq[ch] || 0) + 1;
          }
        }
        let bestScore = -1;
        let topWords: string[] = [];
        for (const w of candidates) {
          let sc = 0;
          for (const ch of new Set(w.split(''))) {
            sc += freq[ch] || 0;
          }
          if (sc > bestScore) {
            bestScore = sc;
            topWords = [w];
          } else if (sc === bestScore) {
            topWords.push(w);
          }
        }
        return { word: topWords[crypto.randomInt(0, topWords.length)] };
      }

      return { word: candidates[crypto.randomInt(0, candidates.length)] };
    }
  }
}
