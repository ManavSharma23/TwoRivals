import { GameEngine, GameId } from '@tworivals/shared';
import { godsTrumpClashEngine } from './godsTrumpClash.js';
import { chessEngine } from './chess.js';
import { ticTacToeEngine } from './ticTacToe.js';
import { connect4Engine } from './connect4.js';
import { matchingFruitEngine } from './matchingFruit.js';
import { rpsEngine } from './rps.js';
import { dotsAndBoxesEngine } from './dotsAndBoxes.js';
import { miniBattleshipEngine } from './miniBattleship.js';
import { greedDiceEngine } from './greedDice.js';
import { wordleRaceEngine } from './wordleRace.js';

export const GAME_REGISTRY: Record<GameId, GameEngine<any, any, any>> = {
  gods_trump_clash: godsTrumpClashEngine,
  chess: chessEngine,
  tic_tac_toe: ticTacToeEngine,
  connect_4: connect4Engine,
  matching_fruit: matchingFruitEngine,
  rps: rpsEngine,
  dots_and_boxes: dotsAndBoxesEngine,
  mini_battleship: miniBattleshipEngine,
  greed_dice: greedDiceEngine,
  wordle_race: wordleRaceEngine,
};
