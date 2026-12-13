import { useMemo, useState } from 'react';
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
  cosmic: { border: 'border-cyan-500/60', badge: 'bg-cyan-500/20 text-cyan-300', text: 'Cosmic' },
  elemental: { border: 'border-amber-500/60', badge: 'bg-amber-500/20 text-amber-300', text: 'Elemental' },
  warrior: { border: 'border-rose-500/60', badge: 'bg-rose-500/20 text-rose-300', text: 'Warrior' },
  mystic: { border: 'border-purple-500/60', badge: 'bg-purple-500/20 text-purple-300', text: 'Mystic' },
};

function ClassCrest({ godClass }: { godClass: GodClass }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current opacity-80">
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
  onRevealComplete,
  onMove,
}: {
  state: GodsPublicState;
  yourRole: PlayerRole;
  onRevealComplete?: () => void;
  onMove: (move: { cardId: string; relicId?: RelicId }) => void;
}) {
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    return { winner: state.winner, reason: 'Final clash resolved!' };
  }, [state.winner]);

  useRevealThenResult(winInfo, 2000, { onResult: onRevealComplete });
  const [selectedRelic, setSelectedRelic] = useState<RelicId | undefined>(undefined);

  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const myScore = state.scores[yourRole];
  const oppScore = state.scores[oppRole];

  const handleLock = () => {
    if (!selectedCard || state.myLocked) return;
    onMove({ cardId: selectedCard, relicId: selectedRelic });
    setSelectedCard(null);
    setSelectedRelic(undefined);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-navy-950 border border-navy-800 rounded-xl p-3 text-sm">
        <div>
          <span className="text-navy-300">Round</span>{' '}
          <span className="font-bold text-white">{state.suddenDeath ? 'SD' : `${state.round}/26`}</span>
          {state.pot > 0 && (
            <span className="ml-2 px-2 py-0.5 rounded bg-coral-500/20 text-coral-300 text-xs font-bold">
              Pot +{state.pot}
            </span>
          )}
        </div>
        <div className="px-3 py-1 rounded-lg bg-blue-600/20 border border-blue-400/40 text-blue-300 font-bold uppercase tracking-wider">
          Trait: {state.trait}
        </div>
        <div className="font-mono font-bold">
          <span className="text-blue-300">You {myScore}</span> -{' '}
          <span className="text-coral-400">{oppScore} Opp</span>
        </div>
      </div>

      {state.lastResolution && (
        <div className="bg-navy-950/70 border border-navy-800 rounded-xl p-3 text-xs flex items-center justify-between">
          <span>
            R{state.lastResolution.round} ({state.lastResolution.trait.toUpperCase()}):{' '}
            <strong>{state.lastResolution.cards.A.name}</strong> ({state.lastResolution.finals.A}) vs{' '}
            <strong>{state.lastResolution.cards.B.name}</strong> ({state.lastResolution.finals.B})
          </span>
          <span className="font-bold text-coral-300">
            {state.lastResolution.winner === 'draw'
              ? 'TIE'
              : state.lastResolution.winner === yourRole
              ? `YOU WON +${state.lastResolution.pointsAwarded}`
              : `OPP WON +${state.lastResolution.pointsAwarded}`}
          </span>
        </div>
      )}

      {state.revealedOppCard && (
        <div className="bg-purple-950/40 border border-purple-500/40 rounded-xl p-2.5 text-xs flex items-center gap-2 text-purple-200">
          <Eye className="w-4 h-4 text-purple-400" />
          Horus&apos;s Eye revealed opponent&apos;s card: <strong>{state.revealedOppCard.name}</strong> (
          {state.revealedOppCard.godClass})
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {state.myHand.map((card) => {
          const cls = CLASS_STYLES[card.godClass];
          const isSelected = selectedCard === card.id;
          return (
            <button
              key={card.id}
              disabled={state.myLocked}
              onClick={() => setSelectedCard(card.id)}
              className={`text-left p-3 rounded-xl border bg-navy-950 transition ${
                isSelected ? 'ring-2 ring-coral-400 border-coral-400' : cls.border
              } ${state.myLocked ? 'opacity-60' : 'hover:scale-[1.02]'}`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1 ${cls.badge}`}>
                  <ClassCrest godClass={card.godClass} />
                  {cls.text}
                </span>
              </div>
              <GodArt
                src={card.imageUrl ?? `/cards/gods/${card.id.replace(/_/g, '-')}.webp`}
                alt={card.name}
                godClass={card.godClass}
                className="mt-2"
              />
              <div className="font-bold text-sm text-white mt-1.5 truncate">{card.name}</div>
              <div className="grid grid-cols-2 gap-1 mt-2 text-[11px] font-mono">
                {(['atk', 'def', 'int', 'pwr'] as GodTrait[]).map((t) => (
                  <div
                    key={t}
                    className={`px-1.5 py-0.5 rounded ${
                      state.trait === t ? 'bg-blue-600/30 text-blue-200 font-bold' : 'bg-navy-900 text-navy-300'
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
        <div className="text-xs font-semibold text-slate-400 flex items-center gap-1">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Relic Tray ({state.myRelics.length} left)
        </div>
        <div className="flex flex-wrap gap-2">
          {state.myRelics.map((rid) => {
            const relic = RELIC_CARDS.find((r) => r.id === rid);
            if (!relic) return null;
            const active = selectedRelic === rid;
            return (
              <button
                key={rid}
                disabled={state.myLocked}
                onClick={() => setSelectedRelic(active ? undefined : rid)}
                title={relic.description}
                className={`w-20 p-1.5 rounded-lg text-[10px] leading-tight border transition text-center ${
                  active
                    ? 'bg-amber-600/30 border-amber-400 text-amber-200 font-bold'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <RelicArt src={relic.imageUrl} alt={relic.name} relicId={relic.id} className="mb-1" />
                <div className="truncate">{relic.name}</div>
                <div className="text-[9px] text-slate-400 truncate">{relic.shortTag}</div>
              </button>
            );
          })}
        </div>
      </div>

      <button
        disabled={!selectedCard || state.myLocked}
        onClick={handleLock}
        className="w-full py-3 rounded-xl bg-gradient-to-r from-coral-500 to-coral-600 hover:from-coral-400 hover:to-coral-500 disabled:opacity-40 font-bold text-white flex items-center justify-center gap-2 shadow-coral-glow transition"
      >
        <Lock className="w-4 h-4" />
        {state.myLocked ? 'Locked In — Waiting for Opponent...' : 'Lock In Deity & Relic'}
      </button>
    </div>
  );
}
