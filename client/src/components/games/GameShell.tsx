import { createContext, useContext, useState, type ReactNode } from 'react';
import { GAME_METADATA, PlayerRole, SeriesProgress } from '@tworivals/shared';
import { Check, ChevronDown, ChevronUp, Share2, X } from 'lucide-react';
import { OdometerNumber } from '../MotionPrimitives';

interface GameUiContextValue {
  sentReaction?: string | null;
  lastReaction?: string | null;
  highContrast?: boolean;
  shareText?: string;
  seriesProgress?: SeriesProgress | null;
  seriesWinner?: PlayerRole | null;
  lastGameWinner?: PlayerRole | 'draw' | null;
  yourRole?: PlayerRole;
  isBot?: boolean;
  rematchVotes?: PlayerRole[];
  onNextSeriesGame?: () => void;
  onSeriesRematch?: () => void;
}

const GameUiContext = createContext<GameUiContextValue>({});

export function useGameUi() {
  return useContext(GameUiContext);
}

export function GameUiProvider({
  sentReaction,
  lastReaction,
  highContrast = false,
  shareText,
  seriesProgress,
  seriesWinner,
  lastGameWinner,
  yourRole,
  isBot,
  rematchVotes,
  onNextSeriesGame,
  onSeriesRematch,
  children,
}: {
  sentReaction?: string | null;
  lastReaction?: string | null;
  highContrast?: boolean;
  shareText?: string;
  seriesProgress?: SeriesProgress | null;
  seriesWinner?: PlayerRole | null;
  lastGameWinner?: PlayerRole | 'draw' | null;
  yourRole?: PlayerRole;
  isBot?: boolean;
  rematchVotes?: PlayerRole[];
  onNextSeriesGame?: () => void;
  onSeriesRematch?: () => void;
  children: ReactNode;
}) {
  return (
    <GameUiContext.Provider
      value={{
        sentReaction,
        lastReaction,
        highContrast,
        shareText,
        seriesProgress,
        seriesWinner,
        lastGameWinner,
        yourRole,
        isBot,
        rematchVotes,
        onNextSeriesGame,
        onSeriesRematch,
      }}
    >
      {children}
    </GameUiContext.Provider>
  );
}

