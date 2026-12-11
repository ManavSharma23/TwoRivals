import { useEffect, useRef, useState } from 'react';
import { PlayerRole } from '@tworivals/shared';
import { Dices, Vault, Flame, Trophy, AlertTriangle } from 'lucide-react';

interface GreedDicePublicState {
  scores: { A: number; B: number };
  turnPoints: number;
  lastRoll: number | null;
  turn: PlayerRole;
  winner?: PlayerRole | null;
}

const PIP_POSITIONS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function DiceFace({
  value,
  rolling,
  isBust,
}: {
  value: number | null;
  rolling: boolean;
  isBust: boolean;
}) {
  const pips = value ? PIP_POSITIONS[value] ?? [] : [];

  return (
    <div
      className={`relative w-28 h-28 sm:w-32 sm:h-32 rounded-3xl p-4 flex items-center justify-center transition-all duration-200 select-none ${
        rolling ? 'animate-dice-tumble' : ''
      } ${
        isBust
          ? 'bg-gradient-to-br from-coral-950 via-navy-900 to-navy-950 border-2 border-coral-400 shadow-[0_12px_32px_-8px_rgba(255,94,77,0.6),inset_0_2px_6px_rgba(255,155,140,0.2)]'
          : value
          ? 'bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 border-2 border-amber-200 shadow-[0_14px_34px_-8px_rgba(245,158,11,0.55),inset_0_2px_4px_rgba(255,255,255,0.65),inset_0_-4px_8px_rgba(146,64,14,0.35)]'
          : 'bg-gradient-to-br from-navy-800 via-navy-900 to-navy-950 border-2 border-amber-400/40 shadow-[0_10px_28px_-10px_rgba(245,158,11,0.25),inset_0_2px_6px_rgba(255,255,255,0.08)]'
      }`}
      aria-label={value ? `Rolled ${value}` : 'Dice ready to roll'}
    >
      {value ? (
        <div className="grid grid-cols-3 grid-rows-3 gap-1.5 w-full h-full place-items-center">
          {Array.from({ length: 9 }).map((_, idx) => {
            const active = pips.includes(idx);
            return (
              <span
                key={idx}
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full transition-transform ${
                  active
                    ? isBust
                      ? 'bg-coral-400 shadow-[0_0_10px_rgba(255,94,77,0.9)] scale-100'
                      : 'bg-navy-950 shadow-[inset_0_2px_3px_rgba(0,0,0,0.65),0_1px_0_rgba(255,255,255,0.35)] scale-100'
                    : 'scale-0 opacity-0'
                }`}
              />
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-1 text-amber-300/80">
          <Dices className="w-9 h-9" aria-hidden="true" />
          <span className="text-[10px] font-bold uppercase tracking-widest text-amber-200/70">
            Ready
          </span>
        </div>
      )}
    </div>
  );
}

export function GreedDiceBoard({
  state,
  yourRole,
  opponentName = 'Opponent',
  onMove,
}: {
  state: GreedDicePublicState;
  yourRole: PlayerRole;
  opponentName?: string;
  onMove: (m: { action: 'roll' | 'bank' }) => void;
}) {
  const opp: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const myScore = state.scores[yourRole];
  const oppScore = state.scores[opp];
  const isMyTurn = state.turn === yourRole && !state.winner;
  const isBust = state.lastRoll === 1;

  const [isRolling, setIsRolling] = useState(false);
  const [recentBanked, setRecentBanked] = useState<number | null>(null);
  const prevStateRef = useRef<GreedDicePublicState>(state);

  useEffect(() => {
    const prev = prevStateRef.current;

    if (state.lastRoll !== null && state.lastRoll !== prev.lastRoll) {
      setIsRolling(true);
      setRecentBanked(null);
      const t = setTimeout(() => setIsRolling(false), 380);
      prevStateRef.current = state;
      return () => clearTimeout(t);
    }

    // Detect a bank transition: turnPoints cleared and lastRoll reset to null
    if (prev.turnPoints > 0 && state.turnPoints === 0 && state.lastRoll === null) {
      setRecentBanked(prev.turnPoints);
      const t = setTimeout(() => setRecentBanked(null), 1800);
      prevStateRef.current = state;
      return () => clearTimeout(t);
    }

    prevStateRef.current = state;
  }, [state]);

  const handleRoll = () => {
    setIsRolling(true);
    onMove({ action: 'roll' });
  };

  const myPct = Math.min(100, Math.round((myScore / 50) * 100));
  const oppPct = Math.min(100, Math.round((oppScore / 50) * 100));
  const riskPct = Math.min(100, Math.round((state.turnPoints / 25) * 100));
  const highRisk = state.turnPoints >= 15;

  let statusText = isMyTurn
    ? state.turnPoints === 0
      ? 'Your turn — roll the die to build your pot.'
      : `Your turn — roll again or bank +${state.turnPoints} pts.`
    : `${opponentName}'s turn — watching the table...`;

  if (state.winner) {
    statusText =
      state.winner === yourRole
        ? `Victory! You reached ${myScore} points first.`
        : `${opponentName} wins with ${oppScore} points.`;
  } else if (isBust) {
    statusText = 'BUST! Rolled a 1 — turn pot lost.';
  } else if (recentBanked !== null) {
    statusText = `Banked +${recentBanked} points safely!`;
  } else if (state.lastRoll && state.lastRoll > 1) {
    statusText = `Rolled ${state.lastRoll}! +${state.lastRoll} added to the pot.`;
  }

  return (
    <div
      className="relative rounded-2xl border border-navy-700/80 bg-navy-950/95 p-4 sm:p-6 overflow-hidden space-y-5"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 45%, rgba(245, 158, 11, 0.08), transparent 58%), radial-gradient(circle at 15% 20%, rgba(59, 130, 246, 0.1), transparent 45%), radial-gradient(circle at 85% 80%, rgba(255, 94, 77, 0.09), transparent 45%)',
      }}
    >
      {/* Low-contrast tabletop ring */}
      <div
        className="pointer-events-none absolute inset-3 rounded-xl border border-navy-700/30"
        aria-hidden="true"
      />

      {/* Scoreboard & Goal Header */}
      <div className="relative grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch">
        {/* Player (Blue) Panel */}
        <div
          className={`rounded-xl p-3 border transition ${
            isMyTurn
              ? 'bg-blue-950/50 border-blue-400/70 shadow-[0_0_20px_-6px_rgba(59,130,246,0.45)]'
              : 'bg-navy-900/70 border-navy-800'
          }`}
        >
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-bold text-blue-300 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-400" aria-hidden="true" />
              You
            </span>
            {isMyTurn && (
              <span className="px-2 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/40 text-[10px] font-bold uppercase tracking-wider text-blue-200">
                Your Turn
              </span>
            )}
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black font-mono text-white tabular-nums">{myScore}</span>
            <span className="text-[11px] font-mono text-navy-300">/ 50</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-navy-950 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 to-blue-300 transition-all duration-300"
              style={{ width: `${myPct}%` }}
            />
          </div>
        </div>

        {/* Center Goal Badge */}
        <div className="rounded-xl bg-navy-900/60 border border-amber-500/25 p-3 flex flex-col items-center justify-center text-center">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-amber-300">
            <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
            Goal
          </span>
          <div className="text-lg font-black text-white mt-0.5">First to 50</div>
          <div className="text-[11px] text-navy-300 mt-0.5">Roll 1 = Bust</div>
        </div>

        {/* Opponent (Coral) Panel */}
        <div
          className={`rounded-xl p-3 border transition ${
            !isMyTurn && !state.winner
              ? 'bg-coral-950/45 border-coral-400/70 shadow-[0_0_20px_-6px_rgba(255,94,77,0.4)]'
              : 'bg-navy-900/70 border-navy-800'
          }`}
        >
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-bold text-coral-300 flex items-center gap-1.5 truncate">
              <span className="w-2 h-2 rounded-full bg-coral-400 shrink-0" aria-hidden="true" />
              <span className="truncate">{opponentName}</span>
            </span>
            {!isMyTurn && !state.winner && (
              <span className="px-2 py-0.5 rounded-full bg-coral-500/20 border border-coral-400/40 text-[10px] font-bold uppercase tracking-wider text-coral-200 shrink-0">
                Rolling
              </span>
            )}
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black font-mono text-white tabular-nums">{oppScore}</span>
            <span className="text-[11px] font-mono text-navy-300">/ 50</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-navy-950 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-coral-600 to-coral-400 transition-all duration-300"
              style={{ width: `${oppPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Tabletop Centerpiece: Dice + Status */}
      <div className="relative flex flex-col items-center justify-center py-3 gap-4">
        <div className="relative flex items-center justify-center">
          {/* Subtle radial halo behind die */}
          <div
            className={`absolute w-40 h-40 rounded-full blur-2xl opacity-35 transition-colors ${
              isBust ? 'bg-coral-500' : 'bg-amber-500'
            }`}
            aria-hidden="true"
          />
          <DiceFace value={state.lastRoll} rolling={isRolling} isBust={isBust} />
        </div>

        {/* Live State Pill */}
        <div
          role="status"
          aria-live="polite"
          className={`px-4 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1.5 text-center ${
            state.winner
              ? state.winner === yourRole
                ? 'bg-blue-500/20 border-blue-400/50 text-blue-200'
                : 'bg-coral-500/20 border-coral-400/50 text-coral-200'
              : isBust
              ? 'bg-coral-950/80 border-coral-500/60 text-coral-200'
              : recentBanked !== null
              ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
              : 'bg-navy-900/90 border-navy-700 text-navy-100'
          }`}
        >
          {isBust && <AlertTriangle className="w-3.5 h-3.5 text-coral-400 shrink-0" aria-hidden="true" />}
          <span>{statusText}</span>
        </div>
      </div>

      {/* Risk Meter */}
      <div className="relative max-w-md mx-auto w-full bg-navy-900/80 border border-navy-700/80 rounded-xl p-3.5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-navy-200 flex items-center gap-1.5">
            <Flame
              className={`w-4 h-4 ${
                highRisk ? 'text-coral-400' : state.turnPoints > 0 ? 'text-amber-400' : 'text-navy-400'
              }`}
              aria-hidden="true"
            />
            Turn Pot at Risk
          </span>
          <span className="font-mono font-black text-base text-amber-300 tabular-nums">
            +{state.turnPoints} pts
          </span>
        </div>
        <div
          className="h-2.5 w-full rounded-full bg-navy-950 border border-navy-800 overflow-hidden"
          role="progressbar"
          aria-valuenow={state.turnPoints}
          aria-valuemin={0}
          aria-valuemax={25}
          aria-label="Turn points at risk"
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              highRisk
                ? 'bg-gradient-to-r from-amber-400 via-coral-500 to-coral-400'
                : 'bg-gradient-to-r from-amber-500 to-amber-300'
            }`}
            style={{ width: `${riskPct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] text-navy-300">
          <span>Safe if banked</span>
          <span className={highRisk ? 'text-coral-300 font-semibold' : ''}>
            {highRisk ? 'High risk — consider banking!' : 'Roll 2–6 adds to pot'}
          </span>
        </div>
      </div>

      {/* Distinct Roll vs Bank Controls */}
      <div className="relative flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 max-w-md mx-auto w-full pt-1">
        <button
          type="button"
          disabled={!isMyTurn}
          onClick={handleRoll}
          className="flex-1 py-3 px-5 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 disabled:hover:from-amber-400 disabled:hover:to-amber-500 border-2 border-amber-200/80 text-navy-950 font-black text-sm flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(245,158,11,0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-950 transition active:scale-[0.98]"
        >
          <Dices className="w-4 h-4" aria-hidden="true" />
          Roll Dice
        </button>

        <button
          type="button"
          disabled={!isMyTurn || state.turnPoints === 0}
          onClick={() => onMove({ action: 'bank' })}
          className="flex-1 py-3 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:hover:bg-blue-600 border-2 border-blue-400/70 text-white font-black text-sm flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(59,130,246,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-950 transition active:scale-[0.98]"
        >
          <Vault className="w-4 h-4" aria-hidden="true" />
          Bank {state.turnPoints > 0 ? `+${state.turnPoints}` : 'Points'}
        </button>
      </div>
    </div>
  );
}
