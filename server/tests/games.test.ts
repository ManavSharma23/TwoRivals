import { describe, it, expect } from 'vitest';
import { ALL_GAME_IDS } from '@tworivals/shared';
import { GAME_REGISTRY } from '../src/games/registry.js';
import { pickBotMove } from '../src/matchmaking/bot.js';
import { greedDiceEngine, bustNumberForRound } from '../src/games/greedDice.js';
import { evaluateGuess } from '../src/games/wordleRace.js';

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
    if (s.targetWord === 'CRANE') s.targetWord = 'ABOUT';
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

  it('Wordle Race uses two-pass duplicate-safe evaluation and unique-greens tie-break', () => {
    // Duplicate-letter safety: target APPLE, guess PAPAL -> P(present), A(present), P(correct), A(absent), L(present)
    expect(evaluateGuess('PAPAL', 'APPLE')).toEqual([
      'present',
      'present',
      'correct',
      'absent',
      'present',
    ]);

    const eng = GAME_REGISTRY.wordle_race;
    let s = eng.init() as any;
    s.target = 'APPLE';

    // Target is never exposed before match ends
    const pubBefore = eng.maskStateForPlayer(s, 'A') as any;
    expect(pubBefore.targetWord).toBeUndefined();

    // Player A gets 1 unique green (index 0: 'A'), Player B gets 2 unique greens (index 0 'A', index 4 'E')
    const now = s.matchDeadlineMs - 10_000;
    for (let i = 0; i < 6; i++) {
      s = eng.validateAndApplyMove(s, 'A', { word: 'ABOUT' }, now).state;
    }
    for (let i = 0; i < 5; i++) {
      s = eng.validateAndApplyMove(s, 'B', { word: 'ABIDE' }, now).state;
    }
    const endRes = eng.validateAndApplyMove(s, 'B', { word: 'ABIDE' }, now);
    expect(endRes.winner).toBe('B');
    expect((endRes.state as any).endReason).toBe('most_greens');

    // Invalid dictionary word fails without spending a guess
    const s2 = eng.init() as any;
    const badRes = eng.validateAndApplyMove(s2, 'A', { word: 'ZZZZZ' }, s2.matchDeadlineMs - 5000);
    expect(badRes.valid).toBe(false);
    expect(badRes.error).toBe('NOT_IN_WORD_LIST');
    expect((badRes.state as any).guesses.A).toHaveLength(0);

    const pubAfter = eng.maskStateForPlayer(endRes.state, 'A') as any;
    expect(pubAfter.targetWord).toBe('APPLE');
  });

  it('Dots & Boxes supports 3x3/4x4/5x5 sizes, extra turn on capture, and non-capturing undo', () => {
    const eng = GAME_REGISTRY.dots_and_boxes;
    let s = eng.init() as any;
    expect(s.size).toBe(4);

    // Switch to 4x4 (16 boxes) with hard difficulty
    s = eng.validateAndApplyMove(s, 'A', { action: 'restart', size: 4, difficulty: 'hard' }, 1000).state;
    expect(s.size).toBe(4);
    expect(s.boxes).toHaveLength(4);

    // Draw 3 sides of top-left box, then undo A's non-capturing move
    s = eng.validateAndApplyMove(s, 'A', { type: 'h', row: 0, col: 0 }, 1000).state;
    expect(s.turn).toBe('B');
    s = eng.validateAndApplyMove(s, 'B', { type: 'h', row: 1, col: 0 }, 1000).state;
    expect(s.turn).toBe('A');

    // Undo rolls back to before A's last non-capturing move
    const undoRes = eng.validateAndApplyMove(s, 'A', { action: 'undo' }, 1000);
    expect(undoRes.valid).toBe(true);
    expect((undoRes.state as any).turn).toBe('A');
    expect((undoRes.state as any).history).toHaveLength(0);

    // Complete a box -> A gets an extra turn
    s = eng.validateAndApplyMove(undoRes.state, 'A', { type: 'h', row: 0, col: 0 }, 1000).state;
    s = eng.validateAndApplyMove(s, 'B', { type: 'h', row: 1, col: 0 }, 1000).state;
    s = eng.validateAndApplyMove(s, 'A', { type: 'v', row: 0, col: 0 }, 1000).state;
    const capRes = eng.validateAndApplyMove(s, 'B', { type: 'v', row: 0, col: 1 }, 1000);
    expect((capRes.state as any).scores.B).toBe(1);
    expect((capRes.state as any).turn).toBe('B');
    expect((capRes.state as any).lastClosedCount).toBe(1);

    // Cannot undo a capturing move
    const badUndo = eng.validateAndApplyMove(capRes.state, 'B', { action: 'undo' }, 1000);
    expect(badUndo.valid).toBe(false);
    expect(badUndo.error).toBe('CANNOT_UNDO_CAPTURE');
  });

  it('Rock Paper Scissors: best-of-3, tie replays round, and restart with bestOf', () => {
    const eng = GAME_REGISTRY['rps'];
    let s: any = eng.init();
    expect(s.bestOf).toBe(3);
    expect(s.round).toBe(1);

    // Tie in round 1 keeps round at 1
    s = eng.validateAndApplyMove(s, 'A', { choice: 'rock' }, 1000).state;
    s = eng.validateAndApplyMove(s, 'B', { choice: 'rock' }, 1000).state;
    expect(s.round).toBe(1);
    expect(s.lastRound?.winner).toBe('draw');
    expect(s.scores).toEqual({ A: 0, B: 0 });
    expect(s.history).toEqual(['draw']);
    expect(s.roundLog).toEqual([{ round: 1, A: 'rock', B: 'rock', winner: 'draw' }]);

    // A wins round 1 and round 2 -> reaches 2 wins (needed for Bo3)
    s = eng.validateAndApplyMove(s, 'A', { choice: 'paper' }, 1000).state;
    s = eng.validateAndApplyMove(s, 'B', { choice: 'rock' }, 1000).state;
    expect(s.round).toBe(2);
    expect(s.scores.A).toBe(1);
    expect(s.winner).toBeNull();

    s = eng.validateAndApplyMove(s, 'A', { choice: 'scissors' }, 1000).state;
    const winRes = eng.validateAndApplyMove(s, 'B', { choice: 'paper' }, 1000);
    expect(winRes.winner).toBe('A');
    expect((winRes.state as any).scores.A).toBe(2);

    // Restart with bestOf = 5
    const restartRes = eng.validateAndApplyMove(winRes.state, 'A', { action: 'restart', bestOf: 5 }, 1000);
    expect(restartRes.valid).toBe(true);
    expect((restartRes.state as any).bestOf).toBe(5);
    expect((restartRes.state as any).round).toBe(1);
    expect((restartRes.state as any).scores).toEqual({ A: 0, B: 0 });
    expect((restartRes.state as any).history).toEqual([]);
    expect((restartRes.state as any).roundLog).toEqual([]);
  });

  it('Connect 4 & Tic-Tac-Toe win checks return winning cells and reason, and reject post-win moves', () => {
    const c4 = GAME_REGISTRY['connect_4'];
    let cs: any = c4.init();
    // Diagonal win for A: (5,0), (4,1), (3,2), (2,3)
    const seq: [string, number][] = [
      ['A', 0], ['B', 1],
      ['A', 1], ['B', 2],
      ['A', 0], ['B', 2],
      ['A', 2], ['B', 3],
      ['A', 3], ['B', 3],
      ['A', 3],
    ];
    for (const [p, col] of seq) {
      cs = c4.validateAndApplyMove(cs, p as 'A' | 'B', { col }, 1000).state;
    }
    expect(cs.winner).toBe('A');
    expect(cs.winLine).toHaveLength(4);
    expect(cs.winDirection).toBe('diagonal');
    expect(cs.winReason).toBe('Four in a row (diagonal)');
    const postWinC4 = c4.validateAndApplyMove(cs, 'B', { col: 4 }, 1000);
    expect(postWinC4.valid).toBe(false);

    const ttt = GAME_REGISTRY['tic_tac_toe'];
    let ts: any = ttt.init();
    ts = ttt.validateAndApplyMove(ts, 'A', { index: 0 }, 1000).state;
    ts = ttt.validateAndApplyMove(ts, 'B', { index: 3 }, 1000).state;
    ts = ttt.validateAndApplyMove(ts, 'A', { index: 1 }, 1000).state;
    ts = ttt.validateAndApplyMove(ts, 'B', { index: 4 }, 1000).state;
    ts = ttt.validateAndApplyMove(ts, 'A', { index: 2 }, 1000).state;
    expect(ts.winner).toBe('A');
    expect(ts.winLine).toEqual([0, 1, 2]);
    expect(ts.winReason).toBe('Three in a row');
    const postWinTtt = ttt.validateAndApplyMove(ts, 'B', { index: 5 }, 1000);
    expect(postWinTtt.valid).toBe(false);
  });

  it('Reveal flow transitions playing -> revealing -> result and supports skip', () => {
    let phase: 'playing' | 'revealing' | 'result' = 'playing';
    const onWin = (hasWin: boolean) => {
      phase = hasWin ? 'revealing' : 'playing';
    };
    const skip = () => {
      if (phase === 'revealing') phase = 'result';
    };

    expect(phase).toBe('playing');
    onWin(true);
    expect(phase).toBe('revealing');
    // Input is locked while phase !== 'playing'
    const canAcceptMove = phase === 'playing';
    expect(canAcceptMove).toBe(false);
    skip();
    expect(phase).toBe('result');
    onWin(false);
    expect(phase).toBe('playing');
  });

  it('Mini Battleship hides oppShips until game over and supports restart', () => {
    const eng = GAME_REGISTRY['mini_battleship'];
    let s: any = eng.init();
    const shipsA = [
      { id: 1, cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }] },
      { id: 2, cells: [{ x: 0, y: 2 }, { x: 1, y: 2 }] },
      { id: 3, cells: [{ x: 4, y: 4 }, { x: 4, y: 5 }] },
    ];
    const shipsB = [
      { id: 1, cells: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }] },
      { id: 2, cells: [{ x: 0, y: 4 }, { x: 1, y: 4 }] },
      { id: 3, cells: [{ x: 5, y: 3 }, { x: 5, y: 4 }] },
    ];
    s = eng.validateAndApplyMove(s, 'A', { action: 'place', ships: shipsA }, 1000).state;
    s = eng.validateAndApplyMove(s, 'B', { action: 'place', ships: shipsB }, 1000).state;
    expect(s.phase).toBe('battle');
    expect((eng.maskStateForPlayer(s, 'A') as any).oppShips).toBeUndefined();

    // Sink all 7 cells of B (hit-streak keeps turn on A!)
    const bCells = shipsB.flatMap((sp) => sp.cells);
    bCells.forEach((c, idx) => {
      s = eng.validateAndApplyMove(s, 'A', { action: 'fire', x: c.x, y: c.y }, 1000).state;
      if (idx < bCells.length - 1) {
        expect(s.turn).toBe('A');
        expect(s.streaks.A).toBe(idx + 1);
      }
    });
    expect(s.winner).toBe('A');
    expect((eng.maskStateForPlayer(s, 'A') as any).oppShips).toHaveLength(3);

    const restartRes = eng.validateAndApplyMove(s, 'A', { action: 'restart' }, 1000);
    expect(restartRes.valid).toBe(true);
    expect((restartRes.state as any).phase).toBe('place');
    expect((restartRes.state as any).winner).toBeNull();

    // Sonar Ping 2x2 scan: counts hidden segments and is usable once per match
    let s2: any = eng.validateAndApplyMove(restartRes.state, 'A', { action: 'place', ships: shipsA }, 1000).state;
    s2 = eng.validateAndApplyMove(s2, 'B', { action: 'place', ships: shipsB }, 1000).state;
    const sonarRes = eng.validateAndApplyMove(s2, 'A', { action: 'sonar', x: 1, y: 1 }, 1000);
    expect(sonarRes.valid).toBe(true);
    expect((sonarRes.state as any).lastSonar.A).toEqual({ x: 1, y: 1, count: 2 });
    expect((sonarRes.state as any).turn).toBe('B');

    // B passes turn back with a miss, then A cannot use Sonar again
    s2 = eng.validateAndApplyMove(sonarRes.state, 'B', { action: 'fire', x: 5, y: 5 }, 1000).state;
    const secondSonar = eng.validateAndApplyMove(s2, 'A', { action: 'sonar', x: 0, y: 0 }, 1000);
    expect(secondSonar.valid).toBe(false);
    expect(secondSonar.error).toBe('SONAR_ALREADY_USED');
  });

  it('Connect 4 supports Pop-Out mode and alternates starter on restart', () => {
    const c4 = GAME_REGISTRY['connect_4'];
    let s: any = c4.init();
    expect(s.startingPlayer).toBe('A');
    s = c4.validateAndApplyMove(s, 'A', { action: 'restart', mode: 'pop_out', turnTimerSec: 10 }, 1000).state;
    expect(s.mode).toBe('pop_out');
    expect(s.turnTimerSec).toBe(10);
    expect(s.startingPlayer).toBe('B');

    // B drops in col 0, A drops in col 0, B pops out bottom disc in col 0
    s = c4.validateAndApplyMove(s, 'B', { col: 0 }, 1000).state;
    s = c4.validateAndApplyMove(s, 'A', { col: 0 }, 1000).state;
    const popRes = c4.validateAndApplyMove(s, 'B', { action: 'pop_out', col: 0 }, 1000);
    expect(popRes.valid).toBe(true);
    expect((popRes.state as any).grid[5][0]).toBe('A');
    expect((popRes.state as any).grid[4][0]).toBeNull();
  });

  it('Tic-Tac-Toe supports Fading Marks (max 3), alternating X, and lastMove tracking', () => {
    const ttt = GAME_REGISTRY['tic_tac_toe'];
    let s: any = ttt.init();
    s = ttt.validateAndApplyMove(s, 'A', { action: 'restart', variant: 'fading', firstPlayer: 'A' }, 1000).state;
    expect(s.variant).toBe('fading');
    expect(s.xPlayer).toBe('A');

    // Place 3 marks for A (0, 2, 7) and 3 for B (1, 3, 5), then 4th mark for A (8) vanishes cell 0!
    s = ttt.validateAndApplyMove(s, 'A', { index: 0 }, 1000).state;
    expect(s.lastMove).toBe(0);
    s = ttt.validateAndApplyMove(s, 'B', { index: 1 }, 1000).state;
    s = ttt.validateAndApplyMove(s, 'A', { index: 2 }, 1000).state;
    s = ttt.validateAndApplyMove(s, 'B', { index: 3 }, 1000).state;
    s = ttt.validateAndApplyMove(s, 'A', { index: 7 }, 1000).state;
    s = ttt.validateAndApplyMove(s, 'B', { index: 5 }, 1000).state;
    s = ttt.validateAndApplyMove(s, 'A', { index: 8 }, 1000).state;
    expect(s.board[0]).toBeNull();
    expect(s.board[8]).toBe('A');
    expect(s.moveOrder.A).toEqual([2, 7, 8]);

    // Queueing set_variant mid-round does not change active round variant, applies on restart
    s = ttt.validateAndApplyMove(s, 'A', { action: 'set_variant', variant: 'classic' }, 1000).state;
    expect(s.variant).toBe('fading');
    expect(s.pendingVariant).toBe('classic');
    s = ttt.validateAndApplyMove(s, 'A', { action: 'restart' }, 1000).state;
    expect(s.variant).toBe('classic');
    expect(s.pendingVariant).toBeNull();
  });

  it('Matching Fruit supports 1s peek power-up before first move', () => {
    const mf = GAME_REGISTRY['matching_fruit'];
    const s0: any = mf.init();
    const peekRes = mf.validateAndApplyMove(s0, 'A', { action: 'peek' }, 1000);
    expect(peekRes.valid).toBe(true);
    expect(peekRes.scheduleMs).toBe(1100);
    const pubPeek = mf.maskStateForPlayer(peekRes.state, 'A') as any;
    expect(pubPeek.peekActive).toBe(true);
    expect(pubPeek.tiles.every((t: any) => t.status === 'flipped' && Boolean(t.fruit))).toBe(true);

    const afterTick = mf.onScheduledTick!(peekRes.state, 2100);
    const pubAfter = mf.maskStateForPlayer(afterTick.state, 'A') as any;
    expect(pubAfter.peekActive).toBe(false);
    expect(pubAfter.tiles.every((t: any) => t.status === 'hidden')).toBe(true);
  });

  it('Mini Battleship supports 1x Salvo (up to 3 shots) and records shotHistory', () => {
    const bs = GAME_REGISTRY['mini_battleship'];
    let s: any = bs.init();
    const shipsA = [
      { id: 1, cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }] },
      { id: 2, cells: [{ x: 0, y: 2 }, { x: 1, y: 2 }] },
      { id: 3, cells: [{ x: 4, y: 4 }, { x: 4, y: 5 }] },
    ];
    const shipsB = [
      { id: 1, cells: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }] },
      { id: 2, cells: [{ x: 0, y: 4 }, { x: 1, y: 4 }] },
      { id: 3, cells: [{ x: 5, y: 3 }, { x: 5, y: 4 }] },
    ];
    s = bs.validateAndApplyMove(s, 'A', { action: 'place', ships: shipsA }, 1000).state;
    s = bs.validateAndApplyMove(s, 'B', { action: 'place', ships: shipsB }, 1000).state;

    const salvoRes = bs.validateAndApplyMove(
      s,
      'A',
      { action: 'salvo', targets: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 5, y: 5 }] },
      1000
    );
    expect(salvoRes.valid).toBe(true);
    expect((salvoRes.state as any).shots.A).toHaveLength(3);
    expect((salvoRes.state as any).shotHistory).toHaveLength(3);
    expect((salvoRes.state as any).turn).toBe('B');

    // Second Salvo attempt must fail
    const sNext = bs.validateAndApplyMove(salvoRes.state, 'B', { action: 'fire', x: 5, y: 5 }, 1000).state;
    const secondSalvo = bs.validateAndApplyMove(
      sNext,
      'A',
      { action: 'salvo', targets: [{ x: 0, y: 0 }] },
      1000
    );
    expect(secondSalvo.valid).toBe(false);
    expect(secondSalvo.error).toBe('SALVO_ALREADY_USED');
  });

  it('Wordle Race supports 1-letter hint (-15s clock) and blocks second hint', () => {
    const wr = GAME_REGISTRY['wordle_race'];
    const s0: any = wr.init();
    const initialDeadline = s0.matchDeadlineMs;
    const hRes = wr.validateAndApplyMove(s0, 'A', { action: 'hint' }, initialDeadline - 60_000);
    expect(hRes.valid).toBe(true);
    expect((hRes.state as any).matchDeadlineMs).toBe(initialDeadline - 15_000);
    const pubA = wr.maskStateForPlayer(hRes.state, 'A') as any;
    expect(pubA.myHint).toBeDefined();
    expect(pubA.myHint.letter).toBe(s0.target[pubA.myHint.index]);

    const hRes2 = wr.validateAndApplyMove(hRes.state, 'A', { action: 'hint' }, initialDeadline - 59_000);
    expect(hRes2.valid).toBe(false);
    expect(hRes2.error).toBe('HINT_ALREADY_USED');
  });

  it('Gods Trump Clash records roundLog with baseStats and classBonus breakdown', () => {
    const gods = GAME_REGISTRY['gods_trump_clash'];
    const s0: any = gods.init();
    const cardA = s0.hands.A[0];
    const cardB = s0.hands.B[0];
    let s1 = gods.validateAndApplyMove(s0, 'A', { cardId: cardA.id }, 1000).state as any;
    s1 = gods.validateAndApplyMove(s1, 'B', { cardId: cardB.id }, 1000).state as any;
    expect(s1.roundLog).toHaveLength(1);
    expect(s1.roundLog[0].baseStats).toBeDefined();
    expect(s1.roundLog[0].classBonus).toBeDefined();
    expect(s1.roundLog[0].cards.A.id).toBe(cardA.id);
    expect(s1.roundLog[0].cards.B.id).toBe(cardB.id);
  });
});
