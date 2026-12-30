import { describe, it, expect } from 'vitest';
import { getBestChessMove } from '../src/bot/chessEngine.js';


describe('AtlasBot 0x88 Chess Engine', () => {
  it('solves Mate-in-1 (Rd8#)', () => {
    const res = getBestChessMove('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 120_000, { skipBook: true });
    expect(res).not.toBeNull();
    expect(`${res!.from}${res!.to}`).toBe('d1d8');
  });

  it("solves Scholar's Mate-in-1 (Qxf7#)", () => {
    const res = getBestChessMove(
      'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
      120_000,
      { skipBook: true }
    );
    expect(res).not.toBeNull();
    expect(`${res!.from}${res!.to}`).toBe('h5f7');
  });

  it('finds forcing winning line in tactical position (5rk1/5ppp/8/8/8/8/1Q3PPP/4R1K1 w)', () => {
    const res = getBestChessMove('5rk1/5ppp/8/8/8/8/1Q3PPP/4R1K1 w - - 0 1', 120_000, {
      skipBook: true,
    });
    expect(res).not.toBeNull();
    expect(res!.depth).toBeGreaterThanOrEqual(4);
    expect(res!.score).toBeGreaterThan(300);
  });

  it('captures hanging free Queen when d-file is open (Qxd4) and attacks Queen on Nf3 when d2 pawn is present', () => {
    const resOpen = getBestChessMove(
      'rnb1kbnr/pppppppp/8/8/3q4/2N5/PPP1PPPP/R1BQKBNR w KQkq - 0 1',
      120_000,
      { skipBook: true }
    );
    expect(resOpen).not.toBeNull();
    expect(`${resOpen!.from}${resOpen!.to}`).toBe('d1d4');

    const resBlocked = getBestChessMove(
      'rnb1kbnr/pppppppp/8/8/3q4/2N5/PPPPPPPP/R1BQKBNR w KQkq - 0 1',
      120_000,
      { skipBook: true }
    );
    expect(resBlocked).not.toBeNull();
    expect(`${resBlocked!.from}${resBlocked!.to}`).toBe('g1f3');
  });

  it('reaches Depth >= 5 in < 700ms from starting position (book bypassed) and plays a sound opening move', () => {
    const res = getBestChessMove('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 120_000, {
      skipBook: true,
    });
    expect(res).not.toBeNull();
    expect(res!.depth).toBeGreaterThanOrEqual(5);
    expect(res!.timeMs).toBeLessThan(700);
    expect(['e2e4', 'd2d4', 'g1f3', 'c2c4']).toContain(`${res!.from}${res!.to}`);
  });
});
