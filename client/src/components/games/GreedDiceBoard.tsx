import { useEffect, useMemo, useRef, useState } from 'react';
import { PlayerRole } from '@tworivals/shared';
import { Dices, Sparkles } from 'lucide-react';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';

interface GreedDicePublicState {
  scores: { A: number; B: number };
  turnPoints: number;
  lastRoll: number | null;
  busted?: boolean;
  turn: PlayerRole;
  round?: number;
  turnsInRound?: 0 | 1;
  bustNumber?: number;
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
      className={`relative w-36 h-36 sm:w-40 sm:h-40 rounded-3xl p-5 flex items-center justify-center transition-all duration-200 select-none ${rolling ? 'animate-dice-tumble' : ''
        } ${isBust
          ? 'bg-[#2C1817] border-2 border-[#F4846B] shadow-[0_8px_0_#7F2E24]'
          : 'bg-[#F4F0E6] shadow-[0_8px_0_#C8C2B4]'
        }`}
      aria-label={value ? `Rolled ${value}` : 'Dice ready to roll'}
    >
      {value ? (
        <div className="grid grid-cols-3 grid-rows-3 gap-2 w-full h-full place-items-center">
          {Array.from({ length: 9 }).map((_, idx) => {
            const active = pips.includes(idx);
            return (
              <span
                key={idx}
                className={`w-5 h-5 sm:w-5.5 sm:h-5.5 rounded-full ${active ? (isBust ? 'bg-[#F4846B]' : 'bg-[#132621]') : 'opacity-0'
                  }`}
              />
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-1.5 text-[#132621]/70">
          <Dices className="w-10 h-10" aria-hidden="true" />
          <span className="text-[11px] font-black uppercase tracking-widest">Roll</span>
        </div>
      )}
    </div>
  );
}

export function GreedDiceBoard({
  state,
  yourRole,
  opponentName = 'Opponent',
  onRevealComplete,
  onMove,
}: {
  state: GreedDicePublicState;
  yourRole: PlayerRole;
  opponentName?: string;
  onRevealComplete?: () => void;
  onMove: (m: { action: 'roll' | 'bank' }) => void;
}) {
  const opp: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const myScore = state.scores[yourRole];
  const oppScore = state.scores[opp];
  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    return {
      winner: state.winner,
      reason: `Reached 50 points (${state.scores[state.winner]} pts)`,
    };
  }, [state.winner, state.scores]);

  const { isRevealing, skip } = useRevealThenResult(
    winInfo,
    2000,
    { onResult: onRevealComplete },
  );

  const isMyTurn = state.turn === yourRole && !state.winner && !isRevealing;
  const isBust = Boolean(state.busted);
  const round = state.round ?? 1;
  const bustNumber = state.bustNumber ?? ((round - 1) % 6) + 1;

  const [isRolling, setIsRolling] = useState(false);
  const [recentBanked, setRecentBanked] = useState<number | null>(null);
  const [turnRolls, setTurnRolls] = useState<number[]>([]);
  const [rulePopupRound, setRulePopupRound] = useState<number | null>(
    !state.winner && round === 1 && state.lastRoll === null && state.turnPoints === 0 ? 1 : null
  );
  const prevStateRef = useRef<GreedDicePublicState>(state);
  const prevRoundRef = useRef<number>(round);

  useEffect(() => {
    if (!state.winner && round !== prevRoundRef.current) {
      prevRoundRef.current = round;
      setRulePopupRound(round);
    }
  }, [round, state.winner]);

  useEffect(() => {
    if (rulePopupRound === null) return;
    const timer = setTimeout(() => setRulePopupRound(null), 6500);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        setRulePopupRound(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [rulePopupRound]);

  useEffect(() => {
    const prev = prevStateRef.current;

    if (state.turn !== prev.turn || state.turnPoints === 0) {
      if (state.turnPoints === 0) {
        setTurnRolls([]);
      }
    }

    if (
      state.lastRoll !== null &&
      (state.lastRoll !== prev.lastRoll ||
        state.turnPoints !== prev.turnPoints ||
        state.busted !== prev.busted)
    ) {
      setIsRolling(true);
      setRecentBanked(null);
      if (!state.busted && state.turnPoints > 0) {
        const added = state.turnPoints - (prev.turn === state.turn ? prev.turnPoints : 0);
        if (added > 0) {
          setTurnRolls((r) => [...r, added]);
        }
      }
      const t = setTimeout(() => setIsRolling(false), 380);
      prevStateRef.current = state;
      return () => clearTimeout(t);
    }

    if (prev.turnPoints > 0 && state.turnPoints === 0 && state.lastRoll === null && !state.busted) {
      setRecentBanked(prev.turnPoints);
      setTurnRolls([]);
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

  const myPct = Math.min(100, (myScore / 50) * 100);
  const myPotPct = isMyTurn ? Math.min(100 - myPct, (state.turnPoints / 50) * 100) : 0;
  const oppPct = Math.min(100, (oppScore / 50) * 100);
  const oppPotPct =
    !isMyTurn && !state.winner ? Math.min(100 - oppPct, (state.turnPoints / 50) * 100) : 0;

  let statusText = isMyTurn
    ? state.turnPoints === 0
      ? 'Your turn — roll the die!'
      : `Safe! You rolled ${state.lastRoll}. Push your luck?`
    : `${opponentName}'s turn...`;

  if (state.winner) {
    statusText =
      state.winner === yourRole
        ? `You win with ${myScore} points!`
        : `${opponentName} wins with ${oppScore} points.`;
  } else if (isBust) {
    statusText = `Bust! Rolled ${state.lastRoll} — turn lost.`;
  } else if (recentBanked !== null) {
    statusText = `Banked +${recentBanked} points!`;
  }

  return (
    <div className="flex flex-col items-center gap-6">
      {/* Scoreboard Card */}
      <div className="w-full rounded-2xl bg-[#132621] p-4 sm:p-5 space-y-4">
        {/* You */}
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <div className="text-sm">
              <span className="font-bold text-[#60A5FA]">You</span>
              <span className="text-[#8AA39B] text-xs ml-1.5">
                · {isMyTurn ? 'your turn' : `${Math.max(0, 50 - myScore)} to go`}
              </span>
            </div>
            <div className="tabular-nums">
              <span className="text-xl font-black text-white">{myScore}</span>
              <span className="text-xs font-semibold text-[#8AA39B] ml-1">/ 50</span>
            </div>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#0B1714] overflow-hidden flex">
            <div
              className="h-full bg-[#60A5FA] transition-all duration-300"
              style={{ width: `${myPct}%` }}
            />
            {myPotPct > 0 && (
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${myPotPct}%`,
                  backgroundImage:
                    'repeating-linear-gradient(-45deg, #F5B82E, #F5B82E 4px, #3F3418 4px, #3F3418 8px)',
                }}
              />
            )}
          </div>
        </div>

        {/* Opponent */}
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <div className="text-sm">
              <span className="font-bold text-[#F4846B]">{opponentName}</span>
              <span className="text-[#8AA39B] text-xs ml-1.5">
                · {!isMyTurn && !state.winner ? 'rolling' : `${Math.max(0, 50 - oppScore)} to go`}
              </span>
            </div>
            <div className="tabular-nums">
              <span className="text-xl font-black text-white">{oppScore}</span>
              <span className="text-xs font-semibold text-[#8AA39B] ml-1">/ 50</span>
            </div>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#0B1714] overflow-hidden flex">
            <div
              className="h-full bg-[#F4846B] transition-all duration-300"
              style={{ width: `${oppPct}%` }}
            />
            {oppPotPct > 0 && (
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${oppPotPct}%`,
                  backgroundImage:
                    'repeating-linear-gradient(-45deg, #F5B82E, #F5B82E 4px, #3F3418 4px, #3F3418 8px)',
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Round Bust Number & 1–6 Chips */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <p className="text-xs sm:text-sm">
          <span className="font-bold text-[#F4846B]">Round {round}:</span>{' '}
          <span className="font-semibold text-white">Rolling {bustNumber} busts</span>
        </p>

        <div className="flex items-center gap-1.5" aria-label="Dice outcome guide for current round">
          {[1, 2, 3, 4, 5, 6].map((n) => {
            const isDanger = n === bustNumber;
            return (
              <div
                key={n}
                className={`w-8 h-9 rounded-lg flex flex-col items-center justify-center leading-none gap-0.5 ${isDanger
                    ? 'bg-[#F4846B] text-[#0D1916]'
                    : 'bg-[#172B25] border border-white/10 text-white'
                  }`}
              >
                <span className="text-xs font-black">{n}</span>
                <span
                  className={`text-[9px] font-bold uppercase ${isDanger ? 'text-[#0D1916]/85' : 'text-[#8AA39B]'
                    }`}
                >
                  {isDanger ? 'BUST' : `+${n}`}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Die + At Risk Side-by-Side */}
      <div className="flex items-center justify-center gap-8 sm:gap-12 py-2">
        <DiceFace value={state.lastRoll} rolling={isRolling} isBust={isBust} />

        <div className="flex flex-col items-center min-w-[110px]">
          <span className="text-xs font-medium text-[#8AA39B]">At risk this turn</span>
          <span className="text-5xl font-black text-[#F5B82E] tabular-nums leading-none my-2">
            {state.turnPoints}
          </span>
          <div className="flex flex-wrap items-center justify-center gap-1.5 min-h-[22px]">
            {turnRolls.map((pts, idx) => (
              <span
                key={idx}
                className="px-2 py-0.5 rounded-md bg-[#172B25] text-[#8AA39B] text-xs font-bold font-mono"
              >
                +{pts}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Status Line */}
      <p role="status" aria-live="polite" className="text-sm font-bold text-white text-center">
        {statusText}
      </p>

      {/* Two Big Action Buttons */}
      <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          disabled={!isMyTurn}
          onClick={handleRoll}
          className="py-3.5 px-6 rounded-2xl bg-[#F5B82E] hover:bg-[#F7C54F] disabled:opacity-40 text-[#0D1916] flex flex-col items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B82E] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D1916] transition active:scale-[0.99]"
        >
          <span className="text-base font-black leading-tight">Roll</span>
          <span className="text-xs font-semibold text-[#0D1916]/80 mt-0.5">
            17% chance to bust
          </span>
        </button>

        <button
          type="button"
          disabled={!isMyTurn || state.turnPoints === 0}
          onClick={() => onMove({ action: 'bank' })}
          className="py-3.5 px-6 rounded-2xl bg-transparent hover:bg-white/[0.04] border-2 border-white/80 disabled:border-white/20 disabled:text-white/30 text-white flex flex-col items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D1916] transition active:scale-[0.99]"
        >
          <span className="text-base font-black leading-tight">
            Bank {state.turnPoints}
          </span>
          <span className="text-xs font-semibold text-[#8AA39B] mt-0.5">
            {myScore} → {myScore + state.turnPoints}
          </span>
        </button>
      </div>

      {isRevealing && winInfo && (
        <div
          onClick={skip}
          className="inline-flex items-center gap-3 px-4 py-2 rounded-full bg-[#132621] border border-[#F5B82E]/60 text-xs sm:text-sm font-bold text-white cursor-pointer"
        >
          <span className="text-[#F5B82E]">{winInfo.reason}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              skip();
            }}
            className="px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold"
          >
            Skip
          </button>
        </div>
      )}

      {/* Round Bust Number Pop-up */}
      {rulePopupRound !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="round-rule-title"
          onClick={() => setRulePopupRound(null)}
          className="fixed inset-0 z-50 bg-[#0D1916]/80 backdrop-blur-sm flex items-center justify-center p-5 cursor-pointer"
        >
          <div className="animate-rule-pop-in max-w-sm w-full rounded-3xl bg-[#132621] border-2 border-[#F5B82E]/80 p-6 text-center shadow-[0_24px_60px_-10px_rgba(0,0,0,0.85)] space-y-4">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5B82E] text-[#0D1916] text-[11px] font-black uppercase tracking-widest">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Round {rulePopupRound}
            </div>

            <div>
              <h3 id="round-rule-title" className="text-2xl font-black text-white">
                Rolling {bustNumber} Busts
              </h3>
              <p className="text-sm font-semibold text-[#F4846B] mt-1">
                Avoid rolling a {bustNumber} this round!
              </p>
            </div>

            <div className="flex items-center justify-center gap-1.5 pt-1">
              {[1, 2, 3, 4, 5, 6].map((n) => {
                const isDanger = n === bustNumber;
                return (
                  <div
                    key={n}
                    className={`w-9 h-10 rounded-lg flex flex-col items-center justify-center leading-none gap-0.5 ${isDanger
                        ? 'bg-[#F4846B] text-[#0D1916]'
                        : 'bg-[#172B25] border border-white/10 text-white'
                      }`}
                  >
                    <span className="text-xs font-black">{n}</span>
                    <span
                      className={`text-[9px] font-bold uppercase ${isDanger ? 'text-[#0D1916]/85' : 'text-[#8AA39B]'
                        }`}
                    >
                      {isDanger ? 'BUST' : `+${n}`}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 space-y-2">
              <div className="h-1 w-full rounded-full bg-[#0B1714] overflow-hidden">
                <div
                  key={rulePopupRound}
                  className="h-full bg-[#F5B82E] animate-rule-bar-shrink"
                />
              </div>
              <button
                type="button"
                onClick={() => setRulePopupRound(null)}
                className="text-[11px] font-semibold text-[#8AA39B] hover:text-white transition"
              >
                Tap anywhere to continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
