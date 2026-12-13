import { useMemo } from 'react';
import { PlayerRole } from '@tworivals/shared';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';

export function MiniBattleshipBoard({
  state,
  yourRole,
  onRevealComplete,
  onMove,
}: {
  state: {
    phase: 'place' | 'battle';
    myPlaced: boolean;
    oppPlaced: boolean;
    myShots: { x: number; y: number; hit: boolean }[];
    turn: PlayerRole;
    winner?: PlayerRole | null;
  };
  yourRole: PlayerRole;
  onRevealComplete?: () => void;
  onMove: (m: unknown) => void;
}) {
  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    return { winner: state.winner, reason: 'All enemy ships sunk!' };
  }, [state.winner]);

  const { isRevealing, skip } = useRevealThenResult(winInfo, 2000, {
    onResult: onRevealComplete,
  });
  const autoPlace = () => {
    onMove({
      action: 'place',
      ships: [
        { id: 1, cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }] },
        { id: 2, cells: [{ x: 0, y: 2 }, { x: 1, y: 2 }] },
        { id: 3, cells: [{ x: 4, y: 4 }, { x: 4, y: 5 }] },
      ],
    });
  };

  if (state.phase === 'place') {
    return (
      <div className="text-center space-y-3">
        <p className="text-sm text-navy-200">
          {state.myPlaced ? 'Ships placed! Waiting for opponent...' : 'Place your 3 ships (3, 2, 2)'}
        </p>
        {!state.myPlaced && (
          <button
            onClick={autoPlace}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 font-bold text-white text-sm shadow-blue-glow transition"
          >
            Auto-Place Ships
          </button>
        )}
      </div>
    );
  }

  const isMyTurn = state.turn === yourRole && !state.winner && !isRevealing;
  return (
    <div className="flex flex-col items-center gap-3" onClick={isRevealing ? skip : undefined}>
      <div className="flex items-center gap-2 text-xs text-navy-200">
        <span>
          {state.winner
            ? state.winner === yourRole
              ? 'All enemy ships sunk!'
              : 'Your fleet was sunk!'
            : isMyTurn
              ? 'Your Turn — Fire!'
              : "Opponent's Turn"}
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
      <div className="grid grid-cols-6 gap-1.5">
        {Array.from({ length: 6 }).map((_, y) =>
          Array.from({ length: 6 }).map((__, x) => {
            const shot = state.myShots.find((s) => s.x === x && s.y === y);
            return (
              <button
                key={`${x}-${y}`}
                disabled={!isMyTurn || Boolean(shot)}
                onClick={() => onMove({ action: 'fire', x, y })}
                className={`w-10 h-10 rounded-lg border text-xs font-bold transition ${
                  shot?.hit
                    ? 'bg-coral-500 border-coral-400 text-white'
                    : shot
                    ? 'bg-navy-800 border-navy-700 text-navy-400'
                    : 'bg-navy-950 border-navy-700 hover:border-blue-400'
                }`}
              >
                {shot ? (shot.hit ? 'X' : '•') : ''}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
