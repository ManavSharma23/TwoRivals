import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  GAME_METADATA,
  isValidWordleWord,
  PlayerRole,
  ReactionId,
  SeriesProgress,
  SeriesScores,
} from '@tworivals/shared';
import {
  Check,
  Copy,
  Delete,
  Eye,
  HelpCircle,
  Lightbulb,
  MessageSquare,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { sound } from '../../lib/sound';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { useGameUi } from './GameShell';
import type { ChatMessage } from '../RivalChatDock';

type TileState = 'correct' | 'present' | 'absent';
type Difficulty = 'easy' | 'medium' | 'hard';
type EndReason = 'solved' | 'most_greens' | 'fewest_guesses' | 'earliest_best_row' | 'draw';

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
];

const KEY_PRIORITY: Record<TileState, number> = {
  absent: 1,
  present: 2,
  correct: 3,
};

const END_REASON_TEXT: Record<EndReason, string> = {
  solved: 'First to solve the secret word!',
  most_greens: 'Won on most mint letters locked',
  fewest_guesses: 'Won on fewest guesses used',
  earliest_best_row: 'Won on earliest best row',
  draw: 'Deadlock — both players tied',
};

const DEFAULT_QUICK_EMOTES = [
  { id: 'gg', label: 'GG' },
  { id: 'nice', label: 'Nice!' },
  { id: 'close', label: 'Close!' },
  { id: 'wow', label: 'Wow!' },
  { id: 'fire', label: '🔥' },
  { id: 'eyes', label: '👀' },
];

function formatTime(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function countUniqueGreens(evalRows: TileState[][]): number {
  const locked = new Set<number>();
  for (const row of evalRows) {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === 'correct') locked.add(i);
    }
  }
  return locked.size;
}