export function SeriesTrackerStrip({
  progress,
  yourRole,
  opponentName,
}: {
  progress: SeriesProgress;
  yourRole: PlayerRole;
  opponentName: string;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const totalGames = progress.selectedGames.length;
  const idx = progress.currentGameIndex;
  const currentGameId = progress.selectedGames[idx];
  const currentGameName = currentGameId ? GAME_METADATA[currentGameId]?.name : 'Match';

  const prevRecord = progress.history.length > 0 ? progress.history[progress.history.length - 1] : null;
  const prevGameName = prevRecord ? GAME_METADATA[prevRecord.gameId]?.name : null;

  const hasNext = idx + 1 < totalGames;
  const nextGameId = hasNext ? progress.selectedGames[idx + 1] : null;
  const nextGameName = nextGameId ? GAME_METADATA[nextGameId]?.name : null;
  const nextIsDecider = hasNext && idx + 1 === totalGames - 1;
  const isFinalDecider = !hasNext;

  const myWins = progress.scores[yourRole] ?? 0;
  const oppWins = progress.scores[oppRole] ?? 0;
  const needed = progress.neededWins;
  const isMatchPoint =
    myWins < needed &&
    oppWins < needed &&
    (myWins === needed - 1 || oppWins === needed - 1);

  return (
    <div className="mb-3 relative">
      <button
        type="button"
        onClick={() => setDrawerOpen((v) => !v)}
        aria-expanded={drawerOpen}
        aria-label="Toggle full series breakdown"
        className={`w-full text-left rounded-[12px] bg-[#141918] hover:bg-[#171E1C] border px-3.5 py-2 transition-all duration-150 cursor-pointer ${
          isMatchPoint
            ? 'border-[#E8A838]/80 shadow-[0_0_18px_-6px_rgba(232,168,56,0.45)]'
            : 'border-[#252D2B]'
        }`}
      >
        {/* Desktop 4-Segment Horizontal Strip */}
        <div className="hidden md:grid grid-cols-[auto_1fr_auto_1fr_auto] items-center gap-3">
          {/* 1. Live Series Score Pill + Win Pips */}
          <div className="flex items-center gap-2.5 pr-3 border-r border-[#252D2B]">
            <span className="px-2 py-0.5 rounded bg-[#101413] border border-[#222A28] text-[10px] font-bold uppercase text-[#8C9895]">
              {progress.format.toUpperCase()}
            </span>
            <div className="flex items-center gap-1.5 text-xs font-extrabold tabular-nums">
              <span className="text-[#32E6C5]">You {myWins}</span>
              <span className="text-[#8C9895]">–</span>
              <span className="text-[#E8A838]">
                {oppWins} {opponentName}
              </span>
            </div>
            <div className="flex items-center gap-1" aria-label={`First to ${needed} wins`}>
              {Array.from({ length: needed }).map((_, i) => (
                <span
                  key={`y-${i}`}
                  className={`w-2 h-2 rounded-full transition-colors ${
                    i < myWins ? 'bg-[#32E6C5]' : 'bg-[#252D2B]'
                  }`}
                />
              ))}
              <span className="text-[10px] text-[#8C9895]/60 mx-0.5">|</span>
              {Array.from({ length: needed }).map((_, i) => (
                <span
                  key={`o-${i}`}
                  className={`w-2 h-2 rounded-full transition-colors ${
                    i < oppWins ? 'bg-[#F26457]' : 'bg-[#252D2B]'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* 2. Previous Game & Result Slot */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C9895] shrink-0">
              PREV
            </span>
            {prevRecord && prevGameName ? (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold truncate ${
                  prevRecord.winner === yourRole
                    ? 'bg-[#102320] border-[#246E61] text-[#32E6C5]'
                    : prevRecord.winner === 'draw'
                      ? 'bg-[#241C0E] border-[#E8A838]/50 text-[#E8A838]'
                      : 'bg-[#251312] border-[#F26457]/50 text-[#F26457]'
                }`}
              >
                {prevRecord.winner === yourRole ? (
                  <Check className="w-3 h-3 shrink-0" />
                ) : prevRecord.winner === 'draw' ? null : (
                  <X className="w-3 h-3 shrink-0" />
                )}
                <span className="truncate">
                  {prevGameName} ·{' '}
                  {prevRecord.winner === yourRole
                    ? 'Won'
                    : prevRecord.winner === 'draw'
                      ? 'Draw'
                      : 'Lost'}
                </span>
              </span>
            ) : (
              <span className="text-xs text-[#8C9895] truncate">— Opening Game</span>
            )}
          </div>

          {/* 3. Current Game Slot (Highlighted Active Pill) */}
          <div className="px-3.5 py-1 rounded-[10px] bg-[#102320] border border-[#246E61] flex items-center gap-2 transition-all duration-200">
            <span className="w-2 h-2 rounded-full bg-[#32E6C5] animate-pulse shrink-0" />
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#32E6C5]">
                NOW · GAME {idx + 1}/{totalGames}
              </span>
              <span className="text-xs font-extrabold text-[#F3F6F5]">{currentGameName}</span>
            </div>
          </div>

          {/* 4. Next Game Slot */}
          <div className="flex items-center justify-end gap-2 min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C9895] shrink-0">
              NEXT
            </span>
            {hasNext && nextGameName ? (
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-semibold text-[#F3F6F5] truncate">{nextGameName}</span>
                {nextIsDecider && (
                  <span className="px-1.5 py-0.5 rounded bg-[#241C0E] border border-[#E8A838]/50 text-[10px] font-bold text-[#E8A838] shrink-0">
                    Decider
                  </span>
                )}
              </div>
            ) : (
              <span className="text-xs font-bold text-[#E8A838]">Final Game</span>
            )}
            {isMatchPoint && (
              <span className="px-2 py-0.5 rounded-full bg-[#241C0E] border border-[#E8A838]/60 text-[10px] font-extrabold text-[#E8A838] shrink-0">
                Match Point
              </span>
            )}
          </div>

          <span className="text-[#8C9895] pl-1">
            {drawerOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </span>
        </div>

        {/* Mobile 2-Row Compact Bar */}
        <div className="flex flex-col gap-1.5 md:hidden text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold tabular-nums">
              <span className="px-1.5 py-0.5 rounded bg-[#101413] border border-[#222A28] text-[10px] uppercase text-[#8C9895]">
                {progress.format.toUpperCase()}
              </span>
              <span className="text-[#32E6C5]">You {myWins}</span>
              <span className="text-[#8C9895]">–</span>
              <span className="text-[#E8A838]">
                {oppWins} {opponentName}
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#102320] border border-[#246E61] text-[11px] font-bold text-[#F3F6F5]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#32E6C5] animate-pulse" />
              <span>Now: {currentGameName}</span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#8C9895]">
            <span className="truncate">
              Prev:{' '}
              {prevRecord && prevGameName
                ? `${prevGameName} (${prevRecord.winner === yourRole ? 'Won' : prevRecord.winner === 'draw' ? 'Draw' : 'Lost'})`
                : 'Opening Game'}
            </span>
            <span className="truncate text-right">
              Next:{' '}
              <span className={isFinalDecider ? 'text-[#E8A838] font-bold' : 'text-[#F3F6F5]'}>
                {hasNext && nextGameName ? nextGameName : 'Final Game'}
              </span>
            </span>
          </div>
        </div>
      </button>

      {/* Expandable Full Series Drawer */}
      {drawerOpen && (
        <div className="mt-2 rounded-[14px] bg-[#141918] border border-[#252D2B] p-4 space-y-3 animate-phase-fade">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold uppercase tracking-wider text-[#8C9895]">
              {progress.format.toUpperCase()} Draft Queue · First to {needed}
            </span>
            {isMatchPoint && (
              <span className="px-2 py-0.5 rounded-full bg-[#241C0E] border border-[#E8A838]/60 text-[10px] font-bold text-[#E8A838]">
                Match Point
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {progress.selectedGames.map((gId, i) => {
              const rec = progress.history.find((h) => h.gameIndex === i);
              const isCurrent = i === idx;
              const picker = progress.pickedBy[i];
              const pickerLabel =
                picker === 'decider'
                  ? 'Decider'
                  : picker === yourRole
                    ? 'You picked'
                    : `${opponentName} picked`;
              return (
                <div
                  key={`${gId}-${i}`}
                  className={`rounded-[10px] p-2.5 border text-xs ${
                    rec
                      ? rec.winner === yourRole
                        ? 'bg-[#102320] border-[#32E6C5]'
                        : 'bg-[#251312] border-[#F26457]'
                      : isCurrent
                        ? 'bg-[#102320]/60 border-[#32E6C5]/70'
                        : 'bg-[#101413] border-[#222A28]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[#8C9895]">
                    <span>G{i + 1}</span>
                    <span>
                      {rec
                        ? rec.winner === yourRole
                          ? 'Won'
                          : 'Lost'
                        : isCurrent
                          ? 'Live'
                          : 'Queued'}
                    </span>
                  </div>
                  <div className="font-bold text-[#F3F6F5] mt-0.5 truncate">
                    {GAME_METADATA[gId]?.name ?? gId}
                  </div>
                  <div className="text-[10px] text-[#8C9895] mt-0.5">{pickerLabel}</div>
                </div>
              );
            })}
          </div>

          {progress.bannedGames.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#222A28] text-[11px] text-[#8C9895]">
              <span className="font-bold uppercase text-[10px]">Bans:</span>
              {progress.bannedGames.map((b, i) => (
                <span
                  key={`${b.gameId}-${i}`}
                  className="px-2 py-0.5 rounded bg-[#101413] border border-[#222A28] line-through"
                >
                  {GAME_METADATA[b.gameId]?.name} ({b.actor === yourRole ? 'You' : opponentName})
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function GameStatusPill({
  title,
  detail,
  danger = false,
  canSkip = false,
  onSkip,
  progressPct,
  urgent = false,
}: {
  title: string;
  detail?: string;
  danger?: boolean;
  canSkip?: boolean;
  onSkip?: () => void;
  progressPct?: number;
  urgent?: boolean;
}) {
  return (
    <div className="flex items-center justify-center gap-2 flex-wrap">
      <div
        role="status"
        className={`relative overflow-hidden inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-xs sm:text-sm font-medium transition-colors duration-150 ${
          danger
            ? 'bg-[#251312] border-[#F26457]/60 text-[#F3F6F5]'
            : 'bg-[#102320] border-[#246E61] text-[#F3F6F5]'
        }`}
      >
        <span className="font-bold">{title}</span>
        {detail && <span className="text-[#8C9895]">{detail}</span>}
        {typeof progressPct === 'number' && (
          <span
            className={`absolute bottom-0 left-0 h-0.5 transition-all duration-1000 ease-linear ${
              urgent ? 'bg-[#F26457]' : 'bg-[#32E6C5]'
            }`}
            style={{ width: `${Math.max(0, Math.min(100, progressPct))}%` }}
          />
        )}
      </div>
      {canSkip && onSkip && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSkip();
          }}
          className="px-3 py-1 rounded-full bg-[#141918] hover:bg-[#1C2321] border border-[#252D2B] text-xs font-semibold text-[#F3F6F5] transition-colors duration-150 cursor-pointer"
        >
          Skip
        </button>
      )}
    </div>
  );
}

export function ArenaResultCard({
  headline,
  outcome,
  subtitle,
  statLabel,
  statValue,
  yourValue,
  oppValue,
  opponentName = 'AtlasBot',
  canRematch = true,
  rematchLabel = 'Rematch',
  onRematch,
  onReview,
  onNewGame,
  extra,
}: {
  headline: string;
  outcome: 'win' | 'loss' | 'draw';
  subtitle: string;
  statLabel: string;
  statValue: string;
  yourValue: string;
  oppValue: string;
  opponentName?: string;
  canRematch?: boolean;
  rematchLabel?: string;
  onRematch?: () => void;
  onReview?: () => void;
  onNewGame?: () => void;
  extra?: ReactNode;
}) {
  const headlineColor =
    outcome === 'win'
      ? 'text-[#32E6C5]'
      : outcome === 'loss'
        ? 'text-[#F26457]'
        : 'text-[#F3F6F5]';

  const [copiedShare, setCopiedShare] = useState(false);
  const {
    shareText: ctxShareText,
    seriesProgress,
    seriesWinner,
    lastGameWinner,
    yourRole,
    onNextSeriesGame,
  } = useContext(GameUiContext);
  const inDraftSeries = Boolean(seriesProgress?.isDraftSeries);
  const currentPicker = seriesProgress?.pickedBy[seriesProgress.currentGameIndex];
  const isStolenPickWin =
    inDraftSeries &&
    outcome === 'win' &&
    Boolean(yourRole) &&
    currentPicker !== undefined &&
    currentPicker !== 'decider' &&
    currentPicker !== yourRole;
  const showNextSeriesCta = inDraftSeries && !seriesWinner && Boolean(onNextSeriesGame);
  const nextSeriesGameId =
    seriesProgress && lastGameWinner === 'draw'
      ? seriesProgress.selectedGames[seriesProgress.currentGameIndex]
      : seriesProgress?.selectedGames[seriesProgress.currentGameIndex + 1];
  const nextSeriesGameName = nextSeriesGameId ? GAME_METADATA[nextSeriesGameId]?.name : null;

  const sharePayload =
    ctxShareText ??
    `TwoRivals — ${headline}\n${subtitle}\n${statLabel}: ${statValue}\nYou: ${yourValue} vs ${opponentName}: ${oppValue}`;

  const handleCopyShare = () => {
    try {
      navigator.clipboard?.writeText(sharePayload);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1800);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="animate-phase-fade flex flex-col gap-3.5">
      <div>
        {isStolenPickWin && (
          <div className="mb-1.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#241C0E] border border-[#E8A838]/70 text-[10px] font-extrabold uppercase tracking-wider text-[#E8A838]">
            ⚡ Stolen Pick!
          </div>
        )}
        <h3 className={`font-grotesk text-2xl font-extrabold tracking-tight ${headlineColor}`}>
          {headline}
        </h3>
        <p className="text-xs text-[#8C9895] mt-1">{subtitle}</p>
      </div>

      {/* Recessed Stat Box */}
      <div className="rounded-[12px] bg-[#101413] border border-[#222A28] px-3.5 py-2.5 flex items-center justify-between gap-2">
        <span className="text-xs text-[#8C9895]">{statLabel}</span>
        <span className="text-sm font-bold text-[#F3F6F5] tabular-nums">{statValue}</span>
      </div>

      {/* Player & Opponent Summary Rows */}
      <div className="space-y-2">
        <div
          className={`rounded-[12px] px-3.5 py-2.5 flex items-center justify-between border ${
            outcome === 'win'
              ? 'bg-[#102320]/70 border-[#32E6C5]'
              : 'bg-[#101413] border-[#222A28]'
          }`}
        >
          <span className="text-xs font-semibold text-[#F3F6F5]">You</span>
          <span
            className={`text-sm font-bold tabular-nums ${
              outcome === 'win' ? 'text-[#32E6C5]' : 'text-[#8C9895]'
            }`}
          >
            {yourValue}
          </span>
        </div>

        <div
          className={`rounded-[12px] px-3.5 py-2.5 flex items-center justify-between border ${
            outcome === 'loss'
              ? 'bg-[#102320]/70 border-[#32E6C5]'
              : 'bg-[#101413] border-[#222A28]'
          }`}
        >
          <span className="text-xs font-semibold text-[#F3F6F5]">{opponentName}</span>
          <span
            className={`text-sm font-bold tabular-nums ${
              outcome === 'loss' ? 'text-[#32E6C5]' : 'text-[#8C9895]'
            }`}
          >
            {oppValue}
          </span>
        </div>
      </div>

      {extra}

      {/* Actions */}
      <div className="space-y-2 pt-1">
        {showNextSeriesCta && onNextSeriesGame ? (
          <button
            type="button"
            onClick={onNextSeriesGame}
            className="w-full h-11 rounded-[12px] bg-[#32E6C5] hover:bg-[#49ebd0] text-[#0B1210] font-bold text-sm transition-colors duration-150 cursor-pointer"
          >
            {lastGameWinner === 'draw'
              ? `Replay: ${nextSeriesGameName ?? 'Current Game'} (Draw)`
              : `Next Game: ${nextSeriesGameName ?? 'Continue Series'}`}
          </button>
        ) : (
          canRematch &&
          onRematch && (
            <button
              type="button"
              onClick={onRematch}
              className="w-full h-11 rounded-[12px] bg-[#32E6C5] hover:bg-[#49ebd0] text-[#0B1210] font-bold text-sm transition-colors duration-150 cursor-pointer"
            >
              {rematchLabel}
            </button>
          )
        )}
        <div className={`grid gap-2 ${onReview && onNewGame ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {onReview && (
            <button
              type="button"
              onClick={onReview}
              className="h-10 rounded-[10px] bg-[#101413] hover:bg-[#19201E] border border-[#252D2B] text-xs font-semibold text-[#F3F6F5] transition-colors duration-150 cursor-pointer"
            >
              Review game
            </button>
          )}
          {onNewGame && (
            <button
              type="button"
              onClick={onNewGame}
              className="h-10 rounded-[10px] bg-[#101413] hover:bg-[#19201E] border border-[#252D2B] text-xs font-semibold text-[#F3F6F5] transition-colors duration-150 cursor-pointer"
            >
              New game
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopyShare}
          className="w-full h-9 rounded-[10px] bg-[#101413] hover:bg-[#19201E] border border-[#222A28] text-[11px] font-semibold text-[#8C9895] hover:text-[#F3F6F5] flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
        >
          {copiedShare ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#32E6C5]" aria-hidden="true" />
              <span className="text-[#32E6C5]">Copied spoiler-free card!</span>
            </>
          ) : (
            <>
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Share spoiler-free result</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export function GameTwoColShell({
  statusTitle,
  statusDetail,
  statusDanger = false,
  canSkip = false,
  onSkip,
  statusProgressPct,
  statusUrgent = false,
  boardContent,
  sidebarContent,
  boardContainerClassName = '',
  onBoardClick,
}: {
  statusTitle: string;
  statusDetail?: string;
  statusDanger?: boolean;
  canSkip?: boolean;
  onSkip?: () => void;
  statusProgressPct?: number;
  statusUrgent?: boolean;
  boardContent: ReactNode;
  sidebarContent: ReactNode;
  boardContainerClassName?: string;
  onBoardClick?: () => void;
}) {
  return (
    <div className="w-full flex flex-col items-center gap-4" onClick={onBoardClick}>
      <GameStatusPill
        title={statusTitle}
        detail={statusDetail}
        danger={statusDanger}
        canSkip={canSkip}
        onSkip={onSkip}
        progressPct={statusProgressPct}
        urgent={statusUrgent}
      />

      <div className="w-full flex flex-col lg:flex-row items-center lg:items-start justify-center gap-5">
        <div
          className={`rounded-[20px] bg-[#141918] border border-[#252D2B] p-4 sm:p-5 flex flex-col items-center justify-center ${boardContainerClassName}`}
        >
          {boardContent}
        </div>

        <aside className="w-full max-w-md lg:w-[300px] shrink-0 rounded-[20px] bg-[#141918] border border-[#252D2B] p-5 flex flex-col gap-3.5">
          {sidebarContent}
        </aside>
      </div>
    </div>
  );
}

export function SidebarPlayerRows({
  activeRole,
  yourRole,
  opponentName = 'AtlasBot',
  yourStat,
  oppStat,
  yourSub,
  oppSub,
  isOver = false,
}: {
  activeRole?: PlayerRole | null;
  yourRole: PlayerRole;
  opponentName?: string;
  yourStat: string | number;
  oppStat: string | number;
  yourSub?: string;
  oppSub?: string;
  isOver?: boolean;
}) {
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const youActive = !isOver && activeRole === yourRole;
  const oppActive = !isOver && activeRole === oppRole;
  const { sentReaction, lastReaction, highContrast } = useContext(GameUiContext);

  return (
    <div className="space-y-2">
      <div
        className={`relative rounded-[12px] px-3.5 py-2.5 flex items-center justify-between border transition-colors duration-150 ${
          youActive
            ? 'bg-[#102320]/75 border-[#32E6C5]'
            : 'bg-[#101413] border-[#222A28]'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {highContrast ? (
              <span className="text-[11px] font-black text-[#32E6C5] shrink-0" aria-hidden="true">◆</span>
            ) : (
              <span className="w-2 h-2 rounded-full bg-[#32E6C5] shrink-0" aria-hidden="true" />
            )}
            <span className="text-xs font-semibold text-[#F3F6F5] truncate">You</span>
            {sentReaction && (
              <span className="animate-modal-card-in px-2 py-0.5 rounded-full bg-[#32E6C5] text-[#0B1210] text-[10px] font-extrabold leading-tight">
                {sentReaction}
              </span>
            )}
          </div>
          {yourSub && <div className="text-[11px] text-[#8C9895] mt-0.5 pl-4">{yourSub}</div>}
        </div>
        <span className="text-base font-bold text-[#32E6C5] tabular-nums">
          <OdometerNumber value={yourStat} />
        </span>
      </div>

      <div
        className={`relative rounded-[12px] px-3.5 py-2.5 flex items-center justify-between border transition-colors duration-150 ${
          oppActive
            ? 'bg-[#102320]/75 border-[#32E6C5]'
            : 'bg-[#101413] border-[#222A28]'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {highContrast ? (
              <span className="text-[11px] font-black text-[#E8A838] shrink-0" aria-hidden="true">▲</span>
            ) : (
              <span className="w-2 h-2 rounded-full bg-[#E8A838] shrink-0" aria-hidden="true" />
            )}
            <span className="text-xs font-semibold text-[#F3F6F5] truncate">{opponentName}</span>
            {oppActive && !lastReaction && (
              <span className="text-[10px] font-semibold text-[#E8A838] animate-pulse">
                thinking…
              </span>
            )}
            {lastReaction && (
              <span className="animate-modal-card-in px-2 py-0.5 rounded-full bg-[#E8A838] text-[#0B1210] text-[10px] font-extrabold leading-tight uppercase">
                {lastReaction}
              </span>
            )}
          </div>
          {oppSub && <div className="text-[11px] text-[#8C9895] mt-0.5 pl-4">{oppSub}</div>}
        </div>
        <span className="text-base font-bold text-[#E8A838] tabular-nums">
          <OdometerNumber value={oppStat} />
        </span>
      </div>
    </div>
  );
}
