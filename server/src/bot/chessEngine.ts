import crypto from 'node:crypto';
import { Chess } from 'chess.js';

// Piece encoding (signed: positive = White, negative = Black)
const EMPTY = 0;
const PAWN = 1;
const KNIGHT = 2;
const BISHOP = 3;
const ROOK = 4;
const QUEEN = 5;
const KING = 6;

const WHITE = 1;
const BLACK = -1;

const MATE_SCORE = 30_000;
const MATE_THRESHOLD = 29_000;
const MAX_PLY = 64;

// Transposition Table: 131,072 entries (power of 2)
const TT_SIZE = 1 << 17; // 131072
const TT_MASK = TT_SIZE - 1;
const TT_EMPTY = 0;
const TT_EXACT = 1;
const TT_LOWER = 2;
const TT_UPPER = 3;

const FILES = 'abcdefgh';

// Offsets in 0x88 coordinates (rank 8 = row 0 .. rank 1 = row 7)
const KNIGHT_OFFSETS = [-33, -31, -18, -14, 14, 18, 31, 33];
const BISHOP_OFFSETS = [-17, -15, 15, 17];
const ROOK_OFFSETS = [-16, -1, 1, 16];
const KING_OFFSETS = [-17, -16, -15, -1, 1, 15, 16, 17];

// Castling rights bitmask: K=1, Q=2, k=4, q=8
const CASTLING_MASK = new Int8Array(128).fill(15);
CASTLING_MASK[0] = 7; // a8 -> clear q (8)
CASTLING_MASK[4] = 3; // e8 -> clear k|q (12)
CASTLING_MASK[7] = 11; // h8 -> clear k (4)
CASTLING_MASK[112] = 13; // a1 -> clear Q (2)
CASTLING_MASK[116] = 12; // e1 -> clear K|Q (3)
CASTLING_MASK[119] = 14; // h1 -> clear K (1)

// PeSTO Tapered Evaluation: Material & Piece-Square Tables (White orientation: index 0 = a8 .. 63 = h1)
const MG_VALUE = [0, 82, 337, 365, 477, 1025, 0];
const EG_VALUE = [0, 94, 281, 297, 512, 936, 0];
const GAME_PHASE_INC = [0, 0, 1, 1, 2, 4, 0];
const MVV_VAL = [0, 100, 320, 330, 500, 900, 20000];

const MG_PAWN = [
    0,   0,   0,   0,   0,   0,  0,   0,
   98, 134,  61,  95,  68, 126, 34, -11,
   -6,   7,  26,  31,  65,  56, 25, -20,
  -14,  13,   6,  21,  23,  12, 17, -23,
  -27,  -2,  -5,  12,  17,   6, 10, -25,
  -26,  -4,  -4, -10,   3,   3, 33, -12,
  -35,  -1, -20, -23, -15,  24, 38, -22,
    0,   0,   0,   0,   0,   0,  0,   0,
];
const EG_PAWN = [
    0,   0,   0,   0,   0,   0,   0,   0,
  178, 173, 158, 134, 147, 132, 165, 187,
   94, 100,  85,  67,  56,  53,  82,  84,
   32,  24,  13,   5,  -2,   4,  17,  17,
   13,   9,  -3,  -7,  -7,  -8,   3,  -1,
    4,   7,  -6,   1,   0,  -5,  -1,  -8,
   13,   8,   8,  10,  13,   0,   2,  -7,
    0,   0,   0,   0,   0,   0,   0,   0,
];

const MG_KNIGHT = [
  -167, -89, -34, -49,  61, -97, -15, -107,
   -73, -41,  72,  36,  23,  62,   7,  -17,
   -47,  60,  37,  65,  84, 129,  73,   44,
    -9,  17,  19,  53,  37,  69,  18,   22,
   -13,   4,  16,  13,  28,  19,  21,   -8,
   -23,  -9,  12,  10,  19,  17,  25,  -16,
   -29, -53, -12,  -3,  -1,  18, -14,  -19,
  -105, -21, -58, -33, -17, -28, -19,  -23,
];
const EG_KNIGHT = [
  -58, -38, -13, -28, -31, -27, -63, -99,
  -25,  -8, -25,  -2,  -9, -25, -24, -52,
  -24, -20,  10,   9,  -1,  -9, -19, -41,
  -17,   3,  22,  22,  22,  11,   8, -18,
  -18,  -6,  16,  25,  16,  17,   4, -18,
  -23,  -3,  -1,  15,  10,  -3, -20, -22,
  -42, -20, -10,  -5,  -2, -20, -23, -44,
  -29, -51, -23, -15, -22, -18, -50, -64,
];

const MG_BISHOP = [
  -29,   4, -82, -37, -25, -42,   7,  -8,
  -26,  16, -18, -13,  30,  59,  18, -47,
  -16,  37,  43,  40,  35,  50,  37,  -2,
   -4,   5,  19,  50,  37,  37,   7,  -2,
   -6,  13,  13,  26,  34,  12,  10,   4,
    0,  15,  15,  15,  14,  27,  18,  10,
    4,  15,  16,   0,   7,  21,  33,   1,
  -33,  -3, -14, -21, -13, -12, -39, -21,
];
const EG_BISHOP = [
  -14, -21, -11,  -8,  -7,  -9, -17, -24,
   -8,  -4,   7, -12,  -3, -13,  -4, -14,
    2,  -8,   0,  -1,  -2,   6,   0,   4,
   -3,   9,  12,   9,  14,  10,   3,   2,
   -6,   3,  13,  19,   7,  10,  -3,  -9,
  -12,  -3,   8,  10,  13,   3,  -7, -15,
  -14, -18,  -7,  -1,   4,  -9, -15, -27,
  -23,  -9, -23,  -5,  -9, -16,  -5, -17,
];

const MG_ROOK = [
   32,  42,  32,  51, 63,  9,  31,  43,
   27,  32,  58,  62, 80, 67,  26,  44,
   -5,  19,  26,  36, 17, 45,  61,  16,
  -24, -11,   7,  26, 24, 35,  -8, -20,
  -36, -26, -12,  -1,  9, -7,   6, -23,
  -45, -25, -16, -17,  3,  0,  -5, -33,
  -44, -16, -20,  -9, -1, 11,  -6, -71,
  -19, -13,   1,  17, 16,  7, -37, -26,
];
const EG_ROOK = [
   13, 10, 18, 15, 12,  12,   8,   5,
   11, 13, 13, 11, -3,   3,   8,   3,
    7,  7,  7,  5,  4,  -3,  -5,  -3,
    4,  3, 13,  1,  2,   1,  -1,   2,
    3,  5,  8,  4, -5,  -6,  -8, -11,
   -4,  0, -5, -1, -7, -12,  -8, -16,
   -6, -6,  0,  2, -9,  -9, -11,  -3,
   -9,  2,  3, -1, -5, -13,   4, -20,
];

const MG_QUEEN = [
  -28,   0,  29,  12,  59,  44,  43,  45,
  -24, -39,  -5,   1, -16,  57,  28,  54,
  -13, -17,   7,   8,  29,  56,  47,  57,
  -27, -27, -16, -16,  -1,  17,  -2,   1,
   -9, -26,  -9, -10,  -2,  -4,   3,  -3,
  -14,   2, -11,  -2,  -5,   2,  14,   5,
  -35,  -8,  11,   2,   8,  15,  -3,   1,
   -1, -18,  -9,  10, -15, -25, -31, -50,
];
const EG_QUEEN = [
   -9,  22,  22,  27,  27,  19,  10,  20,
  -17,  20,  32,  41,  58,  25,  30,   0,
  -20,   6,   9,  49,  47,  35,  19,   9,
    3,  22,  24,  45,  57,  40,  57,  36,
  -18,  28,  19,  47,  31,  34,  39,  23,
  -16, -27,  15,   6,   9,  17,  10,   5,
  -22, -23, -30, -16, -16, -23, -36, -32,
  -33, -28, -22, -43,  -5, -32, -20, -41,
];

