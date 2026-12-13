import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import { sound } from '../../lib/sound';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';

export type PlayerRole = 'A' | 'B';

export type RpsChoice = 'rock' | 'paper' | 'scissors';
export type RpsBestOf = 1 | 3 | 5;

export interface RpsPublicState {
  round: number;
  bestOf: RpsBestOf;
  scores: { A: number; B: number };
  myChoice: RpsChoice | null;
  oppLocked: boolean;
  lastRound: { A: RpsChoice; B: RpsChoice; winner: PlayerRole | 'draw' } | null;
  history: (PlayerRole | 'draw')[];
  winner: PlayerRole | null;
}

interface Props {
  state: RpsPublicState;
  yourRole: PlayerRole;
  opponentName: string;
  seriesScores: { A: number; B: number };
  sentReaction?: string | null;
  lastReaction?: string | null;
  onLeave: () => void;
  onRevealComplete?: () => void;
  onMove: (move: unknown) => void;
}

const CHOICES: {
  id: RpsChoice;
  label: string;
  beats: string;
  hotkey: '1' | '2' | '3';
}[] = [
  { id: 'rock', label: 'Rock', beats: 'crushes Scissors', hotkey: '1' },
  { id: 'paper', label: 'Paper', beats: 'covers Rock', hotkey: '2' },
  { id: 'scissors', label: 'Scissors', beats: 'cuts Paper', hotkey: '3' },
];

const TURN_SECONDS = 10;

