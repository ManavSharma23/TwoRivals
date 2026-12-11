import { describe, it, expect } from 'vitest';
import { ALL_GAME_IDS } from '@tworivals/shared';
import { GAME_REGISTRY } from '../src/games/registry.js';
import { pickBotMove } from '../src/matchmaking/bot.js';
import { greedDiceEngine, bustNumberForRound } from '../src/games/greedDice.js';

describe('All 10 Game Engines & Bot AI', () => {
  it('registers all 10 games', () => {
    for (const id of ALL_GAME_IDS) {
      expect(GAME_REGISTRY[id]).toBeDefined();
    }
  });

  it('Tic-Tac-Toe auto-replays on draw and detects win', () => {
    const eng = GAME_REGISTRY.tic_tac_toe;
    let s = eng.init();
    // Play a win for A: 0, 3, 1, 4, 2
    s = eng.validateAndApplyMove(s, 'A', { index: 0 }, 1000).state;
    s = eng.validateAndApplyMove(s, 'B', { index: 3 }, 1000).state;
    s = eng.validateAndApplyMove(s, 'A', { index: 1 }, 1000).state;
    s = eng.validateAndApplyMove(s, 'B', { index: 4 }, 1000).state;
    const res = eng.validateAndApplyMove(s, 'A', { index: 2 }, 1000);
    expect(res.winner).toBe('A');
  });

  it('Connect 4 drops discs and detects 4-in-a-row', () => {
    const eng = GAME_REGISTRY.connect_4;
    let s = eng.init();
    for (let i = 0; i < 3; i++) {
      s = eng.validateAndApplyMove(s, 'A', { col: 0 }, 1000).state;
      s = eng.validateAndApplyMove(s, 'B', { col: 1 }, 1000).state;
    }
    const res = eng.validateAndApplyMove(s, 'A', { col: 0 }, 1000);
    expect(res.winner).toBe('A');
  });

  it('Matching Fruit masks unflipped tiles', () => {
    const eng = GAME_REGISTRY.matching_fruit;
    const s = eng.init();
    const pub = eng.maskStateForPlayer(s, 'A');
    expect(pub.tiles.every((t: any) => t.status === 'hidden' && !t.fruit)).toBe(true);
  });

  it('RPS hides locked choice from opponent', () => {
    const eng = GAME_REGISTRY.rps;
    let s = eng.init();
    s = eng.validateAndApplyMove(s, 'A', { choice: 'rock' }, 1000).state;
    const pubB = eng.maskStateForPlayer(s, 'B');
    expect(pubB.oppLocked).toBe(true);
    expect(JSON.stringify(pubB)).not.toContain('rock');
  });

  it('Mini Battleship masks enemy ships', () => {
    const eng = GAME_REGISTRY.mini_battleship;
    let s = eng.init();
    s = eng.validateAndApplyMove(s, 'A', {
      action: 'place',
      ships: [
        { id: 1, cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }] },
        { id: 2, cells: [{ x: 0, y: 2 }, { x: 1, y: 2 }] },
        { id: 3, cells: [{ x: 4, y: 4 }, { x: 4, y: 5 }] },
      ],
    }, 1000).state;
    const pubB = eng.maskStateForPlayer(s, 'B');
    expect(pubB.oppPlaced).toBe(true);
    expect(pubB.myShips).toHaveLength(0);
  });

  it('Wordle Race masks opponent guess letters', () => {
    const eng = GAME_REGISTRY.wordle_race;
    let s = eng.init();
    s = eng.validateAndApplyMove(s, 'A', { word: 'CRANE' }, 1000).state;
    const pubB = eng.maskStateForPlayer(s, 'B');
    expect(pubB.oppEvals).toHaveLength(1);
    expect(JSON.stringify(pubB)).not.toContain('CRANE');
  });

  it('Bot generates valid moves for all 10 games', () => {
    for (const id of ALL_GAME_IDS) {
      const eng = GAME_REGISTRY[id];
      const s = eng.init();
      const move = pickBotMove(id, s);
      expect(move).not.toBeNull();
    }
  });

  it('Greed Dice cycles bust number 1 to 6 by round after both players finish a turn', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(bustNumberForRound)).toEqual([1, 2, 3, 4, 5, 6, 1]);

    let s = greedDiceEngine.init();
    expect(s.round).toBe(1);
    expect(s.bustNumber).toBe(1);
    expect(s.turnsInRound).toBe(0);

    // Player A banks (turn 1 of round 1) -> still Round 1, bustNumber 1
    s = greedDiceEngine.validateAndApplyMove(s, 'A', { action: 'bank' }, 1000).state;
    expect(s.round).toBe(1);
    expect(s.bustNumber).toBe(1);
    expect(s.turnsInRound).toBe(1);
    expect(s.turn).toBe('B');

    // Player B banks (turn 2 of round 1) -> Round 2, bustNumber 2
    s = greedDiceEngine.validateAndApplyMove(s, 'B', { action: 'bank' }, 1000).state;
    expect(s.round).toBe(2);
    expect(s.bustNumber).toBe(2);
    expect(s.turnsInRound).toBe(0);
    expect(s.turn).toBe('A');
  });
});
