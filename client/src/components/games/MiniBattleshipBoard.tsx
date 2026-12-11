import { PlayerRole } from '@tworivals/shared';

export function MiniBattleshipBoard({
  state,
  yourRole,
  onMove,
}: {
  state: {
    phase: 'place' | 'battle';
    myPlaced: boolean;
    oppPlaced: boolean;
    myShots: { x: number; y: number; hit: boolean }[];
    turn: PlayerRole;
  };
  yourRole: PlayerRole;
  onMove: (m: unknown) => void;
}) {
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
        <p className="text-sm text-slate-300">
          {state.myPlaced ? 'Ships placed! Waiting for opponent...' : 'Place your 3 ships (3, 2, 2)'}
        </p>
        {!state.myPlaced && (
          <button
            onClick={autoPlace}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-white text-sm"
          >
            Auto-Place Ships
          </button>
        )}
      </div>
    );
  }

  const isMyTurn = state.turn === yourRole;
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="text-xs text-slate-300">{isMyTurn ? 'Your Turn — Fire!' : "Opponent's Turn"}</div>
      <div className="grid grid-cols-6 gap-1.5">
        {Array.from({ length: 6 }).map((_, y) =>
          Array.from({ length: 6 }).map((__, x) => {
            const shot = state.myShots.find((s) => s.x === x && s.y === y);
            return (
              <button
                key={`${x}-${y}`}
                disabled={!isMyTurn || Boolean(shot)}
                onClick={() => onMove({ action: 'fire', x, y })}
                className={`w-10 h-10 rounded-lg border text-xs font-bold ${
                  shot?.hit
                    ? 'bg-rose-600 border-rose-400 text-white'
                    : shot
                    ? 'bg-slate-800 border-slate-700 text-slate-500'
                    : 'bg-slate-950 border-slate-800 hover:border-indigo-400'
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