const MG_KING = [
  -65,  23,  16, -15, -56, -34,   2,  13,
   29,  -1, -20,  -7,  -8,  -4, -38, -29,
   -9,  24,   2, -16, -20,   6,  22, -22,
  -17, -20, -12, -27, -30, -25, -14, -36,
  -49,  -1, -27, -39, -46, -44, -33, -51,
  -14, -14, -22, -46, -44, -30, -15, -27,
    1,   7,  -8, -64, -43, -16,   9,   8,
  -15,  36,  12, -54,   8, -28,  24,  14,
];
const EG_KING = [
  -74, -35, -18, -18, -11,  15,   4, -17,
  -12,  17,  14,  17,  17,  38,  23,  11,
   10,  17,  23,  15,  20,  45,  44,  13,
   -8,  22,  24,  27,  26,  33,  26,   3,
  -18,  -4,  21,  24,  27,  23,   9, -11,
  -19,  -3,  11,  21,  23,  16,   7,  -9,
  -27, -11,   4,  13,  14,   4,  -5, -17,
  -53, -33, -21, -13, -12, -14, -24, -44,
];

const MG_TABLES = [[], MG_PAWN, MG_KNIGHT, MG_BISHOP, MG_ROOK, MG_QUEEN, MG_KING];
const EG_TABLES = [[], EG_PAWN, EG_KNIGHT, EG_BISHOP, EG_ROOK, EG_QUEEN, EG_KING];
const PASSED_PAWN_BONUS = [0, 10, 16, 26, 46, 76, 125, 0];

// Precomputed 128-sized PeSTO tables per piece index (offset +6 for -6..+6)
const MG_PST = Array.from({ length: 13 }, () => new Int32Array(128));
const EG_PST = Array.from({ length: 13 }, () => new Int32Array(128));
for (let pt = PAWN; pt <= KING; pt++) {
  for (let sq = 0; sq < 128; sq++) {
    if ((sq & 0x88) !== 0) continue;
    const r = sq >> 4;
    const f = sq & 7;
    const idxW = r * 8 + f;
    const idxB = (7 - r) * 8 + f;
    MG_PST[6 + pt][sq] = MG_VALUE[pt] + MG_TABLES[pt][idxW];
    EG_PST[6 + pt][sq] = EG_VALUE[pt] + EG_TABLES[pt][idxW];
    MG_PST[6 - pt][sq] = -(MG_VALUE[pt] + MG_TABLES[pt][idxB]);
    EG_PST[6 - pt][sq] = -(EG_VALUE[pt] + EG_TABLES[pt][idxB]);
  }
}

// Deterministic 64-bit Zobrist tables (split into two 32-bit ints)
let zSeed = 0x9e3779b9;
function nextRand32(): number {
  zSeed ^= zSeed << 13;
  zSeed ^= zSeed >>> 17;
  zSeed ^= zSeed << 5;
  return zSeed | 0;
}

const Z_PIECE_LO = Array.from({ length: 13 }, () => new Int32Array(128));
const Z_PIECE_HI = Array.from({ length: 13 }, () => new Int32Array(128));
for (let p = 0; p < 13; p++) {
  if (p === 6) continue;
  for (let sq = 0; sq < 128; sq++) {
    if ((sq & 0x88) === 0) {
      Z_PIECE_LO[p][sq] = nextRand32();
      Z_PIECE_HI[p][sq] = nextRand32();
    }
  }
}
const Z_SIDE_LO = nextRand32();
const Z_SIDE_HI = nextRand32();
const Z_CASTLE_LO = new Int32Array(16);
const Z_CASTLE_HI = new Int32Array(16);
for (let i = 0; i < 16; i++) {
  Z_CASTLE_LO[i] = nextRand32();
  Z_CASTLE_HI[i] = nextRand32();
}
const Z_EP_LO = new Int32Array(8);
const Z_EP_HI = new Int32Array(8);
for (let f = 0; f < 8; f++) {
  Z_EP_LO[f] = nextRand32();
  Z_EP_HI[f] = nextRand32();
}

// Pack move into a 20-bit integer: from(7) | to(7) | promo(3) | isEp(1) | isCastle(1) | isCap(1)
function encodeMove(
  from: number,
  to: number,
  promo = 0,
  isEp = false,
  isCastle = false,
  isCap = false
): number {
  return (
    from |
    (to << 7) |
    (promo << 14) |
    (isEp ? 1 << 17 : 0) |
    (isCastle ? 1 << 18 : 0) |
    (isCap ? 1 << 19 : 0)
  );
}

function sqToAlg(sq: number): string {
  return `${FILES[sq & 7]}${8 - (sq >> 4)}`;
}

function algToSq(alg: string): number {
  const f = FILES.indexOf(alg[0]);
  const r = 8 - Number(alg[1]);
  return (r << 4) | f;
}

