import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlayerRole } from '@tworivals/shared';
import { SlidersHorizontal, Undo2, ChevronLeft, ChevronRight, ArrowDown } from 'lucide-react';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { sound } from '../../lib/sound';
import { ArenaResultCard, GameTwoColShell, SidebarPlayerRows } from './GameShell';

type Connect4Difficulty = 'easy' | 'medium' | 'hard';
type Connect4Mode = 'classic' | 'pop_out';

function findDropRow(grid: (PlayerRole | null)[][], col: number): number {
  for (let r = 5; r >= 0; r--) {
    if (grid[r][col] === null) return r;
  }
  return -1;
}

function checkImmediateFour(grid: (PlayerRole | null)[][], row: number, col: number, player: PlayerRole): boolean {
  const dirs: [number, number][] = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (const [dr, dc] of dirs) {
    let count = 1;
    for (const sign of [1, -1]) {
      for (let k = 1; k < 4; k++) {
        const nr = row + dr * k * sign;
        const nc = col + dc * k * sign;
        if (nr < 0 || nr >= 6 || nc < 0 || nc >= 7 || grid[nr][nc] !== player) break;
        count++;
      }
    }
    if (count >= 4) return true;
  }
  return false;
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
  const [popPreviewCol, setPopPreviewCol] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [threatHint, setThreatHint] = useState<boolean>(true);
  const [reviewingBoard, setReviewingBoard] = useState(false);
  const [reviewPly, setReviewPly] = useState<number | null>(null);
  const [turnTimeLeft, setTurnTimeLeft] = useState<number>(10);

  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const isBotMatch = opponentName === 'AtlasBot';
  const mode: Connect4Mode = state.mode ?? 'classic';
  const turnTimerSec: 0 | 10 = state.turnTimerSec ?? 0;
  const difficulty: Connect4Difficulty = state.difficulty ?? 'medium';
  const history = state.history ?? [];
  const flat = state.grid.flat();
  const totalDiscs = flat.filter(Boolean).length;
  const myDiscCount = flat.filter((c) => c === yourRole).length;
  const oppDiscCount = flat.filter((c) => c === oppRole).length;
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

  useEffect(() => {
    if (!state.winner) {
      setReviewingBoard(false);
      setReviewPly(null);
    }
    setPopPreviewCol(null);
  }, [state.winner, history.length]);

  const displayedGrid = useMemo(() => {
    if (!reviewingBoard || reviewPly === null) return state.grid;
    const g: (PlayerRole | null)[][] = Array.from({ length: 6 }, () => Array(7).fill(null));
    for (let i = 0; i < Math.min(reviewPly, history.length); i++) {
      const mv = history[i];
      if (mv && g[mv.row]) g[mv.row][mv.col] = mv.player;
    }
    return g;
  }, [reviewingBoard, reviewPly, state.grid, history]);

  const displayedLastMove =
    reviewingBoard && reviewPly !== null
      ? reviewPly > 0
        ? history[reviewPly - 1]
        : null
      : state.lastMove;

  const isMyTurn = state.turn === yourRole && !state.winner && !isRevealing;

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

  const columnThreats = useMemo(() => {
    if (!threatHint || state.winner) return Array(7).fill(null) as ('win' | 'block' | null)[];
    return Array.from({ length: 7 }, (_, c) => {
      const r = findDropRow(state.grid, c);
      if (r === -1) return null;
      if (checkImmediateFour(state.grid, r, c, yourRole)) return 'win';
      if (checkImmediateFour(state.grid, r, c, oppRole)) return 'block';
      return null;
    });
  }, [threatHint, state.winner, state.grid, yourRole, oppRole]);

  const canUndo =
    isBotMatch &&
    isMyTurn &&
    history.some((h) => h.player === yourRole);

  const starterLabel =
    (state.startingPlayer ?? 'A') === yourRole
      ? 'You go first'
      : `${opponentName} goes first`;

  const statusTitle = state.winner
    ? state.winner === 'draw'
      ? 'Draw'
      : state.winner === yourRole
        ? 'Four in a row!'
        : `${opponentName} connected four`
    : isMyTurn
      ? 'Your turn'
      : `${opponentName}'s turn`;

  const statusDetail = state.winner
    ? winInfo?.reason
    : isMyTurn
      ? `${mode === 'pop_out' ? 'Drop or pop bottom disc' : 'Drop a disc'}${turnTimerSec === 10 ? ` · ${turnTimeLeft}s` : ''}`
      : 'Waiting for move…';

  const boardContent = (
    <div className="relative flex flex-col items-center max-w-[94vw] mx-auto">
      <div className="sr-only" aria-live="polite">
        {winInfo
          ? `${winInfo.winner === yourRole ? 'You win.' : winInfo.winner === 'draw' ? 'Draw.' : `${opponentName} wins.`} ${winInfo.reason}`
          : statusTitle}
      </div>

      {/* Floating Disc Preview & Threat Hint Row */}
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5 px-2 h-10 sm:h-11 items-center">
        {Array.from({ length: 7 }).map((_, c) => {
          const colPlayable = isMyTurn && state.grid[0][c] === null;
          const showPreview = colPlayable && hoveredCol === c;
          const threat = columnThreats[c];
          return (
            <div key={c} className="w-[min(10.5vw,38px)] sm:w-12 flex items-center justify-center relative" aria-hidden="true">
              {showPreview ? (
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-[#32E6C5] border-2 border-[#8ff5e3] translate-y-1 transition-transform duration-150" />
              ) : threat === 'win' ? (
                <span className="px-1.5 py-0.5 rounded-full bg-[#102320] border border-[#32E6C5] text-[9px] font-extrabold text-[#32E6C5]">
                  WIN
                </span>
              ) : threat === 'block' ? (
                <span className="px-1.5 py-0.5 rounded-full bg-[#251312] border border-[#F26457] text-[9px] font-extrabold text-[#F26457]">
                  BLOCK
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Obsidian Board Grid Frame */}
      <div
        onMouseLeave={() => setHoveredCol(null)}
        className={`relative rounded-[16px] bg-[#101413] border p-3 sm:p-3.5 transition-colors duration-150 ${
          state.winner === 'draw' && isRevealing && !reducedMotion
            ? 'border-[#E8A838] animate-pulse'
            : 'border-[#222A28]'
        }`}
      >
        {isMyTurn && hoveredCol !== null && state.grid[0][hoveredCol] === null && (
          <div
            className="pointer-events-none absolute top-0 bottom-0 rounded-xl bg-[#32E6C5]/[0.06] transition-all duration-150"
            style={{
              left: `calc(0.75rem + ${hoveredCol} * ((100% - 1.5rem) / 7))`,
              width: `calc((100% - 1.5rem) / 7)`,
            }}
            aria-hidden="true"
          />
        )}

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
                stroke="#32E6C5"
                strokeWidth="3"
                strokeLinecap="round"
                strokeOpacity="0.92"
                className={!reducedMotion ? 'animate-svg-line-draw' : undefined}
              />
            </svg>
          )}

          <div className="relative grid grid-cols-7 gap-1.5 sm:gap-2.5">
            {displayedGrid.map((row, r) =>
              row.map((cell, c) => {
                const colPlayable = !reviewingBoard && isMyTurn && state.grid[0][c] === null;
                const canPopOut =
                  !reviewingBoard && isMyTurn && mode === 'pop_out' && r === 5 && cell === yourRole;
                const isMine = cell === yourRole;
                const winIdx = reviewingBoard && reviewPly !== null && reviewPly < history.length ? undefined : winCoordMap.get(`${r}-${c}`);
                const isWinCell = winIdx !== undefined;
                const isDimmed = Boolean(
                  !(reviewingBoard && reviewPly !== null && reviewPly < history.length) &&
                    state.winner &&
                    state.winner !== 'draw' &&
                    cell &&
                    !isWinCell,
                );
                const isLastMove =
                  displayedLastMove?.row === r && displayedLastMove?.col === c;
                const isGhostTarget = !cell && ghostSlotRow === r && hoveredCol === c;
                const isPopTargetBottom = popPreviewCol === c && r === 5 && cell !== null;
                const isPopDropping = popPreviewCol === c && r < 5 && cell !== null;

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
                        if (popPreviewCol === c) {
                          setPopPreviewCol(null);
                          onMove({ action: 'pop_out', col: c });
                        } else {
                          setPopPreviewCol(c);
                        }
                        return;
                      }
                      if (colPlayable) {
                        setPopPreviewCol(null);
                        onMove({ col: c });
                      }
                    }}
                    aria-label={`Row ${r + 1}, Column ${c + 1}${cell ? (isMine ? ', your disc' : `, ${opponentName} disc`) : ', empty'}`}
                    className={`relative w-[min(10.5vw,38px)] h-[min(10.5vw,38px)] sm:w-12 sm:h-12 rounded-full bg-[#0D1110] border flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#32E6C5] disabled:cursor-default transition-colors duration-150 ${
                      isPopTargetBottom
                        ? 'border-[#F26457] ring-2 ring-[#F26457]/60'
                        : isPopDropping
                          ? 'border-[#E8A838]'
                          : 'border-[#222A28]'
                    }`}
                  >
                    {isGhostTarget && (
                      <span
                        aria-hidden="true"
                        className="w-7 h-7 sm:w-9 sm:h-9 rounded-full border-2 border-dashed border-[#32E6C5]/70 bg-[#102320]"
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
                        className={`relative w-[min(8.5vw,32px)] h-[min(8.5vw,32px)] sm:w-10 sm:h-10 rounded-full transition-all duration-300 flex items-center justify-center ${
                          isLastMove && !reducedMotion ? 'animate-disc-drop' : ''
                        } ${
                          isMine
                            ? 'bg-[#32E6C5] border-2 border-[#7cf3de] text-[#0B1210]'
                            : 'bg-[#E8A838] border-2 border-[#f4c977] text-[#261804]'
                        } ${isDimmed ? 'opacity-30' : ''} ${
                          canPopOut ? 'hover:scale-95 hover:ring-2 hover:ring-[#F3F6F5] cursor-pointer' : ''
                        } ${
                          isWinCell
                            ? `scale-105 ring-2 ring-[#F3F6F5] ${!reducedMotion ? 'animate-pulse' : ''}`
                            : isLastMove
                              ? 'ring-2 ring-[#F3F6F5]/80'
                              : ''
                        }`}
                      >
                        {isPopDropping ? (
                          <ArrowDown className="w-4 h-4 animate-bounce" aria-hidden="true" />
                        ) : (
                          <span
                            aria-hidden="true"
                            className={
                              isMine
                                ? 'w-2 h-2 rounded-full bg-[#0B1210]/35'
                                : 'w-2.5 h-2.5 rounded-full border-2 border-[#261804]/40'
                            }
                          />
                        )}
                      </div>
                    )}
                  </button>
                );
              }),
            )}
          </div>
        </div>

        {/* Dedicated Pop-Out Control Row when Pop-Out Mode is Active */}
        {mode === 'pop_out' && isMyTurn && !state.winner && !reviewingBoard && (
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5 pt-2">
            {Array.from({ length: 7 }).map((_, c) => {
              const legalPop = state.grid[5][c] === yourRole;
              const staged = popPreviewCol === c;
              return (
                <button
                  key={c}
                  type="button"
                  disabled={!legalPop}
                  onMouseEnter={() => legalPop && setPopPreviewCol(c)}
                  onClick={() => {
                    if (!legalPop) return;
                    if (staged) {
                      setPopPreviewCol(null);
                      onMove({ action: 'pop_out', col: c });
                    } else {
                      setPopPreviewCol(c);
                    }
                  }}
                  className={`h-7 rounded-[8px] border text-[10px] font-bold transition-colors ${
                    staged
                      ? 'bg-[#F26457] border-[#F26457] text-[#0B1210] cursor-pointer'
                      : legalPop
                        ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5] hover:bg-[#32E6C5] hover:text-[#0B1210] cursor-pointer'
                        : 'bg-[#141918] border-[#222A28] text-[#8C9895]/30 cursor-default'
                  }`}
                >
                  {staged ? 'Confirm' : 'Pop'}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  const sidebarContent =
    isResult && winInfo && !reviewingBoard ? (
      <ArenaResultCard
        headline={
          winInfo.winner === yourRole
            ? 'You Win!'
            : winInfo.winner === 'draw'
              ? 'Draw'
              : 'You Lose'
        }
        outcome={
          winInfo.winner === yourRole
            ? 'win'
            : winInfo.winner === 'draw'
              ? 'draw'
              : 'loss'
        }
        subtitle={winInfo.reason}
        statLabel="Total moves"
        statValue={`${history.length} moves`}
        yourValue={`${myDiscCount} discs`}
        oppValue={`${oppDiscCount} discs`}
        opponentName={opponentName}
        onRematch={() => onMove({ action: 'restart' })}
        onReview={() => setReviewingBoard(true)}
        onNewGame={onLeave}
      />
    ) : (
      <>
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#8C9895]">
            Match Info
          </h3>
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-label="Connect 4 settings"
            className={`p-1.5 rounded-[10px] border transition-colors duration-150 cursor-pointer ${
              settingsOpen
                ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                : 'bg-[#101413] border-[#222A28] text-[#8C9895] hover:text-[#F3F6F5]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>

        <SidebarPlayerRows
          activeRole={state.turn}
          yourRole={yourRole}
          opponentName={opponentName}
          yourStat={myDiscCount}
          oppStat={oppDiscCount}
          yourSub={state.startingPlayer === yourRole ? 'First move' : undefined}
          oppSub={state.startingPlayer === oppRole ? 'First move' : undefined}
          isOver={Boolean(state.winner)}
        />

        <div className="rounded-[12px] bg-[#101413] border border-[#222A28] px-3.5 py-2.5 space-y-1 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[#8C9895]">Progress</span>
            <span className="font-semibold text-[#F3F6F5] tabular-nums">
              Move {history.length} · {discsLeft} left
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#8C9895]">Starter</span>
            <span className="font-semibold text-[#F3F6F5]">{starterLabel}</span>
          </div>
          {history.length === 0 && (
            <p className="text-[11px] text-[#32E6C5] pt-1 border-t border-[#222A28]">
              Tap any column 1–7 to drop the opening disc.
            </p>
          )}
        </div>

        {settingsOpen && (
          <div className="rounded-[12px] bg-[#101413] border border-[#222A28] p-3 space-y-2.5 text-xs">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C9895]">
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
                    className={`py-1.5 rounded-[10px] border font-semibold transition-colors duration-150 cursor-pointer ${
                      mode === m
                        ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                        : 'bg-[#141918] border-[#252D2B] text-[#8C9895]'
                    }`}
                  >
                    {m === 'classic' ? 'Classic' : 'Pop-Out'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C9895]">
                Turn Timer
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {([0, 10] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onMove({ action: 'set_timer', turnTimerSec: sec })}
                    className={`py-1.5 rounded-[10px] border font-semibold transition-colors duration-150 cursor-pointer ${
                      turnTimerSec === sec
                        ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                        : 'bg-[#141918] border-[#252D2B] text-[#8C9895]'
                    }`}
                  >
                    {sec === 0 ? 'Off' : '10s'}
                  </button>
                ))}
              </div>
            </div>

            {isBotMatch && (
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C9895]">
                  Bot Difficulty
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
                      className={`py-1.5 rounded-[10px] border font-semibold transition-colors duration-150 cursor-pointer ${
                        difficulty === d.id
                          ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                          : 'bg-[#141918] border-[#252D2B] text-[#8C9895]'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <label className="flex items-center justify-between pt-1 cursor-pointer">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C9895]">
                Threat Hint (Win/Block)
              </span>
              <input
                type="checkbox"
                checked={threatHint}
                onChange={(e) => setThreatHint(e.target.checked)}
                className="accent-[#32E6C5]"
              />
            </label>
          </div>
        )}

        <div className="space-y-2">
          {reviewingBoard && state.winner && history.length > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-[10px] bg-[#101413] border border-[#222A28] p-1.5">
              <button
                type="button"
                onClick={() => setReviewPly((p) => Math.max(0, (p ?? history.length) - 1))}
                disabled={(reviewPly ?? history.length) <= 0}
                aria-label="Previous move"
                className="p-1.5 rounded-[8px] hover:bg-[#19201E] disabled:opacity-35 text-[#F3F6F5] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-bold text-[#F3F6F5] tabular-nums">
                Replay: Move {reviewPly ?? history.length} / {history.length}
              </span>
              <button
                type="button"
                onClick={() => setReviewPly((p) => Math.min(history.length, (p ?? history.length) + 1))}
                disabled={(reviewPly ?? history.length) >= history.length}
                aria-label="Next move"
                className="p-1.5 rounded-[8px] hover:bg-[#19201E] disabled:opacity-35 text-[#F3F6F5] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex gap-2">
            {canUndo && (
              <button
                type="button"
                onClick={() => onMove({ action: 'undo' })}
                className="flex-1 h-10 rounded-[10px] bg-[#101413] hover:bg-[#19201E] border border-[#252D2B] text-xs font-semibold text-[#F3F6F5] flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                Undo
              </button>
            )}
            {reviewingBoard && state.winner && (
              <button
                type="button"
                onClick={() => {
                  setReviewPly(null);
                  setReviewingBoard(false);
                }}
                className="flex-1 h-10 rounded-[10px] bg-[#32E6C5] text-[#0B1210] text-xs font-bold transition-colors duration-150 cursor-pointer"
              >
                View Result
              </button>
            )}
          </div>
        </div>
      </>
    );

  return (
    <GameTwoColShell
      statusTitle={statusTitle}
      statusDetail={statusDetail}
      statusDanger={Boolean(state.winner && state.winner !== yourRole && state.winner !== 'draw')}
      canSkip={isRevealing}
      onSkip={skip}
      statusProgressPct={isMyTurn && turnTimerSec === 10 ? (turnTimeLeft / 10) * 100 : undefined}
      statusUrgent={turnTimeLeft <= 3}
      boardContent={boardContent}
      sidebarContent={sidebarContent}
      onBoardClick={isRevealing ? skip : undefined}
    />
  );
}
