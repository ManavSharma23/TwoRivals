import { PlayerRole } from '@tworivals/shared';

export function GreedDiceBoard({
  state,
  yourRole,
  onMove,
}: {
  state: { scores: { A: number; B: number }; turnPoints: number; lastRoll: number | null; turn: PlayerRole };
  yourRole: PlayerRole;
  onMove: (m: { action: 'roll' | 'bank' }) => void;
}) {
  const isMyTurn = state.turn === yourRole;
  const opp: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="text-sm font-mono">
        First to 50 · You {state.scores[yourRole]} - {state.scores[opp]} Opp
      </div>
      <div className="w-24 h-24 rounded-2xl bg-slate-950 border border-slate-700 flex items-center justify-center text-4xl font-black text-amber-400">
        {state.lastRoll ?? '?'}
      </div>
      <div className="text-xs text-slate-300">Turn Points at Risk: <strong>{state.turnPoints}</strong></div>
      <div className="flex gap-3">
        <button
          disabled={!isMyTurn}
          onClick={() => onMove({ action: 'roll' })}
          className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 font-bold text-white"
        >
          Roll Dice
        </button>
        <button
          disabled={!isMyTurn || state.turnPoints === 0}
          onClick={() => onMove({ action: 'bank' })}
          className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 font-bold text-white"
        >
          Bank +{state.turnPoints}
        </button>
      </div>
    </div>
  );
}
