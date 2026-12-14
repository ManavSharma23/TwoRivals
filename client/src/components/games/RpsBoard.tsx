import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sound } from '../../lib/sound';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { ArenaResultCard, GameTwoColShell, SidebarPlayerRows } from './GameShell';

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
  onLeave,
  onRevealComplete,
  onMove,
}: Props) {
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const myScore = state.scores[yourRole];
  const oppScore = state.scores[oppRole];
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

  const statusTitle =
    showSeriesModal && state.winner
      ? state.winner === yourRole
        ? 'Series won!'
        : `${opponentName} wins series`
      : phase === 'reveal' && lastOutcome
        ? lastOutcome === 'win'
          ? 'You win the round!'
          : lastOutcome === 'loss'
            ? `${opponentName} wins the round!`
            : 'Tie, go again!'
        : `Round ${state.round}`;

  const statusDetail =
    phase === 'reveal' && lastMyChoice && lastOppChoice && lastOutcome
      ? getActionReason(lastMyChoice, lastOppChoice, lastOutcome)
      : statusText;

  const boardContent = (
    <div className="w-full max-w-xl flex flex-col items-center gap-5">
      {/* Screen-reader live announcements */}
      <div className="sr-only" aria-live="polite">
        {`${statusTitle} ${statusDetail}`}
      </div>

      {/* PHASE 1: CHOOSE */}
      {phase === 'choose' && (
        <>
          <div className="w-full grid grid-cols-3 gap-3 sm:gap-4">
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
                  className={`group relative flex flex-col items-center justify-center px-3 py-6 sm:py-7 rounded-[16px] border transition-all duration-150 min-h-[150px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#32E6C5] ${
                    selected
                      ? 'bg-[#102320] border-[#32E6C5] -translate-y-0.5'
                      : disabled
                        ? 'bg-[#101413]/70 border-[#222A28] opacity-55 cursor-not-allowed'
                        : 'bg-[#101413] border-[#222A28] hover:border-[#32E6C5] hover:bg-[#102320]/40 hover:-translate-y-0.5 cursor-pointer'
                  }`}
                >
                  <span
                    className={`absolute top-2.5 right-2.5 w-6 h-6 rounded-[6px] text-xs font-bold flex items-center justify-center border transition-colors ${
                      selected
                        ? 'bg-[#32E6C5] text-[#0B1210] border-[#32E6C5]'
                        : 'bg-[#141918] text-[#8C9895] border-[#252D2B] group-hover:border-[#32E6C5]/60 group-hover:text-[#F3F6F5]'
                    }`}
                  >
                    {c.hotkey}
                  </span>

                  <div
                    className={`mb-3 transition-transform duration-150 ${
                      selected ? 'text-[#32E6C5] scale-110' : 'text-[#32E6C5]/90 group-hover:scale-105'
                    }`}
                  >
                    <ChoiceIcon choice={c.id} className="w-11 h-11" />
                  </div>

                  <span className="font-grotesk font-bold text-base text-[#F3F6F5]">
                    {c.label}
                  </span>
                  <span className="mt-1 text-[11px] text-[#8C9895]">
                    {c.beats}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="w-full flex items-center gap-3">
            <div className="flex-1 h-1.5 rounded-full bg-[#101413] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-1000 ease-linear ${
                  timeLeft <= 3 ? 'bg-[#F26457]' : 'bg-[#32E6C5]'
                }`}
                style={{ width: `${timerPct}%` }}
              />
            </div>
            <span
              className={`text-xs font-semibold tabular-nums min-w-[48px] text-right ${
                timeLeft <= 3 ? 'text-[#F26457]' : 'text-[#8C9895]'
              }`}
            >
              {state.myChoice ? 'Locked' : `${timeLeft}s`}
            </span>
          </div>
        </>
      )}

      {/* PHASE 2: 3-2-1 COUNTDOWN */}
      {phase === 'counting' && (
        <div className="animate-phase-fade w-full py-12 flex flex-col items-center justify-center gap-3">
          <div className="w-20 h-20 rounded-full bg-[#102320] border border-[#32E6C5] flex items-center justify-center">
            <span className="font-grotesk font-bold text-3xl text-[#32E6C5] tabular-nums">
              {countdownStep}
            </span>
          </div>
          <p className="text-xs font-medium text-[#8C9895]">Revealing throws…</p>
        </div>
      )}

      {/* PHASE 3: REVEAL */}
      {phase === 'reveal' && lastMyChoice && lastOppChoice && lastOutcome && (
        <div className="w-full flex flex-col items-center gap-5">
          <div className="w-full flex items-center justify-center gap-3 sm:gap-5">
            <div
              className={`animate-rps-left-in flex-1 max-w-[200px] aspect-[4/3.6] rounded-[16px] p-4 flex flex-col items-center justify-center gap-2 border transition-all duration-300 ${
                lastOutcome === 'win'
                  ? `bg-[#102320] border-[#32E6C5] ${!reducedMotion ? 'animate-pulse' : ''}`
                  : lastOutcome === 'loss'
                    ? 'bg-[#101413] border-[#222A28] opacity-45'
                    : 'bg-[#101413] border-[#252D2B]'
              }`}
            >
              <span className="text-[11px] font-bold tracking-widest uppercase text-[#32E6C5]">
                YOU
              </span>
              <div className="text-[#32E6C5]">
                <ChoiceIcon choice={lastMyChoice} className="w-12 h-12 sm:w-14 sm:h-14" />
              </div>
              <span className="font-grotesk font-bold text-lg text-[#F3F6F5] capitalize">
                {lastMyChoice}
              </span>
            </div>

            <div className="flex flex-col items-center gap-1 shrink-0">
              {lastOutcome !== 'draw' && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                    lastOutcome === 'win'
                      ? 'bg-[#102320] border-[#246E61] text-[#32E6C5]'
                      : 'bg-[#241C0E] border-[#E8A838]/40 text-[#E8A838]'
                  }`}
                >
                  {(lastOutcome === 'win' ? lastMyChoice : lastOppChoice) === 'rock'
                    ? 'crushes'
                    : (lastOutcome === 'win' ? lastMyChoice : lastOppChoice) === 'paper'
                      ? 'covers'
                      : 'cuts'}
                </span>
              )}
              <span className="font-grotesk font-bold text-xs tracking-widest text-[#8C9895]">
                VS
              </span>
            </div>

            <div
              className={`animate-rps-right-in flex-1 max-w-[200px] aspect-[4/3.6] rounded-[16px] p-4 flex flex-col items-center justify-center gap-2 border transition-all duration-300 ${
                lastOutcome === 'loss'
                  ? `bg-[#241C0E] border-[#E8A838] ${!reducedMotion ? 'animate-pulse' : ''}`
                  : lastOutcome === 'win'
                    ? 'bg-[#101413] border-[#222A28] opacity-45'
                    : 'bg-[#101413] border-[#252D2B]'
              }`}
            >
              <span className="text-[11px] font-bold tracking-widest uppercase text-[#E8A838]">
                {opponentName.toUpperCase()}
              </span>
              <div className="text-[#E8A838]">
                <ChoiceIcon choice={lastOppChoice} className="w-12 h-12 sm:w-14 sm:h-14" />
              </div>
              <span className="font-grotesk font-bold text-lg text-[#F3F6F5] capitalize">
                {lastOppChoice}
              </span>
            </div>
          </div>

          {!showSeriesModal && (
            <button
              type="button"
              onClick={handleNextRound}
              className="px-6 h-10 rounded-[12px] bg-[#32E6C5] hover:bg-[#49ebd0] text-[#0B1210] font-bold text-sm transition-colors cursor-pointer"
            >
              {state.winner ? 'See final result' : 'Next round'}
            </button>
          )}
        </div>
      )}
    </div>
  );

  const sidebarContent =
    showSeriesModal && state.winner ? (
      <ArenaResultCard
        headline={state.winner === yourRole ? 'You Win!' : 'You Lose'}
        outcome={state.winner === yourRole ? 'win' : 'loss'}
        subtitle={`Best of ${state.bestOf} · ${state.history.length} rounds`}
        statLabel="Winning throw"
        statValue={
          state.lastRound
            ? getActionReason(
                state.lastRound[yourRole],
                state.lastRound[oppRole],
                state.lastRound.winner === yourRole ? 'win' : state.lastRound.winner === 'draw' ? 'draw' : 'loss',
              )
            : 'Match complete'
        }
        yourValue={`${myScore} pts`}
        oppValue={`${oppScore} pts`}
        opponentName={opponentName}
        onRematch={() => {
          setShowSeriesModal(false);
          onMove({ action: 'restart', bestOf: state.bestOf });
        }}
        onReview={() => setShowSeriesModal(false)}
        onNewGame={onLeave}
        extra={
          state.history.length > 0 ? (
            <div className="flex items-center justify-center gap-1.5 py-1">
              {state.history.map((h, i) => {
                const tag = h === 'draw' ? 'T' : h === yourRole ? 'W' : 'L';
                return (
                  <span
                    key={i}
                    className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${
                      tag === 'W'
                        ? 'bg-[#32E6C5] text-[#0B1210]'
                        : tag === 'L'
                          ? 'bg-[#E8A838] text-[#0B1210]'
                          : 'bg-[#252D2B] text-[#F3F6F5]'
                    }`}
                  >
                    {tag}
                  </span>
                );
              })}
            </div>
          ) : undefined
        }
      />
    ) : (
      <>
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#8C9895]">
            First to {neededWins}
          </h3>
          {isBotMatch && (
            <div className="inline-flex items-center gap-1 p-0.5 rounded-[8px] bg-[#101413] border border-[#222A28]">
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
                    className={`px-2 py-0.5 rounded-[6px] text-[11px] font-bold ${
                      active
                        ? 'bg-[#32E6C5] text-[#0B1210]'
                        : canChangeBestOf
                          ? 'text-[#8C9895] hover:text-[#F3F6F5] cursor-pointer'
                          : 'text-[#8C9895]/40 cursor-not-allowed'
                    }`}
                  >
                    Bo{bo}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <SidebarPlayerRows
          activeRole={!state.myChoice && !state.winner ? yourRole : null}
          yourRole={yourRole}
          opponentName={opponentName}
          yourStat={myScore}
          oppStat={oppScore}
          yourSub={state.myChoice ? 'Locked in' : 'Choosing'}
          oppSub={state.oppLocked ? 'Locked in' : 'Thinking'}
          isOver={Boolean(state.winner)}
        />

        {state.history.length > 0 && (
          <div className="rounded-[12px] bg-[#101413] border border-[#222A28] px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-xs text-[#8C9895]">Rounds</span>
            <div className="flex items-center gap-1">
              {state.history.map((h, i) => {
                const tag = h === 'draw' ? 'T' : h === yourRole ? 'W' : 'L';
                return (
                  <span
                    key={i}
                    className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center ${
                      tag === 'W'
                        ? 'bg-[#32E6C5] text-[#0B1210]'
                        : tag === 'L'
                          ? 'bg-[#E8A838] text-[#0B1210]'
                          : 'bg-[#252D2B] text-[#F3F6F5]'
                    }`}
                  >
                    {tag}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {!showSeriesModal && state.winner && (
          <button
            type="button"
            onClick={() => setShowSeriesModal(true)}
            className="w-full h-10 rounded-[10px] bg-[#32E6C5] text-[#0B1210] text-xs font-bold cursor-pointer"
          >
            View Result
          </button>
        )}
      </>
    );

  return (
    <GameTwoColShell
      statusTitle={statusTitle}
      statusDetail={statusDetail}
      statusDanger={Boolean(phase === 'reveal' && lastOutcome === 'loss')}
      canSkip={Boolean(finalWinInfo && phase === 'reveal' && !showSeriesModal)}
      onSkip={handleNextRound}
      boardContent={boardContent}
      sidebarContent={sidebarContent}
    />
  );
}
