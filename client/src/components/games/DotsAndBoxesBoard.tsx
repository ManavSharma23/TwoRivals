import { useEffect, useMemo, useRef, useState } from 'react';
import { PlayerRole, SeriesScores } from '@tworivals/shared';
import { ArrowDown, Trophy } from 'lucide-react';
import { sound } from '../../lib/sound';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';

type DotsSize = 3 | 4 | 5;
type Difficulty = 'easy' | 'medium' | 'hard';

interface DotsState {
  size?: DotsSize;
  round?: number;
  hEdges: (PlayerRole | boolean | null)[][];
  vEdges: (PlayerRole | boolean | null)[][];
  boxes: (PlayerRole | null)[][];
  scores: { A: number; B: number };
  turn: PlayerRole;
  winner?: PlayerRole | 'draw' | null;
  winReason?: string | null;
  lastEdge?: { type: 'h' | 'v'; row: number; col: number; player: PlayerRole } | null;
  lastClosedCount?: number;
  history?: { type: 'h' | 'v'; row: number; col: number; player: PlayerRole; closed: number }[];
  difficulty?: Difficulty;
}

function edgeOwner(val: PlayerRole | boolean | null): PlayerRole | null {
  if (val === 'A' || val === 'B') return val;
  if (val === true) return 'A';
  return null;
}