// ~50-Position Mainline Opening Book keyed by 4-field normalized FEN
const OPENING_BOOK: Record<string, string[]> = {
  // Starting position (White)
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -': ['e2e4', 'd2d4', 'c2c4', 'g1f3'],

  // Responses to 1. e4
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -': ['c7c5', 'e7e5', 'e7e6', 'c7c6'],
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3': ['c7c5', 'e7e5', 'e7e6', 'c7c6'],

  // 1. e4 e5
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['g1f3', 'f1c4'],
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': ['b8c6', 'g8f6'],
  'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -': ['f1b5', 'f1c4', 'd2d4'],
  // Ruy Lopez
  'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq -': ['a7a6', 'g8f6'],
  'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq -': ['b5a4'],
  'r1bqkbnr/1ppp1ppp/p1n5/4p3/B3P3/5N2/PPPP1PPP/RNBQK2R b KQkq -': ['g8f6', 'b7b5'],
  'r1bqkb1r/1ppp1ppp/p1n2n2/4p3/B3P3/5N2/PPPP1PPP/RNBQK2R w KQkq -': ['e1g1', 'd2d3'],
  'r1bqkb1r/1ppp1ppp/p1n2n2/4p3/B3P3/5N2/PPPP1PPP/RNBQ1RK1 b kq -': ['f8e7', 'b7b5'],
  // Italian Game & Two Knights
  'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq -': ['f8c5', 'g8f6'],
  'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -': ['c2c3', 'd2d3', 'e1g1'],
  'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R b KQkq -': ['g8f6'],
  'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -': ['d2d3', 'f3g5'],
  // Scotch Game
  'r1bqkbnr/pppp1ppp/2n5/4p3/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq -': ['e5d4'],
  'r1bqkbnr/pppp1ppp/2n5/4p3/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq d3': ['e5d4'],
  'r1bqkbnr/pppp1ppp/2n5/8/3pP3/5N2/PPP2PPP/RNBQKB1R w KQkq -': ['f3d4'],

  // Sicilian Defense
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['g1f3', 'b1c3', 'c2c3'],
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq c6': ['g1f3', 'b1c3', 'c2c3'],
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': ['d7d6', 'b8c6', 'e7e6'],
  'rnbqkbnr/pp2pppp/3p4/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -': ['d2d4'],
  'rnbqkbnr/pp2pppp/3p4/2p5/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq -': ['c5d4'],
  'rnbqkbnr/pp2pppp/3p4/2p5/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq d3': ['c5d4'],
  'rnbqkbnr/pp2pppp/3p4/8/3pP3/5N2/PPP2PPP/RNBQKB1R w KQkq -': ['f3d4'],
  'rnbqkbnr/pp2pppp/3p4/8/3NP3/8/PPP2PPP/RNBQKB1R b KQkq -': ['g8f6'],
  'rnbqkb1r/pp2pppp/3p1n2/8/3NP3/8/PPP2PPP/RNBQKB1R w KQkq -': ['b1c3'],
  'rnbqkb1r/pp2pppp/3p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R b KQkq -': ['a7a6', 'e7e6', 'g7g6'],
  'r1bqkbnr/pp1ppppp/2n5/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -': ['d2d4', 'f1b5'],
  'rnbqkbnr/pp1p1ppp/4p3/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -': ['d2d4'],

  // French Defense
  'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['d2d4'],
  'rnbqkbnr/pppp1ppp/4p3/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq -': ['d7d5'],
  'rnbqkbnr/pppp1ppp/4p3/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq d3': ['d7d5'],
  'rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq -': ['b1c3', 'b1d2', 'e4e5'],
  'rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/2N5/PPP2PPP/R1BQKBNR b KQkq -': ['g8f6', 'f8b4'],

  // Caro-Kann Defense
  'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['d2d4'],
  'rnbqkbnr/pp1ppppp/2p5/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq -': ['d7d5'],
  'rnbqkbnr/pp1ppppp/2p5/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq d3': ['d7d5'],
  'rnbqkbnr/pp2pppp/2p5/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq -': ['b1c3', 'e4e5', 'e4d5'],
  'rnbqkbnr/pp2pppp/2p5/3p4/3PP3/2N5/PPP2PPP/R1BQKBNR b KQkq -': ['d5e4'],

  // 1. d4 & Queen's Gambit & Indian Defenses
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -': ['d7d5', 'g8f6'],
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq d3': ['d7d5', 'g8f6'],
  'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq -': ['c2c4', 'g1f3'],
  'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq -': ['e7e6', 'c7c6'],
  'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq c3': ['e7e6', 'c7c6'],
  'rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq -': ['b1c3', 'g1f3'],
  'rnbqkbnr/pp2pppp/2p5/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq -': ['g1f3', 'b1c3'],
  'rnbqkb1r/pppppppp/5n2/8/3P4/8/PPP1PPPP/RNBQKBNR w KQkq -': ['c2c4', 'g1f3'],
  'rnbqkb1r/pppppppp/5n2/8/2PP4/8/PP2PPPP/RNBQKBNR b KQkq -': ['e7e6', 'g7g6'],
  'rnbqkb1r/pppppppp/5n2/8/2PP4/8/PP2PPPP/RNBQKBNR b KQkq c3': ['e7e6', 'g7g6'],
  'rnbqkb1r/pppppp1p/5np1/8/2PP4/8/PP2PPPP/RNBQKBNR w KQkq -': ['b1c3', 'g1f3'],
  'rnbqkb1r/pppppp1p/5np1/8/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq -': ['f8g7', 'd7d5'],
  'rnbqkb1r/pppp1ppp/4pn2/8/2PP4/8/PP2PPPP/RNBQKBNR w KQkq -': ['b1c3', 'g1f3'],
  'rnbqkb1r/pppp1ppp/4pn2/8/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq -': ['f8b4', 'd7d5'],

  // 1. c4 & 1. Nf3
  'rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b KQkq -': ['e7e5', 'g8f6', 'c7c5'],
  'rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b KQkq c3': ['e7e5', 'g8f6', 'c7c5'],
  'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq -': ['d7d5', 'g8f6', 'c7c5'],
};

function normalizeBookKey(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  return parts.slice(0, 4).join(' ');
}

export interface ChessSearchResult {
  from: string;
  to: string;
  promotion?: 'q' | 'r' | 'b' | 'n';
  depth: number;
  nodes: number;
  timeMs: number;
  score: number;
  fromBook: boolean;
}

interface UndoEntry {
  captured: number;
  movedPiece: number;
  castling: number;
  epSq: number;
  halfmove: number;
  kingSqW: number;
  kingSqB: number;
  hashLo: number;
  hashHi: number;
}

class FastBoard0x88 {
  board = new Int8Array(128);
  turn = WHITE;
  castling = 15;
  epSq = -1;
  halfmove = 0;
  kingSqW = 116;
  kingSqB = 4;
  hashLo = 0;
  hashHi = 0;

  undoStack: UndoEntry[] = Array.from({ length: MAX_PLY + 8 }, () => ({
    captured: 0,
    movedPiece: 0,
    castling: 0,
    epSq: -1,
    halfmove: 0,
    kingSqW: 116,
    kingSqB: 4,
    hashLo: 0,
    hashHi: 0,
  }));
  undoTop = 0;

  // Repetition path stack
  pathHashLo = new Int32Array(256);
  pathHashHi = new Int32Array(256);
  pathLen = 0;

  // Transposition table
  ttKeyLo = new Int32Array(TT_SIZE);
  ttKeyHi = new Int32Array(TT_SIZE);
  ttScore = new Int32Array(TT_SIZE);
  ttDepth = new Int8Array(TT_SIZE);
  ttFlag = new Uint8Array(TT_SIZE);
  ttMove = new Int32Array(TT_SIZE);

  // Move buffers & ordering heuristics
  moveLists = Array.from({ length: MAX_PLY + 4 }, () => new Int32Array(256));
  scoreLists = Array.from({ length: MAX_PLY + 4 }, () => new Int32Array(256));
  killers = Array.from({ length: MAX_PLY + 4 }, () => new Int32Array(2));
  history = Array.from({ length: 13 }, () => new Int32Array(128));

  // Search control
  nodes = 0;
  startMs = 0;
  budgetMs = 600;
  aborted = false;

  loadFen(fen: string): void {
    this.board.fill(0);
    const parts = fen.trim().split(/\s+/);
    const rows = parts[0].split('/');
    const charMap: Record<string, number> = {
      P: PAWN,
      N: KNIGHT,
      B: BISHOP,
      R: ROOK,
      Q: QUEEN,
      K: KING,
      p: -PAWN,
      n: -KNIGHT,
      b: -BISHOP,
      r: -ROOK,
      q: -QUEEN,
      k: -KING,
    };

    for (let r = 0; r < 8; r++) {
      let f = 0;
      for (const ch of rows[r]) {
        if (ch >= '1' && ch <= '8') {
          f += Number(ch);
        } else {
          const piece = charMap[ch] ?? 0;
          const sq = (r << 4) | f;
          this.board[sq] = piece;
          if (piece === KING) this.kingSqW = sq;
          else if (piece === -KING) this.kingSqB = sq;
          f++;
        }
      }
    }

    this.turn = parts[1] === 'b' ? BLACK : WHITE;

    const cStr = parts[2] ?? '-';
    let cMask = 0;
    if (cStr.includes('K')) cMask |= 1;
    if (cStr.includes('Q')) cMask |= 2;
    if (cStr.includes('k')) cMask |= 4;
    if (cStr.includes('q')) cMask |= 8;
    this.castling = cMask;

    const epStr = parts[3] ?? '-';
    this.epSq = epStr !== '-' && epStr.length === 2 ? algToSq(epStr) : -1;
    this.halfmove = parts[4] ? Number(parts[4]) || 0 : 0;
    this.undoTop = 0;
    this.recomputeHash();
  }

