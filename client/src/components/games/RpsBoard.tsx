import { PlayerRole } from '@tworivals/shared';

export function RpsBoard({
  state,
  yourRole,
  onMove,
}: {
  state: {
    round: number;
    scores: { A: number; B: number };
    myChoice: string | null;
    oppLocked: boolean;
    lastRound: { A: string; B: string; winner: PlayerRole | 'draw' } | null;
  };
  yourRole: PlayerRole;
  onMove: (m: { choice: 'rock' | 'paper' | 'scissors' }) => void;
}) {
  const opp: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="text-sm font-mono">
        Round {state.round} · You {state.scores[yourRole]} - {state.scores[opp]} Opp
      </div>
      {state.lastRound && (
        <div className="text-xs text-slate-400 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800">
          Last: A ({state.lastRound.A}) vs B ({state.lastRound.B}) → {state.lastRound.winner}
        </div>
      )}
      <div className="flex gap-3">
        {(['rock', 'paper', 'scissors'] as const).map((c) => (
          <button
            key={c}
            disabled={Boolean(state.myChoice)}
            onClick={() => onMove({ choice: c })}
            className={`px-5 py-4 rounded-xl border font-bold capitalize transition ${
              state.myChoice === c
                ? 'bg-indigo-600 border-indigo-400 text-white'
                : 'bg-slate-950 border-slate-800 hover:border-indigo-400 text-slate-200'
            }`}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="text-xs text-slate-500">
        {state.myChoice ? 'Locked in! ' : 'Pick your move. '}
        {state.oppLocked ? 'Opponent is locked in.' : 'Opponent thinking...'}
      </div>
    </div>
  );
}
