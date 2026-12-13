import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { PlayerRole, ReactionId } from '@tworivals/shared';
import {
  Volume2,
  VolumeX,
  Handshake,
  Flag,
  RefreshCw,
  SlidersHorizontal,
  Undo2,
  Lightbulb,
  BarChart2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Swords,
  Copy,
  Check,
} from 'lucide-react';
import { ChessPieceSet, ChessPieceSvg } from './ChessPieces';
import { sound } from '../../lib/sound';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';

type BoardThemeId = 'slate' | 'emerald' | 'walnut';
type DifficultyId = 'easy' | 'medium' | 'hard';

const BOARD_THEMES: Record<
  BoardThemeId,
  { label: string; dark: string; light: string; coordOnDark: string; coordOnLight: string }
> = {
  slate: {
    label: 'Slate',
    dark: 'bg-[#4B647E]',
    light: 'bg-[#EAE4D3]',
    coordOnDark: 'text-[#EAE4D3]/85',
    coordOnLight: 'text-[#4B647E]/90',
  },
  emerald: {
    label: 'Green',
    dark: 'bg-[#4F7A5A]',
    light: 'bg-[#EEEED2]',
    coordOnDark: 'text-[#EEEED2]/85',
    coordOnLight: 'text-[#4F7A5A]/90',
  },
  walnut: {
    label: 'Wood',
    dark: 'bg-[#8C6239]',
    light: 'bg-[#EAD7B7]',
    coordOnDark: 'text-[#EAD7B7]/85',
    coordOnLight: 'text-[#8C6239]/90',
  },
};

const TIME_CONTROLS = [
  { label: '1+0', baseMs: 60_000, incMs: 0 },
  { label: '2+1', baseMs: 120_000, incMs: 1_000 },
  { label: '3+2', baseMs: 180_000, incMs: 2_000 },
  { label: '5+0', baseMs: 300_000, incMs: 0 },
];

const DIFFICULTY_RATING: Record<DifficultyId, string> = {
  easy: '800',
  medium: '1200',
  hard: '1600',
};

const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const PIECE_NAMES: Record<string, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};
const STARTING_COUNTS: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const CAPTURE_ORDER = ['q', 'r', 'b', 'n', 'p'] as const;

const REACTIONS: { id: ReactionId; emoji: string; label: string }[] = [
  { id: 'gg', emoji: '👏', label: 'GG' },
  { id: 'nice', emoji: '🔥', label: 'Nice!' },
  { id: 'close', emoji: '😬', label: 'Close!' },
  { id: 'wow', emoji: '😮', label: 'Wow!' },
];

const OPENINGS: [string, string][] = [
  ['e4 e5 Nf3 Nc6 Bc4', 'Italian Game'],
  ['e4 e5 Nf3 Nc6 Bb5', 'Ruy Lopez'],
  ['e4 e5 Nf3 Nc6 d4', 'Scotch Game'],
  ['e4 e5 f4', "King's Gambit"],
  ['e4 c5 Nf3 d6 d4', 'Sicilian Najdorf/Open'],
  ['e4 c5', 'Sicilian Defense'],
  ['e4 e6 d4 d5', 'French Defense'],
  ['e4 c6 d4 d5', 'Caro-Kann Defense'],
  ['e4 d5', 'Scandinavian Defense'],
  ['d4 d5 c4', "Queen's Gambit"],
  ['d4 Nf6 c4 g6', "King's Indian Defense"],
  ['d4 Nf6 c4', 'Indian Defense'],
  ['c4', 'English Opening'],
  ['Nf3', 'Réti Opening'],
  ['g4', 'Grob Opening'],
  ['e4 e5', "King's Pawn Game"],
  ['d4 d5', "Queen's Pawn Game"],
];

function detectOpening(moves: string[]): string | null {
  if (moves.length === 0) return null;
  const line = moves.join(' ');
  for (const [prefix, name] of OPENINGS) {
    if (line.startsWith(prefix)) return name;
  }
  return null;
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatSanAnnouncement(san: string): string {
  if (san === 'O-O') return 'Kingside castle';
  if (san === 'O-O-O') return 'Queenside castle';
  const clean = san.replace(/[+#]/g, '');
  const first = clean[0];
  const piece = ['N', 'B', 'R', 'Q', 'K'].includes(first)
    ? PIECE_NAMES[first.toLowerCase()]
    : 'Pawn';
  const sqMatch = clean.match(/[a-h][1-8]/g);
  const dest = sqMatch ? sqMatch[sqMatch.length - 1] : clean;
  const isCap = clean.includes('x');
  return `${piece} ${isCap ? 'takes ' : 'to '}${dest}${san.includes('#') ? ', checkmate' : san.includes('+') ? ', check' : ''}`;
}

function computeMaterial(chess: Chess) {
  const present: Record<'w' | 'b', Record<string, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
  };
  let matW = 0;
  let matB = 0;

  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.type === 'k') continue;
      present[sq.color][sq.type] += 1;
      const val = PIECE_VALUES[sq.type] ?? 0;
      if (sq.color === 'w') matW += val;
      else matB += val;
    }
  }

  const capturedByWhite: string[] = [];
  const capturedByBlack: string[] = [];
  for (const t of CAPTURE_ORDER) {
    const missingB = Math.max(0, STARTING_COUNTS[t] - present.b[t]);
    for (let i = 0; i < missingB; i++) capturedByWhite.push(`b${t}`);
    const missingW = Math.max(0, STARTING_COUNTS[t] - present.w[t]);
    for (let i = 0; i < missingW; i++) capturedByBlack.push(`w${t}`);
  }

  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdv: Math.max(0, matW - matB),
    blackAdv: Math.max(0, matB - matW),
    balance: matW - matB,
  };
}

const END_REASON_LABELS: Record<string, string> = {
  checkmate: 'by Checkmate',
  timeout: 'on Time',
  resignation: 'by Resignation',
  stalemate: 'by Stalemate',
  draw_agreement: 'by Agreement',
  insufficient_material: 'by Insufficient Material',
  threefold_repetition: 'by Repetition',
  fifty_move: 'by 50-Move Rule',
};

