import { useMemo } from 'react';
import { PlayerRole } from '@tworivals/shared';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';

export function TicTacToeBoard({
  state,
  yourRole,
  opponentName = 'Opponent',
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
  onRevealComplete?: () => void;
  onMove: (m: { index: number }) => void;
}) {
  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    return {
      winner: state.winner,
      reason: state.winReason ?? 'Three in a row',
      cells: state.winLine ?? null,
    };
  }, [state.winner, state.winReason, state.winLine]);

  const { isRevealing, reducedMotion, skip } = useRevealThenResult(
    winInfo,
    1800,
    { onResult: onRevealComplete },
  );

  const isMyTurn = state.turn === yourRole && !state.winner && !isRevealing;

  return (
    <div className="flex flex-col items-center gap-4" onClick={isRevealing ? skip : undefined}>
      <div className="sr-only" aria-live="polite">
        {state.winner
          ? `${state.winner === yourRole ? 'You win.' : `${opponentName} wins.`} ${winInfo?.reason ?? ''}`
          : isMyTurn
            ? 'Your turn'
            : `${opponentName}'s turn`}
      </div>
      <div className="flex items-center gap-2.5 text-xs text-navy-300">
        <span>
          {state.winner
            ? state.winner === yourRole
              ? 'Three in a row — You win!'
              : `Three in a row — ${opponentName} wins!`
            : `Round ${state.subRound} · ${isMyTurn ? 'Your Turn' : `${opponentName}'s Turn`}`}
        </span>
        {isRevealing && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              skip();
            }}
            className="px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white"
          >
            Skip
          </button>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        {state.board.map((cell, i) => {
          const isWinCell = Boolean(state.winLine?.includes(i));
          const isDimmed = Boolean(state.winner && cell && !isWinCell);
          return (
            <button
              key={i}
              disabled={!isMyTurn || cell !== null}
              onClick={() => onMove({ index: i })}
              className={`w-20 h-20 rounded-xl bg-navy-950 border text-3xl font-black flex items-center justify-center disabled:cursor-default transition-all ${
                isWinCell
                  ? `border-amber-400 ring-2 ring-amber-400/70 scale-105 ${!reducedMotion ? 'animate-pulse' : ''}`
                  : 'border-navy-700 hover:border-blue-400'
              } ${isDimmed ? 'opacity-35' : ''}`}
            >
              {cell === 'A' ? (
                <span className="text-blue-400">X</span>
              ) : cell === 'B' ? (
                <span className="text-coral-400">O</span>
              ) : (
                ''
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
