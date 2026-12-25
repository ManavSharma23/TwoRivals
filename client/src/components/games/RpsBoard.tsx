import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { GAME_METADATA, PlayerRole, SeriesProgress, SeriesScores } from '@tworivals/shared';
import {
  Check,
  ChevronUp,
  FlaskConical,
  HelpCircle,
  MessageSquare,
  Send,
  Share2,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { sound } from '../../lib/sound';
import { soundEngine } from '../../lib/soundEngine';
import { OdometerNumber } from '../MotionPrimitives';
import type { ChatMessage } from '../RivalChatDock';

export type RpsChoice = 'rock' | 'paper' | 'scissors';
export type RpsBestOf = 1 | 3 | 5;

export interface RpsRoundRecord {
  round: number;
  A: RpsChoice;
  B: RpsChoice;
  winner: PlayerRole | 'draw';
}

export interface RpsPublicState {
  round: number;
  bestOf: RpsBestOf;
  scores: { A: number; B: number };
  myChoice: RpsChoice | null;
  oppLocked: boolean;
  lastRound: { A: RpsChoice; B: RpsChoice; winner: PlayerRole | 'draw' } | null;
  history: (PlayerRole | 'draw')[];
  roundLog?: RpsRoundRecord[];
  winner: PlayerRole | 'draw' | null;
}

interface Props {
  state: RpsPublicState;
  yourRole: PlayerRole;
  opponentName: string;
  seriesScores: SeriesScores;
  seriesProgress?: SeriesProgress | null;
  seriesWinner?: PlayerRole | null;
  lastGameWinner?: PlayerRole | 'draw' | null;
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
  sentReaction?: string | null;
  lastReaction?: string | null;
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
  onMove: (move: unknown) => void;
}

const CHOICES: {
  id: RpsChoice;
  label: string;
  beats: string;
  hotkey: '1' | '2' | '3';
}[] = [
  { id: 'rock', label: 'Rock', beats: 'Beats Scissors', hotkey: '1' },
  { id: 'paper', label: 'Paper', beats: 'Beats Rock', hotkey: '2' },
  { id: 'scissors', label: 'Scissors', beats: 'Beats Paper', hotkey: '3' },
];

const TURN_SECONDS = 10;
const RING_CIRCUMFERENCE = 113.1; // 2 * pi * 18

const CONFETTI_PIECES = [
  { left: '8%', color: '#32E6C5', cx: '-24px', cr: '240deg', cd: '2.1s', cdel: '0s' },
  { left: '16%', color: '#E8A838', cx: '30px', cr: '-280deg', cd: '2.3s', cdel: '0.08s' },
  { left: '24%', color: '#F3F6F5', cx: '-18px', cr: '320deg', cd: '2.0s', cdel: '0.14s' },
  { left: '33%', color: '#32E6C5', cx: '26px', cr: '360deg', cd: '2.4s', cdel: '0.05s' },
  { left: '42%', color: '#E8A838', cx: '-28px', cr: '-260deg', cd: '2.2s', cdel: '0.18s' },
  { left: '51%', color: '#32E6C5', cx: '20px', cr: '300deg', cd: '2.1s', cdel: '0.04s' },
  { left: '60%', color: '#F3F6F5', cx: '-22px', cr: '-340deg', cd: '2.35s', cdel: '0.12s' },
  { left: '69%', color: '#E8A838', cx: '28px', cr: '290deg', cd: '2.05s', cdel: '0.09s' },
  { left: '78%', color: '#32E6C5', cx: '-16px', cr: '-250deg', cd: '2.25s', cdel: '0.16s' },
  { left: '88%', color: '#E8A838', cx: '24px', cr: '310deg', cd: '2.15s', cdel: '0.06s' },
];

function ChoiceIcon({
  choice,
  className = 'w-14 h-14',
}: {
  choice: RpsChoice;
  className?: string;
}) {
  if (choice === 'rock') {
    return (
      <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
        <path
          d="M16 9L32 8L41 19L37 35L21 40L9 31L10 17L16 9Z"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path
          d="M16 9L22 21L32 8M22 21L41 19M22 21L21 40M9 31L22 21"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (choice === 'paper') {
    return (
      <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
        <path
          d="M13 7H29L36 14V41H13V7Z"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path
          d="M29 7V14H36"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M18 21H31M18 27H31M18 33H26"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="15" cy="34" r="6" stroke="currentColor" strokeWidth="2.8" />
      <circle cx="33" cy="34" r="6" stroke="currentColor" strokeWidth="2.8" />
      <path
        d="M19 29L34 10M29 29L14 10"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function getWinVerb(winnerChoice: RpsChoice): string {
  if (winnerChoice === 'rock') return 'CRUSHES';
  if (winnerChoice === 'paper') return 'COVERS';
  return 'CUTS';
}

function capChoice(c: RpsChoice): string {
  return c.charAt(0).toUpperCase() + c.slice(1);
}

export function RpsBoard({
  state,
  yourRole,
  opponentName,
  seriesScores,
  seriesProgress,
  seriesWinner,
  lastGameWinner,
  turnDeadlineMs,
  opponentStatus,
  isBot = false,
  muted = false,
  onToggleMute,
  showRules = false,
  onToggleRules,
  onDismissRules,
  tutorialSteps = [
    'Lock Rock (1), Paper (2), or Scissors (3).',
    'Both throws reveal together after a 3-2-1 countdown.',
    'Ties replay without spending a round; first to clinch wins!',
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
  const myScore = state.scores[yourRole];
  const oppScore = state.scores[oppRole];
  const neededWins = Math.ceil(state.bestOf / 2);

  // Selection before locking (separate from server-locked state.myChoice)
  const [selectedChoice, setSelectedChoice] = useState<RpsChoice | null>(null);
  const [phase, setPhase] = useState<'choose' | 'counting' | 'reveal'>(() =>
    state.winner ? 'reveal' : 'choose',
  );
  const [countdownStep, setCountdownStep] = useState<3 | 2 | 1>(3);
  const [timeLeft, setTimeLeft] = useState<number>(TURN_SECONDS);
  const [revealKey, setRevealKey] = useState<number>(0);

  // Score tick-up animation state on Result screen
  const [displayMyScore, setDisplayMyScore] = useState<number>(myScore);
  const [displayOppScore, setDisplayOppScore] = useState<number>(oppScore);
  const [copiedShare, setCopiedShare] = useState<boolean>(false);

  // Quick Chat Drawer state
  const [chatOpen, setChatOpen] = useState<boolean>(false);
  const [draftText, setDraftText] = useState<string>('');
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const seenMsgCountRef = useRef<number>(messages.length);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const autoPickedRoundRef = useRef<string | null>(null);
  const lastLowTickRef = useRef<number | null>(null);
  const prevScoresOnRevealRef = useRef<{ my: number; opp: number }>({ my: myScore, opp: oppScore });
  const revealCompletedSentRef = useRef<boolean>(false);
  const countdownTimersRef = useRef<number[]>([]);
  const lastAnimatedRevealKeyRef = useRef<string>('');
  const latestScoresRef = useRef<{ my: number; opp: number }>({ my: myScore, opp: oppScore });
  latestScoresRef.current = { my: myScore, opp: oppScore };
  const latestLastRoundWinnerRef = useRef<PlayerRole | 'draw' | null>(state.lastRound?.winner ?? null);
  latestLastRoundWinnerRef.current = state.lastRound?.winner ?? null;
  const latestWinnerRef = useRef<PlayerRole | 'draw' | null | undefined>(state.winner);
  latestWinnerRef.current = state.winner;
  const latestReducedMotionRef = useRef<boolean>(reducedMotion);
  latestReducedMotionRef.current = reducedMotion;
  const latestYourRoleRef = useRef<PlayerRole>(yourRole);
  latestYourRoleRef.current = yourRole;

  const clearCountdownTimers = useCallback(() => {
    for (const id of countdownTimersRef.current) window.clearTimeout(id);
    countdownTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearCountdownTimers();
  }, [clearCountdownTimers]);

  // Sync unread count & auto-scroll in Rival Chat drawer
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

  // Normalize round history newest-first with throws when available
  const roundLogNewestFirst = useMemo(() => {
    if (state.roundLog && state.roundLog.length > 0) {
      return [...state.roundLog].reverse().map((entry, revIdx, arr) => ({
        seq: arr.length - revIdx,
        round: entry.round,
        myThrow: entry[yourRole],
        oppThrow: entry[oppRole],
        outcome: (entry.winner === 'draw' ? 'draw' : entry.winner === yourRole ? 'win' : 'loss') as
          | 'win'
          | 'loss'
          | 'draw',
      }));
    }
    if (state.history.length > 0) {
      return [...state.history].reverse().map((h, revIdx, arr) => {
        const isLatest = revIdx === 0 && state.lastRound !== null;
        return {
          seq: arr.length - revIdx,
          round: arr.length - revIdx,
          myThrow: isLatest && state.lastRound ? state.lastRound[yourRole] : null,
          oppThrow: isLatest && state.lastRound ? state.lastRound[oppRole] : null,
          outcome: (h === 'draw' ? 'draw' : h === yourRole ? 'win' : 'loss') as
            | 'win'
            | 'loss'
            | 'draw',
        };
      });
    }
    return [];
  }, [state.roundLog, state.history, state.lastRound, yourRole, oppRole]);

  // Clear local pre-selection whenever server clears myChoice for a new round
  useEffect(() => {
    if (state.myChoice) {
      setSelectedChoice(state.myChoice);
    } else if (phase === 'choose') {
      setSelectedChoice(null);
    }
  }, [state.myChoice, state.round, state.history.length, phase]);

  // Deterministic key for each resolved throw event so state_update packets never double-fire 3-2-1
  const isCleanReset =
    state.history.length === 0 &&
    state.lastRound === null &&
    !state.winner &&
    (state.roundLog?.length ?? 0) === 0;
  const lastRoundSig = state.lastRound
    ? `${state.lastRound.A}-${state.lastRound.B}-${state.lastRound.winner}`
    : '';
  const revealEventKey = isCleanReset
    ? 'RESET'
    : state.lastRound && state.myChoice === null
      ? `RES-${state.round}-${state.history.length}-${state.roundLog?.length ?? 0}-${lastRoundSig}-${state.winner ?? 'open'}`
      : state.winner && !state.lastRound
        ? `SIM-${state.winner}`
        : '';

  // Single-fire round resolution: depends ONLY on [revealEventKey]
  useEffect(() => {
    if (!revealEventKey) return;

    if (revealEventKey === 'RESET') {
      if (lastAnimatedRevealKeyRef.current === 'RESET') return;
      lastAnimatedRevealKeyRef.current = 'RESET';
      clearCountdownTimers();
      autoPickedRoundRef.current = null;
      revealCompletedSentRef.current = false;
      prevScoresOnRevealRef.current = { my: 0, opp: 0 };
      setDisplayMyScore(0);
      setDisplayOppScore(0);
      setSelectedChoice(null);
      setPhase('choose');
      setTimeLeft(TURN_SECONDS);
      return;
    }

    if (lastAnimatedRevealKeyRef.current === revealEventKey) {
      return;
    }
    lastAnimatedRevealKeyRef.current = revealEventKey;
    clearCountdownTimers();

    const latest = latestScoresRef.current;
    const role = latestYourRoleRef.current;
    const matchWinner = latestWinnerRef.current;
    const rm = latestReducedMotionRef.current;

    // Immediate simulated win/loss/draw or reduced-motion path
    if (revealEventKey.startsWith('SIM-') || rm) {
      setRevealKey((k) => k + 1);
      setPhase('reveal');
      setDisplayMyScore(latest.my);
      setDisplayOppScore(latest.opp);
      prevScoresOnRevealRef.current = { my: latest.my, opp: latest.opp };
      const outcomeWinner = revealEventKey.startsWith('SIM-')
        ? matchWinner
        : latestLastRoundWinnerRef.current;
      if (outcomeWinner === role) sound.win();
      else if (outcomeWinner === 'draw') sound.draw();
      else sound.lose();

      if (!matchWinner) {
        const tAutoNext = window.setTimeout(() => {
          if (!latestWinnerRef.current) {
            setSelectedChoice(null);
            setPhase('choose');
            setTimeLeft(TURN_SECONDS);
          }
        }, rm ? 1200 : 1800);
        countdownTimersRef.current = [tAutoNext];
      }
      return;
    }

    // Normal round resolve -> 3 (450ms) -> 2 (450ms) -> 1 (450ms) -> Throw Reveal & Hold (1800ms) -> Next Round
    const beforeScores = { ...prevScoresOnRevealRef.current };
    setPhase('counting');
    setCountdownStep(3);
    setDisplayMyScore(beforeScores.my);
    setDisplayOppScore(beforeScores.opp);
    sound.tick();

    const t1 = window.setTimeout(() => {
      setCountdownStep(2);
      sound.tick();
    }, 450);

    const t2 = window.setTimeout(() => {
      setCountdownStep(1);
      sound.tick();
    }, 900);

    const t3 = window.setTimeout(() => {
      setRevealKey((k) => k + 1);
      setPhase('reveal');
      const rw = latestLastRoundWinnerRef.current;
      if (rw === role) sound.win();
      else if (rw === 'draw') sound.draw();
      else sound.lose();
    }, 1350);

    const t4 = window.setTimeout(() => {
      const updatedScores = latestScoresRef.current;
      setDisplayMyScore(updatedScores.my);
      setDisplayOppScore(updatedScores.opp);
      if (updatedScores.my !== beforeScores.my || updatedScores.opp !== beforeScores.opp) {
        soundEngine.odometerDing();
      }
      prevScoresOnRevealRef.current = { my: updatedScores.my, opp: updatedScores.opp };
    }, 1600);

    const timers = [t1, t2, t3, t4];

    if (!matchWinner) {
      const t5 = window.setTimeout(() => {
        if (!latestWinnerRef.current) {
          setSelectedChoice(null);
          setPhase('choose');
          setTimeLeft(TURN_SECONDS);
        }
      }, 1350 + 1800);
      timers.push(t5);
    }

    countdownTimersRef.current = timers;
  }, [revealEventKey, clearCountdownTimers]);

  // Series status checks (ONLY show "Series won!" & confetti if the actual draft series was won)
  const isDraftSeries = Boolean(seriesProgress?.isDraftSeries);
  const seriesNeededWins = seriesProgress?.neededWins ?? 2;
  const isActualSeriesWon =
    seriesWinner === yourRole ||
    (isDraftSeries && seriesScores[yourRole] >= seriesNeededWins);
  const isActualSeriesEnded =
    Boolean(seriesWinner) ||
    (isDraftSeries &&
      (seriesScores[yourRole] >= seriesNeededWins || seriesScores[oppRole] >= seriesNeededWins));

  // Trigger series victory arpeggio & notify App after reveal settles if series finished
  useEffect(() => {
    if (phase !== 'reveal' || !state.winner || revealCompletedSentRef.current) return;
    if (isActualSeriesWon) {
      soundEngine.seriesVictory();
    }
    if (isActualSeriesEnded) {
      const delay = reducedMotion ? 1000 : 2500;
      const t = window.setTimeout(() => {
        if (!revealCompletedSentRef.current) {
          revealCompletedSentRef.current = true;
          onRevealComplete?.();
        }
      }, delay);
      return () => window.clearTimeout(t);
    }
  }, [phase, state.winner, isActualSeriesWon, isActualSeriesEnded, reducedMotion, onRevealComplete]);

  const turnDeadlineMsRef = useRef(turnDeadlineMs);
  turnDeadlineMsRef.current = turnDeadlineMs;

  // Round key for 10s pick timer
  const roundKey = `${state.round}-${state.history.length}`;
  useEffect(() => {
    if (phase === 'choose' && !state.myChoice && !state.winner) {
      const td = turnDeadlineMsRef.current;
      const deadlineRem =
        typeof td === 'number'
          ? Math.max(1, Math.min(TURN_SECONDS, Math.ceil((td - Date.now()) / 1000)))
          : TURN_SECONDS;
      setTimeLeft(deadlineRem);
      lastLowTickRef.current = null;
    }
  }, [phase, roundKey, state.myChoice, state.winner]);

  const handleLock = useCallback(
    (explicitChoice?: RpsChoice) => {
      const target = explicitChoice ?? selectedChoice;
      if (phase !== 'choose' || state.myChoice || state.winner || !target) return;
      soundEngine.formatLock();
      onMove({ choice: target });
    },
    [phase, state.myChoice, state.winner, selectedChoice, onMove],
  );

  // 10s timer countdown & auto-lock on expiry
  useEffect(() => {
    if (phase !== 'choose' || state.myChoice || state.winner) return;
    if (timeLeft <= 0) {
      if (autoPickedRoundRef.current !== roundKey) {
        autoPickedRoundRef.current = roundKey;
        const fallbackChoice =
          selectedChoice ?? CHOICES[Math.floor(Math.random() * CHOICES.length)].id;
        onMove({ choice: fallbackChoice });
      }
      return;
    }
    if (timeLeft <= 3 && lastLowTickRef.current !== timeLeft) {
      lastLowTickRef.current = timeLeft;
      sound.lowTimeTick();
    }
    const t = window.setTimeout(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [phase, state.myChoice, state.winner, timeLeft, roundKey, selectedChoice, onMove]);

  const handleSelectCard = useCallback(
    (choice: RpsChoice) => {
      if (phase !== 'choose' || state.myChoice || state.winner) return;
      sound.tick();
      setSelectedChoice(choice);
    },
    [phase, state.myChoice, state.winner],
  );

  const handleNextRound = useCallback(() => {
    if (state.winner) return;
    clearCountdownTimers();
    setSelectedChoice(null);
    setPhase('choose');
    setTimeLeft(TURN_SECONDS);
  }, [state.winner, clearCountdownTimers]);

  // Keyboard shortcuts: 1/2/3 select card, Enter locks choice (or advances next round), Esc closes rules
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'Escape' && showRules) {
        onDismissRules?.();
        return;
      }
      if (phase === 'choose' && !state.myChoice && !state.winner) {
        if (e.key === '1') handleSelectCard('rock');
        else if (e.key === '2') handleSelectCard('paper');
        else if (e.key === '3') handleSelectCard('scissors');
        else if (e.key === 'Enter' && selectedChoice) {
          e.preventDefault();
          handleLock(selectedChoice);
        }
      } else if (phase === 'reveal' && !state.winner && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleNextRound();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    state.myChoice,
    state.winner,
    selectedChoice,
    showRules,
    onDismissRules,
    handleSelectCard,
    handleLock,
    handleNextRound,
  ]);

  const lastMyChoice = state.lastRound ? state.lastRound[yourRole] : null;
  const lastOppChoice = state.lastRound ? state.lastRound[oppRole] : null;
  const lastOutcome: 'win' | 'loss' | 'draw' | null = state.winner
    ? state.winner === 'draw'
      ? 'draw'
      : state.winner === yourRole
        ? 'win'
        : 'loss'
    : state.lastRound
      ? state.lastRound.winner === 'draw'
        ? 'draw'
        : state.lastRound.winner === yourRole
          ? 'win'
          : 'loss'
      : null;

  const mySeriesVal = isDraftSeries ? seriesScores[yourRole] : myScore;
  const oppSeriesVal = isDraftSeries ? seriesScores[oppRole] : oppScore;
  const centerHeaderLabel = isDraftSeries
    ? `${(seriesProgress?.format ?? 'bo3').toUpperCase()} SERIES`
    : `BEST OF ${state.bestOf}`;

  // Series strip items (3-game draft series, Bo5, or standalone Best-of-N fallback)
  const stripItems = useMemo(() => {
    if (isDraftSeries && seriesProgress) {
      const total = seriesProgress.selectedGames.length;
      const curIdx = seriesProgress.currentGameIndex;
      const mySeries = seriesScores[yourRole];
      const oppSeries = seriesScores[oppRole];
      const hasSeriesMatchPoint =
        !isActualSeriesEnded &&
        (mySeries === seriesNeededWins - 1 || oppSeries === seriesNeededWins - 1);

      return seriesProgress.selectedGames.map((gId, idx) => {
        const gName = GAME_METADATA[gId]?.name ?? gId;
        const rec = seriesProgress.history.find((h) => h.gameIndex === idx);
        const slotWinner =
          rec?.winner ??
          (idx === curIdx && state.winner ? state.winner : null);

        if (slotWinner) {
          const youWonSlot = slotWinner === yourRole;
          const isDrawSlot = slotWinner === 'draw';
          return {
            key: `slot-${idx}`,
            tone: youWonSlot ? ('mint' as const) : isDrawSlot ? ('amber' as const) : ('red' as const),
            left: `${youWonSlot ? '✓ ' : isDrawSlot ? '' : '✕ '}GAME ${idx + 1} · ${gName}`,
            right: youWonSlot ? 'WON' : isDrawSlot ? 'DRAW' : 'LOST',
          };
        }
        if (idx === curIdx) {
          return {
            key: `slot-${idx}`,
            tone: 'live' as const,
            left: `• NOW · GAME ${idx + 1} ${gName}`,
            right: 'LIVE',
          };
        }
        const isNext =
          idx === curIdx + 1 ||
          (state.winner && lastGameWinner !== 'draw' && idx === curIdx + 1);
        if (isNext) {
          return {
            key: `slot-${idx}`,
            tone: 'next' as const,
            left: `NEXT · GAME ${idx + 1} ${gName}`,
            right: hasSeriesMatchPoint ? 'MATCH POINT' : idx === total - 1 ? 'DECIDER' : 'NEXT UP',
          };
        }
        return {
          key: `slot-${idx}`,
          tone: 'idle' as const,
          left: `GAME ${idx + 1} · ${idx === total - 1 ? 'Decider' : gName}`,
          right: idx === total - 1 ? 'if needed' : 'queued',
        };
      });
    }

    // Fallback 3-slot strip for standalone Quick Match RPS
    return [0, 1, 2].map((idx) => {
      const roundNum = idx + 1;
      const doneWin = state.history.filter((h) => h !== 'draw')[idx];
      if (doneWin) {
        const youWon = doneWin === yourRole;
        return {
          key: `quick-${idx}`,
          tone: youWon ? ('mint' as const) : ('red' as const),
          left: `${youWon ? '✓ ' : '✕ '}ROUND ${roundNum}`,
          right: youWon ? 'WON' : 'LOST',
        };
      }
      if (roundNum === state.round && !state.winner) {
        return {
          key: `quick-${idx}`,
          tone: 'live' as const,
          left: `• NOW · ROUND ${roundNum} Rock Paper Scissors`,
          right: 'LIVE',
        };
      }
      return {
        key: `quick-${idx}`,
        tone: 'idle' as const,
        left: `ROUND ${roundNum} · ${roundNum === state.bestOf ? 'Decider' : 'Clash'}`,
        right: roundNum > neededWins ? 'if needed' : 'next',
      };
    });
  }, [
    isDraftSeries,
    seriesProgress,
    seriesScores,
    yourRole,
    oppRole,
    isActualSeriesEnded,
    seriesNeededWins,
    state.winner,
    state.history,
    state.round,
    state.bestOf,
    lastGameWinner,
    neededWins,
  ]);

  // Share spoiler-free result
  const shareText = useMemo(() => {
    const strip = state.history
      .map((h) => (h === 'draw' ? '🟨' : h === yourRole ? '🟩' : '🟥'))
      .join('');
    const verdict =
      lastOutcome === 'win' ? 'Win' : lastOutcome === 'loss' ? 'Loss' : 'Draw';
    return `TwoRivals Rock Paper Scissors vs ${opponentName} — ${verdict} (${myScore}-${oppScore})\n${strip}`;
  }, [state.history, yourRole, opponentName, lastOutcome, myScore, oppScore]);

  const handleCopyShare = () => {
    try {
      navigator.clipboard?.writeText(shareText);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 1800);
    } catch {
      /* ignore */
    }
  };

  // Timer ring geometry
  const ringOffset = RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, timeLeft / TURN_SECONDS)));
  const urgentTimer = timeLeft <= 3 && !state.myChoice;

  // Next series game CTA info
  const nextSeriesIdx = seriesProgress ? seriesProgress.currentGameIndex + 1 : -1;
  const nextSeriesGameId =
    seriesProgress && nextSeriesIdx >= 0 && nextSeriesIdx < seriesProgress.selectedGames.length
      ? seriesProgress.selectedGames[nextSeriesIdx]
      : null;
  const nextSeriesGameName = nextSeriesGameId
    ? GAME_METADATA[nextSeriesGameId]?.name ?? 'Next Game'
    : seriesProgress && seriesProgress.currentGameIndex < seriesProgress.selectedGames.length
      ? GAME_METADATA[seriesProgress.selectedGames[seriesProgress.currentGameIndex]]?.name ?? 'Current Game'
      : 'Continue Series';

  // Verdict headline & action copy (strictly avoids "Series won!" unless actual BO3/BO5 series was won)
  const resultHeadline = useMemo(() => {
    if (isActualSeriesWon && state.winner === yourRole) return 'SERIES WON!';
    if (state.winner === yourRole) return 'YOU WIN!';
    if (state.winner === oppRole) return 'YOU LOSE';
    if (state.winner === 'draw') return 'DRAW';
    if (lastOutcome === 'win') return 'ROUND WON!';
    if (lastOutcome === 'loss') return 'ROUND LOST';
    return "IT'S A TIE!";
  }, [isActualSeriesWon, state.winner, yourRole, oppRole, lastOutcome]);

  const resultHeadlineClass =
    lastOutcome === 'win'
      ? 'text-[#32E6C5] drop-shadow-[0_0_24px_rgba(50,230,197,0.45)]'
      : lastOutcome === 'loss'
        ? 'text-[#F26457] drop-shadow-[0_0_24px_rgba(242,100,87,0.4)]'
        : 'text-[#E8A838] drop-shadow-[0_0_20px_rgba(232,168,56,0.35)]';

  const resultSubtitle = isDraftSeries && seriesProgress
    ? `Game ${seriesProgress.currentGameIndex + 1} · Best of ${state.bestOf} · ${state.history.length} round${state.history.length === 1 ? '' : 's'}`
    : `Best of ${state.bestOf} · ${state.history.length} round${state.history.length === 1 ? '' : 's'}`;

  const showResultScreen = phase !== 'counting' && (phase === 'reveal' || Boolean(state.winner));
  const canChangeBestOf = isBot && !isDraftSeries && state.history.length === 0 && !state.myChoice;

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftText.trim();
    if (!clean || !onSendChat) return;
    onSendChat(clean);
    setDraftText('');
  };

  return (
    <div className="relative w-full min-h-[100dvh] min-[900px]:h-[100dvh] min-[900px]:overflow-hidden overflow-x-hidden pb-[env(safe-area-inset-bottom)] flex flex-col justify-between bg-[#090D0C] text-[#F3F6F5] px-4 py-3 sm:px-6 sm:py-3.5 gap-2.5 select-none">
      {/* Subtle fixed tactical dot-grid + ambient teal/amber glow */}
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
        className="pointer-events-none fixed -top-28 -left-24 w-[420px] h-[420px] rounded-full bg-[#32E6C5]/[0.07] blur-[110px] z-0"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-28 -right-24 w-[420px] h-[420px] rounded-full bg-[#E8A838]/[0.07] blur-[110px] z-0"
      />

      {/* Confetti — ONLY when actual BO3/BO5 series is won */}
      {showResultScreen && isActualSeriesWon && !reducedMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden z-40"
        >
          {CONFETTI_PIECES.map((c, i) => (
            <span
              key={i}
              className="animate-rps-confetti absolute top-0 w-2.5 h-3.5 rounded-sm"
              style={
                {
                  left: c.left,
                  backgroundColor: c.color,
                  '--cx': c.cx,
                  '--cr': c.cr,
                  '--cd': c.cd,
                  '--cdel': c.cdel,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* 1. FULL-WIDTH HEADER WITH SERIES SCORE CENTERED */}
      <header className="relative z-20 w-full flex flex-wrap items-center justify-between gap-2 pb-1">
        {/* Left: Game title pill */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#26200D] border border-[#FACC15]/40 text-sm sm:text-lg font-black tracking-tight text-white">
          <span className="w-2 h-2 rounded-full bg-[#FACC15]" aria-hidden="true" />
          <span>Rock Paper Scissors</span>
        </div>

        {/* Center: Series Score + Floating Speech Pills */}
        <div className="relative order-last min-[900px]:order-none w-full min-[900px]:w-auto flex items-center justify-center gap-3 font-grotesk">
          <div className="inline-flex items-center gap-2.5 text-lg sm:text-xl font-black tracking-tight tabular-nums">
            <span className="text-[#32E6C5] inline-flex items-center gap-1.5">
              <span>YOU</span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={`hdr-you-${mySeriesVal}`}
                  initial={reducedMotion ? false : { y: 10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={reducedMotion ? undefined : { y: -10, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                >
                  {mySeriesVal}
                </motion.span>
              </AnimatePresence>
            </span>

            <span className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-[#8C9895] px-1">
              {centerHeaderLabel}
            </span>

            <span className="text-[#E8A838] inline-flex items-center gap-1.5">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={`hdr-opp-${oppSeriesVal}`}
                  initial={reducedMotion ? false : { y: 10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={reducedMotion ? undefined : { y: -10, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                >
                  {oppSeriesVal}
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
                animate={{ opacity: 1, y: 30, scale: 1 }}
                exit={{ opacity: 0, y: 40, scale: 0.9 }}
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
                animate={{ opacity: 1, y: 30, scale: 1 }}
                exit={{ opacity: 0, y: 40, scale: 0.9 }}
                className="pointer-events-none absolute right-0 top-0 z-30 max-w-[220px] truncate px-3 py-1 rounded-full bg-[#241D11]/95 border border-[#E8A838]/75 text-[11px] font-semibold text-[#F3F6F5] shadow-lg"
              >
                <span className="text-[#E8A838] font-bold mr-1">{opponentName}:</span>
                {floatingRivalBubble.text}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right: Controls */}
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
          {canChangeBestOf && (
            <div
              role="group"
              aria-label="Best of format"
              className="bg-white/[0.04] border border-white/10 rounded-full p-0.5 inline-flex items-center gap-0.5"
            >
              {([1, 3, 5] as RpsBestOf[]).map((bo) => (
                <button
                  key={bo}
                  type="button"
                  onClick={() => onMove({ action: 'restart', bestOf: bo })}
                  className={
                    state.bestOf === bo
                      ? 'px-2.5 py-1 text-xs font-bold text-emerald-300 bg-emerald-400/15 border border-emerald-400/35 rounded-full cursor-pointer'
                      : 'px-2.5 py-1 text-xs font-semibold text-white/50 hover:text-white/80 rounded-full transition-colors cursor-pointer'
                  }
                >
                  Bo{bo}
                </button>
              ))}
            </div>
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

      {/* Optional Bot Test Controls + Opponent Reconnect Banner */}
      {isBot && testControlsOpen && isDraftSeries && !state.winner && onSimOutcome && (
        <div className="relative z-20 rounded-[10px] bg-[#141918] border border-[#E8A838]/50 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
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
          className="relative z-20 rounded-[10px] bg-[#241C0E] border border-[#E8A838]/60 px-4 py-1.5 text-xs font-semibold text-[#E8A838] flex items-center justify-center gap-2"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>
            {opponentName} disconnected, {opponentStatus.graceSec ?? 3}s to return…
          </span>
        </div>
      )}

      {/* 2. 3-GAME SERIES STRIP */}
      <div
        className={`relative z-10 w-full grid gap-2 ${
          stripItems.length > 3
            ? 'grid-cols-1 sm:grid-cols-2 min-[900px]:grid-cols-5'
            : 'grid-cols-1 min-[900px]:grid-cols-3'
        }`}
      >
        {stripItems.map((item) => {
          const styleMap = {
            live: 'bg-[#0C1D1A] border-[#2C9C87] text-[#32E6C5]',
            mint: 'bg-[#0D211D] border-[#2C9C87] text-[#32E6C5]',
            next: 'bg-[#1A160D] border-[#9C7624] text-[#E8A838]',
            amber: 'bg-[#1A160D] border-[#9C7624] text-[#E8A838]',
            red: 'bg-[#1D1010] border-[#8F352E] text-[#F26457]',
            idle: 'bg-[#111514] border-[#222A28] text-[#8C9895]',
          } as const;

          return (
            <div
              key={item.key}
              className={`rounded-[10px] border px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-mono ${styleMap[item.tone]}`}
            >
              <span className="truncate font-semibold">{item.left}</span>
              <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider">
                {item.right}
              </span>
            </div>
          );
        })}
      </div>

      {/* 3. MAIN VIEWPORT STAGE: PICKING vs 3-2-1 vs RESULT */}
      <main className="relative z-10 w-full flex-1 min-h-0 flex flex-col justify-between gap-2.5">
        {!showResultScreen && phase === 'choose' && (
          <>
            {/* Top Score / Title / Circular Timer Bar */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="min-w-[72px] sm:min-w-[110px] text-left">
                <span className="font-mono text-sm sm:text-base font-extrabold tracking-wide text-[#32E6C5] tabular-nums inline-flex items-center gap-1">
                  <span>YOU ·</span>
                  <OdometerNumber value={myScore} />
                  <span>{myScore === 1 ? 'PT' : 'PTS'}</span>
                </span>
              </div>

              <div className="text-center flex flex-col items-center">
                <h1 className="font-grotesk text-2xl sm:text-4xl font-black tracking-tight uppercase text-[#F3F6F5] leading-none">
                  {state.myChoice ? 'THROW LOCKED' : 'PICK YOUR THROW'}
                </h1>
                <div className="mt-1.5 text-xs text-[#8C9895]">
                  Round {state.round} · Best of {state.bestOf} · ties replay
                </div>
                {state.oppLocked && !state.myChoice && (
                  <span className="mt-1.5 px-2.5 py-0.5 rounded-full bg-[#241C0E] border border-[#E8A838]/60 text-[11px] font-bold text-[#E8A838]">
                    {opponentName} locked in — confirm your throw!
                  </span>
                )}
              </div>

              <div className="min-w-[72px] sm:min-w-[110px] flex justify-end">
                <div
                  className={`relative w-12 h-12 flex items-center justify-center ${
                    urgentTimer && !reducedMotion ? 'animate-pulse' : ''
                  }`}
                  aria-label={state.myChoice ? 'Throw locked' : `${timeLeft} seconds left`}
                >
                  <svg viewBox="0 0 44 44" className="w-12 h-12 -rotate-90">
                    <circle
                      cx="22"
                      cy="22"
                      r="18"
                      fill="none"
                      stroke="#1F2725"
                      strokeWidth="3.5"
                    />
                    <circle
                      cx="22"
                      cy="22"
                      r="18"
                      fill="none"
                      stroke={state.myChoice ? '#32E6C5' : urgentTimer ? '#F26457' : '#32E6C5'}
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={state.myChoice ? 0 : ringOffset}
                      style={{ transition: 'stroke-dashoffset 0.9s linear, stroke 0.2s ease' }}
                    />
                  </svg>
                  <span
                    className={`absolute font-mono font-extrabold text-sm tabular-nums ${
                      urgentTimer ? 'text-[#F26457]' : 'text-[#F3F6F5]'
                    }`}
                  >
                    {state.myChoice ? 'OK' : timeLeft}
                  </span>
                </div>
              </div>
            </div>

            {/* 3 Large Cards (Rock 1, Paper 2, Scissors 3) */}
            <div className="flex-1 min-h-0 grid grid-cols-1 min-[900px]:grid-cols-3 gap-3 sm:gap-4 py-1">
              {CHOICES.map((c, idx) => {
                const isSelected = selectedChoice === c.id || state.myChoice === c.id;
                const isLocked = Boolean(state.myChoice);
                const fadeOutUnchosen = isLocked && state.myChoice !== c.id;

                return (
                  <motion.button
                    key={`${roundKey}-${c.id}`}
                    type="button"
                    disabled={isLocked}
                    initial={reducedMotion ? false : { opacity: 0, y: 24 }}
                    animate={{
                      opacity: fadeOutUnchosen ? 0.26 : 1,
                      y: 0,
                      scale: fadeOutUnchosen ? 0.98 : 1,
                    }}
                    whileHover={!isLocked && !reducedMotion ? { y: -6 } : undefined}
                    whileTap={!isLocked && !reducedMotion ? { scale: 0.985 } : undefined}
                    transition={{
                      opacity: { duration: 0.22 },
                      y: { duration: 0.34, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] },
                      scale: { duration: 0.2 },
                    }}
                    onClick={() => handleSelectCard(c.id)}
                    aria-label={`${c.label}, ${c.beats}, press ${c.hotkey}`}
                    aria-pressed={isSelected}
                    className={`group relative rounded-[18px] border p-5 flex flex-col items-center justify-center gap-2 min-h-[155px] min-[900px]:min-h-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#32E6C5] transition-colors duration-200 ${
                      isSelected
                        ? 'bg-gradient-to-b from-[#132E29] to-[#0D1614] border-[#32E6C5] shadow-[0_0_38px_-10px_rgba(50,230,197,0.5)]'
                        : isLocked
                          ? 'bg-[#101413] border-[#1F2725] cursor-not-allowed'
                          : 'bg-[#111615] hover:bg-[#141D1B] border-[#222A28] hover:border-[#32E6C5]/75 cursor-pointer'
                    }`}
                  >
                    {/* Top-left hotkey keycap */}
                    <span
                      className={`absolute top-3.5 left-3.5 w-7 h-7 rounded-[7px] font-mono text-xs font-bold flex items-center justify-center border transition-colors ${
                        isSelected
                          ? 'bg-[#102320] border-[#32E6C5]/80 text-[#32E6C5]'
                          : 'bg-[#171D1C] border-[#28312F] text-[#8C9895] group-hover:text-[#F3F6F5]'
                      }`}
                    >
                      {c.hotkey}
                    </span>

                    {/* Top-right Selected / Locked badge */}
                    {isSelected && (
                      <span className="absolute top-3.5 right-3.5 px-2.5 py-0.5 rounded-md bg-[#32E6C5] text-[#091311] font-mono text-[10px] font-extrabold uppercase tracking-wider">
                        {isLocked ? 'LOCKED' : 'SELECTED'}
                      </span>
                    )}

                    <div
                      className={`mb-2 transition-transform duration-200 ${
                        isSelected
                          ? 'text-[#32E6C5] scale-110'
                          : 'text-[#DCE5E2] group-hover:text-[#32E6C5] group-hover:scale-105'
                      }`}
                    >
                      <ChoiceIcon
                        choice={c.id}
                        className="w-16 h-16 sm:w-20 sm:h-20 min-[900px]:w-24 min-[900px]:h-24"
                      />
                    </div>

                    <span className="font-grotesk font-black text-2xl sm:text-3xl tracking-wide uppercase text-[#F3F6F5]">
                      {c.label}
                    </span>
                    <span className="text-xs text-[#8C9895] font-medium">{c.beats}</span>
                  </motion.button>
                );
              })}
            </div>

            {/* Bottom 3-Col Action Bar: Round History | Lock <Choice> CTA | Opp Hidden Status */}
            <div className="grid grid-cols-1 min-[900px]:grid-cols-3 gap-3 items-stretch pt-0.5">
              {/* History Mini Strip */}
              <div className="rounded-[12px] bg-[#111615] border border-[#222A28] px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="font-mono font-bold uppercase tracking-wider text-[#8C9895]">
                  History
                </span>
                {roundLogNewestFirst.length > 0 ? (
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-[#DCE5E2] truncate">
                      Round {roundLogNewestFirst[0].round}
                      {roundLogNewestFirst[0].myThrow && roundLogNewestFirst[0].oppThrow
                        ? ` · ${capChoice(roundLogNewestFirst[0].myThrow)} vs ${capChoice(
                            roundLogNewestFirst[0].oppThrow,
                          )}`
                        : ''}
                    </span>
                    <span
                      className={`font-mono font-extrabold uppercase shrink-0 ${
                        roundLogNewestFirst[0].outcome === 'win'
                          ? 'text-[#32E6C5]'
                          : roundLogNewestFirst[0].outcome === 'loss'
                            ? 'text-[#F26457]'
                            : 'text-[#8C9895]'
                      }`}
                    >
                      {roundLogNewestFirst[0].outcome === 'win'
                        ? 'WIN'
                        : roundLogNewestFirst[0].outcome === 'loss'
                          ? 'LOSE'
                          : 'DRAW'}
                    </span>
                  </div>
                ) : (
                  <span className="text-[#8C9895]/80">Round 1 in progress</span>
                )}
              </div>

              {/* Lock CTA (with Explain-Disabled Helper) */}
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  disabled={Boolean(state.myChoice || !selectedChoice)}
                  onClick={() => handleLock()}
                  className={`h-12 sm:h-[52px] rounded-[12px] font-grotesk font-black text-base tracking-wide uppercase transition-all cursor-pointer flex items-center justify-center gap-2 ${
                    state.myChoice
                      ? 'bg-[#102824] border border-[#32E6C5]/70 text-[#32E6C5] cursor-default'
                      : selectedChoice
                        ? 'bg-[#32E6C5] hover:bg-[#4AEFD1] text-[#081311] shadow-[0_0_26px_-6px_rgba(50,230,197,0.65)]'
                        : 'bg-[#161C1B] border border-[#262F2D] text-[#8C9895] cursor-not-allowed'
                  }`}
                >
                  {state.myChoice
                    ? `LOCKED ${state.myChoice.toUpperCase()} · WAITING FOR ${opponentName.toUpperCase()}…`
                    : selectedChoice
                      ? `LOCK ${selectedChoice.toUpperCase()} ↵`
                      : 'SELECT ROCK, PAPER OR SCISSORS'}
                </button>
                {!state.myChoice && !selectedChoice && (
                  <span className="text-[10px] text-center text-[#8C9895]">
                    Choose Rock (1), Paper (2), or Scissors (3) above to enable Lock.
                  </span>
                )}
              </div>

              {/* Opponent Status (Throw always hidden until both locked) */}
              <div className="rounded-[12px] bg-[#111615] border border-[#222A28] px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-mono">
                <span className="font-bold text-[#E8A838] truncate">
                  {opponentName.toUpperCase()} · {oppScore} {oppScore === 1 ? 'PT' : 'PTS'}
                </span>
                <span
                  className={`shrink-0 ${
                    state.oppLocked ? 'text-[#E8A838] font-bold' : 'text-[#8C9895]'
                  }`}
                >
                  {state.oppLocked ? '• locked · hidden' : '• choosing.. hidden'}
                </span>
              </div>
            </div>
          </>
        )}

        {/* PHASE: 3-2-1 COUNTDOWN BEFORE REVEAL */}
        {phase === 'counting' && (
          <div className="flex-1 min-h-0 grid grid-cols-1 min-[900px]:grid-cols-3 gap-4 items-center py-4">
            {/* Hidden left card back */}
            <div className="h-full min-h-[200px] max-h-[380px] rounded-[18px] bg-[#101817] border border-[#246E61] flex flex-col items-center justify-center gap-3">
              <span className="px-3 py-1 rounded-full bg-[#102320] border border-[#246E61] font-mono text-[11px] font-bold uppercase tracking-wider text-[#32E6C5]">
                YOU · LOCKED
              </span>
              <div className="w-16 h-16 rounded-2xl border-2 border-dashed border-[#32E6C5]/40 flex items-center justify-center font-grotesk font-black text-2xl text-[#32E6C5]/70">
                ?
              </div>
            </div>

            {/* 3-2-1 Center Pulse */}
            <div className="flex flex-col items-center justify-center gap-3 py-6">
              <div
                key={countdownStep}
                className="animate-rps-countdown-pop w-24 h-24 rounded-full bg-[#102320] border-2 border-[#32E6C5] shadow-[0_0_36px_-6px_rgba(50,230,197,0.55)] flex items-center justify-center"
              >
                <span className="font-grotesk font-black text-5xl text-[#32E6C5] tabular-nums">
                  {countdownStep}
                </span>
              </div>
              <span className="font-mono text-xs uppercase tracking-[0.2em] text-[#8C9895]">
                Revealing throws…
              </span>
            </div>

            {/* Hidden right card back */}
            <div className="h-full min-h-[200px] max-h-[380px] rounded-[18px] bg-[#16140F] border border-[#5B451B] flex flex-col items-center justify-center gap-3">
              <span className="px-3 py-1 rounded-full bg-[#241C0E] border border-[#E8A838]/40 font-mono text-[11px] font-bold uppercase tracking-wider text-[#E8A838]">
                {opponentName.toUpperCase()} · LOCKED
              </span>
              <div className="w-16 h-16 rounded-2xl border-2 border-dashed border-[#E8A838]/40 flex items-center justify-center font-grotesk font-black text-2xl text-[#E8A838]/70">
                ?
              </div>
            </div>
          </div>
        )}

        {/* PHASE: RESULT SCREEN (3 COLUMNS: MY THROW | VERDICT + CTA + HISTORY + SHARE | OPP THROW) */}
        {showResultScreen && (
          <div
            key={`reveal-${revealKey}`}
            className="flex-1 min-h-0 grid grid-cols-1 min-[900px]:grid-cols-[1fr_minmax(320px,1.05fr)_1fr] gap-4 py-1 items-stretch"
          >
            {/* Column 1: My Throw Card */}
            <div
              style={{ perspective: '900px' }}
              className="flex flex-col min-h-[220px] min-[900px]:min-h-0"
            >
              <div
                className={`animate-rps-left-in relative flex-1 rounded-[18px] border p-5 flex flex-col items-center justify-between transition-all duration-300 ${
                  lastOutcome === 'win'
                    ? 'bg-gradient-to-b from-[#0E2722] to-[#0B1715] border-[#32E6C5] shadow-[0_0_48px_-12px_rgba(50,230,197,0.45)]'
                    : lastOutcome === 'loss'
                      ? 'bg-[#101413] border-[#222A28] opacity-50'
                      : 'bg-[#121716] border-[#333E3B]'
                }`}
              >
                <span
                  className={`px-3 py-1 rounded-md font-mono text-[11px] font-extrabold uppercase tracking-wider ${
                    lastOutcome === 'win'
                      ? 'bg-[#32E6C5] text-[#081311]'
                      : 'bg-[#171D1C] border border-[#2A3330] text-[#8C9895]'
                  }`}
                >
                  {lastOutcome === 'win' ? 'YOU · WINNER' : 'YOU'}
                </span>

                <div className="flex flex-col items-center justify-center gap-3 my-2">
                  {lastMyChoice ? (
                    <>
                      <div className={lastOutcome === 'loss' ? 'text-[#6E7A77]' : 'text-[#32E6C5]'}>
                        <ChoiceIcon
                          choice={lastMyChoice}
                          className="w-20 h-20 sm:w-24 sm:h-24 min-[900px]:w-28 min-[900px]:h-28"
                        />
                      </div>
                      <span
                        className={`font-grotesk font-black text-3xl sm:text-4xl uppercase tracking-wide ${
                          lastOutcome === 'loss' ? 'text-[#8C9895]' : 'text-[#32E6C5]'
                        }`}
                      >
                        {lastMyChoice}
                      </span>
                    </>
                  ) : (
                    <span className="font-grotesk font-bold text-xl uppercase text-[#8C9895]">
                      Match Complete
                    </span>
                  )}
                </div>

                <span
                  className={`font-grotesk font-black text-xl sm:text-2xl tabular-nums ${
                    lastOutcome === 'win' ? 'text-[#32E6C5]' : 'text-[#8C9895]'
                  }`}
                >
                  {displayMyScore} {displayMyScore === 1 ? 'PT' : 'PTS'}
                </span>
              </div>
            </div>

            {/* Column 2: Result Verdict + Single Action + Scrollable History Panel + Share */}
            <div className="flex flex-col items-center justify-center gap-3 px-1 min-h-0">
              <motion.div
                initial={reducedMotion ? false : { opacity: 0, scale: 0.82 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 22 }}
                className="text-center space-y-1"
              >
                <h1
                  className={`font-grotesk text-4xl sm:text-5xl font-black uppercase tracking-tight leading-none ${resultHeadlineClass}`}
                >
                  {resultHeadline}
                </h1>
                <p className="text-xs text-[#8C9895] font-mono">{resultSubtitle}</p>
              </motion.div>

              {lastMyChoice && lastOppChoice && lastOutcome && (
                <div className="font-grotesk font-extrabold text-sm sm:text-base uppercase tracking-wider text-center">
                  {lastOutcome === 'draw' ? (
                    <span className="text-[#E8A838]">
                      BOTH THREW {lastMyChoice.toUpperCase()} · REPLAY ROUND
                    </span>
                  ) : (
                    <>
                      <span className={lastOutcome === 'win' ? 'text-[#32E6C5]' : 'text-[#E8A838]'}>
                        {(lastOutcome === 'win' ? lastMyChoice : lastOppChoice).toUpperCase()}
                      </span>{' '}
                      <span className="text-[#F3F6F5]">
                        {getWinVerb(lastOutcome === 'win' ? lastMyChoice : lastOppChoice)}
                      </span>{' '}
                      <span className={lastOutcome === 'win' ? 'text-[#E8A838]' : 'text-[#32E6C5]'}>
                        {(lastOutcome === 'win' ? lastOppChoice : lastMyChoice).toUpperCase()}
                      </span>
                    </>
                  )}
                </div>
              )}

              {/* Primary CTA Button (Pulses once on result) */}
              {!state.winner ? (
                <button
                  type="button"
                  onClick={handleNextRound}
                  className="animate-rps-pulse-once w-full max-w-[360px] h-12 rounded-[12px] bg-[#32E6C5] hover:bg-[#49EBD0] text-[#081311] font-grotesk font-black text-sm sm:text-base uppercase tracking-wide transition-colors cursor-pointer"
                >
                  {lastOutcome === 'draw' ? 'REPLAY ROUND →' : `NEXT ROUND (ROUND ${state.round}) →`}
                </button>
              ) : isDraftSeries && !isActualSeriesEnded && onNextSeriesGame ? (
                <button
                  type="button"
                  onClick={onNextSeriesGame}
                  className="animate-rps-pulse-once w-full max-w-[360px] h-12 rounded-[12px] bg-[#32E6C5] hover:bg-[#49EBD0] text-[#081311] font-grotesk font-black text-sm sm:text-base uppercase tracking-wide transition-colors cursor-pointer"
                >
                  {lastGameWinner === 'draw'
                    ? `REPLAY: ${nextSeriesGameName.toUpperCase()} (DRAW) →`
                    : `NEXT GAME: ${nextSeriesGameName.toUpperCase()} →`}
                </button>
              ) : isActualSeriesEnded ? (
                <button
                  type="button"
                  onClick={() => {
                    revealCompletedSentRef.current = true;
                    onRevealComplete?.();
                  }}
                  className="animate-rps-pulse-once w-full max-w-[360px] h-12 rounded-[12px] bg-[#32E6C5] hover:bg-[#49EBD0] text-[#081311] font-grotesk font-black text-sm sm:text-base uppercase tracking-wide transition-colors cursor-pointer"
                >
                  VIEW SERIES RESULT →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onMove({ action: 'restart', bestOf: state.bestOf })}
                  className="animate-rps-pulse-once w-full max-w-[360px] h-12 rounded-[12px] bg-[#32E6C5] hover:bg-[#49EBD0] text-[#081311] font-grotesk font-black text-sm sm:text-base uppercase tracking-wide transition-colors cursor-pointer"
                >
                  PLAY AGAIN →
                </button>
              )}

              {/* Scrollable History Panel (Newest First, Includes Ties as Draw) */}
              <div className="w-full max-w-[360px] rounded-[12px] bg-[#111615] border border-[#232B29] p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="font-bold uppercase tracking-wider text-[#8C9895]">
                    HISTORY
                  </span>
                  <div className="flex items-center gap-2.5 text-[10px]">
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

                <div className="max-h-[135px] min-[900px]:max-h-[155px] overflow-y-auto space-y-1.5 pr-0.5">
                  {roundLogNewestFirst.length === 0 ? (
                    <div className="py-3 text-center text-xs text-[#8C9895]">
                      No rounds recorded
                    </div>
                  ) : (
                    roundLogNewestFirst.map((entry) => {
                      const label =
                        entry.outcome === 'win'
                          ? 'WIN'
                          : entry.outcome === 'loss'
                            ? 'LOSE'
                            : 'DRAW';
                      const labelColor =
                        entry.outcome === 'win'
                          ? 'text-[#32E6C5]'
                          : entry.outcome === 'loss'
                            ? 'text-[#F26457]'
                            : 'text-[#8C9895]';

                      return (
                        <div
                          key={entry.seq}
                          className="rounded-[8px] bg-[#161D1B] border border-[#232C29] px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="text-[#DCE5E2] truncate">
                            Round {entry.round}
                            {entry.myThrow && entry.oppThrow
                              ? ` · ${capChoice(entry.myThrow)} vs ${capChoice(entry.oppThrow)}`
                              : ''}
                          </span>
                          <span className={`font-mono font-extrabold text-[11px] shrink-0 ${labelColor}`}>
                            {label}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Share Spoiler-Free Link */}
              <button
                type="button"
                onClick={handleCopyShare}
                className="inline-flex items-center gap-1.5 text-xs text-[#8C9895] hover:text-[#F3F6F5] transition-colors cursor-pointer py-0.5"
              >
                {copiedShare ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#32E6C5]" />
                    <span className="text-[#32E6C5] font-semibold">Copied spoiler-free card!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share spoiler-free result</span>
                  </>
                )}
              </button>
            </div>

            {/* Column 3: Opponent Throw Card */}
            <div
              style={{ perspective: '900px' }}
              className="flex flex-col min-h-[220px] min-[900px]:min-h-0"
            >
              <div
                className={`animate-rps-right-in relative flex-1 rounded-[18px] border p-5 flex flex-col items-center justify-between transition-all duration-300 ${
                  lastOutcome === 'loss'
                    ? 'bg-gradient-to-b from-[#271F0E] to-[#171209] border-[#E8A838] shadow-[0_0_48px_-12px_rgba(232,168,56,0.45)]'
                    : lastOutcome === 'win'
                      ? 'bg-[#12110E] border-[#332B1A] opacity-55'
                      : 'bg-[#121716] border-[#333E3B]'
                }`}
              >
                <span
                  className={`px-3 py-1 rounded-md font-mono text-[11px] font-extrabold uppercase tracking-wider ${
                    lastOutcome === 'loss'
                      ? 'bg-[#E8A838] text-[#140F06]'
                      : 'bg-[#1D1912] border border-[#3E331D] text-[#E8A838]'
                  }`}
                >
                  {lastOutcome === 'loss'
                    ? `${opponentName.toUpperCase()} · WINNER`
                    : opponentName.toUpperCase()}
                </span>

                <div className="flex flex-col items-center justify-center gap-3 my-2">
                  {lastOppChoice ? (
                    <>
                      <div className={lastOutcome === 'win' ? 'text-[#9B7732]' : 'text-[#E8A838]'}>
                        <ChoiceIcon
                          choice={lastOppChoice}
                          className="w-20 h-20 sm:w-24 sm:h-24 min-[900px]:w-28 min-[900px]:h-28"
                        />
                      </div>
                      <span
                        className={`font-grotesk font-black text-3xl sm:text-4xl uppercase tracking-wide ${
                          lastOutcome === 'win' ? 'text-[#9B7732]' : 'text-[#E8A838]'
                        }`}
                      >
                        {lastOppChoice}
                      </span>
                    </>
                  ) : (
                    <span className="font-grotesk font-bold text-xl uppercase text-[#8C9895]">
                      Match Complete
                    </span>
                  )}
                </div>

                <span
                  className={`font-grotesk font-black text-xl sm:text-2xl tabular-nums ${
                    lastOutcome === 'loss' ? 'text-[#E8A838]' : 'text-[#C28D2E]'
                  }`}
                >
                  {displayOppScore} {displayOppScore === 1 ? 'PT' : 'PTS'}
                </span>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* 4. QUICK CHAT ALONG BOTTOM */}
      <footer className="relative z-20 w-full flex flex-wrap items-center justify-between gap-2 pt-0.5">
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
          <ChevronUp
            className={`w-3.5 h-3.5 transition-transform duration-200 ${chatOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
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
                      {chatMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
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
                        <span className={`font-bold mr-1.5 ${isYou ? 'text-[#32E6C5]' : 'text-[#E8A838]'}`}>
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

      {/* ? RULES MODAL (Shown ONLY when '? Rules' is clicked and on first visit) */}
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
                  How Rock Paper Scissors works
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
                  Shortcuts: [1] Rock · [2] Paper · [3] Scissors · [Enter] Lock / Next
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