  recomputeHash(): void {
    let lo = 0;
    let hi = 0;
    for (let sq = 0; sq < 128; sq++) {
      if ((sq & 0x88) !== 0) continue;
      const p = this.board[sq];
      if (p !== 0) {
        lo ^= Z_PIECE_LO[p + 6][sq];
        hi ^= Z_PIECE_HI[p + 6][sq];
      }
    }
    if (this.turn === BLACK) {
      lo ^= Z_SIDE_LO;
      hi ^= Z_SIDE_HI;
    }
    lo ^= Z_CASTLE_LO[this.castling];
    hi ^= Z_CASTLE_HI[this.castling];
    if (this.epSq !== -1) {
      const f = this.epSq & 7;
      lo ^= Z_EP_LO[f];
      hi ^= Z_EP_HI[f];
    }
    this.hashLo = lo;
    this.hashHi = hi;
  }

  seedHistory(fenHistory: string[] | undefined): void {
    this.pathLen = 0;
    if (!fenHistory || fenHistory.length === 0) return;
    // Keep at most the last 120 positions to detect repetitions in search
    const start = Math.max(0, fenHistory.length - 120);
    const saved = new FastBoard0x88();
    for (let i = start; i < fenHistory.length; i++) {
      saved.loadFen(fenHistory[i]);
      this.pathHashLo[this.pathLen] = saved.hashLo;
      this.pathHashHi[this.pathLen] = saved.hashHi;
      this.pathLen++;
    }
  }

  isSquareAttacked(sq: number, bySide: number): boolean {
    const b = this.board;

    // Pawns
    if (bySide === WHITE) {
      const s1 = sq + 15;
      if ((s1 & 0x88) === 0 && b[s1] === PAWN) return true;
      const s2 = sq + 17;
      if ((s2 & 0x88) === 0 && b[s2] === PAWN) return true;
    } else {
      const s1 = sq - 15;
      if ((s1 & 0x88) === 0 && b[s1] === -PAWN) return true;
      const s2 = sq - 17;
      if ((s2 & 0x88) === 0 && b[s2] === -PAWN) return true;
    }

    // Knights
    const nPiece = bySide * KNIGHT;
    for (let i = 0; i < 8; i++) {
      const s = sq + KNIGHT_OFFSETS[i];
      if ((s & 0x88) === 0 && b[s] === nPiece) return true;
    }

    // Kings
    const kPiece = bySide * KING;
    for (let i = 0; i < 8; i++) {
      const s = sq + KING_OFFSETS[i];
      if ((s & 0x88) === 0 && b[s] === kPiece) return true;
    }

    // Diagonal sliders (Bishop / Queen)
    const bPiece = bySide * BISHOP;
    const qPiece = bySide * QUEEN;
    for (let i = 0; i < 4; i++) {
      const off = BISHOP_OFFSETS[i];
      let s = sq + off;
      while ((s & 0x88) === 0) {
        const p = b[s];
        if (p !== 0) {
          if (p === bPiece || p === qPiece) return true;
          break;
        }
        s += off;
      }
    }

    // Orthogonal sliders (Rook / Queen)
    const rPiece = bySide * ROOK;
    for (let i = 0; i < 4; i++) {
      const off = ROOK_OFFSETS[i];
      let s = sq + off;
      while ((s & 0x88) === 0) {
        const p = b[s];
        if (p !== 0) {
          if (p === rPiece || p === qPiece) return true;
          break;
        }
        s += off;
      }
    }

    return false;
  }

  inCheck(side: number): boolean {
    const kSq = side === WHITE ? this.kingSqW : this.kingSqB;
    return this.isSquareAttacked(kSq, -side);
  }

  generateMoves(ply: number, capturesOnly: boolean): number {
    const list = this.moveLists[ply];
    const b = this.board;
    const side = this.turn;
    let count = 0;

    for (let sq = 0; sq < 128; sq++) {
      if ((sq & 0x88) !== 0) {
        sq += 7;
        continue;
      }
      const p = b[sq];
      if (p === 0 || p * side <= 0) continue;

      const absP = p < 0 ? -p : p;

      if (absP === PAWN) {
        const dir = side === WHITE ? -16 : 16;
        const startRank = side === WHITE ? 6 : 1;
        const promoRank = side === WHITE ? 0 : 7;
        const curRank = sq >> 4;

        // Forward 1 & 2
        const fwd1 = sq + dir;
        if ((fwd1 & 0x88) === 0 && b[fwd1] === 0) {
          const r1 = fwd1 >> 4;
          if (r1 === promoRank) {
            list[count++] = encodeMove(sq, fwd1, QUEEN, false, false, false);
            if (!capturesOnly) {
              list[count++] = encodeMove(sq, fwd1, KNIGHT, false, false, false);
              list[count++] = encodeMove(sq, fwd1, ROOK, false, false, false);
              list[count++] = encodeMove(sq, fwd1, BISHOP, false, false, false);
            }
          } else if (!capturesOnly) {
            list[count++] = encodeMove(sq, fwd1);
            if (curRank === startRank) {
              const fwd2 = fwd1 + dir;
              if (b[fwd2] === 0) {
                list[count++] = encodeMove(sq, fwd2);
              }
            }
          }
        }

        // Captures & En Passant
        for (let ci = 0; ci < 2; ci++) {
          const capSq = fwd1 + (ci === 0 ? -1 : 1);
          if ((capSq & 0x88) !== 0) continue;
          const target = b[capSq];
          if (target !== 0 && target * side < 0) {
            const rc = capSq >> 4;
            if (rc === promoRank) {
              list[count++] = encodeMove(sq, capSq, QUEEN, false, false, true);
              if (!capturesOnly) {
                list[count++] = encodeMove(sq, capSq, KNIGHT, false, false, true);
                list[count++] = encodeMove(sq, capSq, ROOK, false, false, true);
                list[count++] = encodeMove(sq, capSq, BISHOP, false, false, true);
              }
            } else {
              list[count++] = encodeMove(sq, capSq, 0, false, false, true);
            }
          } else if (capSq === this.epSq) {
            list[count++] = encodeMove(sq, capSq, 0, true, false, true);
          }
        }
      } else if (absP === KNIGHT) {
        for (let i = 0; i < 8; i++) {
          const to = sq + KNIGHT_OFFSETS[i];
          if ((to & 0x88) !== 0) continue;
          const target = b[to];
          if (target === 0) {
            if (!capturesOnly) list[count++] = encodeMove(sq, to);
          } else if (target * side < 0) {
            list[count++] = encodeMove(sq, to, 0, false, false, true);
          }
        }
      } else if (absP === BISHOP || absP === ROOK || absP === QUEEN) {
        const offsets =
          absP === BISHOP ? BISHOP_OFFSETS : absP === ROOK ? ROOK_OFFSETS : KING_OFFSETS;
        const len = offsets.length;
        for (let i = 0; i < len; i++) {
          const off = offsets[i];
          let to = sq + off;
          while ((to & 0x88) === 0) {
            const target = b[to];
            if (target === 0) {
              if (!capturesOnly) list[count++] = encodeMove(sq, to);
            } else {
              if (target * side < 0) {
                list[count++] = encodeMove(sq, to, 0, false, false, true);
              }
              break;
            }
            to += off;
          }
        }
      } else {
        // King
        for (let i = 0; i < 8; i++) {
          const to = sq + KING_OFFSETS[i];
          if ((to & 0x88) !== 0) continue;
          const target = b[to];
          if (target === 0) {
            if (!capturesOnly) list[count++] = encodeMove(sq, to);
          } else if (target * side < 0) {
            list[count++] = encodeMove(sq, to, 0, false, false, true);
          }
        }

        // Castling (only when not capturesOnly and king isn't in check)
        if (!capturesOnly) {
          if (side === WHITE && sq === 116) {
            if (
              (this.castling & 1) !== 0 &&
              b[117] === 0 &&
              b[118] === 0 &&
              b[119] === ROOK &&
              !this.isSquareAttacked(116, BLACK) &&
              !this.isSquareAttacked(117, BLACK) &&
              !this.isSquareAttacked(118, BLACK)
            ) {
              list[count++] = encodeMove(116, 118, 0, false, true, false);
            }
            if (
              (this.castling & 2) !== 0 &&
              b[115] === 0 &&
              b[114] === 0 &&
              b[113] === 0 &&
              b[112] === ROOK &&
              !this.isSquareAttacked(116, BLACK) &&
              !this.isSquareAttacked(115, BLACK) &&
              !this.isSquareAttacked(114, BLACK)
            ) {
              list[count++] = encodeMove(116, 114, 0, false, true, false);
            }
          } else if (side === BLACK && sq === 4) {
            if (
              (this.castling & 4) !== 0 &&
              b[5] === 0 &&
              b[6] === 0 &&
              b[7] === -ROOK &&
              !this.isSquareAttacked(4, WHITE) &&
              !this.isSquareAttacked(5, WHITE) &&
              !this.isSquareAttacked(6, WHITE)
            ) {
              list[count++] = encodeMove(4, 6, 0, false, true, false);
            }
            if (
              (this.castling & 8) !== 0 &&
              b[3] === 0 &&
              b[2] === 0 &&
              b[1] === 0 &&
              b[0] === -ROOK &&
              !this.isSquareAttacked(4, WHITE) &&
              !this.isSquareAttacked(3, WHITE) &&
              !this.isSquareAttacked(2, WHITE)
            ) {
              list[count++] = encodeMove(4, 2, 0, false, true, false);
            }
          }
        }
      }
    }

    return count;
  }

