import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { GAME_METADATA, PlayerRole, SeriesProgress, SeriesScores } from '@tworivals/shared';
import {
  FlaskConical,
  HelpCircle,
  MessageSquare,
  Send,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { sound } from '../../lib/sound';
import { soundEngine } from '../../lib/soundEngine';
import type { ChatMessage } from '../RivalChatDock';

type TicTacToeVariant = 'classic' | 'fading';

export interface TicTacToeRoundRecord {
  round: number;
  winner: PlayerRole | 'draw';
  variant: TicTacToeVariant;
}

export interface TicTacToePublicState {
  board: (PlayerRole | null)[];
  turn: PlayerRole;
  xPlayer?: PlayerRole;
  subRound: number;
  variant?: TicTacToeVariant;
  pendingVariant?: TicTacToeVariant | null;
  moveOrder?: { A: number[]; B: number[] };
  moveHistory?: { index: number; player: PlayerRole; mark: 'X' | 'O' }[];
  roundHistory?: TicTacToeRoundRecord[];
  lastMove?: number | null;
  winner?: PlayerRole | null;
  winLine?: number[] | null;
  winReason?: string | null;
}

interface Props {
  state: TicTacToePublicState;
  yourRole: PlayerRole;
  opponentName?: string;
  seriesScores?: SeriesScores;
  seriesProgress?: SeriesProgress | null;
  seriesWinner?: PlayerRole | null;
  lastGameWinner?: PlayerRole | 'draw' | null;
  turnSecLeft?: number | null;
  turnDeadlineMs?: number | null;
  opponentStatus?: { status: 'active' | 'reconnecting' | 'left'; graceSec?: number };
  isBot?: boolean;
  muted?: boolean;
  onToggleMute?: () => void;
  showRules?: boolean;
  onToggleRules?: () => void;
  onDismissRules?: () => void;
  tutorialSteps?: [string, string, string];
  testControlsOpen?: boolean;
  onToggleTestControls?: () => void;
  onSimOutcome?: (outcome: 'win' | 'loss' | 'draw') => void;
  floatingYouBubble?: { key: number; text: string } | null;
  floatingRivalBubble?: { key: number; text: string } | null;
  messages?: ChatMessage[];
  chatMuted?: boolean;
  onToggleChatMute?: () => void;
  onSendChat?: (text: string) => void;
  onSendEmote?: (label: string) => void;
  quickEmotes?: { id: string; label: string }[];
  emoteCooldown?: boolean;
  onNextSeriesGame?: () => void;
  onLeave: () => void;
  confirmLeave?: boolean;
  onRevealComplete?: () => void;
  onMove: (
    m:
      | { index: number }
      | { action: 'restart'; variant?: TicTacToeVariant }
      | { action: 'set_variant'; variant: TicTacToeVariant },
  ) => void;
}

const TURN_TOTAL_SECONDS = 25;
const RING_CIRCUMFERENCE = 113.1; // 2 * pi * 18

function getWinLineCoords(line: number[] | null | undefined) {
  if (!line || line.length !== 3) return null;
  const first = line[0];
  const last = line[2];
  const r1 = Math.floor(first / 3);
  const c1 = first % 3;
  const r2 = Math.floor(last / 3);
  const c2 = last % 3;
  return {
    x1: ((c1 + 0.5) / 3) * 100,
    y1: ((r1 + 0.5) / 3) * 100,
    x2: ((c2 + 0.5) / 3) * 100,
    y2: ((r2 + 0.5) / 3) * 100,
  };
}

function getWinFlavor(line: number[] | null | undefined, mark: 'X' | 'O', fallback?: string | null): string {
  if (!line || line.length !== 3) return fallback ?? `Three ${mark} in a row`;
  const [a, b, c] = line;
  if (Math.floor(a / 3) === Math.floor(b / 3) && Math.floor(b / 3) === Math.floor(c / 3)) {
    return `Three ${mark} in a row`;
  }
  if (a % 3 === b % 3 && b % 3 === c % 3) {
    return `Three ${mark} in a column`;
  }
  return `Three ${mark} on the diagonal`;
}

function MarkSvg({
  mark,
  className = 'w-12 h-12',
  animate = false,
}: {
  mark: 'X' | 'O';
  className?: string;
  animate?: boolean;
}) {
  if (mark === 'X') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
        <line
          x1="15"
          y1="15"
          x2="49"
          y2="49"
          pathLength={1}
          stroke="currentColor"
          strokeWidth="9.5"
          strokeLinecap="round"
          className={animate ? 'animate-ttt-stroke-1' : undefined}
        />
        <line
          x1="49"
          y1="15"
          x2="15"
          y2="49"
          pathLength={1}
          stroke="currentColor"
          strokeWidth="9.5"
          strokeLinecap="round"
          className={animate ? 'animate-ttt-stroke-2' : undefined}
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <circle
        cx="32"
        cy="32"
        r="18"
        pathLength={1}
        stroke="currentColor"
        strokeWidth="9.5"
        strokeLinecap="round"
        transform="rotate(-90 32 32)"
        className={animate ? 'animate-ttt-stroke-o' : undefined}
      />
    </svg>
  );
}

