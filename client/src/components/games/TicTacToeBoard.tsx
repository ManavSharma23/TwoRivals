import { useEffect, useMemo, useState } from 'react';
import { PlayerRole } from '@tworivals/shared';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { ArenaResultCard, GameTwoColShell, SidebarPlayerRows } from './GameShell';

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
    subRound: number;
    winner?: PlayerRole | null;
    winLine?: number[] | null;
    winReason?: string | null;
  };
  yourRole: PlayerRole;
  opponentName?: string;
  onLeave?: () => void;
  onRevealComplete?: () => void;
  onMove: (m: { index: number }) => void;
}) {
  const [reviewingBoard, setReviewingBoard] = useState(false);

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
    1800,
    { onResult: onRevealComplete },
  );

  useEffect(() => {
    if (!state.winner) setReviewingBoard(false);
  }, [state.winner]);

  const isMyTurn = state.turn === yourRole && !state.winner && !isRevealing;
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const myMarks = state.board.filter((c) => c === yourRole).length;
  const oppMarks = state.board.filter((c) => c === oppRole).length;

  const statusTitle = state.winner
    ? state.winner === yourRole
      ? 'Three in a row!'
      : `${opponentName} wins!`
    : isMyTurn
      ? 'Your turn'
      : `${opponentName}'s turn`;
  const statusDetail = state.winner
    ? winInfo?.reason
    : `Sub-round ${state.subRound} · Place ${yourRole === 'A' ? 'X' : 'O'}`;

  const boardContent = (
    <div className="flex flex-col items-center">
      <div className="sr-only" aria-live="polite">
        {state.winner
          ? `${state.winner === yourRole ? 'You win.' : `${opponentName} wins.`} ${winInfo?.reason ?? ''}`
          : statusTitle}
      </div>

      <div className="grid grid-cols-3 gap-3 p-2">
        {state.board.map((cell, i) => {
          const isWinCell = Boolean(state.winLine?.includes(i));
          const isDimmed = Boolean(state.winner && cell && !isWinCell);
          const isMine = cell === yourRole;
          return (
            <button
              key={i}
              type="button"
              disabled={!isMyTurn || cell !== null}
              onClick={() => onMove({ index: i })}
              aria-label={`Cell ${i + 1}${cell ? `, ${isMine ? 'You' : opponentName}` : ', empty'}`}
              className={`w-24 h-24 sm:w-28 sm:h-28 rounded-[16px] border text-4xl font-extrabold flex items-center justify-center disabled:cursor-default transition-all duration-150 ${
                isWinCell
                  ? `bg-[#102320] border-[#32E6C5] scale-105 ${!reducedMotion ? 'animate-pulse' : ''}`
                  : cell === null && isMyTurn
                    ? 'bg-[#101413] border-[#222A28] hover:border-[#32E6C5] cursor-pointer'
                    : 'bg-[#101413] border-[#222A28]'
              } ${isDimmed ? 'opacity-35' : ''}`}
            >
              {cell ? (
                <span className={isMine ? 'text-[#32E6C5]' : 'text-[#E8A838]'}>
                  {cell === 'A' ? 'X' : 'O'}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );

  const sidebarContent =
    isResult && winInfo && !reviewingBoard ? (
      <ArenaResultCard
        headline={state.winner === yourRole ? 'You Win!' : 'You Lose'}
        outcome={state.winner === yourRole ? 'win' : 'loss'}
        subtitle={winInfo.reason}
        statLabel="Sub-round"
        statValue={`#${state.subRound}`}
        yourValue={`${myMarks} marks (${yourRole === 'A' ? 'X' : 'O'})`}
        oppValue={`${oppMarks} marks (${oppRole === 'A' ? 'X' : 'O'})`}
        opponentName={opponentName}
        canRematch={false}
        onReview={() => setReviewingBoard(true)}
        onNewGame={onLeave}
      />
    ) : (
      <>
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#8C9895]">
          Match Info
        </h3>

        <SidebarPlayerRows
          activeRole={state.turn}
          yourRole={yourRole}
          opponentName={opponentName}
          yourStat={yourRole === 'A' ? 'X' : 'O'}
          oppStat={oppRole === 'A' ? 'X' : 'O'}
          yourSub={`${myMarks} placed`}
          oppSub={`${oppMarks} placed`}
          isOver={Boolean(state.winner)}
        />

        <div className="rounded-[12px] bg-[#101413] border border-[#222A28] px-3.5 py-2.5 text-xs text-[#8C9895]">
          Draws auto-replay cleanly until one player connects three in a row.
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