  makeMove(move: number): boolean {
    const from = move & 127;
    const to = (move >> 7) & 127;
    const promo = (move >> 14) & 7;
    const isEp = (move & (1 << 17)) !== 0;
    const isCastle = (move & (1 << 18)) !== 0;

    const u = this.undoStack[this.undoTop++];
    const b = this.board;
    const movedPiece = b[from];
    const side = this.turn;

    u.movedPiece = movedPiece;
    u.captured = b[to];
    u.castling = this.castling;
    u.epSq = this.epSq;
    u.halfmove = this.halfmove;
    u.kingSqW = this.kingSqW;
    u.kingSqB = this.kingSqB;
    u.hashLo = this.hashLo;
    u.hashHi = this.hashHi;

    let lo = this.hashLo;
    let hi = this.hashHi;

    // Clear old EP and castling from hash
    if (this.epSq !== -1) {
      const f = this.epSq & 7;
      lo ^= Z_EP_LO[f];
      hi ^= Z_EP_HI[f];
    }
    lo ^= Z_CASTLE_LO[this.castling];
    hi ^= Z_CASTLE_HI[this.castling];

    // Remove piece from `from`
    lo ^= Z_PIECE_LO[movedPiece + 6][from];
    hi ^= Z_PIECE_HI[movedPiece + 6][from];
    b[from] = 0;

    // Remove captured piece (normal or EP)
    if (isEp) {
      const epCapSq = to + (side === WHITE ? 16 : -16);
      const epCapPiece = b[epCapSq];
      u.captured = epCapPiece;
      lo ^= Z_PIECE_LO[epCapPiece + 6][epCapSq];
      hi ^= Z_PIECE_HI[epCapPiece + 6][epCapSq];
      b[epCapSq] = 0;
    } else if (u.captured !== 0) {
      lo ^= Z_PIECE_LO[u.captured + 6][to];
      hi ^= Z_PIECE_HI[u.captured + 6][to];
    }

    // Place moved or promoted piece on `to`
    const placedPiece = promo !== 0 ? side * promo : movedPiece;
    b[to] = placedPiece;
    lo ^= Z_PIECE_LO[placedPiece + 6][to];
    hi ^= Z_PIECE_HI[placedPiece + 6][to];

    // Update king square & castling rook
    const absP = movedPiece < 0 ? -movedPiece : movedPiece;
    if (absP === KING) {
      if (side === WHITE) this.kingSqW = to;
      else this.kingSqB = to;
      if (isCastle) {
        let rFrom = 0;
        let rTo = 0;
        if (to === 118) {
          rFrom = 119;
          rTo = 117;
        } else if (to === 114) {
          rFrom = 112;
          rTo = 115;
        } else if (to === 6) {
          rFrom = 7;
          rTo = 5;
        } else {
          rFrom = 0;
          rTo = 3;
        }
        const rook = b[rFrom];
        lo ^= Z_PIECE_LO[rook + 6][rFrom];
        hi ^= Z_PIECE_HI[rook + 6][rFrom];
        b[rFrom] = 0;
        b[rTo] = rook;
        lo ^= Z_PIECE_LO[rook + 6][rTo];
        hi ^= Z_PIECE_HI[rook + 6][rTo];
      }
    }

    // Update EP target square on double pawn push
    if (absP === PAWN && Math.abs(to - from) === 32) {
      this.epSq = (from + to) >> 1;
      const ef = this.epSq & 7;
      lo ^= Z_EP_LO[ef];
      hi ^= Z_EP_HI[ef];
    } else {
      this.epSq = -1;
    }

    this.castling &= CASTLING_MASK[from] & CASTLING_MASK[to];
    lo ^= Z_CASTLE_LO[this.castling];
    hi ^= Z_CASTLE_HI[this.castling];

    this.halfmove = absP === PAWN || u.captured !== 0 ? 0 : this.halfmove + 1;
    this.turn = -side;
    lo ^= Z_SIDE_LO;
    hi ^= Z_SIDE_HI;

    this.hashLo = lo;
    this.hashHi = hi;

    // Verify own king is not left in check
    const ownKingSq = side === WHITE ? this.kingSqW : this.kingSqB;
    if (this.isSquareAttacked(ownKingSq, -side)) {
      this.unmakeMove(move);
      return false;
    }

    this.pathHashLo[this.pathLen] = lo;
    this.pathHashHi[this.pathLen] = hi;
    this.pathLen++;
    return true;
  }

  unmakeMove(move: number, wasIllegal = false): void {
    if (!wasIllegal && this.pathLen > 0) {
      this.pathLen--;
    }
    const from = move & 127;
    const to = (move >> 7) & 127;
    const isEp = (move & (1 << 17)) !== 0;
    const isCastle = (move & (1 << 18)) !== 0;

    const u = this.undoStack[--this.undoTop];
    const b = this.board;
    const sideBefore = -this.turn;
    this.turn = sideBefore;

    b[from] = u.movedPiece;

    if (isEp) {
      b[to] = 0;
      const epCapSq = to + (sideBefore === WHITE ? 16 : -16);
      b[epCapSq] = u.captured;
    } else {
      b[to] = u.captured;
    }

    if (isCastle) {
      if (to === 118) {
        b[119] = b[117];
        b[117] = 0;
      } else if (to === 114) {
        b[112] = b[115];
        b[115] = 0;
      } else if (to === 6) {
        b[7] = b[5];
        b[5] = 0;
      } else {
        b[0] = b[3];
        b[3] = 0;
      }
    }

    this.castling = u.castling;
    this.epSq = u.epSq;
    this.halfmove = u.halfmove;
    this.kingSqW = u.kingSqW;
    this.kingSqB = u.kingSqB;
    this.hashLo = u.hashLo;
    this.hashHi = u.hashHi;
  }