export function WordleRaceBoard({
  state,
  yourRole = 'A',
  opponentName = 'AtlasBot',
  seriesScores,
  seriesProgress,
  seriesWinner = null,
  lastGameWinner = null,
  isBot = false,
  muted = false,
  onToggleMute,
  showRules = false,
  onToggleRules,
  onDismissRules,
  tutorialSteps,
  floatingYouBubble = null,
  floatingRivalBubble = null,
  messages = [],
  chatMuted = false,
  onToggleChatMute,
  onSendChat,
  onSendEmote,
  quickEmotes = DEFAULT_QUICK_EMOTES,
  emoteCooldown = false,
  onReaction,
  onNextSeriesGame,
  onLeave,
  onRevealComplete,
  onMove,
}: {
  state: {
    myGuesses: { word: string; evals: TileState[] }[];
    oppEvals: TileState[][];
    myHint?: { index: number; letter: string } | null;
    clockStarted?: boolean;
    matchDeadlineMs?: number;
    difficulty?: Difficulty;
    winner?: PlayerRole | 'draw' | null;
    endReason?: EndReason;
    targetWord?: string;
  };
  yourRole?: PlayerRole;
  opponentName?: string;
  seriesScores?: SeriesScores;
  seriesProgress?: SeriesProgress | null;
  seriesWinner?: PlayerRole | null;
  lastGameWinner?: PlayerRole | 'draw' | null;
  isBot?: boolean;
  muted?: boolean;
  onToggleMute?: () => void;
  showRules?: boolean;
  onToggleRules?: () => void;
  onDismissRules?: () => void;
  tutorialSteps?: [string, string, string];
  floatingYouBubble?: { key: number; text: string } | null;
  floatingRivalBubble?: { key: number; text: string } | null;
  messages?: ChatMessage[];
  chatMuted?: boolean;
  onToggleChatMute?: () => void;
  onSendChat?: (text: string) => void;
  onSendEmote?: (label: string) => void;
  quickEmotes?: { id: string; label: string }[];
  emoteCooldown?: boolean;
  onReaction?: (r: ReactionId) => void;
  onNextSeriesGame?: () => void;
  onLeave?: () => void;
  onRevealComplete?: () => void;
  onMove: (
    m:
      | { word: string }
      | { action: 'restart' | 'timeout' | 'hint' | 'start_clock'; difficulty?: Difficulty }
  ) => void;
}) {
  const isBotMatch = isBot || opponentName === 'AtlasBot';
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const difficulty: Difficulty = state.difficulty ?? 'medium';

  const { highContrast, rematchVotes = [] } = useGameUi();
  const [currentGuess, setCurrentGuess] = useState('');
  const [shakeMsg, setShakeMsg] = useState<string | null>(null);
  const [reviewingBoard, setReviewingBoard] = useState(false);
  const [hardMode, setHardMode] = useState(false);
  const [localRulesOpen, setLocalRulesOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [seenMsgCount, setSeenMsgCount] = useState(0);
  const [copiedGrid, setCopiedGrid] = useState(false);

  const [localColorBlind, setLocalColorBlind] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tworivals:wordle_cb') === '1';
    } catch {
      return false;
    }
  });
  const colorBlind = Boolean(highContrast || localColorBlind);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [announcement, setAnnouncement] = useState('');

  const timeoutSentRef = useRef<number | null>(null);
  const prevGuessCountRef = useRef(state.myGuesses.length);
  const prevOppCountRef = useRef(state.oppEvals.length);
  const lastOppActivityAtRef = useRef<number>(Date.now());
  const lastLowTickSecRef = useRef<number | null>(null);
  const [flippingRowIdx, setFlippingRowIdx] = useState<number | null>(null);

  const isSolvedRowIdx = state.myGuesses.findIndex((g) => g.evals.every((e) => e === 'correct'));
  const isSolved = isSolvedRowIdx !== -1;
  const oppSolvedRowIdx = state.oppEvals.findIndex((row) => row.every((e) => e === 'correct'));
  const oppSolved = oppSolvedRowIdx !== -1;
  const canType = !state.winner && !oppSolved && !isSolved && state.myGuesses.length < 6;
  const clockRunning = Boolean(state.matchDeadlineMs);

  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    let reason = state.endReason ? END_REASON_TEXT[state.endReason] : 'Match complete';
    if (state.winner === yourRole && isSolved) {
      const n = isSolvedRowIdx + 1;
      reason = `Solved in ${n}/6`;
    } else if (state.winner !== 'draw' && state.winner !== yourRole && oppSolved) {
      reason = `${opponentName} solved in ${oppSolvedRowIdx + 1}/6`;
    }
    return { winner: state.winner, reason };
  }, [
    state.winner,
    state.endReason,
    yourRole,
    isSolved,
    isSolvedRowIdx,
    oppSolved,
    oppSolvedRowIdx,
    opponentName,
  ]);

  const { isRevealing, isResult, reducedMotion, skip } = useRevealThenResult(winInfo, 1800, {
    onResult: onRevealComplete,
  });

  useEffect(() => {
    if (!state.winner) setReviewingBoard(false);
  }, [state.winner]);

  useEffect(() => {
    try {
      localStorage.setItem('tworivals:wordle_cb', localColorBlind ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [localColorBlind]);

  useEffect(() => {
    if (state.myGuesses.length === 0 && state.oppEvals.length === 0) {
      setCurrentGuess('');
      setShakeMsg(null);
      setFlippingRowIdx(null);
      timeoutSentRef.current = null;
      lastOppActivityAtRef.current = Date.now();
      lastLowTickSecRef.current = null;
    }
  }, [state.myGuesses.length, state.oppEvals.length]);

  useEffect(() => {
    if (chatOpen) setSeenMsgCount(messages.length);
  }, [chatOpen, messages.length]);

  const unreadChatCount = Math.max(0, messages.length - seenMsgCount);

  useEffect(() => {
    setNowMs(Date.now());
    if (!state.matchDeadlineMs || state.winner || !clockRunning) return;
    const id = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (state.matchDeadlineMs) {
        const remSec = Math.ceil(Math.max(0, state.matchDeadlineMs - now) / 1000);
        if (remSec > 0 && remSec <= 10 && lastLowTickSecRef.current !== remSec) {
          lastLowTickSecRef.current = remSec;
          sound.lowTimeTick();
        }
        if (
          now >= state.matchDeadlineMs &&
          (timeoutSentRef.current === null || now - timeoutSentRef.current >= 1000)
        ) {
          timeoutSentRef.current = now;
          onMove({ action: 'timeout' });
        }
      }
    }, 250);
    return () => clearInterval(id);
  }, [state.matchDeadlineMs, state.winner, clockRunning, onMove]);

  useEffect(() => {
    if (state.myGuesses.length > prevGuessCountRef.current) {
      const newRowIdx = state.myGuesses.length - 1;
      const last = state.myGuesses[newRowIdx];
      setFlippingRowIdx(newRowIdx);
      last.evals.forEach((ev, colIdx) => {
        window.setTimeout(() => {
          sound.wordleTile(ev, colIdx);
        }, colIdx * 95);
      });
      const solved = last.evals.every((e) => e === 'correct');
      if (solved) {
        window.setTimeout(() => sound.win(), 480);
        setAnnouncement(`Solved in ${state.myGuesses.length} guesses! ${last.word}`);
      } else {
        const greens = last.evals.filter((e) => e === 'correct').length;
        const yellows = last.evals.filter((e) => e === 'present').length;
        setAnnouncement(`${last.word}: ${greens} correct, ${yellows} misplaced.`);
      }
    }
    prevGuessCountRef.current = state.myGuesses.length;
  }, [state.myGuesses]);

  useEffect(() => {
    if (state.oppEvals.length > prevOppCountRef.current) {
      lastOppActivityAtRef.current = Date.now();
      const last = state.oppEvals[state.oppEvals.length - 1];
      if (last.every((e) => e === 'correct')) {
        sound.lose();
        setAnnouncement(`${opponentName} solved the word!`);
      }
    }
    prevOppCountRef.current = state.oppEvals.length;
  }, [state.oppEvals, opponentName]);

  const triggerShake = useCallback((msg: string) => {
    setShakeMsg(msg);
    sound.missSound();
    window.setTimeout(() => setShakeMsg((prev) => (prev === msg ? null : prev)), 1500);
  }, []);

  const submitGuess = useCallback(() => {
    if (!canType) return;
    if (currentGuess.length < 5) {
      triggerShake('Not enough letters');
      return;
    }
    if (!isValidWordleWord(currentGuess)) {
      triggerShake('Not in word list');
      return;
    }
    if (hardMode && state.myGuesses.length > 0) {
      for (const prev of state.myGuesses) {
        for (let i = 0; i < 5; i++) {
          if (prev.evals[i] === 'correct' && currentGuess[i] !== prev.word[i]) {
            triggerShake(`Hard mode: ${prev.word[i]} must stay at spot ${i + 1}`);
            return;
          }
          if (prev.evals[i] === 'present' && !currentGuess.includes(prev.word[i])) {
            triggerShake(`Hard mode: must include ${prev.word[i]}`);
            return;
          }
        }
      }
    }
    onMove({ word: currentGuess });
    setCurrentGuess('');
  }, [canType, currentGuess, hardMode, state.myGuesses, onMove, triggerShake]);

  const handleKeyInput = useCallback(
    (key: string) => {
      if (!canType) return;
      if (key === 'ENTER') {
        submitGuess();
      } else if (key === 'BACK') {
        setCurrentGuess((prev) => prev.slice(0, -1));
      } else if (/^[A-Z]$/.test(key) && currentGuess.length < 5) {
        sound.tick();
        setCurrentGuess((prev) => prev + key);
      }
    },
    [canType, currentGuess.length, submitGuess]
  );

  useEffect(() => {
    if (!canType) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        handleKeyInput('ENTER');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleKeyInput('BACK');
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        handleKeyInput(e.key.toUpperCase());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canType, handleKeyInput]);

  const keyStates = useMemo(() => {
    const map: Record<string, TileState> = {};
    for (const g of state.myGuesses) {
      for (let i = 0; i < 5; i++) {
        const ch = g.word[i];
        const ev = g.evals[i];
        if (!ch || !ev) continue;
        const cur = map[ch];
        if (!cur || KEY_PRIORITY[ev] > KEY_PRIORITY[cur]) {
          map[ch] = ev;
        }
      }
    }
    return map;
  }, [state.myGuesses]);

  const myUniqueGreens = useMemo(
    () => countUniqueGreens(state.myGuesses.map((g) => g.evals)),
    [state.myGuesses]
  );
  const oppUniqueGreens = useMemo(() => countUniqueGreens(state.oppEvals), [state.oppEvals]);

  const leader: 'you' | 'opp' | 'tied' = state.winner
    ? state.winner === yourRole
      ? 'you'
      : state.winner === oppRole
        ? 'opp'
        : 'tied'
    : myUniqueGreens > oppUniqueGreens
      ? 'you'
      : oppUniqueGreens > myUniqueGreens
        ? 'opp'
        : 'tied';

  const correctClass = colorBlind
    ? 'bg-[#EA580C] border-[#EA580C] text-[#0B1210]'
    : 'bg-[#32E6C5] border-[#32E6C5] text-[#0B1210]';
  const presentClass = colorBlind
    ? 'bg-[#2563EB] border-[#2563EB] text-[#F3F6F5]'
    : 'bg-[#E8A838] border-[#E8A838] text-[#0B1210]';
  const miniCorrectClass = colorBlind ? 'bg-[#EA580C]' : 'bg-[#32E6C5]';
  const miniPresentClass = colorBlind ? 'bg-[#2563EB]' : 'bg-[#E8A838]';

  const elapsedSinceOpp = nowMs - lastOppActivityAtRef.current;
  const oppTypingThreshold =
    state.oppEvals.length === 0 || difficulty === 'hard'
      ? 1200
      : difficulty === 'medium'
        ? 2500
        : 4200;
  const oppIsTyping =
    isBotMatch && !state.winner && !oppSolved && state.oppEvals.length < 6 && elapsedSinceOpp >= oppTypingThreshold;

  const oppStatusText = oppSolved
    ? `Solved in ${oppSolvedRowIdx + 1}`
    : state.oppEvals.length >= 6
      ? 'Out of guesses'
      : oppIsTyping
        ? `Typing guess #${state.oppEvals.length + 1}...`
        : state.oppEvals.length === 0
          ? 'Scanning words...'
          : `${oppUniqueGreens}/5 locked · guessing`;

  const remainingMs =
    !clockRunning
      ? 120_000
      : state.matchDeadlineMs
        ? Math.max(0, state.matchDeadlineMs - nowMs)
        : 120_000;
  const timerPct = Math.min(100, (remainingMs / 120_000) * 100);
  const lowTime = clockRunning && remainingMs < 20_000 && !state.winner;

  const displayMyScore = seriesScores?.[yourRole] ?? 0;
  const displayOppScore = seriesScores?.[oppRole] ?? 0;
  const currentGuessDisplay = Math.min(6, state.myGuesses.length + (canType ? 1 : 0));

  const rulesVisible = Boolean(showRules || localRulesOpen);
  const toggleRules = () => {
    if (onToggleRules) {
      onToggleRules();
    } else {
      setLocalRulesOpen((v) => !v);
    }
  };
  const closeRules = () => {
    setLocalRulesOpen(false);
    onDismissRules?.();
  };

  const handleCopyEmojiResult = () => {
    const cEmoji = colorBlind ? '🟧' : '🟩';
    const pEmoji = colorBlind ? '🟦' : '🟨';
    const scoreStr = isSolved ? `${isSolvedRowIdx + 1}/6` : 'X/6';
    const rows = state.myGuesses
      .map((g) =>
        g.evals.map((e) => (e === 'correct' ? cEmoji : e === 'present' ? pEmoji : '⬛')).join('')
      )
      .join('\n');
    const summary = `TwoRivals Wordle Race ${scoreStr}\n${rows}`;
    navigator.clipboard?.writeText(summary);
    setCopiedGrid(true);
    window.setTimeout(() => setCopiedGrid(false), 2000);
  };

  const showFullEndOverlay = Boolean(isResult && winInfo && !reviewingBoard);
  const difficultyLabel = difficulty.charAt(0).toUpperCase() + difficulty.slice(1);

  return (
    <div
      className="min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden overflow-x-hidden pb-[env(safe-area-inset-bottom)] w-full bg-[#0A0E0D] text-[#F3F6F5] font-inter flex flex-col relative transition-all duration-500"
      style={{
        backgroundImage:
          leader === 'you'
            ? 'radial-gradient(circle at 26% 42%, rgba(50, 230, 197, 0.12), transparent 55%), radial-gradient(circle at 80% 60%, rgba(50, 230, 197, 0.04), transparent 50%)'
            : leader === 'opp'
              ? 'radial-gradient(circle at 78% 42%, rgba(232, 168, 56, 0.12), transparent 55%), radial-gradient(circle at 25% 60%, rgba(232, 168, 56, 0.04), transparent 50%)'
              : 'radial-gradient(circle at 30% 45%, rgba(50, 230, 197, 0.05), transparent 50%), radial-gradient(circle at 76% 45%, rgba(232, 168, 56, 0.05), transparent 50%)',
      }}
    >
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {/* TOP HEADER BAR */}
      <header className="shrink-0 max-w-[1160px] mx-auto w-full px-3 sm:px-6 max-lg:h-auto max-lg:py-2.5 max-lg:flex-wrap lg:h-14 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Brand + Mode + Series Score + Floating Speech */}
        <div className="relative flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onLeave}
            className="font-grotesk text-lg sm:text-xl font-black tracking-tight cursor-pointer shrink-0"
          >
            <span className="text-[#F5A623]">Two</span>
            <span className="text-[#32E6C5]">Rivals</span>
          </button>

          <span className="inline-flex items-center px-3 py-1 rounded-xl bg-[#102518] border border-[#4ADE80]/40 text-sm sm:text-lg font-black tracking-tight text-white shrink-0">
            Wordle Race
          </span>

          <div className="relative inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#131917] border border-white/10 text-xs font-semibold tabular-nums shrink-0">
            <span className="text-[#DCE5E2]">
              You <span className="font-extrabold text-[#32E6C5]">{displayMyScore}</span>
            </span>
            <span className="text-[#8C9895]">–</span>
            <span className="text-[#DCE5E2]">
              <span className="font-extrabold text-[#E8A838]">{displayOppScore}</span>{' '}
              <span className="hidden xs:inline">{opponentName}</span>
            </span>

            <AnimatePresence>
              {floatingYouBubble && (
                <motion.div
                  key={floatingYouBubble.key}
                  initial={{ opacity: 0, y: 6, scale: 0.72 }}
                  animate={{ opacity: 1, y: -32, scale: 1 }}
                  exit={{ opacity: 0, y: -44, scale: 0.9 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  className="pointer-events-none absolute left-0 top-0 z-30 px-2.5 py-1 rounded-full bg-[#102320]/95 backdrop-blur-md border border-[#32E6C5]/75 text-[11px] font-bold text-[#32E6C5] shadow-lg whitespace-nowrap"
                >
                  {floatingYouBubble.text}
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {floatingRivalBubble && (
                <motion.div
                  key={floatingRivalBubble.key}
                  initial={{ opacity: 0, y: 6, scale: 0.72 }}
                  animate={{ opacity: 1, y: -34, scale: 1 }}
                  exit={{ opacity: 0, y: -46, scale: 0.9 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                  className="pointer-events-none absolute right-0 top-0 z-30 max-w-[230px] truncate px-3 py-1 rounded-full bg-[#241D11]/95 backdrop-blur-md border border-[#E8A838]/75 text-[11px] font-semibold text-[#F3F6F5] shadow-lg"
                >
                  <span className="text-[#E8A838] font-bold mr-1">{opponentName}:</span>
                  {floatingRivalBubble.text}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Center: Guess Counter + Live Clock Pill with Draining Progress Bar */}
        <div
          className={`relative overflow-hidden px-4 py-1.5 rounded-full border text-xs sm:text-sm font-bold tabular-nums flex items-center gap-2 transition-colors ${
            lowTime
              ? 'bg-[#261211] border-[#F26457] text-[#F26457] motion-safe:animate-pulse'
              : 'bg-[#101816] border-[#246E61]/70 text-[#F3F6F5]'
          }`}
        >
          <span className="text-[#DCE5E2]">
            Guess {currentGuessDisplay}/6
          </span>
          <span
            className={`font-mono font-extrabold ${
              lowTime ? 'text-[#F26457]' : 'text-[#32E6C5]'
            }`}
          >
            {formatTime(remainingMs)}
          </span>
          {!state.winner && (
            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-white/10">
              <div
                className={`h-full transition-all duration-300 ${
                  lowTime ? 'bg-[#F26457]' : 'bg-[#32E6C5]'
                }`}
                style={{ width: `${timerPct}%` }}
              />
            </div>
          )}
        </div>

        {/* Right Utility Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleRules}
            className="h-9 px-2.5 sm:px-3.5 rounded-xl bg-[#131917] hover:bg-[#1A2220] border border-white/10 text-xs font-semibold text-[#DCE5E2] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5 hidden sm:inline text-[#8C9895]" />
            <span>How to play</span>
          </button>

          <button
            type="button"
            onClick={() => setLocalColorBlind((v) => !v)}
            aria-pressed={colorBlind}
            className={`h-9 px-2.5 sm:px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              colorBlind
                ? 'bg-[#251312] border-[#EA580C] text-[#EA580C]'
                : 'bg-[#131917] hover:bg-[#1A2220] border-white/10 text-[#DCE5E2]'
            }`}
          >
            <Eye className="w-3.5 h-3.5 hidden sm:inline" />
            <span className="hidden md:inline">High contrast</span>
            <span className="md:hidden">HC</span>
          </button>

          {onToggleMute && (
            <button
              type="button"
              onClick={onToggleMute}
              className="h-9 px-2.5 sm:px-3.5 rounded-xl bg-[#131917] hover:bg-[#1A2220] border border-white/10 text-xs font-semibold text-[#DCE5E2] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-3.5 h-3.5 text-[#F26457]" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#32E6C5]" />
              )}
              <span className="hidden sm:inline">{muted ? 'Muted' : 'Sound on'}</span>
            </button>
          )}

          {isBotMatch ? (
            <button
              type="button"
              onClick={() => onMove({ action: 'restart', difficulty })}
              className="h-9 px-3.5 sm:px-4 rounded-xl bg-[#32E6C5] hover:bg-[#49ebd0] text-[#071411] text-xs font-extrabold cursor-pointer transition-colors"
            >
              New race
            </button>
          ) : (
            onLeave && (
              <button
                type="button"
                onClick={onLeave}
                className="h-9 px-3.5 rounded-xl bg-[#131917] hover:bg-[#1A2220] border border-white/10 text-xs font-bold text-[#DCE5E2] cursor-pointer"
              >
                Leave
              </button>
            )
          )}
        </div>
      </header>

      {/* COMPACT HOW TO PLAY BAR */}
      {rulesVisible && (
        <div className="shrink-0 max-w-[1160px] mx-auto w-full px-4 sm:px-6 mb-2">
          <div className="rounded-xl bg-[#101615] border border-[#246E61]/60 px-3 py-1.5 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1">
              {(tutorialSteps ?? [
                'Guess the secret 5-letter word in up to 6 tries.',
                'First to solve wins; on timeout, most mint letters wins.',
                'Reveal 1 letter costs 15s from your 2:00 race clock.',
              ]).map((stepText, idx) => (
                <div
                  key={idx}
                  className="rounded-lg bg-[#141A18] border border-white/[0.06] px-2.5 py-1 flex items-center gap-2"
                >
                  <span className="w-4 h-4 rounded-full bg-[#102320] border border-[#246E61] text-[#32E6C5] text-[10px] font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="text-[#DCE5E2] leading-snug">{stepText}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={closeRules}
              className="px-3 py-1 rounded-lg bg-[#32E6C5] text-[#071411] font-bold text-xs shrink-0 cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* MAIN BALANCED 2-COLUMN WORKSPACE */}
      <main className="flex-1 min-h-0 max-w-[1160px] mx-auto w-full px-4 sm:px-6 pb-4 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-stretch">
        {/* LEFT CARD: 6x5 GUESS BOARD + QWERTY KEYBOARD */}
        <section
          className="min-h-0 rounded-2xl bg-[#101615] border border-white/10 max-lg:py-3 max-lg:px-3 py-4 px-4 sm:px-6 flex flex-col items-center justify-center gap-4 xl:gap-5 relative overflow-y-auto shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 40%, rgba(50, 230, 197, 0.08), transparent 62%)',
          }}
        >
          {isRevealing && (
            <button
              type="button"
              onClick={skip}
              className="absolute top-3 right-3 z-20 px-3 py-1 rounded-full bg-[#141918] border border-white/15 text-[11px] font-bold text-[#DCE5E2] cursor-pointer"
            >
              Skip →
            </button>
          )}

          {/* Status / Error Pill */}
          {(shakeMsg || (oppSolved && !isSolved && state.winner) || (state.winner && reviewingBoard)) && (
            <div className="shrink-0 flex items-center justify-center">
              {shakeMsg ? (
                <div
                  role="alert"
                  className="px-4 py-1 rounded-full bg-[#251312] border border-[#F26457]/70 text-[#F26457] text-xs font-bold shadow-md"
                >
                  {shakeMsg}
                </div>
              ) : oppSolved && !isSolved && state.winner ? (
                <div
                  role="status"
                  className="px-4 py-1 rounded-full bg-[#251312] border border-[#F26457]/60 text-[#F26457] text-xs font-bold"
                >
                  {opponentName} solved it! Board locked.
                </div>
              ) : state.winner && reviewingBoard ? (
                <button
                  type="button"
                  onClick={() => setReviewingBoard(false)}
                  className="px-4 py-1 rounded-full bg-[#32E6C5] text-[#071411] text-xs font-extrabold cursor-pointer"
                >
                  View Result Summary
                </button>
              ) : null}
            </div>
          )}

          {/* 6x5 Wordle Grid */}
          <div
            className={`flex flex-col justify-center gap-2 xl:gap-2.5 ${shakeMsg ? 'animate-card-shake' : ''}`}
            aria-label="Your guess board"
          >
            {Array.from({ length: 6 }).map((_, rowIdx) => {
              const submitted = state.myGuesses[rowIdx];
              const isActiveRow = !state.winner && rowIdx === state.myGuesses.length && canType;

              return (
                <div key={rowIdx} className="flex gap-2 xl:gap-2.5">
                  {Array.from({ length: 5 }).map((__, colIdx) => {
                    if (submitted) {
                      const ch = submitted.word[colIdx] ?? '';
                      const ev = submitted.evals[colIdx];
                      const isWinningRow = isSolved && rowIdx === isSolvedRowIdx;
                      const isFlipping = rowIdx === flippingRowIdx && !isWinningRow;
                      return (
                        <div
                          key={colIdx}
                          aria-label={`Row ${rowIdx + 1}, letter ${colIdx + 1}, ${ch}, ${ev}`}
                          style={{
                            animationDelay: `${colIdx * (isWinningRow ? 90 : 95)}ms`,
                          }}
                          className={`${
                            isWinningRow && !reducedMotion
                              ? 'animate-row-bounce ring-2 ring-[#F3F6F5]/75'
                              : isFlipping && !reducedMotion
                                ? 'animate-tile-flip'
                                : ''
                          } relative w-11 h-11 sm:w-14 sm:h-14 lg:w-16 lg:h-16 xl:w-[72px] xl:h-[72px] rounded-xl border-2 flex items-center justify-center font-grotesk font-black text-xl sm:text-2xl lg:text-3xl uppercase select-none ${
                            ev === 'correct'
                              ? correctClass
                              : ev === 'present'
                                ? presentClass
                                : 'bg-[#171E1C] border-white/15 text-[#9AA6A3]'
                          }`}
                        >
                          {ch}
                          {colorBlind && ev !== 'absent' && (
                            <span className="absolute top-1 right-1.5 text-[10px] font-black leading-none">
                              {ev === 'correct' ? '✓' : '●'}
                            </span>
                          )}
                        </div>
                      );
                    }

                    const activeChar = isActiveRow ? currentGuess[colIdx] ?? '' : '';
                    const hintMatch =
                      isActiveRow && !activeChar && state.myHint?.index === colIdx
                        ? state.myHint.letter
                        : '';
                    const isCursor = isActiveRow && colIdx === currentGuess.length;

                    return (
                      <div
                        key={colIdx}
                        aria-label={`Row ${rowIdx + 1}, letter ${colIdx + 1}, ${activeChar || hintMatch || 'empty'}`}
                        className={`w-11 h-11 sm:w-14 sm:h-14 lg:w-16 lg:h-16 xl:w-[72px] xl:h-[72px] rounded-xl border-2 flex items-center justify-center font-grotesk font-black text-xl sm:text-2xl lg:text-3xl uppercase select-none transition-all duration-150 ${
                          isActiveRow
                            ? activeChar
                              ? 'animate-tile-pop bg-white/[0.06] border-emerald-400/80 text-[#F3F6F5]'
                              : hintMatch
                                ? 'bg-[#E8A838]/[0.08] border-dashed border-[#E8A838]/75 text-[#E8A838]/90'
                                : isCursor
                                  ? 'bg-emerald-400/[0.06] border-emerald-400 shadow-[0_0_16px_rgba(50,230,197,0.22)] text-[#F3F6F5]'
                                  : 'bg-white/[0.04] border-white/20 text-[#9AA6A3]'
                            : 'bg-white/[0.03] border-white/15 text-transparent'
                        }`}
                      >
                        {activeChar || hintMatch}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* Scaled-Up Tactile QWERTY Keyboard */}
          <div className="w-full max-w-[580px] space-y-2 shrink-0" role="group" aria-label="Wordle keyboard">
            {KEYBOARD_ROWS.map((row, rIdx) => (
              <div key={rIdx} className="flex items-center justify-center gap-1.5 sm:gap-2">
                {row.map((k) => {
                  const isAction = k === 'ENTER' || k === 'BACK';
                  const ev = !isAction ? keyStates[k] : undefined;
                  const enterReady = k === 'ENTER' && currentGuess.length === 5 && canType;
                  const disabled = !canType || (k === 'ENTER' && currentGuess.length < 5);

                  return (
                    <button
                      key={k}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleKeyInput(k)}
                      aria-label={k === 'BACK' ? 'Backspace' : k === 'ENTER' ? 'Enter' : k}
                      className={`h-11 sm:h-14 rounded-xl border font-bold text-sm sm:text-base flex items-center justify-center transition-all duration-150 disabled:cursor-default active:translate-y-0.5 ${
                        isAction ? 'px-2.5 sm:px-5 text-xs sm:text-sm' : 'flex-1 max-sm:min-w-0 sm:min-w-[44px] xl:min-w-[52px]'
                      } ${
                        enterReady
                          ? 'bg-[#32E6C5] hover:bg-[#49ebd0] border-[#32E6C5] text-[#071411] font-extrabold cursor-pointer shadow-[0_2px_0_rgba(0,0,0,0.45),0_0_18px_rgba(50,230,197,0.3)]'
                          : k === 'ENTER'
                            ? 'bg-[#171E1C] border-white/10 text-[#8C9895]'
                            : ev === 'correct'
                              ? `${correctClass} cursor-pointer shadow-[0_2px_0_rgba(0,0,0,0.45)]`
                              : ev === 'present'
                                ? `${presentClass} cursor-pointer shadow-[0_2px_0_rgba(0,0,0,0.45)]`
                                : ev === 'absent'
                                  ? 'bg-[#0C100F] border-white/[0.06] text-[#8C9895]/40'
                                  : 'bg-[#1B2322] hover:bg-[#242F2D] border-white/10 text-[#F3F6F5] shadow-[0_2px_0_rgba(0,0,0,0.45)] cursor-pointer'
                      }`}
                    >
                      {k === 'BACK' ? <Delete className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" /> : k === 'ENTER' ? 'ENTER' : k}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </section>

        {/* RIGHT COLUMN: COMPACT RACE RADAR + REACTIONS BAR */}
        <aside className="min-h-0 flex flex-col justify-between gap-4">
          <div className="rounded-2xl bg-[#101615] border border-white/10 p-4 flex flex-col gap-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
            {/* 1. Header + Hard Mode + Single Difficulty Segmented Control */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#8C9895]">
                Race Radar
              </span>
              <button
                type="button"
                onClick={() => setHardMode((v) => !v)}
                aria-pressed={hardMode}
                title="Hard Mode: must reuse revealed greens and yellows"
                className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer ${
                  hardMode
                    ? 'bg-[#102320] border-[#32E6C5]/70 text-[#32E6C5]'
                    : 'bg-white/[0.04] border-white/10 text-[#8C9895] hover:text-[#F3F6F5]'
                }`}
              >
                Hard mode
              </button>
            </div>

            {isBotMatch && (
              <div
                role="group"
                aria-label="Bot difficulty"
                className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/10"
              >
                {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onMove({ action: 'restart', difficulty: d })}
                    className={`h-8 rounded-lg text-xs font-bold capitalize transition-colors cursor-pointer ${
                      difficulty === d
                        ? 'bg-[#102320] border border-[#32E6C5]/60 text-[#32E6C5]'
                        : 'text-[#8C9895] hover:text-[#F3F6F5]'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}

            {/* 2. Reveal 1 Letter Hint Button */}
            <button
              type="button"
              disabled={!canType || Boolean(state.myHint)}
              onClick={() => {
                sound.tick();
                onMove({ action: 'hint' });
              }}
              className="w-full h-10 rounded-xl bg-[#241B0D]/80 hover:bg-[#312512] disabled:opacity-50 border border-[#E8A838]/45 text-xs font-bold text-[#F3C56B] flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-default"
            >
              <Lightbulb className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {state.myHint
                  ? `Spot ${state.myHint.index + 1} revealed: ${state.myHint.letter}`
                  : 'Reveal 1 letter (-15s clock)'}
              </span>
            </button>

            {/* 3. Live Head-to-Head Progress Cards */}
            <div className="space-y-2.5">
              <div className="rounded-xl bg-white/[0.03] border border-white/10 px-3 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#32E6C5] shrink-0" />
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-[#F3F6F5]">You</span>
                      <span className="text-[11px] text-[#8C9895] ml-2">{myUniqueGreens}/5 locked</span>
                    </div>
                  </div>
                  <span className="font-mono text-lg font-black text-[#32E6C5] tabular-nums">
                    {state.myGuesses.length}/6
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#1B2220] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#32E6C5] transition-all duration-300"
                    style={{ width: `${(myUniqueGreens / 5) * 100}%` }}
                  />
                </div>
              </div>

              <div className="rounded-xl bg-white/[0.03] border border-white/10 px-3 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full bg-[#E8A838] shrink-0 ${
                        oppIsTyping && !reducedMotion ? 'animate-pulse' : ''
                      }`}
                    />
                    <div className="min-w-0 truncate">
                      <span className="text-xs font-bold text-[#F3F6F5]">{opponentName}</span>
                      <span
                        className={`text-[11px] ml-2 ${
                          oppIsTyping ? 'text-[#E8A838] font-semibold' : 'text-[#8C9895]'
                        }`}
                      >
                        {oppStatusText}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono text-lg font-black text-[#E8A838] tabular-nums shrink-0">
                    {state.oppEvals.length}/6
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#1B2220] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#E8A838] transition-all duration-300"
                    style={{ width: `${(oppUniqueGreens / 5) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            {/* 4. Sized-Up Natural-Height Opponent Progress Card */}
            <div className="rounded-xl bg-[#0B0F0E] border border-white/10 p-5 flex flex-col items-center gap-4">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#8C9895]">
                {opponentName} Progress
              </span>
              <div className="space-y-1.5" aria-label="Opponent progress grid">
                {Array.from({ length: 6 }).map((_, rowIdx) => {
                  const rowEval = state.oppEvals[rowIdx];
                  return (
                    <div key={rowIdx} className="flex gap-1.5">
                      {Array.from({ length: 5 }).map((__, colIdx) => {
                        const ev = rowEval?.[colIdx];
                        return (
                          <div
                            key={colIdx}
                            className={`w-9 h-9 rounded-lg border flex items-center justify-center text-xs font-black transition-colors duration-200 ${
                              ev === 'correct'
                                ? `${miniCorrectClass} border-transparent text-[#071411]`
                                : ev === 'present'
                                  ? `${miniPresentClass} border-transparent text-[#071411]`
                                  : ev === 'absent'
                                    ? 'bg-[#121716] border-white/10'
                                    : 'bg-white/[0.04] border-white/10'
                            }`}
                          >
                            {colorBlind && ev && ev !== 'absent' ? (ev === 'correct' ? '✓' : '●') : null}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-center gap-3 text-[11px] text-[#8C9895]">
                <span className="inline-flex items-center gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${miniCorrectClass}`} /> Right spot
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${miniPresentClass}`} /> Wrong spot
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#3A4441]" /> Absent
                </span>
              </div>
            </div>
          </div>

          {/* BOTTOM QUICK REACTIONS + COLLAPSIBLE CHAT DOCK */}
          <div className="shrink-0 relative">
            {chatOpen && (
              <div className="absolute bottom-12 right-0 w-72 rounded-2xl bg-[#101615] border border-white/15 p-3 shadow-2xl z-30 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#DCE5E2]">Rival chat</span>
                  <div className="flex items-center gap-1.5">
                    {onToggleChatMute && (
                      <button
                        type="button"
                        onClick={onToggleChatMute}
                        className="text-[#8C9895] hover:text-white cursor-pointer"
                      >
                        {chatMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setChatOpen(false)}
                      className="text-[#8C9895] hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1.5 text-xs">
                  {messages.length === 0 ? (
                    <p className="text-[#8C9895]/70 text-center py-4">No messages yet.</p>
                  ) : (
                    messages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-lg px-2.5 py-1.5 ${
                          m.sender === 'you'
                            ? 'bg-[#102320] text-[#F3F6F5] ml-4'
                            : 'bg-[#19201E] text-[#F3F6F5] mr-4'
                        }`}
                      >
                        <span className="font-bold text-[10px] mr-1.5 text-[#32E6C5]">
                          {m.senderName}:
                        </span>
                        <span>{m.text}</span>
                      </div>
                    ))
                  )}
                </div>
                {onSendChat && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const t = chatInput.trim();
                      if (!t) return;
                      onSendChat(t);
                      setChatInput('');
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      maxLength={140}
                      placeholder="Send message…"
                      className="flex-1 h-8 rounded-lg bg-[#0A0E0D] border border-white/10 px-2.5 text-xs text-white focus:border-[#32E6C5] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="w-8 h-8 rounded-lg bg-[#32E6C5] text-[#071411] flex items-center justify-center cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                )}
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <div className="flex-1 grid grid-cols-6 gap-1.5">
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
                    className="h-9 rounded-xl bg-[#121817] hover:bg-[#1B2320] disabled:opacity-45 border border-white/10 text-xs font-semibold text-[#DCE5E2] transition-colors cursor-pointer truncate px-1"
                  >
                    {em.label}
                  </button>
                ))}
              </div>
              {onSendChat && (
                <button
                  type="button"
                  onClick={() => setChatOpen((v) => !v)}
                  aria-label="Toggle chat"
                  className="relative w-9 h-9 rounded-xl bg-[#121817] hover:bg-[#1B2320] border border-white/10 text-[#DCE5E2] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  {unreadChatCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#32E6C5] text-[#071411] text-[9px] font-black flex items-center justify-center">
                      {unreadChatCount}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>
        </aside>
      </main>

      {/* FULL-VIEWPORT WORDLE END SCREEN (MATCHES CHESS VICTORY SYSTEM) */}
      {showFullEndOverlay &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const iWon = state.winner === yourRole;
            const isDraw = state.winner === 'draw';
            const headline = iWon ? 'Victory' : isDraw ? 'Draw' : 'Defeat';
            const headlineClass = iWon
              ? 'bg-gradient-to-r from-[#E6FFFA] via-[#7BF5DC] to-[#32E6C5]'
              : isDraw
                ? 'bg-gradient-to-r from-[#FFF8E6] via-[#F5C563] to-[#E8A838]'
                : 'bg-gradient-to-r from-[#FFE8E6] via-[#F98B80] to-[#F26457]';

            const isOngoingSeries =
              Boolean(seriesProgress?.isDraftSeries) && !seriesWinner && Boolean(onNextSeriesGame);
            const nextSeriesGameId = seriesProgress
              ? lastGameWinner === 'draw'
                ? seriesProgress.selectedGames[seriesProgress.currentGameIndex]
                : seriesProgress.selectedGames[seriesProgress.currentGameIndex + 1]
              : undefined;
            const nextSeriesName = nextSeriesGameId
              ? GAME_METADATA[nextSeriesGameId].name
              : 'Next Game';

            const rawYou = seriesScores?.[yourRole] ?? 0;
            const rawOpp = seriesScores?.[oppRole] ?? 0;
            const endYou = rawYou === 0 && rawOpp === 0 && iWon ? 1 : rawYou;
            const endOpp = rawYou === 0 && rawOpp === 0 && !iWon && !isDraw ? 1 : rawOpp;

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
                aria-label={`Wordle Race result: ${headline}`}
                className="fixed inset-0 z-[90] bg-[#070B0A]/96 backdrop-blur-md text-[#F3F6F5] font-inter overflow-y-auto flex flex-col justify-between"
                style={{
                  backgroundImage: iWon
                    ? 'radial-gradient(circle at 72% 48%, rgba(50, 230, 197, 0.16), transparent 52%)'
                    : isDraw
                      ? 'radial-gradient(circle at 72% 48%, rgba(232, 168, 56, 0.14), transparent 52%)'
                      : 'radial-gradient(circle at 72% 48%, rgba(242, 100, 87, 0.14), transparent 52%)',
                }}
              >
                {confettiPieces.length > 0 && (
                  <div
                    className="pointer-events-none fixed inset-0 overflow-hidden z-0"
                    aria-hidden="true"
                  >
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

                <div className="relative z-10 w-full max-w-[1220px] mx-auto px-6 sm:px-10 py-6 sm:py-8 flex-1 flex flex-col justify-center gap-8">
                  <div className="font-grotesk text-xl font-black tracking-tight">
                    <span className="text-[#F5A623]">Two</span>
                    <span className="text-[#32E6C5]">Rivals</span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] items-center gap-10 lg:gap-14">
                    {/* LEFT SUMMARY */}
                    <div className="space-y-6">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center px-3.5 py-1 rounded-full bg-[#102320] border border-[#246E61] text-xs font-bold text-[#32E6C5]">
                          Wordle Race{isBotMatch ? ` · ${difficultyLabel}` : ''}
                        </span>
                      </div>

                      <div className="space-y-2">
                        <h1
                          className={`font-grotesk text-6xl sm:text-7xl lg:text-[84px] font-black leading-[0.95] tracking-tight bg-clip-text text-transparent ${headlineClass}`}
                        >
                          {headline}
                        </h1>
                        <p className="text-sm sm:text-base text-[#9AA6A3] font-medium">
                          {winInfo?.reason ?? ''}
                        </p>
                      </div>

                      {/* Score Row */}
                      <div className="flex items-center gap-3.5 pt-1">
                        <div className="inline-flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-lg bg-[#32E6C5] text-[#071311] font-black text-sm flex items-center justify-center">
                            Y
                          </span>
                          <span className="text-sm font-bold text-[#DCE5E2]">You</span>
                        </div>
                        <div className="px-2 text-2xl sm:text-3xl font-black font-mono tabular-nums">
                          {endYou} <span className="text-[#8C9895] mx-0.5">-</span> {endOpp}
                        </div>
                        <div className="inline-flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-lg bg-[#A57A39] text-[#0F0B04] font-black text-sm flex items-center justify-center">
                            {(opponentName?.trim()[0] ?? 'A').toUpperCase()}
                          </span>
                          <span className="text-sm font-semibold text-[#8C9895]">{opponentName}</span>
                        </div>
                      </div>

                      {/* Secret Word */}
                      {state.targetWord && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8C9895]">
                            Secret Word
                          </div>
                          <div className="flex gap-2">
                            {state.targetWord.split('').map((ch, idx) => (
                              <div
                                key={idx}
                                className={`w-11 h-11 rounded-xl flex items-center justify-center font-grotesk font-black text-lg ${correctClass}`}
                              >
                                {ch}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 3-Column Metrics */}
                      <div className="grid grid-cols-3 gap-4 border-y border-white/10 py-5 max-w-md">
                        <div>
                          <div className="font-mono text-2xl sm:text-3xl font-black text-[#F3F6F5] tabular-nums">
                            {state.myGuesses.length}/6
                          </div>
                          <div className="text-[11px] text-[#8C9895] mt-0.5">your guesses</div>
                        </div>
                        <div>
                          <div className="font-mono text-2xl sm:text-3xl font-black text-[#32E6C5] tabular-nums">
                            {myUniqueGreens}/5
                          </div>
                          <div className="text-[11px] text-[#8C9895] mt-0.5">mint locked</div>
                        </div>
                        <div>
                          <div className="font-mono text-2xl sm:text-3xl font-black text-[#F3F6F5] tabular-nums">
                            {formatTime(remainingMs)}
                          </div>
                          <div className="text-[11px] text-[#8C9895] mt-0.5">clock left</div>
                        </div>
                      </div>

                      {/* Action Buttons */}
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
                            onClick={() => onMove({ action: 'restart', difficulty })}
                            disabled={!isBotMatch && rematchVotes.includes(yourRole)}
                            className="h-11 px-7 rounded-xl bg-[#32E6C5] hover:bg-[#4FF0D4] disabled:opacity-60 text-[#071411] font-extrabold text-sm shadow-[0_0_24px_rgba(50,230,197,0.45)] transition-all cursor-pointer inline-flex items-center gap-2"
                          >
                            <RotateCcw className="w-4 h-4" />
                            <span>
                              {isBotMatch
                                ? 'Rematch'
                                : rematchVotes.includes(yourRole)
                                  ? `Waiting (${rematchVotes.length}/2)`
                                  : 'Rematch'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={handleCopyEmojiResult}
                          className="h-11 px-5 rounded-xl bg-[#121817] hover:bg-[#1B2422] border border-white/15 text-[#F3F6F5] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                        >
                          {copiedGrid ? (
                            <Check className="w-4 h-4 text-[#32E6C5]" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                          <span>{copiedGrid ? 'Copied result' : 'Copy result'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setReviewingBoard(true)}
                          className="h-11 px-5 rounded-xl bg-[#121817] hover:bg-[#1B2422] border border-white/15 text-[#DCE5E2] font-semibold text-sm cursor-pointer"
                        >
                          Review board
                        </button>

                        {onLeave && (
                          <button
                            type="button"
                            onClick={onLeave}
                            className="h-11 px-5 rounded-xl bg-[#121817] hover:bg-[#1B2422] border border-white/15 text-[#DCE5E2] font-semibold text-sm cursor-pointer"
                          >
                            New race
                          </button>
                        )}
                      </div>
                    </div>

                    {/* RIGHT SNAPSHOT: YOUR GUESSES VS OPPONENT MINI-RADAR */}
                    <div className="rounded-2xl bg-[#0F1413] border border-white/12 p-6 shadow-2xl space-y-5 max-w-[440px] w-full mx-auto">
                      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#8C9895]">
                        <span>Your Board</span>
                        <span className="text-[#32E6C5]">
                          {isSolved ? `Solved ${isSolvedRowIdx + 1}/6` : `${myUniqueGreens}/5 locked`}
                        </span>
                      </div>

                      <div className="space-y-1.5 flex flex-col items-center">
                        {Array.from({ length: 6 }).map((_, rIdx) => {
                          const g = state.myGuesses[rIdx];
                          return (
                            <div key={rIdx} className="flex gap-1.5">
                              {Array.from({ length: 5 }).map((__, cIdx) => {
                                const ev = g?.evals[cIdx];
                                const ch = g?.word[cIdx] ?? '';
                                return (
                                  <div
                                    key={cIdx}
                                    className={`w-11 h-11 rounded-lg border flex items-center justify-center font-grotesk font-extrabold text-base ${
                                      ev === 'correct'
                                        ? correctClass
                                        : ev === 'present'
                                          ? presentClass
                                          : ev === 'absent'
                                            ? 'bg-[#121716] border-[#222A28] text-[#8C9895]'
                                            : 'bg-[#0B0F0E] border-[#1B2220] text-transparent'
                                    }`}
                                  >
                                    {ch}
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>

                      <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                        <span className="text-[#8C9895]">
                          {opponentName}:{' '}
                          <strong className="text-[#E8A838]">
                            {oppSolved
                              ? `Solved in ${oppSolvedRowIdx + 1}/6`
                              : `${oppUniqueGreens}/5 locked (${state.oppEvals.length}/6)`}
                          </strong>
                        </span>
                        <div className="flex gap-1">
                          {(state.oppEvals[state.oppEvals.length - 1] ?? []).map((ev, i) => (
                            <span
                              key={i}
                              className={`w-3 h-3 rounded-[3px] ${
                                ev === 'correct'
                                  ? miniCorrectClass
                                  : ev === 'present'
                                    ? miniPresentClass
                                    : 'bg-[#222A28]'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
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
