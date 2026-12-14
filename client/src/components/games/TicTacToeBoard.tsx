import { useEffect, useMemo, useRef, useState } from 'react';
import { PlayerRole } from '@tworivals/shared';
import { Sparkles } from 'lucide-react';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { sound } from '../../lib/sound';
import { ArenaResultCard, GameTwoColShell, SidebarPlayerRows } from './GameShell';

type TicTacToeVariant = 'classic' | 'fading';

function getWinLineCoords(line: number[] | null | undefined) {
  if (!line || line.length !== 3) return null;
  const first = line[0];
  const last = line[2];
  const r1 = Math.floor(first / 3);
  const c1 = first % 3;
  const r2 = Math.floor(last / 3);
  const c2 = last % 3;
  return {
    x1: ((c1 + 0.5) / 3) * 100,
    y1: ((r1 + 0.5) / 3) * 100,
    x2: ((c2 + 0.5) / 3) * 100,
    y2: ((r2 + 0.5) / 3) * 100,
  };
}

export function TicTacToeBoard({
  state,
  yourRole,
  opponentName = 'AtlasBot',
  onLeave,
  onRevealComplete,
  onMove,
}: {
  state: {
    board: (PlayerRole | null)[];
    turn: PlayerRole;
    xPlayer?: PlayerRole;
    subRound: number;
    variant?: TicTacToeVariant;
    moveOrder?: { A: number[]; B: number[] };
    lastMove?: number | null;
    winner?: PlayerRole | null;
    winLine?: number[] | null;
    winReason?: string | null;
  };
  yourRole: PlayerRole;
  opponentName?: string;
  onLeave?: () => void;
  onRevealComplete?: () => void;
  onMove: (
    m:
      | { index: number }
      | { action: 'restart'; variant?: TicTacToeVariant }
  ) => void;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [reviewingBoard, setReviewingBoard] = useState(false);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const prevWinnerRef = useRef(state.winner);

  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const xPlayer: PlayerRole = state.xPlayer ?? 'A';
  const variant: TicTacToeVariant = state.variant ?? 'classic';
  const isBotMatch = opponentName === 'AtlasBot';

  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    return {
      winner: state.winner,
      reason: state.winReason ?? 'Three in a row',
      cells: state.winLine ?? null,
    };
  }, [state.winner, state.winReason, state.winLine]);

  const { isRevealing, isResult, reducedMotion, skip } = useRevealThenResult(
    winInfo,
    1900,
    { onResult: onRevealComplete },
  );

  useEffect(() => {
    if (!state.winner) setReviewingBoard(false);
  }, [state.winner]);

  useEffect(() => {
    if (state.winner && state.winner !== prevWinnerRef.current) {
      if (state.winner === yourRole) sound.win();
      else sound.lose();
    }
    prevWinnerRef.current = state.winner;
  }, [state.winner, yourRole]);

  const isMyTurn = state.turn === yourRole && !state.winner && !isRevealing;
  const myMark = yourRole === xPlayer ? 'X' : 'O';
  const oppMark = oppRole === xPlayer ? 'X' : 'O';
  const myMarks = state.board.filter((c) => c === yourRole).length;
  const oppMarks = state.board.filter((c) => c === oppRole).length;

  const myFadingIdx =
    variant === 'fading' && (state.moveOrder?.[yourRole]?.length ?? 0) >= 3
      ? state.moveOrder![yourRole][0]
      : null;
  const oppFadingIdx =
    variant === 'fading' && (state.moveOrder?.[oppRole]?.length ?? 0) >= 3
      ? state.moveOrder![oppRole][0]
      : null;

  const svgWinLine = useMemo(() => getWinLineCoords(state.winLine), [state.winLine]);

  const handleGridKeyDown = (e: React.KeyboardEvent) => {
    const idx = Array.from(gridRef.current?.querySelectorAll('button') ?? []).indexOf(
      document.activeElement as HTMLButtonElement
    );
    if (e.key >= '1' && e.key <= '9' && isMyTurn) {
      const target = Number(e.key) - 1;
      if (state.board[target] === null) {
        e.preventDefault();
        onMove({ index: target });
      }
      return;
    }
    if (idx === -1) return;
    let next = idx;
    if (e.key === 'ArrowRight') next = (idx + 1) % 9;
    else if (e.key === 'ArrowLeft') next = (idx + 8) % 9;
    else if (e.key === 'ArrowDown') next = (idx + 3) % 9;
    else if (e.key === 'ArrowUp') next = (idx + 6) % 9;
    else return;
    e.preventDefault();
    (gridRef.current?.querySelectorAll('button')[next] as HTMLButtonElement | undefined)?.focus();
  };

  const statusTitle = state.winner
    ? state.winner === yourRole
      ? 'You win! Three in a row'
      : `${opponentName} wins!`
    : isMyTurn
      ? 'Your turn'
      : `${opponentName} is thinking…`;

  const statusDetail = state.winner
    ? winInfo?.reason
    : `Round ${state.subRound} · Place your ${myMark}${variant === 'fading' ? ' · Max 3 marks' : ''}`;

  const boardContent = (
    <div className="flex flex-col items-center">
      <div className="sr-only" aria-live="polite">
        {state.winner
          ? `${state.winner === yourRole ? 'You win.' : `${opponentName} wins.`} ${winInfo?.reason ?? ''}`
          : statusTitle}
      </div>

      <div className="relative p-2" onMouseLeave={() => setHoveredIdx(null)}>
        {state.winner && svgWinLine && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-2 w-[calc(100%-1rem)] h-[calc(100%-1rem)] z-20"
          >
            <line
              x1={svgWinLine.x1}
              y1={svgWinLine.y1}
              x2={svgWinLine.x2}
              y2={svgWinLine.y2}
              stroke={state.winner === yourRole ? '#32E6C5' : '#E8A838'}
              strokeWidth="2.8"
              strokeLinecap="round"
              className={!reducedMotion ? 'animate-svg-line-draw' : undefined}
            />
          </svg>
        )}

        <div
          ref={gridRef}
          onKeyDown={handleGridKeyDown}
          className="relative grid grid-cols-3 gap-3"
          role="grid"
          aria-label="Tic-Tac-Toe 3 by 3 board"
        >
          {state.board.map((cell, i) => {
            const isWinCell = Boolean(state.winLine?.includes(i));
            const isDimmed = Boolean(state.winner && cell && !isWinCell);
            const isMine = cell === yourRole;
            const isLastMove = !state.winner && state.lastMove === i;
            const isGhost = cell === null && isMyTurn && hoveredIdx === i;
            const isFading = !state.winner && (i === myFadingIdx || i === oppFadingIdx);

            return (
              <button
                key={i}
                type="button"
                disabled={!isMyTurn || cell !== null}
                onMouseEnter={() => setHoveredIdx(i)}
                onFocus={() => setHoveredIdx(i)}
                onBlur={() => setHoveredIdx((prev) => (prev === i ? null : prev))}
                onClick={() => onMove({ index: i })}
                aria-label={`Cell ${i + 1}${cell ? `, ${isMine ? 'You' : opponentName} (${cell === xPlayer ? 'X' : 'O'})` : ', empty'}${isFading ? ', fading next' : ''}`}
                className={`relative w-24 h-24 sm:w-28 sm:h-28 rounded-[16px] border text-4xl font-extrabold flex items-center justify-center disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#32E6C5] transition-all duration-150 ${
                  isWinCell
                    ? `bg-[#102320] border-[#32E6C5] scale-105 ${!reducedMotion ? 'animate-pulse' : ''}`
                    : isLastMove
                      ? 'bg-[#101413] border-[#F3F6F5]/65 ring-1 ring-[#F3F6F5]/30'
                      : isFading
                        ? 'bg-[#101413] border-dashed border-[#E8A838]/60'
                        : cell === null && isMyTurn
                          ? 'bg-[#101413] border-[#222A28] hover:border-[#32E6C5] cursor-pointer'
                          : 'bg-[#101413] border-[#222A28]'
                } ${isDimmed ? 'opacity-35' : ''}`}
              >
                {cell ? (
                  <span
                    className={`${isMine ? 'text-[#32E6C5]' : 'text-[#E8A838]'} ${
                      isFading ? 'opacity-55' : ''
                    } ${isLastMove && !reducedMotion ? 'animate-tile-pop' : ''}`}
                  >
                    {cell === xPlayer ? 'X' : 'O'}
                  </span>
                ) : isGhost ? (
                  <span aria-hidden="true" className="text-[#32E6C5]/35 select-none">
                    {myMark}
                  </span>
                ) : null}
                {isFading && (
                  <span className="absolute bottom-1 text-[8px] font-bold uppercase tracking-wider text-[#E8A838]">
                    Fading
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  const sidebarContent =
    isResult && winInfo && !reviewingBoard ? (
      <ArenaResultCard
        headline={state.winner === yourRole ? 'You Win!' : 'You Lose'}
        outcome={state.winner === yourRole ? 'win' : 'loss'}
        subtitle={winInfo.reason}
        statLabel="Round"
        statValue={`#${state.subRound} · ${variant === 'fading' ? 'Fading' : 'Classic'}`}
        yourValue={`${myMarks} marks (${myMark})`}
        oppValue={`${oppMarks} marks (${oppMark})`}
        opponentName={opponentName}
        canRematch={true}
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
          <span className="text-[11px] font-semibold text-[#8C9895]">Round {state.subRound}</span>
        </div>

        <SidebarPlayerRows
          activeRole={state.turn}
          yourRole={yourRole}
          opponentName={opponentName}
          yourStat={myMark}
          oppStat={oppMark}
          yourSub={`${myMarks} placed`}
          oppSub={`${oppMarks} placed`}
          isOver={Boolean(state.winner)}
        />

        {isBotMatch && (
          <div className="space-y-1.5 pt-1 border-t border-[#222A28]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C9895] flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#32E6C5]" aria-hidden="true" />
              Variant (New Round)
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(['classic', 'fading'] as TicTacToeVariant[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => onMove({ action: 'restart', variant: v })}
                  className={`py-1.5 rounded-[10px] border text-xs font-bold transition-colors duration-150 cursor-pointer ${
                    variant === v
                      ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                      : 'bg-[#101413] border-[#222A28] text-[#8C9895] hover:text-[#F3F6F5]'
                  }`}
                >
                  {v === 'classic' ? 'Classic' : 'Fading (3 max)'}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-[12px] bg-[#101413] border border-[#222A28] px-3.5 py-2.5 text-xs text-[#8C9895]">
          {variant === 'fading'
            ? 'Max 3 marks per player — placing a 4th vanishes your oldest mark!'
            : 'Draws auto-replay with X and first turn alternating each round.'}
        </div>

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
      statusDanger={Boolean(state.winner && state.winner !== yourRole)}
      canSkip={isRevealing}
      onSkip={skip}
      boardContent={boardContent}
      sidebarContent={sidebarContent}
      onBoardClick={isRevealing ? skip : undefined}
    />
  );
}
