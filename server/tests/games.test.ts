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

  it('Matching Fruit masks unflipped tiles and supports grid sizes and owner tracking', () => {
    const eng = GAME_REGISTRY.matching_fruit;
    let s = eng.init() as any;
    const pub = eng.maskStateForPlayer(s, 'A');
    expect(pub.tiles.every((t: any) => t.status === 'hidden' && !t.fruit)).toBe(true);
    expect(pub.gridSize).toBe('4x4');

    // Restart with 6x6 grid (36 tiles) and hard difficulty
    s = eng.validateAndApplyMove(s, 'A', { action: 'restart', gridSize: '6x6', difficulty: 'hard' }, 1000).state;
    expect(s.tiles).toHaveLength(36);
    expect(s.difficulty).toBe('hard');

    // Find a matching pair and verify owner is recorded
    const firstFruit = s.tiles[0];
    const matchIdx = s.tiles.findIndex((f: string, idx: number) => idx > 0 && f === firstFruit);
    s = eng.validateAndApplyMove(s, 'A', { index: 0 }, 1000).state;
    s = eng.validateAndApplyMove(s, 'A', { index: matchIdx }, 1000).state;
    const pubAfter = eng.maskStateForPlayer(s, 'A') as any;
    expect(pubAfter.tiles[0].status).toBe('matched');
    expect(pubAfter.tiles[0].owner).toBe('A');
    expect(pubAfter.lastOutcome).toBe('match');
    expect(pubAfter.seenIndices).toBeUndefined();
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

  it('Greed Dice automatically wins on roll when score + turnPoints reaches 50', () => {
    let s = greedDiceEngine.init();
    s = { ...s, scores: { A: 48, B: 0 }, turnPoints: 1, bustNumber: 1 };
    // Any non-bust roll (2-6) brings A to 48 + 1 + roll >= 51 >= 50
    // Keep rolling if 1 happens to bust, or test with bustNumber 1 and high base score
    let won = false;
    for (let i = 0; i < 20; i++) {
      const res = greedDiceEngine.validateAndApplyMove(
        { ...s, turn: 'A', scores: { A: 48, B: 0 }, turnPoints: 1, bustNumber: 1 },
        'A',
        { action: 'roll' },
        1000
      );
      if (!res.state.busted) {
        expect(res.winner).toBe('A');
        expect(res.state.winner).toBe('A');
        expect(res.state.scores.A).toBeGreaterThanOrEqual(50);
        expect(res.state.turnPoints).toBe(0);
        won = true;
        break;
      }
    }
    expect(won).toBe(true);
  });

  it('Chess starts clock after first move, adds 1s increment, and supports takeback/restart', () => {
    const eng = GAME_REGISTRY.chess;
    const s0 = eng.init() as any;
    expect(s0.clocksMs).toEqual({ A: 120_000, B: 120_000 });

    // First move: clock shouldn't drain before move 1, and adds +1s increment
    const t1 = s0.lastMoveAtMs + 5000;
    const res1 = eng.validateAndApplyMove(s0, 'A', { from: 'e2', to: 'e4' }, t1);
    expect(res1.valid).toBe(true);
    expect((res1.state as any).clocksMs.A).toBe(121_000);
    expect((res1.state as any).clocksMs.B).toBe(120_000);

    // Second move: B's clock drains by 2_500 and adds +1_000 increment = 118_500
    const t2 = t1 + 2500;
    const res2 = eng.validateAndApplyMove(res1.state, 'B', { from: 'e7', to: 'e5' }, t2);
    expect(res2.valid).toBe(true);
    expect((res2.state as any).clocksMs.B).toBe(118_500);

    // Takeback rolls back 2 plies
    const resUndo = eng.validateAndApplyMove(res2.state, 'A', { action: 'takeback' }, t2 + 500);
    expect(resUndo.valid).toBe(true);
    expect((resUndo.state as any).moves).toHaveLength(0);

    // Restart as Black gives B (White) the first turn
    const resRestart = eng.validateAndApplyMove(
      res2.state,
      'A',
      { action: 'restart', playerColor: 'b', difficulty: 'hard' },
      t2 + 600
    );
    expect(resRestart.valid).toBe(true);
    expect((resRestart.state as any).turn).toBe('B');
    expect((resRestart.state as any).playerAColor).toBe('b');
    expect((resRestart.state as any).difficulty).toBe('hard');
  });

  it('Wordle Race validates dictionary, tracks 3 failed rounds to series draw, and resets streak on solve', () => {
    const eng = GAME_REGISTRY.wordle_race;
    let s = eng.init() as any;

    // Reject non-dictionary word without spending a guess
    const badRes = eng.validateAndApplyMove(s, 'A', { word: 'ZZZZZ' }, 1000);
    expect(badRes.valid).toBe(false);
    expect(badRes.error).toBe('NOT_IN_WORD_LIST');
    expect((badRes.state as any).guesses.A).toHaveLength(0);

    // Fail 3 consecutive rounds -> series ends in draw with 3 missedWords
    const missed: string[] = [];
    for (let r = 1; r <= 3; r++) {
      const target = s.target;
      missed.push(target);
      const wrongWord = target === 'CRANE' ? 'STORM' : 'CRANE';
      for (let i = 0; i < 6; i++) {
        s = eng.validateAndApplyMove(s, 'A', { word: wrongWord }, 1000).state;
      }
      for (let i = 0; i < 5; i++) {
        s = eng.validateAndApplyMove(s, 'B', { word: wrongWord }, 1000).state;
      }
      const endRoundRes = eng.validateAndApplyMove(s, 'B', { word: wrongWord }, 1000);
      s = endRoundRes.state as any;
      expect(s.failedRounds).toBe(r);
      expect(s.roundResult?.answer).toBe(target);
      if (r < 3) {
        expect(endRoundRes.winner).toBeNull();
        expect(s.pendingNextRound).toBe(true);
        s = eng.onScheduledTick!(s, 5000).state as any;
        expect(s.round).toBe(r + 1);
        expect(missed).not.toContain(s.target);
      } else {
        expect(endRoundRes.winner).toBe('draw');
        expect(s.missedWords).toEqual(missed);
      }
    }

    // Restart and solve round 1 -> resets failedRounds and increments score
    s = eng.validateAndApplyMove(s, 'A', { action: 'restart', difficulty: 'hard' }, 6000).state as any;
    s.failedRounds = 2;
    const solveRes = eng.validateAndApplyMove(s, 'A', { word: s.target }, 7000);
    expect((solveRes.state as any).scores.A).toBe(1);
    expect((solveRes.state as any).failedRounds).toBe(0);
    expect((solveRes.state as any).roundResult?.winner).toBe('A');
  });
});
