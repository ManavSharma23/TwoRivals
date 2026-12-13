import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlayerRole } from '@tworivals/shared';
import { ArrowDown, RotateCcw, SlidersHorizontal, Sparkles, Undo2 } from 'lucide-react';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { sound } from '../../lib/sound';

type Connect4Difficulty = 'easy' | 'medium' | 'hard';
type Connect4Mode = 'classic' | 'pop_out';

const CONFETTI_COLORS = ['#F5B82E', '#60A5FA', '#FB7185', '#FDE68A', '#34D399'];

function findDropRow(grid: (PlayerRole | null)[][], col: number): number {
  for (let r = 5; r >= 0; r--) {
    if (grid[r][col] === null) return r;
  }
  return -1;
}

export function Connect4Board({
  state,
  yourRole,
  opponentName = 'AtlasBot',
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
    history?: { row: number; col: number; player: PlayerRole }[];
    startingPlayer?: PlayerRole;
    difficulty?: Connect4Difficulty;
    mode?: Connect4Mode;
    turnTimerSec?: 0 | 10;
    draws?: number;
  };
  yourRole: PlayerRole;
  opponentName?: string;
  seriesScores?: unknown;
  onLeave?: () => void;
  onRevealComplete?: () => void;
  onMove: (m: unknown) => void;
}) {
  const [hoveredCol, setHoveredCol] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [turnTimeLeft, setTurnTimeLeft] = useState<number>(10);

  const isBotMatch = opponentName === 'AtlasBot';
  const mode: Connect4Mode = state.mode ?? 'classic';
  const turnTimerSec: 0 | 10 = state.turnTimerSec ?? 0;
  const difficulty: Connect4Difficulty = state.difficulty ?? 'medium';
  const history = state.history ?? [];
  const totalDiscs = state.grid.flat().filter(Boolean).length;
  const discsLeft = Math.max(0, 42 - totalDiscs);

  const prevWinnerRef = useRef(state.winner);
  const prevDiscCountRef = useRef(totalDiscs);
  const autoDroppedKeyRef = useRef<string | null>(null);

  const winInfo: WinInfo<[number, number][] | null> | null = useMemo(() => {
    if (!state.winner) return null;
    const reason =
      state.winReason ??
      (state.winner === 'draw'
        ? 'Board full · Draw'
        : state.winDirection
          ? `${state.winDirection.charAt(0).toUpperCase() + state.winDirection.slice(1)} 4-in-a-Row`
          : '4-in-a-Row');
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

  const isMyTurn = state.turn === yourRole && !state.winner && !isRevealing;

  // Woody/acrylic clack sound when a new disc lands
  useEffect(() => {
    if (totalDiscs !== prevDiscCountRef.current && totalDiscs > 0 && !state.winner) {
      sound.connect4Drop();
    }
    prevDiscCountRef.current = totalDiscs;
  }, [totalDiscs, state.winner]);

  useEffect(() => {
    if (state.winner && state.winner !== prevWinnerRef.current) {
      if (state.winner === yourRole) sound.win();
      else if (state.winner === 'draw') sound.draw();
      else sound.lose();
    }
    prevWinnerRef.current = state.winner;
  }, [state.winner, yourRole]);

  // Optional 10-second turn timer
  const turnKey = `${state.turn}-${history.length}-${totalDiscs}-${turnTimerSec}`;
  useEffect(() => {
    if (isMyTurn && turnTimerSec === 10) {
      setTurnTimeLeft(10);
    }
  }, [isMyTurn, turnKey, turnTimerSec]);

  useEffect(() => {
    if (!isMyTurn || turnTimerSec !== 10) return;
    if (turnTimeLeft <= 0) {
      if (autoDroppedKeyRef.current !== turnKey) {
        autoDroppedKeyRef.current = turnKey;
        const openCols = Array.from({ length: 7 }, (_, c) => c).filter(
          (c) => state.grid[0][c] === null,
        );
        if (openCols.length > 0) {
          const pick = openCols[Math.floor(Math.random() * openCols.length)];
          onMove({ col: pick });
        }
      }
      return;
    }
    const id = window.setTimeout(() => setTurnTimeLeft((p) => Math.max(0, p - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [isMyTurn, turnTimerSec, turnTimeLeft, turnKey, state.grid, onMove]);

  const dropCol = useCallback(
    (c: number) => {
      if (!isMyTurn || state.grid[0][c] !== null) return;
      onMove({ col: c });
    },
    [isMyTurn, state.grid, onMove],
  );

  // Keyboard play: 1-7 keys, Left/Right arrows + Space/Enter
  useEffect(() => {
    if (!isMyTurn || settingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key >= '1' && e.key <= '7') {
        e.preventDefault();
        const col = Number(e.key) - 1;
        setHoveredCol(col);
        dropCol(col);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setHoveredCol((prev) => (prev === null ? 3 : Math.max(0, prev - 1)));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setHoveredCol((prev) => (prev === null ? 3 : Math.min(6, prev + 1)));
      } else if ((e.key === 'Enter' || e.key === ' ') && hoveredCol !== null) {
        e.preventDefault();
        dropCol(hoveredCol);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMyTurn, settingsOpen, hoveredCol, dropCol]);

  const winCoordMap = useMemo(() => {
    const map = new Map<string, number>();
    state.winLine?.forEach(([r, c], idx) => {
      map.set(`${r}-${c}`, idx);
    });
    return map;
  }, [state.winLine]);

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

  const ghostSlotRow = useMemo(() => {
    if (!isMyTurn || hoveredCol === null) return -1;
    return findDropRow(state.grid, hoveredCol);
  }, [isMyTurn, hoveredCol, state.grid]);

  const canUndo =
    isBotMatch &&
    isMyTurn &&
    history.some((h) => h.player === yourRole);

  const starterLabel =
    (state.startingPlayer ?? 'A') === yourRole
      ? 'You go first'
      : `${opponentName} goes first`;

  return (
    <div
      className="relative flex flex-col items-center gap-3 py-1"
      onClick={isRevealing ? skip : undefined}
    >
      <div className="sr-only" aria-live="polite">
        {winInfo
          ? `${winInfo.winner === yourRole ? 'You win.' : winInfo.winner === 'draw' ? 'Draw.' : `${opponentName} wins.`} ${winInfo.reason}`
          : isMyTurn
            ? 'Your turn. Drop a disc.'
            : `${opponentName}'s turn.`}
      </div>

      {/* Compact Top Meta Row: Starter, Move/Discs Counter, Mode, Undo, Settings */}
      <div className="w-full max-w-lg flex items-center justify-between gap-2 flex-wrap px-1">
        <div className="flex items-center gap-2 text-[11px] font-medium text-[#D6C7B8]">
          <span className="px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10">
            {mode === 'pop_out' ? 'Pop-Out' : 'Classic'}
          </span>
          <span>
            Move {history.length} · {discsLeft} left
          </span>
          <span className="hidden sm:inline text-white/45">· {starterLabel}</span>
        </div>

        <div className="flex items-center gap-1.5">
          {canUndo && (
            <button
              type="button"
              onClick={() => onMove({ action: 'undo' })}
              title="Undo last move"
              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-[#EAE4DD] flex items-center gap-1 transition cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Undo</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-label="Connect 4 settings"
            className={`p-1.5 rounded-lg border transition cursor-pointer ${
              settingsOpen
                ? 'bg-[#F5B82E]/20 border-[#F5B82E] text-[#F5B82E]'
                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-[#EAE4DD]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Compact Settings Popover */}
      {settingsOpen && (
        <div className="animate-phase-fade w-full max-w-md rounded-2xl bg-[#271F19] border border-[#7E634F] p-4 shadow-2xl space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#C7B5A5]">
                Mode (New Game)
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['classic', 'pop_out'] as Connect4Mode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      onMove({ action: 'restart', mode: m });
                      setSettingsOpen(false);
                    }}
                    className={`py-1.5 rounded-lg border font-semibold transition cursor-pointer ${
                      mode === m
                        ? 'bg-[#F5B82E]/20 border-[#F5B82E] text-[#F5B82E]'
                        : 'bg-white/[0.04] border-white/10 text-white/75'
                    }`}
                  >
                    {m === 'classic' ? 'Classic' : 'Pop-Out'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#C7B5A5]">
                10s Turn Timer
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {([0, 10] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onMove({ action: 'set_timer', turnTimerSec: sec })}
                    className={`py-1.5 rounded-lg border font-semibold transition cursor-pointer ${
                      turnTimerSec === sec
                        ? 'bg-[#F5B82E]/20 border-[#F5B82E] text-[#F5B82E]'
                        : 'bg-white/[0.04] border-white/10 text-white/75'
                    }`}
                  >
                    {sec === 0 ? 'Off' : '10s'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {isBotMatch && (
            <div className="space-y-1 pt-1 border-t border-white/10">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#C7B5A5]">
                AtlasBot Difficulty
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'easy', label: 'Casual' },
                    { id: 'medium', label: 'Tactical' },
                    { id: 'hard', label: 'Master' },
                  ] as { id: Connect4Difficulty; label: string }[]
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onMove({ action: 'set_difficulty', difficulty: d.id })}
                    className={`py-1.5 rounded-lg border font-semibold transition cursor-pointer ${
                      difficulty === d.id
                        ? 'bg-[#F5B82E]/20 border-[#F5B82E] text-[#F5B82E]'
                        : 'bg-white/[0.04] border-white/10 text-white/75'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Floating Tabletop Result Banner (shown above board after reveal) */}
      {isResult && winInfo ? (
        <div className="animate-modal-card-in relative w-full max-w-md rounded-2xl bg-gradient-to-b from-[#3A2D24] to-[#271F19] border-2 border-[#F5B82E]/70 px-5 py-3.5 shadow-2xl flex items-center justify-between gap-3 overflow-hidden">
          {winInfo.winner === yourRole && !reducedMotion && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              {Array.from({ length: 12 }).map((_, idx) => (
                <span
                  key={idx}
                  className="animate-confetti-fall absolute top-0 w-2 h-2 rounded-xs"
                  style={{
                    left: `${6 + idx * 8}%`,
                    backgroundColor: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
                    animationDelay: `${(idx % 4) * 80}ms`,
                  }}
                />
              ))}
            </div>
          )}
          <div className="relative z-10 flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-5 h-5 text-[#F5B82E] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-black text-white truncate">
                {winInfo.winner === yourRole
                  ? 'You Win!'
                  : winInfo.winner === 'draw'
                    ? 'Draw Game'
                    : `${opponentName} Wins!`}
              </div>
              <div className="text-xs font-medium text-[#FDE68A] truncate">
                {winInfo.reason}
              </div>
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onMove({ action: 'restart' })}
              className="px-3.5 py-2 rounded-xl bg-[#F5B82E] hover:bg-[#F7C54F] text-[#1C1714] font-black text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Rematch
            </button>
            {onLeave && (
              <button
                type="button"
                onClick={onLeave}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition cursor-pointer"
              >
                Menu
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Turn / Reveal Status Pill with Optional 10s Timer Bar */
        <div className="flex items-center gap-2.5 flex-wrap justify-center">
          <div
            role="status"
            className={`relative overflow-hidden inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-xs sm:text-sm font-semibold shadow-sm transition-colors ${
              state.winner === yourRole
                ? 'bg-[#1B2B48] border-[#60A5FA]/70 text-blue-100'
                : state.winner && state.winner !== 'draw'
                  ? 'bg-[#3B1E1C] border-[#FB7185]/70 text-red-100'
                  : state.winner === 'draw'
                    ? 'bg-white/10 border-white/25 text-white'
                    : 'bg-white/[0.06] border-white/10 text-[#EAE4DD]'
            }`}
          >
            {isMyTurn && <ArrowDown className="w-3.5 h-3.5 text-[#93C5FD]" aria-hidden="true" />}
            <span>
              {state.winner
                ? state.winner === 'draw'
                  ? 'Board full, draw!'
                  : state.winner === yourRole
                    ? 'You connected four!'
                    : `${opponentName} connected four!`
                : isMyTurn
                  ? `Your Turn — Drop a Disc${turnTimerSec === 10 ? ` · ${turnTimeLeft}s` : ''}`
                  : `${opponentName}'s Turn`}
            </span>
            {isMyTurn && turnTimerSec === 10 && (
              <span
                className={`absolute bottom-0 left-0 h-0.5 transition-all duration-1000 ease-linear ${
                  turnTimeLeft <= 3 ? 'bg-[#FB7185]' : 'bg-[#60A5FA]'
                }`}
                style={{ width: `${(turnTimeLeft / 10) * 100}%` }}
              />
            )}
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
      )}

      {/* Board + Floating Hover Disc Preview + Walnut Stand Feet */}
      <div className="relative flex flex-col items-center pb-3">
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

          {/* Grid Wrapper with Glowing Golden Winning-Line SVG Overlay */}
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
                  stroke="#F5B82E"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeOpacity="0.95"
                  className={!reducedMotion ? 'animate-svg-line-draw' : undefined}
                />
              </svg>
            )}

            <div className="relative grid grid-cols-7 gap-2 sm:gap-2.5">
              {state.grid.map((row, r) =>
                row.map((cell, c) => {
                  const colPlayable = isMyTurn && state.grid[0][c] === null;
                  const canPopOut =
                    isMyTurn && mode === 'pop_out' && r === 5 && cell === yourRole;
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
                  const isGhostTarget = !cell && ghostSlotRow === r && hoveredCol === c;

                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      disabled={!colPlayable && !canPopOut}
                      onMouseEnter={() => setHoveredCol(c)}
                      onFocus={() => setHoveredCol(c)}
                      onBlur={() => setHoveredCol((prev) => (prev === c ? null : prev))}
                      onClick={(e) => {
                        if (isRevealing) {
                          e.stopPropagation();
                          skip();
                          return;
                        }
                        if (canPopOut) {
                          onMove({ action: 'pop_out', col: c });
                          return;
                        }
                        if (colPlayable) {
                          onMove({ col: c });
                        }
                      }}
                      aria-label={`Row ${r + 1}, Column ${c + 1}${cell ? (isMine ? ', your disc' : `, ${opponentName} disc`) : ', empty'}${canPopOut ? ', click to pop out' : ''}`}
                      className="relative w-9 h-9 sm:w-12 sm:h-12 rounded-full bg-[#2C221B] shadow-[inset_0_4px_8px_rgba(0,0,0,0.78),inset_0_-1px_2px_rgba(255,220,180,0.12),0_1px_0_rgba(255,255,255,0.1)] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA] disabled:cursor-default transition"
                    >
                      {/* Ghost target ring in lowest empty slot */}
                      {isGhostTarget && (
                        <span
                          aria-hidden="true"
                          className="w-7 h-7 sm:w-9 sm:h-9 rounded-full border-2 border-dashed border-[#60A5FA]/70 bg-[#3B82F6]/15 transition-all"
                        />
                      )}

                      {cell && (
                        <div
                          style={{
                            ...(isLastMove && !reducedMotion
                              ? { animationDuration: `${160 + r * 40}ms` }
                              : undefined),
                            ...(isWinCell && !reducedMotion
                              ? { animationDelay: `${winIdx * 120}ms` }
                              : undefined),
                          }}
                          className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full transition-all duration-500 ease-out flex items-center justify-center ${
                            isLastMove && !reducedMotion ? 'animate-disc-drop' : ''
                          } ${
                            isMine
                              ? 'bg-gradient-to-br from-[#60A5FA] via-[#3B82F6] to-[#1D4ED8] shadow-[inset_0_3px_5px_rgba(255,255,255,0.45),inset_0_-4px_6px_rgba(0,0,0,0.45),0_2px_6px_rgba(0,0,0,0.5)] ring-2 ring-inset ring-blue-300/30'
                              : 'bg-gradient-to-br from-[#FB7185] via-[#EF4444] to-[#B91C1C] shadow-[inset_0_3px_5px_rgba(255,255,255,0.4),inset_0_-4px_6px_rgba(0,0,0,0.45),0_2px_6px_rgba(0,0,0,0.5)] ring-2 ring-inset ring-red-300/30'
                          } ${isDimmed ? 'opacity-35' : ''} ${
                            canPopOut ? 'hover:scale-95 hover:ring-amber-300 cursor-pointer' : ''
                          } ${
                            isWinCell
                              ? `-translate-y-1 scale-105 ring-4 ring-[#F5B82E] shadow-[0_0_22px_rgba(245,184,46,0.9)] ${!reducedMotion ? 'animate-pulse' : ''}`
                              : isLastMove
                                ? 'ring-2 ring-[#F5B82E] shadow-[0_0_16px_rgba(245,184,46,0.75)]'
                                : ''
                          }`}
                        >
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

          {/* Dark-Walnut Stand Feet under bottom corners */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-3 left-4 w-8 h-3 rounded-b-lg bg-gradient-to-b from-[#4B382B] to-[#2C2018] border-x border-b border-[#7E634F]/50 shadow-lg"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-3 right-4 w-8 h-3 rounded-b-lg bg-gradient-to-b from-[#4B382B] to-[#2C2018] border-x border-b border-[#7E634F]/50 shadow-lg"
          />
        </div>
      </div>
    </div>
  );
}
