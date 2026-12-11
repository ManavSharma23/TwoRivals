import { PlayerRole } from '@tworivals/shared';

export function TicTacToeBoard({
  state,
  yourRole,
  onMove,
}: {
  state: { board: (PlayerRole | null)[]; turn: PlayerRole; subRound: number };
  yourRole: PlayerRole;
  onMove: (m: { index: number }) => void;
}) {
  const isMyTurn = state.turn === yourRole;
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="text-xs text-slate-400">
        Round {state.subRound} · {isMyTurn ? 'Your Turn' : "Opponent's Turn"}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {state.board.map((cell, i) => (
          <button
            key={i}
            disabled={!isMyTurn || cell !== null}
            onClick={() => onMove({ index: i })}
            className="w-20 h-20 rounded-xl bg-slate-950 border border-slate-800 hover:border-indigo-500 text-3xl font-black flex items-center justify-center disabled:cursor-default"
          >
            {cell === 'A' ? <span className="text-cyan-400">X</span> : cell === 'B' ? <span className="text-rose-400">O</span> : ''}
          </button>
        ))}
      </div>
    </div>
  );
}
