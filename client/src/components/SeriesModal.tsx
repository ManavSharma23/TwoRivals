import { PlayerRole, SeriesScores } from '@tworivals/shared';
import { Trophy, RotateCcw, Swords } from 'lucide-react';

export function SeriesModal({
  seriesWinner,
  yourRole,
  opponentName,
  seriesScores,
  revealedWord,
  onRematch,
  onNextStranger,
}: {
  seriesWinner: PlayerRole;
  yourRole: PlayerRole;
  opponentName: string;
  seriesScores: SeriesScores;
  revealedWord?: string;
  onRematch: () => void;
  onNextStranger: () => void;
}) {
  const won = seriesWinner === yourRole;
  const opp: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  return (
    <div className="animate-modal-fade-in fixed inset-0 bg-navy-950/85 backdrop-blur-md flex items-center justify-center p-6 z-50">
      <div className="animate-modal-card-in max-w-sm w-full bg-navy-900 border border-navy-700/80 rounded-2xl p-6 text-center space-y-5 shadow-navy-card">
        <div
          className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto border ${
            won
              ? 'bg-coral-500/15 border-coral-400/40'
              : 'bg-navy-800 border-navy-700'
          }`}
        >
          <Trophy className={`w-9 h-9 ${won ? 'text-coral-400' : 'text-navy-400'}`} />
        </div>
        <div>
          <h2 className="text-2xl font-black text-white">{won ? 'Victory!' : 'Defeat'}</h2>
          <p className="text-sm text-navy-300 mt-1">
            Final Series: <span className="text-blue-300 font-semibold">You {seriesScores[yourRole]}</span> -{' '}
            <span className="text-coral-300 font-semibold">
              {seriesScores[opp]} {opponentName}
            </span>
          </p>
          {revealedWord && (
            <p className="text-xs text-amber-300 mt-2">
              Word was{' '}
              <span className="font-mono font-black tracking-widest text-white">
                {revealedWord}
              </span>
            </p>
          )}
        </div>
        <div className="flex gap-2.5">
          <button
            onClick={onRematch}
            className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-coral-500 to-coral-600 hover:from-coral-400 hover:to-coral-500 text-white text-sm font-bold flex items-center justify-center gap-1.5 shadow-coral-glow transition"
          >
            <RotateCcw className="w-4 h-4" /> Rematch
          </button>
          <button
            onClick={onNextStranger}
            className="flex-1 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold flex items-center justify-center gap-1.5 shadow-blue-glow transition"
          >
            <Swords className="w-4 h-4" /> Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
