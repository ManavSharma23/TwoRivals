import { useEffect, useMemo, useRef, useState } from 'react';
import {
  GodCard as GodCardType,
  GodClass,
  GodTrait,
  PlayerRole,
  RELIC_CARDS,
  RelicId,
} from '@tworivals/shared';
import { Sparkles, Lock, Eye, Info, Compass, CheckCircle2, History } from 'lucide-react';
import { GodArt, RelicArt } from './CardArt';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { sound } from '../../lib/sound';
import { ArenaResultCard, GameTwoColShell, SidebarPlayerRows } from './GameShell';

interface RoundResolution {
  round: number;
  trait: GodTrait;
  originalTrait?: GodTrait;
  cards: { A: GodCardType; B: GodCardType };
  relics?: { A?: RelicId; B?: RelicId };
  baseStats?: { A: number; B: number };
  classBonus?: { A: number; B: number };
  finals: { A: number; B: number };
  winner: PlayerRole | 'draw';
  tieBreakNote?: string;
  pointsAwarded: number;
  potAfter?: number;
}

interface GodsPublicState {
  round: number;
  suddenDeath: boolean;
  trait: GodTrait;
  pot: number;
  scores: { A: number; B: number };
  myHand: GodCardType[];
  myDeckCount: number;
  myRelics: RelicId[];
  oppHandCount: number;
  oppDeckCount: number;
  oppRelicCount: number;
  myLocked: boolean;
  oppLocked: boolean;
  revealedOppCard: GodCardType | null;
  lastResolution: RoundResolution | null;
  roundLog?: RoundResolution[];
  winner?: PlayerRole | null;
}

const CLASS_ORDER: GodClass[] = ['cosmic', 'elemental', 'warrior', 'mystic'];
const CLASS_BEATS_LABEL: Record<GodClass, { beats: string; weakTo: string }> = {
  cosmic: { beats: 'Elemental (+10)', weakTo: 'Mystic (-10)' },
  elemental: { beats: 'Warrior (+10)', weakTo: 'Cosmic (-10)' },
  warrior: { beats: 'Mystic (+10)', weakTo: 'Elemental (-10)' },
  mystic: { beats: 'Cosmic (+10)', weakTo: 'Warrior (-10)' },
};

const CLASS_STYLES: Record<GodClass, { border: string; badge: string; text: string }> = {
  cosmic: { border: 'border-[#32E6C5]/40', badge: 'bg-[#102320] text-[#32E6C5]', text: 'Cosmic' },
  elemental: { border: 'border-[#E8A838]/40', badge: 'bg-[#241C0E] text-[#E8A838]', text: 'Elemental' },
  warrior: { border: 'border-[#F26457]/40', badge: 'bg-[#251312] text-[#F26457]', text: 'Warrior' },
  mystic: { border: 'border-[#252D2B]', badge: 'bg-[#101413] text-[#F3F6F5]', text: 'Mystic' },
};

function ClassCrest({ godClass }: { godClass: GodClass }) {
  return (
    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current opacity-85">
      {godClass === 'cosmic' && <circle cx="12" cy="12" r="8" />}
      {godClass === 'elemental' && <polygon points="12,3 21,20 3,20" />}
      {godClass === 'warrior' && <polygon points="12,2 20,12 12,22 4,12" />}
      {godClass === 'mystic' && <rect x="5" y="5" width="14" height="14" rx="3" />}
    </svg>
  );
}

