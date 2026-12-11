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
      <div className="text-xs text-navy-300">
        Round {state.subRound} · {isMyTurn ? 'Your Turn' : "Opponent's Turn"}
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        {state.board.map((cell, i) => (
          <button
            key={i}
            disabled={!isMyTurn || cell !== null}
            onClick={() => onMove({ index: i })}
            className="w-20 h-20 rounded-xl bg-navy-950 border border-navy-700 hover:border-blue-400 text-3xl font-black flex items-center justify-center disabled:cursor-default transition"
          >
            {cell === 'A' ? <span className="text-blue-400">X</span> : cell === 'B' ? <span className="text-coral-400">O</span> : ''}
          </button>
        ))}
      </div>
    </div>
  );
}
