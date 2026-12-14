import { useEffect, useMemo, useState } from 'react';
import {
  GodCard as GodCardType,
  GodClass,
  GodTrait,
  PlayerRole,
  RELIC_CARDS,
  RelicId,
} from '@tworivals/shared';
import { Sparkles, Lock, Eye } from 'lucide-react';
import { GodArt, RelicArt } from './CardArt';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { ArenaResultCard, GameTwoColShell, SidebarPlayerRows } from './GameShell';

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
  lastResolution: {
    round: number;
    trait: GodTrait;
    cards: { A: GodCardType; B: GodCardType };
    finals: { A: number; B: number };
    winner: PlayerRole | 'draw';
    pointsAwarded: number;
  } | null;
  winner?: PlayerRole | null;
}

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
  const [reviewingBoard, setReviewingBoard] = useState(false);

  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    return { winner: state.winner, reason: 'Final clash resolved!' };
  }, [state.winner]);

  const { isRevealing, isResult, skip } = useRevealThenResult(winInfo, 2000, {
    onResult: onRevealComplete,
  });

  useEffect(() => {
    if (!state.winner) setReviewingBoard(false);
  }, [state.winner]);

  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const myScore = state.scores[yourRole];
  const oppScore = state.scores[oppRole];

  const handleLock = () => {
    if (!selectedCard || state.myLocked || state.winner) return;
    onMove({ cardId: selectedCard, relicId: selectedRelic });
    setSelectedCard(null);
    setSelectedRelic(undefined);
  };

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
          <Eye className="w-4 h-4 text-[#32E6C5]" />
          Horus&apos;s Eye revealed: <strong>{state.revealedOppCard.name}</strong> ({state.revealedOppCard.godClass})
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {state.myHand.map((card) => {
          const cls = CLASS_STYLES[card.godClass];
          const isSelected = selectedCard === card.id;
          return (
            <button
              key={card.id}
              type="button"
              disabled={state.myLocked || Boolean(state.winner)}
              onClick={() => setSelectedCard(card.id)}
              className={`text-left p-2.5 rounded-[14px] border bg-[#101413] transition-colors duration-150 ${
                isSelected ? 'border-[#32E6C5] bg-[#102320]/60' : `${cls.border} hover:border-[#3A4743]`
              } ${state.myLocked || state.winner ? 'opacity-60 cursor-default' : 'cursor-pointer'}`}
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
          );
        })}
      </div>

      <div className="space-y-2">
        <div className="text-xs font-semibold text-[#8C9895] flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#E8A838]" /> Relic Tray ({state.myRelics.length} left)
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
                onClick={() => setSelectedRelic(active ? undefined : rid)}
                title={relic.description}
                className={`w-20 p-1.5 rounded-[10px] text-[10px] leading-tight border transition-colors duration-150 text-center ${
                  active
                    ? 'bg-[#241C0E] border-[#E8A838] text-[#E8A838] font-bold'
                    : 'bg-[#101413] border-[#222A28] text-[#8C9895] hover:border-[#3A4743]'
                } ${state.myLocked || state.winner ? 'opacity-50 cursor-default' : 'cursor-pointer'}`}
              >
                <RelicArt src={relic.imageUrl} alt={relic.name} relicId={relic.id} className="mb-1" />
                <div className="truncate">{relic.name}</div>
                <div className="text-[9px] text-[#8C9895] truncate">{relic.shortTag}</div>
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        disabled={!selectedCard || state.myLocked || Boolean(state.winner)}
        onClick={handleLock}
        className="w-full h-11 rounded-[12px] bg-[#32E6C5] hover:bg-[#49ebd0] disabled:bg-[#101413] disabled:text-[#8C9895] disabled:border disabled:border-[#222A28] font-bold text-sm text-[#0B1210] flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer disabled:cursor-default"
      >
        <Lock className="w-4 h-4" />
        {state.myLocked ? `Locked — Waiting for ${opponentName}…` : 'Lock In Deity & Relic'}
      </button>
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

        {state.lastResolution && (
          <div className="rounded-[12px] bg-[#101413] border border-[#222A28] p-3 text-xs space-y-1">
            <div className="flex items-center justify-between text-[#8C9895]">
              <span>Round {state.lastResolution.round} ({state.lastResolution.trait.toUpperCase()})</span>
              <span className="font-bold text-[#32E6C5]">
                {state.lastResolution.winner === 'draw'
                  ? 'Tie'
                  : state.lastResolution.winner === yourRole
                    ? `+${state.lastResolution.pointsAwarded} You`
                    : `+${state.lastResolution.pointsAwarded} ${opponentName}`}
              </span>
            </div>
            <div className="text-[#F3F6F5] font-medium">
              {state.lastResolution.cards.A.name} ({state.lastResolution.finals.A}) vs{' '}
              {state.lastResolution.cards.B.name} ({state.lastResolution.finals.B})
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