  unmakeLegalMove(move: number): void {
    this.unmakeMove(move, false);
  }

  // Note: when makeMove rejects illegal move internally it calls unmakeMove(move, false) — wait:
  // `pathLen` wasn't incremented yet when makeMove returned false! Fix: pass wasIllegal = true inside makeMove!

  isRepetition(): boolean {
    if (this.halfmove < 4) return false;
    const curLo = this.hashLo;
    const curHi = this.hashHi;
    const limit = Math.max(0, this.pathLen - 1 - this.halfmove);
    for (let i = this.pathLen - 3; i >= limit; i -= 2) {
      if (this.pathHashLo[i] === curLo && this.pathHashHi[i] === curHi) {
        return true;
      }
    }
    return false;
  }

  evaluate(): number {
    const b = this.board;
    let mgScore = 0;
    let egScore = 0;
    let gamePhase = 0;
    let wBishops = 0;
    let bBishops = 0;

    // Bitmasks per file (0..7) storing rank masks of White/Black pawns for fast passed-pawn detection
    let wPawnFiles = 0;
    let bPawnFiles = 0;
    const wPawnMinRank = new Int8Array(8).fill(8); // closest to rank 8 (smallest row index)
    const bPawnMaxRank = new Int8Array(8).fill(-1); // closest to rank 1 (largest row index)

    for (let sq = 0; sq < 128; sq++) {
      if ((sq & 0x88) !== 0) {
        sq += 7;
        continue;
      }
      const p = b[sq];
      if (p === 0) continue;

      const idx = p + 6;
      mgScore += MG_PST[idx][sq];
      egScore += EG_PST[idx][sq];

      const absP = p < 0 ? -p : p;
      gamePhase += GAME_PHASE_INC[absP];

      if (p === BISHOP) wBishops++;
      else if (p === -BISHOP) bBishops++;
      else if (p === PAWN) {
        const f = sq & 7;
        const r = sq >> 4;
        wPawnFiles |= 1 << f;
        if (r < wPawnMinRank[f]) wPawnMinRank[f] = r;
      } else if (p === -PAWN) {
        const f = sq & 7;
        const r = sq >> 4;
        bPawnFiles |= 1 << f;
        if (r > bPawnMaxRank[f]) bPawnMaxRank[f] = r;
      }
    }

    // Bishop pair bonus
    if (wBishops >= 2) {
      mgScore += 30;
      egScore += 40;
    }
    if (bBishops >= 2) {
      mgScore -= 30;
      egScore -= 40;
    }

    // Passed pawns (rank scaling)
    for (let f = 0; f < 8; f++) {
      if ((wPawnFiles & (1 << f)) !== 0) {
        const r = wPawnMinRank[f];
        let blocked = false;
        for (let af = Math.max(0, f - 1); af <= Math.min(7, f + 1); af++) {
          if (bPawnMaxRank[af] !== -1 && bPawnMaxRank[af] < r) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          const advance = 7 - r;
          mgScore += PASSED_PAWN_BONUS[advance] >> 1;
          egScore += PASSED_PAWN_BONUS[advance];
        }
      }
      if ((bPawnFiles & (1 << f)) !== 0) {
        const r = bPawnMaxRank[f];
        let blocked = false;
        for (let af = Math.max(0, f - 1); af <= Math.min(7, f + 1); af++) {
          if (wPawnMinRank[af] !== 8 && wPawnMinRank[af] > r) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          const advance = r;
          mgScore -= PASSED_PAWN_BONUS[advance] >> 1;
          egScore -= PASSED_PAWN_BONUS[advance];
        }
      }
    }

    // King safety (pawn shield in midgame)
    const mgPhase = gamePhase > 24 ? 24 : gamePhase;
    if (mgPhase >= 6) {
      const wkR = this.kingSqW >> 4;
      const wkF = this.kingSqW & 7;
      if (wkR >= 6) {
        for (let df = -1; df <= 1; df++) {
          const nf = wkF + df;
          if (nf < 0 || nf > 7) continue;
          const s1 = ((wkR - 1) << 4) | nf;
          if (b[s1] === PAWN) mgScore += 14;
          else if (wkR >= 2 && b[((wkR - 2) << 4) | nf] === PAWN) mgScore += 7;
        }
      }

      const bkR = this.kingSqB >> 4;
      const bkF = this.kingSqB & 7;
      if (bkR <= 1) {
        for (let df = -1; df <= 1; df++) {
          const nf = bkF + df;
          if (nf < 0 || nf > 7) continue;
          const s1 = ((bkR + 1) << 4) | nf;
          if (b[s1] === -PAWN) mgScore -= 14;
          else if (bkR <= 5 && b[((bkR + 2) << 4) | nf] === -PAWN) mgScore -= 7;
        }
      }
    }

    const egPhase = 24 - mgPhase;
    const evalWhite = Math.trunc((mgScore * mgPhase + egScore * egPhase) / 24);
    return this.turn === WHITE ? evalWhite : -evalWhite;
  }

  scoreMoves(ply: number, count: number, ttBestMove: number): void {
    const list = this.moveLists[ply];
    const scores = this.scoreLists[ply];
    const b = this.board;
    const k0 = this.killers[ply][0];
    const k1 = this.killers[ply][1];

    for (let i = 0; i < count; i++) {
      const m = list[i];
      if (m === ttBestMove) {
        scores[i] = 2_000_000;
        continue;
      }
      const promo = (m >> 14) & 7;
      const isCap = (m & (1 << 19)) !== 0;
      const from = m & 127;
      const to = (m >> 7) & 127;

      if (isCap) {
        const isEp = (m & (1 << 17)) !== 0;
        const victim = isEp ? PAWN : Math.abs(b[to]);
        const attacker = Math.abs(b[from]);
        scores[i] = 1_000_000 + MVV_VAL[victim] * 10 - MVV_VAL[attacker] + (promo === QUEEN ? 800 : 0);
      } else if (promo !== 0) {
        scores[i] = 900_000 + MVV_VAL[promo];
      } else if (m === k0) {
        scores[i] = 800_000;
      } else if (m === k1) {
        scores[i] = 700_000;
      } else {
        scores[i] = this.history[b[from] + 6][to];
      }
    }
  }

  pickMove(ply: number, startIdx: number, count: number): number {
    const list = this.moveLists[ply];
    const scores = this.scoreLists[ply];
    let bestIdx = startIdx;
    let bestScore = scores[startIdx];
    for (let i = startIdx + 1; i < count; i++) {
      if (scores[i] > bestScore) {
        bestScore = scores[i];
        bestIdx = i;
      }
    }
    if (bestIdx !== startIdx) {
      const tm = list[startIdx];
      list[startIdx] = list[bestIdx];
      list[bestIdx] = tm;
      const ts = scores[startIdx];
      scores[startIdx] = scores[bestIdx];
      scores[bestIdx] = ts;
    }
    return list[startIdx];
  }

  checkTime(): boolean {
    if ((this.nodes & 2047) === 0) {
      if (Date.now() - this.startMs >= this.budgetMs) {
        this.aborted = true;
      }
    }
    return this.aborted;
  }

