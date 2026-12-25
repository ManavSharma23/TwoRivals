import { useEffect, useMemo, useState } from 'react';
import { GAME_METADATA, PlayerRole, SeriesProgress, SeriesScores } from '@tworivals/shared';
import { Trophy, RotateCcw, Swords, Check, X, Share2 } from 'lucide-react';
import { soundEngine } from '../lib/soundEngine';
import { OdometerNumber, ParticlePortrait, VenomButton } from './MotionPrimitives';

export function SeriesModal({
  seriesWinner,
  yourRole,
  opponentName,
  seriesScores,
  sessionScores,
  seriesProgress,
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
  sessionScores?: SeriesScores;
  seriesProgress?: SeriesProgress | null;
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
  const isDraftSeries = Boolean(seriesProgress?.isDraftSeries);
  const [copiedCard, setCopiedCard] = useState(false);

  useEffect(() => {
    if (won) {
      soundEngine.seriesVictory();
    } else {
      soundEngine.seriesDefeat();
    }
  }, [won]);

  const badges = useMemo(() => {
    if (!isDraftSeries || !seriesProgress) return [];
    const list: { label: string; tone: 'mint' | 'amber' }[] = [];
    const history = seriesProgress.history;
    const myWins = seriesScores[yourRole] ?? 0;
    const oppWins = seriesScores[opp] ?? 0;

    if (won && oppWins === 0 && seriesProgress.neededWins >= 2) {
      list.push({ label: 'Clean Sweep', tone: 'mint' });
    }
    const lastGame = history[history.length - 1];
    if (
      won &&
      lastGame &&
      lastGame.pickedBy === 'decider' &&
      lastGame.winner === yourRole
    ) {
      list.push({ label: 'Clutch Decider', tone: 'mint' });
    }
    const stoleAny = history.some(
      (h) =>
        h.winner === yourRole &&
        h.pickedBy !== 'decider' &&
        h.pickedBy !== yourRole
    );
    if (stoleAny) {
      list.push({ label: 'Pick Stealer', tone: 'amber' });
    }
    if (
      won &&
      seriesProgress.format === 'bo5' &&
      history.length === 5 &&
      history[0]?.winner === opp &&
      history[1]?.winner === opp &&
      myWins === 3
    ) {
      list.push({ label: 'Reverse Sweep', tone: 'mint' });
    }
    return list;
  }, [isDraftSeries, seriesProgress, seriesScores, yourRole, opp, won]);

  const seriesShareText = useMemo(() => {
    const fmt = (seriesProgress?.format ?? 'bo3').toUpperCase();
    const scoreLine = `TwoRivals ${fmt} · You ${seriesScores[yourRole]}–${seriesScores[opp]} ${opponentName}`;
    if (!isDraftSeries || !seriesProgress || seriesProgress.history.length === 0) {
      return scoreLine;
    }
    const items = seriesProgress.history.map((h) => {
      const mark = h.winner === yourRole ? '✅' : h.winner === opp ? '❌' : '🤝';
      return `${mark} ${GAME_METADATA[h.gameId]?.name ?? h.gameId}`;
    });
    return `${scoreLine} | ${items.join(' · ')}`;
  }, [isDraftSeries, seriesProgress, seriesScores, yourRole, opp, opponentName]);

  const handleCopySeriesCard = () => {
    try {
      navigator.clipboard?.writeText(seriesShareText);
      setCopiedCard(true);
      window.setTimeout(() => setCopiedCard(false), 1800);
    } catch {
      /* ignore clipboard error */
    }
  };

  return (
    <div className="animate-modal-fade-in fixed inset-0 bg-[#0D1110]/88 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 z-50 font-inter">
      <div className="animate-modal-card-in relative max-w-md w-full bg-[#141918] border border-[#252D2B] rounded-[20px] p-6 text-center space-y-5 overflow-hidden">
        {/* Subtle celebration sparkles on Victory */}
        {won && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 overflow-hidden">
            {[15, 32, 48, 66, 84].map((leftPct, i) => (
              <span
                key={i}
                style={{ left: `${leftPct}%`, animationDelay: `${i * 120}ms` }}
                className="animate-confetti-fall absolute top-2 w-1.5 h-1.5 rounded-full bg-[#32E6C5]/80"
              />
            ))}
          </div>
        )}

        {won ? (
          <div className="flex justify-center -mt-2">
            <ParticlePortrait width={210} height={86} shape="crown" burstSignal={1} />
          </div>
        ) : (
          <div className="relative w-14 h-14 rounded-2xl flex items-center justify-center mx-auto border bg-[#251312] border-[#F26457]/50 text-[#F26457]">
            <Trophy className="w-7 h-7" />
          </div>
        )}

        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C9895]">
            {isDraftSeries ? `${seriesProgress!.format.toUpperCase()} Series Complete` : 'Match Complete'}
          </span>
          <h2 className={`font-grotesk text-2xl font-extrabold mt-0.5 ${won ? 'text-[#32E6C5]' : 'text-[#F26457]'}`}>
            {isDraftSeries
              ? won
                ? 'Series Victory!'
                : 'Series Defeat'
              : won
                ? 'Victory!'
                : 'Defeat'}
          </h2>
          <p className="text-xs text-[#8C9895] mt-1 tabular-nums">
            Final Score:{' '}
            <span className="text-[#32E6C5] font-semibold">
              You <OdometerNumber value={seriesScores[yourRole]} />
            </span>{' '}
            –{' '}
            <span className="text-[#E8A838] font-semibold">
              <OdometerNumber value={seriesScores[opp]} /> {opponentName}
            </span>
          </p>
          {sessionScores && (sessionScores.A > 0 || sessionScores.B > 0) && (
            <div className="inline-flex items-center gap-2 mt-2 px-3 py-1 rounded-full bg-[#101413] border border-[#252D2B] text-[11px] font-bold tabular-nums">
              <span className="text-[#8C9895]">Session:</span>
              <span className="text-[#32E6C5]">You {sessionScores[yourRole]}</span>
              <span className="text-[#8C9895]">–</span>
              <span className="text-[#E8A838]">
                {sessionScores[opp]} {opponentName}
              </span>
            </div>
          )}
          {revealedWord && (
            <p className="text-xs text-[#E8A838] mt-2">
              Word was{' '}
              <span className="font-mono font-bold tracking-widest text-[#F3F6F5]">
                {revealedWord}
              </span>
            </p>
          )}
        </div>

        {/* Earned Rivalry Badges */}
        {badges.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {badges.map((b) => (
              <span
                key={b.label}
                className={`px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold uppercase tracking-wider ${
                  b.tone === 'mint'
                    ? 'bg-[#102320] border-[#246E61] text-[#32E6C5]'
                    : 'bg-[#241C0E] border-[#E8A838]/60 text-[#E8A838]'
                }`}
              >
                ★ {b.label}
              </span>
            ))}
          </div>
        )}

        {/* Horizontal Timeline + Game-by-Game Breakdown */}
        {isDraftSeries && seriesProgress!.history.length > 0 && (
          <div className="rounded-[14px] bg-[#101413] border border-[#222A28] p-3.5 space-y-3 text-left">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C9895]">
                Series Timeline
              </span>
              <div className="flex items-center gap-1">
                {seriesProgress!.history.map((item, idx) => (
                  <span
                    key={idx}
                    title={`${GAME_METADATA[item.gameId]?.name ?? item.gameId}`}
                    className={`w-2.5 h-2.5 rounded-full ${
                      item.winner === yourRole
                        ? 'bg-[#32E6C5]'
                        : item.winner === opp
                          ? 'bg-[#F26457]'
                          : 'bg-[#E8A838]'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              {seriesProgress!.history.map((item, idx) => {
                const iWonGame = item.winner === yourRole;
                const pickerText =
                  item.pickedBy === 'decider'
                    ? 'Decider'
                    : item.pickedBy === yourRole
                      ? 'Your pick'
                      : `${opponentName} pick`;
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[#222A28]/70 last:border-b-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-[#F3F6F5]">
                        G{item.gameIndex + 1}: {GAME_METADATA[item.gameId]?.name ?? item.gameId}
                      </span>
                      <span className="text-[10px] text-[#8C9895] ml-2">({pickerText})</span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        iWonGame
                          ? 'bg-[#102320] text-[#32E6C5]'
                          : 'bg-[#251312] text-[#F26457]'
                      }`}
                    >
                      {iWonGame ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                      {iWonGame ? 'Won' : 'Lost'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {!isBot && oppVoted && !iVoted && (
          <p className="animate-pulse inline-block px-3.5 py-1.5 rounded-full bg-[#241C0E] border border-[#E8A838]/75 text-xs font-extrabold text-[#E8A838]">
            🔥 {opponentName} wants a Rematch!
          </p>
        )}
        {!isBot && iVoted && !oppVoted && (
          <p className="inline-block px-3 py-1 rounded-full bg-[#101413] border border-[#222A28] text-[11px] font-semibold text-[#E8A838]">
            Waiting for {opponentName} to accept…
          </p>
        )}

        <div className="space-y-2.5">
          <div className="flex gap-2.5">
            <VenomButton
              disabled={!isBot && iVoted}
              onClick={onRematch}
              className="flex-1 h-11 px-3 rounded-[12px] bg-[#32E6C5] hover:bg-[#49ebd0] disabled:opacity-60 text-[#0B1210] text-sm font-extrabold flex items-center justify-center gap-1.5 shadow-[0_0_20px_-4px_rgba(50,230,197,0.55)] transition-colors duration-150 cursor-pointer disabled:cursor-default"
            >
              <RotateCcw className="w-4 h-4" />
              {isBot && isDraftSeries
                ? '⚡ New Draft'
                : iVoted && !isBot
                  ? 'Waiting…'
                  : oppVoted
                    ? 'ACCEPT REMATCH'
                    : '⚡ REMATCH'}
            </VenomButton>
            <button
              type="button"
              onClick={onNextStranger}
              className="flex-1 h-11 px-3 rounded-[12px] bg-[#101413] hover:bg-[#19201E] border border-[#252D2B] text-[#F3F6F5] text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
            >
              <Swords className="w-4 h-4" /> Back to Lobby
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopySeriesCard}
            className="w-full h-9 rounded-[10px] bg-[#101413] hover:bg-[#19201E] border border-[#222A28] text-[11px] font-semibold text-[#8C9895] hover:text-[#F3F6F5] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            {copiedCard ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#32E6C5]" />
                <span className="text-[#32E6C5]">Copied Series Card!</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" />
                <span>Copy Series Card</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
