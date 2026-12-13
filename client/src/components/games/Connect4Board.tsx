import { useEffect, useMemo, useRef, useState } from 'react';
import { PlayerRole, SeriesScores } from '@tworivals/shared';
import { ArrowDown, Trophy } from 'lucide-react';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { sound } from '../../lib/sound';

export function Connect4Board({
  state,
  yourRole,
  opponentName = 'AtlasBot',
  seriesScores,
  onLeave,
  onRevealComplete,
  onMove,
}: {
  state: {
    grid: (PlayerRole | null)[][];
    turn: PlayerRole;
    winner?: PlayerRole | 'draw' | null;
    winLine?: [number, number][] | null;
    winDirection?: 'horizontal' | 'vertical' | 'diagonal' | null;
    winReason?: string | null;
    lastMove?: { row: number; col: number } | null;
    draws?: number;
  };
  yourRole: PlayerRole;
  opponentName?: string;
  seriesScores?: SeriesScores;
  onLeave?: () => void;
  onRevealComplete?: () => void;
  onMove: (m: unknown) => void;
}) {
  const [hoveredCol, setHoveredCol] = useState<number | null>(null);
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const prevWinnerRef = useRef(state.winner);

  const winInfo: WinInfo<[number, number][] | null> | null = useMemo(() => {
    if (!state.winner) return null;
    const reason =
      state.winReason ??
      (state.winner === 'draw'
        ? 'Board full, draw'
        : state.winDirection
          ? `Four in a row (${state.winDirection})`
          : 'Four in a row');
    return {
      winner: state.winner,
      reason,
      cells: state.winLine ?? null,
    };
  }, [state.winner, state.winReason, state.winDirection, state.winLine]);

  const { isRevealing, isResult, reducedMotion, skip } = useRevealThenResult(
    winInfo,
    2200,
    { onResult: onRevealComplete },
  );

  useEffect(() => {
    if (state.winner && state.winner !== prevWinnerRef.current) {
      if (state.winner === yourRole) sound.win();
      else if (state.winner === 'draw') sound.draw();
      else sound.lose();
    }
    prevWinnerRef.current = state.winner;
  }, [state.winner, yourRole]);

  const isMyTurn = state.turn === yourRole && !state.winner && !isRevealing;

  const winCoordMap = useMemo(() => {
    const map = new Map<string, number>();
    state.winLine?.forEach(([r, c], idx) => {
      map.set(`${r}-${c}`, idx);
    });
    return map;
  }, [state.winLine]);

  const statusLabel = useMemo(() => {
    if (state.winner) {
      if (state.winner === 'draw') return 'Board full, draw';
      return state.winner === yourRole
        ? 'You connected four!'
        : `${opponentName} connected four!`;
    }
    return isMyTurn ? 'Your Turn — Drop a Disc' : `${opponentName}'s Turn`;
  }, [state.winner, yourRole, opponentName, isMyTurn]);

  const srAnnouncement = useMemo(() => {
    if (!state.winner || !winInfo) return statusLabel;
    if (state.winner === 'draw') return 'Draw. Board full, draw.';
    const prefix = state.winner === yourRole ? 'You win.' : `${opponentName} wins.`;
    const dir = state.winDirection ? `, ${state.winDirection}` : '';
    return `${prefix} Four in a row${dir}.`;
  }, [state.winner, winInfo, statusLabel, yourRole, opponentName, state.winDirection]);

  // SVG line endpoints in percentage of the 7x6 grid
  const svgLine = useMemo(() => {
    if (!state.winLine || state.winLine.length < 2) return null;
    const first = state.winLine[0];
    const last = state.winLine[state.winLine.length - 1];
    return {
      x1: ((first[1] + 0.5) / 7) * 100,
      y1: ((first[0] + 0.5) / 6) * 100,
      x2: ((last[1] + 0.5) / 7) * 100,
      y2: ((last[0] + 0.5) / 6) * 100,
    };
  }, [state.winLine]);

  return (
    <div
      className="flex flex-col items-center gap-4 py-2"
      onClick={isRevealing ? skip : undefined}
    >
      {/* Screen-reader live announcement */}
      <div className="sr-only" aria-live="polite">
        {srAnnouncement}
      </div>

      {/* Turn / Reveal Status Pill + Skip */}
      <div className="flex items-center gap-2.5 flex-wrap justify-center">
        <div
          role="status"
          className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-xs sm:text-sm font-semibold shadow-sm transition-colors ${
            state.winner === yourRole
              ? 'bg-[#10302b] border-[#2dd4bf]/60 text-[#5eead4]'
              : state.winner === oppRole
                ? 'bg-[#2b1e08] border-[#ffb547]/60 text-[#ffc766]'
                : state.winner === 'draw'
                  ? 'bg-white/10 border-white/25 text-white'
                  : 'bg-white/[0.06] border-white/10 text-[#EAE4DD]'
          }`}
        >
          {isMyTurn && <ArrowDown className="w-3.5 h-3.5 text-[#93C5FD]" aria-hidden="true" />}
          <span>{statusLabel}</span>
        </div>

        {isRevealing && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              skip();
            }}
            className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white transition cursor-pointer"
          >
            Skip
          </button>
        )}
      </div>

      {/* Board + Hover Disc Preview */}
      <div className="relative flex flex-col items-center">
        {/* Floating Disc Preview Row */}
        <div className="grid grid-cols-7 gap-2 sm:gap-2.5 px-3.5 sm:px-4 h-11 sm:h-12 items-center">
          {Array.from({ length: 7 }).map((_, c) => {
            const colPlayable = isMyTurn && state.grid[0][c] === null;
            const showPreview = colPlayable && hoveredCol === c;
            return (
              <div
                key={c}
                className="w-9 sm:w-12 flex items-center justify-center relative"
                aria-hidden="true"
              >
                {showPreview && (
                  <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-[#60A5FA] via-[#3B82F6] to-[#1D4ED8] shadow-[inset_0_3px_5px_rgba(255,255,255,0.45),0_6px_16px_rgba(59,130,246,0.55)] ring-2 ring-inset ring-blue-300/35 translate-y-1 transition-transform" />
                )}
              </div>
            );
          })}
        </div>

        {/* Walnut Connect 4 Frame */}
        <div
          onMouseLeave={() => setHoveredCol(null)}
          className={`relative rounded-2xl bg-gradient-to-b from-[#6A5241] to-[#523F32] border-2 p-3.5 sm:p-4 shadow-[0_24px_50px_-12px_rgba(0,0,0,0.85),inset_0_2px_4px_rgba(255,255,255,0.14)] transition-all ${
            state.winner === 'draw' && isRevealing && !reducedMotion
              ? 'border-amber-300/80 animate-pulse'
              : 'border-[#7E634F]'
          }`}
        >
          {/* Subtle vertical column light beam */}
          {isMyTurn && hoveredCol !== null && state.grid[0][hoveredCol] === null && (
            <div
              className="pointer-events-none absolute top-0 bottom-0 rounded-xl bg-gradient-to-b from-[#60A5FA]/20 via-[#60A5FA]/8 to-transparent transition-all duration-150"
              style={{
                left: `calc(0.875rem + ${hoveredCol} * ((100% - 1.75rem) / 7))`,
                width: `calc((100% - 1.75rem) / 7)`,
              }}
              aria-hidden="true"
            />
          )}

          {/* Grid Wrapper with SVG winning-line overlay */}
          <div className="relative">
            {state.winner && state.winner !== 'draw' && svgLine && (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full z-10"
              >
                <line
                  x1={svgLine.x1}
                  y1={svgLine.y1}
                  x2={svgLine.x2}
                  y2={svgLine.y2}
                  stroke={state.winner === yourRole ? '#5eead4' : '#ffc766'}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeOpacity="0.9"
                  className={!reducedMotion ? 'animate-svg-line-draw' : undefined}
                />
              </svg>
            )}

            <div className="relative grid grid-cols-7 gap-2 sm:gap-2.5">
              {state.grid.map((row, r) =>
                row.map((cell, c) => {
                  const colPlayable = isMyTurn && state.grid[0][c] === null;
                  const isMine = cell === yourRole;
                  const winIdx = winCoordMap.get(`${r}-${c}`);
                  const isWinCell = winIdx !== undefined;
                  const isDimmed = Boolean(
                    state.winner && state.winner !== 'draw' && cell && !isWinCell,
                  );
                  const isLastMove =
                    !state.winner &&
                    state.lastMove?.row === r &&
                    state.lastMove?.col === c;

                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      disabled={!colPlayable}
                      onMouseEnter={() => setHoveredCol(c)}
                      onFocus={() => setHoveredCol(c)}
                      onBlur={() => setHoveredCol((prev) => (prev === c ? null : prev))}
                      onClick={(e) => {
                        if (isRevealing) {
                          e.stopPropagation();
                          skip();
                          return;
                        }
                        onMove({ col: c });
                      }}
                      aria-label={`Row ${r + 1}, Column ${c + 1}${cell ? (isMine ? ', your disc' : `, ${opponentName} disc`) : ', empty'}${isWinCell ? ', winning four' : ''}`}
                      className="w-9 h-9 sm:w-12 sm:h-12 rounded-full bg-[#2C221B] shadow-[inset_0_4px_8px_rgba(0,0,0,0.78),0_1px_0_rgba(255,255,255,0.1)] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA] disabled:cursor-default transition"
                    >
                      {cell && (
                        <div
                          style={
                            isWinCell && !reducedMotion
                              ? { animationDelay: `${winIdx * 120}ms` }
                              : undefined
                          }
                          className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full transition-all duration-500 ease-out flex items-center justify-center ${
                            state.lastMove?.row === r && state.lastMove?.col === c && !reducedMotion
                              ? 'animate-disc-drop'
                              : ''
                          } ${
                            isMine
                              ? 'bg-gradient-to-br from-[#60A5FA] via-[#3B82F6] to-[#1D4ED8] shadow-[inset_0_3px_5px_rgba(255,255,255,0.45),inset_0_-4px_6px_rgba(0,0,0,0.45),0_2px_6px_rgba(0,0,0,0.5)] ring-2 ring-inset ring-blue-300/30'
                              : 'bg-gradient-to-br from-[#FB7185] via-[#EF4444] to-[#B91C1C] shadow-[inset_0_3px_5px_rgba(255,255,255,0.4),inset_0_-4px_6px_rgba(0,0,0,0.45),0_2px_6px_rgba(0,0,0,0.5)] ring-2 ring-inset ring-red-300/30'
                          } ${
                            isDimmed ? 'opacity-35' : ''
                          } ${
                            isWinCell
                              ? `-translate-y-1 scale-105 ring-4 ${
                                  isMine
                                    ? 'ring-[#5eead4] shadow-[0_0_20px_rgba(45,212,191,0.85)]'
                                    : 'ring-[#ffc766] shadow-[0_0_20px_rgba(255,181,71,0.85)]'
                                } ${!reducedMotion ? 'animate-pulse' : ''}`
                              : isLastMove
                                ? 'ring-2 ring-amber-300/80'
                                : ''
                          }`}
                        >
                          {/* Shape indicator for color-blind safety */}
                          <span
                            aria-hidden="true"
                            className={
                              isMine
                                ? 'w-2 h-2 rounded-full bg-white/40'
                                : 'w-2.5 h-2.5 rounded-full border-2 border-white/45'
                            }
                          />
                        </div>
                      )}
                    </button>
                  );
                }),
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Result Modal (shown only after reveal phase completes) */}
      {isResult && winInfo && (
        <div
          className="animate-modal-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="c4-result-title"
        >
          <div className="animate-modal-card-in w-full max-w-md rounded-3xl bg-[#151c19] border border-[#2a3a34] p-7 text-center shadow-2xl">
            <div
              className={`mx-auto mb-4 w-14 h-14 rounded-full flex items-center justify-center border ${
                winInfo.winner === yourRole
                  ? 'bg-[#10302b] border-[#2dd4bf] text-[#2dd4bf]'
                  : winInfo.winner === 'draw'
                    ? 'bg-[#18221e] border-[#3f554b] text-[#eaf3ee]'
                    : 'bg-[#2b1e08] border-[#ffb547] text-[#ffb547]'
              }`}
            >
              <Trophy className="w-7 h-7" />
            </div>

            <h2
              id="c4-result-title"
              className="font-grotesk font-bold text-3xl text-[#eaf3ee]"
            >
              {winInfo.winner === yourRole
                ? 'You win!'
                : winInfo.winner === 'draw'
                  ? 'Draw'
                  : `${opponentName} wins`}
            </h2>
            <p className="mt-1.5 text-sm font-medium text-[#a8bdb4]">{winInfo.reason}</p>

            {seriesScores && (
              <div className="mt-5 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#18221e] border border-[#2a3a34] text-xs font-medium text-[#a8bdb4]">
                <span>Series</span>
                <span className="font-semibold text-[#2dd4bf]">
                  You {seriesScores[yourRole]}
                </span>
                <span>–</span>
                <span className="font-semibold text-[#ffb547]">
                  {seriesScores[oppRole]} {opponentName}
                </span>
              </div>
            )}

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onMove({ action: 'restart' })}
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