function ChoiceIcon({
  choice,
  className = 'w-11 h-11',
}: {
  choice: RpsChoice;
  className?: string;
}) {
  if (choice === 'rock') {
    return (
      <svg
        viewBox="0 0 48 48"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M16 9L32 8L41 19L37 35L21 40L9 31L10 17L16 9Z"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path
          d="M16 9L22 21L32 8M22 21L41 19M22 21L21 40M9 31L22 21"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (choice === 'paper') {
    return (
      <svg
        viewBox="0 0 48 48"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M13 7H29L36 14V41H13V7Z"
          stroke="currentColor"
          strokeWidth="2.6"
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
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="15" cy="34" r="6" stroke="currentColor" strokeWidth="2.6" />
      <circle cx="33" cy="34" r="6" stroke="currentColor" strokeWidth="2.6" />
      <path
        d="M19 29L34 10M29 29L14 10"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function getActionReason(
  myChoice: RpsChoice,
  oppChoice: RpsChoice,
  outcome: 'win' | 'loss' | 'draw',
): string {
  if (outcome === 'draw') {
    const cap = myChoice.charAt(0).toUpperCase() + myChoice.slice(1);
    return `Both threw ${cap}`;
  }
  const winning = outcome === 'win' ? myChoice : oppChoice;
  if (winning === 'rock') return 'Rock crushes Scissors';
  if (winning === 'paper') return 'Paper covers Rock';
  return 'Scissors cuts Paper';
}

export function RpsBoard({
  state,
  yourRole,
  opponentName,
  seriesScores,
  sentReaction,
  lastReaction,
  onLeave,
  onRevealComplete,
  onMove,
}: Props) {
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const myScore = state.scores[yourRole];
  const oppScore = state.scores[oppRole];
  const mySeries = seriesScores[yourRole];
  const oppSeries = seriesScores[oppRole];
  const neededWins = Math.ceil(state.bestOf / 2);

  // Track reveal / countdown / series-end modal phases
  const [phase, setPhase] = useState<'choose' | 'counting' | 'reveal'>('choose');
  const [countdownStep, setCountdownStep] = useState<3 | 2 | 1>(3);
  const [showSeriesModal, setShowSeriesModal] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number>(TURN_SECONDS);

  const prevHistoryLenRef = useRef<number>(state.history.length);
  const prevLastRoundRef = useRef<typeof state.lastRound>(state.lastRound);
  const autoPickedRoundRef = useRef<string | null>(null);

  const finalWinInfo: WinInfo | null = useMemo(() => {
    if (!state.winner || phase !== 'reveal' || !state.lastRound) return null;
    const myLast = state.lastRound[yourRole];
    const oppLast = state.lastRound[oppRole];
    const outcome = state.lastRound.winner === yourRole ? 'win' : state.lastRound.winner === 'draw' ? 'draw' : 'loss';
    return {
      winner: state.winner,
      reason: getActionReason(myLast, oppLast, outcome),
    };
  }, [state.winner, phase, state.lastRound, yourRole, oppRole]);

  const { reducedMotion, skip: skipFinalReveal } = useRevealThenResult(
    finalWinInfo,
    2000,
    {
      onResult: () => {
        setShowSeriesModal(true);
        onRevealComplete?.();
      },
    },
  );

  // Detect when a round just resolved
  useEffect(() => {
    const historyGrew = state.history.length > prevHistoryLenRef.current;
    const roundChanged =
      state.lastRound !== null && state.lastRound !== prevLastRoundRef.current;

    if ((historyGrew || roundChanged) && state.lastRound && state.myChoice === null) {
      prevHistoryLenRef.current = state.history.length;
      prevLastRoundRef.current = state.lastRound;
      setShowSeriesModal(false);
      setPhase('counting');
      setCountdownStep(3);

      const t1 = window.setTimeout(() => setCountdownStep(2), 180);
      const t2 = window.setTimeout(() => setCountdownStep(1), 360);
      const t3 = window.setTimeout(() => {
        setPhase('reveal');
        const rw = state.lastRound?.winner;
        if (rw === yourRole) sound.win();
        else if (rw === 'draw') sound.draw();
        else sound.lose();
      }, 560);

      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
        window.clearTimeout(t3);
      };
    }

    // Detect full restart / new game
    if (state.history.length === 0 && state.lastRound === null) {
      prevHistoryLenRef.current = 0;
      prevLastRoundRef.current = null;
      autoPickedRoundRef.current = null;
      setShowSeriesModal(false);
      setPhase('choose');
      setTimeLeft(TURN_SECONDS);
    }
  }, [state.history.length, state.lastRound, state.myChoice, yourRole]);

  // Reset countdown timer whenever entering choose phase or new round
  const roundKey = `${state.round}-${state.history.length}`;
  useEffect(() => {
    if (phase === 'choose' && !state.myChoice && !state.winner) {
      setTimeLeft(TURN_SECONDS);
    }
  }, [phase, roundKey, state.myChoice, state.winner]);

  const handlePick = useCallback(
    (choice: RpsChoice) => {
      if (phase !== 'choose' || state.myChoice || state.winner) return;
      sound.tick();
      onMove({ choice });
    },
    [phase, state.myChoice, state.winner, onMove],
  );

  // 10s pick timer with random auto-pick on expiry
  useEffect(() => {
    if (phase !== 'choose' || state.myChoice || state.winner) return;
    if (timeLeft <= 0) {
      if (autoPickedRoundRef.current !== roundKey) {
        autoPickedRoundRef.current = roundKey;
        const randomChoice = CHOICES[Math.floor(Math.random() * CHOICES.length)].id;
        onMove({ choice: randomChoice });
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [phase, state.myChoice, state.winner, timeLeft, roundKey, onMove]);

  const handleNextRound = useCallback(() => {
    if (state.winner) {
      skipFinalReveal();
      setShowSeriesModal(true);
      onRevealComplete?.();
    } else {
      setPhase('choose');
      setTimeLeft(TURN_SECONDS);
    }
  }, [state.winner, skipFinalReveal, onRevealComplete]);

  // Keyboard shortcuts: 1/2/3 to pick, Enter/Space on reveal to advance
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (phase === 'choose' && !state.myChoice && !state.winner) {
        if (e.key === '1') handlePick('rock');
        else if (e.key === '2') handlePick('paper');
        else if (e.key === '3') handlePick('scissors');
      } else if (phase === 'reveal' && !showSeriesModal && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleNextRound();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, state.myChoice, state.winner, showSeriesModal, handlePick, handleNextRound]);

  const statusText = useMemo(() => {
    if (state.myChoice && !state.oppLocked) return `Waiting for ${opponentName}…`;
    if (state.oppLocked && !state.myChoice) return `${opponentName} has locked in. Your move.`;
    return 'Pick your move before the timer runs out.';
  }, [state.myChoice, state.oppLocked, opponentName]);

  const lastMyChoice = state.lastRound ? state.lastRound[yourRole] : null;
  const lastOppChoice = state.lastRound ? state.lastRound[oppRole] : null;
  const lastOutcome: 'win' | 'loss' | 'draw' | null = state.lastRound
    ? state.lastRound.winner === 'draw'
      ? 'draw'
      : state.lastRound.winner === yourRole
        ? 'win'
        : 'loss'
    : null;

  const isBotMatch = opponentName === 'AtlasBot';
  const canChangeBestOf = isBotMatch && state.history.length === 0 && !state.myChoice;

  const timerPct = Math.max(0, Math.min(100, (timeLeft / TURN_SECONDS) * 100));

  return (
    <div className="w-full max-w-3xl mx-auto flex flex-col items-center gap-6 py-2">
      {/* Screen-reader live announcements */}
      <div className="sr-only" aria-live="polite">
        {phase === 'choose'
          ? `Round ${state.round}. ${statusText}`
          : phase === 'reveal' && lastOutcome
            ? lastOutcome === 'win'
              ? 'You win the round!'
              : lastOutcome === 'loss'
                ? `${opponentName} wins the round!`
                : 'Tie, go again!'
            : ''}
      </div>

      {/* Round & Best-Of Pill */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#10302b] border border-[#2dd4bf]/35 text-xs font-medium text-[#eaf3ee]">
          <span className="font-semibold text-[#eaf3ee]">Round {state.round}</span>
          <span className="text-[#a8bdb4]">First to {neededWins} {neededWins === 1 ? 'win' : 'wins'}</span>
        </div>

        {isBotMatch && (
          <div
            className="inline-flex items-center gap-1 p-1 rounded-full bg-[#151c19] border border-[#2a3a34]"
            role="group"
            aria-label="Best of series length"
          >
            {([1, 3, 5] as RpsBestOf[]).map((bo) => {
              const active = state.bestOf === bo;
              return (
                <button
                  key={bo}
                  type="button"
                  disabled={!canChangeBestOf && !active}
                  onClick={() => {
                    if (!active && canChangeBestOf) {
                      onMove({ action: 'restart', bestOf: bo });
                    }
                  }}
                  title={
                    canChangeBestOf
                      ? `Switch to Best of ${bo}`
                      : 'Finish or restart round to change format'
                  }
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#2dd4bf] text-[#04201c]'
                      : canChangeBestOf
                        ? 'text-[#a8bdb4] hover:text-[#eaf3ee]'
                        : 'text-[#a8bdb4]/40 cursor-not-allowed'
                  }`}
                >
                  Bo{bo}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Score Cards (shown in Choose & Counting phases, matching reference) */}
      {phase !== 'reveal' && (
        <div className="w-full max-w-xl flex items-center justify-center gap-4 sm:gap-6">
          {/* You Score Card */}
          <div className="relative flex-1 flex items-center justify-between px-4 py-3 rounded-2xl bg-[#151c19] border-2 border-[#2dd4bf]/60 shadow-[0_0_24px_rgba(45,212,191,0.1)]">
            {sentReaction && (
              <div className="absolute -top-7 left-3 px-2.5 py-0.5 rounded-full bg-[#2dd4bf] text-[#04201c] text-xs font-bold shadow-md animate-bounce">
                {sentReaction}
              </div>
            )}
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#2dd4bf] text-[#04201c] font-grotesk font-bold text-base flex items-center justify-center shrink-0">
                Y
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-[#eaf3ee]">You</span>
                <div className="flex items-center gap-1.5 mt-1" aria-label={`You have ${myScore} of ${neededWins} wins`}>
                  {Array.from({ length: neededWins }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`w-2.5 h-2.5 rounded-full transition-colors ${
                        idx < myScore
                          ? 'bg-[#2dd4bf]'
                          : 'border border-[#3f554b] bg-transparent'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
            <span className="font-grotesk font-bold text-3xl text-[#2dd4bf] tabular-nums">
              {myScore}
            </span>
          </div>

          <span className="font-grotesk font-bold text-xs tracking-widest text-[#a8bdb4]">
            VS
          </span>

          {/* AtlasBot Score Card */}
          <div className="relative flex-1 flex items-center justify-between px-4 py-3 rounded-2xl bg-[#151c19] border border-[#2a3a34]">
            {lastReaction && (
              <div className="absolute -top-7 right-3 px-2.5 py-0.5 rounded-full bg-[#ffb547] text-[#2b1a00] text-xs font-bold shadow-md animate-bounce">
                {lastReaction}
              </div>
            )}
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#ffb547] text-[#2b1a00] font-grotesk font-bold text-base flex items-center justify-center shrink-0">
                {opponentName.charAt(0).toUpperCase()}
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-[#eaf3ee]">{opponentName}</span>
                <div className="flex items-center gap-1.5 mt-1" aria-label={`${opponentName} has ${oppScore} of ${neededWins} wins`}>
                  {Array.from({ length: neededWins }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`w-2.5 h-2.5 rounded-full transition-colors ${
                        idx < oppScore
                          ? 'bg-[#ffb547]'
                          : 'border border-[#3f554b] bg-transparent'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
            <span className="font-grotesk font-bold text-3xl text-[#ffb547] tabular-nums">
              {oppScore}
            </span>
          </div>
        </div>
      )}

      {/* PHASE 1: CHOOSE */}
      {phase === 'choose' && (
        <>
          {/* Lock-in Status */}
          <p
            className={`text-sm font-medium flex items-center gap-2 ${
              state.oppLocked && !state.myChoice
                ? 'text-[#ffb547]'
                : state.myChoice
                  ? 'text-[#2dd4bf]'
                  : 'text-[#a8bdb4]'
            }`}
          >
            {state.oppLocked && !state.myChoice && (
              <span aria-hidden="true" className="text-xs">🔒</span>
            )}
            <span>{statusText}</span>
          </p>

          {/* 3 Large Choice Cards */}
          <div className="w-full max-w-2xl grid grid-cols-3 gap-3 sm:gap-5">
            {CHOICES.map((c) => {
              const selected = state.myChoice === c.id;
              const disabled = Boolean(state.myChoice || state.winner);
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handlePick(c.id)}
                  aria-label={`${c.label}, ${c.beats}, press ${c.hotkey}`}
                  aria-pressed={selected}
                  className={`group relative flex flex-col items-center justify-center px-3 py-6 sm:py-8 rounded-2xl border-2 transition-all duration-150 min-h-[150px] sm:min-h-[180px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2dd4bf] ${
                    selected
                      ? 'bg-[#10302b] border-[#2dd4bf] shadow-[0_0_28px_rgba(45,212,191,0.22)] -translate-y-0.5'
                      : disabled
                        ? 'bg-[#151c19]/70 border-[#2a3a34] opacity-55 cursor-not-allowed'
                        : 'bg-[#151c19] border-[#2a3a34] hover:border-[#2dd4bf] hover:bg-[#10302b]/60 hover:-translate-y-0.5 cursor-pointer'
                  }`}
                >
                  {/* Keyboard badge */}
                  <span
                    className={`absolute top-2.5 right-2.5 w-6 h-6 rounded-md text-xs font-bold flex items-center justify-center border transition-colors ${
                      selected
                        ? 'bg-[#2dd4bf] text-[#04201c] border-[#2dd4bf]'
                        : 'bg-[#18221e] text-[#a8bdb4] border-[#2a3a34] group-hover:border-[#2dd4bf]/60 group-hover:text-[#eaf3ee]'
                    }`}
                  >
                    {c.hotkey}
                  </span>

                  <div
                    className={`mb-3 transition-transform duration-150 ${
                      selected
                        ? 'text-[#2dd4bf] scale-110'
                        : 'text-[#2dd4bf]/90 group-hover:text-[#2dd4bf] group-hover:scale-105'
                    }`}
                  >
                    <ChoiceIcon choice={c.id} className="w-11 h-11 sm:w-12 sm:h-12" />
                  </div>

                  <span className="font-grotesk font-bold text-base sm:text-lg text-[#eaf3ee]">
                    {c.label}
                  </span>
                  <span className="mt-1 text-[11px] sm:text-xs text-[#a8bdb4]">
                    {c.beats}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Countdown Timer Bar */}
          <div className="w-full max-w-md flex items-center gap-3">
            <div className="flex-1 h-1.5 rounded-full bg-[#1f2b26] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-1000 ease-linear ${
                  timeLeft <= 3 ? 'bg-[#ffb547]' : 'bg-[#2dd4bf]'
                }`}
                style={{ width: `${timerPct}%` }}
              />
            </div>
            <span
              className={`text-xs font-semibold tabular-nums min-w-[44px] text-right ${
                timeLeft <= 3 ? 'text-[#ffb547]' : 'text-[#a8bdb4]'
              }`}
            >
              {state.myChoice ? 'Locked' : `${timeLeft}s left`}
            </span>
          </div>
        </>
      )}

      {/* PHASE 2: 3-2-1 SHAKE REVEAL ANIMATION */}
      {phase === 'counting' && (
        <div className="animate-phase-fade w-full max-w-md py-14 flex flex-col items-center justify-center gap-3">
          <div className="w-24 h-24 rounded-full bg-[#10302b] border-2 border-[#2dd4bf] flex items-center justify-center shadow-[0_0_32px_rgba(45,212,191,0.25)] transition-transform duration-200 scale-105">
            <span className="font-grotesk font-bold text-4xl text-[#2dd4bf] tabular-nums">
              {countdownStep}
            </span>
          </div>
          <p className="text-sm font-medium text-[#a8bdb4]">Revealing throws…</p>
        </div>
      )}

      {/* PHASE 3: REVEAL */}
      {phase === 'reveal' && lastMyChoice && lastOppChoice && lastOutcome && (
        <div className="w-full max-w-2xl flex flex-col items-center gap-6">
          {/* Side-by-side picks */}
          <div className="w-full flex items-center justify-center gap-4 sm:gap-8">
            {/* YOU */}
            <div
              className={`animate-rps-left-in flex-1 max-w-[230px] aspect-[4/3.6] rounded-3xl p-5 flex flex-col items-center justify-center gap-3 border-2 transition-all duration-300 ${
                lastOutcome === 'win'
                  ? `bg-[#10302b] border-[#2dd4bf] shadow-[0_0_32px_rgba(45,212,191,0.28)] ${!reducedMotion ? 'animate-pulse' : ''}`
                  : lastOutcome === 'loss'
                    ? 'bg-[#151c19] border-[#2dd4bf]/40 opacity-50'
                    : 'bg-[#151c19] border-[#2dd4bf]/70'
              }`}
            >
              <span className="text-[11px] font-bold tracking-widest uppercase text-[#2dd4bf]">
                YOU
              </span>
              <div className="text-[#2dd4bf]">
                <ChoiceIcon choice={lastMyChoice} className="w-14 h-14 sm:w-16 sm:h-16" />
              </div>
              <span className="font-grotesk font-bold text-xl text-[#eaf3ee] capitalize">
                {lastMyChoice}
              </span>
            </div>

            <div className="flex flex-col items-center gap-1 shrink-0">
              {lastOutcome !== 'draw' && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                    lastOutcome === 'win'
                      ? 'bg-[#10302b] border-[#2dd4bf]/50 text-[#5eead4]'
                      : 'bg-[#2b1e08] border-[#ffb547]/50 text-[#ffc766]'
                  }`}
                >
                  {(lastOutcome === 'win' ? lastMyChoice : lastOppChoice) === 'rock'
                    ? 'crushes'
                    : (lastOutcome === 'win' ? lastMyChoice : lastOppChoice) === 'paper'
                      ? 'covers'
                      : 'cuts'}
                </span>
              )}
              <span className="font-grotesk font-bold text-sm tracking-widest text-[#a8bdb4]">
                VS
              </span>
            </div>

            {/* ATLASBOT */}
            <div
              className={`animate-rps-right-in flex-1 max-w-[230px] aspect-[4/3.6] rounded-3xl p-5 flex flex-col items-center justify-center gap-3 border-2 transition-all duration-300 ${
                lastOutcome === 'loss'
                  ? `bg-[#2b1e08] border-[#ffb547] shadow-[0_0_32px_rgba(255,181,71,0.28)] ${!reducedMotion ? 'animate-pulse' : ''}`
                  : lastOutcome === 'win'
                    ? 'bg-[#151c19] border-[#ffb547]/40 opacity-50'
                    : 'bg-[#151c19] border-[#ffb547]/70'
              }`}
            >
              <span className="text-[11px] font-bold tracking-widest uppercase text-[#ffb547]">
                {opponentName.toUpperCase()}
              </span>
              <div className="text-[#ffb547]">
                <ChoiceIcon choice={lastOppChoice} className="w-14 h-14 sm:w-16 sm:h-16" />
              </div>
              <span className="font-grotesk font-bold text-xl text-[#eaf3ee] capitalize">
                {lastOppChoice}
              </span>
            </div>
          </div>

          {/* Result Banner */}
          <div className="text-center">
            <h2
              className={`font-grotesk font-bold text-2xl sm:text-3xl ${
                lastOutcome === 'win'
                  ? 'text-[#2dd4bf]'
                  : lastOutcome === 'loss'
                    ? 'text-[#ffb547]'
                    : 'text-[#eaf3ee]'
              }`}
            >
              {lastOutcome === 'win'
                ? 'You win the round!'
                : lastOutcome === 'loss'
                  ? `${opponentName} wins the round!`
                  : 'Tie, go again!'}
            </h2>
            <p className="mt-1 text-sm text-[#a8bdb4]">
              {getActionReason(lastMyChoice, lastOppChoice, lastOutcome)}
            </p>
          </div>

          {/* History + Next Round Button */}
          <div className="flex flex-wrap items-center justify-center gap-4">
            {state.history.length > 0 && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-[#a8bdb4] mr-1">History</span>
                {state.history.map((h, i) => {
                  const tag = h === 'draw' ? 'T' : h === yourRole ? 'W' : 'L';
                  return (
                    <span
                      key={i}
                      title={tag === 'W' ? 'Win' : tag === 'L' ? 'Loss' : 'Tie'}
                      className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${
                        tag === 'W'
                          ? 'bg-[#2dd4bf] text-[#04201c]'
                          : tag === 'L'
                            ? 'bg-[#ffb547] text-[#2b1a00]'
                            : 'bg-[#2a3a34] text-[#eaf3ee]'
                      }`}
                    >
                      {tag}
                    </span>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={handleNextRound}
              className="px-6 py-2.5 rounded-xl bg-[#2dd4bf] hover:bg-[#5eead4] text-[#04201c] font-grotesk font-bold text-sm transition-colors cursor-pointer min-h-[44px]"
            >
              {state.winner ? 'See final result' : 'Next round'}
            </button>
          </div>
        </div>
      )}

      {/* SERIES-END RESULT MODAL (modeled after Dots & Boxes) */}
      {showSeriesModal && state.winner && (
        <div
          className="animate-modal-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rps-result-title"
        >
          <div className="animate-modal-card-in w-full max-w-md rounded-3xl bg-[#151c19] border border-[#2a3a34] p-7 text-center shadow-2xl">
            <div
              className={`mx-auto mb-4 w-14 h-14 rounded-full flex items-center justify-center border ${
                state.winner === yourRole
                  ? 'bg-[#10302b] border-[#2dd4bf] text-[#2dd4bf]'
                  : 'bg-[#2b1e08] border-[#ffb547] text-[#ffb547]'
              }`}
            >
              <Trophy className="w-7 h-7" />
            </div>

            <h2
              id="rps-result-title"
              className="font-grotesk font-bold text-3xl text-[#eaf3ee]"
            >
              {state.winner === yourRole ? 'You win!' : `${opponentName} wins`}
            </h2>
            <p className="mt-1 text-sm text-[#a8bdb4]">
              Best of {state.bestOf} · {state.history.length} round{state.history.length === 1 ? '' : 's'} played
            </p>
            {state.lastRound && (
              <p className="mt-1 text-xs font-semibold text-[#5eead4]">
                {getActionReason(
                  state.lastRound[yourRole],
                  state.lastRound[oppRole],
                  state.lastRound.winner === yourRole ? 'win' : state.lastRound.winner === 'draw' ? 'draw' : 'loss',
                )}
              </p>
            )}
            {state.history.length > 0 && (
              <div className="mt-3 flex items-center justify-center gap-1.5">
                {state.history.map((h, i) => {
                  const tag = h === 'draw' ? 'T' : h === yourRole ? 'W' : 'L';
                  return (
                    <span
                      key={i}
                      className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${
                        tag === 'W'
                          ? 'bg-[#2dd4bf] text-[#04201c]'
                          : tag === 'L'
                            ? 'bg-[#ffb547] text-[#2b1a00]'
                            : 'bg-[#2a3a34] text-[#eaf3ee]'
                      }`}
                    >
                      {tag}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Score Tally */}
            <div className="mt-6 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#18221e] border border-[#2dd4bf]/60 p-4">
                <div className="text-xs font-medium text-[#a8bdb4]">You</div>
                <div className="mt-1 font-grotesk font-bold text-4xl text-[#2dd4bf] tabular-nums">
                  {myScore}
                </div>
              </div>
              <div className="rounded-2xl bg-[#18221e] border border-[#2a3a34] p-4">
                <div className="text-xs font-medium text-[#a8bdb4]">{opponentName}</div>
                <div className="mt-1 font-grotesk font-bold text-4xl text-[#ffb547] tabular-nums">
                  {oppScore}
                </div>
              </div>
            </div>

            {/* Series Chip */}
            <div className="mt-5 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#18221e] border border-[#2a3a34] text-xs font-medium text-[#a8bdb4]">
              <span>Series</span>
              <span className="font-semibold text-[#2dd4bf]">You {mySeries}</span>
              <span>–</span>
              <span className="font-semibold text-[#ffb547]">
                {oppSeries} {opponentName}
              </span>
            </div>

            {/* Actions */}
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowSeriesModal(false);
                  onMove({ action: 'restart', bestOf: state.bestOf });
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2dd4bf] hover:bg-[#5eead4] text-[#04201c] font-grotesk font-bold text-sm transition-colors cursor-pointer"
              >
                Play again
              </button>
              <button
                type="button"
                onClick={onLeave}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#18221e] hover:bg-[#1f2b26] border border-[#2a3a34] text-[#eaf3ee] font-grotesk font-semibold text-sm transition-colors cursor-pointer"
              >
                Back to menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
