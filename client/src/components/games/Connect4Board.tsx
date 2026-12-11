import { useState } from 'react';
import { PlayerRole } from '@tworivals/shared';
import { ArrowDown } from 'lucide-react';

export function Connect4Board({
  state,
  yourRole,
  opponentName = 'Opponent',
  onMove,
}: {
  state: { grid: (PlayerRole | null)[][]; turn: PlayerRole };
  yourRole: PlayerRole;
  opponentName?: string;
  onMove: (m: { col: number }) => void;
}) {
  const [hoveredCol, setHoveredCol] = useState<number | null>(null);
  const isMyTurn = state.turn === yourRole;

  return (
    <div className="flex flex-col items-center gap-4 py-2">
      {/* Turn Status Pill */}
      <div
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/[0.06] border border-white/10 text-xs sm:text-sm font-semibold text-[#EAE4DD] shadow-sm"
      >
        {isMyTurn && <ArrowDown className="w-3.5 h-3.5 text-[#93C5FD]" aria-hidden="true" />}
        <span>{isMyTurn ? 'Your Turn — Drop a Disc' : `${opponentName}'s Turn`}</span>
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
          className="relative rounded-2xl bg-gradient-to-b from-[#6A5241] to-[#523F32] border-2 border-[#7E634F] p-3.5 sm:p-4 shadow-[0_24px_50px_-12px_rgba(0,0,0,0.85),inset_0_2px_4px_rgba(255,255,255,0.14)]"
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

          <div className="relative grid grid-cols-7 gap-2 sm:gap-2.5">
            {state.grid.map((row, r) =>
              row.map((cell, c) => {
                const colPlayable = isMyTurn && state.grid[0][c] === null;
                const isMine = cell === yourRole;
                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    disabled={!colPlayable}
                    onMouseEnter={() => setHoveredCol(c)}
                    onFocus={() => setHoveredCol(c)}
                    onBlur={() => setHoveredCol((prev) => (prev === c ? null : prev))}
                    onClick={() => onMove({ col: c })}
                    aria-label={`Drop disc in column ${c + 1}`}
                    className="w-9 h-9 sm:w-12 sm:h-12 rounded-full bg-[#2C221B] shadow-[inset_0_4px_8px_rgba(0,0,0,0.78),0_1px_0_rgba(255,255,255,0.1)] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA] disabled:cursor-default transition"
                  >
                    {cell && (
                      <div
                        className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full transition-transform ${
                          isMine
                            ? 'bg-gradient-to-br from-[#60A5FA] via-[#3B82F6] to-[#1D4ED8] shadow-[inset_0_3px_5px_rgba(255,255,255,0.45),inset_0_-4px_6px_rgba(0,0,0,0.45),0_2px_6px_rgba(0,0,0,0.5)] ring-2 ring-inset ring-blue-300/30'
                            : 'bg-gradient-to-br from-[#FB7185] via-[#EF4444] to-[#B91C1C] shadow-[inset_0_3px_5px_rgba(255,255,255,0.4),inset_0_-4px_6px_rgba(0,0,0,0.45),0_2px_6px_rgba(0,0,0,0.5)] ring-2 ring-inset ring-red-300/30'
                        }`}
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
