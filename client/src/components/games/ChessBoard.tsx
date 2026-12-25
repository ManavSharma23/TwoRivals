import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Chess, Square } from 'chess.js';
import { GAME_METADATA, PlayerRole, ReactionId, SeriesProgress, SeriesScores } from '@tworivals/shared';
import {
  Flag,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Check,
  Send,
  Volume2,
  VolumeX,
  WifiOff,
  X,
  Crown,
} from 'lucide-react';
import { ChessPieceSet, ChessPieceSvg } from './ChessPieces';
import { sound } from '../../lib/sound';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { SeriesTrackerStrip, useGameUi } from './GameShell';
import { CheckmateDrawSvg, OdometerNumber } from '../MotionPrimitives';
import type { ChatMessage } from '../RivalChatDock';

type BoardThemeId = 'obsidian' | 'walnut' | 'emerald' | 'slate';
type DifficultyId = 'easy' | 'medium' | 'hard';

const BOARD_THEMES: Record<
  BoardThemeId,
  {
    label: string;
    dark: string;
    light: string;
    darkHex: string;
    lightHex: string;
    coordOnDark: string;
    coordOnLight: string;
    hasGrain?: boolean;
  }
> = {
  obsidian: {
    label: 'Obsidian',
    dark: 'bg-[#1F2B2A]',
    light: 'bg-[#364946]',
    darkHex: '#1F2B2A',
    lightHex: '#364946',
    coordOnDark: 'text-[#C6D5D2]',
    coordOnLight: 'text-[#E8F1EF]',
  },
  walnut: {
    label: 'Wood',
    dark: 'bg-[#7C5338]',
    light: 'bg-[#D9C09B]',
    darkHex: '#7C5338',
    lightHex: '#D9C09B',
    coordOnDark: 'text-[#F1DFC4]',
    coordOnLight: 'text-[#5E3C26]',
    hasGrain: true,
  },
  emerald: {
    label: 'Emerald',
    dark: 'bg-[#2E5B4E]',
    light: 'bg-[#D6E2DC]',
    darkHex: '#2E5B4E',
    lightHex: '#D6E2DC',
    coordOnDark: 'text-[#E2EFE8]',
    coordOnLight: 'text-[#23483D]',
  },
  slate: {
    label: 'Slate',
    dark: 'bg-[#3B4754]',
    light: 'bg-[#CBD4DF]',
    darkHex: '#3B4754',
    lightHex: '#CBD4DF',
    coordOnDark: 'text-[#E2E8F0]',
    coordOnLight: 'text-[#2B3540]',
  },
};

const TIME_CONTROLS = [
  { label: '1+0', baseMs: 60_000, incMs: 0 },
  { label: '2+1', baseMs: 120_000, incMs: 1_000 },
  { label: '3+2', baseMs: 180_000, incMs: 2_000 },
  { label: '5+0', baseMs: 300_000, incMs: 0 },
];

