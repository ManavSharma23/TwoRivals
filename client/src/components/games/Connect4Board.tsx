import { PlayerRole } from '@tworivals/shared';

export function Connect4Board({
  state,
  yourRole,
  onMove,
}: {
  state: { grid: (PlayerRole | null)[][]; turn: PlayerRole };
  yourRole: PlayerRole;
  onMove: (m: { col: number }) => void;
}) {
  const isMyTurn = state.turn === yourRole;
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="text-xs text-navy-300">{isMyTurn ? 'Your Turn — Drop a Disc' : "Opponent's Turn"}</div>
      <div className="bg-navy-800/80 border border-blue-500/30 p-3 rounded-2xl grid grid-cols-7 gap-2 shadow-blue-glow">
        {state.grid.map((row, r) =>
          row.map((cell, c) => (
            <button
              key={`${r}-${c}`}
              disabled={!isMyTurn || state.grid[0][c] !== null}
              onClick={() => onMove({ col: c })}
              className="w-10 h-10 rounded-full bg-navy-950 border border-navy-700 flex items-center justify-center hover:border-blue-400 transition"
            >
              {cell && (
                <div
                  className={`w-8 h-8 rounded-full ${
                    cell === 'A' ? 'bg-blue-400' : 'bg-coral-500'
                  }`}
                />
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
