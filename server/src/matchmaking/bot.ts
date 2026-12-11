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
      const m = moves[crypto.randomInt(0, moves.length)];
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
      const validCols = [0, 1, 2, 3, 4, 5, 6].filter((c) => s.grid[0][c] === null);
      if (validCols.length === 0) return null;
      return { col: validCols[crypto.randomInt(0, validCols.length)] };
    }
    case 'matching_fruit': {
      const s = state as MatchingFruitState;
      const avail = s.tiles
        .map((_, i) => i)
        .filter((i) => !s.matched[i] && !s.flipped.includes(i));
      if (avail.length === 0) return null;
      return { index: avail[crypto.randomInt(0, avail.length)] };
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
      const fallbacks = ['CRANE', 'SLATE', 'AUDIO', 'TRACE', 'PIANO', 'HEART'];
      return { word: fallbacks[crypto.randomInt(0, fallbacks.length)] };
    }
  }
}