const DIFFICULTY_RATING: Record<DifficultyId, string> = {
  easy: '1800',
  medium: '1800',
  hard: '1900',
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

function CapturedMaterialTray({
  captured,
  advantage,
  pieceSet,
  tone,
}: {
  captured: string[];
  advantage: number;
  pieceSet: ChessPieceSet;
  tone: 'mint' | 'amber';
}) {
  const groups = CAPTURE_ORDER.map((type) => ({
    type,
    codes: captured.filter((c) => c[1] === type),
  })).filter((g) => g.codes.length > 0);

  return (
    <div className="bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2.5 flex items-center justify-between gap-3 min-h-[56px]">
      <div className="flex-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 min-w-0">
        {groups.length === 0 ? (
          <span className="text-xs font-medium text-[#6E7A77] select-none">No captures</span>
        ) : (
          groups.map((group) => (
            <div key={group.type} className="flex items-center -space-x-2">
              {group.codes.map((code, idx) => (
                <span key={`${group.type}-${idx}`} className="w-7 h-7 inline-block shrink-0">
                  <ChessPieceSvg code={code} pieceSet={pieceSet} variant="tray" />
                </span>
              ))}
            </div>
          ))
        )}
      </div>

      <div className="shrink-0 pl-3 border-l border-white/10 flex items-center justify-center min-w-[56px]">
        {advantage > 0 ? (
          <span
            className={`text-base font-black tabular-nums px-2.5 py-1 rounded-lg leading-none ${
              tone === 'mint'
                ? 'bg-emerald-400/15 text-emerald-300 border border-emerald-400/35'
                : 'bg-amber-400/15 text-amber-300 border border-amber-400/35'
            }`}
          >
            +{advantage}
          </span>
        ) : (
          <span className="text-sm font-bold tabular-nums text-[#6E7A77] px-2.5 py-1 leading-none">
            0
          </span>
        )}
      </div>
    </div>
  );
}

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
  const clamped = Math.max(0, ms);
  if (clamped < 20_000) {
    return (clamped / 1000).toFixed(1);
  }
  const totalSec = Math.ceil(clamped / 1000);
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

const DEFAULT_QUICK_EMOTES = [
  { id: 'gg', label: 'GG' },
  { id: 'nice', label: 'Nice!' },
  { id: 'close', label: 'Close!' },
  { id: 'wow', label: 'Wow!' },
  { id: 'fire', label: '🔥' },
  { id: 'eyes', label: '👀' },
];

export function ChessBoard({
  state,
  yourRole,
  opponentName = 'AtlasBot',
  seriesScores,
  seriesProgress,
  seriesWinner = null,
  lastGameWinner = null,
  onNextSeriesGame,
  opponentStatus,
  isBot = false,
  muted = false,
  onToggleMute,
  tutorialSteps,
  lastReaction = null,
  messages = [],
  chatMuted = false,
  onToggleChatMute,
  onSendChat,
  onSendEmote,
  quickEmotes = DEFAULT_QUICK_EMOTES,
  emoteCooldown = false,
  onReaction,
  onLeave,
  confirmLeave = false,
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
  seriesScores?: SeriesScores;
  seriesProgress?: SeriesProgress | null;
  seriesWinner?: PlayerRole | null;
  lastGameWinner?: PlayerRole | 'draw' | null;
  onNextSeriesGame?: () => void;
  opponentStatus?: { status: 'active' | 'reconnecting' | 'left'; graceSec?: number };
  isBot?: boolean;
  muted?: boolean;
  onToggleMute?: () => void;
  showRules?: boolean;
  onToggleRules?: () => void;
  onDismissRules?: () => void;
  tutorialSteps?: [string, string, string];
  lastReaction?: string | null;
  messages?: ChatMessage[];
  chatMuted?: boolean;
  onToggleChatMute?: () => void;
  onSendChat?: (text: string) => void;
  onSendEmote?: (label: string) => void;
  quickEmotes?: { id: string; label: string }[];
  emoteCooldown?: boolean;
  onReaction?: (r: ReactionId) => void;
  onLeave?: () => void;
  confirmLeave?: boolean;
  onRevealComplete?: () => void;
  onMove: (
    m:
      | { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' }
      | {
          action: 'resign' | 'offer_draw' | 'accept_draw' | 'restart';
          difficulty?: DifficultyId;
          playerColor?: 'w' | 'b';
          ranked?: boolean;
          timeControl?: { baseMs: number; incMs: number; label: string };
        }
  ) => void;
}) {
  const playerAColor = state.playerAColor ?? 'w';
  const myColor: 'w' | 'b' = yourRole === 'A' ? playerAColor : playerAColor === 'w' ? 'b' : 'w';

  // Preferences persisted in localStorage (default 'obsidian' 2026 TwoRivals theme)
  const [boardTheme, setBoardTheme] = useState<BoardThemeId>(() => {
    try {
      const saved = localStorage.getItem('tworivals:chess_theme') as BoardThemeId | null;
      return saved && BOARD_THEMES[saved] ? saved : 'obsidian';
    } catch {
      return 'obsidian';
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
  const [activeTab, setActiveTab] = useState<'moves' | 'chat'>('moves');
  const [chatInput, setChatInput] = useState('');
  const [seenMsgCount, setSeenMsgCount] = useState(0);

  // Interactive board & Move History navigation state (`viewPly: null` = Live)
  const [selected, setSelected] = useState<string | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: string; to: string } | null>(null);
  const [viewPly, setViewPly] = useState<number | null>(null);

  // Custom pointer drag-and-drop with ghost piece + hover square tracking
  const [dragState, setDragState] = useState<{
    from: string;
    code: string;
    x: number;
    y: number;
    hoverSq: string | null;
  } | null>(null);
  const boardGridRef = useRef<HTMLDivElement | null>(null);

  // Clocks & increment flash
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [incFlash, setIncFlash] = useState<PlayerRole | null>(null);

  // Confirmations, settings, modals, annotations
  const [confirmAction, setConfirmAction] = useState<'resign' | 'draw' | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [dismissedEndModal, setDismissedEndModal] = useState(false);
  const [glide, setGlide] = useState<{
    sq: string;
    dxPct: number;
    dyPct: number;
    active: boolean;
  } | null>(null);
  const [premove, setPremove] = useState<{
    from: string;
    to: string;
    promotion?: 'q' | 'r' | 'b' | 'n';
  } | null>(null);
  const [userHighlights, setUserHighlights] = useState<string[]>([]);
  const [userArrows, setUserArrows] = useState<{ from: string; to: string }[]>([]);
  const [rightDragStart, setRightDragStart] = useState<string | null>(null);
  const [copiedPgn, setCopiedPgn] = useState(false);
  const lastLowTickSecRef = useRef<number | null>(null);

  const moveListRef = useRef<HTMLDivElement | null>(null);
  const chatListRef = useRef<HTMLDivElement | null>(null);
  const prevMovesLenRef = useRef<number>(state.moves?.length ?? 0);
  const prevWinnerRef = useRef<PlayerRole | 'draw' | null | undefined>(state.winner);
  const pointerSelectedOnDownRef = useRef<string | null>(null);

  const isBotMatch = isBot || opponentName === 'AtlasBot';
  const moves = state.moves ?? [];
  const fenHistory = state.fenHistory ?? [state.fen];
  const hasStarted = moves.length > 0;
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const isHistorical = viewPly !== null && viewPly < moves.length;

  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    let reason = state.endReason
      ? END_REASON_LABELS[state.endReason] ?? 'Match Complete'
      : 'Match Complete';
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

  const { isRevealing, isResult, reducedMotion, skip } = useRevealThenResult(winInfo, 2500, {
    onResult: onRevealComplete,
  });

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

  // Live clock tick (100ms for smooth tenths under 20s)
  useEffect(() => {
    setNowMs(Date.now());
    if (state.winner || !hasStarted) return;
    const id = setInterval(() => setNowMs(Date.now()), 100);
    return () => clearInterval(id);
  }, [state.lastMoveAtMs, state.turn, state.winner, hasStarted]);

  // Track unread chat count
  useEffect(() => {
    if (activeTab === 'chat') {
      setSeenMsgCount(messages.length);
      if (chatListRef.current) {
        chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
      }
    }
  }, [activeTab, messages.length]);

  const unreadChatCount = activeTab === 'chat' ? 0 : Math.max(0, messages.length - seenMsgCount);

  // Sound effects, increment flash, auto-snap to live on new move & 60fps glide
  useEffect(() => {
    const len = moves.length;
    if (len > prevMovesLenRef.current) {
      const lastSan = moves[len - 1];
      setAnnouncement(formatSanAnnouncement(lastSan));
      setViewPly(null);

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
    } else if (len === 0 && prevMovesLenRef.current > 0) {
      setViewPly(null);
      setGlide(null);
    }
    prevMovesLenRef.current = len;
  }, [
    moves,
    state.turn,
    state.winner,
    state.timeControl?.incMs,
    state.lastMove,
    reducedMotion,
    myColor,
    flipped,
  ]);

  useEffect(() => {
    if (state.winner && state.winner !== prevWinnerRef.current) {
      setDismissedEndModal(false);
      setActiveTab('moves');
      if (state.winner === yourRole) sound.win();
      else if (state.winner === 'draw') sound.draw();
      else sound.lose();
    } else if (!state.winner) {
      setDismissedEndModal(false);
    }
    prevWinnerRef.current = state.winner;
  }, [state.winner, yourRole]);

  // Global Keyboard Move History Navigation (ArrowLeft / ArrowRight / ArrowUp / Home / ArrowDown / End)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (rulesModalOpen || pendingPromo) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const total = moves.length;
      if (total === 0) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setViewPly((cur) => (cur === null ? Math.max(0, total - 1) : Math.max(0, cur - 1)));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setViewPly((cur) => {
          if (cur === null) return null;
          return cur + 1 >= total ? null : cur + 1;
        });
      } else if (e.key === 'ArrowUp' || e.key === 'Home') {
        e.preventDefault();
        setViewPly(0);
      } else if (e.key === 'ArrowDown' || e.key === 'End') {
        e.preventDefault();
        setViewPly(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moves.length, rulesModalOpen, pendingPromo]);

  // Clear selection whenever entering historical review
  useEffect(() => {
    if (isHistorical) {
      setSelected(null);
      setDragState(null);
      setPendingPromo(null);
    }
  }, [isHistorical]);

  // Auto-cancel resign/draw confirmation after 3.5s
  useEffect(() => {
    if (!confirmAction) return;
    const t = setTimeout(() => setConfirmAction(null), 3500);
    return () => clearTimeout(t);
  }, [confirmAction]);

  // Auto-scroll move list when live
  useEffect(() => {
    if (moveListRef.current && viewPly === null) {
      moveListRef.current.scrollTop = moveListRef.current.scrollHeight;
    }
  }, [moves.length, viewPly, activeTab]);

  // Pointer drag tracking
  const submitMove = useCallback(
    (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
      onMove({ from, to, promotion });
      setSelected(null);
      setPendingPromo(null);
    },
    [onMove]
  );

  const attemptMove = useCallback(
    (from: string, to: string) => {
      if (!isMyTurn || isHistorical || from === to) return false;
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
    [isMyTurn, isHistorical, state.fen, autoQueen, submitMove]
  );

  const clientPointToSq = useCallback(
    (clientX: number, clientY: number): string | null => {
      const gridEl = boardGridRef.current;
      if (!gridEl) return null;
      const rect = gridEl.getBoundingClientRect();
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return null;
      }
      const colIdx = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
      const rowIdx = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
      const whiteBottom = (myColor === 'w') !== flipped;
      const f = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
      const actualFile = whiteBottom ? f[colIdx] : f[7 - colIdx];
      const actualRank = whiteBottom ? 8 - rowIdx : rowIdx + 1;
      return `${actualFile}${actualRank}`;
    },
    [myColor, flipped]
  );

  useEffect(() => {
    if (!dragState) return;
    const onMovePtr = (e: PointerEvent) => {
      const hoverSq = clientPointToSq(e.clientX, e.clientY);
      setDragState((prev) => (prev ? { ...prev, x: e.clientX, y: e.clientY, hoverSq } : null));
    };
    const onUpPtr = (e: PointerEvent) => {
      const targetSq = clientPointToSq(e.clientX, e.clientY);
      if (targetSq) {
        attemptMove(dragState.from, targetSq);
      }
      setDragState(null);
    };
    window.addEventListener('pointermove', onMovePtr);
    window.addEventListener('pointerup', onUpPtr);
    return () => {
      window.removeEventListener('pointermove', onMovePtr);
      window.removeEventListener('pointerup', onUpPtr);
    };
  }, [dragState, clientPointToSq, attemptMove]);

  // Reconstruct historical position + lastMove cleanly via chess.js when viewPly !== null
  const historicalSnapshot = useMemo(() => {
    if (!isHistorical) return null;
    const targetPly = Math.max(0, Math.min(moves.length, viewPly ?? moves.length));
    const c = new Chess();
    let histLastMove: { from: string; to: string } | undefined;
    for (let i = 0; i < targetPly; i++) {
      const played = c.move(moves[i]);
      if (!played) break;
      if (i === targetPly - 1) {
        histLastMove = { from: played.from, to: played.to };
      }
    }
    return { fen: c.fen(), lastMove: histLastMove };
  }, [isHistorical, moves, viewPly]);

  const displayedFen = historicalSnapshot?.fen ?? state.fen;
  const displayedLastMove = isHistorical ? historicalSnapshot?.lastMove : state.lastMove;
  const chess = useMemo(() => new Chess(displayedFen), [displayedFen]);
  const board = chess.board();

  const baseClockMs = state.timeControl?.baseMs ?? 120_000;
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

  const myClockPct = Math.min(100, Math.max(0, (myClockMs / Math.max(1, baseClockMs)) * 100));
  const oppClockPct = Math.min(100, Math.max(0, (oppClockMs / Math.max(1, baseClockMs)) * 100));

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
    if (!isMyTurn || !premove || isHistorical) return;
    const queued = premove;
    setPremove(null);
    const live = new Chess(state.fen);
    const legal = live.moves({ square: queued.from as Square, verbose: true });
    const match = legal.find((m) => m.to === queued.to);
    if (match) {
      const promo = match.promotion ? queued.promotion ?? 'q' : undefined;
      onMove({ from: queued.from, to: queued.to, promotion: promo });
    }
  }, [isMyTurn, premove, isHistorical, state.fen, onMove]);

  // Clear premove, selections, arrows, and highlights immediately on game over
  useEffect(() => {
    if (state.winner) {
      setPremove(null);
      setSelected(null);
      setDragState(null);
      setPendingPromo(null);
      setUserHighlights([]);
      setUserArrows([]);
      setRightDragStart(null);
    } else if (moves.length === 0) {
      setPremove(null);
    }
  }, [state.winner, moves.length]);

  const activeSource = selected ?? dragState?.from ?? null;
  const legalTargets = useMemo(() => {
    if (!activeSource || !isMyTurn || isHistorical) return new Set<string>();
    const legal = chess.moves({ square: activeSource as Square, verbose: true });
    return new Set(legal.map((m) => m.to));
  }, [chess, activeSource, isMyTurn, isHistorical]);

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

  const material = useMemo(() => computeMaterial(chess), [chess]);
  const myCaptured = myColor === 'w' ? material.capturedByWhite : material.capturedByBlack;
  const oppCaptured = myColor === 'w' ? material.capturedByBlack : material.capturedByWhite;
  const myAdv = myColor === 'w' ? material.whiteAdv : material.blackAdv;
  const oppAdv = myColor === 'w' ? material.blackAdv : material.whiteAdv;
  const evalPercent = Math.min(95, Math.max(5, 50 + material.balance * 4));
  const evalLabel = useMemo(() => {
    if (chess.isCheckmate()) return 'M#';
    const b = material.balance;
    if (b === 0) return '0';
    return `${b > 0 ? '+' : ''}${Number.isInteger(b) ? b : b.toFixed(1)}`;
  }, [chess, material.balance]);

  const { accuracyStats } = useMemo(() => {
    let totalMyMoves = 0;
    let accSum = 0;

    for (let i = 1; i < fenHistory.length; i++) {
      const prevBal = computeMaterial(new Chess(fenHistory[i - 1])).balance;
      const curBal = computeMaterial(new Chess(fenHistory[i])).balance;
      const isWhiteMove = i % 2 === 1;
      const deltaForMover = isWhiteMove ? curBal - prevBal : prevBal - curBal;
      const isMine = (isWhiteMove && myColor === 'w') || (!isWhiteMove && myColor === 'b');
      if (isMine) {
        totalMyMoves++;
        const penalty = Math.max(0, -deltaForMover) * 12;
        accSum += Math.max(25, 100 - penalty);
      }
    }
    const accuracy = totalMyMoves > 0 ? Math.round(accSum / totalMyMoves) : 100;
    return { accuracyStats: { accuracy } };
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
    if (userHighlights.length > 0 || userArrows.length > 0) {
      setUserHighlights([]);
      setUserArrows([]);
    }
    if (isHistorical || state.winner) return;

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
        if (pointerSelectedOnDownRef.current === sq) {
          pointerSelectedOnDownRef.current = null;
          return;
        }
        setSelected(null);
        return;
      }
      pointerSelectedOnDownRef.current = null;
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
      if (pointerSelectedOnDownRef.current === sq) {
        pointerSelectedOnDownRef.current = null;
        return;
      }
      setSelected(null);
      return;
    }
    pointerSelectedOnDownRef.current = null;

    if (attemptMove(selected, sq)) return;

    if (pieceAtSq && pieceAtSq.color === myColor) {
      setSelected(sq);
    } else {
      setSelected(null);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    onSendChat?.(trimmed);
    setChatInput('');
  };

  const handleNewGame = () => {
    if (isBotMatch && !seriesProgress?.isDraftSeries) {
      onMove({ action: 'restart', playerColor: myColor === 'w' ? 'b' : 'w' });
      return;
    }
    onLeave?.();
  };

  const theme = BOARD_THEMES[boardTheme];
  const oppLowTime = hasStarted && oppClockMs < 20_000;
  const myLowTime = hasStarted && myClockMs < 20_000;
  const oppOfferedDraw = state.drawOfferFrom === oppRole;
  const iOfferedDraw = state.drawOfferFrom === yourRole;
  const activeViewPly = viewPly ?? moves.length;
  const incSec = Math.round((state.timeControl?.incMs ?? 1000) / 1000);
  const showInlineResult = Boolean(isResult && winInfo && !dismissedEndModal);
  const { sentReaction: arenaSentReaction, rematchVotes = [] } = useGameUi();
  const timeControlLabel = `${state.timeControl?.label ?? '2+1'} Blitz`;

  const topPillText = state.winner
    ? state.endReason === 'checkmate'
      ? `Checkmate · ${timeControlLabel}`
      : state.endReason === 'timeout'
        ? `Time Out · ${timeControlLabel}`
        : `${winInfo?.reason ?? 'Match Over'} · ${timeControlLabel}`
    : isMyTurn
      ? `Your turn · ${timeControlLabel}`
      : `${opponentName} · ${timeControlLabel}`;

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden w-full bg-[#0A0E0D] text-[#F3F6F5] font-inter flex flex-col">
      {/* Screen-reader live move announcer */}
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {/* FULL-WIDTH TOP HEADER BAR */}
      <header className="shrink-0 w-full px-3 sm:px-6 min-h-14 py-2 lg:py-0 lg:h-16 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 lg:gap-3">
        <div className="flex items-center gap-3 sm:gap-5 min-w-0">
          <button
            type="button"
            onClick={onLeave}
            title={confirmLeave ? 'Click again to leave match' : 'Back to lobby'}
            className="font-grotesk text-lg sm:text-xl font-black tracking-tight cursor-pointer shrink-0 flex items-center gap-1.5"
          >
            <span>
              <span className="text-[#F5A623]">Two</span>
              <span className="text-[#32E6C5]">Rivals</span>
            </span>
            {confirmLeave && (
              <span className="px-2 py-0.5 rounded-full bg-[#251312] border border-[#F26457] text-[10px] font-bold text-[#F26457]">
                Leave?
              </span>
            )}
          </button>

          <div className="px-3 py-1 rounded-xl bg-[#102320] border border-[#32E6C5]/40 text-sm sm:text-base font-black tracking-tight text-white shrink-0">
            Blitz Chess <span className="text-[#32E6C5] text-xs font-mono">2+1</span>
          </div>

          <div
            className={`px-3.5 sm:px-4 py-1.5 rounded-full border text-xs sm:text-sm font-bold tracking-tight truncate transition-colors ${
              state.winner && state.winner !== yourRole && state.winner !== 'draw'
                ? 'bg-[#211212] border-[#F26457]/70 text-[#F26457]'
                : isMyTurn || state.winner === yourRole
                  ? 'bg-[#0F1B19] border-[#32E6C5]/65 text-[#F3F6F5]'
                  : 'bg-[#181611] border-[#E8A838]/60 text-[#F3F6F5]'
            }`}
          >
            {topPillText}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {tutorialSteps && (
            <button
              type="button"
              onClick={() => setRulesModalOpen((v) => !v)}
              className={`hidden sm:inline-flex items-center h-9 px-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                rulesModalOpen
                  ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                  : 'bg-[#121817] hover:bg-[#1A2220] border-white/10 text-[#DCE5E2]'
              }`}
            >
              How to play
            </button>
          )}
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="inline-flex items-center h-9 px-3 sm:px-3.5 rounded-xl bg-[#121817] hover:bg-[#1A2220] border border-white/10 text-xs font-semibold text-[#DCE5E2] transition-colors cursor-pointer"
          >
            Flip board
          </button>
          <button
            type="button"
            onClick={() => setShowEvalBar((v) => !v)}
            className={`hidden md:inline-flex items-center h-9 px-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
              showEvalBar
                ? 'bg-[#17211F] border-[#32E6C5]/40 text-[#F3F6F5]'
                : 'bg-[#121817] hover:bg-[#1A2220] border-white/10 text-[#8C9895]'
            }`}
          >
            Eval bar
          </button>
          {onToggleMute && (
            <button
              type="button"
              onClick={onToggleMute}
              className="inline-flex items-center h-9 px-3 sm:px-3.5 rounded-xl bg-[#121817] hover:bg-[#1A2220] border border-white/10 text-xs font-semibold text-[#DCE5E2] transition-colors cursor-pointer"
            >
              {muted ? 'Sound off' : 'Sound on'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setSettingsOpen((o) => !o)}
            title="Board & match settings"
            aria-label="Board and match settings"
            className={`inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-colors cursor-pointer ${
              settingsOpen
                ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                : 'bg-[#121817] hover:bg-[#1A2220] border-white/10 text-[#8C9895] hover:text-[#F3F6F5]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleNewGame}
            className="inline-flex items-center h-9 px-3.5 sm:px-4 rounded-xl bg-[#32E6C5] hover:bg-[#49ebd0] text-[#081311] text-xs sm:text-sm font-extrabold transition-colors cursor-pointer"
          >
            New game
          </button>
        </div>
      </header>

      {/* Optional Draft Series Strip */}
      {seriesProgress?.isDraftSeries && (
        <div className="shrink-0 px-4 sm:px-6">
          <SeriesTrackerStrip
            progress={seriesProgress}
            yourRole={yourRole}
            opponentName={opponentName}
          />
        </div>
      )}

      {/* Opponent Reconnecting Notice */}
      {opponentStatus?.status === 'reconnecting' && (
        <div
          role="alert"
          aria-live="assertive"
          className="shrink-0 mx-4 sm:mx-6 mb-2 rounded-xl bg-[#241C0E] border border-[#E8A838]/60 px-4 py-1.5 text-xs font-semibold text-[#E8A838] flex items-center justify-center gap-2"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {opponentName} disconnected, {opponentStatus.graceSec ?? 3}s to return…
          </span>
        </div>
      )}

      {/* Floating How-To-Play Modal */}
      {rulesModalOpen && tutorialSteps && (
        <div
          onClick={() => setRulesModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="How Chess works"
            className="max-w-md w-full rounded-2xl bg-[#121817] border border-[#246E61] p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-grotesk text-base font-bold text-[#32E6C5]">
                How Chess works
              </span>
              <button
                type="button"
                onClick={() => setRulesModalOpen(false)}
                className="px-3 py-1 rounded-lg bg-[#32E6C5] text-[#0B1210] font-bold text-xs cursor-pointer"
              >
                Got it
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {tutorialSteps.map((stepText, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-[#0D1211] border border-white/10 px-3 py-2.5 flex items-start gap-2.5"
                >
                  <span className="w-5 h-5 rounded-full bg-[#102320] border border-[#246E61] text-[#32E6C5] text-[11px] font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="text-[#DCE5E2] leading-snug">{stepText}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MAIN 3-COLUMN FULL-VIEWPORT ARENA */}
      <main className="flex-1 min-h-0 w-full px-4 sm:px-6 pb-4 pt-1 grid grid-cols-1 lg:grid-cols-[245px_minmax(0,1fr)_310px] xl:grid-cols-[270px_minmax(0,1fr)_340px] gap-4 sm:gap-5 items-stretch">
        {/* LEFT COLUMN: TALL OPPONENT & PLAYER CLOCK CARDS */}
        <section className="order-2 lg:order-1 grid grid-cols-2 lg:grid-cols-1 lg:grid-rows-2 gap-3 sm:gap-4 min-h-0">
          {/* TOP LEFT CARD: OPPONENT */}
          <div
            className={`relative rounded-2xl bg-[#121817] border p-2.5 sm:p-4 flex flex-col justify-between gap-2 sm:gap-3 transition-all duration-150 ${
              !isMyTurn && !state.winner
                ? 'border-[#E8A838]/85 shadow-[0_0_24px_-8px_rgba(232,168,56,0.35)]'
                : 'border-white/10'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#F5A623] text-[#0D1110] font-grotesk font-black text-base sm:text-lg flex items-center justify-center shrink-0">
                {opponentName[0]?.toUpperCase() ?? 'A'}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-sm sm:text-base text-[#F3F6F5] truncate">
                    {opponentName}
                  </span>
                  {lastReaction && (
                    <span className="px-1.5 py-0.5 rounded bg-[#241C0E] border border-[#E8A838]/50 text-[10px] font-bold text-[#E8A838] uppercase">
                      {lastReaction}
                    </span>
                  )}
                </div>
                <div className="text-xs text-[#8C9895]">
                  {!isMyTurn && !state.winner && isBotMatch ? (
                    <span className="text-[#E8A838] font-semibold animate-pulse">Thinking…</span>
                  ) : isBotMatch ? (
                    `Rated ${DIFFICULTY_RATING[state.difficulty ?? 'medium']}`
                  ) : (
                    myColor === 'w' ? 'Playing Black' : 'Playing White'
                  )}
                </div>
              </div>
            </div>

            <CapturedMaterialTray
              captured={oppCaptured}
              advantage={oppAdv}
              pieceSet={pieceSet}
              tone="amber"
            />

            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className={`font-mono font-bold text-2xl sm:text-3xl lg:text-4xl tracking-tight tabular-nums leading-none ${
                    oppLowTime
                      ? 'text-[#F26457]'
                      : !isMyTurn && !state.winner
                        ? 'text-[#F3F6F5]'
                        : 'text-[#8C9895]'
                  }`}
                >
                  {formatClock(oppClockMs)}
                </span>
                {incFlash === oppRole && incSec > 0 && (
                  <span className="text-xs font-mono font-bold text-[#E8A838]">+{incSec}s</span>
                )}
              </div>
              <div className="w-full h-1 rounded-full bg-[#1E2524] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    oppLowTime ? 'bg-[#F26457]' : 'bg-[#F5A623]'
                  }`}
                  style={{ width: `${oppClockPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* BOTTOM LEFT CARD: YOU */}
          <div
            className={`relative rounded-2xl bg-[#121817] border p-2.5 sm:p-4 flex flex-col justify-between gap-2 sm:gap-3 transition-all duration-150 ${
              isMyTurn
                ? 'border-[#32E6C5] shadow-[0_0_28px_-8px_rgba(50,230,197,0.45)]'
                : 'border-white/10'
            }`}
          >
            <div className="space-y-2">
              <div className="w-full h-1 rounded-full bg-[#1E2524] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    myLowTime ? 'bg-[#F26457]' : 'bg-[#32E6C5]'
                  }`}
                  style={{ width: `${myClockPct}%` }}
                />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className={`font-mono font-bold text-2xl sm:text-3xl lg:text-4xl tracking-tight tabular-nums leading-none ${
                    myLowTime
                      ? 'text-[#F26457]'
                      : isMyTurn
                        ? 'text-[#F3F6F5]'
                        : 'text-[#8C9895]'
                  }`}
                >
                  {formatClock(myClockMs)}
                </span>
                {incFlash === yourRole && incSec > 0 && (
                  <span className="text-xs font-mono font-bold text-[#32E6C5]">+{incSec}s</span>
                )}
              </div>
            </div>

            <CapturedMaterialTray
              captured={myCaptured}
              advantage={myAdv}
              pieceSet={pieceSet}
              tone="mint"
            />

            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#32E6C5] text-[#081311] font-grotesk font-black text-base sm:text-lg flex items-center justify-center shrink-0">
                Y
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-sm sm:text-base text-[#F3F6F5]">You</span>
                  {arenaSentReaction && (
                    <span className="px-1.5 py-0.5 rounded bg-[#32E6C5] text-[#081311] text-[10px] font-extrabold uppercase">
                      {arenaSentReaction}
                    </span>
                  )}
                </div>
                <div className="text-xs text-[#8C9895]">
                  {isMyTurn ? (
                    <span className="text-[#32E6C5] font-semibold">Your turn</span>
                  ) : myColor === 'w' ? (
                    'Playing White'
                  ) : (
                    'Playing Black'
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CENTER COLUMN: EVAL BAR + BEVELED OBSIDIAN CHESSBOARD CHASSIS + HISTORICAL REVIEW PILL */}
        <section className="order-1 lg:order-2 flex flex-col items-center justify-center min-h-0 min-w-0 gap-2">
          {isHistorical && (
            <button
              type="button"
              onClick={() => setViewPly(null)}
              className="shrink-0 inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#1C160C] hover:bg-[#271F10] border border-[#E8A838]/60 text-xs font-bold text-amber-200 transition-colors shadow-lg cursor-pointer"
            >
              <span>
                Viewing Move {viewPly} / {moves.length}
              </span>
              <span className="text-[#32E6C5]">· Return to Live →</span>
            </button>
          )}

          <div className="flex items-stretch justify-center gap-2.5 sm:gap-3 w-full max-lg:w-[min(94vw,420px)] max-lg:mx-auto max-lg:flex-none max-w-[min(calc(100dvh-116px),740px)] flex-1 min-h-0">
            {showEvalBar && (
              <div
                className="relative w-5 sm:w-6 rounded-full bg-[#18201F] border border-white/10 overflow-hidden flex flex-col shrink-0 my-1.5 shadow-inner"
                title={`Evaluation: ${evalLabel}`}
                aria-label={`Evaluation bar ${evalLabel}`}
              >
                <div
                  className="w-full bg-[#18201F] transition-all duration-300"
                  style={{ height: `${whiteAtBottom ? 100 - evalPercent : evalPercent}%` }}
                />
                <div className="w-full flex-1 bg-[#E8ECEB]" />
                <span
                  className={`pointer-events-none absolute left-0 right-0 text-center text-[9px] font-mono font-extrabold leading-none tabular-nums ${
                    (whiteAtBottom ? material.balance >= 0 : material.balance < 0)
                      ? 'bottom-1.5 text-[#0D1110]'
                      : 'top-1.5 text-[#F3F6F5]'
                  }`}
                >
                  {evalLabel}
                </span>
              </div>
            )}

            {/* Beveled Obsidian Board Housing */}
            <div className="relative flex-1 aspect-square self-center max-h-full rounded-2xl p-2 sm:p-2.5 bg-[#101615] ring-1 ring-white/10 shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
              <div
                ref={boardGridRef}
                onContextMenu={(e) => e.preventDefault()}
                aria-label="Chessboard"
                className={`relative grid grid-cols-8 w-full h-full rounded-lg overflow-hidden touch-none ${
                  isHistorical ? 'ring-1 ring-[#E8A838]/45' : ''
                }`}
              >
                {/* Subtle Walnut Wood Grain Sheen Overlay */}
                {theme.hasGrain && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-[5] opacity-30 mix-blend-overlay"
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(12deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 2px, transparent 2px, transparent 7px)',
                    }}
                  />
                )}

                {/* Right-Click Tactical SVG Arrows */}
                {!state.winner && userArrows.length > 0 && (
                  <svg
                    viewBox="0 0 100 100"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 w-full h-full z-20"
                  >
                    <defs>
                      <marker
                        id="chess-tactical-arrow"
                        markerWidth="4.8"
                        markerHeight="4.8"
                        refX="3.3"
                        refY="2.4"
                        orient="auto"
                      >
                        <polygon points="0 0, 4.8 2.4, 0 4.8" fill="#32E6C5" fillOpacity="0.92" />
                      </marker>
                    </defs>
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
                          stroke="#32E6C5"
                          strokeWidth="1.75"
                          strokeOpacity="0.88"
                          strokeLinecap="round"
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
                    const isLastMove =
                      displayedLastMove?.from === sq || displayedLastMove?.to === sq;
                    const isPremoveSq =
                      !isHistorical && (premove?.from === sq || premove?.to === sq);
                    const isUserHighlighted = userHighlights.includes(sq);
                    const isLegal = legalTargets.has(sq);
                    const isDragHoverLegal = Boolean(dragState && dragState.hoverSq === sq && isLegal);
                    const isCheckedKing = checkedKingSquare === sq;
                    const canDrag = Boolean(
                      isMyTurn && !isHistorical && piece && piece.color === myColor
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
                          pointerSelectedOnDownRef.current = selected === sq ? null : sq;
                          setSelected(sq);
                          setDragState({
                            from: sq,
                            code: pieceCode,
                            x: e.clientX,
                            y: e.clientY,
                            hoverSq: sq,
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
                              prev.includes(sq) ? prev.filter((s) => s !== sq) : [...prev, sq]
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
                        aria-label={`Square ${sq}${
                          piece
                            ? `, ${piece.color === 'w' ? 'white' : 'black'} ${PIECE_NAMES[piece.type]}`
                            : ''
                        }`}
                        className={`relative aspect-square flex items-center justify-center select-none ${
                          dark ? theme.dark : theme.light
                        }`}
                      >
                        {/* Luminous Last-Move Highlight */}
                        {isLastMove && !isSel && (
                          <span
                            className={`absolute inset-0 pointer-events-none ${
                              boardTheme === 'obsidian'
                                ? 'bg-[#32E6C5]/22 ring-1 ring-inset ring-[#32E6C5]/35'
                                : 'bg-[#E8A838]/35'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                        {isPremoveSq && (
                          <span
                            className="absolute inset-0 bg-fuchsia-500/30 ring-2 ring-inset ring-rose-400/75 pointer-events-none"
                            aria-hidden="true"
                          />
                        )}
                        {isUserHighlighted && (
                          <span
                            className="absolute inset-0 bg-[#E8A838]/28 ring-2 ring-inset ring-[#E8A838]/85 pointer-events-none"
                            aria-hidden="true"
                          />
                        )}
                        {isSel && (
                          <span
                            className="absolute inset-0 bg-[#32E6C5]/32 ring-2 ring-inset ring-[#32E6C5]/75 pointer-events-none"
                            aria-hidden="true"
                          />
                        )}
                        {isDragHoverLegal && (
                          <span
                            className="absolute inset-0 ring-[3px] ring-inset ring-[#32E6C5] bg-[#32E6C5]/20 pointer-events-none z-20"
                            aria-hidden="true"
                          />
                        )}
                        {/* Pulsing Radial Crimson Check Spotlight */}
                        {isCheckedKing && (
                          <span
                            className="absolute inset-0 pointer-events-none motion-safe:animate-pulse"
                            style={{
                              background:
                                'radial-gradient(circle, rgba(242,100,87,0.92) 0%, rgba(242,100,87,0.45) 55%, transparent 82%)',
                            }}
                            aria-hidden="true"
                          />
                        )}

                        {/* Inlaid Edge Coordinates */}
                        {visualCol === 0 && (
                          <span
                            className={`absolute top-0.5 left-1 text-[10px] font-mono font-bold leading-none opacity-60 pointer-events-none ${
                              dark ? theme.coordOnDark : theme.coordOnLight
                            }`}
                          >
                            {8 - r}
                          </span>
                        )}
                        {visualRow === 7 && (
                          <span
                            className={`absolute bottom-0.5 right-1 text-[10px] font-mono font-bold leading-none opacity-60 pointer-events-none ${
                              dark ? theme.coordOnDark : theme.coordOnLight
                            }`}
                          >
                            {files[c]}
                          </span>
                        )}

                        {/* Modern Legal Move Indicators */}
                        {isLegal && !piece && (
                          <span
                            className={`relative z-10 w-3 h-3 rounded-full pointer-events-none ${
                              boardTheme === 'obsidian' ? 'bg-white/25' : 'bg-black/25'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                        {isLegal && piece && (
                          <span
                            className={`absolute inset-1 z-10 rounded-full ring-4 ring-inset pointer-events-none ${
                              boardTheme === 'obsidian' ? 'ring-[#32E6C5]/55' : 'ring-black/25'
                            }`}
                            aria-hidden="true"
                          />
                        )}

                        {/* 60fps GPU-Composited Piece Slide */}
                        {pieceCode &&
                          !isBeingDragged &&
                          (() => {
                            const isGliding = !isHistorical && glide?.sq === sq;
                            const style = isGliding
                              ? {
                                  transform: glide.active
                                    ? 'translate3d(0%, 0%, 0)'
                                    : `translate3d(${glide.dxPct}%, ${glide.dyPct}%, 0)`,
                                  transition: glide.active
                                    ? 'transform 150ms cubic-bezier(0.22, 1, 0.36, 1)'
                                    : 'none',
                                }
                              : undefined;
                            return (
                              <div
                                style={style}
                                className={`will-change-transform relative z-10 w-[84%] h-[84%] transition-transform duration-150 ease-out ${
                                  canDrag
                                    ? 'cursor-grab active:cursor-grabbing hover:scale-[1.05]'
                                    : ''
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

              {/* Inline 4-Piece Promotion Picker */}
              {pendingPromo &&
                (() => {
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
                        } bg-[#121817] border border-[#32E6C5]/75 rounded-xl p-1.5 flex flex-col gap-1.5 shadow-2xl`}
                      >
                        {(['q', 'r', 'b', 'n'] as const).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => submitMove(pendingPromo.from, pendingPromo.to, p)}
                            aria-label={`Promote to ${PIECE_NAMES[p]}`}
                            className="w-11 h-11 rounded-lg bg-[#1D2523] hover:bg-[#32E6C5]/25 border border-white/15 p-1.5 transition cursor-pointer"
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
        </section>

        {/* RIGHT COLUMN: MODERN GLASS SETTINGS DRAWER + 2-COL MOVE SHEET + NAV BAR */}
        <aside className="order-3 flex flex-col gap-3 min-h-0">
          <div className="flex-1 min-h-[280px] lg:min-h-0 rounded-2xl bg-[#121817] border border-white/10 p-3.5 flex flex-col gap-3 overflow-hidden shadow-xl">
                {/* Segmented Pill Tabs: Moves | Rival chat */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0D1211] border border-white/[0.06] shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('moves')}
                    className={`h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeTab === 'moves'
                        ? 'bg-[#122D28] border border-[#32E6C5]/45 text-[#32E6C5]'
                        : 'text-[#8C9895] hover:text-[#F3F6F5]'
                    }`}
                  >
                    Moves
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('chat')}
                    className={`h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                      activeTab === 'chat'
                        ? 'bg-[#122D28] border border-[#32E6C5]/45 text-[#32E6C5]'
                        : 'text-[#8C9895] hover:text-[#F3F6F5]'
                    }`}
                  >
                    <span>Rival chat</span>
                    {unreadChatCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-[#32E6C5] text-[#081311] text-[10px] font-black leading-tight">
                        {unreadChatCount}
                      </span>
                    )}
                  </button>
                </div>

                {/* Modern Collapsible Settings Glass Drawer */}
                {settingsOpen && (
                  <div className="shrink-0 rounded-2xl bg-[#0D1312] border border-white/10 p-3.5 space-y-3 text-xs shadow-lg">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8C9895]">
                        Board &amp; Match Settings
                      </span>
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(false)}
                        className="p-1 rounded-md text-[#8C9895] hover:text-white hover:bg-white/5 cursor-pointer"
                        aria-label="Close settings"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Board Theme Swatches (with 2x2 mini checkerboard preview) */}
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-semibold text-[#8C9895]">Board Theme</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => {
                          const t = BOARD_THEMES[id];
                          const active = boardTheme === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => setBoardTheme(id)}
                              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                                active
                                  ? 'bg-[#102824] border-[#32E6C5]/70 text-[#32E6C5] shadow-[0_0_12px_-4px_rgba(50,230,197,0.4)]'
                                  : 'bg-white/[0.03] border-white/10 text-[#CBD5E1] hover:bg-white/[0.06]'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className="grid grid-cols-2 w-4 h-4 rounded-[3px] overflow-hidden ring-1 ring-white/15 shrink-0"
                              >
                                <span style={{ background: t.lightHex }} />
                                <span style={{ background: t.darkHex }} />
                                <span style={{ background: t.darkHex }} />
                                <span style={{ background: t.lightHex }} />
                              </span>
                              <span className="truncate">{t.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Piece Style Segmented Pill */}
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-semibold text-[#8C9895]">Piece Style</span>
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.03] border border-white/10">
                        {(['staunton', 'minimal'] as ChessPieceSet[]).map((ps) => (
                          <button
                            key={ps}
                            type="button"
                            onClick={() => setPieceSet(ps)}
                            className={`py-1 rounded-lg text-[11px] font-bold capitalize transition-all cursor-pointer ${
                              pieceSet === ps
                                ? 'bg-[#13322D] text-[#32E6C5] shadow-[0_0_10px_-3px_rgba(50,230,197,0.45)]'
                                : 'text-[#8C9895] hover:text-[#F3F6F5]'
                            }`}
                          >
                            {ps}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Custom Animated Sliding Pill Toggle for Auto-Queen Promotion */}
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[#DCE5E2] font-medium">Auto-Queen Promotion</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={autoQueen}
                        onClick={() => setAutoQueen((v) => !v)}
                        className={`relative w-10 h-5 rounded-full transition-colors duration-200 cursor-pointer border ${
                          autoQueen
                            ? 'bg-[#32E6C5]/85 border-[#32E6C5]'
                            : 'bg-white/10 border-white/15'
                        }`}
                      >
                        <span
                          className={`block w-3.5 h-3.5 rounded-full bg-white shadow transition-transform duration-200 ${
                            autoQueen ? 'translate-x-5' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </div>

                    {isBotMatch && !seriesProgress?.isDraftSeries && (
                      <div className="border-t border-white/10 pt-2.5 space-y-2.5">
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-semibold text-[#8C9895]">
                            Bot Rating (New Game)
                          </span>
                          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.03] border border-white/10">
                            {(
                              [
                                { label: '1800', diff: 'medium' },
                                { label: '1900', diff: 'hard' },
                              ] as { label: string; diff: DifficultyId }[]
                            ).map((opt) => (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() => onMove({ action: 'restart', difficulty: opt.diff })}
                                className={`py-1 rounded-lg font-mono text-[11px] font-bold transition-all cursor-pointer ${
                                  (state.difficulty ?? 'medium') === opt.diff
                                    ? 'bg-[#13322D] text-[#32E6C5] shadow-[0_0_10px_-3px_rgba(50,230,197,0.45)]'
                                    : 'text-[#8C9895] hover:text-[#F3F6F5]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-[10px] font-semibold text-[#8C9895]">
                            Time Control
                          </span>
                          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-white/[0.03] border border-white/10">
                            {TIME_CONTROLS.map((tc) => (
                              <button
                                key={tc.label}
                                type="button"
                                onClick={() => onMove({ action: 'restart', timeControl: tc })}
                                className={`py-1 rounded-lg font-mono text-[11px] font-bold transition-all cursor-pointer ${
                                  (state.timeControl?.label ?? '2+1') === tc.label
                                    ? 'bg-[#13322D] text-[#32E6C5] shadow-[0_0_10px_-3px_rgba(50,230,197,0.45)]'
                                    : 'text-[#8C9895] hover:text-[#F3F6F5]'
                                }`}
                              >
                                {tc.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'moves' ? (
                  <>
                    {openingName && (
                      <div className="shrink-0 flex items-center justify-between px-2.5 py-1 rounded-lg bg-white/[0.03] border border-white/[0.06] text-[11px] font-semibold text-[#E8A838] truncate">
                        <span className="truncate">{openingName}</span>
                      </div>
                    )}

                    {/* Modern 2-Column Algebraic Move Sheet */}
                    <div
                      ref={moveListRef}
                      className="flex-1 min-h-0 overflow-y-auto pr-1 rounded-xl bg-[#0C100F]/80 border border-white/[0.06] text-xs sm:text-[13px] font-mono tabular-nums"
                    >
                      {movePairs.length === 0 ? (
                        <div className="h-full min-h-[140px] flex flex-col items-center justify-center gap-2 text-center px-4">
                          <div className="w-10 h-10 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-center text-[#32E6C5]/75">
                            <Crown className="w-5 h-5" aria-hidden="true" />
                          </div>
                          <p className="font-sans text-xs font-medium text-[#8C9895]">
                            White to move — drag or click a piece
                          </p>
                        </div>
                      ) : (
                        <div className="divide-y divide-white/[0.03]">
                          {movePairs.map((pair) => (
                            <div
                              key={pair.num}
                              className="grid grid-cols-[34px_1fr_1fr] items-center gap-1 px-2 py-1 odd:bg-white/[0.02]"
                            >
                              <span className="text-[#6E7A77] text-right pr-2 select-none">
                                {pair.num}.
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setViewPly(pair.wPly === moves.length ? null : pair.wPly)
                                }
                                className={`text-left px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                                  activeViewPly === pair.wPly
                                    ? 'bg-[#32E6C5]/20 text-[#32E6C5] font-bold ring-1 ring-[#32E6C5]/45'
                                    : 'text-[#DCE5E2] hover:bg-white/[0.05]'
                                }`}
                              >
                                {pair.white ?? ''}
                              </button>
                              {pair.black ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setViewPly(pair.bPly === moves.length ? null : pair.bPly)
                                  }
                                  className={`text-left px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                                    activeViewPly === pair.bPly
                                      ? 'bg-[#32E6C5]/20 text-[#32E6C5] font-bold ring-1 ring-[#32E6C5]/45'
                                      : 'text-[#DCE5E2] hover:bg-white/[0.05]'
                                  }`}
                                >
                                  {pair.black}
                                </button>
                              ) : (
                                <span />
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Pinned 4-Button Move History Navigation Bar (|< | ← | → | >|) */}
                    <div className="shrink-0 grid grid-cols-4 gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={moves.length === 0 || activeViewPly <= 0}
                        onClick={() => setViewPly(0)}
                        title="First position (Home / ↑)"
                        aria-label="First move"
                        className="h-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-30 border border-white/10 text-[#DCE5E2] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <ChevronsLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={moves.length === 0 || activeViewPly <= 0}
                        onClick={() => setViewPly(Math.max(0, activeViewPly - 1))}
                        title="Previous move (←)"
                        aria-label="Previous move"
                        className="h-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-30 border border-white/10 text-[#DCE5E2] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={!isHistorical}
                        onClick={() =>
                          setViewPly(
                            activeViewPly + 1 >= moves.length ? null : activeViewPly + 1
                          )
                        }
                        title="Next move (→)"
                        aria-label="Next move"
                        className="h-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-30 border border-white/10 text-[#DCE5E2] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={!isHistorical}
                        onClick={() => setViewPly(null)}
                        title="Latest live position (End / ↓)"
                        aria-label="Return to live position"
                        className={`h-9 rounded-xl border flex items-center justify-center transition-colors cursor-pointer disabled:opacity-30 ${
                          isHistorical
                            ? 'bg-[#122D28] hover:bg-[#193D36] border-[#32E6C5]/60 text-[#32E6C5]'
                            : 'bg-white/[0.04] border-white/10 text-[#DCE5E2]'
                        }`}
                      >
                        <ChevronsRight className="w-4 h-4" />
                      </button>
                    </div>
                    {state.winner && dismissedEndModal && (
                      <button
                        type="button"
                        onClick={() => setDismissedEndModal(false)}
                        className="shrink-0 w-full py-1.5 rounded-xl bg-[#102320] border border-[#32E6C5]/50 text-xs font-bold text-[#32E6C5] cursor-pointer"
                      >
                        View Result
                      </button>
                    )}
                  </>
                ) : (
                  /* RIVAL CHAT TAB */
                  <div className="flex-1 min-h-0 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[11px] text-[#8C9895] shrink-0">
                      <span>Chat with {opponentName}</span>
                      {onToggleChatMute && (
                        <button
                          type="button"
                          onClick={onToggleChatMute}
                          className="inline-flex items-center gap-1 hover:text-[#F3F6F5] cursor-pointer"
                        >
                          {chatMuted ? (
                            <VolumeX className="w-3.5 h-3.5" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                          <span>{chatMuted ? 'Muted' : 'Sound'}</span>
                        </button>
                      )}
                    </div>

                    <div
                      ref={chatListRef}
                      className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1 text-xs"
                    >
                      {messages.length === 0 ? (
                        <p className="text-[#8C9895]/65 text-center py-10">
                          No messages yet. Say GLHF!
                        </p>
                      ) : (
                        messages.map((m) => (
                          <div
                            key={m.id}
                            className={`rounded-xl px-2.5 py-1.5 ${
                              m.sender === 'system'
                                ? 'bg-[#0F1413] text-[#8C9895] text-[11px] text-center'
                                : m.sender === 'you'
                                  ? 'bg-[#102320] border border-[#32E6C5]/30 text-[#F3F6F5] ml-4'
                                  : 'bg-[#1B201E] border border-[#E8A838]/25 text-[#F3F6F5] mr-4'
                            }`}
                          >
                            {m.sender !== 'system' && (
                              <span
                                className={`block text-[10px] font-bold mb-0.5 ${
                                  m.sender === 'you' ? 'text-[#32E6C5]' : 'text-[#E8A838]'
                                }`}
                              >
                                {m.senderName}
                              </span>
                            )}
                            <span>{m.text}</span>
                          </div>
                        ))
                      )}
                    </div>

                    {onSendChat && (
                      <form onSubmit={handleChatSubmit} className="shrink-0 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          maxLength={140}
                          placeholder="Send a message…"
                          className="flex-1 h-9 rounded-xl bg-[#0E1312] border border-white/10 focus:border-[#32E6C5] focus:outline-none px-3 text-xs text-[#F3F6F5] placeholder:text-[#6E7A77]"
                        />
                        <button
                          type="submit"
                          aria-label="Send message"
                          className="w-9 h-9 rounded-xl bg-[#32E6C5] hover:bg-[#49ebd0] text-[#081311] flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {/* Incoming Draw Offer Banner */}
                {oppOfferedDraw && !state.winner && (
                  <div className="shrink-0 rounded-xl bg-[#241C0E] border border-[#E8A838]/60 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-amber-200 font-semibold">
                      {opponentName} offered a draw
                    </span>
                    <button
                      type="button"
                      onClick={() => onMove({ action: 'accept_draw' })}
                      className="px-2.5 py-1 rounded-lg bg-[#E8A838] text-[#140F06] font-black text-[11px] hover:bg-[#F2B74B] transition cursor-pointer"
                    >
                      Accept
                    </button>
                  </div>
                )}
          </div>

          {/* QUICK EMOTES STRIP */}
          <div className="shrink-0 grid grid-cols-6 gap-1.5">
            {quickEmotes.slice(0, 6).map((em) => (
              <button
                key={em.id}
                type="button"
                disabled={emoteCooldown}
                onClick={() => {
                  if (onSendEmote) {
                    onSendEmote(em.label);
                  } else if (onReaction) {
                    const id = (
                      ['gg', 'nice', 'close', 'wow'].includes(em.id) ? em.id : 'gg'
                    ) as ReactionId;
                    onReaction(id);
                  }
                }}
                className="h-9 rounded-xl bg-[#121817] hover:bg-[#1A2220] disabled:opacity-45 border border-white/10 text-xs font-semibold text-[#DCE5E2] transition-colors cursor-pointer truncate px-1"
              >
                {em.label}
              </button>
            ))}
          </div>

          {/* BOTTOM ACTION ROW: ½ Offer draw & ⚑ Resign */}
          <div className="shrink-0 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={Boolean(state.winner) || iOfferedDraw}
              onClick={() => {
                if (oppOfferedDraw) {
                  onMove({ action: 'accept_draw' });
                  return;
                }
                if (confirmAction === 'draw') {
                  setConfirmAction(null);
                  onMove({ action: 'offer_draw' });
                } else {
                  setConfirmAction('draw');
                }
              }}
              aria-label={confirmAction === 'draw' ? 'Confirm draw offer' : 'Offer draw'}
              className={`h-11 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors cursor-pointer ${
                oppOfferedDraw
                  ? 'bg-[#241C0E] border-[#E8A838] text-[#E8A838]'
                  : confirmAction === 'draw'
                    ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                    : 'bg-[#121817] hover:bg-[#1A2220] border-white/10 text-[#DCE5E2]'
              }`}
            >
              <span className="font-mono font-bold text-sm leading-none" aria-hidden="true">
                ½
              </span>
              <span>
                {oppOfferedDraw
                  ? 'Accept draw'
                  : iOfferedDraw
                    ? 'Draw offered'
                    : confirmAction === 'draw'
                      ? 'Confirm draw?'
                      : 'Offer draw'}
              </span>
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
              className={`h-11 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors cursor-pointer ${
                confirmAction === 'resign'
                  ? 'bg-[#2C1414] border-[#F26457] text-[#F26457]'
                  : 'bg-[#121817] hover:bg-[#221414] border-white/10 text-[#F26457]'
              }`}
            >
              <Flag className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>{confirmAction === 'resign' ? 'Confirm resign?' : 'Resign'}</span>
            </button>
          </div>
        </aside>
      </main>

      {/* Lifted Floating Ghost Piece while Dragging */}
      {dragState && (
        <div
          className="fixed pointer-events-none z-50 w-16 h-16 -translate-x-1/2 -translate-y-1/2 scale-110 drop-shadow-[0_12px_18px_rgba(0,0,0,0.65)]"
          style={{ left: dragState.x, top: dragState.y }}
          aria-hidden="true"
        >
          <ChessPieceSvg code={dragState.code} pieceSet={pieceSet} />
        </div>
      )}

      {/* FULL-VIEWPORT SPLIT-SCREEN CHESS RESULT OVERLAY */}
      {showInlineResult &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const iWon = state.winner === yourRole;
            const isDraw = state.winner === 'draw';
            const fullMovesPlayed = Math.max(moves.length > 0 ? Math.ceil(moves.length / 2) : 0, 0);
            const rawYourScore = seriesScores?.[yourRole] ?? 0;
            const rawOppScore = seriesScores?.[oppRole] ?? 0;
            const displayYourScore =
              rawYourScore === 0 && rawOppScore === 0 && iWon ? 1 : rawYourScore;
            const displayOppScore =
              rawYourScore === 0 && rawOppScore === 0 && !iWon && !isDraw ? 1 : rawOppScore;
            const matSigned =
              myAdv > 0 ? `+${myAdv}` : oppAdv > 0 ? `-${oppAdv}` : '0';
            const matLabel =
              myAdv > 0
                ? 'material ahead'
                : oppAdv > 0
                  ? 'material behind'
                  : 'material even';

            const headline = iWon ? 'Victory' : isDraw ? 'Draw' : 'Defeat';
            const headlineClass = iWon
              ? 'bg-gradient-to-r from-[#E6FFFA] via-[#7BF5DC] to-[#32E6C5]'
              : isDraw
                ? 'bg-gradient-to-r from-[#FFF8E6] via-[#F5C563] to-[#E8A838]'
                : 'bg-gradient-to-r from-[#FFE8E6] via-[#F98B80] to-[#F26457]';

            const subtitle =
              state.endReason === 'checkmate'
                ? iWon
                  ? `Checkmate. You beat ${opponentName} in ${fullMovesPlayed} ${fullMovesPlayed === 1 ? 'move' : 'moves'}.`
                  : `Checkmate. ${opponentName} won in ${fullMovesPlayed} ${fullMovesPlayed === 1 ? 'move' : 'moves'}.`
                : isDraw
                  ? `${winInfo?.reason ? `Draw ${winInfo.reason}` : 'Game ended in a draw'} after ${fullMovesPlayed} ${fullMovesPlayed === 1 ? 'move' : 'moves'}.`
                  : iWon
                    ? `${winInfo?.reason ?? 'You won'} against ${opponentName} in ${fullMovesPlayed} ${fullMovesPlayed === 1 ? 'move' : 'moves'}.`
                    : `${winInfo?.reason ?? `${opponentName} won`} in ${fullMovesPlayed} ${fullMovesPlayed === 1 ? 'move' : 'moves'}.`;

            const isOngoingSeries =
              Boolean(seriesProgress?.isDraftSeries) &&
              !seriesWinner &&
              Boolean(onNextSeriesGame);
            const nextSeriesGameId = seriesProgress
              ? lastGameWinner === 'draw'
                ? seriesProgress.selectedGames[seriesProgress.currentGameIndex]
                : seriesProgress.selectedGames[seriesProgress.currentGameIndex + 1]
              : undefined;
            const nextSeriesName = nextSeriesGameId ? GAME_METADATA[nextSeriesGameId].name : 'Next Game';

            const myInitial = 'Y';
            const oppInitial = (opponentName?.trim()[0] ?? 'A').toUpperCase();
            const liveBoardChess = new Chess(state.fen);
            const liveBoardMatrix = liveBoardChess.board();
            const liveCheckedSq = (() => {
              if (!liveBoardChess.inCheck()) return null;
              const tc = liveBoardChess.turn();
              for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                  const p = liveBoardMatrix[r][c];
                  if (p && p.type === 'k' && p.color === tc) {
                    return `${files[c]}${8 - r}`;
                  }
                }
              }
              return null;
            })();
            const myHasVoted = rematchVotes.includes(yourRole);

            const confettiPieces =
              iWon && !reducedMotion
                ? Array.from({ length: 34 }, (_, idx) => {
                    const leftPct = (idx * 29 + 7) % 98;
                    const delay = ((idx * 17) % 24) * 0.08;
                    const dur = 2.4 + (idx % 5) * 0.35;
                    const colors = ['#32E6C5', '#E8A838', '#F3F6F5', '#38BDF8', '#F26457'];
                    return {
                      leftPct,
                      delay,
                      dur,
                      color: colors[idx % colors.length],
                      w: idx % 3 === 0 ? 7 : 5,
                      h: idx % 2 === 0 ? 12 : 8,
                    };
                  })
                : [];

            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`Chess match result: ${headline}`}
                className="fixed inset-0 z-[90] bg-[#070B0A]/96 backdrop-blur-md text-[#F3F6F5] font-inter overflow-y-auto flex flex-col justify-between"
                style={{
                  backgroundImage: iWon
                    ? 'radial-gradient(circle at 72% 48%, rgba(50, 230, 197, 0.16), transparent 52%), radial-gradient(circle at 22% 35%, rgba(50, 230, 197, 0.07), transparent 45%)'
                    : isDraw
                      ? 'radial-gradient(circle at 72% 48%, rgba(232, 168, 56, 0.14), transparent 52%)'
                      : 'radial-gradient(circle at 72% 48%, rgba(242, 100, 87, 0.14), transparent 52%)',
                }}
              >
                {/* Confetti Rain */}
                {confettiPieces.length > 0 && (
                  <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
                    {confettiPieces.map((c, idx) => (
                      <span
                        key={idx}
                        className="animate-rps-confetti absolute -top-4 rounded-[2px] opacity-85"
                        style={
                          {
                            left: `${c.leftPct}%`,
                            width: `${c.w}px`,
                            height: `${c.h}px`,
                            backgroundColor: c.color,
                            '--cd': `${c.dur}s`,
                            '--cdel': `${c.delay}s`,
                          } as React.CSSProperties
                        }
                      />
                    ))}
                  </div>
                )}

                <div className="relative z-10 w-full max-w-[1280px] mx-auto px-6 sm:px-10 py-6 sm:py-8 flex-1 flex flex-col justify-center gap-8">
                  {/* Top-Left Wordmark */}
                  <div className="font-grotesk text-xl font-black tracking-tight">
                    <span className="text-[#F5A623]">Two</span>
                    <span className="text-[#32E6C5]">Rivals</span>
                  </div>

                  {/* Main Split Content */}
                  <div className="grid grid-cols-1 lg:grid-cols-[1.02fr_1fr] items-center gap-10 lg:gap-14">
                    {/* LEFT SUMMARY COLUMN */}
                    <div className="space-y-6">
                      <div>
                        <span className="inline-flex items-center px-3.5 py-1 rounded-full bg-[#102320] border border-[#246E61] text-xs font-bold text-[#32E6C5]">
                          {timeControlLabel}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {iWon && (
                          <CheckmateDrawSvg className="w-12 h-12 mb-1" color="#32E6C5" />
                        )}
                        <h1
                          className={`font-grotesk text-6xl sm:text-7xl lg:text-[84px] font-black leading-[0.95] tracking-tight bg-clip-text text-transparent ${headlineClass}`}
                        >
                          {headline}
                        </h1>
                        <p className="text-sm sm:text-base text-[#9AA6A3] font-medium">
                          {subtitle}
                        </p>
                      </div>

                      {/* Scoreboard Row */}
                      <div className="flex items-center gap-3.5 pt-1">
                        <div className="inline-flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-lg bg-[#32E6C5] text-[#071311] font-black text-sm flex items-center justify-center shadow-sm">
                            {myInitial}
                          </span>
                          <span className="text-sm font-bold text-[#DCE5E2]">You</span>
                        </div>

                        <div className="px-2 text-2xl sm:text-3xl font-black font-mono tabular-nums tracking-wider text-[#F3F6F5]">
                          {displayYourScore} <span className="text-[#8C9895] mx-0.5">-</span> {displayOppScore}
                        </div>

                        <div className="inline-flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-lg bg-[#A57A39] text-[#0F0B04] font-black text-sm flex items-center justify-center shadow-sm">
                            {oppInitial}
                          </span>
                          <span className="text-sm font-semibold text-[#8C9895]">{opponentName}</span>
                        </div>
                      </div>

                      {/* 3-Column Match Metrics */}
                      <div className="grid grid-cols-3 gap-4 border-y border-white/10 py-5 max-w-md">
                        <div>
                          <div className="font-mono text-2xl sm:text-3xl font-black text-[#F3F6F5] tabular-nums">
                            <OdometerNumber value={fullMovesPlayed} />
                          </div>
                          <div className="text-[11px] text-[#8C9895] mt-0.5">
                            moves played
                          </div>
                        </div>
                        <div>
                          <div className="font-mono text-2xl sm:text-3xl font-black text-[#F3F6F5] tabular-nums">
                            {formatClock(myClockMs)}
                          </div>
                          <div className="text-[11px] text-[#8C9895] mt-0.5">
                            left on your clock
                          </div>
                        </div>
                        <div>
                          <div
                            className={`font-mono text-2xl sm:text-3xl font-black tabular-nums ${
                              myAdv > 0
                                ? 'text-[#32E6C5]'
                                : oppAdv > 0
                                  ? 'text-[#F26457]'
                                  : 'text-[#F3F6F5]'
                            }`}
                          >
                            {matSigned}
                          </div>
                          <div className="text-[11px] text-[#8C9895] mt-0.5">{matLabel}</div>
                        </div>
                      </div>

                      {/* Primary Action Buttons */}
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        {isOngoingSeries ? (
                          <button
                            type="button"
                            onClick={onNextSeriesGame}
                            className="h-11 px-6 rounded-xl bg-[#32E6C5] hover:bg-[#4FF0D4] text-[#071411] font-extrabold text-sm shadow-[0_0_24px_rgba(50,230,197,0.45)] transition-all cursor-pointer"
                          >
                            {lastGameWinner === 'draw'
                              ? `Replay ${nextSeriesName}`
                              : `Next Game: ${nextSeriesName} →`}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setDismissedEndModal(true);
                              onMove({ action: 'restart', playerColor: myColor === 'w' ? 'b' : 'w' });
                            }}
                            disabled={!isBotMatch && myHasVoted}
                            title={!isBotMatch && myHasVoted ? `Waiting for ${opponentName} to accept rematch` : undefined}
                            className="h-11 px-7 rounded-xl bg-[#32E6C5] hover:bg-[#4FF0D4] disabled:opacity-60 text-[#071411] font-extrabold text-sm shadow-[0_0_24px_rgba(50,230,197,0.45)] transition-all cursor-pointer disabled:cursor-not-allowed"
                          >
                            {isBotMatch
                              ? 'Rematch'
                              : myHasVoted
                                ? `Waiting (${rematchVotes.length}/2)`
                                : 'Rematch'}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setDismissedEndModal(true);
                            setShowEvalBar(true);
                            if (moves.length > 0) setViewPly(moves.length);
                          }}
                          className="h-11 px-6 rounded-xl bg-[#121817] hover:bg-[#1B2422] border border-white/15 text-[#F3F6F5] font-semibold text-sm transition-colors cursor-pointer"
                        >
                          Review board
                        </button>

                        {onLeave && (
                          <button
                            type="button"
                            onClick={onLeave}
                            className="h-11 px-6 rounded-xl bg-[#121817] hover:bg-[#1B2422] border border-white/15 text-[#DCE5E2] font-semibold text-sm transition-colors cursor-pointer"
                          >
                            New game
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            const pgnMoves = movePairs
                              .map((p) => `${p.num}. ${p.white ?? ''}${p.black ? ` ${p.black}` : ''}`)
                              .join(' ');
                            const pgn = `[Event "TwoRivals ${timeControlLabel}"]\n[Result "${
                              isDraw
                                ? '1/2-1/2'
                                : iWon
                                  ? myColor === 'w'
                                    ? '1-0'
                                    : '0-1'
                                  : myColor === 'w'
                                    ? '0-1'
                                    : '1-0'
                            }"]\n\n${pgnMoves}`;
                            navigator.clipboard?.writeText(pgn);
                            setCopiedPgn(true);
                            setTimeout(() => setCopiedPgn(false), 2000);
                          }}
                          className="h-11 px-3.5 rounded-xl bg-transparent hover:bg-white/[0.05] border border-white/10 text-[#8C9895] hover:text-[#F3F6F5] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          {copiedPgn ? (
                            <Check className="w-3.5 h-3.5 text-[#32E6C5]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedPgn ? 'Copied PGN' : 'Copy PGN'}</span>
                        </button>
                      </div>
                    </div>

                    {/* RIGHT FINAL BOARD SNAPSHOT */}
                    <div className="flex flex-col items-center gap-3.5">
                      <div className="w-full max-w-[440px] aspect-square rounded-2xl p-2 bg-[#101615] ring-1 ring-white/15 shadow-[0_28px_80px_rgba(0,0,0,0.75)]">
                        <div className="w-full h-full rounded-xl overflow-hidden grid grid-cols-8 grid-rows-8">
                          {rowIndices.map((r) =>
                            colIndices.map((c) => {
                              const sq = `${files[c]}${8 - r}`;
                              const isLightSq = (r + c) % 2 === 0;
                              const piece = liveBoardMatrix[r][c];
                              const pieceCode = piece
                                ? `${piece.color}${piece.type.toUpperCase()}`
                                : null;
                              const isLastFrom = state.lastMove?.from === sq;
                              const isLastTo = state.lastMove?.to === sq;
                              const isChecked = liveCheckedSq === sq;
                              return (
                                <div
                                  key={sq}
                                  className="relative flex items-center justify-center"
                                  style={{
                                    backgroundColor: isLightSq ? theme.lightHex : theme.darkHex,
                                  }}
                                >
                                  {isLastTo && !isChecked && (
                                    <div
                                      className={`absolute inset-0 ${
                                        iWon
                                          ? 'bg-[#32E6C5]/75'
                                          : 'bg-[#D9C64F]/55'
                                      }`}
                                    />
                                  )}
                                  {isLastFrom && (
                                    <div className="absolute inset-0 bg-[#D9C64F]/45" />
                                  )}
                                  {isChecked && (
                                    <div
                                      className="absolute inset-0 bg-[#F26457]/80"
                                      style={{
                                        boxShadow: 'inset 0 0 14px rgba(255, 60, 48, 0.95)',
                                      }}
                                    />
                                  )}
                                  {pieceCode && (
                                    <div
                                      className={`relative z-10 w-[82%] h-[82%] ${
                                        isChecked && liveBoardChess.isCheckmate()
                                          ? '-rotate-12'
                                          : ''
                                      }`}
                                    >
                                      <ChessPieceSvg code={pieceCode} pieceSet={pieceSet} />
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>

                      {/* Compact Final Move Notation Strip */}
                      {movePairs.length > 0 && (
                        <div className="max-w-[440px] w-full flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-mono text-[#8C9895]">
                          {movePairs.slice(-5).map((p, idx, arr) => {
                            const isLastPair = idx === arr.length - 1;
                            const lastIsBlack = Boolean(p.black);
                            return (
                              <span key={p.num} className="inline-flex items-center gap-1">
                                <span
                                  className={
                                    isLastPair && !lastIsBlack
                                      ? 'text-[#32E6C5] font-bold'
                                      : 'text-[#C6D1CE]'
                                  }
                                >
                                  {p.num}.{p.white}
                                </span>
                                {p.black && (
                                  <span
                                    className={
                                      isLastPair
                                        ? 'text-[#32E6C5] font-bold'
                                        : 'text-[#9AA6A3]'
                                    }
                                  >
                                    {p.black}
                                  </span>
                                )}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })(),
          document.body
        )}
    </div>
  );
}
