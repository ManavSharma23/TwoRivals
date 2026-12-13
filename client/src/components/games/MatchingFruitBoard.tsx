import { useEffect, useMemo, useRef, useState } from 'react';
import { PlayerRole } from '@tworivals/shared';
import { ArrowDown, RotateCcw, Sparkles, Swords, Timer } from 'lucide-react';
import { sound } from '../../lib/sound';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';

type GridSize = '4x3' | '4x4' | '6x4' | '6x6';
type Difficulty = 'easy' | 'medium' | 'hard';

const FRUIT_META: Record<string, { emoji: string; faceBg: string }> = {
  apple: { emoji: '🍎', faceBg: 'bg-[#FEE2E2]' },
  banana: { emoji: '🍌', faceBg: 'bg-[#FEF9C3]' },
  cherry: { emoji: '🍒', faceBg: 'bg-[#FCE7F3]' },
  grape: { emoji: '🍇', faceBg: 'bg-[#F3E8FF]' },
  lemon: { emoji: '🍋', faceBg: 'bg-[#FEF3C7]' },
  mango: { emoji: '🥭', faceBg: 'bg-[#FFEDD5]' },
  orange: { emoji: '🍊', faceBg: 'bg-[#FFEDD5]' },
  peach: { emoji: '🍑', faceBg: 'bg-[#FFE4E6]' },
  watermelon: { emoji: '🍉', faceBg: 'bg-[#DCFCE7]' },
  strawberry: { emoji: '🍓', faceBg: 'bg-[#FFE4E6]' },
  pineapple: { emoji: '🍍', faceBg: 'bg-[#FEF9C3]' },
  kiwi: { emoji: '🥝', faceBg: 'bg-[#ECFCCB]' },
  coconut: { emoji: '🥥', faceBg: 'bg-[#F5F5F4]' },
  blueberry: { emoji: '🫐', faceBg: 'bg-[#DBEAFE]' },
  pear: { emoji: '🍐', faceBg: 'bg-[#ECFCCB]' },
  avocado: { emoji: '🥑', faceBg: 'bg-[#DCFCE7]' },
  melon: { emoji: '🍈', faceBg: 'bg-[#D1FAE5]' },
  plum: { emoji: '🫐', faceBg: 'bg-[#EDE9FE]' },
};

