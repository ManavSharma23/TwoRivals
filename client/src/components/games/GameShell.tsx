import { createContext, useContext, useState, type ReactNode } from 'react';
import { PlayerRole } from '@tworivals/shared';
import { Check, Share2 } from 'lucide-react';

interface GameUiContextValue {
  sentReaction?: string | null;
  lastReaction?: string | null;
  highContrast?: boolean;
  shareText?: string;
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
  children,
}: {
  sentReaction?: string | null;
  lastReaction?: string | null;
  highContrast?: boolean;
  shareText?: string;
  children: ReactNode;
}) {
  return (
    <GameUiContext.Provider value={{ sentReaction, lastReaction, highContrast, shareText }}>
      {children}
    </GameUiContext.Provider>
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
  const { shareText: ctxShareText } = useContext(GameUiContext);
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
        {canRematch && onRematch && (
          <button
            type="button"
            onClick={onRematch}
            className="w-full h-11 rounded-[12px] bg-[#32E6C5] hover:bg-[#49ebd0] text-[#0B1210] font-bold text-sm transition-colors duration-150 cursor-pointer"
          >
            {rematchLabel}
          </button>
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
        <span className="text-base font-bold text-[#32E6C5] tabular-nums">{yourStat}</span>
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
        <span className="text-base font-bold text-[#E8A838] tabular-nums">{oppStat}</span>
      </div>
    </div>
  );
}
