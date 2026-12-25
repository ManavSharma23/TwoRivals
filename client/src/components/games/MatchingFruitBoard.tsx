import { useEffect, useMemo, useRef, useState } from 'react';
import { PlayerRole } from '@tworivals/shared';
import { RotateCcw, Timer, Eye } from 'lucide-react';
import { sound } from '../../lib/sound';
import { DitherExplosion } from '../MotionPrimitives';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { ArenaResultCard, GameTwoColShell, SidebarPlayerRows } from './GameShell';

type GridSize = '4x3' | '4x4' | '6x4' | '6x6';
type Difficulty = 'easy' | 'medium' | 'hard';

const FRUIT_META: Record<string, { emoji: string; faceBg: string }> = {
  apple: { emoji: '🍎', faceBg: 'bg-[#261618]' },
  banana: { emoji: '🍌', faceBg: 'bg-[#252113]' },
  cherry: { emoji: '🍒', faceBg: 'bg-[#26161C]' },
  grape: { emoji: '🍇', faceBg: 'bg-[#1D1626]' },
  lemon: { emoji: '🍋', faceBg: 'bg-[#252212]' },
  mango: { emoji: '🥭', faceBg: 'bg-[#261D12]' },
  orange: { emoji: '🍊', faceBg: 'bg-[#261C12]' },
  peach: { emoji: '🍑', faceBg: 'bg-[#261719]' },
  watermelon: { emoji: '🍉', faceBg: 'bg-[#14251C]' },
  strawberry: { emoji: '🍓', faceBg: 'bg-[#26161A]' },
  pineapple: { emoji: '🍍', faceBg: 'bg-[#242112]' },
  kiwi: { emoji: '🥝', faceBg: 'bg-[#182515]' },
  coconut: { emoji: '🥥', faceBg: 'bg-[#1C1E1D]' },
  blueberry: { emoji: '🫐', faceBg: 'bg-[#161E29]' },
  pear: { emoji: '🍐', faceBg: 'bg-[#1A2515]' },
  avocado: { emoji: '🥑', faceBg: 'bg-[#14251B]' },
  melon: { emoji: '🍈', faceBg: 'bg-[#14241E]' },
  plum: { emoji: '🫐', faceBg: 'bg-[#1D1726]' },
};

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function MatchingFruitBoard({
  state,
  yourRole,
  opponentName = 'AtlasBot',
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
    peekActive?: boolean;
    peekUsed?: boolean;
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
      | { action: 'peek' }
      | { action: 'restart'; gridSize?: GridSize; difficulty?: Difficulty }
  ) => void;
}) {
  const isBotMatch = opponentName === 'AtlasBot';
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const totalPairsForWin = Math.floor(state.tiles.length / 2);

  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    return {
      winner: state.winner,
      reason: `Matched ${state.scores[yourRole]} of ${totalPairsForWin} pairs`,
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
  const isMyTurn = state.turn === yourRole && !state.winner && !state.pendingReset && !state.peekActive && !isRevealing;

  const [elapsedSec, setElapsedSec] = useState(0);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [reviewingBoard, setReviewingBoard] = useState(false);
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

  useEffect(() => {
    if (!state.winner) setReviewingBoard(false);
  }, [state.winner]);

  useEffect(() => {
    if (state.winner) return;
    if ((state.moves ?? 0) === 0 && state.tiles.every((t) => t.status === 'hidden')) {
      setElapsedSec(0);
    }
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [state.winner, gridSize, state.moves, state.tiles.length]);

  useEffect(() => {
    try {
      const v = localStorage.getItem(`tworivals:fruit_best_${gridSize}`);
      setBestMoves(v ? parseInt(v, 10) : null);
    } catch {
      setBestMoves(null);
    }
  }, [gridSize]);

  useEffect(() => {
    const flippedCount = state.tiles.filter((t) => t.status === 'flipped').length;
    if (flippedCount > prevFlippedCountRef.current) sound.flip();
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

  const cardSizeClass = useMemo(() => {
    if (gridSize === '6x6') return 'w-[13vw] h-[13vw] max-w-12 max-h-12 sm:max-w-none sm:max-h-none sm:w-14 sm:h-14';
    if (gridSize === '6x4') return 'w-12 h-12 sm:w-16 sm:h-16';
    return 'w-16 h-16 sm:w-20 sm:h-20';
  }, [gridSize]);

  const emojiSizeClass = gridSize === '6x6' || gridSize === '6x4' ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl';

  const statusTitle = state.winner
    ? state.winner === yourRole
      ? 'You matched the most!'
      : state.winner === 'draw'
        ? 'Tie game!'
        : `${opponentName} wins!`
    : state.peekActive
      ? 'Peek! Memorize the board'
      : state.pendingReset
        ? 'Mismatch!'
        : isMyTurn
          ? state.lastOutcome === 'match'
            ? 'Match! Go again'
            : 'Your turn'
          : `${opponentName} is thinking…`;

  const statusDetail = state.winner
    ? winInfo?.reason
    : `Pairs found ${pairsFound}/${totalPairs} · ${state.moves ?? 0} moves`;

  const boardContent = (
    <div className="relative flex flex-col items-center">
      <DitherExplosion trigger={pairsFound} color="#FB7185" className="z-20" />
      <div
        ref={gridRef}
        onKeyDown={handleGridKeyDown}
        className={`grid gap-2.5 ${cols === 6 ? 'grid-cols-6' : 'grid-cols-4'}`}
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
          const meta = t.fruit ? FRUIT_META[t.fruit] ?? { emoji: t.fruit, faceBg: 'bg-[#101413]' } : null;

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
              className={`perspective-800 relative ${cardSizeClass} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#32E6C5] rounded-[12px] ${
                canClick ? 'cursor-pointer group' : 'cursor-default'
              } ${isMismatchShake ? 'animate-card-shake' : ''} ${
                isMatched ? 'animate-card-match-pop' : ''
              }`}
            >
              <div
                className={`preserve-3d relative w-full h-full transition-transform duration-300 ease-out ${
                  isRevealed ? 'rotate-y-180' : ''
                }`}
              >
                {/* Card Back */}
                <div
                  className={`backface-hidden absolute inset-0 rounded-[12px] border flex items-center justify-center transition-colors duration-150 ${
                    canClick
                      ? 'bg-[#101413] border-[#252D2B] group-hover:border-[#32E6C5]'
                      : 'bg-[#101413] border-[#222A28]'
                  }`}
                >
                  <svg viewBox="0 0 40 40" className="w-6 h-6 text-[#252D2B]" fill="none" aria-hidden="true">
                    <polygon points="20,4 36,20 20,36 4,20" stroke="currentColor" strokeWidth="1.8" />
                    <circle cx="20" cy="20" r="3.5" fill="currentColor" />
                  </svg>
                </div>

                {/* Card Front */}
                <div
                  style={
                    isRevealing && isMatched && !state.lastMatchedPair?.includes(i) && !reducedMotion
                      ? { animationDelay: `${i * 45}ms` }
                      : undefined
                  }
                  className={`backface-hidden rotate-y-180 absolute inset-0 rounded-[12px] flex items-center justify-center transition-all ${
                    isRevealing && state.lastMatchedPair?.includes(i)
                      ? 'bg-[#102320] border-2 border-[#32E6C5] ring-2 ring-[#F3F6F5] scale-105'
                      : isYours
                        ? `bg-[#102320] border-2 border-[#32E6C5] ${state.lastMatchedPair?.includes(i) ? 'ring-1 ring-[#F3F6F5]/60' : ''} ${isRevealing && isMatched && !reducedMotion ? 'animate-pulse' : ''}`
                        : isOppClaim
                          ? `bg-[#241C0E] border-2 border-dashed border-[#E8A838] ${state.lastMatchedPair?.includes(i) ? 'ring-1 ring-[#E8A838]/80' : ''} ${isRevealing && isMatched && !reducedMotion ? 'animate-pulse' : ''}`
                          : isBotFlip
                            ? `${meta?.faceBg ?? 'bg-[#101413]'} border-2 border-[#E8A838]`
                            : `${meta?.faceBg ?? 'bg-[#101413]'} border-2 border-[#32E6C5]/70`
                  }`}
                >
                  {meta && (
                    <span className={`${emojiSizeClass} select-none`}>{meta.emoji}</span>
                  )}

                  {isMatched && (
                    <span
                      className={`absolute bottom-0.5 right-0.5 px-1 rounded text-[8px] font-black uppercase leading-tight ${
                        isYours
                          ? 'bg-[#32E6C5] text-[#0B1210]'
                          : 'bg-[#E8A838] text-[#0B1210]'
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
  );

  const sidebarContent =
    isResult && winInfo && !reviewingBoard ? (
      <ArenaResultCard
        headline={
          state.winner === yourRole
            ? 'You Win!'
            : state.winner === 'draw'
              ? 'Draw'
              : 'You Lose'
        }
        outcome={
          state.winner === yourRole
            ? 'win'
            : state.winner === 'draw'
              ? 'draw'
              : 'loss'
        }
        subtitle={winInfo.reason}
        statLabel="Completion"
        statValue={`${state.moves ?? 0} moves · ${formatTimer(elapsedSec)}`}
        yourValue={`${state.scores[yourRole]} pairs`}
        oppValue={`${state.scores[oppRole]} pairs`}
        opponentName={opponentName}
        canRematch={isBotMatch}
        onRematch={() => onMove({ action: 'restart' })}
        onReview={() => setReviewingBoard(true)}
        onNewGame={onLeave}
      />
    ) : (
      <>
        <div className="flex items-center justify-between text-xs">
          <h3 className="font-bold uppercase tracking-wider text-[#8C9895]">Memory Pairs</h3>
          <span className="inline-flex items-center gap-1 text-[#8C9895] tabular-nums">
            <Timer className="w-3.5 h-3.5 text-[#32E6C5]" aria-hidden="true" />
            {formatTimer(elapsedSec)}
          </span>
        </div>

        <SidebarPlayerRows
          activeRole={state.turn}
          yourRole={yourRole}
          opponentName={opponentName}
          yourStat={state.scores[yourRole]}
          oppStat={state.scores[oppRole]}
          yourSub={`Pairs found ${pairsFound}/${totalPairs}`}
          oppSub={bestMoves !== null ? `Best ${bestMoves}m` : undefined}
          isOver={Boolean(state.winner)}
        />

        {!state.winner && !state.peekUsed && (state.moves ?? 0) === 0 && state.tiles.every((t) => t.status === 'hidden') && (
          <button
            type="button"
            disabled={!isMyTurn}
            onClick={() => onMove({ action: 'peek' })}
            className="w-full h-10 rounded-[10px] bg-[#102320] hover:bg-[#16312d] border border-[#246E61] text-xs font-bold text-[#32E6C5] flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer disabled:opacity-45"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            1s Peek Power-Up
          </button>
        )}

        {isBotMatch && (
          <div className="space-y-2.5 pt-1 border-t border-[#222A28]">
            <div className="grid grid-cols-4 gap-1">
              {(['4x3', '4x4', '6x4', '6x6'] as GridSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onMove({ action: 'restart', gridSize: sz })}
                  className={`py-1.5 rounded-[8px] border text-[11px] font-bold transition-colors duration-150 cursor-pointer ${
                    gridSize === sz
                      ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                      : 'bg-[#101413] border-[#222A28] text-[#8C9895]'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1">
              {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onMove({ action: 'restart', difficulty: d })}
                  className={`py-1.5 rounded-[8px] border text-[11px] font-bold capitalize transition-colors duration-150 cursor-pointer ${
                    difficulty === d
                      ? 'bg-[#241C0E] border-[#E8A838] text-[#E8A838]'
                      : 'bg-[#101413] border-[#222A28] text-[#8C9895]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onMove({ action: 'restart' })}
              className="w-full h-9 rounded-[10px] bg-[#101413] hover:bg-[#19201E] border border-[#252D2B] text-xs font-semibold text-[#F3F6F5] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Restart
            </button>
          </div>
        )}

        {reviewingBoard && state.winner && (
          <button
            type="button"
            onClick={() => setReviewingBoard(false)}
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
      statusDanger={Boolean(state.pendingReset || (state.winner && state.winner !== yourRole && state.winner !== 'draw'))}
      canSkip={isRevealing}
      onSkip={skip}
      boardContent={boardContent}
      sidebarContent={sidebarContent}
      onBoardClick={isRevealing ? skip : undefined}
    />
  );
}
