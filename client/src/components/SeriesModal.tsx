import { PlayerRole, SeriesScores } from '@tworivals/shared';
import { Trophy, RotateCcw, Swords } from 'lucide-react';

export function SeriesModal({
  seriesWinner,
  yourRole,
  opponentName,
  seriesScores,
  onRematch,
  onNextStranger,
}: {
  seriesWinner: PlayerRole;
  yourRole: PlayerRole;
  opponentName: string;
  seriesScores: SeriesScores;
  onRematch: () => void;
  onNextStranger: () => void;
}) {
  const won = seriesWinner === yourRole;
  const opp: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  return (
    <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-6 z-50">
      <div className="max-w-sm w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-5 shadow-2xl">
        <Trophy className={`w-12 h-12 mx-auto ${won ? 'text-amber-400' : 'text-slate-500'}`} />
        <div>
          <h2 className="text-2xl font-black text-white">{won ? 'Victory!' : 'Defeat'}</h2>
          <p className="text-sm text-slate-400 mt-1">
            Final Series: You {seriesScores[yourRole]} - {seriesScores[opp]} {opponentName}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onRematch}
            className="flex-1 py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" /> Rematch
          </button>
          <button
            onClick={onNextStranger}
            className="flex-1 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-bold flex items-center justify-center gap-1.5"
          >
            <Swords className="w-4 h-4" /> Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