  quiescence(ply: number, alpha: number, beta: number): number {
    this.nodes++;
    if (this.checkTime()) return alpha;

    if (ply >= MAX_PLY) return this.evaluate();

    const inCheck = this.inCheck(this.turn);
    if (!inCheck) {
      const standPat = this.evaluate();
      if (standPat >= beta) return beta;
      if (standPat > alpha) alpha = standPat;
    }

    const count = this.generateMoves(ply, !inCheck);
    this.scoreMoves(ply, count, 0);

    let legalCount = 0;
    for (let i = 0; i < count; i++) {
      const move = this.pickMove(ply, i, count);
      if (!this.makeMoveSafe(move)) continue;
      legalCount++;

      const score = -this.quiescence(ply + 1, -beta, -alpha);
      this.unmakeMove(move, false);
      if (this.aborted) return alpha;

      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }

    if (inCheck && legalCount === 0) {
      return -MATE_SCORE + ply;
    }
    return alpha;
  }

  makeMoveSafe(move: number): boolean {
    const from = move & 127;
    const to = (move >> 7) & 127;
    const promo = (move >> 14) & 7;
    const isEp = (move & (1 << 17)) !== 0;
    const isCastle = (move & (1 << 18)) !== 0;

    const u = this.undoStack[this.undoTop++];
    const b = this.board;
    const movedPiece = b[from];
    const side = this.turn;

    u.movedPiece = movedPiece;
    u.captured = b[to];
    u.castling = this.castling;
    u.epSq = this.epSq;
    u.halfmove = this.halfmove;
    u.kingSqW = this.kingSqW;
    u.kingSqB = this.kingSqB;
    u.hashLo = this.hashLo;
    u.hashHi = this.hashHi;

    let lo = this.hashLo;
    let hi = this.hashHi;

    if (this.epSq !== -1) {
      const f = this.epSq & 7;
      lo ^= Z_EP_LO[f];
      hi ^= Z_EP_HI[f];
    }
    lo ^= Z_CASTLE_LO[this.castling];
    hi ^= Z_CASTLE_HI[this.castling];

    lo ^= Z_PIECE_LO[movedPiece + 6][from];
    hi ^= Z_PIECE_HI[movedPiece + 6][from];
    b[from] = 0;

    if (isEp) {
      const epCapSq = to + (side === WHITE ? 16 : -16);
      const epCapPiece = b[epCapSq];
      u.captured = epCapPiece;
      lo ^= Z_PIECE_LO[epCapPiece + 6][epCapSq];
      hi ^= Z_PIECE_HI[epCapPiece + 6][epCapSq];
      b[epCapSq] = 0;
    } else if (u.captured !== 0) {
      lo ^= Z_PIECE_LO[u.captured + 6][to];
      hi ^= Z_PIECE_HI[u.captured + 6][to];
    }

    const placedPiece = promo !== 0 ? side * promo : movedPiece;
    b[to] = placedPiece;
    lo ^= Z_PIECE_LO[placedPiece + 6][to];
    hi ^= Z_PIECE_HI[placedPiece + 6][to];

    const absP = movedPiece < 0 ? -movedPiece : movedPiece;
    if (absP === KING) {
      if (side === WHITE) this.kingSqW = to;
      else this.kingSqB = to;
      if (isCastle) {
        let rFrom = 0;
        let rTo = 0;
        if (to === 118) {
          rFrom = 119;
          rTo = 117;
        } else if (to === 114) {
          rFrom = 112;
          rTo = 115;
        } else if (to === 6) {
          rFrom = 7;
          rTo = 5;
        } else {
          rFrom = 0;
          rTo = 3;
        }
        const rook = b[rFrom];
        lo ^= Z_PIECE_LO[rook + 6][rFrom];
        hi ^= Z_PIECE_HI[rook + 6][rFrom];
        b[rFrom] = 0;
        b[rTo] = rook;
        lo ^= Z_PIECE_LO[rook + 6][rTo];
        hi ^= Z_PIECE_HI[rook + 6][rTo];
      }
    }

    if (absP === PAWN && Math.abs(to - from) === 32) {
      this.epSq = (from + to) >> 1;
      const ef = this.epSq & 7;
      lo ^= Z_EP_LO[ef];
      hi ^= Z_EP_HI[ef];
    } else {
      this.epSq = -1;
    }

    this.castling &= CASTLING_MASK[from] & CASTLING_MASK[to];
    lo ^= Z_CASTLE_LO[this.castling];
    hi ^= Z_CASTLE_HI[this.castling];

    this.halfmove = absP === PAWN || u.captured !== 0 ? 0 : this.halfmove + 1;
    this.turn = -side;
    lo ^= Z_SIDE_LO;
    hi ^= Z_SIDE_HI;

    this.hashLo = lo;
    this.hashHi = hi;

    const ownKingSq = side === WHITE ? this.kingSqW : this.kingSqB;
    if (this.isSquareAttacked(ownKingSq, -side)) {
      this.unmakeMove(move, true);
      return false;
    }

    this.pathHashLo[this.pathLen] = lo;
    this.pathHashHi[this.pathLen] = hi;
    this.pathLen++;
    return true;
  }

  negamax(depth: number, ply: number, alpha: number, beta: number): number {
    this.nodes++;
    if (this.checkTime()) return alpha;

    if (ply > 0) {
      if (this.halfmove >= 100 || this.isRepetition()) return 0;
      // Mate distance pruning
      alpha = Math.max(alpha, -MATE_SCORE + ply);
      beta = Math.min(beta, MATE_SCORE - ply - 1);
      if (alpha >= beta) return alpha;
    }

    const inCheck = this.inCheck(this.turn);
    if (inCheck && depth < MAX_PLY - 2) {
      depth++; // Check extension
    }

    if (depth <= 0) {
      return this.quiescence(ply, alpha, beta);
    }

    if (ply >= MAX_PLY) return this.evaluate();

    // Transposition Table Lookup
    const ttIdx = this.hashLo & TT_MASK;
    let ttBestMove = 0;
    const flag = this.ttFlag[ttIdx];
    if (
      flag !== TT_EMPTY &&
      this.ttKeyLo[ttIdx] === this.hashLo &&
      this.ttKeyHi[ttIdx] === this.hashHi
    ) {
      ttBestMove = this.ttMove[ttIdx];
      if (this.ttDepth[ttIdx] >= depth && ply > 0) {
        let ttVal = this.ttScore[ttIdx];
        if (ttVal > MATE_THRESHOLD) ttVal -= ply;
        else if (ttVal < -MATE_THRESHOLD) ttVal += ply;
        if (flag === TT_EXACT) return ttVal;
        if (flag === TT_LOWER && ttVal >= beta) return ttVal;
        if (flag === TT_UPPER && ttVal <= alpha) return ttVal;
      }
    }

    const count = this.generateMoves(ply, false);
    this.scoreMoves(ply, count, ttBestMove);

    let legalCount = 0;
    let bestMove = 0;
    let bestScore = -MATE_SCORE - 10;
    const origAlpha = alpha;

    for (let i = 0; i < count; i++) {
      const move = this.pickMove(ply, i, count);
      if (!this.makeMoveSafe(move)) continue;
      legalCount++;

      let score: number;
      if (legalCount === 1) {
        score = -this.negamax(depth - 1, ply + 1, -beta, -alpha);
      } else {
        // Principal Variation Search (PVS)
        score = -this.negamax(depth - 1, ply + 1, -alpha - 1, -alpha);
        if (!this.aborted && score > alpha && score < beta) {
          score = -this.negamax(depth - 1, ply + 1, -beta, -alpha);
        }
      }

      this.unmakeMove(move, false);
      if (this.aborted) return alpha;

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
      if (score > alpha) {
        alpha = score;
        if (alpha >= beta) {
          // Store killer & history for quiet moves
          if ((move & (1 << 19)) === 0) {
            if (this.killers[ply][0] !== move) {
              this.killers[ply][1] = this.killers[ply][0];
              this.killers[ply][0] = move;
            }
            const from = move & 127;
            const to = (move >> 7) & 127;
            const pIdx = this.board[from] + 6;
            const nextHist = this.history[pIdx][to] + depth * depth;
            this.history[pIdx][to] = nextHist > 500_000 ? 500_000 : nextHist;
          }
          break;
        }
      }
    }

    if (legalCount === 0) {
      return inCheck ? -MATE_SCORE + ply : 0;
    }

    // Store in Transposition Table
    let storeScore = bestScore;
    if (storeScore > MATE_THRESHOLD) storeScore += ply;
    else if (storeScore < -MATE_THRESHOLD) storeScore -= ply;

    this.ttKeyLo[ttIdx] = this.hashLo;
    this.ttKeyHi[ttIdx] = this.hashHi;
    this.ttScore[ttIdx] = storeScore;
    this.ttDepth[ttIdx] = depth;
    this.ttMove[ttIdx] = bestMove;
    this.ttFlag[ttIdx] =
      bestScore <= origAlpha ? TT_UPPER : bestScore >= beta ? TT_LOWER : TT_EXACT;

    return bestScore;
  }