export function ChessBoard({
  state,
  yourRole,
  opponentName = 'Opponent',
  lastReaction = null,
  muted = false,
  onToggleMute,
  onReaction,
  onLeave,
  onRevealComplete,
  onMove,
}: {
  state: {
    fen: string;
    clocksMs: { A: number; B: number };
    lastMoveAtMs?: number;
    turn: PlayerRole;
    moves?: string[];
    fenHistory?: string[];
    lastMove?: { from: string; to: string };
    drawOfferFrom?: PlayerRole | null;
    winner?: PlayerRole | 'draw' | null;
    endReason?: string;
    difficulty?: DifficultyId;
    timeControl?: { baseMs: number; incMs: number; label: string };
    playerAColor?: 'w' | 'b';
    ranked?: boolean;
  };
  yourRole: PlayerRole;
  opponentName?: string;
  lastReaction?: string | null;
  muted?: boolean;
  onToggleMute?: () => void;
  onReaction?: (r: ReactionId) => void;
  onLeave?: () => void;
  onRevealComplete?: () => void;
  onMove: (
    m:
      | { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' }
      | {
        action: 'resign' | 'offer_draw' | 'accept_draw' | 'takeback' | 'restart';
        difficulty?: DifficultyId;
        playerColor?: 'w' | 'b';
        ranked?: boolean;
        timeControl?: { baseMs: number; incMs: number; label: string };
      }
  ) => void;
}) {
  const playerAColor = state.playerAColor ?? 'w';
  const myColor: 'w' | 'b' = yourRole === 'A' ? playerAColor : playerAColor === 'w' ? 'b' : 'w';

  // Preferences persisted in localStorage
  const [boardTheme, setBoardTheme] = useState<BoardThemeId>(() => {
    try {
      const saved = localStorage.getItem('tworivals:chess_theme') as BoardThemeId | null;
      return saved && BOARD_THEMES[saved] ? saved : 'slate';
    } catch {
      return 'slate';
    }
  });
  const [pieceSet, setPieceSet] = useState<ChessPieceSet>(() => {
    try {
      const saved = localStorage.getItem('tworivals:chess_pieces') as ChessPieceSet | null;
      return saved === 'minimal' ? 'minimal' : 'staunton';
    } catch {
      return 'staunton';
    }
  });
  const [autoQueen, setAutoQueen] = useState(false);
  const [showEvalBar, setShowEvalBar] = useState(true);
  const [flipped, setFlipped] = useState(false);

  // Interactive board state
  const [selected, setSelected] = useState<string | null>(null);
  const [focusedSq, setFocusedSq] = useState<string | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: string; to: string } | null>(null);
  const [hintMove, setHintMove] = useState<{ from: string; to: string } | null>(null);
  const [reviewPly, setReviewPly] = useState<number | null>(null);

  // Custom pointer drag-and-drop with ghost piece
  const [dragState, setDragState] = useState<{
    from: string;
    code: string;
    x: number;
    y: number;
  } | null>(null);
  const boardGridRef = useRef<HTMLDivElement | null>(null);

  // Clocks & increment flash
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [incFlash, setIncFlash] = useState<PlayerRole | null>(null);

  // Confirmations, reactions, settings, end modal
  const [confirmAction, setConfirmAction] = useState<'resign' | 'draw' | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [localReaction, setLocalReaction] = useState<string | null>(null);
  const [reactionCooldown, setReactionCooldown] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [dismissedEndModal, setDismissedEndModal] = useState(false);
  const [glide, setGlide] = useState<{ sq: string; dxPct: number; dyPct: number; active: boolean } | null>(null);
  const [premove, setPremove] = useState<{ from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' } | null>(null);
  const [userHighlights, setUserHighlights] = useState<string[]>([]);
  const [userArrows, setUserArrows] = useState<{ from: string; to: string }[]>([]);
  const [rightDragStart, setRightDragStart] = useState<string | null>(null);
  const [copiedPgn, setCopiedPgn] = useState(false);
  const lastLowTickSecRef = useRef<number | null>(null);

  const moveListRef = useRef<HTMLDivElement | null>(null);
  const prevMovesLenRef = useRef<number>(state.moves?.length ?? 0);
  const prevWinnerRef = useRef<PlayerRole | 'draw' | null | undefined>(state.winner);

  const isBotMatch = opponentName === 'AtlasBot';
  const moves = state.moves ?? [];
  const fenHistory = state.fenHistory ?? [state.fen];
  const hasStarted = moves.length > 0;
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const isReviewing = reviewPly !== null && reviewPly < moves.length;

  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    let reason = state.endReason ? END_REASON_LABELS[state.endReason] ?? 'Match Complete' : 'Match Complete';
    if (state.endReason === 'resignation') {
      reason = state.winner === yourRole ? `${opponentName} resigned` : 'You resigned';
    } else if (state.endReason === 'timeout') {
      reason = 'Time out';
    }
    return {
      winner: state.winner,
      reason,
    };
  }, [state.winner, state.endReason, yourRole, opponentName]);

  const { isRevealing, isResult, reducedMotion, skip } = useRevealThenResult(
    winInfo,
    2500,
    { onResult: onRevealComplete },
  );

  const isMyTurn = state.turn === yourRole && !state.winner && !isRevealing;

  // Persist theme & piece set
  useEffect(() => {
    try {
      localStorage.setItem('tworivals:chess_theme', boardTheme);
    } catch {
      /* ignore */
    }
  }, [boardTheme]);

  useEffect(() => {
    try {
      localStorage.setItem('tworivals:chess_pieces', pieceSet);
    } catch {
      /* ignore */
    }
  }, [pieceSet]);

  // Live clock tick (only drains after first move)
  useEffect(() => {
    setNowMs(Date.now());
    if (state.winner || !hasStarted) return;
    const id = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(id);
  }, [state.lastMoveAtMs, state.turn, state.winner, hasStarted]);

  // Sound effects, increment flash, & screen-reader move announcement
  useEffect(() => {
    const len = moves.length;
    if (len > prevMovesLenRef.current) {
      const lastSan = moves[len - 1];
      setAnnouncement(formatSanAnnouncement(lastSan));
      setHintMove(null);
      setReviewPly(null);

      if (lastSan.includes('#')) {
        // handled by winner effect
      } else if (lastSan.includes('=')) {
        sound.chessPromote();
      } else if (lastSan.includes('+')) {
        sound.chessCheck();
      } else if (lastSan === 'O-O' || lastSan === 'O-O-O') {
        sound.chessCastle();
      } else if (lastSan.includes('x')) {
        sound.chessCapture();
      } else {
        sound.chessMove();
      }

      if ((state.timeControl?.incMs ?? 1000) > 0 && !state.winner) {
        const mover: PlayerRole = state.turn === 'A' ? 'B' : 'A';
        setIncFlash(mover);
        setTimeout(() => setIncFlash(null), 900);
      }

      if (state.lastMove && !reducedMotion) {
        const fFiles = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
        const ff = fFiles.indexOf(state.lastMove.from[0]);
        const fr = 8 - Number(state.lastMove.from[1]);
        const tf = fFiles.indexOf(state.lastMove.to[0]);
        const tr = 8 - Number(state.lastMove.to[1]);
        if (ff >= 0 && tf >= 0) {
          const whiteBottom = (myColor === 'w') !== flipped;
          const dxVisual = whiteBottom ? ff - tf : tf - ff;
          const dyVisual = whiteBottom ? fr - tr : tr - fr;
          const targetSq = state.lastMove.to;
          setGlide({ sq: targetSq, dxPct: dxVisual * 100, dyPct: dyVisual * 100, active: false });
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              setGlide((prev) => (prev && prev.sq === targetSq ? { ...prev, active: true } : prev));
            });
          });
        }
      }
    }
    prevMovesLenRef.current = len;
  }, [moves, state.turn, state.winner, state.timeControl?.incMs, state.lastMove, reducedMotion, myColor, flipped]);

  useEffect(() => {
    if (state.winner && state.winner !== prevWinnerRef.current) {
      setDismissedEndModal(false);
      if (state.winner === yourRole) sound.win();
      else if (state.winner === 'draw') sound.draw();
      else sound.lose();
    } else if (!state.winner) {
      setDismissedEndModal(false);
    }
    prevWinnerRef.current = state.winner;
  }, [state.winner, yourRole]);

  // Auto-cancel resign/draw confirmation after 3.5s
  useEffect(() => {
    if (!confirmAction) return;
    const t = setTimeout(() => setConfirmAction(null), 3500);
    return () => clearTimeout(t);
  }, [confirmAction]);

  // Auto-scroll move list
  useEffect(() => {
    if (moveListRef.current && reviewPly === null) {
      moveListRef.current.scrollTop = moveListRef.current.scrollHeight;
    }
  }, [moves.length, reviewPly]);

  // Pointer drag tracking
  const submitMove = useCallback(
    (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
      onMove({ from, to, promotion });
      setSelected(null);
      setPendingPromo(null);
      setHintMove(null);
    },
    [onMove]
  );

  const attemptMove = useCallback(
    (from: string, to: string) => {
      if (!isMyTurn || isReviewing || from === to) return false;
      const liveChess = new Chess(state.fen);
      const legal = liveChess.moves({ square: from as Square, verbose: true });
      const matching = legal.filter((m) => m.to === to);
      if (matching.length === 0) return false;

      const isPromo = matching.some((m) => Boolean(m.promotion));
      if (isPromo && !autoQueen) {
        setPendingPromo({ from, to });
        setSelected(null);
        return true;
      }

      submitMove(from, to, isPromo ? 'q' : undefined);
      return true;
    },
    [isMyTurn, isReviewing, state.fen, autoQueen, submitMove]
  );

  useEffect(() => {
    if (!dragState) return;
    const onMovePtr = (e: PointerEvent) => {
      setDragState((prev) => (prev ? { ...prev, x: e.clientX, y: e.clientY } : null));
    };
    const onUpPtr = (e: PointerEvent) => {
      const gridEl = boardGridRef.current;
      if (gridEl) {
        const rect = gridEl.getBoundingClientRect();
        if (
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom
        ) {
          const colIdx = Math.min(7, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * 8)));
          const rowIdx = Math.min(7, Math.max(0, Math.floor(((e.clientY - rect.top) / rect.height) * 8)));
          const whiteBottom = (myColor === 'w') !== flipped;
          const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
          const actualFile = whiteBottom ? files[colIdx] : files[7 - colIdx];
          const actualRank = whiteBottom ? 8 - rowIdx : rowIdx + 1;
          const targetSq = `${actualFile}${actualRank}`;
          attemptMove(dragState.from, targetSq);
        }
      }
      setDragState(null);
    };
    window.addEventListener('pointermove', onMovePtr);
    window.addEventListener('pointerup', onUpPtr);
    return () => {
      window.removeEventListener('pointermove', onMovePtr);
      window.removeEventListener('pointerup', onUpPtr);
    };
  }, [dragState, myColor, flipped, attemptMove]);

  const displayedFen =
    isReviewing && fenHistory[reviewPly] ? fenHistory[reviewPly] : state.fen;
  const chess = useMemo(() => new Chess(displayedFen), [displayedFen]);
  const board = chess.board();

  const activeElapsed =
    hasStarted && !state.winner && state.lastMoveAtMs
      ? Math.max(0, nowMs - state.lastMoveAtMs)
      : 0;
  const myClockMs =
    state.turn === yourRole
      ? Math.max(0, state.clocksMs[yourRole] - activeElapsed)
      : state.clocksMs[yourRole];
  const oppClockMs =
    state.turn === oppRole
      ? Math.max(0, state.clocksMs[oppRole] - activeElapsed)
      : state.clocksMs[oppRole];

  // Low-time 10-second tick cue
  useEffect(() => {
    if (!isMyTurn || state.winner || !hasStarted) {
      lastLowTickSecRef.current = null;
      return;
    }
    const sec = Math.ceil(myClockMs / 1000);
    if (sec <= 10 && sec > 0 && lastLowTickSecRef.current !== sec) {
      lastLowTickSecRef.current = sec;
      sound.lowTimeTick();
    }
  }, [isMyTurn, state.winner, hasStarted, myClockMs]);

  // Execute queued premove immediately when our turn arrives
  useEffect(() => {
    if (!isMyTurn || !premove || isReviewing) return;
    const queued = premove;
    setPremove(null);
    const live = new Chess(state.fen);
    const legal = live.moves({ square: queued.from as Square, verbose: true });
    const match = legal.find((m) => m.to === queued.to);
    if (match) {
      const promo = match.promotion ? (queued.promotion ?? 'q') : undefined;
      onMove({ from: queued.from, to: queued.to, promotion: promo });
    }
  }, [isMyTurn, premove, isReviewing, state.fen, onMove]);

  // Clear premove on game over / restart
  useEffect(() => {
    if (state.winner || moves.length === 0) {
      setPremove(null);
    }
  }, [state.winner, moves.length]);

  const activeSource = selected ?? dragState?.from ?? null;
  const legalTargets = useMemo(() => {
    if (!activeSource || !isMyTurn || isReviewing) return new Set<string>();
    const legal = chess.moves({ square: activeSource as Square, verbose: true });
    return new Set(legal.map((m) => m.to));
  }, [chess, activeSource, isMyTurn, isReviewing]);

  const checkedKingSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    const turnColor = chess.turn();
    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.type === 'k' && p.color === turnColor) {
          return `${files[c]}${8 - r}`;
        }
      }
    }
    return null;
  }, [chess, board]);

  const checkmateAttackers = useMemo(() => {
    if (state.endReason !== 'checkmate' || !checkedKingSquare || isReviewing) return [];
    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const attackerColor = chess.turn() === 'w' ? 'b' : 'w';
    const kf = files.indexOf(checkedKingSquare[0]);
    const kr = 8 - Number(checkedKingSquare[1]);
    const attackers: string[] = [];

    const inBounds = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
    // Knight attacks
    for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
      const r = kr + dr, c = kf + dc;
      if (inBounds(r, c) && board[r][c]?.color === attackerColor && board[r][c]?.type === 'n') {
        attackers.push(`${files[c]}${8 - r}`);
      }
    }
    // Pawn attacks
    const pawnDir = attackerColor === 'w' ? 1 : -1;
    for (const dc of [-1, 1]) {
      const r = kr + pawnDir, c = kf + dc;
      if (inBounds(r, c) && board[r][c]?.color === attackerColor && board[r][c]?.type === 'p') {
        attackers.push(`${files[c]}${8 - r}`);
      }
    }
    // Sliding rays (rook/queen + bishop/queen)
    const rookDirs = [[1,0],[-1,0],[0,1],[0,-1]];
    for (const [dr, dc] of rookDirs) {
      for (let k = 1; k < 8; k++) {
        const r = kr + dr * k, c = kf + dc * k;
        if (!inBounds(r, c)) break;
        const p = board[r][c];
        if (p) {
          if (p.color === attackerColor && (p.type === 'r' || p.type === 'q')) {
            attackers.push(`${files[c]}${8 - r}`);
          }
          break;
        }
      }
    }
    const bishopDirs = [[1,1],[1,-1],[-1,1],[-1,-1]];
    for (const [dr, dc] of bishopDirs) {
      for (let k = 1; k < 8; k++) {
        const r = kr + dr * k, c = kf + dc * k;
        if (!inBounds(r, c)) break;
        const p = board[r][c];
        if (p) {
          if (p.color === attackerColor && (p.type === 'b' || p.type === 'q')) {
            attackers.push(`${files[c]}${8 - r}`);
          }
          break;
        }
      }
    }
    return attackers;
  }, [state.endReason, checkedKingSquare, isReviewing, chess, board]);

  const material = useMemo(() => computeMaterial(chess), [chess]);
  const myCaptured = myColor === 'w' ? material.capturedByWhite : material.capturedByBlack;
  const oppCaptured = myColor === 'w' ? material.capturedByBlack : material.capturedByWhite;
  const myAdv = myColor === 'w' ? material.whiteAdv : material.blackAdv;
  const oppAdv = myColor === 'w' ? material.blackAdv : material.whiteAdv;
  const evalPercent = Math.min(95, Math.max(5, 50 + material.balance * 4));
  const evalLabel = useMemo(() => {
    if (chess.isCheckmate()) return 'M#';
    const b = material.balance;
    if (b === 0) return '0.0';
    return `${b > 0 ? '+' : ''}${b.toFixed(1)}`;
  }, [chess, material.balance]);

  const { moveQualities, accuracyStats } = useMemo(() => {
    const qualities: (string | null)[] = [];
    let bestCount = 0;
    let blunderCount = 0;
    let totalMyMoves = 0;
    let accSum = 0;

    for (let i = 1; i < fenHistory.length; i++) {
      const prevBal = computeMaterial(new Chess(fenHistory[i - 1])).balance;
      const curBal = computeMaterial(new Chess(fenHistory[i])).balance;
      const isWhiteMove = i % 2 === 1;
      const deltaForMover = isWhiteMove ? curBal - prevBal : prevBal - curBal;
      let tag: string | null = null;
      if (deltaForMover >= 2) tag = '!';
      else if (deltaForMover <= -3) tag = '??';
      else if (deltaForMover <= -1.5) tag = '?!';
      qualities.push(tag);

      const isMine = (isWhiteMove && myColor === 'w') || (!isWhiteMove && myColor === 'b');
      if (isMine) {
        totalMyMoves++;
        if (deltaForMover >= 1) bestCount++;
        if (deltaForMover <= -3) blunderCount++;
        const penalty = Math.max(0, -deltaForMover) * 12;
        accSum += Math.max(25, 100 - penalty);
      }
    }
    const accuracy = totalMyMoves > 0 ? Math.round(accSum / totalMyMoves) : 100;
    return {
      moveQualities: qualities,
      accuracyStats: { accuracy, bestCount, blunderCount },
    };
  }, [fenHistory, myColor]);

  const openingName = useMemo(() => detectOpening(moves), [moves]);

  const movePairs = useMemo(() => {
    const pairs: { num: number; white?: string; black?: string; wPly: number; bPly: number }[] = [];
    for (let i = 0; i < moves.length; i += 2) {
      pairs.push({
        num: Math.floor(i / 2) + 1,
        white: moves[i],
        black: moves[i + 1],
        wPly: i + 1,
        bPly: i + 2,
      });
    }
    return pairs;
  }, [moves]);

  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const whiteAtBottom = (myColor === 'w') !== flipped;
  const rowIndices = whiteAtBottom ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const colIndices = whiteAtBottom ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

  const handleSquareClick = (sq: string) => {
    setFocusedSq(sq);
    if (userHighlights.length > 0 || userArrows.length > 0) {
      setUserHighlights([]);
      setUserArrows([]);
    }
    if (isReviewing || state.winner) return;

    const pieceAtSq = chess.get(sq as Square);

    // Premove queuing during opponent's turn
    if (!isMyTurn) {
      if (!selected) {
        if (pieceAtSq && pieceAtSq.color === myColor) {
          setSelected(sq);
        } else {
          setPremove(null);
        }
        return;
      }
      if (selected === sq) {
        setSelected(null);
        return;
      }
      const movingPiece = chess.get(selected as Square);
      const isPawnPromo =
        movingPiece?.type === 'p' &&
        ((myColor === 'w' && sq[1] === '8') || (myColor === 'b' && sq[1] === '1'));
      setPremove({ from: selected, to: sq, promotion: isPawnPromo ? 'q' : undefined });
      setSelected(null);
      return;
    }

    if (!selected) {
      if (pieceAtSq && pieceAtSq.color === myColor) {
        setSelected(sq);
      }
      return;
    }

    if (selected === sq) {
      setSelected(null);
      return;
    }

    if (attemptMove(selected, sq)) return;

    if (pieceAtSq && pieceAtSq.color === myColor) {
      setSelected(sq);
    } else {
      setSelected(null);
    }
  };

  // Keyboard navigation on the board
  const handleBoardKeyDown = (e: React.KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      const cur = focusedSq ?? selected ?? (whiteAtBottom ? 'e2' : 'e7');
      const fIdx = files.indexOf(cur[0]);
      const rankNum = parseInt(cur[1], 10);
      const dir = whiteAtBottom ? 1 : -1;
      let nextF = fIdx;
      let nextR = rankNum;
      if (e.key === 'ArrowRight') nextF = Math.min(7, Math.max(0, fIdx + dir));
      if (e.key === 'ArrowLeft') nextF = Math.min(7, Math.max(0, fIdx - dir));
      if (e.key === 'ArrowUp') nextR = Math.min(8, Math.max(1, rankNum + dir));
      if (e.key === 'ArrowDown') nextR = Math.min(8, Math.max(1, rankNum - dir));
      setFocusedSq(`${files[nextF]}${nextR}`);
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (focusedSq) {
        e.preventDefault();
        handleSquareClick(focusedSq);
      }
    }
  };

  const handleHint = () => {
    if (!isMyTurn || state.ranked || isReviewing) return;
    const legal = chess.moves({ verbose: true });
    if (legal.length === 0) return;
    const scored = [...legal].sort((a, b) => {
      const sa = (a.captured ? PIECE_VALUES[a.captured] ?? 1 : 0) * 10 + (a.san.includes('+') ? 4 : 0);
      const sb = (b.captured ? PIECE_VALUES[b.captured] ?? 1 : 0) * 10 + (b.san.includes('+') ? 4 : 0);
      return sb - sa;
    });
    setHintMove({ from: scored[0].from, to: scored[0].to });
    setSelected(scored[0].from);
  };

  const handleReactionClick = (id: ReactionId, emoji: string) => {
    if (reactionCooldown) return;
    onReaction?.(id);
    setLocalReaction(emoji);
    setReactionCooldown(true);
    setTimeout(() => setLocalReaction(null), 1800);
    setTimeout(() => setReactionCooldown(false), 2000);
  };

  const theme = BOARD_THEMES[boardTheme];
  const oppLowTime = hasStarted && oppClockMs < 10_000;
  const myLowTime = hasStarted && myClockMs < 10_000;
  const oppOfferedDraw = state.drawOfferFrom === oppRole;
  const iOfferedDraw = state.drawOfferFrom === yourRole;
  const activeReviewPly = reviewPly ?? moves.length;
  const incSec = Math.round((state.timeControl?.incMs ?? 1000) / 1000);

  return (
    <div className="relative flex flex-col lg:grid lg:grid-cols-[auto_290px] items-center lg:items-start justify-center gap-5">
      {/* Screen-reader live move announcer */}
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {/* Left Column: HUD + Eval Bar + Board + Player HUD */}
      <div className="flex flex-col items-center gap-2.5 w-full max-w-[492px]">
        {/* Opponent HUD Bar */}
        <div
          className={`relative w-full rounded-xl bg-[#161B26]/90 border px-3.5 py-2.5 flex items-center justify-between gap-2 transition ${!isMyTurn && !state.winner
              ? 'border-[#F5B82E]/65 shadow-[0_0_20px_-5px_rgba(245,184,46,0.38)]'
              : 'border-white/10'
            }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#222938] border border-white/15 flex items-center justify-center text-sm font-black text-white/90 shrink-0">
              {isBotMatch ? '🤖' : opponentName[0]?.toUpperCase() ?? 'R'}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-white truncate">
                  {opponentName}
                  {isBotMatch ? ` · ${DIFFICULTY_RATING[state.difficulty ?? 'medium']}` : ''}
                </span>
                {!isMyTurn && !state.winner && isBotMatch && (
                  <span className="text-[11px] font-semibold text-[#F5B82E] animate-pulse">
                    thinking…
                  </span>
                )}
                {lastReaction && (
                  <span className="px-2 py-0.5 rounded-full bg-coral-500/20 border border-coral-400/40 text-coral-200 text-[10px] font-bold uppercase motion-safe:animate-bounce">
                    {lastReaction}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-0.5 min-h-[16px]">
                {oppCaptured.map((c, idx) => (
                  <span key={idx} className="w-3.5 h-3.5 inline-block">
                    <ChessPieceSvg code={c} pieceSet={pieceSet} />
                  </span>
                ))}
                {oppAdv > 0 && (
                  <span className="text-[11px] font-bold text-[#9CA3AF] ml-1">+{oppAdv}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {incFlash === oppRole && incSec > 0 && (
              <span className="text-[11px] font-mono font-bold text-emerald-400">+{incSec}s</span>
            )}
            <div
              className={`px-3 py-1.5 rounded-lg font-mono font-black text-base tabular-nums border transition ${!isMyTurn && !state.winner
                  ? oppLowTime
                    ? 'bg-[#3B1618] border-[#EF4444] text-[#FCA5A5] motion-safe:animate-pulse'
                    : 'bg-[#282214] border-[#F5B82E]/70 text-[#FDE68A] shadow-[0_0_14px_-4px_rgba(245,184,46,0.45)]'
                  : 'bg-[#202634] border-white/10 text-[#9CA3AF]'
                }`}
            >
              {formatClock(oppClockMs)}
            </div>
          </div>
        </div>

        {/* Board Row (+ Optional Eval Bar) */}
        <div className="w-full flex items-stretch gap-2">
          {showEvalBar && (
            <div
              className="relative w-6 rounded-lg bg-[#242830] border border-white/15 overflow-hidden flex flex-col shrink-0"
              title={`Evaluation: ${evalLabel}`}
              aria-label={`Evaluation bar ${evalLabel}`}
            >
              <div
                className="w-full bg-[#1E222B] transition-all duration-300"
                style={{ height: `${whiteAtBottom ? 100 - evalPercent : evalPercent}%` }}
              />
              <div className="w-full flex-1 bg-[#F5F2E8]" />
              <span
                className={`pointer-events-none absolute left-0 right-0 text-center text-[9px] font-mono font-black leading-none px-0.5 ${
                  (whiteAtBottom ? material.balance >= 0 : material.balance < 0)
                    ? 'bottom-1.5 text-[#181A1F]'
                    : 'top-1.5 text-white/90'
                }`}
              >
                {evalLabel}
              </span>
            </div>
          )}

          <div className="relative flex-1 rounded-2xl bg-[#161B26] border border-white/10 p-2 sm:p-3 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85)]">
            <div
              ref={boardGridRef}
              tabIndex={0}
              onKeyDown={handleBoardKeyDown}
              onContextMenu={(e) => e.preventDefault()}
              aria-label="Chessboard. Use arrow keys to move focus and Enter to select or move."
              className="relative grid grid-cols-8 rounded-lg overflow-hidden border border-black/40 aspect-square w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B82E]"
            >
              {((!isReviewing && state.endReason === 'checkmate' && checkedKingSquare && checkmateAttackers.length > 0) ||
                userArrows.length > 0) && (
                <svg
                  viewBox="0 0 100 100"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 w-full h-full z-20"
                >
                  <defs>
                    <marker
                      id="chess-mate-arrow"
                      markerWidth="5"
                      markerHeight="5"
                      refX="3.5"
                      refY="2.5"
                      orient="auto"
                    >
                      <polygon points="0 0, 5 2.5, 0 5" fill="#EF4444" fillOpacity="0.9" />
                    </marker>
                    <marker
                      id="chess-tactical-arrow"
                      markerWidth="5"
                      markerHeight="5"
                      refX="3.5"
                      refY="2.5"
                      orient="auto"
                    >
                      <polygon points="0 0, 5 2.5, 0 5" fill="#34D399" fillOpacity="0.9" />
                    </marker>
                  </defs>
                  {!isReviewing &&
                    state.endReason === 'checkmate' &&
                    checkedKingSquare &&
                    checkmateAttackers.map((attSq) => {
                      const af = files.indexOf(attSq[0]);
                      const ar = 8 - Number(attSq[1]);
                      const kf = files.indexOf(checkedKingSquare[0]);
                      const kr = 8 - Number(checkedKingSquare[1]);
                      const avCol = colIndices.indexOf(af);
                      const avRow = rowIndices.indexOf(ar);
                      const kvCol = colIndices.indexOf(kf);
                      const kvRow = rowIndices.indexOf(kr);
                      if (avCol < 0 || avRow < 0 || kvCol < 0 || kvRow < 0) return null;
                      return (
                        <line
                          key={attSq}
                          x1={(avCol + 0.5) * 12.5}
                          y1={(avRow + 0.5) * 12.5}
                          x2={(kvCol + 0.5) * 12.5}
                          y2={(kvRow + 0.5) * 12.5}
                          stroke="#EF4444"
                          strokeWidth="1.6"
                          strokeOpacity="0.88"
                          className={!reducedMotion ? 'animate-svg-line-draw' : undefined}
                          markerEnd="url(#chess-mate-arrow)"
                        />
                      );
                    })}
                  {userArrows.map((arr) => {
                    const af = files.indexOf(arr.from[0]);
                    const ar = 8 - Number(arr.from[1]);
                    const tf = files.indexOf(arr.to[0]);
                    const tr = 8 - Number(arr.to[1]);
                    const avCol = colIndices.indexOf(af);
                    const avRow = rowIndices.indexOf(ar);
                    const tvCol = colIndices.indexOf(tf);
                    const tvRow = rowIndices.indexOf(tr);
                    if (avCol < 0 || avRow < 0 || tvCol < 0 || tvRow < 0) return null;
                    return (
                      <line
                        key={`${arr.from}-${arr.to}`}
                        x1={(avCol + 0.5) * 12.5}
                        y1={(avRow + 0.5) * 12.5}
                        x2={(tvCol + 0.5) * 12.5}
                        y2={(tvRow + 0.5) * 12.5}
                        stroke="#34D399"
                        strokeWidth="1.8"
                        strokeOpacity="0.85"
                        markerEnd="url(#chess-tactical-arrow)"
                      />
                    );
                  })}
                </svg>
              )}
              {rowIndices.map((r, visualRow) =>
                colIndices.map((c, visualCol) => {
                  const piece = board[r][c];
                  const sq = `${files[c]}${8 - r}`;
                  const dark = (r + c) % 2 === 1;
                  const isSel = selected === sq;
                  const isKeyFocused = focusedSq === sq;
                  const isLastMove =
                    !isReviewing && (state.lastMove?.from === sq || state.lastMove?.to === sq);
                  const isHint = hintMove?.from === sq || hintMove?.to === sq;
                  const isPremoveSq = !isReviewing && (premove?.from === sq || premove?.to === sq);
                  const isUserHighlighted = userHighlights.includes(sq);
                  const isLegal = legalTargets.has(sq);
                  const isCheckedKing = checkedKingSquare === sq;
                  const isAttacker = checkmateAttackers.includes(sq);
                  const isCheckmateReveal =
                    !isReviewing && state.endReason === 'checkmate' && Boolean(checkedKingSquare);
                  const canDrag = Boolean(
                    isMyTurn && !isReviewing && piece && piece.color === myColor
                  );
                  const pieceCode = piece ? `${piece.color}${piece.type}` : null;
                  const isBeingDragged = dragState?.from === sq;

                  return (
                    <button
                      key={sq}
                      type="button"
                      tabIndex={-1}
                      onClick={() => {
                        if (isRevealing) {
                          skip();
                          return;
                        }
                        handleSquareClick(sq);
                      }}
                      onPointerDown={(e) => {
                        if (e.button === 2) {
                          e.preventDefault();
                          setRightDragStart(sq);
                          return;
                        }
                        if (!canDrag || !pieceCode) return;
                        setSelected(sq);
                        setDragState({
                          from: sq,
                          code: pieceCode,
                          x: e.clientX,
                          y: e.clientY,
                        });
                      }}
                      onPointerUp={(e) => {
                        if (e.button !== 2 || !rightDragStart) return;
                        const start = rightDragStart;
                        setRightDragStart(null);
                        if (start === sq) {
                          if (premove) {
                            setPremove(null);
                            return;
                          }
                          setUserHighlights((prev) =>
                            prev.includes(sq) ? prev.filter((s) => s !== sq) : [...prev, sq],
                          );
                        } else {
                          setUserArrows((prev) => {
                            const exists = prev.some((a) => a.from === start && a.to === sq);
                            return exists
                              ? prev.filter((a) => !(a.from === start && a.to === sq))
                              : [...prev, { from: start, to: sq }];
                          });
                        }
                      }}
                      aria-label={`Square ${sq}${piece ? `, ${piece.color === 'w' ? 'white' : 'black'} ${PIECE_NAMES[piece.type]}` : ''
                        }`}
                      className={`relative aspect-square flex items-center justify-center select-none ${dark ? theme.dark : theme.light
                        }`}
                    >
                      {isLastMove && !isSel && (
                        <span
                          className="absolute inset-0 bg-[#F5B82E]/35 pointer-events-none"
                          aria-hidden="true"
                        />
                      )}
                      {isPremoveSq && (
                        <span
                          className="absolute inset-0 bg-fuchsia-500/35 ring-2 ring-inset ring-rose-400/75 pointer-events-none"
                          aria-hidden="true"
                        />
                      )}
                      {isUserHighlighted && (
                        <span
                          className="absolute inset-0 bg-emerald-500/45 pointer-events-none"
                          aria-hidden="true"
                        />
                      )}
                      {isHint && (
                        <span
                          className="absolute inset-0 bg-emerald-400/35 pointer-events-none"
                          aria-hidden="true"
                        />
                      )}
                      {isSel && (
                        <span
                          className="absolute inset-0 bg-[#F5B82E]/50 pointer-events-none"
                          aria-hidden="true"
                        />
                      )}
                      {isKeyFocused && (
                        <span
                          className="absolute inset-0 ring-2 ring-inset ring-sky-400 pointer-events-none z-20"
                          aria-hidden="true"
                        />
                      )}
                      {isCheckedKing && (
                        <span
                          className="absolute inset-0 pointer-events-none"
                          style={{
                            background:
                              'radial-gradient(circle, rgba(239,68,68,0.88) 0%, rgba(239,68,68,0.4) 50%, transparent 75%)',
                          }}
                          aria-hidden="true"
                        />
                      )}
                      {isAttacker && (
                        <span
                          className="absolute inset-0 ring-3 ring-inset ring-amber-400/90 bg-amber-400/20 pointer-events-none"
                          aria-hidden="true"
                        />
                      )}
                      {isCheckmateReveal && !isCheckedKing && !isAttacker && !isLastMove && (
                        <span
                          className="absolute inset-0 bg-black/25 pointer-events-none"
                          aria-hidden="true"
                        />
                      )}
                      {isCheckmateReveal && isCheckedKing && (
                        <span
                          className="absolute top-0.5 right-0.5 z-20 px-1 py-0.5 rounded bg-red-600 text-white text-[9px] sm:text-[10px] font-black leading-none shadow"
                          title="Checkmate"
                        >
                          #
                        </span>
                      )}

                      {visualCol === 0 && (
                        <span
                          className={`absolute top-0.5 left-1 text-[10px] sm:text-[11px] font-bold leading-none pointer-events-none ${dark ? theme.coordOnDark : theme.coordOnLight
                            }`}
                        >
                          {8 - r}
                        </span>
                      )}
                      {visualRow === 7 && (
                        <span
                          className={`absolute bottom-0.5 right-1 text-[10px] sm:text-[11px] font-bold leading-none pointer-events-none ${dark ? theme.coordOnDark : theme.coordOnLight
                            }`}
                        >
                          {files[c]}
                        </span>
                      )}

                      {isLegal && !piece && (
                        <span
                          className="relative z-10 w-3 h-3 rounded-full bg-[#181A1F]/30 pointer-events-none"
                          aria-hidden="true"
                        />
                      )}
                      {isLegal && piece && (
                        <span
                          className="absolute inset-1 z-10 rounded-full ring-[3px] ring-inset ring-[#181A1F]/38 pointer-events-none"
                          aria-hidden="true"
                        />
                      )}

                      {pieceCode && !isBeingDragged && (() => {
                        const isGliding = glide?.sq === sq;
                        const style = isGliding
                          ? {
                              transform: glide.active ? 'translate(0%, 0%)' : `translate(${glide.dxPct}%, ${glide.dyPct}%)`,
                              transition: glide.active ? 'transform 190ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
                            }
                          : undefined;
                        return (
                          <div
                            style={style}
                            className={`relative z-10 w-[84%] h-[84%] transition-transform duration-[160ms] ease-out ${canDrag ? 'cursor-grab active:cursor-grabbing hover:scale-[1.04]' : ''
                              } ${isSel ? 'scale-105' : ''}`}
                          >
                            <ChessPieceSvg code={pieceCode} pieceSet={pieceSet} />
                          </div>
                        );
                      })()}
                    </button>
                  );
                })
              )}
            </div>

            {/* Inline 4-Piece Promotion Picker Anchored Over Promotion Square */}
            {pendingPromo && (() => {
              const fIdx = files.indexOf(pendingPromo.to[0]);
              const vCol = Math.max(0, Math.min(7, colIndices.indexOf(fIdx)));
              const promoAtTop =
                (pendingPromo.to[1] === '8' && whiteAtBottom) ||
                (pendingPromo.to[1] === '1' && !whiteAtBottom);
              return (
                <div
                  role="dialog"
                  aria-label="Choose promotion piece"
                  onClick={() => setPendingPromo(null)}
                  className="absolute inset-0 z-30 bg-black/45 rounded-2xl"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      left: `${Math.min(75, Math.max(0, vCol * 12.5))}%`,
                    }}
                    className={`absolute ${
                      promoAtTop ? 'top-2' : 'bottom-2'
                    } bg-[#161B26] border border-[#F5B82E]/75 rounded-xl p-1.5 flex flex-col gap-1.5 shadow-2xl`}
                  >
                    {(['q', 'r', 'b', 'n'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => submitMove(pendingPromo.from, pendingPromo.to, p)}
                        aria-label={`Promote to ${PIECE_NAMES[p]}`}
                        className="w-11 h-11 rounded-lg bg-[#222938] hover:bg-[#F5B82E]/25 border border-white/15 p-1.5 transition"
                      >
                        <ChessPieceSvg code={`${myColor}${p}`} pieceSet={pieceSet} />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        {/* Player HUD Bar */}
        <div
          className={`relative w-full rounded-xl bg-[#161B26]/90 border px-3.5 py-2.5 flex items-center justify-between gap-2 transition ${isMyTurn
              ? 'border-[#F5B82E]/65 shadow-[0_0_20px_-5px_rgba(245,184,46,0.38)]'
              : 'border-white/10'
            }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#222938] border border-[#F5B82E]/40 flex items-center justify-center text-sm font-black text-white shrink-0">
              🧑
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white">You</span>
                {isMyTurn && (
                  <span className="px-2 py-0.5 rounded-full bg-[#282214] border border-[#F5B82E]/50 text-[10px] font-bold uppercase tracking-wider text-[#F5B82E]">
                    Your Turn
                  </span>
                )}
                {localReaction && (
                  <span className="px-2 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/40 text-sm motion-safe:animate-bounce">
                    {localReaction}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-0.5 min-h-[16px]">
                {myCaptured.map((c, idx) => (
                  <span key={idx} className="w-3.5 h-3.5 inline-block">
                    <ChessPieceSvg code={c} pieceSet={pieceSet} />
                  </span>
                ))}
                {myAdv > 0 && (
                  <span className="text-[11px] font-bold text-[#F5B82E] ml-1">+{myAdv}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {incFlash === yourRole && incSec > 0 && (
              <span className="text-[11px] font-mono font-bold text-emerald-400">+{incSec}s</span>
            )}
            <div
              className={`px-3 py-1.5 rounded-lg font-mono font-black text-base tabular-nums border transition ${isMyTurn
                  ? myLowTime
                    ? 'bg-[#3B1618] border-[#EF4444] text-[#FCA5A5] motion-safe:animate-pulse'
                    : 'bg-[#282214] border-[#F5B82E]/70 text-[#FDE68A] shadow-[0_0_14px_-4px_rgba(245,184,46,0.45)]'
                  : 'bg-[#202634] border-white/10 text-[#9CA3AF]'
                }`}
            >
              {formatClock(myClockMs)}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Compact Match Sidebar */}
      <aside className="w-full max-w-[492px] lg:w-[290px] rounded-2xl bg-[#161B26]/90 border border-white/10 p-4 flex flex-col gap-3.5 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.75)]">
        {/* Top Row: Opening Name + Board Tools */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div className="min-w-0">
            <h3 className="text-xs font-black uppercase tracking-wider text-white/85">
              Move History
            </h3>
            {openingName && (
              <p className="text-[11px] text-[#F5B82E] font-medium truncate">{openingName}</p>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              title="Flip board"
              aria-label="Flip board"
              className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-white/75 hover:text-white transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowEvalBar((v) => !v)}
              title="Toggle eval bar"
              aria-label="Toggle evaluation bar"
              className={`p-1.5 rounded-lg transition ${showEvalBar
                  ? 'bg-[#F5B82E]/20 text-[#F5B82E]'
                  : 'bg-white/[0.04] text-white/60 hover:text-white'
                }`}
            >
              <BarChart2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen((o) => !o)}
              title="Board & game settings"
              aria-label="Board and game settings"
              className={`p-1.5 rounded-lg transition ${settingsOpen
                  ? 'bg-[#F5B82E]/20 text-[#F5B82E]'
                  : 'bg-white/[0.04] text-white/75 hover:text-white'
                }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Settings Drawer (Themes, Piece Set, Auto-Queen, Bot Options) */}
        {settingsOpen && (
          <div className="rounded-xl bg-[#10141D] border border-white/10 p-3 space-y-3 text-xs">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                Board Theme
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setBoardTheme(id)}
                    className={`py-1 rounded-lg border font-semibold transition ${boardTheme === id
                        ? 'bg-[#F5B82E]/20 border-[#F5B82E] text-[#F5B82E]'
                        : 'bg-white/[0.03] border-white/10 text-white/70'
                      }`}
                  >
                    {BOARD_THEMES[id].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                Piece Set
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['staunton', 'minimal'] as ChessPieceSet[]).map((ps) => (
                  <button
                    key={ps}
                    type="button"
                    onClick={() => setPieceSet(ps)}
                    className={`py-1 rounded-lg border font-semibold capitalize transition ${pieceSet === ps
                        ? 'bg-[#F5B82E]/20 border-[#F5B82E] text-[#F5B82E]'
                        : 'bg-white/[0.03] border-white/10 text-white/70'
                      }`}
                  >
                    {ps}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-white/80 font-medium">Auto-Queen promotion</span>
              <input
                type="checkbox"
                checked={autoQueen}
                onChange={(e) => setAutoQueen(e.target.checked)}
                className="accent-[#F5B82E]"
              />
            </label>

            {isBotMatch && (
              <div className="border-t border-white/10 pt-2.5 space-y-2.5">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                    Bot Rating (New Game)
                  </span>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { label: '800', diff: 'easy' },
                        { label: '1200', diff: 'medium' },
                        { label: '1600', diff: 'hard' },
                        { label: '2000', diff: 'hard' },
                      ] as { label: string; diff: DifficultyId }[]
                    ).map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => onMove({ action: 'restart', difficulty: opt.diff })}
                        className={`py-1 rounded-lg border font-mono font-bold transition ${
                          (opt.label === '800' && state.difficulty === 'easy') ||
                          (opt.label === '1200' && (state.difficulty ?? 'medium') === 'medium') ||
                          (opt.label === '1600' && state.difficulty === 'hard')
                            ? 'bg-[#F5B82E]/20 border-[#F5B82E] text-[#F5B82E]'
                            : 'bg-white/[0.03] border-white/10 text-white/70'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                    Time Control
                  </span>
                  <div className="grid grid-cols-4 gap-1">
                    {TIME_CONTROLS.map((tc) => (
                      <button
                        key={tc.label}
                        type="button"
                        onClick={() => onMove({ action: 'restart', timeControl: tc })}
                        className={`py-1 rounded-lg border font-mono font-bold transition ${(state.timeControl?.label ?? '2+1') === tc.label
                            ? 'bg-[#F5B82E]/20 border-[#F5B82E] text-[#F5B82E]'
                            : 'bg-white/[0.03] border-white/10 text-white/70'
                          }`}
                      >
                        {tc.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-white/75 font-medium">Play as</span>
                  <div className="flex gap-1.5">
                    {(['w', 'b'] as const).map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => onMove({ action: 'restart', playerColor: col })}
                        className={`px-2.5 py-1 rounded-lg border font-semibold transition ${myColor === col
                            ? 'bg-[#F5B82E]/20 border-[#F5B82E] text-[#F5B82E]'
                            : 'bg-white/[0.03] border-white/10 text-white/70'
                          }`}
                      >
                        {col === 'w' ? 'White' : 'Black'}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-white/80 font-medium">Ranked (no takeback/hint)</span>
                  <input
                    type="checkbox"
                    checked={Boolean(state.ranked)}
                    onChange={(e) => onMove({ action: 'restart', ranked: e.target.checked })}
                    className="accent-[#F5B82E]"
                  />
                </label>
              </div>
            )}
          </div>
        )}

        {/* Click-to-review Move History */}
        <div
          ref={moveListRef}
          className="h-40 lg:h-52 overflow-y-auto pr-1 space-y-1 text-xs font-mono"
        >
          {movePairs.length === 0 ? (
            <p className="text-white/35 text-center py-10 font-sans text-xs">
              Make a move to start the game.
            </p>
          ) : (
            movePairs.map((pair) => (
              <div
                key={pair.num}
                className="grid grid-cols-[26px_1fr_1fr] items-center gap-1 py-0.5"
              >
                <span className="text-white/35">{pair.num}.</span>
                <button
                  type="button"
                  onClick={() => setReviewPly(pair.wPly === moves.length ? null : pair.wPly)}
                  className={`text-left px-2 py-0.5 rounded transition flex items-center gap-1 ${activeReviewPly === pair.wPly
                      ? 'bg-[#282214] text-[#F5B82E] font-bold'
                      : 'text-white/85 hover:bg-white/[0.06]'
                    }`}
                >
                  <span>{pair.white ?? ''}</span>
                  {moveQualities[pair.wPly - 1] && (
                    <span
                      className={`text-[10px] font-black ${
                        moveQualities[pair.wPly - 1] === '!'
                          ? 'text-emerald-400'
                          : moveQualities[pair.wPly - 1] === '?!'
                            ? 'text-amber-400'
                            : 'text-red-400'
                      }`}
                    >
                      {moveQualities[pair.wPly - 1]}
                    </span>
                  )}
                </button>
                {pair.black ? (
                  <button
                    type="button"
                    onClick={() => setReviewPly(pair.bPly === moves.length ? null : pair.bPly)}
                    className={`text-left px-2 py-0.5 rounded transition flex items-center gap-1 ${activeReviewPly === pair.bPly
                        ? 'bg-[#282214] text-[#F5B82E] font-bold'
                        : 'text-white/85 hover:bg-white/[0.06]'
                      }`}
                  >
                    <span>{pair.black}</span>
                    {moveQualities[pair.bPly - 1] && (
                      <span
                        className={`text-[10px] font-black ${
                          moveQualities[pair.bPly - 1] === '!'
                            ? 'text-emerald-400'
                            : moveQualities[pair.bPly - 1] === '?!'
                              ? 'text-amber-400'
                              : 'text-red-400'
                        }`}
                      >
                        {moveQualities[pair.bPly - 1]}
                      </span>
                    )}
                  </button>
                ) : (
                  <span />
                )}
              </div>
            ))
          )}
        </div>

        {/* Review Stepper Controls */}
        {moves.length > 0 && (
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              disabled={activeReviewPly <= 0}
              onClick={() => setReviewPly(Math.max(0, activeReviewPly - 1))}
              aria-label="Previous move"
              className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-30 text-white/80"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            {isReviewing ? (
              <button
                type="button"
                onClick={() => setReviewPly(null)}
                className="flex-1 py-1 rounded-lg bg-[#F5B82E]/20 border border-[#F5B82E]/50 text-[11px] font-bold text-[#F5B82E]"
              >
                Back to live
              </button>
            ) : (
              <span className="text-[11px] text-white/40 font-mono">{moves.length} ply</span>
            )}
            <button
              type="button"
              disabled={!isReviewing}
              onClick={() =>
                setReviewPly(activeReviewPly + 1 >= moves.length ? null : activeReviewPly + 1)
              }
              aria-label="Next move"
              className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-30 text-white/80"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Draw Offer Banner */}
        {oppOfferedDraw && !state.winner && (
          <div className="rounded-xl bg-[#282214] border border-[#F5B82E]/50 p-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="text-[#FDE68A] font-semibold">Draw offered</span>
            <button
              type="button"
              onClick={() => onMove({ action: 'accept_draw' })}
              className="px-2.5 py-1 rounded-lg bg-[#F5B82E] text-[#0B1020] font-black text-[11px] hover:bg-[#F7C54F] transition"
            >
              Accept
            </button>
          </div>
        )}

        {/* Optional Takeback & Hint (disabled in Ranked) */}
        {isBotMatch && !state.ranked && !state.winner && (
          <div className="grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2.5">
            <button
              type="button"
              disabled={moves.length === 0 || isReviewing}
              onClick={() => onMove({ action: 'takeback' })}
              className="py-1.5 px-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-35 border border-white/10 text-[11px] font-semibold text-white/80 flex items-center justify-center gap-1.5 transition"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              Takeback
            </button>
            <button
              type="button"
              disabled={!isMyTurn || isReviewing}
              onClick={handleHint}
              className="py-1.5 px-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-35 border border-white/10 text-[11px] font-semibold text-emerald-300 flex items-center justify-center gap-1.5 transition"
            >
              <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
              Hint
            </button>
          </div>
        )}

        {/* Lightweight Emoji Reactions */}
        <div className="flex items-center justify-between gap-1.5 border-t border-white/10 pt-2.5">
          {REACTIONS.map((r) => (
            <button
              key={r.id}
              type="button"
              disabled={reactionCooldown}
              onClick={() => handleReactionClick(r.id, r.emoji)}
              title={r.label}
              aria-label={`Send ${r.label} reaction`}
              className="flex-1 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-45 text-sm flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B82E] transition active:scale-95"
            >
              <span>{r.emoji}</span>
              <span className="text-[10px] font-bold text-white/70">{r.label}</span>
            </button>
          ))}
        </div>

        {/* Single Sound Toggle, Draw, and Resign with Confirmations */}
        <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            title={muted ? 'Unmute' : 'Mute'}
            className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-white/75 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B82E] transition"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            disabled={Boolean(state.winner) || iOfferedDraw}
            onClick={() => {
              if (confirmAction === 'draw') {
                setConfirmAction(null);
                onMove({ action: 'offer_draw' });
              } else {
                setConfirmAction('draw');
              }
            }}
            aria-label={confirmAction === 'draw' ? 'Confirm draw offer' : 'Offer draw'}
            className={`flex-1 py-2 px-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B82E] disabled:opacity-40 transition ${confirmAction === 'draw'
                ? 'bg-[#F5B82E]/20 border-[#F5B82E] text-[#F5B82E]'
                : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/10 text-white/80'
              }`}
          >
            <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{iOfferedDraw ? 'Offered' : confirmAction === 'draw' ? 'Sure?' : 'Draw'}</span>
          </button>

          <button
            type="button"
            disabled={Boolean(state.winner)}
            onClick={() => {
              if (confirmAction === 'resign') {
                setConfirmAction(null);
                onMove({ action: 'resign' });
              } else {
                setConfirmAction('resign');
              }
            }}
            aria-label={confirmAction === 'resign' ? 'Confirm resign' : 'Resign match'}
            className={`flex-1 py-2 px-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-400 disabled:opacity-40 transition ${confirmAction === 'resign'
                ? 'bg-coral-500/25 border-coral-400 text-coral-200'
                : 'bg-white/[0.04] hover:bg-coral-500/15 border-white/10 text-coral-300'
              }`}
          >
            <Flag className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{confirmAction === 'resign' ? 'Sure?' : 'Resign'}</span>
          </button>
        </div>
      </aside>

      {/* Floating Ghost Piece while Dragging */}
      {dragState && (
        <div
          className="fixed pointer-events-none z-50 w-14 h-14 -translate-x-1/2 -translate-y-1/2"
          style={{ left: dragState.x, top: dragState.y }}
          aria-hidden="true"
        >
          <ChessPieceSvg code={dragState.code} pieceSet={pieceSet} />
        </div>
      )}

      {/* Reveal Banner during revealing phase */}
      {isRevealing && winInfo && (
        <div
          onClick={skip}
          className="animate-phase-fade fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-4 py-2 rounded-full bg-[#161B26]/95 border border-[#F5B82E]/60 shadow-2xl text-xs sm:text-sm font-bold text-white cursor-pointer"
        >
          <span className="text-[#F5B82E]">{winInfo.reason}</span>
          <span className="text-white/40">·</span>
          <span>
            {winInfo.winner === yourRole
              ? 'You win!'
              : winInfo.winner === 'draw'
                ? 'Draw'
                : `${opponentName} wins`}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              skip();
            }}
            className="ml-1 px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold"
          >
            Skip
          </button>
        </div>
      )}

      {/* End-of-Game Modal (shown only after reveal phase) */}
      {isResult && winInfo && !dismissedEndModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="chess-end-title"
          className="animate-modal-fade-in fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-5"
        >
          <div className="animate-modal-card-in max-w-md w-full rounded-2xl bg-[#161B26] border border-[#F5B82E]/50 p-6 text-center space-y-4 shadow-2xl">
            <h3 id="chess-end-title" className="text-2xl font-black text-white">
              {state.winner === yourRole
                ? 'You Win!'
                : state.winner === 'draw'
                  ? 'Draw'
                  : `${opponentName} Wins`}
            </h3>
            <p className="text-sm font-medium text-[#F5B82E]">
              {winInfo.reason}
            </p>

            {/* Accuracy & Move Quality Summary */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-xl bg-[#10141D] border border-white/10 p-2.5">
                <div className="text-lg font-black text-white tabular-nums">
                  {accuracyStats.accuracy}%
                </div>
                <div className="text-[10px] uppercase tracking-wider text-white/55">Accuracy</div>
              </div>
              <div className="rounded-xl bg-[#10141D] border border-white/10 p-2.5">
                <div className="text-lg font-black text-emerald-400 tabular-nums">
                  {accuracyStats.bestCount}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-white/55">Best</div>
              </div>
              <div className="rounded-xl bg-[#10141D] border border-white/10 p-2.5">
                <div className="text-lg font-black text-red-400 tabular-nums">
                  {accuracyStats.blunderCount}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-white/55">Blunders</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {isBotMatch && (
                <button
                  type="button"
                  onClick={() =>
                    onMove({ action: 'restart', playerColor: myColor === 'w' ? 'b' : 'w' })
                  }
                  className="py-2.5 px-3 rounded-xl bg-[#F5B82E] hover:bg-[#F7C54F] text-[#0B1020] font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 transition"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  Rematch (Swap Sides)
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setDismissedEndModal(true);
                  setShowEvalBar(true);
                  if (moves.length > 0) setReviewPly(moves.length);
                }}
                className="py-2.5 px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white font-bold text-xs sm:text-sm transition"
              >
                Review Board
              </button>
              <button
                type="button"
                onClick={() => {
                  const pgnMoves = movePairs
                    .map((p) => `${p.num}. ${p.white ?? ''}${p.black ? ` ${p.black}` : ''}`)
                    .join(' ');
                  const pgn = `[Event "TwoRivals ${state.timeControl?.label ?? '2+1'} Blitz"]\n[Result "${state.winner === 'draw' ? '1/2-1/2' : state.winner === yourRole ? (myColor === 'w' ? '1-0' : '0-1') : (myColor === 'w' ? '0-1' : '1-0')}"]\n\n${pgnMoves}`;
                  navigator.clipboard?.writeText(pgn);
                  setCopiedPgn(true);
                  setTimeout(() => setCopiedPgn(false), 2000);
                }}
                className="py-2.5 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white/90 font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition"
              >
                {copiedPgn ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                {copiedPgn ? 'Copied PGN!' : 'Copy PGN'}
              </button>
              {onLeave && (
                <button
                  type="button"
                  onClick={onLeave}
                  className="py-2.5 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] text-white/80 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition"
                >
                  <Swords className="w-4 h-4 shrink-0" />
                  New Game
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