export function GodsTrumpClashBoard({
  state,
  yourRole,
  opponentName = 'AtlasBot',
  onLeave,
  onRevealComplete,
  onMove,
}: {
  state: GodsPublicState;
  yourRole: PlayerRole;
  opponentName?: string;
  onLeave?: () => void;
  onRevealComplete?: () => void;
  onMove: (move: { cardId: string; relicId?: RelicId }) => void;
}) {
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const [selectedRelic, setSelectedRelic] = useState<RelicId | undefined>(undefined);
  const [confirmPlay, setConfirmPlay] = useState(false);
  const [inspectCard, setInspectCard] = useState<GodCardType | null>(null);
  const [showWheel, setShowWheel] = useState(false);
  const [showClashReveal, setShowClashReveal] = useState(false);
  const [reviewingBoard, setReviewingBoard] = useState(false);

  const prevResRoundRef = useRef<number | null>(null);
  const prevWinnerRef = useRef<PlayerRole | null | undefined>(state.winner);

  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const myScore = state.scores[yourRole];
  const oppScore = state.scores[oppRole];

  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    return {
      winner: state.winner,
      reason: `Won ${myScore}–${oppScore} pts${state.lastResolution ? ` · ${state.lastResolution.cards[state.winner].name}` : ''}`,
    };
  }, [state.winner, myScore, oppScore, state.lastResolution]);

  const { isRevealing, isResult, reducedMotion, skip } = useRevealThenResult(winInfo, 2200, {
    onResult: onRevealComplete,
  });

  useEffect(() => {
    if (!state.winner) setReviewingBoard(false);
  }, [state.winner]);

  useEffect(() => {
    const r = state.lastResolution;
    if (r && r.round !== prevResRoundRef.current) {
      prevResRoundRef.current = r.round;
      setShowClashReveal(true);
      if (r.winner === yourRole) sound.matchChime();
      else if (r.winner === 'draw') sound.draw();
      else sound.missSound();
      const t = window.setTimeout(() => setShowClashReveal(false), 3200);
      return () => window.clearTimeout(t);
    }
  }, [state.lastResolution, yourRole]);

  useEffect(() => {
    if (state.winner && state.winner !== prevWinnerRef.current) {
      if (state.winner === yourRole) sound.win();
      else sound.lose();
    }
    prevWinnerRef.current = state.winner;
  }, [state.winner, yourRole]);

  const selectedCardObj = state.myHand.find((c) => c.id === selectedCard) ?? null;
  const selectedRelicObj = selectedRelic ? RELIC_CARDS.find((r) => r.id === selectedRelic) ?? null : null;

  const handleLockClick = () => {
    if (!selectedCard || state.myLocked || state.winner) return;
    if (selectedRelic && !confirmPlay) {
      setConfirmPlay(true);
      return;
    }
    sound.click();
    onMove({ cardId: selectedCard, relicId: selectedRelic });
    setSelectedCard(null);
    setSelectedRelic(undefined);
    setConfirmPlay(false);
  };

  const res = state.lastResolution;
  const oppUsedRelicId = res?.relics?.[oppRole];
  const oppUsedRelic = oppUsedRelicId ? RELIC_CARDS.find((r) => r.id === oppUsedRelicId) : null;
  const roundLog = state.roundLog ?? (res ? [res] : []);

  const statusTitle = state.winner
    ? state.winner === yourRole
      ? 'Victory!'
      : `${opponentName} wins!`
    : state.myLocked
      ? `Waiting for ${opponentName}…`
      : 'Pick Deity & Relic';

  const statusDetail = state.winner
    ? winInfo?.reason
    : `${state.suddenDeath ? 'Sudden Death' : `Round ${state.round}/26`} · Trait: ${state.trait.toUpperCase()}`;

  const boardContent = (
    <div className="w-full max-w-xl space-y-4">
      {state.revealedOppCard && (
        <div className="bg-[#102320] border border-[#246E61] rounded-[12px] p-2.5 text-xs flex items-center gap-2 text-[#F3F6F5]">
          <Eye className="w-4 h-4 text-[#32E6C5] shrink-0" />
          Horus&apos;s Eye revealed: <strong>{state.revealedOppCard.name}</strong> ({state.revealedOppCard.godClass})
        </div>
      )}

      {/* Opponent Relic Notification Log */}
      {oppUsedRelic && (
        <div className="rounded-[12px] bg-[#241C0E] border border-[#E8A838]/40 px-3 py-2 text-xs text-[#E8A838] flex items-center justify-between gap-2">
          <span>
            Last Round: {opponentName} used <strong>{oppUsedRelic.name}</strong> ({oppUsedRelic.shortTag})
          </span>
          <span className="text-[10px] uppercase font-bold opacity-80">1× Used</span>
        </div>
      )}

      {/* Dramatic Round Reveal & Stat Breakdown */}
      {res && (showClashReveal || state.winner) && (
        <div className="rounded-[16px] bg-[#101413] border border-[#252D2B] p-3.5 space-y-3">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#8C9895]">
            <span>Round {res.round} Clash · {res.trait.toUpperCase()}</span>
            <span className={res.winner === yourRole ? 'text-[#32E6C5]' : res.winner === 'draw' ? 'text-[#F3F6F5]' : 'text-[#E8A838]'}>
              {res.winner === 'draw'
                ? 'Tie (+1 Pot)'
                : res.winner === yourRole
                  ? `You won +${res.pointsAwarded} pts`
                  : `${opponentName} won +${res.pointsAwarded} pts`}
            </span>
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
            {/* Your Revealed Card */}
            <div
              className={`rounded-[12px] p-2.5 border transition-all ${
                !reducedMotion ? 'animate-rps-left-in' : ''
              } ${
                res.winner === yourRole
                  ? 'bg-[#102320] border-[#32E6C5]'
                  : res.winner === 'draw'
                    ? 'bg-[#141918] border-[#252D2B]'
                    : 'bg-[#141918] border-[#222A28] opacity-60'
              }`}
            >
              <div className="text-[10px] font-bold uppercase text-[#32E6C5]">You</div>
              <div className="font-bold text-xs text-[#F3F6F5] truncate">{res.cards[yourRole].name}</div>
              <div className="text-lg font-extrabold text-[#32E6C5] tabular-nums">{res.finals[yourRole]}</div>
              <div className="text-[10px] text-[#8C9895] tabular-nums">
                {res.trait.toUpperCase()} {res.baseStats?.[yourRole] ?? res.cards[yourRole][res.trait]}
                {(res.classBonus?.[yourRole] ?? 0) > 0 ? ` + Class +${res.classBonus![yourRole]}` : ''}
              </div>
            </div>

            <span className="font-grotesk font-extrabold text-xs text-[#8C9895]">VS</span>

            {/* Opponent Revealed Card */}
            <div
              className={`rounded-[12px] p-2.5 border text-right transition-all ${
                !reducedMotion ? 'animate-rps-right-in' : ''
              } ${
                res.winner === oppRole
                  ? 'bg-[#241C0E] border-[#E8A838]'
                  : res.winner === 'draw'
                    ? 'bg-[#141918] border-[#252D2B]'
                    : 'bg-[#141918] border-[#222A28] opacity-60'
              }`}
            >
              <div className="text-[10px] font-bold uppercase text-[#E8A838]">{opponentName}</div>
              <div className="font-bold text-xs text-[#F3F6F5] truncate">{res.cards[oppRole].name}</div>
              <div className="text-lg font-extrabold text-[#E8A838] tabular-nums">{res.finals[oppRole]}</div>
              <div className="text-[10px] text-[#8C9895] tabular-nums">
                {res.trait.toUpperCase()} {res.baseStats?.[oppRole] ?? res.cards[oppRole][res.trait]}
                {(res.classBonus?.[oppRole] ?? 0) > 0 ? ` + Class +${res.classBonus![oppRole]}` : ''}
              </div>
            </div>
          </div>

          {res.tieBreakNote && (
            <div className="text-[11px] text-center font-medium text-[#E8A838]">
              {res.tieBreakNote}
            </div>
          )}
        </div>
      )}

      {/* Hand + Class Wheel Trigger */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#8C9895]">Your Hand (tap card to select)</span>
          <button
            type="button"
            onClick={() => setShowWheel((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border text-[11px] font-bold transition-colors cursor-pointer ${
              showWheel
                ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                : 'bg-[#101413] border-[#222A28] text-[#8C9895] hover:text-[#F3F6F5]'
            }`}
          >
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            Class Wheel (+10)
          </button>
        </div>

        {showWheel && (
          <div className="rounded-[12px] bg-[#101413] border border-[#246E61] p-3 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-center gap-1.5 font-bold">
              {CLASS_ORDER.map((cls, idx) => (
                <div key={cls} className="inline-flex items-center gap-1.5">
                  <span className={`px-2 py-0.5 rounded inline-flex items-center gap-1 ${CLASS_STYLES[cls].badge}`}>
                    <ClassCrest godClass={cls} />
                    {CLASS_STYLES[cls].text}
                  </span>
                  <span className="text-[#8C9895]">{idx < CLASS_ORDER.length - 1 ? '→' : '↺ Cosmic'}</span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-[#8C9895] text-center">
              Winning class matchup grants <strong className="text-[#32E6C5]">+10 bonus</strong> to the active trait.
            </p>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {state.myHand.map((card) => {
            const cls = CLASS_STYLES[card.godClass];
            const isSelected = selectedCard === card.id;
            return (
              <div
                key={card.id}
                className={`relative text-left p-2.5 rounded-[14px] border bg-[#101413] transition-colors duration-150 ${
                  isSelected ? 'border-[#32E6C5] bg-[#102320]/60' : `${cls.border} hover:border-[#3A4743]`
                }`}
              >
                <button
                  type="button"
                  onClick={() => setInspectCard(card)}
                  aria-label={`Inspect ${card.name}`}
                  className="absolute top-2 right-2 p-1 rounded bg-[#141918]/90 text-[#8C9895] hover:text-[#32E6C5] cursor-pointer z-10"
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={state.myLocked || Boolean(state.winner)}
                  onClick={() => {
                    setSelectedCard(card.id);
                    setConfirmPlay(false);
                  }}
                  className={`w-full text-left ${state.myLocked || state.winner ? 'opacity-60 cursor-default' : 'cursor-pointer'}`}
                >
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded inline-flex items-center gap-1 ${cls.badge}`}>
                    <ClassCrest godClass={card.godClass} />
                    {cls.text}
                  </span>
                  <GodArt
                    src={card.imageUrl ?? `/cards/gods/${card.id.replace(/_/g, '-')}.webp`}
                    alt={card.name}
                    godClass={card.godClass}
                    className="mt-2"
                  />
                  <div className="font-bold text-xs text-[#F3F6F5] mt-1.5 truncate">{card.name}</div>
                  <div className="grid grid-cols-2 gap-1 mt-1.5 text-[10px] font-mono tabular-nums">
                    {(['atk', 'def', 'int', 'pwr'] as GodTrait[]).map((t) => (
                      <div
                        key={t}
                        className={`px-1.5 py-0.5 rounded ${
                          state.trait === t
                            ? 'bg-[#102320] text-[#32E6C5] font-bold border border-[#246E61]'
                            : 'bg-[#141918] text-[#8C9895]'
                        }`}
                      >
                        {t.toUpperCase()} {card[t]}
                      </div>
                    ))}
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Relic Slot & One-Time Tray */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-[#8C9895]">
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#E8A838]" /> Relic Slot (1× Use · {state.myRelics.length} left)
          </span>
          {selectedRelicObj && (
            <span className="text-[#E8A838] font-bold">
              Equipped: {selectedRelicObj.name} ({selectedRelicObj.shortTag})
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {state.myRelics.map((rid) => {
            const relic = RELIC_CARDS.find((r) => r.id === rid);
            if (!relic) return null;
            const active = selectedRelic === rid;
            return (
              <button
                key={rid}
                type="button"
                disabled={state.myLocked || Boolean(state.winner)}
                onClick={() => {
                  setSelectedRelic(active ? undefined : rid);
                  setConfirmPlay(false);
                }}
                title={relic.description}
                className={`relative w-20 p-1.5 rounded-[10px] text-[10px] leading-tight border transition-colors duration-150 text-center ${
                  active
                    ? 'bg-[#241C0E] border-[#E8A838] text-[#E8A838] font-bold'
                    : 'bg-[#101413] border-[#222A28] text-[#8C9895] hover:border-[#3A4743]'
                } ${state.myLocked || state.winner ? 'opacity-50 cursor-default' : 'cursor-pointer'}`}
              >
                <span className="block text-[8px] font-bold uppercase text-[#8C9895] mb-0.5">1×</span>
                <RelicArt src={relic.imageUrl} alt={relic.name} relicId={relic.id} className="mb-1" />
                <div className="truncate">{relic.name}</div>
                <div className="text-[9px] text-[#8C9895] truncate">{relic.shortTag}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Confirm Step for Deity + Relic Play */}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!selectedCard || state.myLocked || Boolean(state.winner)}
          onClick={handleLockClick}
          className={`flex-1 h-11 rounded-[12px] font-bold text-sm flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer disabled:cursor-default ${
            confirmPlay
              ? 'bg-[#E8A838] hover:bg-[#f2ba54] text-[#0B1210]'
              : 'bg-[#32E6C5] hover:bg-[#49ebd0] disabled:bg-[#101413] disabled:text-[#8C9895] disabled:border disabled:border-[#222A28] text-[#0B1210]'
          }`}
        >
          {confirmPlay ? <CheckCircle2 className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
          {state.myLocked
            ? `Locked — Waiting for ${opponentName}…`
            : confirmPlay && selectedCardObj && selectedRelicObj
              ? `Confirm ${selectedCardObj.name} + ${selectedRelicObj.name} (burns 1× relic)`
              : selectedCardObj
                ? `Lock In ${selectedCardObj.name}${selectedRelicObj ? ` + ${selectedRelicObj.name}` : ''}`
                : 'Select a Deity'}
        </button>
        {confirmPlay && (
          <button
            type="button"
            onClick={() => setConfirmPlay(false)}
            className="px-4 h-11 rounded-[12px] bg-[#101413] border border-[#252D2B] text-xs font-bold text-[#F3F6F5] cursor-pointer"
          >
            Cancel
          </button>
        )}
      </div>

      {/* Card Inspect Modal */}
      {inspectCard && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setInspectCard(null)}
          className="animate-modal-fade-in fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-card-in max-w-xs w-full rounded-[20px] bg-[#141918] border border-[#32E6C5] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded inline-flex items-center gap-1 ${CLASS_STYLES[inspectCard.godClass].badge}`}>
                <ClassCrest godClass={inspectCard.godClass} />
                {CLASS_STYLES[inspectCard.godClass].text}
              </span>
              <span className="text-xs text-[#8C9895]">{inspectCard.mythology}</span>
            </div>
            <GodArt
              src={inspectCard.imageUrl ?? `/cards/gods/${inspectCard.id.replace(/_/g, '-')}.webp`}
              alt={inspectCard.name}
              godClass={inspectCard.godClass}
            />
            <div>
              <h4 className="font-grotesk font-extrabold text-lg text-[#F3F6F5]">{inspectCard.name}</h4>
              <p className="text-[11px] text-[#32E6C5] mt-0.5">
                Beats: {CLASS_BEATS_LABEL[inspectCard.godClass].beats} · Weak to: {CLASS_BEATS_LABEL[inspectCard.godClass].weakTo}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs font-mono">
              {(['atk', 'def', 'int', 'pwr'] as GodTrait[]).map((t) => (
                <div key={t} className="rounded-[8px] bg-[#101413] border border-[#222A28] px-2.5 py-1 flex justify-between">
                  <span className="text-[#8C9895]">{t.toUpperCase()}</span>
                  <span className="font-bold text-[#F3F6F5]">{inspectCard[t]}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setInspectCard(null)}
              className="w-full h-9 rounded-[10px] bg-[#32E6C5] text-[#0B1210] text-xs font-bold cursor-pointer"
            >
              Close
            </button>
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
        statLabel="Final score"
        statValue={`${myScore} – ${oppScore}`}
        yourValue={`${myScore} pts`}
        oppValue={`${oppScore} pts`}
        opponentName={opponentName}
        canRematch={false}
        onReview={() => setReviewingBoard(true)}
        onNewGame={onLeave}
      />
    ) : (
      <>
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#8C9895]">
            Clash Status
          </h3>
          {state.pot > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#241C0E] border border-[#E8A838]/40 text-[#E8A838] text-[11px] font-bold tabular-nums">
              Pot +{state.pot}
            </span>
          )}
        </div>

        <SidebarPlayerRows
          activeRole={!state.myLocked && !state.winner ? yourRole : oppRole}
          yourRole={yourRole}
          opponentName={opponentName}
          yourStat={myScore}
          oppStat={oppScore}
          yourSub={`${state.myDeckCount} in deck`}
          oppSub={`${state.oppDeckCount} in deck`}
          isOver={Boolean(state.winner)}
        />

        <div className="rounded-[12px] bg-[#101413] border border-[#222A28] px-3.5 py-2.5 flex items-center justify-between text-xs">
          <span className="text-[#8C9895]">Active trait</span>
          <span className="font-bold text-[#32E6C5] uppercase">{state.trait}</span>
        </div>

        {/* Scrollable Round Log */}
        {roundLog.length > 0 && (
          <div className="rounded-[12px] bg-[#101413] border border-[#222A28] p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#8C9895]">
              <History className="w-3 h-3 text-[#32E6C5]" aria-hidden="true" />
              Round Log ({roundLog.length})
            </div>
            <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
              {[...roundLog].reverse().map((r) => (
                <div key={r.round} className="text-[11px] border-b border-[#222A28]/70 pb-1 last:border-b-0 last:pb-0">
                  <div className="flex items-center justify-between text-[#8C9895]">
                    <span>R{r.round} · {r.trait.toUpperCase()}</span>
                    <span className={r.winner === yourRole ? 'text-[#32E6C5] font-bold' : r.winner === 'draw' ? 'text-[#F3F6F5]' : 'text-[#E8A838] font-bold'}>
                      {r.winner === 'draw'
                        ? 'Tie'
                        : r.winner === yourRole
                          ? `+${r.pointsAwarded} You`
                          : `+${r.pointsAwarded} ${opponentName}`}
                    </span>
                  </div>
                  <div className="text-[#F3F6F5] truncate">
                    {r.cards[yourRole].name} ({r.finals[yourRole]}) vs {r.cards[oppRole].name} ({r.finals[oppRole]})
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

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
      statusDanger={Boolean(state.winner && state.winner !== yourRole)}
      canSkip={isRevealing}
      onSkip={skip}
      boardContent={boardContent}
      sidebarContent={sidebarContent}
      onBoardClick={isRevealing ? skip : undefined}
    />
  );
}
