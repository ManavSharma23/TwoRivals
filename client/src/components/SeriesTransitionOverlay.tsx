import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  GAME_METADATA,
  PlayerRole,
  SeriesProgress,
} from '@tworivals/shared';
import { draftAudio } from '../lib/draftAudio';
import { soundEngine } from '../lib/soundEngine';
import { GameSvgIcon } from './GameSvgIcon';

interface Props {
  mode: 'lets_go' | 'intermission';
  progress: SeriesProgress;
  yourRole: PlayerRole;
  opponentName: string;
  onComplete: () => void;
}

export function SeriesTransitionOverlay({
  mode,
  progress,
  yourRole,
  opponentName,
  onComplete,
}: Props) {
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const durationMs = mode === 'lets_go' ? 2600 : 1850;
  const [barStarted, setBarStarted] = useState(false);

  const yourScore = progress.scores[yourRole] ?? 0;
  const oppScore = progress.scores[oppRole] ?? 0;
  const totalGames = progress.selectedGames.length;
  const currentIdx = progress.currentGameIndex;
  const nextGameId = progress.selectedGames[currentIdx];
  const nextGameName = nextGameId ? GAME_METADATA[nextGameId]?.name : 'Next Match';

  const latestRecord =
    progress.history.length > 0 ? progress.history[progress.history.length - 1] : null;
  const isFinalDecider = currentIdx === totalGames - 1 && yourScore === oppScore && totalGames > 1;
  const isReverseSweepThreat =
    progress.format === 'bo5' &&
    ((oppScore === 2 && yourScore >= 1 && latestRecord?.winner === yourRole) ||
      (yourScore === 2 && oppScore >= 1 && latestRecord?.winner === oppRole));
  const wasStolenPick =
    Boolean(
      latestRecord &&
        latestRecord.winner &&
        latestRecord.winner !== 'draw' &&
        latestRecord.pickedBy !== 'decider' &&
        latestRecord.winner !== latestRecord.pickedBy
    );

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setBarStarted(true));
    if (mode === 'lets_go') {
      draftAudio.letsGoSwell();
    } else if (isFinalDecider) {
      soundEngine.matchPointSwell();
    } else {
      soundEngine.whoosh();
      draftAudio.pickLock();
    }

    const timer = window.setTimeout(onComplete, durationMs);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onComplete();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [mode, durationMs, onComplete, isFinalDecider]);

  const calloutBadge = (() => {
    if (mode === 'lets_go') return `${progress.format.toUpperCase()} SERIES LOCKED`;
    if (isFinalDecider) return 'FINAL DECIDER';
    if (isReverseSweepThreat) return 'REVERSE SWEEP ON THE LINE';
    if (wasStolenPick) {
      return latestRecord?.winner === yourRole
        ? 'STOLEN PICK! YOU TOOK THEIR GAME'
        : `STOLEN PICK! ${opponentName.toUpperCase()} TOOK YOUR GAME`;
    }
    return `GAME ${currentIdx + 1} OF ${totalGames}`;
  })();

  return (
    <motion.div
      role="dialog"
      aria-label={mode === 'lets_go' ? "Let's Go, Rivals!" : 'Series Intermission'}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.24 }}
      className="fixed inset-0 z-50 bg-[#0D1110]/94 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 font-inter"
    >
      <motion.div
        initial={{ scale: 0.94, y: 14, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        className="max-w-3xl w-full bg-[#141918] border border-[#252D2B] rounded-[22px] p-6 sm:p-8 flex flex-col items-center text-center gap-6 shadow-2xl"
      >
        {/* Top Callout Pill */}
        <div
          className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full border text-[11px] font-extrabold uppercase tracking-[0.16em] ${
            isFinalDecider || isReverseSweepThreat
              ? 'bg-[#241D11] border-[#E8A838] text-[#E8A838]'
              : 'bg-[#102320] border-[#246E61] text-[#32E6C5]'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-current animate-pulse" />
          {calloutBadge}
        </div>

        {/* Hero Heading */}
        {mode === 'lets_go' ? (
          <div>
            <h1 className="animate-hero-shimmer font-grotesk text-3xl sm:text-5xl font-black tracking-tight bg-gradient-to-r from-[#F3F6F5] via-[#32E6C5] to-[#F3F6F5] bg-clip-text text-transparent">
              Let&apos;s Go, Rivals!
            </h1>
            <p className="text-xs sm:text-sm text-[#8C9895] mt-2">
              {totalGames === 1
                ? 'Sudden death decider locked. First win takes all.'
                : `First to ${progress.neededWins} wins claims the ${progress.format.toUpperCase()} series.`}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div className="font-grotesk text-3xl sm:text-4xl font-black tabular-nums flex items-center gap-4">
              <span className="text-[#32E6C5]">You {yourScore}</span>
              <span className="text-[#252D2B]">—</span>
              <span className="text-[#E8A838]">
                {oppScore} {opponentName}
              </span>
            </div>
            {latestRecord && (
              <p className="text-xs text-[#8C9895]">
                {GAME_METADATA[latestRecord.gameId]?.name}:{' '}
                <span
                  className={
                    latestRecord.winner === yourRole
                      ? 'text-[#32E6C5] font-bold'
                      : latestRecord.winner === oppRole
                        ? 'text-[#F26457] font-bold'
                        : 'text-[#E8A838] font-bold'
                  }
                >
                  {latestRecord.winner === yourRole
                    ? 'You Won'
                    : latestRecord.winner === oppRole
                      ? `${opponentName} Won`
                      : 'Draw'}
                </span>
              </p>
            )}
          </div>
        )}

        {/* Horizontal Series Lineup with Connectors */}
        <div className="w-full flex flex-wrap sm:flex-nowrap items-center justify-center gap-2 sm:gap-1 py-2">
          {progress.selectedGames.map((gId, idx) => {
            const owner = progress.pickedBy[idx] ?? 'decider';
            const record = progress.history.find((h) => h.gameIndex === idx);
            const isCurrent = idx === currentIdx;
            const isJustDone = Boolean(record && idx === currentIdx - 1);

            const ownerBadge =
              owner === 'decider'
                ? 'DECIDER'
                : owner === yourRole
                  ? 'YOU PICKED'
                  : `${opponentName.toUpperCase()} PICKED`;

            const cardHighlight = isCurrent
              ? 'border-[#32E6C5] bg-[#102320] scale-[1.03]'
              : record?.winner === yourRole
                ? 'border-[#246E61] bg-[#101413]'
                : record?.winner === oppRole
                  ? 'border-[#F26457]/55 bg-[#191212]'
                  : 'border-[#252D2B] bg-[#101413] opacity-75';

            return (
              <div key={`${gId}-${idx}`} className="flex items-center flex-1 min-w-[100px] sm:min-w-[130px] max-w-[200px]">
                <div
                  style={{ animationDelay: `${idx * 100}ms` }}
                  className={`animate-card-deal-in relative w-full rounded-[14px] border p-3.5 flex flex-col items-center gap-2 transition-all ${cardHighlight}`}
                >
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider ${
                      owner === yourRole
                        ? 'bg-[#32E6C5]/15 text-[#32E6C5]'
                        : owner === oppRole
                          ? 'bg-[#E8A838]/15 text-[#E8A838]'
                          : 'bg-[#252D2B] text-[#F3F6F5]'
                    }`}
                  >
                    {ownerBadge}
                  </span>

                  <div
                    className={
                      isCurrent
                        ? 'text-[#32E6C5]'
                        : record?.winner === oppRole
                          ? 'text-[#F26457]'
                          : 'text-[#F3F6F5]'
                    }
                  >
                    <GameSvgIcon gameId={gId} className="w-8 h-8" />
                  </div>

                  <div className="font-grotesk text-xs font-bold text-[#F3F6F5] truncate max-w-full">
                    {GAME_METADATA[gId]?.name}
                  </div>

                  {isCurrent && (
                    <span className="px-2 py-0.5 rounded-full bg-[#32E6C5] text-[#0B1210] text-[9px] font-black uppercase tracking-wider">
                      {mode === 'lets_go' ? 'Up First' : 'Up Next'}
                    </span>
                  )}

                  {record && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase ${
                        isJustDone ? 'animate-ban-stamp ' : ''
                      }${
                        record.winner === yourRole
                          ? 'bg-[#32E6C5] text-[#0B1210]'
                          : record.winner === oppRole
                            ? 'bg-[#F26457] text-[#160706]'
                            : 'bg-[#E8A838] text-[#1A1204]'
                      }`}
                    >
                      {record.winner === yourRole
                        ? '✓ Won'
                        : record.winner === oppRole
                          ? '✕ Lost'
                          : 'Draw'}
                    </span>
                  )}
                </div>

                {idx < progress.selectedGames.length - 1 && (
                  <div className="hidden sm:flex items-center w-6 shrink-0 px-0.5">
                    <div
                      className={`h-0.5 w-full rounded-full ${
                        idx < currentIdx
                          ? 'bg-[#32E6C5] animate-connector-grow'
                          : 'bg-[#252D2B]'
                      }`}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom Progress Bar + Skip */}
        <div className="w-full flex items-center justify-between gap-4 pt-2 border-t border-[#222A28]">
          <div className="flex-1 flex flex-col items-start gap-1.5">
            <span className="text-[11px] font-semibold text-[#8C9895]">
              Launching Game {currentIdx + 1}: <strong className="text-[#F3F6F5]">{nextGameName}</strong>...
            </span>
            <div className="w-full h-1.5 rounded-full bg-[#101413] overflow-hidden border border-[#222A28]">
              <div
                style={{
                  width: barStarted ? '100%' : '0%',
                  transitionDuration: `${durationMs}ms`,
                }}
                className="h-full bg-[#32E6C5] transition-[width] ease-linear"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onComplete}
            className="shrink-0 px-3.5 py-2 rounded-[10px] bg-[#101413] border border-[#252D2B] hover:border-[#32E6C5]/60 text-xs font-bold text-[#F3F6F5] transition-colors cursor-pointer"
          >
            Skip →
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