  searchRoot(maxDepth: number, budgetMs: number): { move: number; depth: number; nodes: number; score: number; timeMs: number } {
    this.nodes = 0;
    this.startMs = Date.now();
    this.budgetMs = budgetMs;
    this.aborted = false;

    const rootCount = this.generateMoves(0, false);
    const legalMoves: number[] = [];
    for (let i = 0; i < rootCount; i++) {
      const m = this.moveLists[0][i];
      if (this.makeMoveSafe(m)) {
        legalMoves.push(m);
        this.unmakeMove(m, false);
      }
    }

    if (legalMoves.length === 0) {
      return { move: 0, depth: 0, nodes: 0, score: 0, timeMs: 0 };
    }
    if (legalMoves.length === 1) {
      return { move: legalMoves[0], depth: 1, nodes: 1, score: this.evaluate(), timeMs: 0 };
    }

    let bestMove = legalMoves[0];
    let bestScore = 0;
    let completedDepth = 0;

    for (let d = 1; d <= maxDepth; d++) {
      // At depth > 1, allow timing abort inside negamax
      const savedBudget = this.budgetMs;
      if (d === 1) this.budgetMs = Math.max(savedBudget, 5000);

      // Order legalMoves using previous depth's bestMove first + TT/MVV
      const idx = this.hashLo & TT_MASK;
      const ttMove =
        this.ttFlag[idx] !== TT_EMPTY &&
        this.ttKeyLo[idx] === this.hashLo &&
        this.ttKeyHi[idx] === this.hashHi
          ? this.ttMove[idx]
          : 0;

      for (let i = 0; i < legalMoves.length; i++) {
        this.moveLists[0][i] = legalMoves[i];
      }
      this.scoreMoves(0, legalMoves.length, bestMove || ttMove);
      for (let i = 0; i < legalMoves.length; i++) {
        legalMoves[i] = this.pickMove(0, i, legalMoves.length);
      }

      let alpha = -MATE_SCORE - 10;
      const beta = MATE_SCORE + 10;
      let iterBestMove = legalMoves[0];
      let iterBestScore = -MATE_SCORE - 10;

      for (let i = 0; i < legalMoves.length; i++) {
        const m = legalMoves[i];
        this.makeMoveSafe(m);
        let sc: number;
        if (i === 0) {
          sc = -this.negamax(d - 1, 1, -beta, -alpha);
        } else {
          sc = -this.negamax(d - 1, 1, -alpha - 1, -alpha);
          if (!this.aborted && sc > alpha && sc < beta) {
            sc = -this.negamax(d - 1, 1, -beta, -alpha);
          }
        }
        this.unmakeMove(m, false);

        if (this.aborted) break;

        if (sc > iterBestScore) {
          iterBestScore = sc;
          iterBestMove = m;
        }
        if (sc > alpha) {
          alpha = sc;
        }
      }

      this.budgetMs = savedBudget;

      if (!this.aborted) {
        bestMove = iterBestMove;
        bestScore = iterBestScore;
        completedDepth = d;
        // Stop early if forced mate already found
        if (bestScore >= MATE_THRESHOLD || Date.now() - this.startMs >= savedBudget * 0.65) {
          if (bestScore >= MATE_THRESHOLD || d >= maxDepth) break;
        }
      } else {
        break;
      }
    }

    return {
      move: bestMove,
      depth: completedDepth,
      nodes: this.nodes,
      score: bestScore,
      timeMs: Date.now() - this.startMs,
    };
  }
}

const PROMO_CHARS: Record<number, 'q' | 'r' | 'b' | 'n' | undefined> = {
  [KNIGHT]: 'n',
  [BISHOP]: 'b',
  [ROOK]: 'r',
  [QUEEN]: 'q',
};

export function getBestChessMove(
  fen: string,
  botTimeLeftMs?: number,
  options?: { skipBook?: boolean; fenHistory?: string[] }
): ChessSearchResult | null {
  const startWall = Date.now();
  const rootChess = new Chess(fen);
  const legal = rootChess.moves({ verbose: true });
  if (legal.length === 0) return null;

  // 1. Opening Book Lookup (~50 mainline positions)
  if (!options?.skipBook) {
    const key = normalizeBookKey(fen);
    const bookMoves = OPENING_BOOK[key];
    if (bookMoves && bookMoves.length > 0) {
      const validBook = bookMoves.filter((uci) =>
        legal.some(
          (m) =>
            m.from === uci.slice(0, 2) &&
            m.to === uci.slice(2, 4) &&
            (uci.length === 4 || m.promotion === uci[4])
        )
      );
      if (validBook.length > 0) {
        const pickPool = validBook.slice(0, Math.min(3, validBook.length));
        const chosen = pickPool[crypto.randomInt(0, pickPool.length)];
        return {
          from: chosen.slice(0, 2),
          to: chosen.slice(2, 4),
          promotion: chosen.length > 4 ? (chosen[4] as 'q' | 'r' | 'b' | 'n') : undefined,
          depth: 0,
          nodes: 1,
          timeMs: Date.now() - startWall,
          score: 0,
          fromBook: true,
        };
      }
    }
  }

  // 2. Fast 0x88 Iterative Deepening Negamax + Alpha-Beta + Quiescence Search
  const budgetMs =
    botTimeLeftMs !== undefined && botTimeLeftMs < 8_000
      ? 120
      : botTimeLeftMs !== undefined && botTimeLeftMs < 20_000
        ? 250
        : 600;

  const engine = new FastBoard0x88();
  engine.loadFen(fen);
  engine.seedHistory(options?.fenHistory);

  const result = engine.searchRoot(10, budgetMs);
  if (result.move !== 0) {
    const from = sqToAlg(result.move & 127);
    const to = sqToAlg((result.move >> 7) & 127);
    const promo = PROMO_CHARS[(result.move >> 14) & 7];

    // 3. Root validation with chess.js
    const validMove = legal.find(
      (m) => m.from === from && m.to === to && (!promo || m.promotion === promo)
    );
    if (validMove) {
      return {
        from: validMove.from,
        to: validMove.to,
        promotion: validMove.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
        depth: result.depth,
        nodes: result.nodes,
        timeMs: Math.max(1, Date.now() - startWall),
        score: result.score,
        fromBook: false,
      };
    }
  }

  // Defensive fallback (should never trigger)
  const fb = legal[0];
  return {
    from: fb.from,
    to: fb.to,
    promotion: fb.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
    depth: 1,
    nodes: result.nodes,
    timeMs: Math.max(1, Date.now() - startWall),
    score: 0,
    fromBook: false,
  };
}