export function TicTacToeBoard({
  state,
  yourRole,
  opponentName = 'AtlasBot',
  seriesScores,
  seriesProgress,
  seriesWinner,
  lastGameWinner,
  turnSecLeft,
  opponentStatus,
  isBot = false,
  muted = false,
  onToggleMute,
  showRules = false,
  onToggleRules,
  onDismissRules,
  tutorialSteps = [
    'Place X or O on the 3×3 grid before the turn clock ends.',
    'Classic draws replay cleanly with X alternating.',
    'Try Fading Marks (max 3 per side) so no game ties!',
  ],
  testControlsOpen = false,
  onToggleTestControls,
  onSimOutcome,
  floatingYouBubble,
  floatingRivalBubble,
  messages = [],
  chatMuted = false,
  onToggleChatMute,
  onSendChat,
  onSendEmote,
  quickEmotes = [],
  emoteCooldown = false,
  onNextSeriesGame,
  onLeave,
  confirmLeave = false,
  onRevealComplete,
  onMove,
}: Props) {
  const reducedMotion = Boolean(useReducedMotion());
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const xPlayer: PlayerRole = state.xPlayer ?? 'A';
  const variant: TicTacToeVariant = state.variant ?? 'classic';
  const isBotMatch = isBot || opponentName === 'AtlasBot';

  // Variant toggle applies from the NEXT round (never interrupts current round)
  const [nextRoundVariant, setNextRoundVariant] = useState<TicTacToeVariant>(
    state.pendingVariant ?? variant,
  );
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const prevWinnerRef = useRef<typeof state.winner>(state.winner);
  const revealFiredRef = useRef<boolean>(false);
  const revealTimerRef = useRef<number | null>(null);
  const onRevealCompleteRef = useRef(onRevealComplete);
  onRevealCompleteRef.current = onRevealComplete;

  // Quick Chat Drawer state
  const [chatOpen, setChatOpen] = useState<boolean>(false);
  const [draftText, setDraftText] = useState<string>('');
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const seenMsgCountRef = useRef<number>(messages.length);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Keep local nextRoundVariant synced when server starts a new round
  useEffect(() => {
    setNextRoundVariant(state.pendingVariant ?? variant);
  }, [state.subRound, state.pendingVariant, variant]);

  useEffect(() => {
    if (messages.length > seenMsgCountRef.current) {
      if (!chatOpen && !chatMuted) {
        const added = messages.slice(seenMsgCountRef.current).filter((m) => m.sender === 'rival').length;
        if (added > 0) setUnreadCount((c) => c + added);
      }
      seenMsgCountRef.current = messages.length;
    }
    if (chatOpen) {
      setUnreadCount(0);
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, chatOpen, chatMuted]);

  // Sound + series reveal notification after win line draws
  useEffect(() => {
    if (state.winner && state.winner !== prevWinnerRef.current) {
      if (state.winner === yourRole) sound.win();
      else sound.lose();

      revealFiredRef.current = false;
      if (revealTimerRef.current !== null) window.clearTimeout(revealTimerRef.current);
      const delay = reducedMotion ? 900 : 1900;
      revealTimerRef.current = window.setTimeout(() => {
        revealTimerRef.current = null;
        if (!revealFiredRef.current) {
          revealFiredRef.current = true;
          onRevealCompleteRef.current?.();
        }
      }, delay);
    }
    if (!state.winner) {
      revealFiredRef.current = false;
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }
    }
    prevWinnerRef.current = state.winner;
  }, [state.winner, yourRole, reducedMotion]);

  useEffect(() => {
    return () => {
      if (revealTimerRef.current !== null) window.clearTimeout(revealTimerRef.current);
    };
  }, []);

  const isMyTurn = state.turn === yourRole && !state.winner;
  const myMark: 'X' | 'O' = yourRole === xPlayer ? 'X' : 'O';
  const oppMark: 'X' | 'O' = oppRole === xPlayer ? 'X' : 'O';
  const myMarks = state.board.filter((c) => c === yourRole).length;
  const oppMarks = state.board.filter((c) => c === oppRole).length;

  const myFadingIdx =
    variant === 'fading' && (state.moveOrder?.[yourRole]?.length ?? 0) >= 3
      ? state.moveOrder![yourRole][0]
      : null;
  const oppFadingIdx =
    variant === 'fading' && (state.moveOrder?.[oppRole]?.length ?? 0) >= 3
      ? state.moveOrder![oppRole][0]
      : null;

  const svgWinLine = useMemo(() => getWinLineCoords(state.winLine), [state.winLine]);
  const winnerMark: 'X' | 'O' = state.winner
    ? state.winner === xPlayer
      ? 'X'
      : 'O'
    : myMark;
  const winFlavor = useMemo(
    () => getWinFlavor(state.winLine, winnerMark, state.winReason),
    [state.winLine, winnerMark, state.winReason],
  );

  // Place mark with guard
  const placeCell = useCallback(
    (index: number) => {
      if (!isMyTurn || state.board[index] !== null) return;
      sound.click();
      onMove({ index });
    },
    [isMyTurn, state.board, onMove],
  );

  // Global keys 1-9 place marks as numbered on cells; arrow keys move focus inside grid; Esc closes rules
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'Escape' && showRules) {
        onDismissRules?.();
        return;
      }
      if (e.key >= '1' && e.key <= '9' && isMyTurn) {
        const target = Number(e.key) - 1;
        if (state.board[target] === null) {
          e.preventDefault();
          placeCell(target);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMyTurn, state.board, showRules, onDismissRules, placeCell]);

  const handleGridArrowKeys = (e: React.KeyboardEvent) => {
    const idx = Array.from(gridRef.current?.querySelectorAll('button') ?? []).indexOf(
      document.activeElement as HTMLButtonElement,
    );
    if (idx === -1) return;
    let next = idx;
    if (e.key === 'ArrowRight') next = (idx + 1) % 9;
    else if (e.key === 'ArrowLeft') next = (idx + 8) % 9;
    else if (e.key === 'ArrowDown') next = (idx + 3) % 9;
    else if (e.key === 'ArrowUp') next = (idx + 6) % 9;
    else return;
    e.preventDefault();
    (gridRef.current?.querySelectorAll('button')[next] as HTMLButtonElement | undefined)?.focus();
  };

  // Round history (newest first)
  const roundHistoryNewestFirst = useMemo(() => {
    const list = state.roundHistory ?? [];
    if (list.length > 0) {
      return [...list].reverse().map((entry, idx, arr) => ({
        key: `${entry.round}-${arr.length - idx}`,
        round: entry.round,
        variant: entry.variant,
        outcome: (entry.winner === 'draw' ? 'draw' : entry.winner === yourRole ? 'win' : 'loss') as
          | 'win'
          | 'loss'
          | 'draw',
      }));
    }
    if (state.winner) {
      return [
        {
          key: `cur-${state.subRound}`,
          round: state.subRound,
          variant,
          outcome: (state.winner === yourRole ? 'win' : 'loss') as 'win' | 'loss',
        },
      ];
    }
    return [];
  }, [state.roundHistory, state.winner, state.subRound, variant, yourRole]);

  // Scores in header: live series scores from GameArena if available, else win count from roundHistory
  const myHeaderScore = seriesScores
    ? seriesScores[yourRole]
    : roundHistoryNewestFirst.filter((r) => r.outcome === 'win').length;
  const oppHeaderScore = seriesScores
    ? seriesScores[oppRole]
    : roundHistoryNewestFirst.filter((r) => r.outcome === 'loss').length;

  // Timer geometry
  const secDisplay = turnSecLeft ?? TURN_TOTAL_SECONDS;
  const ringOffset =
    RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, secDisplay / TURN_TOTAL_SECONDS)));
  const urgentRed = !state.winner && secDisplay <= 5;

  // Draft Series vs Next Round button
  const isDraftSeries = Boolean(seriesProgress?.isDraftSeries);
  const nextSeriesIdx = seriesProgress ? seriesProgress.currentGameIndex + 1 : -1;
  const nextSeriesGameId =
    seriesProgress && nextSeriesIdx >= 0 && nextSeriesIdx < seriesProgress.selectedGames.length
      ? seriesProgress.selectedGames[nextSeriesIdx]
      : null;
  const nextSeriesGameName = nextSeriesGameId
    ? GAME_METADATA[nextSeriesGameId]?.name ?? 'Next Game'
    : 'Continue';

  const handleVariantClick = (v: TicTacToeVariant) => {
    setNextRoundVariant(v);
    sound.tick();
    // Queue for next round cleanly on server in bot matches so even draw auto-replays switch
    if (isBotMatch && !state.winner) {
      onMove({ action: 'set_variant', variant: v });
    }
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftText.trim();
    if (!clean || !onSendChat) return;
    onSendChat(clean);
    setDraftText('');
  };

  // Tone styling for banner & active panels
  const bannerIsYou = state.winner ? state.winner === yourRole : isMyTurn;
  const bannerToneClass = state.winner
    ? state.winner === yourRole
      ? 'bg-gradient-to-r from-[#0A1E1B] via-[#10302A] to-[#0A1E1B] border-y border-[#32E6C5]/70'
      : 'bg-gradient-to-r from-[#1A150B] via-[#2B200E] to-[#1A150B] border-y border-[#E8A838]/70'
    : isMyTurn
      ? urgentRed
        ? 'bg-gradient-to-r from-[#1D0F0E] via-[#2D1412] to-[#1D0F0E] border-y border-[#F26457]/70'
        : 'bg-gradient-to-r from-[#0B1C19] via-[#0F2A25] to-[#0B1C19] border-y border-[#32E6C5]/65'
      : 'bg-gradient-to-r from-[#17130B] via-[#241B0D] to-[#17130B] border-y border-[#E8A838]/55';

  const myPanelActive = state.winner ? state.winner === yourRole : isMyTurn;
  const oppPanelActive = state.winner ? state.winner === oppRole : !isMyTurn;

  return (
    <div className="relative w-full min-h-[100dvh] min-[900px]:h-[100dvh] min-[900px]:overflow-hidden overflow-x-hidden pb-[env(safe-area-inset-bottom)] flex flex-col justify-between bg-[#090D0C] text-[#F3F6F5] select-none">
      {/* Background dot-grid + ambient teal/amber glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          backgroundImage: 'radial-gradient(rgba(243, 246, 245, 0.045) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-24 -left-24 w-[400px] h-[400px] rounded-full bg-[#32E6C5]/[0.07] blur-[110px] z-0"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-24 -right-24 w-[400px] h-[400px] rounded-full bg-[#E8A838]/[0.07] blur-[110px] z-0"
      />

      {/* 1. HEADER WITH CENTERED SCORE */}
      <header className="relative z-20 w-full flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 pt-3 pb-2">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#0F2321] border border-[#2DD4BF]/40 text-sm sm:text-lg font-black tracking-tight text-white">
          <span className="w-2 h-2 rounded-full bg-[#2DD4BF]" aria-hidden="true" />
          <span>Tic-Tac-Toe{variant === 'fading' ? ' · Fading' : ''}</span>
        </div>

        <div className="relative order-last min-[900px]:order-none w-full min-[900px]:w-auto flex items-center justify-center font-grotesk">
          <div className="inline-flex items-center gap-3 text-lg sm:text-xl font-black tracking-tight tabular-nums">
            <span className="text-[#32E6C5] inline-flex items-center gap-1.5">
              <span>YOU</span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={`ttt-you-${myHeaderScore}`}
                  initial={reducedMotion ? false : { y: 10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={reducedMotion ? undefined : { y: -10, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                >
                  {myHeaderScore}
                </motion.span>
              </AnimatePresence>
            </span>

            <span className="text-[11px] font-mono font-bold uppercase tracking-[0.16em] text-[#8C9895]">
              VS
            </span>

            <span className="text-[#E8A838] inline-flex items-center gap-1.5">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={`ttt-opp-${oppHeaderScore}`}
                  initial={reducedMotion ? false : { y: 10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={reducedMotion ? undefined : { y: -10, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                >
                  {oppHeaderScore}
                </motion.span>
              </AnimatePresence>
              <span>{opponentName.toUpperCase()}</span>
            </span>
          </div>

          <AnimatePresence>
            {floatingYouBubble && (
              <motion.div
                key={floatingYouBubble.key}
                initial={{ opacity: 0, y: 6, scale: 0.78 }}
                animate={{ opacity: 1, y: 28, scale: 1 }}
                exit={{ opacity: 0, y: 38, scale: 0.9 }}
                className="pointer-events-none absolute left-0 top-0 z-30 px-2.5 py-1 rounded-full bg-[#102320]/95 border border-[#32E6C5]/75 text-[11px] font-bold text-[#32E6C5] shadow-lg whitespace-nowrap"
              >
                {floatingYouBubble.text}
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence>
            {floatingRivalBubble && (
              <motion.div
                key={floatingRivalBubble.key}
                initial={{ opacity: 0, y: 6, scale: 0.78 }}
                animate={{ opacity: 1, y: 28, scale: 1 }}
                exit={{ opacity: 0, y: 38, scale: 0.9 }}
                className="pointer-events-none absolute right-0 top-0 z-30 max-w-[220px] truncate px-3 py-1 rounded-full bg-[#241D11]/95 border border-[#E8A838]/75 text-[11px] font-semibold text-[#F3F6F5] shadow-lg"
              >
                <span className="text-[#E8A838] font-bold mr-1">{opponentName}:</span>
                {floatingRivalBubble.text}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {onToggleTestControls && (
            <button
              type="button"
              onClick={onToggleTestControls}
              className={`h-8 px-3 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                testControlsOpen
                  ? 'bg-[#241C0E] border-[#E8A838] text-[#E8A838]'
                  : 'bg-[#131817] border-[#252D2B] text-[#8C9895] hover:text-[#F3F6F5]'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Test Controls</span>
            </button>
          )}
          {onToggleRules && (
            <button
              type="button"
              onClick={onToggleRules}
              className={`h-8 px-3 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                showRules
                  ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                  : 'bg-[#131817] border-[#252D2B] text-[#8C9895] hover:text-[#F3F6F5]'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>? Rules</span>
            </button>
          )}
          {onToggleMute && (
            <button
              type="button"
              onClick={onToggleMute}
              className="h-8 px-3 rounded-full border border-[#252D2B] bg-[#131817] hover:border-[#3A4743] text-xs font-semibold text-[#8C9895] hover:text-[#F3F6F5] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{muted ? 'Muted' : 'Sound'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLeave}
            className={`h-8 px-3.5 rounded-full border text-xs font-bold transition-colors cursor-pointer ${
              confirmLeave
                ? 'bg-[#251312] border-[#F26457] text-[#F26457]'
                : 'bg-[#1B1810] border-[#E8A838]/40 text-[#E8A838] hover:border-[#E8A838]'
            }`}
          >
            {confirmLeave ? 'Leave?' : 'Exit'}
          </button>
        </div>
      </header>

      {/* Optional Dev Test Controls & Reconnect Alert */}
      {isBot && testControlsOpen && isDraftSeries && !state.winner && onSimOutcome && (
        <div className="relative z-20 mx-4 sm:mx-6 mb-1 rounded-[10px] bg-[#141918] border border-[#E8A838]/50 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-[#E8A838] flex items-center gap-1.5">
            <FlaskConical className="w-3.5 h-3.5" /> Test Controls (Dev Helper)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSimOutcome('win')}
              className="px-3 py-1 rounded-[8px] bg-[#102320] hover:bg-[#193832] border border-[#32E6C5] text-[#32E6C5] font-bold cursor-pointer"
            >
              Sim Win
            </button>
            <button
              type="button"
              onClick={() => onSimOutcome('loss')}
              className="px-3 py-1 rounded-[8px] bg-[#251312] hover:bg-[#381B1A] border border-[#F26457] text-[#F26457] font-bold cursor-pointer"
            >
              Sim Loss
            </button>
            <button
              type="button"
              onClick={() => onSimOutcome('draw')}
              className="px-3 py-1 rounded-[8px] bg-[#241C0E] hover:bg-[#382B16] border border-[#E8A838] text-[#E8A838] font-bold cursor-pointer"
            >
              Sim Draw
            </button>
          </div>
        </div>
      )}

      {opponentStatus?.status === 'reconnecting' && (
        <div
          role="alert"
          className="relative z-20 mx-4 sm:mx-6 mb-1 rounded-[10px] bg-[#241C0E] border border-[#E8A838]/60 px-4 py-1.5 text-xs font-semibold text-[#E8A838] flex items-center justify-center gap-2"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>
            {opponentName} disconnected, {opponentStatus.graceSec ?? 3}s to return…
          </span>
        </div>
      )}

      {/* 2. EDGE-TO-EDGE FULL-WIDTH TURN BANNER WITH COUNTDOWN */}
      <div
        className={`relative z-10 w-full px-4 sm:px-6 py-2 flex items-center justify-center gap-4 ${bannerToneClass}`}
      >
        <div className="sr-only" aria-live="polite">
          {state.winner
            ? `${state.winner === yourRole ? 'You win.' : `${opponentName} wins.`} ${winFlavor}`
            : isMyTurn
              ? `Your turn. Place your ${myMark}`
              : `${opponentName} is thinking`}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <span
            className={`font-grotesk text-xl sm:text-2xl font-black uppercase tracking-wide ${
              state.winner
                ? state.winner === yourRole
                  ? 'text-[#32E6C5]'
                  : 'text-[#E8A838]'
                : urgentRed
                  ? 'text-[#F26457]'
                  : bannerIsYou
                    ? 'text-[#32E6C5]'
                    : 'text-[#E8A838]'
            }`}
          >
            {state.winner
              ? state.winner === yourRole
                ? 'YOU WIN!'
                : `${opponentName.toUpperCase()} WINS`
              : isMyTurn
                ? `YOUR TURN · PLACE YOUR ${myMark}`
                : `${opponentName.toUpperCase()}'S TURN · PLACING ${oppMark}`}
          </span>

          <span className="font-mono text-xs text-[#A8B3B0]">
            {state.winner
              ? `${winFlavor} · Round ${state.subRound}`
              : `Round ${state.subRound}${variant === 'fading' ? ' · Fading (3 max)' : ''}`}
          </span>

          {!state.winner && (
            <div
              className={`relative w-10 h-10 flex items-center justify-center shrink-0 ${
                urgentRed && !reducedMotion ? 'animate-pulse' : ''
              }`}
              aria-label={`${secDisplay} seconds remaining`}
            >
              <svg viewBox="0 0 44 44" className="w-10 h-10 -rotate-90">
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke="#1E2523"
                  strokeWidth="3.5"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke={urgentRed ? '#F26457' : isMyTurn ? '#32E6C5' : '#E8A838'}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={ringOffset}
                  style={{ transition: 'stroke-dashoffset 0.35s linear, stroke 0.2s ease' }}
                />
              </svg>
              <span
                className={`absolute font-mono text-xs font-extrabold tabular-nums ${
                  urgentRed ? 'text-[#F26457]' : 'text-[#F3F6F5]'
                }`}
              >
                {secDisplay}s
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 3. MAIN 3-COLUMN ARENA (Under 900px: Board first, Panels stacked below) */}
      <main className="relative z-10 w-full flex-1 min-h-0 px-4 sm:px-6 py-3 grid grid-cols-1 min-[900px]:grid-cols-[minmax(250px,1fr)_auto_minmax(250px,1fr)] gap-4 items-stretch">
        {/* LEFT PANEL: MY PANEL (order-2 on mobile so board is first!) */}
        <section
          className={`order-2 min-[900px]:order-1 rounded-[18px] border p-5 flex flex-col justify-between gap-4 transition-all duration-200 ${
            myPanelActive
              ? 'bg-gradient-to-b from-[#0E2622] to-[#0B1413] border-[#32E6C5] shadow-[0_0_40px_-14px_rgba(50,230,197,0.48)]'
              : 'bg-[#101514] border-[#222A28]'
          }`}
        >
          <div className="flex flex-col items-center justify-center flex-1 gap-2 py-2">
            <div className="inline-flex items-center gap-2 font-grotesk font-extrabold text-sm tracking-wider uppercase text-[#32E6C5]">
              <span className="w-2 h-2 rounded-full bg-[#32E6C5]" />
              <span>YOU</span>
            </div>

            <div className="text-[#32E6C5] my-1">
              <MarkSvg mark={myMark} className="w-16 h-16 sm:w-20 sm:h-20" />
            </div>

            <span className="font-mono text-xs text-[#9AA6A3] tabular-nums">
              {myMarks} placed
            </span>

            {state.winner === yourRole && (
              <span className="mt-1 px-3 py-0.5 rounded-md bg-[#32E6C5] text-[#081311] font-mono text-[11px] font-black uppercase tracking-wider">
                WINNER
              </span>
            )}
          </div>

          <div className="space-y-3 pt-3 border-t border-[#222A28]/80">
            <div className="space-y-1.5">
              <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8C9895]">
                VARIANT (NEW ROUND)
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(['classic', 'fading'] as TicTacToeVariant[]).map((v) => {
                  const selected = nextRoundVariant === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => handleVariantClick(v)}
                      className={`h-9 rounded-[10px] border text-xs font-bold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#102824] border-[#32E6C5] text-[#32E6C5]'
                          : 'bg-[#141918] border-[#242C2A] text-[#8C9895] hover:text-[#F3F6F5]'
                      }`}
                    >
                      {v === 'classic' ? 'Classic' : 'Fading (3 max)'}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] leading-snug text-[#8C9895]">
                {nextRoundVariant !== variant && !state.winner
                  ? `Will switch to ${
                      nextRoundVariant === 'fading' ? 'Fading (3 max)' : 'Classic'
                    } starting next round.`
                  : variant === 'fading'
                    ? 'Max 3 marks per player — oldest blinks before vanishing!'
                    : 'Draws auto-replay, with X and first turn alternating each round.'}
              </p>
            </div>

            {state.winner && (
              isDraftSeries && !seriesWinner && onNextSeriesGame ? (
                <button
                  type="button"
                  onClick={onNextSeriesGame}
                  className={`w-full h-11 rounded-[12px] font-grotesk font-black text-sm uppercase tracking-wide transition-colors cursor-pointer ${
                    state.winner === yourRole
                      ? 'bg-[#32E6C5] hover:bg-[#49ebd0] text-[#081311]'
                      : 'bg-[#E8A838] hover:bg-[#F2B74B] text-[#140F06]'
                  }`}
                >
                  {lastGameWinner === 'draw'
                    ? `REPLAY: ${nextSeriesGameName.toUpperCase()} →`
                    : `NEXT GAME: ${nextSeriesGameName.toUpperCase()} →`}
                </button>
              ) : isDraftSeries && seriesWinner && onRevealComplete ? (
                <button
                  type="button"
                  onClick={() => {
                    revealFiredRef.current = true;
                    onRevealComplete();
                  }}
                  className="w-full h-11 rounded-[12px] bg-[#32E6C5] hover:bg-[#49ebd0] text-[#081311] font-grotesk font-black text-sm uppercase tracking-wide transition-colors cursor-pointer"
                >
                  VIEW SERIES RESULT →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onMove({ action: 'restart', variant: nextRoundVariant })
                  }
                  className={`w-full h-11 rounded-[12px] font-grotesk font-black text-sm uppercase tracking-wide transition-colors cursor-pointer ${
                    state.winner === yourRole
                      ? 'bg-[#32E6C5] hover:bg-[#49ebd0] text-[#081311]'
                      : 'bg-[#E8A838] hover:bg-[#F2B74B] text-[#140F06]'
                  }`}
                >
                  NEXT ROUND →
                </button>
              )
            )}
          </div>
        </section>

        {/* CENTER COLUMN: LARGE SQUARE BOARD (order-1 on < 900px!) */}
        <section className="order-1 min-[900px]:order-2 flex items-center justify-center min-h-0">
          <div
            className="relative w-full max-w-[min(92vw,430px)] min-[900px]:w-[min(460px,calc(100dvh-235px))] min-[900px]:max-w-none aspect-square"
            onMouseLeave={() => setHoveredIdx(null)}
          >
            {/* Sweeping Win Line Overlay */}
            {state.winner && svgWinLine && (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full z-20"
              >
                <line
                  x1={svgWinLine.x1}
                  y1={svgWinLine.y1}
                  x2={svgWinLine.x2}
                  y2={svgWinLine.y2}
                  stroke={state.winner === yourRole ? '#32E6C5' : '#E8A838'}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  className={!reducedMotion ? 'animate-svg-line-draw' : undefined}
                />
              </svg>
            )}

            <div
              ref={gridRef}
              onKeyDown={handleGridArrowKeys}
              role="grid"
              aria-label="Tic-Tac-Toe 3 by 3 board"
              className="grid grid-cols-3 grid-rows-3 gap-2.5 sm:gap-3 w-full h-full"
            >
              {state.board.map((cell, i) => {
                const isWinCell = Boolean(state.winLine?.includes(i));
                const isDimmed = Boolean(state.winner && cell && !isWinCell);
                const isMine = cell === yourRole;
                const cellMark: 'X' | 'O' | null = cell
                  ? cell === xPlayer
                    ? 'X'
                    : 'O'
                  : null;
                const isLastMove = !state.winner && state.lastMove === i;
                const isGhost = cell === null && isMyTurn && hoveredIdx === i;
                const isFading =
                  !state.winner &&
                  variant === 'fading' &&
                  (i === myFadingIdx || i === oppFadingIdx);

                return (
                  <button
                    key={i}
                    type="button"
                    disabled={!isMyTurn || cell !== null}
                    onMouseEnter={() => setHoveredIdx(i)}
                    onFocus={() => setHoveredIdx(i)}
                    onBlur={() => setHoveredIdx((prev) => (prev === i ? null : prev))}
                    onClick={() => placeCell(i)}
                    aria-label={`Cell ${i + 1}${
                      cell
                        ? `, ${isMine ? 'You' : opponentName} (${cellMark})`
                        : ', empty'
                    }${isFading ? ', fading next' : ''}`}
                    className={`relative rounded-[14px] border flex flex-col items-center justify-center disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#32E6C5] transition-all duration-150 ${
                      isWinCell
                        ? state.winner === yourRole
                          ? 'bg-[#0F2722] border-[#32E6C5] shadow-[0_0_24px_-6px_rgba(50,230,197,0.65)]'
                          : 'bg-[#261E0E] border-[#E8A838] shadow-[0_0_24px_-6px_rgba(232,168,56,0.65)]'
                        : isGhost
                          ? 'bg-[#102622]/75 border-[#32E6C5] shadow-[0_0_24px_-8px_rgba(50,230,197,0.5)] cursor-pointer'
                          : isFading
                            ? 'bg-[#121615] border-dashed border-[#E8A838]/75'
                            : isLastMove
                              ? 'bg-[#121817] border-[#3B4744]'
                              : cell === null && isMyTurn
                                ? 'bg-[#111615] border-[#222A28] hover:border-[#32E6C5]/60 cursor-pointer'
                                : 'bg-[#111615] border-[#222A28]'
                    } ${isDimmed ? 'opacity-35' : ''}`}
                  >
                    {/* Key number 1-9 */}
                    <span
                      className={`absolute top-2 left-2.5 font-mono text-[11px] font-semibold ${
                        isGhost
                          ? 'text-[#32E6C5]'
                          : isWinCell
                            ? state.winner === yourRole
                              ? 'text-[#32E6C5]'
                              : 'text-[#E8A838]'
                            : 'text-[#6A7572]'
                      }`}
                    >
                      {i + 1}
                    </span>

                    {cell && cellMark ? (
                      <div
                        className={`${
                          isMine ? 'text-[#32E6C5]' : 'text-[#E8A838]'
                        } ${isFading ? (reducedMotion ? 'opacity-55' : 'animate-ttt-blink') : ''}`}
                      >
                        <MarkSvg
                          key={`placed-${state.subRound}-${i}-${cell}`}
                          mark={cellMark}
                          animate={!reducedMotion}
                          className="w-12 h-12 sm:w-16 sm:h-16 min-[900px]:w-[68px] min-[900px]:h-[68px]"
                        />
                      </div>
                    ) : isGhost ? (
                      <div className="flex flex-col items-center justify-center gap-1 pointer-events-none">
                        <div className="text-[#32E6C5]/40">
                          <MarkSvg
                            mark={myMark}
                            animate={false}
                            className="w-11 h-11 sm:w-14 sm:h-14"
                          />
                        </div>
                        <span className="font-mono text-[10px] font-semibold text-[#32E6C5]/90">
                          click to place
                        </span>
                      </div>
                    ) : null}

                    {isFading && (
                      <span className="absolute bottom-1.5 font-mono text-[9px] font-extrabold uppercase tracking-wider text-[#E8A838]">
                        Fading
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* RIGHT PANEL: ATLASBOT PANEL (order-3 on both mobile & desktop) */}
        <section
          className={`order-3 rounded-[18px] border p-5 flex flex-col justify-between gap-4 transition-all duration-200 ${
            oppPanelActive
              ? 'bg-gradient-to-b from-[#231B0E] to-[#12100B] border-[#E8A838] shadow-[0_0_40px_-14px_rgba(232,168,56,0.45)]'
              : 'bg-[#101514] border-[#222A28]'
          }`}
        >
          <div className="flex flex-col items-center justify-center flex-1 gap-2 py-2">
            <div className="inline-flex items-center gap-2 font-grotesk font-extrabold text-sm tracking-wider uppercase text-[#E8A838]">
              <span className="w-2 h-2 rounded-full bg-[#E8A838]" />
              <span>{opponentName.toUpperCase()}</span>
            </div>

            <div className="text-[#E8A838] my-1">
              <MarkSvg mark={oppMark} className="w-16 h-16 sm:w-20 sm:h-20" />
            </div>

            <span className="font-mono text-xs text-[#9AA6A3] tabular-nums">
              {oppMarks} placed
            </span>

            {state.winner === oppRole ? (
              <span className="mt-1 px-3 py-0.5 rounded-md bg-[#E8A838] text-[#140F06] font-mono text-[11px] font-black uppercase tracking-wider">
                WINNER
              </span>
            ) : !state.winner ? (
              <span className="font-mono text-[11px] text-[#8C9895]">
                {isMyTurn ? 'waiting for your move' : 'thinking…'}
              </span>
            ) : null}
          </div>

          {/* HISTORY PANEL */}
          <div className="space-y-2 pt-3 border-t border-[#222A28]/80">
            <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8C9895]">
              HISTORY
            </span>

            <div className="rounded-[12px] bg-[#141918]/85 border border-[#232B29] p-2.5 flex flex-col gap-2">
              {roundHistoryNewestFirst.length === 0 ? (
                <div className="py-3 text-center text-xs text-[#8C9895]">
                  No rounds finished yet
                </div>
              ) : (
                <div className="max-h-[120px] overflow-y-auto space-y-1.5 pr-0.5">
                  {roundHistoryNewestFirst.map((item) => {
                    const label =
                      item.outcome === 'win'
                        ? 'WIN'
                        : item.outcome === 'loss'
                          ? 'LOSE'
                          : 'DRAW';
                    const colorClass =
                      item.outcome === 'win'
                        ? 'text-[#32E6C5]'
                        : item.outcome === 'loss'
                          ? 'text-[#F26457]'
                          : 'text-[#8C9895]';

                    return (
                      <div
                        key={item.key}
                        className="rounded-[8px] bg-[#181F1D] border border-[#252E2B] px-3 py-1.5 flex items-center justify-between text-xs"
                      >
                        <span className="text-[#DCE5E2]">
                          Round {item.round}
                          {item.variant === 'fading' ? ' · Fading' : ''}
                        </span>
                        <span className={`font-mono font-extrabold text-[11px] ${colorClass}`}>
                          {label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-center gap-3 pt-1 text-[10px] font-mono text-[#8C9895]">
                <span className="inline-flex items-center gap-1 text-[#32E6C5]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#32E6C5]" />
                  Win
                </span>
                <span className="inline-flex items-center gap-1 text-[#F26457]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F26457]" />
                  Lose
                </span>
                <span className="inline-flex items-center gap-1 text-[#8C9895]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8C9895]" />
                  Draw
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 4. QUICK CHAT BAR ALONG BOTTOM */}
      <footer className="relative z-20 w-full flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 pb-3 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {quickEmotes.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={emoteCooldown}
              onClick={() => onSendEmote?.(item.label)}
              className="h-8 px-3 rounded-full bg-[#131817] hover:bg-[#1A211F] disabled:opacity-45 border border-[#252D2B] hover:border-[#32E6C5]/55 text-xs font-semibold text-[#F3F6F5] transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            setChatOpen((v) => !v);
            setUnreadCount(0);
          }}
          className={`h-8 px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            chatOpen
              ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
              : 'bg-[#131817] border-[#252D2B] hover:border-[#3A4744] text-[#F3F6F5]'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Rival Chat</span>
          <span className="text-[10px] opacity-80">{chatOpen ? 'v' : '^'}</span>
          {unreadCount > 0 && !chatOpen && (
            <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-[#32E6C5] text-[#0B1210] text-[10px] font-black tabular-nums">
              {unreadCount}
            </span>
          )}
        </button>

        {/* Upward Rival Chat Drawer */}
        <AnimatePresence>
          {chatOpen && (
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: 10, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              className="fixed bottom-14 right-4 sm:right-6 z-50 w-[min(360px,calc(100vw-2rem))] bg-[#141918] border border-[#252D2B] rounded-[16px] p-3.5 shadow-2xl flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#32E6C5]" />
                  <span className="font-grotesk text-xs font-extrabold uppercase tracking-wider text-[#F3F6F5]">
                    Chat vs {opponentName}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {onToggleChatMute && (
                    <button
                      type="button"
                      onClick={onToggleChatMute}
                      aria-label={chatMuted ? 'Unmute chat' : 'Mute chat'}
                      className={`w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer ${
                        chatMuted
                          ? 'bg-[#251312] border-[#F26457]/60 text-[#F26457]'
                          : 'bg-[#101413] border-[#222A28] text-[#8C9895] hover:text-[#F3F6F5]'
                      }`}
                    >
                      {chatMuted ? (
                        <VolumeX className="w-3.5 h-3.5" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setChatOpen(false)}
                    aria-label="Close chat"
                    className="w-7 h-7 rounded-lg bg-[#101413] border border-[#222A28] text-[#8C9895] hover:text-[#F3F6F5] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="h-40 overflow-y-auto rounded-[12px] bg-[#101413] border border-[#222A28] p-2.5 space-y-1.5 text-xs">
                {messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-[#8C9895] text-[11px]">
                    Say glhf or drop a quick reaction to your rival.
                  </div>
                ) : (
                  messages.map((msg) => {
                    if (msg.sender === 'system') {
                      return (
                        <div key={msg.id} className="text-[11px] text-[#8C9895] italic px-1">
                          • {msg.text}
                        </div>
                      );
                    }
                    const isYou = msg.sender === 'you';
                    return (
                      <div key={msg.id} className="leading-relaxed px-1 break-words">
                        <span
                          className={`font-bold mr-1.5 ${
                            isYou ? 'text-[#32E6C5]' : 'text-[#E8A838]'
                          }`}
                        >
                          {isYou ? 'You' : msg.senderName}:
                        </span>
                        <span className="text-[#F3F6F5]">{msg.text}</span>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={handleChatSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={160}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder={chatMuted ? 'Chat muted...' : 'Message rival...'}
                  className="flex-1 h-9 px-3 rounded-[10px] bg-[#101413] border border-[#222A28] focus:border-[#32E6C5] focus:outline-none text-xs text-[#F3F6F5] placeholder:text-[#8C9895]"
                />
                <button
                  type="submit"
                  disabled={!draftText.trim()}
                  aria-label="Send message"
                  className="h-9 px-3 rounded-[10px] bg-[#32E6C5] hover:bg-[#49ebd0] disabled:opacity-40 text-[#0B1210] font-bold text-xs flex items-center justify-center cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </footer>

      {/* ? RULES MODAL */}
      <AnimatePresence>
        {showRules && (
          <motion.div
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            onClick={() => onDismissRules?.()}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-[18px] bg-[#141918] border border-[#246E61] p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-grotesk text-lg font-extrabold text-[#32E6C5]">
                  How Tic-Tac-Toe works
                </h2>
                <button
                  type="button"
                  onClick={() => onDismissRules?.()}
                  aria-label="Close rules"
                  className="w-7 h-7 rounded-lg bg-[#101413] border border-[#222A28] text-[#8C9895] hover:text-[#F3F6F5] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                {tutorialSteps.map((stepText, idx) => (
                  <div
                    key={idx}
                    className="rounded-[10px] bg-[#101413] border border-[#222A28] px-3 py-2.5 flex items-start gap-2.5"
                  >
                    <span className="w-5 h-5 rounded-full bg-[#102320] border border-[#246E61] text-[#32E6C5] text-[11px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="text-[#F3F6F5] leading-relaxed">{stepText}</span>
                  </div>
                ))}
                <div className="rounded-[10px] bg-[#101413] border border-[#222A28] px-3 py-2 text-[11px] text-[#8C9895] font-mono">
                  Shortcuts: Keys [1–9] place mark · Arrow keys navigate
                </div>
              </div>

              <button
                type="button"
                onClick={() => onDismissRules?.()}
                className="w-full h-10 rounded-[10px] bg-[#32E6C5] hover:bg-[#49ebd0] text-[#0B1210] font-bold text-sm cursor-pointer transition-colors"
              >
                Got it
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
