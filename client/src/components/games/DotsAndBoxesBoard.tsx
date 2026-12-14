import { useEffect, useMemo, useRef, useState } from 'react';
import { PlayerRole, SeriesScores } from '@tworivals/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { sound } from '../../lib/sound';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { ArenaResultCard, GameTwoColShell, SidebarPlayerRows } from './GameShell';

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
  lastCapturedBoxes?: [number, number][];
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
  const [reviewingBoard, setReviewingBoard] = useState(false);
  const [reviewPly, setReviewPly] = useState<number | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const history = state.history ?? [];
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

  useEffect(() => {
    if (!state.winner) {
      setReviewingBoard(false);
      setReviewPly(null);
    }
  }, [state.winner]);

  const { viewHEdges, viewVEdges, viewBoxes, viewLastEdge } = useMemo(() => {
    if (!reviewingBoard || reviewPly === null) {
      return {
        viewHEdges: state.hEdges,
        viewVEdges: state.vEdges,
        viewBoxes: state.boxes,
        viewLastEdge: state.lastEdge ?? null,
      };
    }
    const h: (PlayerRole | null)[][] = Array.from({ length: size + 1 }, () => Array(size).fill(null));
    const v: (PlayerRole | null)[][] = Array.from({ length: size }, () => Array(size + 1).fill(null));
    const b: (PlayerRole | null)[][] = Array.from({ length: size }, () => Array(size).fill(null));
    let lastE: { type: 'h' | 'v'; row: number; col: number; player: PlayerRole } | null = null;
    for (let i = 0; i < Math.min(reviewPly, history.length); i++) {
      const mv = history[i];
      if (mv.type === 'h' && h[mv.row]) h[mv.row][mv.col] = mv.player;
      if (mv.type === 'v' && v[mv.row]) v[mv.row][mv.col] = mv.player;
      lastE = mv;
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (b[r][c] === null && h[r]?.[c] && h[r + 1]?.[c] && v[r]?.[c] && v[r]?.[c + 1]) {
            b[r][c] = mv.player;
          }
        }
      }
    }
    return { viewHEdges: h, viewVEdges: v, viewBoxes: b, viewLastEdge: lastE };
  }, [reviewingBoard, reviewPly, state.hEdges, state.vEdges, state.boxes, state.lastEdge, size, history]);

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
          }`,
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

  const boxSideCounts = useMemo(() => {
    return Array.from({ length: size }, (_, r) =>
      Array.from({ length: size }, (__, c) => {
        let count = 0;
        if (edgeOwner(state.hEdges[r]?.[c]) !== null) count++;
        if (edgeOwner(state.hEdges[r + 1]?.[c]) !== null) count++;
        if (edgeOwner(state.vEdges[r]?.[c]) !== null) count++;
        if (edgeOwner(state.vEdges[r]?.[c + 1]) !== null) count++;
        return count;
      }),
    );
  }, [state.hEdges, state.vEdges, size]);

  const handleBoardKeyDown = (e: React.KeyboardEvent) => {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const buttons = Array.from(
      boardRef.current?.querySelectorAll('button[data-edge]') ?? [],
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

  const cellPx = size === 3 ? 110 : size === 4 ? 88 : 70;
  const boardPx = size * cellPx + 56;
  const claimedTotal = state.scores.A + state.scores.B;

  const statusTitle = state.winner
    ? state.winner === yourRole
      ? 'All boxes claimed!'
      : state.winner === 'draw'
        ? 'Draw!'
        : `${oppDisplayName} wins!`
    : isMyTurn
      ? (state.lastClosedCount ?? 0) > 1
        ? `Chain ×${state.lastClosedCount}! Go again`
        : (state.lastClosedCount ?? 0) > 0
          ? 'Box claimed! Go again'
          : 'Your turn'
      : (state.lastClosedCount ?? 0) > 1
        ? `${oppDisplayName} chained ×${state.lastClosedCount}!`
        : `${oppDisplayName} is thinking…`;

  const statusDetail = state.winner
    ? winInfo?.reason
    : isMyTurn
      ? 'Draw a line · Close a box to go again'
      : `${diffLabel} · Waiting`;

  const boardContent = (
    <div
      ref={boardRef}
      onKeyDown={handleBoardKeyDown}
      role="group"
      aria-label={`${size} by ${size} Dots and Boxes board. Use arrow keys to move between lines and Enter to draw.`}
      style={{
        width: `min(${boardPx}px, calc(100vw - 64px))`,
        height: `min(${boardPx}px, calc(100vw - 64px))`,
      }}
      className="select-none p-3 sm:p-4 rounded-[16px] bg-[#101413] border border-[#222A28]"
    >
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>
      <div
        className="grid w-full h-full"
        style={{
          gridTemplateColumns: Array.from({ length: size }, () => '16px 1fr').concat(['16px']).join(' '),
          gridTemplateRows: Array.from({ length: size }, () => '16px 1fr').concat(['16px']).join(' '),
        }}
      >
        {Array.from({ length: size * 2 + 1 }).map((_, gridR) =>
          Array.from({ length: size * 2 + 1 }).map((__, gridC) => {
            const isDotRow = gridR % 2 === 0;
            const isDotCol = gridC % 2 === 0;
            const r = Math.floor(gridR / 2);
            const c = Math.floor(gridC / 2);

            if (isDotRow && isDotCol) {
              return (
                <div
                  key={`${gridR}-${gridC}`}
                  className="pointer-events-none w-4 h-4 rounded-full bg-[#F3F6F5] z-10"
                />
              );
            }

            if (isDotRow && !isDotCol) {
              const owner = edgeOwner(viewHEdges[r]?.[c] ?? null);
              const drawn = owner !== null;
              const isMine = owner === yourRole;
              const isBotLast =
                viewLastEdge?.type === 'h' &&
                viewLastEdge.row === r &&
                viewLastEdge.col === c &&
                viewLastEdge.player !== yourRole;
              const canDraw = isMyTurn && !drawn && !isRevealing;

              return (
                <button
                  key={`${gridR}-${gridC}`}
                  type="button"
                  data-edge={`h-${r}-${c}`}
                  disabled={!canDraw}
                  onClick={() => onMove({ type: 'h', row: r, col: c })}
                  aria-label={`Horizontal line, row ${r + 1}, column ${c + 1}, ${
                    drawn ? (isMine ? 'claimed by you' : `claimed by ${oppDisplayName}`) : 'open'
                  }`}
                  className={`group relative w-full h-8 -my-2 px-1 flex items-center justify-center focus-visible:outline-none ${
                    canDraw ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <span
                    className={`w-full h-2.5 rounded-full transition-all ${
                      drawn
                        ? isMine
                          ? 'bg-[#32E6C5]'
                          : ''
                        : canDraw
                          ? 'bg-[#252D2B] group-hover:bg-[#32E6C5]/60 group-hover:outline group-hover:outline-1 group-hover:outline-dashed group-hover:outline-[#32E6C5] group-focus-visible:ring-2 group-focus-visible:ring-[#32E6C5]'
                          : 'bg-[#222A28]'
                    }`}
                    style={{
                      ...(drawn && !isMine
                        ? {
                            backgroundImage:
                              'repeating-linear-gradient(90deg, #E8A838 0px, #E8A838 10px, #ffe0a3 10px, #ffe0a3 16px)',
                          }
                        : undefined),
                      ...(isBotLast ? { boxShadow: '0 0 0 3px rgba(232,168,56,0.4)' } : undefined),
                    }}
                  />
                </button>
              );
            }

            if (!isDotRow && isDotCol) {
              const owner = edgeOwner(viewVEdges[r]?.[c] ?? null);
              const drawn = owner !== null;
              const isMine = owner === yourRole;
              const isBotLast =
                viewLastEdge?.type === 'v' &&
                viewLastEdge.row === r &&
                viewLastEdge.col === c &&
                viewLastEdge.player !== yourRole;
              const canDraw = isMyTurn && !drawn && !isRevealing;

              return (
                <button
                  key={`${gridR}-${gridC}`}
                  type="button"
                  data-edge={`v-${r}-${c}`}
                  disabled={!canDraw}
                  onClick={() => onMove({ type: 'v', row: r, col: c })}
                  aria-label={`Vertical line, row ${r + 1}, column ${c + 1}, ${
                    drawn ? (isMine ? 'claimed by you' : `claimed by ${oppDisplayName}`) : 'open'
                  }`}
                  className={`group relative h-full w-8 -mx-2 py-1 flex items-center justify-center focus-visible:outline-none ${
                    canDraw ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <span
                    className={`h-full w-2.5 rounded-full transition-all ${
                      drawn
                        ? isMine
                          ? 'bg-[#32E6C5]'
                          : ''
                        : canDraw
                          ? 'bg-[#252D2B] group-hover:bg-[#32E6C5]/60 group-hover:outline group-hover:outline-1 group-hover:outline-dashed group-hover:outline-[#32E6C5] group-focus-visible:ring-2 group-focus-visible:ring-[#32E6C5]'
                          : 'bg-[#222A28]'
                    }`}
                    style={{
                      ...(drawn && !isMine
                        ? {
                            backgroundImage:
                              'repeating-linear-gradient(0deg, #E8A838 0px, #E8A838 10px, #ffe0a3 10px, #ffe0a3 16px)',
                          }
                        : undefined),
                      ...(isBotLast ? { boxShadow: '0 0 0 3px rgba(232,168,56,0.4)' } : undefined),
                    }}
                  />
                </button>
              );
            }

            const boxOwner = viewBoxes[r]?.[c];
            const isCapturable = boxOwner === null && !(reviewingBoard && reviewPly !== null) && boxSideCounts[r][c] === 3;
            const boxIsMine = boxOwner === yourRole;
            const isWinnerBox = Boolean(state.winner && state.winner !== 'draw' && boxOwner === state.winner);
            const isLoserBox = Boolean(state.winner && state.winner !== 'draw' && boxOwner && boxOwner !== state.winner);
            const chainIdx = (state.lastCapturedBoxes ?? []).findIndex(
              ([br, bc]) => br === r && bc === c
            );

            return (
              <div key={`${gridR}-${gridC}`} className="p-1.5 flex items-center justify-center">
                <div
                  style={
                    chainIdx >= 0 && !reducedMotion
                      ? { animationDelay: `${chainIdx * 150}ms` }
                      : undefined
                  }
                  className={`w-full h-full rounded-[10px] flex items-center justify-center font-grotesk font-bold text-2xl sm:text-3xl leading-none transition-all ${
                    boxOwner
                      ? boxIsMine
                        ? `animate-card-match-pop bg-[#32E6C5] text-[#0B1210] ${isWinnerBox && isRevealing && !reducedMotion ? 'animate-pulse ring-2 ring-[#F3F6F5]' : ''} ${isLoserBox ? 'opacity-35' : ''}`
                        : `animate-card-match-pop bg-[#E8A838] text-[#0B1210] ${isWinnerBox && isRevealing && !reducedMotion ? 'animate-pulse ring-2 ring-[#F3F6F5]' : ''} ${isLoserBox ? 'opacity-35' : ''}`
                      : isCapturable
                        ? 'bg-[#141918] border-2 border-dashed border-[#8C9895]/60'
                        : 'bg-transparent'
                  }`}
                >
                  {boxOwner ? (boxIsMine ? 'Y' : 'A') : ''}
                </div>
              </div>
            );
          }),
        )}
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
        subtitle={`Round ${round} · ${claimedTotal} boxes claimed`}
        statLabel="Final tally"
        statValue={winInfo.reason}
        yourValue={`${state.scores[yourRole]} boxes`}
        oppValue={`${state.scores[oppRole]} boxes`}
        opponentName={oppDisplayName}
        onRematch={() => onMove({ action: 'restart' })}
        onReview={() => setReviewingBoard(true)}
        onNewGame={onLeave}
      />
    ) : (
      <>
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#8C9895]">
          Scoreboard
        </h3>

        <SidebarPlayerRows
          activeRole={state.turn}
          yourRole={yourRole}
          opponentName={oppDisplayName}
          yourStat={state.scores[yourRole]}
          oppStat={state.scores[oppRole]}
          yourSub="boxes (Y)"
          oppSub={isBotMatch ? `${diffLabel} · boxes (A)` : 'boxes (A)'}
          isOver={Boolean(state.winner)}
        />

        {isBotMatch && (
          <div className="space-y-2 pt-1 border-t border-[#222A28]">
            <div className="grid grid-cols-3 gap-1.5">
              {([3, 4, 5] as DotsSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onMove({ action: 'restart', size: sz })}
                  className={`py-1.5 rounded-[8px] border text-xs font-bold cursor-pointer ${
                    size === sz
                      ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                      : 'bg-[#101413] border-[#222A28] text-[#8C9895]'
                  }`}
                >
                  {sz}×{sz}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onMove({ action: 'restart', difficulty: nextDifficulty })}
              className="w-full h-9 rounded-[10px] bg-[#101413] hover:bg-[#19201E] border border-[#222A28] text-xs font-semibold text-[#E8A838] cursor-pointer"
            >
              Difficulty: {diffLabel}
            </button>
          </div>
        )}

        {reviewingBoard && state.winner && history.length > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-[10px] bg-[#101413] border border-[#222A28] p-1.5">
            <button
              type="button"
              onClick={() => setReviewPly((p) => Math.max(0, (p ?? history.length) - 1))}
              disabled={(reviewPly ?? history.length) <= 0}
              aria-label="Previous line"
              className="p-1.5 rounded-[8px] hover:bg-[#19201E] disabled:opacity-35 text-[#F3F6F5] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-[#F3F6F5] tabular-nums">
              Replay: {reviewPly ?? history.length} / {history.length}
            </span>
            <button
              type="button"
              onClick={() => setReviewPly((p) => Math.min(history.length, (p ?? history.length) + 1))}
              disabled={(reviewPly ?? history.length) >= history.length}
              aria-label="Next line"
              className="p-1.5 rounded-[8px] hover:bg-[#19201E] disabled:opacity-35 text-[#F3F6F5] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {reviewingBoard && state.winner && (
          <button
            type="button"
            onClick={() => {
              setReviewPly(null);
              setReviewingBoard(false);
            }}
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
      statusDanger={Boolean(state.winner && state.winner !== yourRole && state.winner !== 'draw')}
      canSkip={isRevealing}
      onSkip={skip}
      boardContent={boardContent}
      sidebarContent={sidebarContent}
      onBoardClick={isRevealing ? skip : undefined}
    />
  );
}
