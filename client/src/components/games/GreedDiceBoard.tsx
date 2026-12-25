import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlayerRole } from '@tworivals/shared';
import { Dices, Sparkles } from 'lucide-react';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { sound } from '../../lib/sound';
import { OdometerNumber } from '../MotionPrimitives';
import { ArenaResultCard, GameTwoColShell, SidebarPlayerRows } from './GameShell';

interface GreedDicePublicState {
  scores: { A: number; B: number };
  turnPoints: number;
  lastRoll: number | null;
  busted?: boolean;
  turn: PlayerRole;
  round?: number;
  turnsInRound?: 0 | 1;
  bustNumber?: number;
  lastEvent?: { player: PlayerRole; type: 'roll' | 'bank' | 'bust'; value: number } | null;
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
      className={`relative w-32 h-32 sm:w-36 sm:h-36 rounded-[20px] p-5 flex items-center justify-center transition-all duration-150 select-none ${
        rolling ? 'animate-dice-tumble' : ''
      } ${
        isBust
          ? 'bg-[#251312] border-2 border-[#F26457]'
          : 'bg-[#E8ECEB] border border-[#252D2B]'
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
                className={`w-4.5 h-4.5 sm:w-5 sm:h-5 rounded-full ${
                  active ? (isBust ? 'bg-[#F26457]' : 'bg-[#0D1110]') : 'opacity-0'
                }`}
              />
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-1.5 text-[#0D1110]/70">
          <Dices className="w-9 h-9" aria-hidden="true" />
          <span className="text-[11px] font-black uppercase tracking-widest">Roll</span>
        </div>
      )}
    </div>
  );
}

export function GreedDiceBoard({
  state,
  yourRole,
  opponentName = 'AtlasBot',
  onLeave,
  onRevealComplete,
  onMove,
}: {
  state: GreedDicePublicState;
  yourRole: PlayerRole;
  opponentName?: string;
  onLeave?: () => void;
  onRevealComplete?: () => void;
  onMove: (m: { action: 'roll' | 'bank' | 'restart' }) => void;
}) {
  const opp: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const myScore = state.scores[yourRole];
  const oppScore = state.scores[opp];

  const [reviewingBoard, setReviewingBoard] = useState(false);

  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    return {
      winner: state.winner,
      reason: `Reached 50 points (${state.scores[state.winner]} pts)`,
    };
  }, [state.winner, state.scores]);

  const { isRevealing, isResult, skip } = useRevealThenResult(
    winInfo,
    2000,
    { onResult: onRevealComplete },
  );

  useEffect(() => {
    if (!state.winner) setReviewingBoard(false);
  }, [state.winner]);

  const isMyTurn = state.turn === yourRole && !state.winner && !isRevealing;
  const isBust = Boolean(state.busted);
  const round = state.round ?? 1;
  const bustNumber = state.bustNumber ?? ((round - 1) % 6) + 1;

  const [isRolling, setIsRolling] = useState(false);
  const [recentBanked, setRecentBanked] = useState<number | null>(null);
  const [turnRolls, setTurnRolls] = useState<number[]>([]);
  const [rulePopupRound, setRulePopupRound] = useState<number | null>(null);

  const prevTurnPointsRef = useRef(state.turnPoints);
  const prevScoreRef = useRef(myScore);
  const prevTurnRef = useRef(state.turn);
  const prevRoundRef = useRef<number | null>(null);

  useEffect(() => {
    if (prevRoundRef.current === null) {
      prevRoundRef.current = round;
      return;
    }
    if (round !== prevRoundRef.current && !state.winner) {
      prevRoundRef.current = round;
      setRulePopupRound(round);
    }
  }, [round, state.winner]);

  useEffect(() => {
    if (rulePopupRound === null) return;
    const t = setTimeout(() => setRulePopupRound(null), 6500);
    return () => clearTimeout(t);
  }, [rulePopupRound]);

  useEffect(() => {
    if (state.turn !== prevTurnRef.current) {
      setTurnRolls([]);
      prevTurnRef.current = state.turn;
    }
  }, [state.turn]);

  useEffect(() => {
    if (state.turnPoints > prevTurnPointsRef.current && state.lastRoll) {
      const gained = state.turnPoints - prevTurnPointsRef.current;
      setTurnRolls((prev) => [...prev, gained]);
    } else if (state.turnPoints === 0) {
      setTurnRolls([]);
    }
    prevTurnPointsRef.current = state.turnPoints;
  }, [state.turnPoints, state.lastRoll]);

  useEffect(() => {
    if (myScore > prevScoreRef.current) {
      const banked = myScore - prevScoreRef.current;
      setRecentBanked(banked);
      const t = setTimeout(() => setRecentBanked(null), 1600);
      prevScoreRef.current = myScore;
      return () => clearTimeout(t);
    }
    prevScoreRef.current = myScore;
  }, [myScore]);

  useEffect(() => {
    if (!isRolling) return;
    const t = setTimeout(() => setIsRolling(false), 320);
    return () => clearTimeout(t);
  }, [isRolling]);

  const handleRoll = useCallback(() => {
    if (!isMyTurn) return;
    setIsRolling(true);
    sound.flip();
    onMove({ action: 'roll' });
  }, [isMyTurn, onMove]);

  useEffect(() => {
    if (!isMyTurn || rulePopupRound !== null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'r' || e.key === 'R' || e.key === ' ') {
        e.preventDefault();
        handleRoll();
      } else if ((e.key === 'b' || e.key === 'B') && state.turnPoints > 0) {
        e.preventDefault();
        sound.matchChime();
        onMove({ action: 'bank' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMyTurn, rulePopupRound, state.turnPoints, handleRoll, onMove]);

  const myPct = Math.min(100, (myScore / 50) * 100);
  const oppPct = Math.min(100, (oppScore / 50) * 100);

  const lastActorName =
    state.lastEvent?.player === yourRole ? 'You' : opponentName;
  const lastEventText = state.lastEvent
    ? state.lastEvent.type === 'bust'
      ? `${lastActorName} busted rolling ${state.lastEvent.value}`
      : state.lastEvent.type === 'bank'
        ? `${lastActorName} banked +${state.lastEvent.value}`
        : `${lastActorName} rolled ${state.lastEvent.value}`
    : null;

  const statusTitle = state.winner
    ? state.winner === yourRole
      ? 'Reached 50!'
      : `${opponentName} reached 50`
    : isBust
      ? `Bust! Rolled ${state.lastRoll}`
      : recentBanked !== null
        ? `Banked +${recentBanked}!`
        : isMyTurn
          ? 'Your turn'
          : `${opponentName} is thinking…`;

  const statusDetail = state.winner
    ? winInfo?.reason
    : `Round ${round} · Rolling ${bustNumber} busts${lastEventText ? ` · ${lastEventText}` : ''}`;

  const boardContent = (
    <div className="w-full max-w-[min(94vw,28rem)] mx-auto flex flex-col items-center gap-5">
      {/* 1–6 Outcome Chips */}
      <div className="flex items-center gap-1.5" aria-label="Dice outcome guide for current round">
        {[1, 2, 3, 4, 5, 6].map((n) => {
          const isDanger = n === bustNumber;
          return (
            <div
              key={n}
              className={`w-9 h-10 rounded-[10px] flex flex-col items-center justify-center leading-none gap-0.5 border ${
                isDanger
                  ? 'bg-[#251312] border-[#F26457] text-[#F26457]'
                  : 'bg-[#101413] border-[#222A28] text-[#F3F6F5]'
              }`}
            >
              <span className="text-xs font-bold tabular-nums">{n}</span>
              <span className={`text-[9px] font-bold uppercase ${isDanger ? 'text-[#F26457]' : 'text-[#8C9895]'}`}>
                {isDanger ? 'BUST' : `+${n}`}
              </span>
            </div>
          );
        })}
      </div>

      {/* Die + At Risk Pot */}
      <div className="flex items-center justify-center gap-8 sm:gap-10 py-1">
        <DiceFace value={state.lastRoll} rolling={isRolling} isBust={isBust} />

        <div className="flex flex-col items-center min-w-[110px]">
          <span className="text-xs font-medium text-[#8C9895]">At risk</span>
          <span className="text-5xl font-extrabold text-[#32E6C5] tabular-nums leading-none my-2">
            <OdometerNumber value={state.turnPoints} />
          </span>
          <div className="flex flex-wrap items-center justify-center gap-1 min-h-[22px]">
            {turnRolls.map((pts, idx) => (
              <span
                key={idx}
                className="px-2 py-0.5 rounded bg-[#101413] border border-[#222A28] text-[#8C9895] text-xs font-mono font-bold"
              >
                +{pts}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="w-full grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={!isMyTurn}
          onClick={handleRoll}
          className="min-h-[52px] py-3 px-4 rounded-[12px] bg-[#32E6C5] hover:bg-[#49ebd0] disabled:opacity-40 text-[#0B1210] flex flex-col items-center justify-center transition-colors duration-150 cursor-pointer disabled:cursor-default"
        >
          <span className="text-sm font-extrabold">Roll Die</span>
          <span className="text-[11px] font-semibold text-[#0B1210]/75">17% bust risk</span>
        </button>

        <button
          type="button"
          disabled={!isMyTurn || state.turnPoints === 0}
          onClick={() => onMove({ action: 'bank' })}
          className="min-h-[52px] py-3 px-4 rounded-[12px] bg-[#101413] hover:bg-[#19201E] border border-[#252D2B] disabled:opacity-40 text-[#F3F6F5] flex flex-col items-center justify-center transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed"
        >
          <span className="text-sm font-bold tabular-nums">Bank +{state.turnPoints}</span>
          <span className="text-[11px] text-[#8C9895] tabular-nums">
            {myScore} → {myScore + state.turnPoints}
          </span>
        </button>
      </div>
      {isMyTurn && state.turnPoints === 0 && !state.winner && (
        <p className="text-[11px] text-[#8C9895] text-center -mt-2">
          Roll safely (avoid bust {bustNumber}) to unlock Bank.
        </p>
      )}

      {/* Round Bust Number Pop-up */}
      {rulePopupRound !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="round-rule-title"
          onClick={() => setRulePopupRound(null)}
          className="animate-modal-fade-in fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-5 cursor-pointer"
        >
          <div className="animate-rule-pop-in max-w-sm w-full rounded-[20px] bg-[#141918] border border-[#E8A838] p-6 text-center space-y-4">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8A838] text-[#0B1210] text-[11px] font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Round {rulePopupRound}
            </div>
            <div>
              <h3 id="round-rule-title" className="text-2xl font-extrabold text-[#F3F6F5]">
                Rolling {bustNumber} Busts
              </h3>
              <p className="text-xs text-[#F26457] mt-1 font-semibold">
                Avoid rolling a {bustNumber} this round!
              </p>
            </div>
            <div className="h-1 w-full rounded-full bg-[#101413] overflow-hidden">
              <div className="h-full bg-[#E8A838] animate-rule-bar-shrink" />
            </div>
            <p className="text-[11px] text-[#8C9895]">Tap anywhere to continue</p>
          </div>
        </div>
      )}
    </div>
  );

  const sidebarContent =
    isResult && winInfo && !reviewingBoard ? (
      <ArenaResultCard
        headline={state.winner === yourRole ? 'You Win!' : 'You Lose'}
        outcome={state.winner === yourRole ? 'win' : 'loss'}
        subtitle={winInfo.reason}
        statLabel="Rounds played"
        statValue={`Round ${round}`}
        yourValue={`${myScore} / 50`}
        oppValue={`${oppScore} / 50`}
        opponentName={opponentName}
        canRematch={opponentName === 'AtlasBot'}
        onRematch={() => onMove({ action: 'restart' })}
        onReview={() => setReviewingBoard(true)}
        onNewGame={onLeave}
      />
    ) : (
      <>
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#8C9895]">
          Race to 50
        </h3>

        <SidebarPlayerRows
          activeRole={state.turn}
          yourRole={yourRole}
          opponentName={opponentName}
          yourStat={`${myScore}/50`}
          oppStat={`${oppScore}/50`}
          yourSub={`${Math.max(0, 50 - myScore)} pts to win`}
          oppSub={`${Math.max(0, 50 - oppScore)} pts to win`}
          isOver={Boolean(state.winner)}
        />

        <div className="rounded-[12px] bg-[#101413] border border-[#222A28] p-3 space-y-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-[#8C9895]">
              <span>You</span>
              <span className="tabular-nums text-[#32E6C5]">{Math.round(myPct)}%</span>
            </div>
            <div className="h-2 rounded-full bg-[#141918] overflow-hidden">
              <div className="h-full bg-[#32E6C5] transition-all duration-300" style={{ width: `${myPct}%` }} />
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-[#8C9895]">
              <span>{opponentName}</span>
              <span className="tabular-nums text-[#E8A838]">{Math.round(oppPct)}%</span>
            </div>
            <div className="h-2 rounded-full bg-[#141918] overflow-hidden">
              <div className="h-full bg-[#E8A838] transition-all duration-300" style={{ width: `${oppPct}%` }} />
            </div>
          </div>
        </div>

        {reviewingBoard && state.winner && (
          <button
            type="button"
            onClick={() => setReviewingBoard(false)}
            className="w-full h-10 rounded-[10px] bg-[#32E6C5] text-[#0B1210] text-xs font-bold cursor-pointer"
          >
            View Result
          </button>
        )}
      </>
    );

  return (
    <GameTwoColShell
      statusTitle={statusTitle}
      statusDetail={statusDetail}
      statusDanger={isBust || Boolean(state.winner && state.winner !== yourRole)}
      canSkip={isRevealing}
      onSkip={skip}
      boardContent={boardContent}
      sidebarContent={sidebarContent}
      onBoardClick={isRevealing ? skip : undefined}
    />
  );
}