const CONFETTI_COLORS = ['#34D399', '#F5B82E', '#60A5FA', '#F4846B', '#A78BFA'];

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function MatchingFruitBoard({
  state,
  yourRole,
  opponentName = 'Opponent',
  onLeave,
  onRevealComplete,
  onMove,
}: {
  state: {
    tiles: { status: 'hidden' | 'flipped' | 'matched'; fruit?: string; owner?: PlayerRole | null }[];
    scores: { A: number; B: number };
    turn: PlayerRole;
    pendingReset?: boolean;
    lastOutcome?: 'match' | 'mismatch' | null;
    lastMatchedPair?: [number, number] | null;
    moves?: number;
    gridSize?: GridSize;
    difficulty?: Difficulty;
    winner?: PlayerRole | 'draw' | null;
  };
  yourRole: PlayerRole;
  opponentName?: string;
  onLeave?: () => void;
  onRevealComplete?: () => void;
  onMove: (
    m:
      | { index: number }
      | { action: 'restart'; gridSize?: GridSize; difficulty?: Difficulty }
  ) => void;
}) {
  const isBotMatch = opponentName === 'AtlasBot';
  const totalPairsForWin = Math.floor(state.tiles.length / 2);

  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    return {
      winner: state.winner,
      reason: `You matched ${state.scores[yourRole]} of ${totalPairsForWin} pairs`,
    };
  }, [state.winner, state.scores, yourRole, totalPairsForWin]);

  const { isRevealing, isResult, reducedMotion, skip } = useRevealThenResult(
    winInfo,
    2200,
    { onResult: onRevealComplete },
  );
  const gridSize: GridSize = state.gridSize ?? '4x4';
  const difficulty: Difficulty = state.difficulty ?? 'medium';
  const cols = gridSize === '6x4' || gridSize === '6x6' ? 6 : 4;
  const totalPairs = Math.floor(state.tiles.length / 2);
  const pairsFound = state.scores.A + state.scores.B;
  const isMyTurn = state.turn === yourRole && !state.winner && !state.pendingReset;

  const [elapsedSec, setElapsedSec] = useState(0);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [bestMoves, setBestMoves] = useState<number | null>(() => {
    try {
      const v = localStorage.getItem(`tworivals:fruit_best_${gridSize}`);
      return v ? parseInt(v, 10) : null;
    } catch {
      return null;
    }
  });

  const gridRef = useRef<HTMLDivElement | null>(null);
  const prevOutcomeRef = useRef(state.lastOutcome);
  const prevFlippedCountRef = useRef(0);
  const prevWinnerRef = useRef(state.winner);

  // Timer tick while game is active
  useEffect(() => {
    if (state.winner) return;
    if ((state.moves ?? 0) === 0 && state.tiles.every((t) => t.status === 'hidden')) {
      setElapsedSec(0);
    }
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [state.winner, gridSize, state.moves, state.tiles.length]);

  // Load best score per grid size
  useEffect(() => {
    try {
      const v = localStorage.getItem(`tworivals:fruit_best_${gridSize}`);
      setBestMoves(v ? parseInt(v, 10) : null);
    } catch {
      setBestMoves(null);
    }
  }, [gridSize]);

  // Sound effects for flip, match, mismatch, and end of game
  useEffect(() => {
    const flippedCount = state.tiles.filter((t) => t.status === 'flipped').length;
    if (flippedCount > prevFlippedCountRef.current) {
      sound.flip();
    }
    prevFlippedCountRef.current = flippedCount;

    if (state.lastOutcome && state.lastOutcome !== prevOutcomeRef.current) {
      if (state.lastOutcome === 'match') sound.matchChime();
      if (state.lastOutcome === 'mismatch') sound.missSound();
    }
    prevOutcomeRef.current = state.lastOutcome;
  }, [state.tiles, state.lastOutcome]);

  useEffect(() => {
    if (state.winner && state.winner !== prevWinnerRef.current) {
      if (state.winner === yourRole) {
        sound.win();
        const m = state.moves ?? 0;
        if (m > 0 && (bestMoves === null || m < bestMoves)) {
          setBestMoves(m);
          try {
            localStorage.setItem(`tworivals:fruit_best_${gridSize}`, String(m));
          } catch {
            /* ignore */
          }
        }
      } else if (state.winner === 'draw') {
        sound.draw();
      } else {
        sound.lose();
      }
    }
    prevWinnerRef.current = state.winner;
  }, [state.winner, yourRole, state.moves, bestMoves, gridSize]);

  // Arrow-key navigation between cards
  const handleGridKeyDown = (e: React.KeyboardEvent) => {
    const total = state.tiles.length;
    let next = focusedIdx;
    if (e.key === 'ArrowRight') next = (focusedIdx + 1) % total;
    else if (e.key === 'ArrowLeft') next = (focusedIdx - 1 + total) % total;
    else if (e.key === 'ArrowDown') next = Math.min(total - 1, focusedIdx + cols);
    else if (e.key === 'ArrowUp') next = Math.max(0, focusedIdx - cols);
    else return;

    e.preventDefault();
    setFocusedIdx(next);
    const btn = gridRef.current?.querySelectorAll('button')[next] as HTMLButtonElement | undefined;
    btn?.focus();
  };

  let statusText = isMyTurn
    ? state.lastOutcome === 'match'
      ? 'Match! Go again!'
      : 'Your Turn — Pick a Card'
    : state.pendingReset
    ? 'Mismatch! Memorize the cards…'
    : `${opponentName} is picking…`;

  if (state.winner) {
    statusText =
      state.winner === yourRole
        ? 'You Win!'
        : state.winner === 'draw'
        ? 'Tie Game!'
        : `${opponentName} Wins!`;
  }

  const cardSizeClass = useMemo(() => {
    if (gridSize === '6x6') return 'w-12 h-12 sm:w-14 sm:h-14';
    if (gridSize === '6x4') return 'w-12 h-12 sm:w-16 sm:h-16';
    return 'w-16 h-16 sm:w-20 sm:h-20';
  }, [gridSize]);

  const emojiSizeClass = gridSize === '6x6' || gridSize === '6x4' ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl';

  return (
    <div className="relative flex flex-col items-center gap-4 py-1">
      {/* Turn Status Pill + Progress Stats */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <div
          role="status"
          aria-live="polite"
          className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-xs sm:text-sm font-semibold shadow-sm transition ${
            state.pendingReset
              ? 'bg-[#3B1E21]/90 border-[#F87171]/50 text-red-100'
              : isMyTurn
              ? 'bg-[#1B3A33]/90 border-[#34D399]/50 text-[#D1FAE5]'
              : 'bg-[#1B2B28]/80 border-white/15 text-white/80'
          }`}
        >
          {isMyTurn && <ArrowDown className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
          <span>{statusText}</span>
        </div>
      </div>

      {/* Pairs, Moves, Timer, Best */}
      <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-medium text-[#A7C4BC]">
        <span>
          Pairs found: <strong className="text-white">{pairsFound} / {totalPairs}</strong>
        </span>
        <span className="text-white/25">·</span>
        <span>
          Moves: <strong className="text-white tabular-nums">{state.moves ?? 0}</strong>
        </span>
        <span className="text-white/25">·</span>
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Timer className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
          <strong className="text-white">{formatTimer(elapsedSec)}</strong>
        </span>
        {bestMoves !== null && (
          <>
            <span className="text-white/25">·</span>
            <span>
              Best: <strong className="text-[#F5B82E]">{bestMoves}m</strong>
            </span>
          </>
        )}
      </div>

      {/* Bot Match Options: Grid Size, Difficulty, Restart */}
      {isBotMatch && (
        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px]">
          <div className="flex items-center rounded-lg bg-[#152D28] border border-white/10 p-0.5">
            {(['4x3', '4x4', '6x4', '6x6'] as GridSize[]).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onMove({ action: 'restart', gridSize: sz })}
                className={`px-2 py-1 rounded-md font-bold transition ${
                  gridSize === sz
                    ? 'bg-[#34D399]/25 text-[#6EE7B7]'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>

          <div className="flex items-center rounded-lg bg-[#152D28] border border-white/10 p-0.5">
            {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onMove({ action: 'restart', difficulty: d })}
                className={`px-2 py-1 rounded-md font-bold capitalize transition ${
                  difficulty === d
                    ? 'bg-[#F5B82E]/25 text-[#FDE68A]'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onMove({ action: 'restart' })}
            className="px-2.5 py-1.5 rounded-lg bg-[#152D28] hover:bg-[#1E3F38] border border-white/15 text-white/85 font-bold inline-flex items-center gap-1 transition"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            Restart
          </button>
        </div>
      )}

      {/* Botanical Card Grid */}
      <div className="rounded-2xl bg-[#1A352F]/85 border border-white/10 p-3 sm:p-4 shadow-[0_24px_50px_-12px_rgba(0,0,0,0.75)]">
        <div
          ref={gridRef}
          onKeyDown={handleGridKeyDown}
          className={`grid gap-2 sm:gap-2.5 ${cols === 6 ? 'grid-cols-6' : 'grid-cols-4'}`}
        >
          {state.tiles.map((t, i) => {
            const isFlipped = t.status === 'flipped';
            const isMatched = t.status === 'matched';
            const isRevealed = isFlipped || isMatched;
            const canClick = isMyTurn && t.status === 'hidden';
            const isYours = isMatched && t.owner === yourRole;
            const isOppClaim = isMatched && t.owner && t.owner !== yourRole;
            const isBotFlip = isFlipped && state.turn !== yourRole;
            const isMismatchShake = Boolean(state.pendingReset && isFlipped);
            const meta = t.fruit ? FRUIT_META[t.fruit] ?? { emoji: t.fruit, faceBg: 'bg-[#FEF9E7]' } : null;

            const ariaLabel = isMatched
              ? `Card ${i + 1}, ${t.fruit}, claimed by ${isYours ? 'You' : opponentName}`
              : isFlipped
              ? `Card ${i + 1}, ${t.fruit}`
              : `Card ${i + 1}, face down`;

            return (
              <button
                key={i}
                type="button"
                disabled={!canClick}
                onFocus={() => setFocusedIdx(i)}
                onClick={() => onMove({ index: i })}
                aria-label={ariaLabel}
                className={`perspective-800 relative ${cardSizeClass} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A352F] rounded-xl ${
                  canClick ? 'cursor-pointer group' : 'cursor-default'
                } ${isMismatchShake ? 'animate-card-shake' : ''} ${
                  isMatched ? 'animate-card-match-pop' : ''
                }`}
              >
                <div
                  className={`preserve-3d relative w-full h-full transition-transform duration-300 ease-out ${
                    isRevealed ? 'rotate-y-180' : ''
                  } ${canClick ? 'group-hover:-translate-y-1' : ''}`}
                >
                  {/* Card Back (Face Down) */}
                  <div
                    className={`backface-hidden absolute inset-0 rounded-xl bg-gradient-to-b from-[#254B42] to-[#1D3C35] border shadow-[0_4px_0_#102420,inset_0_1px_0_rgba(255,255,255,0.14)] flex items-center justify-center overflow-hidden transition ${
                      canClick
                        ? 'border-[#3B6B5F]/80 group-hover:border-[#34D399] group-hover:shadow-[0_6px_16px_rgba(52,211,153,0.28)]'
                        : 'border-[#3B6B5F]/45 opacity-85'
                    }`}
                  >
                    {/* Subtle geometric botanical diamond pattern */}
                    <svg
                      viewBox="0 0 40 40"
                      className="w-7 h-7 sm:w-8 sm:h-8 text-[#528C7D]/45"
                      fill="none"
                      aria-hidden="true"
                    >
                      <polygon
                        points="20,4 36,20 20,36 4,20"
                        stroke="currentColor"
                        strokeWidth="1.8"
                      />
                      <circle cx="20" cy="20" r="4" fill="currentColor" />
                    </svg>
                  </div>

                  {/* Card Front (Revealed Fruit) */}
                  <div
                    style={
                      isRevealing && isMatched && !state.lastMatchedPair?.includes(i) && !reducedMotion
                        ? { animationDelay: `${i * 45}ms` }
                        : undefined
                    }
                    className={`backface-hidden rotate-y-180 absolute inset-0 rounded-xl flex items-center justify-center transition-all ${
                      isRevealing && state.lastMatchedPair?.includes(i)
                        ? 'bg-[#ECFDF5] border-2 border-[#F5B82E] ring-4 ring-[#F5B82E]/80 scale-105 shadow-[0_0_24px_rgba(245,184,46,0.75)]'
                        : isYours
                        ? `bg-[#ECFDF5] border-2 border-solid border-[#34D399] shadow-[0_0_16px_rgba(52,211,153,0.3)] ${isRevealing && isMatched && !reducedMotion ? 'animate-pulse' : ''}`
                        : isOppClaim
                        ? `bg-[#FEF2F2] border-2 border-dashed border-[#F87171] shadow-[0_0_14px_rgba(248,113,113,0.25)] ${isRevealing && isMatched && !reducedMotion ? 'animate-pulse' : ''}`
                        : isBotFlip
                        ? `${meta?.faceBg ?? 'bg-[#FEF9E7]'} border-2 border-[#F87171] ring-2 ring-[#F87171]/60 shadow-[0_0_18px_rgba(248,113,113,0.4)]`
                        : `${meta?.faceBg ?? 'bg-[#FEF9E7]'} border-2 border-[#FDE68A] shadow-[0_0_18px_rgba(253,230,138,0.38)]`
                    }`}
                  >
                    {meta && (
                      <span className={`${emojiSizeClass} select-none drop-shadow-sm`}>
                        {meta.emoji}
                      </span>
                    )}

                    {/* Color-blind safe owner badge */}
                    {isMatched && (
                      <span
                        className={`absolute bottom-0.5 right-0.5 px-1 py-0.2 rounded text-[8px] font-black uppercase leading-tight ${
                          isYours
                            ? 'bg-[#10B981] text-white'
                            : 'bg-[#EF4444] text-white'
                        }`}
                      >
                        {isYours ? 'You' : isBotMatch ? 'Bot' : 'Opp'}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Reveal Banner during revealing phase */}
      {isRevealing && winInfo && (
        <div
          onClick={skip}
          className="animate-phase-fade inline-flex items-center gap-3 px-4 py-2 rounded-full bg-[#152D28] border border-[#34D399]/60 shadow-xl text-xs sm:text-sm font-bold text-white cursor-pointer"
        >
          <span className="text-[#34D399]">{winInfo.reason}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              skip();
            }}
            className="px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold"
          >
            Skip
          </button>
        </div>
      )}

      {/* End-of-Game Banner & Confetti (shown only after reveal phase) */}
      {isResult && winInfo && (
        <div className="animate-modal-card-in relative w-full max-w-md rounded-2xl bg-[#152D28] border border-[#34D399]/50 p-5 text-center space-y-3 shadow-2xl overflow-hidden">
          {state.winner === yourRole && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              {Array.from({ length: 16 }).map((_, idx) => (
                <span
                  key={idx}
                  className="animate-confetti-fall absolute top-0 w-2 h-2 rounded-xs"
                  style={{
                    left: `${6 + idx * 6}%`,
                    backgroundColor: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
                    animationDelay: `${(idx % 5) * 90}ms`,
                  }}
                />
              ))}
            </div>
          )}

          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#34D399]">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            {winInfo.reason}
          </div>
          <h3 className="text-2xl font-black text-white">
            {state.winner === yourRole
              ? 'You Win!'
              : state.winner === 'draw'
              ? 'Tie Game!'
              : `${opponentName} Wins`}
          </h3>
          <p className="text-xs text-[#A7C4BC]">
            You {state.scores[yourRole]} – {state.scores[yourRole === 'A' ? 'B' : 'A']} {opponentName} ·{' '}
            {state.moves ?? 0} moves · {formatTimer(elapsedSec)}
          </p>

          <div className="flex gap-2.5 pt-1">
            {isBotMatch && (
              <button
                type="button"
                onClick={() => onMove({ action: 'restart' })}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#34D399] hover:bg-[#10B981] text-[#0D1F1B] font-black text-sm flex items-center justify-center gap-1.5 transition"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
            )}
            {onLeave && (
              <button
                type="button"
                onClick={onLeave}
                className="flex-1 py-2.5 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-white font-bold text-sm flex items-center justify-center gap-1.5 transition"
              >
                <Swords className="w-4 h-4" />
                Lobby
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
