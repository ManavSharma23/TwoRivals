import { PlayerRole, SeriesScores } from '@tworivals/shared';
import { Trophy, RotateCcw, Swords } from 'lucide-react';

export function SeriesModal({
  seriesWinner,
  yourRole,
  opponentName,
  seriesScores,
  revealedWord,
  isBot = false,
  rematchVotes = [],
  onRematch,
  onNextStranger,
}: {
  seriesWinner: PlayerRole;
  yourRole: PlayerRole;
  opponentName: string;
  seriesScores: SeriesScores;
  revealedWord?: string;
  isBot?: boolean;
  rematchVotes?: PlayerRole[];
  onRematch: () => void;
  onNextStranger: () => void;
}) {
  const won = seriesWinner === yourRole;
  const opp: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const iVoted = rematchVotes.includes(yourRole);
  const oppVoted = rematchVotes.includes(opp);

  return (
    <div className="animate-modal-fade-in fixed inset-0 bg-[#0D1110]/85 backdrop-blur-sm flex items-center justify-center p-6 z-50 font-inter">
      <div className="animate-modal-card-in max-w-sm w-full bg-[#141918] border border-[#252D2B] rounded-[20px] p-6 text-center space-y-5">
        <div
          className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto border ${
            won
              ? 'bg-[#102320] border-[#246E61] text-[#32E6C5]'
              : 'bg-[#251312] border-[#F26457]/50 text-[#F26457]'
          }`}
        >
          <Trophy className="w-7 h-7" />
        </div>
        <div>
          <h2 className={`font-grotesk text-2xl font-extrabold ${won ? 'text-[#32E6C5]' : 'text-[#F26457]'}`}>
            {won ? 'Victory!' : 'Defeat'}
          </h2>
          <p className="text-xs text-[#8C9895] mt-1 tabular-nums">
            Series:{' '}
            <span className="text-[#32E6C5] font-semibold">You {seriesScores[yourRole]}</span> –{' '}
            <span className="text-[#E8A838] font-semibold">
              {seriesScores[opp]} {opponentName}
            </span>
          </p>
          {revealedWord && (
            <p className="text-xs text-[#E8A838] mt-2">
              Word was{' '}
              <span className="font-mono font-bold tracking-widest text-[#F3F6F5]">
                {revealedWord}
              </span>
            </p>
          )}
          {!isBot && oppVoted && !iVoted && (
            <p className="mt-2 inline-block px-3 py-1 rounded-full bg-[#102320] border border-[#246E61] text-[11px] font-bold text-[#32E6C5]">
              {opponentName} wants a rematch!
            </p>
          )}
          {!isBot && iVoted && !oppVoted && (
            <p className="mt-2 inline-block px-3 py-1 rounded-full bg-[#101413] border border-[#222A28] text-[11px] font-semibold text-[#E8A838]">
              Waiting for {opponentName} to accept…
            </p>
          )}
        </div>
        <div className="flex gap-2.5">
          <button
            type="button"
            disabled={!isBot && iVoted}
            onClick={onRematch}
            className="flex-1 h-11 px-3 rounded-[12px] bg-[#32E6C5] hover:bg-[#49ebd0] disabled:opacity-60 text-[#0B1210] text-sm font-bold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer disabled:cursor-default"
          >
            <RotateCcw className="w-4 h-4" />
            {iVoted && !isBot ? 'Accepted' : oppVoted ? 'Accept Rematch' : 'Rematch'}
          </button>
          <button
            type="button"
            onClick={onNextStranger}
            className="flex-1 h-11 px-3 rounded-[12px] bg-[#101413] hover:bg-[#19201E] border border-[#252D2B] text-[#F3F6F5] text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            <Swords className="w-4 h-4" /> New game
          </button>
        </div>
      </div>
    </div>
  );
}