export function DotsAndBoxesBoard({
  state,
  yourRole,
  opponentName = 'AtlasBot',
  seriesScores,
  sentReaction = null,
  lastReaction = null,
  onLeave,
  onRevealComplete,
  onMove,
}: {
  state: DotsState;
  yourRole: PlayerRole;
  opponentName?: string;
  seriesScores?: SeriesScores;
  sentReaction?: string | null;
  lastReaction?: string | null;
  onLeave?: () => void;
  onRevealComplete?: () => void;
  onMove: (
    m:
      | { type: 'h' | 'v'; row: number; col: number }
      | { action: 'undo' | 'restart'; size?: DotsSize; difficulty?: Difficulty }
  ) => void;
}) {
  const isBotMatch = opponentName === 'AtlasBot';
  const size: DotsSize = state.size ?? 4;
  const round = state.round ?? 1;
  const difficulty: Difficulty = state.difficulty ?? 'medium';
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const isMyTurn = state.turn === yourRole && !state.winner;

  const [announcement, setAnnouncement] = useState('');
  const boardRef = useRef<HTMLDivElement | null>(null);
  const prevHistoryLenRef = useRef(state.history?.length ?? 0);
  const prevWinnerRef = useRef(state.winner);

  const oppDisplayName = isBotMatch ? 'AtlasBot' : opponentName;

  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    const reason =
      state.winner === yourRole
        ? `You won ${state.scores[yourRole]}–${state.scores[oppRole]}`
        : state.winner === 'draw'
        ? `Draw ${state.scores[yourRole]}–${state.scores[oppRole]}`
        : `${oppDisplayName} won ${state.scores[oppRole]}–${state.scores[yourRole]}`;
    return { winner: state.winner, reason };
  }, [state.winner, state.scores, yourRole, oppRole, oppDisplayName]);

  const { isRevealing, isResult, reducedMotion, skip } = useRevealThenResult(
    winInfo,
    2000,
    { onResult: onRevealComplete },
  );
  const oppInitial = oppDisplayName[0]?.toUpperCase() ?? 'A';

  useEffect(() => {
    const len = state.history?.length ?? 0;
    if (len > prevHistoryLenRef.current) {
      const closed = state.lastClosedCount ?? 0;
      if (closed > 0) {
        sound.boxPop();
        const actor = state.lastEdge?.player === yourRole ? 'You' : oppDisplayName;
        setAnnouncement(
          `${actor} captured ${closed} ${closed === 1 ? 'box' : 'boxes'}. ${
            state.turn === yourRole ? 'Your turn again.' : `${oppDisplayName} goes again.`
          }`
        );
      } else {
        sound.tick();
        setAnnouncement(state.turn === yourRole ? 'Your turn' : `${oppDisplayName}'s turn`);
      }
    }
    prevHistoryLenRef.current = len;
  }, [
    state.history?.length,
    state.lastClosedCount,
    state.lastEdge?.player,
    state.turn,
    yourRole,
    oppDisplayName,
  ]);

  useEffect(() => {
    if (state.winner && state.winner !== prevWinnerRef.current) {
      if (state.winner === yourRole) sound.win();
      else if (state.winner === 'draw') sound.draw();
      else sound.lose();
    }
    prevWinnerRef.current = state.winner;
  }, [state.winner, yourRole]);

  // Boxes with exactly 3 sides drawn (capturable hint)
  const boxSideCounts = useMemo(() => {
    return Array.from({ length: size }, (_, r) =>
      Array.from({ length: size }, (__, c) => {
        let count = 0;
        if (edgeOwner(state.hEdges[r]?.[c]) !== null) count++;
        if (edgeOwner(state.hEdges[r + 1]?.[c]) !== null) count++;
        if (edgeOwner(state.vEdges[r]?.[c]) !== null) count++;
        if (edgeOwner(state.vEdges[r]?.[c + 1]) !== null) count++;
        return count;
      })
    );
  }, [state.hEdges, state.vEdges, size]);

  // Arrow-key navigation between edge buttons
  const handleBoardKeyDown = (e: React.KeyboardEvent) => {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const buttons = Array.from(
      boardRef.current?.querySelectorAll('button[data-edge]') ?? []
    ) as HTMLButtonElement[];
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (idx === -1) return;
    e.preventDefault();
    const step =
      e.key === 'ArrowRight'
        ? 1
        : e.key === 'ArrowLeft'
        ? -1
        : e.key === 'ArrowDown'
        ? size
        : -size;
    const nextIdx = (idx + step + buttons.length) % buttons.length;
    buttons[nextIdx]?.focus();
  };

  const diffLabel = difficulty[0].toUpperCase() + difficulty.slice(1);
  const nextDifficulty: Difficulty =
    difficulty === 'easy' ? 'medium' : difficulty === 'medium' ? 'hard' : 'easy';

  // Cell sizing: 120px on 3x3 desktop (440x440 board with 40px padding), responsive on narrow screens
  const cellPx = size === 3 ? 120 : size === 4 ? 92 : 74;
  const boardPx = size * cellPx + 80; // 40px padding each side on desktop

  const mySeries = (seriesScores?.[yourRole] ?? 0) + (state.winner === yourRole ? 1 : 0);
  const oppSeries = (seriesScores?.[oppRole] ?? 0) + (state.winner === oppRole ? 1 : 0);
  const claimedTotal = state.scores.A + state.scores.B;

  return (
    <div className="flex flex-col items-center gap-6 py-1">
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {/* Turn Pill */}
      <div
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-2.5 px-4 py-2 rounded-full border text-xs sm:text-sm font-semibold transition ${
          isMyTurn
            ? 'bg-[#10302b] border-[#2dd4bf] text-[#eaf3ee]'
            : 'bg-[#151c19] border-[#ffb547]/60 text-[#eaf3ee]'
        }`}
      >
        {isMyTurn ? (
          <>
            <ArrowDown className="w-4 h-4 text-[#2dd4bf] shrink-0" aria-hidden="true" />
            <span>
              {(state.lastClosedCount ?? 0) > 0
                ? 'Box claimed! Your turn again'
                : 'Your turn · draw a line'}
            </span>
            <span className="text-[#a8bdb4] font-normal hidden sm:inline">
              Close a box to go again
            </span>
          </>
        ) : (
          <>
            <span className="w-2.5 h-2.5 rounded-full bg-[#ffb547] animate-pulse shrink-0" />
            <span>
              {state.winner && winInfo ? winInfo.reason : `${oppDisplayName} is thinking…`}
            </span>
            {isRevealing && (
              <button
                type="button"
                onClick={skip}
                className="ml-2 px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-[#eaf3ee]"
              >
                Skip
              </button>
            )}
          </>
        )}
      </div>

      {/* Main Row: Player Card | Board | AtlasBot Card */}
      <div className="w-full flex flex-col lg:flex-row items-center justify-center gap-6 lg:gap-8">
        {/* Player Card (You) */}
        <div
          className={`relative w-full max-w-[220px] rounded-2xl bg-[#151c19] p-5 flex flex-col items-center text-center gap-2 transition ${
            isMyTurn
              ? 'border-2 border-[#2dd4bf] shadow-[0_0_24px_-8px_rgba(45,212,191,0.45)]'
              : 'border border-[#2a3a34]'
          }`}
        >
          {sentReaction && (
            <span className="absolute -top-3 right-3 px-2.5 py-0.5 rounded-full bg-[#10302b] border border-[#2dd4bf] text-xs font-bold text-[#5eead4] motion-safe:animate-bounce">
              {sentReaction}
            </span>
          )}
          <div className="w-11 h-11 rounded-full bg-[#2dd4bf] text-[#04201c] font-grotesk font-bold text-lg flex items-center justify-center">
            Y
          </div>
          <div className="text-sm font-semibold text-[#eaf3ee]">You</div>
          <div className="font-grotesk text-[64px] leading-none font-bold text-[#5eead4] tabular-nums my-1">
            {state.scores[yourRole]}
          </div>
          <div className="text-xs text-[#a8bdb4]">boxes</div>
          <span
            className={`mt-1 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${
              isMyTurn
                ? 'bg-[#2dd4bf] text-[#04201c]'
                : 'bg-[#0e1311] border border-[#2a3a34] text-[#a8bdb4]'
            }`}
          >
            {isMyTurn ? 'YOUR MOVE' : 'waiting'}
          </span>
        </div>

        {/* Center Board */}
        <div
          ref={boardRef}
          onKeyDown={handleBoardKeyDown}
          style={{ maxWidth: `${boardPx}px` }}
          className="w-full rounded-[28px] bg-[#18221e] border border-[#2a3a34] p-5 sm:p-[40px] shadow-[0_24px_60px_-15px_rgba(0,0,0,0.75)] select-none"
        >
          <div
            className="grid w-full aspect-square"
            style={{
              gridTemplateColumns: Array.from({ length: size }, () => '18px 1fr')
                .concat(['18px'])
                .join(' '),
              gridTemplateRows: Array.from({ length: size }, () => '18px 1fr')
                .concat(['18px'])
                .join(' '),
            }}
          >
            {Array.from({ length: size * 2 + 1 }).map((_, gridR) =>
              Array.from({ length: size * 2 + 1 }).map((__, gridC) => {
                const isDotRow = gridR % 2 === 0;
                const isDotCol = gridC % 2 === 0;
                const r = Math.floor(gridR / 2);
                const c = Math.floor(gridC / 2);

                // 1. Dot (18px circle, pointer-events none)
                if (isDotRow && isDotCol) {
                  return (
                    <div
                      key={`${gridR}-${gridC}`}
                      className="w-[18px] h-[18px] rounded-full bg-[#e6f0ea] pointer-events-none z-10 self-center justify-self-center"
                      aria-hidden="true"
                    />
                  );
                }

                // 2. Horizontal Line
                if (isDotRow && !isDotCol) {
                  const owner = edgeOwner(state.hEdges[r]?.[c]);
                  const drawn = owner !== null;
                  const isMine = owner === yourRole;
                  const canDraw = isMyTurn && !drawn;
                  const isBotLast =
                    state.lastEdge?.type === 'h' &&
                    state.lastEdge.row === r &&
                    state.lastEdge.col === c &&
                    state.lastEdge.player !== yourRole;

                  return (
                    <button
                      key={`${gridR}-${gridC}`}
                      type="button"
                      data-edge="h"
                      disabled={!canDraw}
                      onClick={() => onMove({ type: 'h', row: r, col: c })}
                      aria-label={`Horizontal line, row ${r + 1}, column ${c + 1}, ${
                        drawn ? (isMine ? 'claimed by you' : `claimed by ${oppDisplayName}`) : 'open'
                      }`}
                      className={`group relative w-full h-9 -my-[9px] px-1 flex items-center justify-center focus-visible:outline-none ${
                        canDraw ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <span
                        className={`w-full h-3 rounded-full transition-all ${
                          drawn
                            ? isMine
                              ? 'bg-[#2dd4bf]'
                              : ''
                            : canDraw
                            ? 'bg-[#6b7c75] group-hover:bg-[#2dd4bf]/60 group-hover:outline group-hover:outline-1 group-hover:outline-dashed group-hover:outline-[#2dd4bf] group-focus-visible:ring-2 group-focus-visible:ring-[#2dd4bf]'
                            : 'bg-[#6b7c75]/75'
                        }`}
                        style={{
                          ...(drawn && !isMine
                            ? {
                                backgroundImage:
                                  'repeating-linear-gradient(90deg, #ffb547 0px, #ffb547 10px, #ffe0a3 10px, #ffe0a3 16px)',
                              }
                            : undefined),
                          ...(isBotLast
                            ? { boxShadow: '0 0 0 4px rgba(255,181,71,0.35)' }
                            : undefined),
                        }}
                      />
                    </button>
                  );
                }

                // 3. Vertical Line
                if (!isDotRow && isDotCol) {
                  const owner = edgeOwner(state.vEdges[r]?.[c]);
                  const drawn = owner !== null;
                  const isMine = owner === yourRole;
                  const canDraw = isMyTurn && !drawn;
                  const isBotLast =
                    state.lastEdge?.type === 'v' &&
                    state.lastEdge.row === r &&
                    state.lastEdge.col === c &&
                    state.lastEdge.player !== yourRole;

                  return (
                    <button
                      key={`${gridR}-${gridC}`}
                      type="button"
                      data-edge="v"
                      disabled={!canDraw}
                      onClick={() => onMove({ type: 'v', row: r, col: c })}
                      aria-label={`Vertical line, row ${r + 1}, column ${c + 1}, ${
                        drawn ? (isMine ? 'claimed by you' : `claimed by ${oppDisplayName}`) : 'open'
                      }`}
                      className={`group relative h-full w-9 -mx-[9px] py-1 flex items-center justify-center focus-visible:outline-none ${
                        canDraw ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <span
                        className={`h-full w-3 rounded-full transition-all ${
                          drawn
                            ? isMine
                              ? 'bg-[#2dd4bf]'
                              : ''
                            : canDraw
                            ? 'bg-[#6b7c75] group-hover:bg-[#2dd4bf]/60 group-hover:outline group-hover:outline-1 group-hover:outline-dashed group-hover:outline-[#2dd4bf] group-focus-visible:ring-2 group-focus-visible:ring-[#2dd4bf]'
                            : 'bg-[#6b7c75]/75'
                        }`}
                        style={{
                          ...(drawn && !isMine
                            ? {
                                backgroundImage:
                                  'repeating-linear-gradient(0deg, #ffb547 0px, #ffb547 10px, #ffe0a3 10px, #ffe0a3 16px)',
                              }
                            : undefined),
                          ...(isBotLast
                            ? { boxShadow: '0 0 0 4px rgba(255,181,71,0.35)' }
                            : undefined),
                        }}
                      />
                    </button>
                  );
                }

                // 4. Box Interior
                const boxOwner = state.boxes[r]?.[c];
                const isCapturable = boxOwner === null && boxSideCounts[r][c] === 3;
                const boxIsMine = boxOwner === yourRole;
                const isWinnerBox = Boolean(state.winner && state.winner !== 'draw' && boxOwner === state.winner);
                const isLoserBox = Boolean(state.winner && state.winner !== 'draw' && boxOwner && boxOwner !== state.winner);

                return (
                  <div
                    key={`${gridR}-${gridC}`}
                    className="p-2 flex items-center justify-center"
                  >
                    <div
                      className={`w-full h-full rounded-xl flex items-center justify-center font-grotesk font-bold text-[34px] leading-none transition-all ${
                        boxOwner
                          ? boxIsMine
                            ? `animate-card-match-pop bg-[#2dd4bf] text-[#04201c] ${isWinnerBox && isRevealing && !reducedMotion ? 'animate-pulse ring-2 ring-white/70' : ''} ${isLoserBox ? 'opacity-40' : ''}`
                            : `animate-card-match-pop bg-[#ffb547] text-[#2b1a00] ${isWinnerBox && isRevealing && !reducedMotion ? 'animate-pulse ring-2 ring-white/70' : ''} ${isLoserBox ? 'opacity-40' : ''}`
                          : isCapturable
                          ? 'bg-white/[0.08] border-2 border-dashed border-[#eaf3ee]'
                          : ''
                      }`}
                    >
                      {boxOwner ? (boxIsMine ? 'Y' : oppInitial) : ''}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* AtlasBot Card */}
        <div
          className={`relative w-full max-w-[220px] rounded-2xl bg-[#151c19] p-5 flex flex-col items-center text-center gap-2 transition ${
            !isMyTurn && !state.winner
              ? 'border-2 border-[#ffb547] shadow-[0_0_24px_-8px_rgba(255,181,71,0.45)]'
              : 'border border-[#2a3a34]'
          }`}
        >
          {lastReaction && (
            <span className="absolute -top-3 right-3 px-2.5 py-0.5 rounded-full bg-[#3a2208] border border-[#ffb547] text-xs font-bold text-[#ffc766] motion-safe:animate-bounce">
              {lastReaction}
            </span>
          )}
          <div className="w-11 h-11 rounded-full bg-[#ffb547] text-[#2b1a00] font-grotesk font-bold text-lg flex items-center justify-center">
            {oppInitial}
          </div>
          <div className="text-sm font-semibold text-[#eaf3ee]">{oppDisplayName}</div>
          <div className="font-grotesk text-[64px] leading-none font-bold text-[#ffc766] tabular-nums my-1">
            {state.scores[oppRole]}
          </div>
          <div className="text-xs text-[#a8bdb4]">boxes</div>
          {isBotMatch ? (
            <button
              type="button"
              onClick={() => onMove({ action: 'restart', difficulty: nextDifficulty })}
              title="Click to cycle AtlasBot difficulty (starts new round)"
              className="mt-1 px-3 py-1 rounded-full bg-[#0e1311] hover:bg-[#1e2824] border border-[#2a3a34] text-[11px] font-semibold text-[#a8bdb4] hover:text-[#eaf3ee] transition"
            >
              {diffLabel} · {!isMyTurn && !state.winner ? 'thinking' : 'waiting'}
            </button>
          ) : (
            <span className="mt-1 px-3 py-1 rounded-full bg-[#0e1311] border border-[#2a3a34] text-[11px] font-semibold text-[#a8bdb4]">
              {!isMyTurn && !state.winner ? 'thinking' : 'waiting'}
            </span>
          )}
        </div>
      </div>

      {/* Round Result Modal (shown only after reveal phase completes) */}
      {isResult && winInfo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dots-result-title"
          className="animate-modal-fade-in fixed inset-0 z-50 bg-[#0e1311]/85 backdrop-blur-sm flex items-center justify-center p-5"
        >
          <div className="animate-modal-card-in max-w-md w-full rounded-3xl bg-[#151c19] border border-[#2a3a34] p-7 text-center space-y-5 shadow-2xl">
            <div className="w-14 h-14 rounded-full bg-[#10302b] border border-[#2dd4bf] flex items-center justify-center mx-auto">
              <Trophy className="w-7 h-7 text-[#2dd4bf]" aria-hidden="true" />
            </div>

            <div>
              <h3 id="dots-result-title" className="font-grotesk text-3xl font-bold text-[#eaf3ee]">
                {state.winner === yourRole
                  ? 'You win!'
                  : state.winner === 'draw'
                  ? 'Draw!'
                  : `${oppDisplayName} wins`}
              </h3>
              <p className="text-xs font-semibold text-[#5eead4] mt-1">
                {winInfo.reason}
              </p>
              <p className="text-xs text-[#a8bdb4] mt-0.5">
                Round {round} · {claimedTotal} boxes claimed
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#10302b]/60 border border-[#2dd4bf]/60 p-4">
                <div className="text-xs font-medium text-[#a8bdb4]">You</div>
                <div className="font-grotesk text-4xl font-bold text-[#5eead4] mt-1 tabular-nums">
                  {state.scores[yourRole]}
                </div>
              </div>
              <div className="rounded-2xl bg-[#0e1311] border border-[#2a3a34] p-4">
                <div className="text-xs font-medium text-[#a8bdb4]">{oppDisplayName}</div>
                <div className="font-grotesk text-4xl font-bold text-[#ffc766] mt-1 tabular-nums">
                  {state.scores[oppRole]}
                </div>
              </div>
            </div>

            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#0e1311] border border-[#2a3a34] text-xs font-medium">
              <span className="text-[#a8bdb4]">Series</span>
              <span className="font-bold text-[#5eead4]">You {mySeries}</span>
              <span className="text-[#a8bdb4]">–</span>
              <span className="font-bold text-[#ffc766]">
                {oppSeries} {oppDisplayName}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => onMove({ action: 'restart' })}
                className="h-11 rounded-xl bg-[#2dd4bf] hover:bg-[#5eead4] text-[#04201c] font-bold text-sm transition"
              >
                Play again
              </button>
              {onLeave && (
                <button
                  type="button"
                  onClick={onLeave}
                  className="h-11 rounded-xl bg-[#151c19] hover:bg-[#1e2824] border border-[#2a3a34] text-[#eaf3ee] font-semibold text-sm transition"
                >
                  Back to menu
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
