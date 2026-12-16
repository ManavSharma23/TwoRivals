import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CLASS_BEATS,
  CLASS_ORDER,
  GOD_CARDS,
  GodCard as GodCardType,
  GodClass,
  GodTrait,
  GodsTrumpMove,
  GodsTrumpPublicState,
  PlayerRole,
  RELIC_CARDS,
  RelicCard,
  RelicId,
  RoundResolution,
} from '@tworivals/shared';
import {
  Brain,
  Compass,
  Eye,
  FastForward,
  Flame,
  History,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { CardBack, CLASS_META, ClassSymbolSvg, GodArt, RelicArt } from './CardArt';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { sound } from '../../lib/sound';
import { soundEngine } from '../../lib/soundEngine';
import { ArenaResultCard } from './GameShell';

export type { GodsTrumpMove, RoundResolution };
export type GodsPublicState = GodsTrumpPublicState;

type BoardStage = 'intro' | 'splash' | 'play' | 'clash' | 'domination_pick';
type ShowdownStage = 'reveal' | 'class_adv' | 'relic_self' | 'relic_opp' | 'math' | 'result';
interface ActiveShowdownSnapshot {
  roundId: string;
  res: RoundResolution;
  isReplay: boolean;
}
type OppPickStage = 'idle' | 'scanning' | 'locked';
type IntroStage =
  | 'deity_cascade'
  | 'deity_converge'
  | 'deity_riffle'
  | 'deity_deal'
  | 'relic_fan'
  | 'relic_spin'
  | 'relic_split'
  | 'done';

const TOTAL_ROUNDS = Math.floor(GOD_CARDS.length / 2);
// 24 representative deities (4 per class across all 6 classes) for 60fps opening cascade
const SHOWCASE_DEITIES: GodCardType[] = (
  ['cosmic', 'mystic', 'villain', 'warrior', 'beast', 'elemental'] as GodClass[]
).flatMap((cls) => GOD_CARDS.filter((g) => g.godClass === cls).slice(0, 4));

const TRAIT_THEME: Record<
  GodTrait,
  {
    title: string;
    fullName: string;
    label: string;
    icon: string;
    color: string;
    aura: string;
    glow: string;
    badgeBg: string;
    badgeBorder: string;
    textClass: string;
  }
> = {
  atk: {
    title: '⚔️ ATTACK CLASH',
    fullName: 'ATTACK',
    label: 'ATK',
    icon: '⚔️',
    color: '#F26457',
    aura: 'rgba(242, 100, 87, 0.36)',
    glow: 'rgba(242, 100, 87, 0.14)',
    badgeBg: 'bg-[#251312]',
    badgeBorder: 'border-[#F26457]',
    textClass: 'text-[#F26457]',
  },
  def: {
    title: '🛡️ DEFENSE CLASH',
    fullName: 'DEFENSE',
    label: 'DEF',
    icon: '🛡️',
    color: '#32E6C5',
    aura: 'rgba(50, 230, 197, 0.36)',
    glow: 'rgba(50, 230, 197, 0.14)',
    badgeBg: 'bg-[#0E2420]',
    badgeBorder: 'border-[#32E6C5]',
    textClass: 'text-[#32E6C5]',
  },
  int: {
    title: '🧠 INTELLECT CLASH',
    fullName: 'INTELLECT',
    label: 'INT',
    icon: '🧠',
    color: '#C084FC',
    aura: 'rgba(192, 132, 252, 0.36)',
    glow: 'rgba(192, 132, 252, 0.14)',
    badgeBg: 'bg-[#1F142D]',
    badgeBorder: 'border-[#C084FC]',
    textClass: 'text-[#C084FC]',
  },
  pwr: {
    title: '⚡ POWER CLASH',
    fullName: 'POWER',
    label: 'PWR',
    icon: '⚡',
    color: '#F5A623',
    aura: 'rgba(245, 166, 35, 0.36)',
    glow: 'rgba(245, 166, 35, 0.14)',
    badgeBg: 'bg-[#261B0A]',
    badgeBorder: 'border-[#F5A623]',
    textClass: 'text-[#F5A623]',
  },
};

function TraitSvgIcon({
  trait,
  className = 'w-5 h-5',
  style,
}: {
  trait: GodTrait;
  className?: string;
  style?: CSSProperties;
}) {
  switch (trait) {
    case 'atk':
      return <Swords className={className} style={style} aria-hidden="true" />;
    case 'def':
      return <Shield className={className} style={style} aria-hidden="true" />;
    case 'int':
      return <Brain className={className} style={style} aria-hidden="true" />;
    case 'pwr':
      return <Zap className={className} style={style} aria-hidden="true" />;
  }
}

const ALL_TRAITS: GodTrait[] = ['atk', 'def', 'int', 'pwr'];

// Dynamic class matchup rows derived directly from shared CLASS_BEATS so client & server stay 100% synced
const CLASS_MATCHUPS: { id: GodClass; beats: GodClass; weakTo: GodClass }[] = CLASS_ORDER.map(
  (id) => {
    const beats = CLASS_BEATS[id];
    const weakTo =
      CLASS_ORDER.find((attacker) => CLASS_BEATS[attacker] === id) ?? 'elemental';
    return { id, beats, weakTo };
  }
);

const CARD_SPRING = { type: 'spring' as const, stiffness: 320, damping: 28, mass: 0.85 };
const CINEMATIC_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SPRING_HAND = CARD_SPRING;
const SPRING_POP = CARD_SPRING;
const KNOCKOUT_EASE = CINEMATIC_EASE;

function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function computeWinStreak(roundLog: RoundResolution[], role: PlayerRole): number {
  let streak = 0;
  for (let i = roundLog.length - 1; i >= 0; i--) {
    if (roundLog[i].winner === role) streak += 1;
    else break;
  }
  return streak;
}

function isAtMatchPoint(
  score: number,
  otherScore: number,
  round: number,
  pot: number,
  suddenDeath: boolean
): boolean {
  if (suddenDeath) return true;
  const nextIfWin = score + 1 + pot;
  const remainingAfter = Math.max(0, TOTAL_ROUNDS - round);
  return nextIfWin > otherScore + remainingAfter;
}

function getRelicHeroTag(id: RelicId, activeTrait: GodTrait): string {
  const t = activeTrait.toUpperCase();
  switch (id) {
    case 'zeus_bolt':
    case 'mjolnir':
    case 'shiva_trishula':
      return `+12 ${t}`;
    case 'ruyi_staff':
      return '+14 WARRIOR';
    case 'amrit_kalash':
      return '2× POINTS';
    case 'aegis_shield':
      return 'CANCEL RELIC';
    case 'anubis_scales':
      return 'NO CLASS +6';
    case 'gungnir_spear':
      return 'AUTO +8 CLASS';
    case 'loki_trick':
      return 'FLIP TRAIT';
    case 'pandora_box':
      return 'SWAP STATS';
    case 'isis_ankh':
      return 'LOSS → TIE';
    case 'sudarshana_chakra':
      return '-12 FOE';
    case 'horus_eye':
      return 'PEEK +8';
    case 'kusanagi_blade':
      return 'WIN TIES';
  }
}

function getRelicTileTag(id: RelicId, activeTrait: GodTrait): string {
  const t = activeTrait.toUpperCase();
  switch (id) {
    case 'zeus_bolt':
    case 'mjolnir':
    case 'shiva_trishula':
      return `+12 ${t}`;
    case 'ruyi_staff':
      return '+14 WAR';
    case 'amrit_kalash':
      return '2× PTS';
    case 'aegis_shield':
      return 'CANCEL';
    case 'anubis_scales':
      return 'NO CLASS';
    case 'gungnir_spear':
      return '+8 CLASS';
    case 'loki_trick':
      return 'FLIP';
    case 'pandora_box':
      return 'SWAP';
    case 'isis_ankh':
      return 'NO LOSS';
    case 'sudarshana_chakra':
      return '-12 FOE';
    case 'horus_eye':
      return 'PEEK +8';
    case 'kusanagi_blade':
      return 'WIN TIE';
  }
}

function getRelicHeadline(
  relicId: RelicId,
  ownerRole: PlayerRole,
  res: RoundResolution,
  yourRole: PlayerRole,
  opponentName: string
): { headline: string; blocked: boolean } {
  const oppToOwner: PlayerRole = ownerRole === 'A' ? 'B' : 'A';
  if (res.relicBlocked?.[ownerRole]) {
    return { headline: '🛡️ RELIC CANCELLED!', blocked: true };
  }
  switch (relicId) {
    case 'aegis_shield':
      return res.relics?.[oppToOwner] && res.relicBlocked?.[oppToOwner]
        ? { headline: '🛡️ RELIC CANCELLED! (+6 GUARD)', blocked: false }
        : { headline: '🛡️ +6 AEGIS GUARD!', blocked: false };
    case 'loki_trick':
      return {
        headline: `🎭 ${(res.originalTrait ?? res.trait).toUpperCase()} → ${res.trait.toUpperCase()}!`,
        blocked: false,
      };
    case 'pandora_box':
      return { headline: '📦 BASE STATS SWAPPED!', blocked: false };
    case 'sudarshana_chakra':
      return {
        headline: ownerRole === yourRole ? `🌀 ${opponentName.toUpperCase()} -12!` : '🌀 YOU -12!',
        blocked: false,
      };
    case 'amrit_kalash':
      return { headline: '🏺 +8 & 2× DOUBLE POINTS!', blocked: false };
    case 'zeus_bolt':
    case 'mjolnir':
    case 'shiva_trishula':
      return { headline: `⚡ +12 ${res.trait.toUpperCase()} OVERDRIVE!`, blocked: false };
    case 'ruyi_staff': {
      const boost = res.cards[ownerRole].godClass === 'warrior' ? 14 : 10;
      return { headline: `⚡ +${boost} ${res.trait.toUpperCase()} OVERDRIVE!`, blocked: false };
    }
    case 'kusanagi_blade':
      return { headline: '⚔️ +10 & WINS TIES!', blocked: false };
    case 'horus_eye':
      return { headline: '👁️ +8 & PEEK NEXT CARD!', blocked: false };
    case 'anubis_scales':
      return { headline: '⚖️ ENEMY CLASS NULLIFIED (+6)!', blocked: false };
    case 'gungnir_spear':
      return { headline: '🔱 GUARANTEED +8 CLASS!', blocked: false };
    case 'isis_ankh':
      return { headline: '☥ LOSS TURNS TO TIE!', blocked: false };
  }
}

function getShowdownRelicEffect(
  relicId: RelicId,
  ownerRole: PlayerRole,
  res: RoundResolution
): { label: string; cancelled: boolean } {
  const cancelled = Boolean(res.relicBlocked?.[ownerRole]);
  if (cancelled) {
    return { label: 'CANCELLED!', cancelled: true };
  }
  const oppToOwner: PlayerRole = ownerRole === 'A' ? 'B' : 'A';
  switch (relicId) {
    case 'zeus_bolt':
    case 'mjolnir':
    case 'shiva_trishula':
      return { label: `+12 ${res.trait.toUpperCase()} BOOST`, cancelled: false };
    case 'ruyi_staff': {
      const isWarrior = res.cards[ownerRole].godClass === 'warrior';
      return { label: isWarrior ? '+14 WARRIOR BOOST' : '+10 OVERDRIVE', cancelled: false };
    }
    case 'amrit_kalash':
      return { label: '2× POINTS (+8)', cancelled: false };
    case 'aegis_shield':
      return {
        label:
          res.relics?.[oppToOwner] && res.relicBlocked?.[oppToOwner]
            ? 'CANCELS FOE RELIC +6'
            : '+6 AEGIS GUARD',
        cancelled: false,
      };
    case 'anubis_scales':
      return { label: 'NULLIFIES CLASS +6', cancelled: false };
    case 'gungnir_spear':
      return { label: 'FORCES +8 CLASS', cancelled: false };
    case 'loki_trick':
      return { label: `FLIPS TRAIT → ${res.trait.toUpperCase()}`, cancelled: false };
    case 'pandora_box':
      return { label: 'SWAPS BASE STATS', cancelled: false };
    case 'isis_ankh':
      return { label: 'TURNS LOSS → TIE', cancelled: false };
    case 'sudarshana_chakra':
      return { label: '-12 ENEMY DRAIN', cancelled: false };
    case 'horus_eye':
      return { label: 'PEEK NEXT +8', cancelled: false };
    case 'kusanagi_blade':
      return { label: '+10 · WINS TIES', cancelled: false };
  }
}

function getRelicPowerMessage(
  relic: RelicCard,
  ownerRole: PlayerRole,
  res: RoundResolution,
  yourRole: PlayerRole,
  opponentName: string
): string {
  const oppToOwner: PlayerRole = ownerRole === 'A' ? 'B' : 'A';
  const oppLabel = oppToOwner === yourRole ? 'your' : `${opponentName}'s`;
  if (res.relicBlocked?.[ownerRole]) {
    return `Cancelled by Aegis Shield (0 effect this round)`;
  }
  switch (relic.id) {
    case 'aegis_shield':
      return res.relics?.[oppToOwner] && res.relicBlocked?.[oppToOwner]
        ? `Cancelled ${oppLabel} Relic & added +6 to ${res.trait.toUpperCase()}`
        : `+6 to ${res.trait.toUpperCase()} (no enemy Relic to cancel)`;
    case 'loki_trick':
      return `Flipped called trait from ${(res.originalTrait ?? res.trait).toUpperCase()} → ${res.trait.toUpperCase()}`;
    case 'pandora_box':
      return `Swapped base ${res.trait.toUpperCase()} stats between both cards before bonuses`;
    case 'ruyi_staff': {
      const boost = res.cards[ownerRole].godClass === 'warrior' ? 14 : 10;
      return boost === 14
        ? `+14 Warrior bonus to ${res.trait.toUpperCase()} this round`
        : `+10 to ${res.trait.toUpperCase()} this round (+14 if Warrior)`;
    }
    case 'sudarshana_chakra':
      return ownerRole === yourRole
        ? `Drained -12 from ${opponentName}'s ${res.trait.toUpperCase()} total`
        : `Drained -12 from your ${res.trait.toUpperCase()} total`;
    default:
      return relic.description;
  }
}

function getClassStatusForRole(
  res: RoundResolution,
  role: PlayerRole
): {
  kind: 'advantage' | 'spear' | 'nullified' | 'none';
  myClass: string;
  oppClass: string;
} {
  const other: PlayerRole = role === 'A' ? 'B' : 'A';
  const myMeta = CLASS_META[res.cards[role].godClass];
  const oppMeta = CLASS_META[res.cards[other].godClass];
  const bonus = res.classBonus?.[role] ?? 0;
  const myRelic =
    res.relics?.[role] && !res.relicBlocked?.[role] ? res.relics[role] : undefined;
  const oppRelic =
    res.relics?.[other] && !res.relicBlocked?.[other] ? res.relics[other] : undefined;
  const naturalAdv = myMeta.beats === oppMeta.label;

  if (bonus > 0) {
    if (myRelic === 'gungnir_spear' && !naturalAdv) {
      return { kind: 'spear', myClass: myMeta.label, oppClass: oppMeta.label };
    }
    return { kind: 'advantage', myClass: myMeta.label, oppClass: oppMeta.label };
  }

  if ((naturalAdv || myRelic === 'gungnir_spear') && oppRelic === 'anubis_scales') {
    return { kind: 'nullified', myClass: myMeta.label, oppClass: oppMeta.label };
  }

  return { kind: 'none', myClass: myMeta.label, oppClass: oppMeta.label };
}

function AnimatedCountUpNumber({
  from,
  to,
  reducedMotion,
}: {
  from: number;
  to: number;
  reducedMotion: boolean;
}) {
  const [val, setVal] = useState(from);

  useEffect(() => {
    if (reducedMotion || from === to) {
      setVal(to);
      return;
    }
    let raf = 0;
    const duration = 420;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(Math.round(from + (to - from) * eased));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [from, to, reducedMotion]);

  return <>{val}</>;
}

function CardCrackOverlay({ reducedMotion = false }: { reducedMotion?: boolean }) {
  return (
    <>
      {!reducedMotion && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0.75 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          className="pointer-events-none absolute inset-0 z-20 bg-white/70"
        />
      )}
      <svg
        viewBox="0 0 200 300"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full z-20"
        fill="none"
      >
        <motion.path
          d="M112 18 L92 78 L118 112 L84 166 L106 218 L74 282 M92 78 L46 108 M118 112 L168 134 M84 166 L36 196 M106 218 L156 244"
          pathLength={1}
          initial={reducedMotion ? false : { pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.38, ease: 'easeOut' }}
          stroke="rgba(255,255,255,0.92)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <motion.path
          d="M112 18 L92 78 L118 112 L84 166 L106 218 L74 282"
          pathLength={1}
          initial={reducedMotion ? false : { pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.38, delay: 0.05, ease: 'easeOut' }}
          stroke="rgba(242,100,87,0.85)"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </>
  );
}

export function GodsTrumpClashBoard({
  state,
  yourRole,
  opponentName = 'AtlasBot',
  turnDeadlineMs = null,
  onLeave,
  onRevealComplete,
  onMove,
}: {
  state: GodsPublicState;
  yourRole: PlayerRole;
  opponentName?: string;
  turnDeadlineMs?: number | null;
  onLeave?: () => void;
  onRevealComplete?: () => void;
  onMove: (move: GodsTrumpMove) => void;
}) {
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const [selectedRelic, setSelectedRelic] = useState<RelicId | undefined>(undefined);
  const [hoveredRelicId, setHoveredRelicId] = useState<RelicId | null>(null);
  const [showWheel, setShowWheel] = useState(false);
  const [hoveredHelpClass, setHoveredHelpClass] = useState<GodClass | null>(null);
  const [pinnedHelpClass, setPinnedHelpClass] = useState<GodClass | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [inspectCard, setInspectCard] = useState<GodCardType | null>(null);
  const [reviewingBoard, setReviewingBoard] = useState(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(getPrefersReducedMotion);

  // Single strict FSM controlling intro -> splash -> play -> clash -> domination_pick
  const [stage, setStage] = useState<BoardStage>(() => {
    if (getPrefersReducedMotion() || !(state.round === 1 && !state.lastResolution)) {
      return state.pendingTraitChooser ? 'domination_pick' : 'splash';
    }
    return 'intro';
  });
  const stageRef = useRef<BoardStage>(stage);
  stageRef.current = stage;

  const [introStage, setIntroStage] = useState<IntroStage>(() =>
    getPrefersReducedMotion() || !(state.round === 1 && !state.lastResolution)
      ? 'done'
      : 'deity_cascade'
  );
  const [riffleBurst, setRiffleBurst] = useState<number>(0);
  const [dealYouCount, setDealYouCount] = useState<number>(0);
  const [dealOppCount, setDealOppCount] = useState<number>(0);
  const [dealRelicYou, setDealRelicYou] = useState<number>(0);
  const [dealRelicOpp, setDealRelicOpp] = useState<number>(0);
  const introTimersRef = useRef<number[]>([]);
  const introIntervalsRef = useRef<number[]>([]);

  // Perimeter timer state
  const [remainingMs, setRemainingMs] = useState<number>(25000);
  const turnTotalMsRef = useRef<number>(25000);
  const timerRoundRef = useRef<number | null>(null);
  const lastAlertSecRef = useRef<number | null>(null);

  // "+18 Demolition" Trait-Pick UX state
  const [hoveredChoiceTrait, setHoveredChoiceTrait] = useState<GodTrait | null>(null);
  const [lockedChoiceTrait, setLockedChoiceTrait] = useState<GodTrait | null>(null);
  const [demolitionNoticeActive, setDemolitionNoticeActive] = useState<boolean>(false);
  const [oppPickStage, setOppPickStage] = useState<OppPickStage>('idle');
  const oppPickStageRef = useRef<OppPickStage>(oppPickStage);
  oppPickStageRef.current = oppPickStage;
  const [oppScanIdx, setOppScanIdx] = useState<number>(0);
  const [oppChosenTrait, setOppChosenTrait] = useState<GodTrait | null>(null);
  const demolitionOppHandledRoundRef = useRef<number>(0);
  const oppPickStartMsRef = useRef<number>(0);
  const oppLockTimerRef = useRef<number | null>(null);
  const demolitionNoticeTimerRef = useRef<number | null>(null);
  const humanLockTimerRef = useRef<number | null>(null);

  // Full-screen Strict Sequential 5-Stage Showdown state machine
  const [activeShowdown, setActiveShowdown] = useState<ActiveShowdownSnapshot | null>(null);
  const [showdownStage, setShowdownStage] = useState<ShowdownStage>('reveal');
  const showdownSeqRef = useRef<number>(0);
  const [clashFadingOut, setClashFadingOut] = useState(false);
  const [tableShake, setTableShake] = useState(false);
  const [flyScorePop, setFlyScorePop] = useState<{
    role: PlayerRole;
    points: number;
    key: number;
  } | null>(null);
  const isReplayRef = useRef<boolean>(false);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef<boolean>(false);

  // Scoreboard delta pops
  const [scorePop, setScorePop] = useState<{ role: PlayerRole; delta: number; key: number } | null>(
    null
  );

  const timersRef = useRef<number[]>([]);
  const winnerRef = useRef(state.winner);
  winnerRef.current = state.winner;
  const stateRef = useRef(state);
  stateRef.current = state;
  const latestStateRef = stateRef;
  const lastResolvedRoundRef = useRef<number>(state.lastResolution?.round ?? 0);
  const prevRoundRef = useRef<number>(state.round);
  const prevScoresRef = useRef<{ A: number; B: number }>(state.scores);
  const prevWinnerRef = useRef<PlayerRole | 'draw' | null | undefined>(state.winner);
  const prevOppLockedRef = useRef<boolean>(state.oppLocked);

  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const myScore = state.scores[yourRole];
  const oppScore = state.scores[oppRole];

  const roundLog = useMemo(
    () => state.roundLog ?? (state.lastResolution ? [state.lastResolution] : []),
    [state.roundLog, state.lastResolution]
  );

  const myStreak = useMemo(() => computeWinStreak(roundLog, yourRole), [roundLog, yourRole]);
  const oppStreak = useMemo(() => computeWinStreak(roundLog, oppRole), [roundLog, oppRole]);

  const yourMatchPoint =
    !state.winner && isAtMatchPoint(myScore, oppScore, state.round, state.pot, state.suddenDeath);
  const oppMatchPoint =
    !state.winner && isAtMatchPoint(oppScore, myScore, state.round, state.pot, state.suddenDeath);
  const isMatchPoint = yourMatchPoint || oppMatchPoint;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  const clearChoreoTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearIntroTimers = useCallback(() => {
    for (const id of introTimersRef.current) window.clearTimeout(id);
    introTimersRef.current = [];
    for (const id of introIntervalsRef.current) window.clearInterval(id);
    introIntervalsRef.current = [];
  }, []);

  // Exit intro (Act 1+2 finished or Skip Intro clicked) -> stage = 'splash'
  const finishIntro = useCallback(() => {
    clearIntroTimers();
    setIntroStage('done');
    if (latestStateRef.current.winner) {
      setStage('play');
    } else if (latestStateRef.current.pendingTraitChooser) {
      setStage('domination_pick');
    } else {
      setStage('splash');
    }
  }, [clearIntroTimers]);

  // Step 1: stage === 'intro' — 54-Deity & 14-Relic Shuffle/Deal
  useEffect(() => {
    if (stage !== 'intro') return;
    if (reducedMotion || state.round !== 1 || state.lastResolution) {
      finishIntro();
      return;
    }

    setIntroStage('deity_cascade');
    soundEngine.whoosh();

    const pushTimer = (fn: () => void, ms: number) => {
      introTimersRef.current.push(window.setTimeout(fn, ms));
    };

    // Act 1: 54 Deities Cascade (0->3.2s) -> Converge (3.2->3.7s) -> Riffle (3.7->4.5s) -> Alternating Deal 27+27 (~1.3s: 4.5->5.8s)
    pushTimer(() => {
      setIntroStage('deity_converge');
      soundEngine.whoosh();
    }, 3200);

    pushTimer(() => {
      setIntroStage('deity_riffle');
      setRiffleBurst(1);
      soundEngine.rouletteTick();
    }, 3700);
    pushTimer(() => {
      setRiffleBurst(2);
      soundEngine.rouletteTick();
    }, 3950);
    pushTimer(() => {
      setRiffleBurst(3);
      soundEngine.rouletteTick();
    }, 4200);

    pushTimer(() => {
      setIntroStage('deity_deal');
      setDealYouCount(0);
      setDealOppCount(0);
      let step = 0;
      const dealInterval = window.setInterval(() => {
        step += 1;
        if (step % 2 === 1) {
          setDealYouCount((c) => Math.min(27, c + 1));
          sound.flip();
        } else {
          setDealOppCount((c) => Math.min(27, c + 1));
        }
        if (step >= 54) {
          setDealYouCount(27);
          setDealOppCount(27);
          window.clearInterval(dealInterval);
        }
      }, 22);
      introIntervalsRef.current.push(dealInterval);
    }, 4500);

    // Act 2: 14 Relics Fan (5.8->7.9s) -> Spin Shuffle (7.9->8.4s) -> 7/7 Alternating Deal (~1.0s: 8.4->9.4s)
    pushTimer(() => {
      setIntroStage('relic_fan');
      soundEngine.relicActivate();
    }, 5800);

    pushTimer(() => {
      setIntroStage('relic_spin');
      soundEngine.rouletteTick();
    }, 7900);

    pushTimer(() => {
      setIntroStage('relic_split');
      setDealRelicYou(0);
      setDealRelicOpp(0);
      let rStep = 0;
      const relicInterval = window.setInterval(() => {
        rStep += 1;
        if (rStep % 2 === 1) {
          setDealRelicYou((c) => Math.min(7, c + 1));
          soundEngine.rouletteTick();
        } else {
          setDealRelicOpp((c) => Math.min(7, c + 1));
        }
        if (rStep >= 14) {
          setDealRelicYou(7);
          setDealRelicOpp(7);
          window.clearInterval(relicInterval);
        }
      }, 65);
      introIntervalsRef.current.push(relicInterval);
    }, 8400);

    pushTimer(() => {
      finishIntro();
    }, 9400);

    return () => {
      clearIntroTimers();
    };
  }, [stage, reducedMotion, state.round, state.lastResolution, clearIntroTimers, finishIntro]);

  // Step 2: stage === 'splash' — depends ONLY on [stage] so nothing cancels the 2100ms timer
  useEffect(() => {
    if (stage !== 'splash') return;
    if (latestStateRef.current.winner) {
      setStage('play');
      return;
    }
    soundEngine.whoosh();
    const id = window.setTimeout(
      () => {
        setStage('play');
      },
      getPrefersReducedMotion() ? 550 : 2100
    );
    return () => window.clearTimeout(id);
  }, [stage]);

  // Perimeter timer loop + <= 5s escalating beeps (active only during 'play' or Human 'domination_pick')
  useEffect(() => {
    const activeForTimer =
      stage === 'play' || (stage === 'domination_pick' && state.pendingTraitChooser === yourRole);
    if (!activeForTimer || !turnDeadlineMs || state.myLocked || state.winner) {
      lastAlertSecRef.current = null;
      return;
    }

    if (timerRoundRef.current !== state.round) {
      timerRoundRef.current = state.round;
      turnTotalMsRef.current = Math.max(5000, turnDeadlineMs - Date.now());
      lastAlertSecRef.current = null;
    }

    const tick = () => {
      const rem = Math.max(0, turnDeadlineMs - Date.now());
      setRemainingMs(rem);
      const sec = Math.ceil(rem / 1000);
      if (sec > 0 && sec <= 5 && sec !== lastAlertSecRef.current) {
        lastAlertSecRef.current = sec;
        soundEngine.lowTimeAlert(sec);
      }
    };

    tick();
    const id = window.setInterval(tick, 50);
    return () => window.clearInterval(id);
  }, [stage, state.pendingTraitChooser, yourRole, turnDeadlineMs, state.round, state.myLocked, state.winner]);

  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    if (state.winner === 'draw') {
      return { winner: 'draw', reason: `Tied ${myScore}–${oppScore} pts` };
    }
    const verb = state.winner === yourRole ? 'Won' : 'Lost';
    return {
      winner: state.winner,
      reason: `${verb} ${myScore}–${oppScore} pts${state.lastResolution ? ` · ${state.lastResolution.cards[state.winner].name}` : ''}`,
    };
  }, [state.winner, yourRole, myScore, oppScore, state.lastResolution]);

  const finalShowdownTotalMs = useMemo(() => {
    const r = state.lastResolution;
    if (!r || reducedMotion) return 3200;
    const hasClassAdv =
      getClassStatusForRole(r, 'A').kind !== 'none' ||
      getClassStatusForRole(r, 'B').kind !== 'none' ||
      (r.classBonus?.A ?? 0) > 0 ||
      (r.classBonus?.B ?? 0) > 0;
    const selfHasRelic = Boolean(r.relics?.[yourRole]);
    const oppHasRelic = Boolean(r.relics?.[oppRole]);
    return (
      2400 +
      (hasClassAdv ? 2400 : 0) +
      (selfHasRelic ? 2800 : 0) +
      (oppHasRelic ? 2800 : 0) +
      2400 +
      3320
    );
  }, [state.lastResolution, reducedMotion, yourRole, oppRole]);

  const { isResult, skip: skipResultReveal } = useRevealThenResult(winInfo, finalShowdownTotalMs, {
    onResult: onRevealComplete,
  });

  useEffect(() => {
    if (!state.winner) setReviewingBoard(false);
  }, [state.winner]);

  // Reset selection state cleanly on new round or if card leaves hand
  useEffect(() => {
    if (prevRoundRef.current !== state.round) {
      prevRoundRef.current = state.round;
      setSelectedCard(null);
      setSelectedRelic(undefined);
      setHoveredRelicId(null);
      setHoveredChoiceTrait(null);
      setLockedChoiceTrait(null);
      return;
    }
    if (selectedCard && !state.myHand.some((c) => c.id === selectedCard)) {
      setSelectedCard(null);
    }
  }, [state.round, state.myHand, selectedCard]);

  // Scoreboard delta pop
  useEffect(() => {
    const deltaYour = myScore - prevScoresRef.current[yourRole];
    const deltaOpp = oppScore - prevScoresRef.current[oppRole];
    prevScoresRef.current = { ...state.scores };

    if (deltaYour > 0) {
      setScorePop({ role: yourRole, delta: deltaYour, key: Date.now() });
      const t = window.setTimeout(() => setScorePop(null), 1250);
      return () => window.clearTimeout(t);
    }
    if (deltaOpp > 0) {
      setScorePop({ role: oppRole, delta: deltaOpp, key: Date.now() });
      const t = window.setTimeout(() => setScorePop(null), 1250);
      return () => window.clearTimeout(t);
    }
  }, [myScore, oppScore, state.scores, yourRole, oppRole]);

  // Step 5: stage === 'domination_pick'
  // 2.2s Demolition Explanation Pause -> Opponent Scanner / Human Pick (0.8s confirm) -> stage = 'splash'
  useEffect(() => {
    if (stage !== 'domination_pick') {
      setDemolitionNoticeActive(false);
      if (demolitionNoticeTimerRef.current !== null) {
        window.clearTimeout(demolitionNoticeTimerRef.current);
        demolitionNoticeTimerRef.current = null;
      }
      return;
    }
    if (latestStateRef.current.winner) {
      setStage('play');
      return;
    }

    setDemolitionNoticeActive(true);
    if (demolitionNoticeTimerRef.current !== null) {
      window.clearTimeout(demolitionNoticeTimerRef.current);
    }
    demolitionNoticeTimerRef.current = window.setTimeout(
      () => {
        demolitionNoticeTimerRef.current = null;
        setDemolitionNoticeActive(false);

        const cur = latestStateRef.current;
        const isOppDomRound =
          cur.pendingTraitChooser === oppRole ||
          Boolean(
            cur.lastResolution?.isDomination &&
              cur.lastResolution?.winner === oppRole &&
              demolitionOppHandledRoundRef.current < cur.round
          );

        if (isOppDomRound && demolitionOppHandledRoundRef.current < cur.round) {
          demolitionOppHandledRoundRef.current = cur.round;
          oppPickStartMsRef.current = Date.now();
          setOppChosenTrait(null);
          setOppScanIdx(0);
          setOppPickStage('scanning');
          soundEngine.rouletteTick();
        } else if (cur.pendingTraitChooser === null && !isOppDomRound) {
          setStage('splash');
        }
      },
      reducedMotion ? 350 : 2200
    );

    return () => {
      if (demolitionNoticeTimerRef.current !== null) {
        window.clearTimeout(demolitionNoticeTimerRef.current);
        demolitionNoticeTimerRef.current = null;
      }
    };
  }, [stage, oppRole, reducedMotion]);

  useEffect(() => {
    if (oppPickStage !== 'scanning') return;
    if (reducedMotion) {
      if (state.pendingTraitChooser === null) {
        setOppChosenTrait(state.trait);
        setOppPickStage('locked');
        soundEngine.formatLock();
      }
      return;
    }

    const hopId = window.setInterval(() => {
      setOppScanIdx((idx) => (idx + 1) % ALL_TRAITS.length);
      soundEngine.rouletteTick();
    }, 260);

    let finishId: number | null = null;
    if (state.pendingTraitChooser === null) {
      const elapsed = Date.now() - oppPickStartMsRef.current;
      const waitMs = Math.max(0, 2500 - elapsed);
      finishId = window.setTimeout(() => {
        setOppChosenTrait(state.trait);
        setOppScanIdx(ALL_TRAITS.indexOf(state.trait));
        setOppPickStage('locked');
        soundEngine.formatLock();
      }, waitMs);
    }

    return () => {
      window.clearInterval(hopId);
      if (finishId !== null) window.clearTimeout(finishId);
    };
  }, [oppPickStage, state.pendingTraitChooser, state.trait, reducedMotion]);

  useEffect(() => {
    if (oppPickStage !== 'locked') return;
    if (oppLockTimerRef.current !== null) window.clearTimeout(oppLockTimerRef.current);
    oppLockTimerRef.current = window.setTimeout(
      () => {
        setOppPickStage('idle');
        setOppChosenTrait(null);
        oppLockTimerRef.current = null;
        setStage('splash');
      },
      reducedMotion ? 350 : 1500
    );
    return () => {
      if (oppLockTimerRef.current !== null) {
        window.clearTimeout(oppLockTimerRef.current);
        oppLockTimerRef.current = null;
      }
    };
  }, [oppPickStage, reducedMotion]);

  useEffect(() => {
    if (!showWheel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowWheel(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showWheel]);

  useEffect(() => {
    return () => {
      clearChoreoTimers();
      if (humanLockTimerRef.current !== null) {
        window.clearTimeout(humanLockTimerRef.current);
      }
    };
  }, [clearChoreoTimers]);

  useEffect(() => {
    if (state.oppLocked && !prevOppLockedRef.current && stage === 'play') {
      soundEngine.cardRustle();
    }
    prevOppLockedRef.current = state.oppLocked;
  }, [state.oppLocked, stage]);

  // Step 4 -> Exit clash into 'play' (if winner/replay), 'domination_pick', or 'splash'
  const finishClashToNextStage = useCallback(
    (isReplay: boolean) => {
      setActiveShowdown(null);
      setShowdownStage('reveal');
      setClashFadingOut(false);
      isReplayRef.current = false;
      const cur = latestStateRef.current;
      if (isReplay || cur.winner) {
        setStage('play');
      } else if (cur.pendingTraitChooser) {
        setStage('domination_pick');
      } else if (
        cur.lastResolution?.isDomination &&
        cur.lastResolution?.winner === oppRole &&
        demolitionOppHandledRoundRef.current < cur.round
      ) {
        setStage('domination_pick');
      } else {
        setStage('splash');
      }
    },
    [oppRole]
  );

  const activeShowdownRef = useRef<ActiveShowdownSnapshot | null>(null);
  activeShowdownRef.current = activeShowdown;
  const reducedMotionRef = useRef<boolean>(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const finishClashRef = useRef(finishClashToNextStage);
  finishClashRef.current = finishClashToNextStage;
  const skipRevRef = useRef(skipResultReveal);
  skipRevRef.current = skipResultReveal;
  const yourRoleRef = useRef<PlayerRole>(yourRole);
  yourRoleRef.current = yourRole;
  const oppRoleRef = useRef<PlayerRole>(oppRole);
  oppRoleRef.current = oppRole;

  const startBattleSequence = useCallback(
    (r: RoundResolution, isReplay = false) => {
      clearChoreoTimers();
      isReplayRef.current = isReplay;
      setStage('clash');
      setClashFadingOut(false);
      setTableShake(false);
      setFlyScorePop(null);
      setShowdownStage('reveal');
      showdownSeqRef.current += 1;
      setActiveShowdown({
        roundId: `${r.round}-${isReplay ? 'replay' : 'live'}-${showdownSeqRef.current}`,
        res: r,
        isReplay,
      });
    },
    [clearChoreoTimers]
  );

  // Strict Sequential 5-Stage Showdown Timeline (depends ONLY on [activeShowdown?.roundId])
  useEffect(() => {
    const roundId = activeShowdown?.roundId;
    if (!roundId) return;
    const snap = activeShowdownRef.current;
    if (!snap) return;

    clearChoreoTimers();
    const r = snap.res;
    const yr = yourRoleRef.current;
    const or = oppRoleRef.current;
    const rm = reducedMotionRef.current;

    const hasClassAdvStep =
      getClassStatusForRole(r, 'A').kind !== 'none' ||
      getClassStatusForRole(r, 'B').kind !== 'none' ||
      (r.classBonus?.A ?? 0) > 0 ||
      (r.classBonus?.B ?? 0) > 0;
    const hasSelfRelic = Boolean(r.relics?.[yr]);
    const hasOppRelic = Boolean(r.relics?.[or]);

    const preTrait = r.originalTrait ?? r.trait;
    const hasTitanReveal =
      r.cards.A[preTrait] >= 95 ||
      r.cards.B[preTrait] >= 95 ||
      r.cards.A[r.trait] >= 95 ||
      r.cards.B[r.trait] >= 95;
    const knockoutMargin = Math.abs(r.finals.A - r.finals.B);

    if (rm) {
      setShowdownStage('result');
      setTableShake(false);
      if (hasTitanReveal) soundEngine.matchPointSwell();
      if (!winnerRef.current || snap.isReplay) {
        scheduleTimer(() => setClashFadingOut(true), 3000);
        scheduleTimer(() => finishClashRef.current(snap.isReplay), 3320);
      }
      return () => clearChoreoTimers();
    }

    let cursor = 0;

    // Stage 1: 'reveal' (2400ms hold — cards flip, names/classes/base stats ONLY)
    setShowdownStage('reveal');
    sound.flip();
    if (hasTitanReveal) {
      scheduleTimer(() => soundEngine.matchPointSwell(), 180);
    }
    cursor += 2400;

    // Stage 2: 'class_adv' (2400ms hold — skipped only if neither card has class advantage)
    if (hasClassAdvStep) {
      const tClass = cursor;
      scheduleTimer(() => {
        setShowdownStage('class_adv');
        soundEngine.statTick(1);
      }, tClass);
      cursor += 2400;
    }

    // Stage 3a: 'relic_self' (2800ms hold if player played a Relic)
    if (hasSelfRelic) {
      const tSelf = cursor;
      scheduleTimer(() => {
        setShowdownStage('relic_self');
        soundEngine.relicActivate();
      }, tSelf);
      cursor += 2800;
    }

    // Stage 3b: 'relic_opp' (2800ms hold if opponent played a Relic — strictly sequential)
    if (hasOppRelic) {
      const tOpp = cursor;
      scheduleTimer(() => {
        setShowdownStage('relic_opp');
        soundEngine.relicActivate();
      }, tOpp);
      cursor += 2800;
    }

    // Stage 4: 'math' (2400ms hold — clear single-trait breakdown equation + Tug-of-War bar)
    const tMath = cursor;
    scheduleTimer(() => {
      setShowdownStage('math');
      soundEngine.statTick(2);
    }, tMath);
    scheduleTimer(() => {
      soundEngine.statTick(3);
    }, tMath + 900);
    cursor += 2400;

    // Stage 5: 'result' (3000ms minimum hold + CONTINUE button)
    const tResult = cursor;
    scheduleTimer(() => {
      setShowdownStage('result');
      soundEngine.cardClashImpact();
      if (r.winner !== 'draw' && knockoutMargin >= 18) {
        soundEngine.matchPointSwell();
      }
      if (r.winner !== 'draw' && r.pointsAwarded > 0) {
        setFlyScorePop({ role: r.winner, points: r.pointsAwarded, key: Date.now() });
        scheduleTimer(() => setFlyScorePop(null), 700);
      }
      setTableShake(true);
      scheduleTimer(() => setTableShake(false), 260);
      scheduleTimer(() => {
        if (r.winner === yr) sound.matchChime();
        else if (r.winner === 'draw') sound.draw();
        else sound.missSound();
      }, 140);
    }, tResult);

    scheduleTimer(() => {
      if (!winnerRef.current || snap.isReplay) {
        setClashFadingOut(true);
      }
    }, tResult + 3000);

    scheduleTimer(() => {
      if (!winnerRef.current || snap.isReplay) {
        finishClashRef.current(snap.isReplay);
      }
    }, tResult + 3320);

    return () => clearChoreoTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeShowdown?.roundId]);

  // Step 3 -> Step 4: when state.lastResolution advances during 'play', enter 'clash'
  useEffect(() => {
    if (stage !== 'play') return;
    const r = state.lastResolution;
    if (!r || r.round <= lastResolvedRoundRef.current) return;
    lastResolvedRoundRef.current = r.round;
    startBattleSequence(r, false);
  }, [stage, state.lastResolution, startBattleSequence]);

  useEffect(() => {
    if (state.winner && state.winner !== prevWinnerRef.current) {
      if (state.winner === yourRole) sound.win();
      else if (state.winner === 'draw') sound.draw();
      else sound.lose();
    }
    prevWinnerRef.current = state.winner;
  }, [state.winner, yourRole]);

  const handleContinueFromClash = () => {
    if (stage !== 'clash') return;
    sound.click();
    clearChoreoTimers();
    const isReplay = isReplayRef.current;
    if (state.winner && !reviewingBoard && !isReplay) {
      skipRevRef.current();
      return;
    }
    finishClashToNextStage(isReplay);
  };

  const handleSkipAnimation = () => {
    if (stage !== 'clash') return;
    sound.click();
    clearChoreoTimers();
    const isReplay = isReplayRef.current;
    if (showdownStage === 'result') {
      if (state.winner && !reviewingBoard && !isReplay) {
        skipRevRef.current();
        return;
      }
      finishClashToNextStage(isReplay);
      return;
    }
    setShowdownStage('result');
    setTableShake(false);

    if (state.winner && !reviewingBoard && !isReplay) {
      skipRevRef.current();
    }
  };

  const handleReplayLastClash = () => {
    if (!state.lastResolution) return;
    sound.click();
    startBattleSequence(state.lastResolution, true);
  };

  const selectedCardObj = state.myHand.find((c) => c.id === selectedCard) ?? null;
  const selectedRelicObj = selectedRelic
    ? RELIC_CARDS.find((r) => r.id === selectedRelic) ?? null
    : null;
  const inspectedRelicObj: RelicCard | null = useMemo(() => {
    const id = hoveredRelicId ?? selectedRelic;
    return id ? RELIC_CARDS.find((r) => r.id === id) ?? null : null;
  }, [hoveredRelicId, selectedRelic]);

  const handleSelectHandCard = (cardId: string) => {
    if (stage !== 'play' || state.myLocked || state.winner) {
      return;
    }
    soundEngine.cardRustle();
    setSelectedCard((prev) => (prev === cardId ? null : cardId));
  };

  const handleToggleRelic = (rid: RelicId) => {
    if (stage !== 'play' || state.myLocked || state.winner) {
      return;
    }
    setSelectedRelic((prev) => {
      const next = prev === rid ? undefined : rid;
      if (next) soundEngine.relicAttachChime();
      else sound.tick();
      return next;
    });
  };

  const handleClashSubmit = () => {
    if (stage !== 'play' || !selectedCard || state.myLocked || state.winner) {
      return;
    }
    soundEngine.formatLock();
    onMove({ cardId: selectedCard, relicId: selectedRelic });
    setSelectedCard(null);
    setSelectedRelic(undefined);
  };

  const handleChooseNextTrait = (trait: GodTrait) => {
    if (
      stage !== 'domination_pick' ||
      demolitionNoticeActive ||
      state.pendingTraitChooser !== yourRole ||
      lockedChoiceTrait ||
      state.winner
    ) {
      return;
    }
    soundEngine.formatLock();
    setLockedChoiceTrait(trait);
    setHoveredChoiceTrait(null);
    onMove({ action: 'choose_trait', trait });
    if (humanLockTimerRef.current !== null) {
      window.clearTimeout(humanLockTimerRef.current);
    }
    humanLockTimerRef.current = window.setTimeout(
      () => {
        humanLockTimerRef.current = null;
        if (stageRef.current === 'domination_pick') {
          setStage('splash');
        }
      },
      reducedMotion ? 250 : 800
    );
  };

  const isTraitChoosingYou =
    stage === 'domination_pick' && !state.winner && state.pendingTraitChooser === yourRole;
  const isTraitChoosingOpp =
    stage === 'domination_pick' && !state.winner && oppPickStage !== 'idle';

  // Perimeter timer derived state (active during 'play' or Human 'domination_pick' after notice)
  const timerPausedByOverlay =
    stage === 'intro' || stage === 'splash' || demolitionNoticeActive || isTraitChoosingOpp;
  const timerProgress =
    state.myLocked || timerPausedByOverlay
      ? 1
      : Math.max(0, Math.min(1, remainingMs / Math.max(1, turnTotalMsRef.current)));
  const remainingSec = Math.ceil(remainingMs / 1000);
  const isCriticalTime = Boolean(
    stage === 'play' &&
      turnDeadlineMs &&
      !state.myLocked &&
      !state.winner &&
      remainingSec > 0 &&
      remainingSec <= 5
  );
  const timerStrokeColor =
    state.myLocked || timerPausedByOverlay
      ? '#32E6C5'
      : isCriticalTime
        ? '#F26457'
        : timerProgress > 0.5
          ? '#32E6C5'
          : timerProgress > 0.25
            ? '#E8A838'
            : '#F26457';

  const res = activeShowdown?.res ?? null;
  const preRelicTrait = res ? (res.originalTrait ?? res.trait) : state.trait;
  const isPreRelicStage = showdownStage === 'reveal' || showdownStage === 'class_adv';
  const displayTrait: GodTrait = res
    ? isPreRelicStage
      ? preRelicTrait
      : res.trait
    : state.trait;
  const traitTheme = TRAIT_THEME[displayTrait];
  const splashTheme = TRAIT_THEME[state.trait];

  const yourBase = res
    ? isPreRelicStage
      ? res.cards[yourRole][preRelicTrait]
      : (res.baseStats?.[yourRole] ?? res.cards[yourRole][res.trait])
    : 0;
  const oppBase = res
    ? isPreRelicStage
      ? res.cards[oppRole][preRelicTrait]
      : (res.baseStats?.[oppRole] ?? res.cards[oppRole][res.trait])
    : 0;
  const yourClassBonus = res?.classBonus?.[yourRole] ?? 0;
  const oppClassBonus = res?.classBonus?.[oppRole] ?? 0;
  const yourRelicMod = res ? res.finals[yourRole] - yourBase - yourClassBonus : 0;
  const oppRelicMod = res ? res.finals[oppRole] - oppBase - oppClassBonus : 0;

  const yourRelicUsed = res?.relics?.[yourRole]
    ? RELIC_CARDS.find((r) => r.id === res.relics![yourRole]) ?? null
    : null;
  const oppRelicUsed = res?.relics?.[oppRole]
    ? RELIC_CARDS.find((r) => r.id === res.relics![oppRole]) ?? null
    : null;

  const yourClassStatus = useMemo(
    () => (res ? getClassStatusForRole(res, yourRole) : null),
    [res, yourRole]
  );
  const oppClassStatus = useMemo(
    () => (res ? getClassStatusForRole(res, oppRole) : null),
    [res, oppRole]
  );

  const handDisplayTrait: GodTrait =
    isTraitChoosingYou && hoveredChoiceTrait ? hoveredChoiceTrait : state.trait;
  const handDisplayTheme = TRAIT_THEME[handDisplayTrait];

  const bestCardByTrait = useMemo(() => {
    const result = {} as Record<GodTrait, { peak: number; cardName: string; cardId: string }>;
    for (const t of ALL_TRAITS) {
      let best: GodCardType | null = null;
      for (const c of state.myHand) {
        if (!best || c[t] > best[t]) best = c;
      }
      result[t] = {
        peak: best ? best[t] : 0,
        cardName: best ? best.name : '—',
        cardId: best ? best.id : '',
      };
    }
    return result;
  }, [state.myHand]);

  const isJackpotPot = state.pot >= 2;
  const yourCardIsTitan = res ? res.cards[yourRole][displayTrait] >= 95 : false;
  const oppCardIsTitan = res ? res.cards[oppRole][displayTrait] >= 95 : false;
  const showOutcomeImpact = Boolean(res && showdownStage === 'result');
  const margin = res ? (res.margin ?? Math.abs(res.finals.A - res.finals.B)) : 0;
  const isPhotoFinish = Boolean(
    showOutcomeImpact && res && res.winner !== 'draw' && margin >= 1 && margin <= 3
  );
  const isDemolitionImpact = Boolean(
    showOutcomeImpact && res && res.winner !== 'draw' && margin >= 18
  );

  // Full-screen card motion: Angled stance -> Stage 5 Result Winner surge / Loser recoil & shatter
  const getStageCardMotion = (role: PlayerRole) => {
    const isLeft = role === yourRole;
    const baseStance = reducedMotion ? 0 : isLeft ? 6 : -6;
    if (!res || reducedMotion) {
      return { x: 0, y: 0, scale: 1, opacity: 1, rotate: 0, rotateY: 0 };
    }
    if (showdownStage !== 'result') {
      return { x: 0, y: 0, scale: 1, opacity: 1, rotate: 0, rotateY: baseStance };
    }
    if (res.winner === 'draw') {
      return {
        x: [isLeft ? 54 : -54, 0],
        y: 0,
        scale: [1.05, 1],
        opacity: 1,
        rotate: 0,
        rotateY: baseStance,
      };
    }
    const isWinner = res.winner === role;
    if (isWinner) {
      return {
        x: [isLeft ? 62 : -62, isLeft ? 18 : -18],
        y: -8,
        scale: margin >= 18 ? 1.12 : 1.09,
        opacity: 1,
        rotate: 0,
        rotateY: 0,
      };
    }
    return {
      x: isLeft ? -14 : 14,
      y: 10,
      scale: 0.92,
      opacity: 0.72,
      rotate: isLeft ? -3 : 3,
      rotateY: baseStance,
    };
  };

  // Animated Single-Trait Tug-of-War Bar ratio: starts at 50/50, surges to final ratio in 'math'/'result'
  const tugPercent = useMemo(() => {
    if (!res || (showdownStage !== 'math' && showdownStage !== 'result')) return 50;
    const yourRunning = res.finals[yourRole];
    const oppRunning = res.finals[oppRole];
    if (yourRunning === oppRunning) return 50;
    const diff = yourRunning - oppRunning;
    return Math.max(10, Math.min(90, 50 + diff * 1.4));
  }, [res, showdownStage, yourRole, oppRole]);

  const showFullScreenClash = Boolean(stage === 'clash' && res && !isResult);

  // Stage B: Fly-and-Dock Mini Relic Card tucked into bottom corner during 'math' and 'result'
  const renderDockedRelicMini = (role: PlayerRole, side: 'left' | 'right') => {
    if (!res || (showdownStage !== 'math' && showdownStage !== 'result')) return null;
    const relic = role === yourRole ? yourRelicUsed : oppRelicUsed;
    if (!relic) return null;

    const info = getShowdownRelicEffect(relic.id, role, res);
    const isLeft = side === 'left';
    const losingSideFade =
      showdownStage === 'result' && res.winner !== 'draw' && res.winner !== role;

    return (
      <motion.div
        key={`docked-relic-${role}-${res.round}`}
        initial={
          reducedMotion
            ? false
            : { scale: 1.45, opacity: 0, x: isLeft ? 150 : -150, y: -60, rotate: 0 }
        }
        animate={{
          scale: losingSideFade ? 0.9 : 1,
          opacity: losingSideFade ? 0.58 : 1,
          x: 0,
          y: 0,
          rotate: reducedMotion ? 0 : isLeft ? 6 : -6,
        }}
        transition={{ duration: 0.48, ease: KNOCKOUT_EASE }}
        className={`will-change-transform absolute -bottom-3 z-30 w-20 sm:w-24 rounded-xl border-2 overflow-visible shadow-2xl bg-[#0D1110] ${
          isLeft ? '-right-5 sm:-right-7' : '-left-5 sm:-left-7'
        } ${
          info.cancelled
            ? 'border-[#F26457]/85 grayscale brightness-75'
            : 'border-[#E8A838] shadow-[0_0_24px_rgba(232,168,56,0.45)]'
        }`}
      >
        {!reducedMotion && !info.cancelled && (
          <motion.div
            aria-hidden="true"
            initial={{ scale: 0.75, opacity: 0.95 }}
            animate={{ scale: 1.45, opacity: 0 }}
            transition={{ duration: 0.55, delay: 0.25, ease: 'easeOut' }}
            className="will-change-transform pointer-events-none absolute -inset-1 rounded-xl border-2 border-[#E8A838]"
          />
        )}
        <div className="relative rounded-t-[10px] overflow-hidden">
          <RelicArt relic={relic} />
          {info.cancelled && (
            <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
              <span className="px-1.5 py-0.5 rounded bg-[#251312] border border-[#F26457] text-[9px] font-black tracking-wider text-[#F26457] -rotate-12 line-through">
                CANCELLED
              </span>
            </div>
          )}
        </div>
        <div
          className={`px-1.5 py-1 text-center leading-tight border-t rounded-b-[10px] ${
            info.cancelled
              ? 'bg-[#251312] border-[#F26457]/60'
              : 'bg-[#14110B] border-[#E8A838]/60'
          }`}
        >
          <div className="text-[7px] sm:text-[8px] font-black uppercase tracking-tight text-[#F3F6F5] truncate">
            {relic.name}
          </div>
          <div
            className={`text-[8px] sm:text-[9px] font-black mt-0.2 truncate ${
              info.cancelled ? 'text-[#F26457] line-through' : 'text-[#E8A838]'
            }`}
          >
            {info.label}
          </div>
        </div>
      </motion.div>
    );
  };

  // Hero-sized Relic Power Spotlight Card (SINGLE dedicated inspector; zero floating duplicates)
  const renderHeroRelicCard = () => {
    if (state.myLocked) return null;
    const tag = inspectedRelicObj ? getRelicHeroTag(inspectedRelicObj.id, state.trait) : '';
    const previewDelta = inspectedRelicObj
      ? (() => {
          switch (inspectedRelicObj.id) {
            case 'zeus_bolt':
            case 'mjolnir':
            case 'shiva_trishula':
              return 12;
            case 'ruyi_staff':
              return selectedCardObj?.godClass === 'warrior' ? 14 : 10;
            case 'kusanagi_blade':
              return 10;
            case 'amrit_kalash':
            case 'horus_eye':
              return 8;
            case 'aegis_shield':
            case 'anubis_scales':
              return 6;
            default:
              return 0;
          }
        })()
      : 0;

    return (
      <AnimatePresence mode="wait" initial={false}>
        {!inspectedRelicObj ? (
          <motion.div
            key="hero-relic-empty"
            initial={reducedMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: CINEMATIC_EASE }}
            className="will-change-transform rounded-2xl bg-[#101615]/85 border border-dashed border-[#E8A838]/40 px-5 py-5 text-center text-base md:text-lg font-bold text-[#DCE5E2]"
          >
            Hover or tap any Special Relic below to read its power &amp; live boost.
          </motion.div>
        ) : (
          <motion.div
            key={`hero-relic-${inspectedRelicObj.id}`}
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: CINEMATIC_EASE }}
            className="will-change-transform rounded-2xl bg-[#101615]/95 border-2 border-[#E8A838]/80 p-4 sm:p-5 w-full flex items-center gap-4 sm:gap-5 shadow-2xl"
          >
            <div className="w-20 h-28 md:w-24 md:h-32 rounded-xl border-2 border-[#E8A838] overflow-hidden shrink-0 bg-[#0D1110] shadow-lg">
              <RelicArt relic={inspectedRelicObj} className="w-full h-full" />
            </div>
            <div className="min-w-0 flex-1 text-left space-y-2">
              <div className="font-grotesk text-2xl md:text-3xl font-black tracking-wide text-amber-300 leading-tight">
                {inspectedRelicObj.name}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-md bg-[#241C0E] border border-[#E8A838] text-sm font-bold uppercase tracking-wider text-amber-300">
                  {tag}
                </span>
                {selectedCardObj && previewDelta > 0 && (
                  <span className="px-3 py-1 rounded-md bg-[#102320] border border-[#32E6C5]/75 text-sm font-bold font-mono-tech tabular-nums text-[#32E6C5]">
                    {selectedCardObj[state.trait]} + {previewDelta} ={' '}
                    {selectedCardObj[state.trait] + previewDelta}
                  </span>
                )}
                {selectedRelic === inspectedRelicObj.id && (
                  <span className="px-3 py-1 rounded-md bg-[#32E6C5] text-sm font-bold uppercase text-[#0D1110]">
                    EQUIPPED
                  </span>
                )}
              </div>
              <p className="text-xl md:text-2xl font-bold text-white leading-snug">
                {inspectedRelicObj.description}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    );
  };

  // Sequential Stage 3a ('relic_self') / 3b ('relic_opp'): Enlarged Relic Card + BIG Power Banner
  const renderPhase2RelicFX = () => {
    if (!res || (showdownStage !== 'relic_self' && showdownStage !== 'relic_opp')) return null;
    const primaryOwner: PlayerRole = showdownStage === 'relic_self' ? yourRole : oppRole;
    const primaryRelic = showdownStage === 'relic_self' ? yourRelicUsed : oppRelicUsed;
    if (!primaryRelic) return null;

    const ownerIsYou = primaryOwner === yourRole;
    const info = getRelicHeadline(primaryRelic.id, primaryOwner, res, yourRole, opponentName);
    const powerMsg = getRelicPowerMessage(primaryRelic, primaryOwner, res, yourRole, opponentName);
    const impactTag = getShowdownRelicEffect(primaryRelic.id, primaryOwner, res).label;
    const id = primaryRelic.id;
    const isLightning = id === 'zeus_bolt' || id === 'mjolnir' || id === 'shiva_trishula';
    const isStaff = id === 'ruyi_staff';
    const isSpear = id === 'gungnir_spear';
    const isBlade = id === 'kusanagi_blade';
    const isHorus = id === 'horus_eye';
    const isAnubis = id === 'anubis_scales';
    const isAnkh = id === 'isis_ankh';
    const isChakra = id === 'sudarshana_chakra' && !info.blocked;
    const isPandora = id === 'pandora_box' && !info.blocked;
    const isAegis = id === 'aegis_shield' && !info.blocked;
    const isLoki = id === 'loki_trick' && !info.blocked;
    const isAmrit = id === 'amrit_kalash' && !info.blocked;

    return (
      <motion.div
        key={`relic-cutin-${res.round}-${primaryOwner}-${primaryRelic.id}`}
        initial={reducedMotion ? false : { scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={reducedMotion ? { opacity: 0 } : { scale: 0.94, opacity: 0 }}
        transition={SPRING_POP}
        className="will-change-transform pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center px-4"
      >
        {/* Distinct Short Visual Effect for Every Relic (GPU transform + opacity) */}
        {!reducedMotion && !info.blocked && isLightning && (
          <motion.div
            initial={{ y: -110, x: ownerIsYou ? -130 : 130, scale: 0.65, opacity: 1 }}
            animate={{ y: 20, scale: [1.5, 0.95], opacity: [1, 0] }}
            transition={{ duration: 0.65, ease: KNOCKOUT_EASE }}
            className="will-change-transform absolute text-6xl"
          >
            {id === 'mjolnir' ? '🔨' : id === 'shiva_trishula' ? '🔱' : '⚡'}
          </motion.div>
        )}

        {!reducedMotion && !info.blocked && isStaff && (
          <motion.div
            initial={{ x: ownerIsYou ? -40 : 40, scaleX: 0.4, opacity: 1 }}
            animate={{ x: ownerIsYou ? -180 : 180, scaleX: 2.3, opacity: 0 }}
            transition={{ duration: 0.65, ease: KNOCKOUT_EASE }}
            className="will-change-transform absolute w-32 h-2.5 rounded-full bg-gradient-to-r from-[#F26457] via-[#FDE047] to-[#E8A838]"
          />
        )}

        {!reducedMotion && !info.blocked && isSpear && (
          <motion.div
            initial={{ x: 0, rotate: ownerIsYou ? -155 : -25, scale: 0.7, opacity: 1 }}
            animate={{ x: ownerIsYou ? -180 : 180, scale: 1.3, opacity: 0 }}
            transition={{ duration: 0.6, ease: KNOCKOUT_EASE }}
            className="will-change-transform absolute text-5xl"
          >
            🔱
          </motion.div>
        )}

        {!reducedMotion && !info.blocked && isBlade && (
          <motion.div
            initial={{ scaleX: 0.2, rotate: -28, opacity: 1 }}
            animate={{ scaleX: 2.8, rotate: -28, opacity: 0 }}
            transition={{ duration: 0.55, ease: KNOCKOUT_EASE }}
            className="will-change-transform absolute w-44 h-1.5 rounded-full bg-gradient-to-r from-transparent via-white to-[#32E6C5]"
          />
        )}

        {!reducedMotion && !info.blocked && isHorus && (
          <motion.div
            initial={{ scale: 0.5, opacity: 0.95 }}
            animate={{ scale: 2.3, opacity: 0 }}
            transition={{ duration: 0.65, ease: 'easeOut' }}
            className="will-change-transform absolute w-28 h-28 rounded-full border-2 border-[#32E6C5]"
          />
        )}

        {!reducedMotion && !info.blocked && isAnubis && (
          <motion.div
            initial={{ rotate: -18, scale: 0.7, opacity: 1 }}
            animate={{ rotate: 18, scale: 1.25, opacity: 0 }}
            transition={{ duration: 0.65, ease: 'easeInOut' }}
            className="will-change-transform absolute text-5xl"
          >
            ⚖️
          </motion.div>
        )}

        {!reducedMotion && !info.blocked && isAnkh && (
          <motion.div
            initial={{ scale: 0.6, opacity: 0.95 }}
            animate={{ scale: 1.6, opacity: 0 }}
            transition={{ duration: 0.65, ease: 'easeOut' }}
            className="will-change-transform absolute text-5xl text-[#E8A838]"
          >
            ☥
          </motion.div>
        )}

        {!reducedMotion && isChakra && (
          <motion.div
            initial={{ x: 0, rotate: 0, scale: 0.85, opacity: 1 }}
            animate={{
              x: ownerIsYou ? 220 : -220,
              rotate: 540,
              scale: [0.95, 1.35, 0.95],
              opacity: [1, 1, 0],
            }}
            transition={{ duration: 0.68, ease: KNOCKOUT_EASE }}
            className="will-change-transform absolute w-16 h-16 rounded-full border-4 border-dashed border-[#F26457] bg-[#E8A838]/30"
          />
        )}

        {!reducedMotion && isPandora && (
          <motion.div
            initial={{ rotate: 0, scale: 0.8, opacity: 0.9 }}
            animate={{ rotate: 240, scale: [0.9, 1.28, 1] }}
            transition={{ duration: 0.7, ease: 'easeInOut' }}
            className="will-change-transform absolute w-52 h-52 rounded-full border-2 border-dashed border-[#C084FC]/70"
          />
        )}

        {!reducedMotion && isAegis && (
          <motion.div
            initial={{ scale: 0.35, opacity: 0.9 }}
            animate={{ scale: 1.45, opacity: 0 }}
            transition={{ duration: 0.68, ease: 'easeOut' }}
            className="will-change-transform absolute flex items-center justify-center"
          >
            <Shield className="w-40 h-40 text-[#32E6C5]/75" />
          </motion.div>
        )}

        {/* Enlarged Relic Spotlight Banner (slam 0.65->1.06->1 + golden sheen + text slide-in) */}
        <motion.div
          initial={reducedMotion ? false : { scale: 0.65, opacity: 0 }}
          animate={reducedMotion ? { scale: 1, opacity: 1 } : { scale: [0.65, 1.06, 1], opacity: 1 }}
          transition={{ duration: 0.4, ease: KNOCKOUT_EASE }}
          className="will-change-transform relative flex flex-col sm:flex-row items-center text-center sm:text-left gap-5 rounded-3xl bg-[#0B100F]/95 border-2 border-[#E8A838] px-7 py-6 shadow-2xl max-w-2xl w-full overflow-hidden"
        >
          {!reducedMotion && (
            <motion.div
              initial={{ x: -240, opacity: 0.9 }}
              animate={{ x: 640, opacity: 0 }}
              transition={{ duration: isAmrit ? 1.15 : 0.72, ease: 'easeInOut' }}
              className="will-change-transform pointer-events-none absolute inset-y-0 w-44 bg-gradient-to-r from-transparent via-[#E8A838]/35 to-transparent"
            />
          )}

          {/* Enlarged Relic Card */}
          <div className="flex items-center justify-center gap-3 shrink-0">
            <motion.div
              initial={reducedMotion ? false : { scale: 0.75, rotate: -6 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={SPRING_POP}
              className={`will-change-transform relative w-28 sm:w-36 md:w-40 rounded-xl border-2 overflow-hidden shadow-xl ${
                info.blocked
                  ? 'border-[#F26457] grayscale brightness-75'
                  : ownerIsYou
                    ? 'border-[#32E6C5]'
                    : 'border-[#E8A838]'
              }`}
            >
              <RelicArt relic={primaryRelic} />
              {info.blocked && (
                <div className="absolute inset-0 bg-black/70 flex items-center justify-center text-xs font-black text-[#F26457]">
                  CANCELLED!
                </div>
              )}
            </motion.div>
          </div>

          <motion.div
            initial={reducedMotion ? false : { y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.32, delay: 0.12, ease: KNOCKOUT_EASE }}
            className="will-change-transform min-w-0 flex-1 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span
                className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                  ownerIsYou
                    ? 'bg-[#102320] border border-[#32E6C5] text-[#32E6C5]'
                    : 'bg-[#241C0E] border border-[#E8A838] text-[#E8A838]'
                }`}
              >
                {ownerIsYou ? 'YOUR RELIC' : `${opponentName.toUpperCase()}'S RELIC`}
              </span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border ${
                  info.blocked
                    ? 'bg-[#251312] border-[#F26457] text-[#F26457]'
                    : 'bg-[#241C0E] border-[#E8A838] text-amber-300'
                }`}
              >
                {impactTag}
              </span>
            </div>

            <div className="font-grotesk text-2xl md:text-3xl font-black tracking-tight text-amber-300 leading-tight uppercase">
              {primaryRelic.name}
            </div>

            {isLoki ? (
              <motion.div
                initial={reducedMotion ? false : { rotateX: 0 }}
                animate={reducedMotion ? undefined : { rotateX: 360 }}
                transition={{ duration: 0.7, ease: KNOCKOUT_EASE }}
                className="will-change-transform text-lg md:text-xl font-black text-[#C084FC]"
              >
                {info.headline}
              </motion.div>
            ) : (
              <div
                className={`text-lg md:text-xl font-black ${
                  info.blocked ? 'text-[#F26457]' : 'text-[#32E6C5]'
                }`}
              >
                {info.headline}
              </div>
            )}

            <p className="text-lg md:text-xl font-bold text-white leading-snug">
              {powerMsg}
            </p>
          </motion.div>
        </motion.div>
      </motion.div>
    );
  };

  const renderMatchIntro = () => {
    if (stage !== 'intro' || introStage === 'done') return null;

    const isAct1 =
      introStage === 'deity_cascade' ||
      introStage === 'deity_converge' ||
      introStage === 'deity_riffle' ||
      introStage === 'deity_deal';

    return (
      <div className="fixed inset-0 w-screen h-screen z-50 bg-[#060A09]/92 backdrop-blur-md flex flex-col justify-between p-4 sm:p-6 overflow-hidden">
        {/* Top-Right Skip Intro Button */}
        <button
          type="button"
          onClick={() => {
            sound.click();
            finishIntro();
          }}
          className="fixed top-5 right-5 z-[60] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#141918] hover:bg-[#1E2624] border border-[#32E6C5]/50 text-xs font-bold text-[#F3F6F5] cursor-pointer"
        >
          <FastForward className="w-3.5 h-3.5 text-[#32E6C5]" aria-hidden="true" />
          Skip Intro
        </button>

        {isAct1 ? (
          <div className="relative w-full h-full flex flex-col items-center justify-between py-2">
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative z-10 text-center shrink-0"
            >
              <div className="text-xs font-black uppercase tracking-[0.28em] text-[#32E6C5]">
                Act I · Pantheon Deck
              </div>
              <h2 className="font-grotesk text-3xl sm:text-5xl font-black tracking-tight text-[#F3F6F5] mt-1">
                54 MYTHIC DEITIES
              </h2>
            </motion.div>

            {/* Full-Viewport Cascade -> Converge -> Wide Riffle -> Edge-to-Edge Deal */}
            <div className="relative flex-1 w-full flex items-center justify-center">
              {introStage === 'deity_cascade' && (
                <div className="w-screen flex flex-col justify-center gap-4 sm:gap-6">
                  {[0, 1].map((row) => {
                    const rowCards = SHOWCASE_DEITIES.slice(row * 8, row * 8 + 8);
                    const dir = row % 2 === 0 ? -1 : 1;
                    return (
                      <motion.div
                        key={row}
                        initial={{ x: `${dir * -16}vw`, opacity: 0 }}
                        animate={{ x: `${dir * 16}vw`, opacity: 1 }}
                        transition={{ duration: 3.1, ease: 'linear' }}
                        className="will-change-transform flex items-center justify-center gap-3 sm:gap-5"
                      >
                        {rowCards.map((card, idx) => (
                          <div
                            key={`${card.id}-${idx}`}
                            className="w-28 h-40 sm:w-44 sm:h-64 md:w-52 md:h-72 rounded-xl overflow-hidden border border-white/20 shrink-0 bg-[#141918] shadow-2xl"
                          >
                            <img
                              key={card.imageUrl}
                              src={card.imageUrl}
                              alt={card.name}
                              decoding="async"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ))}
                      </motion.div>
                    );
                  })}
                </div>
              )}

              {introStage === 'deity_converge' && (
                <div className="relative w-full h-full flex items-center justify-center">
                  {SHOWCASE_DEITIES.slice(0, 16).map((card, idx) => {
                    const angle = (idx / 16) * Math.PI * 2;
                    const startX = `${(Math.cos(angle) * 35).toFixed(1)}vw`;
                    const startY = `${(Math.sin(angle) * 26).toFixed(1)}vh`;
                    return (
                      <motion.div
                        key={`conv-${card.id}`}
                        initial={{ x: startX, y: startY, scale: 0.9, opacity: 0.95 }}
                        animate={{
                          x: 0,
                          y: 0,
                          scale: 0.92,
                          rotate: ((idx % 5) - 2) * 3,
                          opacity: 1,
                        }}
                        transition={{ duration: 0.45, delay: idx * 0.012, ease: CINEMATIC_EASE }}
                        className="will-change-transform absolute w-28 h-40 sm:w-44 sm:h-64 md:w-52 md:h-72"
                      >
                        <CardBack />
                      </motion.div>
                    );
                  })}
                </div>
              )}

              {introStage === 'deity_riffle' && (
                <div className="relative flex items-center justify-center w-full h-full">
                  <motion.div
                    key={`left-half-${riffleBurst}`}
                    initial={{ x: '-24vw', rotate: -12 }}
                    animate={{ x: ['-24vw', '-4vw', '-24vw'], rotate: [-12, -2, -12] }}
                    transition={{ duration: 0.24, ease: 'easeInOut' }}
                    className="will-change-transform absolute w-28 h-40 sm:w-44 sm:h-64 md:w-52 md:h-72"
                  >
                    <CardBack variant="mint" />
                  </motion.div>
                  <motion.div
                    key={`right-half-${riffleBurst}`}
                    initial={{ x: '24vw', rotate: 12 }}
                    animate={{ x: ['24vw', '4vw', '24vw'], rotate: [12, 2, 12] }}
                    transition={{ duration: 0.24, ease: 'easeInOut' }}
                    className="will-change-transform absolute w-28 h-40 sm:w-44 sm:h-64 md:w-52 md:h-72"
                  >
                    <CardBack variant="amber" />
                  </motion.div>
                  {[0, 1, 2, 3].map((f) => (
                    <motion.div
                      key={`flutter-${riffleBurst}-${f}`}
                      initial={{ y: -28, x: f % 2 === 0 ? '-12vw' : '12vw', opacity: 0.92, scale: 0.92 }}
                      animate={{ y: 0, x: 0, opacity: 0.25, scale: 1 }}
                      transition={{ duration: 0.2, delay: f * 0.04 }}
                      className="will-change-transform absolute w-28 h-40 sm:w-44 sm:h-64 md:w-52 md:h-72"
                    >
                      <CardBack />
                    </motion.div>
                  ))}
                </div>
              )}

              {introStage === 'deity_deal' && (
                <div className="relative flex flex-col items-center justify-between w-full h-full py-2">
                  {/* Live Opponent Deck Counter near Top Edge (0 -> 27) */}
                  <div className="relative z-20 px-5 py-2 rounded-full bg-[#241C0E]/95 border border-[#E8A838] text-xs sm:text-sm font-black tracking-wider text-[#E8A838] tabular-nums shadow-lg">
                    {opponentName.toUpperCase()}: {dealOppCount} / 27
                  </div>

                  {/* Full-Viewport Center Deck -> Top & Bottom Edge Streams */}
                  <div className="relative flex items-center justify-center w-full flex-1">
                    <div className="relative w-28 h-40 sm:w-44 sm:h-64 md:w-52 md:h-72 opacity-80">
                      <CardBack />
                    </div>

                    {Array.from({ length: 7 }).map((_, i) => (
                      <motion.div
                        key={`stream-you-${i}`}
                        initial={{ x: 0, y: 0, scale: 0.85, opacity: 0.95 }}
                        animate={{
                          x: `${(i - 3) * 10}vw`,
                          y: '38vh',
                          scale: 0.95,
                          opacity: 0,
                          rotate: (i - 3) * 5,
                        }}
                        transition={{ duration: 0.38, delay: i * 0.06, ease: CINEMATIC_EASE }}
                        className="will-change-transform absolute w-24 h-36 sm:w-36 sm:h-52 md:w-44 md:h-64"
                      >
                        <CardBack variant="mint" />
                      </motion.div>
                    ))}
                    {Array.from({ length: 7 }).map((_, i) => (
                      <motion.div
                        key={`stream-opp-${i}`}
                        initial={{ x: 0, y: 0, scale: 0.85, opacity: 0.95 }}
                        animate={{
                          x: `${(i - 3) * 10}vw`,
                          y: '-38vh',
                          scale: 0.95,
                          opacity: 0,
                          rotate: (i - 3) * -5,
                        }}
                        transition={{
                          duration: 0.38,
                          delay: i * 0.06 + 0.03,
                          ease: CINEMATIC_EASE,
                        }}
                        className="will-change-transform absolute w-24 h-36 sm:w-36 sm:h-52 md:w-44 md:h-64"
                      >
                        <CardBack variant="amber" />
                      </motion.div>
                    ))}

                    {/* Final 4 Large Hand Cards Fanning Wide Across Bottom Viewport Edge */}
                    <div className="absolute bottom-2 flex items-center justify-center gap-3 sm:gap-6 perspective-800">
                      {(state.myHand.length > 0 ? state.myHand.slice(0, 4) : SHOWCASE_DEITIES.slice(0, 4)).map(
                        (card, idx) => (
                          <motion.div
                            key={`hand-fan-${card.id}`}
                            initial={{
                              y: '-24vh',
                              x: `${(1.5 - idx) * 8}vw`,
                              rotateY: 180,
                              scale: 0.72,
                              opacity: 0,
                            }}
                            animate={{
                              y: 0,
                              x: 0,
                              rotateY: 0,
                              scale: 1,
                              rotate: (idx - 1.5) * 4,
                              opacity: 1,
                            }}
                            transition={{
                              duration: 0.48,
                              delay: 0.55 + idx * 0.08,
                              ease: CINEMATIC_EASE,
                            }}
                            className="will-change-transform relative w-24 h-36 sm:w-36 sm:h-52 md:w-44 md:h-64 preserve-3d rounded-xl shadow-2xl"
                          >
                            <div className="relative w-full h-full backface-hidden rounded-xl overflow-hidden border-2 border-[#32E6C5]/80">
                              <GodArt card={card} activeTrait={state.trait} />
                            </div>
                            <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-xl">
                              <CardBack variant="mint" />
                            </div>
                          </motion.div>
                        )
                      )}
                    </div>
                  </div>

                  {/* Live Your Deck Counter near Bottom Edge (0 -> 27) */}
                  <div className="relative z-20 px-5 py-2 rounded-full bg-[#102320]/95 border border-[#32E6C5] text-xs sm:text-sm font-black tracking-wider text-[#32E6C5] tabular-nums shadow-lg">
                    YOU: {dealYouCount} / 27
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Act 2: Full-Viewport 14 Ancient Relics Fan -> Spin Shuffle -> 7/7 Split */
          <div className="relative w-full h-full flex flex-col items-center justify-between py-2">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 m-auto w-[65vw] h-[65vw] max-w-[720px] max-h-[720px] rounded-full"
              style={{
                background: 'radial-gradient(circle, rgba(232,168,56,0.22) 0%, transparent 70%)',
              }}
            />

            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative z-10 text-center shrink-0"
            >
              <div className="text-xs font-black uppercase tracking-[0.28em] text-[#E8A838]">
                Act II · Split 7 &amp; 7
              </div>
              <h2 className="font-grotesk text-3xl sm:text-5xl font-black tracking-tight text-[#F3F6F5] mt-1">
                14 ANCIENT RELICS
              </h2>
            </motion.div>

            <div className="relative z-10 flex-1 w-full flex items-center justify-center px-2 sm:px-8">
              {introStage === 'relic_fan' && (
                <div className="grid grid-cols-7 gap-2 sm:gap-4 w-[90vw] max-w-[1320px]">
                  {RELIC_CARDS.map((relic, idx) => (
                    <motion.div
                      key={relic.id}
                      initial={{ scale: 0.65, y: 24, opacity: 0 }}
                      animate={{ scale: 1, y: 0, opacity: 1 }}
                      transition={{ duration: 0.35, delay: idx * 0.04, ease: CINEMATIC_EASE }}
                      className="will-change-transform rounded-xl border-2 border-[#E8A838]/75 overflow-hidden bg-[#141918] shadow-2xl"
                    >
                      <RelicArt relic={relic} />
                    </motion.div>
                  ))}
                </div>
              )}

              {introStage === 'relic_spin' && (
                <motion.div
                  initial={{ scale: 1.25, rotate: 0 }}
                  animate={{ scale: 1, rotate: 360 }}
                  transition={{ duration: 0.45, ease: CINEMATIC_EASE }}
                  className="will-change-transform relative w-28 h-40 sm:w-44 sm:h-64 md:w-52 md:h-72 rounded-2xl border-2 border-[#E8A838] overflow-hidden shadow-2xl"
                >
                  <RelicArt relic={RELIC_CARDS[0]} />
                </motion.div>
              )}

              {introStage === 'relic_split' && (
                <div className="relative flex flex-col items-center justify-between w-full h-full py-2">
                  {/* Live Opponent Relics Counter (0 -> 7) */}
                  <div className="relative z-20 px-5 py-2 rounded-full bg-[#241C0E]/95 border border-[#E8A838] text-xs sm:text-sm font-black tracking-wider text-[#E8A838] tabular-nums shadow-lg">
                    {opponentName.toUpperCase()} RELICS: {dealRelicOpp} / 7
                  </div>

                  <div className="relative flex items-center justify-center w-full flex-1">
                    <div className="relative w-28 h-40 sm:w-44 sm:h-64 md:w-52 md:h-72 rounded-2xl border-2 border-[#E8A838]/75 overflow-hidden opacity-80">
                      <RelicArt relic={RELIC_CARDS[0]} />
                    </div>

                    {Array.from({ length: 7 }).map((_, i) => (
                      <motion.div
                        key={`relic-you-${i}`}
                        initial={{ x: 0, y: 0, scale: 0.85, opacity: 1 }}
                        animate={{ x: `${(i - 3) * 10}vw`, y: '36vh', scale: 0.95, opacity: 0 }}
                        transition={{ duration: 0.42, delay: i * 0.065, ease: CINEMATIC_EASE }}
                        className="will-change-transform absolute w-24 h-36 sm:w-36 sm:h-52 md:w-44 md:h-64 rounded-xl border-2 border-[#32E6C5] overflow-hidden shadow-2xl"
                      >
                        <RelicArt relic={RELIC_CARDS[i]} />
                      </motion.div>
                    ))}
                    {Array.from({ length: 7 }).map((_, i) => (
                      <motion.div
                        key={`relic-opp-${i}`}
                        initial={{ x: 0, y: 0, scale: 0.85, opacity: 1 }}
                        animate={{ x: `${(i - 3) * 10}vw`, y: '-36vh', scale: 0.95, opacity: 0 }}
                        transition={{
                          duration: 0.42,
                          delay: i * 0.065 + 0.03,
                          ease: CINEMATIC_EASE,
                        }}
                        className="will-change-transform absolute w-24 h-36 sm:w-36 sm:h-52 md:w-44 md:h-64 rounded-xl border-2 border-[#E8A838] overflow-hidden shadow-2xl"
                      >
                        <RelicArt relic={RELIC_CARDS[i + 7]} />
                      </motion.div>
                    ))}
                  </div>

                  {/* Live Your Relics Counter (0 -> 7) */}
                  <div className="relative z-20 px-5 py-2 rounded-full bg-[#102320]/95 border border-[#32E6C5] text-xs sm:text-sm font-black tracking-wider text-[#32E6C5] tabular-nums shadow-lg">
                    YOUR RELICS: {dealRelicYou} / 7
                  </div>
                </div>
              )}
            </div>

            <div className="h-4 shrink-0" />
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full font-inter select-none">
      {/* EPIC 54-DEITY & 14-RELIC MATCH-START OPENING */}
      {renderMatchIntro()}

      {/* FULL-SCREEN PULSING RED LOW-TIME VIGNETTE (<= 5s) */}
      {isCriticalTime && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 animate-pulse"
          style={{
            boxShadow: 'inset 0 0 120px rgba(242, 100, 87, 0.6)',
          }}
        />
      )}

      {/* SLOW EVERY-ROUND TRAIT SPLASH (stage === 'splash', 2100ms timer depending ONLY on [stage]) */}
      {stage === 'splash' && !state.winner && (
        <div
          key={`splash-${state.round}-${state.trait}`}
          className={`${
            reducedMotion ? '' : 'animate-round-splash'
          } pointer-events-none fixed inset-0 z-[60] flex flex-col items-center justify-center p-4 bg-[#060A09]/78 backdrop-blur-md`}
          style={{
            backgroundImage: `radial-gradient(circle at 50% 50%, ${splashTheme.aura} 0%, rgba(6, 10, 9, 0.78) 65%)`,
          }}
        >
          <div
            className={`${
              reducedMotion ? '' : 'animate-round-splash-pop'
            } will-change-transform relative overflow-hidden text-center px-8 py-6`}
          >
            {!reducedMotion && (
              <div
                aria-hidden="true"
                className="animate-splash-shimmer pointer-events-none absolute inset-y-0 w-44 bg-gradient-to-r from-transparent via-white/30 to-transparent"
              />
            )}
            <div className="text-xs sm:text-sm font-black uppercase tracking-[0.3em] text-[#E8A838] mb-2">
              {state.suddenDeath
                ? '⚡ SUDDEN DEATH'
                : isJackpotPot
                  ? `🔥 JACKPOT · ${1 + state.pot} PTS UP FOR GRABS!`
                  : `ROUND ${state.round}`}
            </div>
            <div
              className="font-grotesk text-5xl sm:text-7xl font-black tracking-tight text-[#F3F6F5]"
              style={{ textShadow: `0 0 42px ${splashTheme.color}` }}
            >
              {splashTheme.title}
            </div>
          </div>
        </div>
      )}

      {/* FULL-SCREEN CINEMATIC CLASH STAGE (Strict Sequential 5-Stage Showdown) */}
      <AnimatePresence>
        {showFullScreenClash && res && (() => {
          const showBanner = showOutcomeImpact;
          const youWonRound = res.winner === yourRole;
          const oppWonRound = res.winner === oppRole;
          const isTieRound = res.winner === 'draw';
          const hasAnyRelic = Boolean(yourRelicUsed || oppRelicUsed);
          const yourFinalBase = res.baseStats?.[yourRole] ?? res.cards[yourRole][res.trait];
          const oppFinalBase = res.baseStats?.[oppRole] ?? res.cards[oppRole][res.trait];

          const bannerBg = !showBanner
            ? ''
            : youWonRound
              ? 'bg-gradient-to-r from-[#081A17] via-[#0F332C] to-[#081A17] border-y border-[#32E6C5]/75'
              : oppWonRound
                ? 'bg-gradient-to-r from-[#1A1408] via-[#34260C] to-[#1A1408] border-y border-[#E8A838]/75'
                : 'bg-gradient-to-r from-[#111615] via-[#1C2422] to-[#111615] border-y border-[#8C9895]/60';

          const yourDisplayedTotal = (() => {
            if (showdownStage === 'reveal') return yourBase;
            if (showdownStage === 'class_adv') return yourBase + yourClassBonus;
            if (showdownStage === 'relic_self') {
              const selfBonus =
                yourRelicUsed?.id === 'sudarshana_chakra' ? 0 : yourRelicMod;
              return yourFinalBase + yourClassBonus + selfBonus;
            }
            return res.finals[yourRole];
          })();

          const oppDisplayedTotal = (() => {
            if (showdownStage === 'reveal') return oppBase;
            if (showdownStage === 'class_adv') return oppBase + oppClassBonus;
            if (showdownStage === 'relic_self') {
              const selfDrainOnOpp =
                yourRelicUsed?.id === 'sudarshana_chakra' && !res.relicBlocked?.[yourRole]
                  ? oppRelicMod
                  : 0;
              return oppFinalBase + oppClassBonus + selfDrainOnOpp;
            }
            return res.finals[oppRole];
          })();

          const renderOverheadClassBanner = (
            status: ReturnType<typeof getClassStatusForRole> | null,
            role: PlayerRole,
            isYouSide: boolean
          ) => {
            if (showdownStage !== 'class_adv' || !status || status.kind === 'none') return null;
            const isNullified = status.kind === 'nullified';
            const isSpear = status.kind === 'spear';
            return (
              <motion.div
                key={`class-winged-${role}-${res.round}`}
                initial={reducedMotion ? false : { y: -18, scale: 0.78, opacity: 0 }}
                animate={{ y: 0, scale: 1, opacity: 1 }}
                transition={CARD_SPRING}
                className={`will-change-transform z-30 inline-flex flex-col items-center rounded-2xl border-2 px-4 py-2 text-center shadow-2xl ${
                  isNullified
                    ? 'border-[#F26457] bg-gradient-to-b from-[#291312] to-[#140A0A]'
                    : isYouSide
                      ? 'border-[#32E6C5] bg-gradient-to-b from-[#112B26] to-[#0A1513]'
                      : 'border-[#E8A838] bg-gradient-to-b from-[#2A200E] to-[#130E07]'
                }`}
              >
                <span className="text-xs sm:text-sm font-black uppercase tracking-[0.2em] text-amber-300">
                  {isNullified
                    ? '⚖️ CLASS NULLIFIED'
                    : isSpear
                      ? '🔱 SPEAR CLASS ADVANTAGE'
                      : '⚔️ CLASS ADVANTAGE'}
                </span>
                <span className="text-lg md:text-xl font-extrabold uppercase tracking-wide text-white whitespace-nowrap">
                  {isNullified
                    ? `${status.myClass} VS ${status.oppClass} · 0`
                    : `${status.myClass} BEATS ${status.oppClass}  +8`}
                </span>
              </motion.div>
            );
          };

          const classStrikeDir =
            showdownStage === 'class_adv'
              ? yourClassBonus > 0
                ? 'right'
                : oppClassBonus > 0
                  ? 'left'
                  : null
              : null;

          return (
            <motion.div
              key={`showdown-overlay-${activeShowdown?.roundId ?? res.round}`}
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{
                opacity: clashFadingOut ? 0 : 1,
                x: !reducedMotion && tableShake ? [-4, 4, -2, 2, 0] : 0,
              }}
              exit={{ opacity: 0 }}
              transition={{
                opacity: { duration: 0.32, ease: CINEMATIC_EASE },
                x: { duration: 0.24, ease: 'easeOut' },
              }}
              className="will-change-transform fixed inset-0 z-50 bg-[#060A09]/84 backdrop-blur-md flex flex-col justify-between py-3 sm:py-4 overflow-y-auto min-[900px]:overflow-hidden"
            >
          {/* Top Bar: Round + Trait Pill | Skip >> */}
          <div className="w-full px-4 sm:px-8 flex items-center justify-between gap-3 shrink-0">
            <div
              className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full border ${traitTheme.badgeBg} ${traitTheme.badgeBorder} ${traitTheme.textClass} text-xs font-black tracking-wider`}
            >
              <span>ROUND {res.round} / {TOTAL_ROUNDS}</span>
              <span>·</span>
              <span>{traitTheme.icon}</span>
              <span>{traitTheme.label} CLASH</span>
              {res.originalTrait && res.originalTrait !== res.trait && !isPreRelicStage && (
                <span className="text-[#E8A838]">
                  ({res.originalTrait.toUpperCase()}→{res.trait.toUpperCase()})
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleSkipAnimation}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#141918] hover:bg-[#1E2624] border border-[#252D2B] text-xs font-bold text-[#F3F6F5] cursor-pointer"
            >
              <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
              Skip
            </button>
          </div>

          {/* Enlarged Side-by-Side Showdown Arena */}
          <div className="relative w-full max-w-6xl grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-8">
            {/* LEFT: YOUR ENLARGED CARD + PLAYED RELIC BESIDE IT */}
            <div className="flex flex-col items-center gap-3">
              <div className="min-h-[26px] flex items-center justify-center">
                {(clashPhase === 'calc' || clashPhase === 'clash') &&
                  calcStep >= 1 &&
                  yourClassStatus &&
                  yourClassStatus.kind !== 'none' && (
                    <motion.div
                      initial={reducedMotion ? false : { scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={SPRING_POP}
                      className={`will-change-transform px-3 py-1 rounded-full border text-xs font-black ${
                        yourClassStatus.kind === 'nullified'
                          ? 'bg-[#251312] border-[#F26457] text-[#F26457] line-through'
                          : 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                      }`}
                    >
                      {yourClassStatus.kind === 'nullified'
                        ? 'CLASS NULLIFIED (0)'
                        : yourClassStatus.kind === 'spear'
                          ? '🔱 SPEAR CLASS ADVANTAGE +8'
                          : '⚡ CLASS ADVANTAGE +8'}
                    </motion.div>
                  )}
              </div>

              <div className="flex items-center justify-center gap-2 sm:gap-4">
                {renderShowdownRelicSide(yourRole, 'left')}

                <div className="relative w-36 sm:w-52 aspect-[2/3] perspective-800">
                  {/* Pulsing Mint Aura + Rising Sparks behind Your Card */}
                  {!reducedMotion && (
                    <motion.div
                      aria-hidden="true"
                      animate={{ scale: [1, 1.09, 1], opacity: [0.45, 0.78, 0.45] }}
                      transition={{ duration: 2.8, ease: 'easeInOut', repeat: Infinity }}
                      className="will-change-transform pointer-events-none absolute -inset-5 rounded-3xl"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(50, 230, 197, 0.35) 0%, transparent 72%)',
                      }}
                    />
                  )}
                  {!reducedMotion && clashPhase !== 'clash' && (
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                      {[0, 1, 2].map((sp) => (
                        <motion.span
                          key={`spark-you-${sp}`}
                          animate={{ y: [0, -38], opacity: [0, 0.9, 0], scale: [0.6, 1.15, 0.4] }}
                          transition={{
                            duration: 1.9 + sp * 0.4,
                            delay: sp * 0.5,
                            repeat: Infinity,
                            ease: 'easeOut',
                          }}
                          style={{ left: `${22 + sp * 28}%`, bottom: `${12 + sp * 18}%` }}
                          className="will-change-transform absolute w-1.5 h-1.5 rounded-full bg-[#32E6C5]"
                        />
                      ))}
                    </div>
                  )}

                  {/* Continuous Living Floating/Breathing Stance Wrapper */}
                  <motion.div
                    animate={
                      !reducedMotion && clashPhase !== 'clash'
                        ? { y: [-4, 4, -4], rotate: [-0.8, 0.8, -0.8] }
                        : { y: 0, rotate: 0 }
                    }
                    transition={
                      !reducedMotion && clashPhase !== 'clash'
                        ? { duration: 3.2, ease: 'easeInOut', repeat: Infinity }
                        : { duration: 0.2 }
                    }
                    className="will-change-transform relative w-full h-full preserve-3d"
                  >
                    <motion.div
                      key={`stage-you-${res.round}`}
                      initial={reducedMotion ? false : { rotateY: 180 }}
                      animate={getStageCardMotion(yourRole)}
                      transition={
                        clashPhase === 'flip'
                          ? { duration: 0.45, ease: KNOCKOUT_EASE }
                          : clashPhase === 'clash'
                            ? { duration: 0.55, ease: 'easeOut' }
                            : SPRING_HAND
                      }
                      className={`will-change-transform relative w-full h-full rounded-2xl preserve-3d ${
                        clashPhase === 'clash' && clashBeat === 'impact' && res.winner === yourRole
                          ? isDemolitionImpact
                            ? 'ring-4 ring-[#E8A838]'
                            : 'ring-4 ring-[#32E6C5]'
                          : yourCardIsTitan
                            ? 'ring-2 ring-[#E8A838]'
                            : ''
                      }`}
                    >
                      <div
                        className={`relative w-full h-full backface-hidden rounded-2xl overflow-hidden transition-[filter] duration-500 ${
                          clashPhase === 'clash' &&
                          clashBeat === 'impact' &&
                          res.winner === oppRole
                            ? 'grayscale'
                            : ''
                        }`}
                      >
                        <GodArt card={res.cards[yourRole]} activeTrait={displayTrait} />
                      </div>
                      {!reducedMotion && (
                        <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl">
                          <CardBack variant="mint" />
                        </div>
                      )}
                    </motion.div>
                  </motion.div>
                </div>
              </div>

              {/* Base stat during flip, or live step-by-step equation during calc/clash */}
              {clashPhase === 'flip' ? (
                <div className="px-3 py-1 rounded-lg bg-[#141918] border border-white/20 font-mono-tech text-lg font-black text-[#F3F6F5]">
                  {traitTheme.icon} {yourBase}
                </div>
              ) : (
                renderStageEquation(
                  yourRole,
                  yourBase,
                  yourClassBonus,
                  yourRelicMod,
                  res.finals[yourRole],
                  '#32E6C5'
                )
              )}
            </div>

            {/* CENTER: ENLARGED VS + 3 KNOCKOUT IMPACT TIERS + REACTIVE TUG-OF-WAR BAR */}
            <div className="flex flex-col items-center gap-3 relative min-w-[140px] sm:min-w-[230px]">
              {!reducedMotion && clashPhase === 'clash' && clashBeat === 'impact' && (
                <>
                  <motion.div
                    key={`stage-shock-${res.round}`}
                    initial={{ scale: 0.4, opacity: 0.95 }}
                    animate={{ scale: isDemolitionImpact ? 4.1 : 3.1, opacity: 0 }}
                    transition={{ duration: isDemolitionImpact ? 0.65 : 0.5, ease: 'easeOut' }}
                    className={`will-change-transform pointer-events-none absolute inset-0 m-auto w-20 h-20 rounded-full border-4 ${
                      isDemolitionImpact ? 'border-[#F26457]' : 'border-[#E8A838]'
                    }`}
                  />
                  {isDemolitionImpact && (
                    <motion.div
                      key={`stage-gold-shock-${res.round}`}
                      initial={{ scale: 0.3, opacity: 0.9 }}
                      animate={{ scale: 4.8, opacity: 0 }}
                      transition={{ duration: 0.72, delay: 0.08, ease: 'easeOut' }}
                      className="will-change-transform pointer-events-none absolute inset-0 m-auto w-20 h-20 rounded-full border-4 border-[#E8A838]"
                    />
                  )}
                </>
              )}

              {/* 3 Knockout Impact Tiers: PHOTO FINISH (1-3) | KNOCKOUT (4-17) | DEMOLITION (>=18) */}
              {showOutcomeImpact && res.winner !== 'draw' && (
                <motion.div
                  initial={reducedMotion ? false : { scale: 1.75, rotate: -14, opacity: 0 }}
                  animate={{ scale: 1, rotate: isPhotoFinish ? 0 : -4, opacity: 1 }}
                  transition={SPRING_POP}
                  className={`will-change-transform z-30 px-4 py-1.5 rounded-xl font-grotesk font-black tracking-wider border-2 border-white/75 shadow-2xl whitespace-nowrap ${
                    isDemolitionImpact
                      ? 'bg-gradient-to-r from-[#F26457] via-[#E8A838] to-[#FDE047] text-[#0D1110] text-lg sm:text-xl'
                      : isPhotoFinish
                        ? 'bg-[#0D1110] border-[#32E6C5] text-[#32E6C5] text-sm sm:text-base'
                        : 'bg-gradient-to-r from-[#F26457] to-[#E8A838] text-[#0D1110] text-base sm:text-lg'
                  }`}
                >
                  {isDemolitionImpact
                    ? `🔥 DEMOLITION! (+${margin})`
                    : isPhotoFinish
                      ? '⚡ PHOTO FINISH!'
                      : '💥 KNOCKOUT!'}
                </motion.div>
              )}

              <motion.div
                animate={
                  !reducedMotion
                    ? { scale: [1, 1.07, 1] }
                    : undefined
                }
                transition={{ duration: 2.2, ease: 'easeInOut', repeat: Infinity }}
                className="will-change-transform w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#141918] border-2 border-[#E8A838] flex items-center justify-center font-grotesk font-black text-xl sm:text-2xl text-[#E8A838] shadow-[0_0_32px_rgba(232,168,56,0.35)]"
              >
                VS
              </motion.div>

              {/* Reactive Horizontal VS Power Tug-of-War Bar with crackling split spark */}
              {(clashPhase === 'calc' || clashPhase === 'clash') && (
                <div className="w-44 sm:w-56 flex flex-col gap-1.5">
                  <div className="relative h-2.5 w-full rounded-full bg-[#E8A838] border border-white/20 overflow-visible">
                    <div className="absolute inset-0 rounded-full overflow-hidden">
                      <motion.div
                        animate={{ scaleX: tugPercent / 100 }}
                        transition={{ duration: 0.38, ease: KNOCKOUT_EASE }}
                        style={{ transformOrigin: 'left' }}
                        className="will-change-transform h-full w-full bg-[#32E6C5]"
                      />
                    </div>
                    {/* Crackling Split Spark at tugPercent (strictly GPU transform X) */}
                    <motion.div
                      animate={{ x: `${tugPercent}%` }}
                      transition={{ duration: 0.38, ease: KNOCKOUT_EASE }}
                      className="will-change-transform pointer-events-none absolute inset-y-0 left-0 w-full flex items-center"
                    >
                      <div className="-translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#E8A838] shadow-[0_0_12px_#FFFFFF]" />
                    </motion.div>
                  </div>
                  <div className="flex justify-between text-[10px] font-black uppercase text-[#8C9895]">
                    <span className="text-[#32E6C5]">YOU</span>
                    <span className="text-[#E8A838]">{opponentName}</span>
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT: OPPONENT ENLARGED CARD + PLAYED RELIC BESIDE IT */}
            <div className="flex flex-col items-center gap-3">
              <div className="min-h-[26px] flex items-center justify-center">
                {(clashPhase === 'calc' || clashPhase === 'clash') &&
                  calcStep >= 1 &&
                  oppClassStatus &&
                  oppClassStatus.kind !== 'none' && (
                    <motion.div
                      initial={reducedMotion ? false : { scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={SPRING_POP}
                      className={`will-change-transform px-3 py-1 rounded-full border text-xs font-black ${
                        oppClassStatus.kind === 'nullified'
                          ? 'bg-[#251312] border-[#F26457] text-[#F26457] line-through'
                          : 'bg-[#241C0E] border-[#E8A838] text-[#E8A838]'
                      }`}
                    >
                      {oppClassStatus.kind === 'nullified'
                        ? 'CLASS NULLIFIED (0)'
                        : oppClassStatus.kind === 'spear'
                          ? '🔱 SPEAR CLASS ADVANTAGE +8'
                          : '⚡ CLASS ADVANTAGE +8'}
                    </motion.div>
                  )}
              </div>

              <div className="flex items-center justify-center gap-2 sm:gap-4">
                <div className="relative w-36 sm:w-52 aspect-[2/3] perspective-800">
                  {/* Pulsing Amber Aura + Rising Sparks behind Opponent Card */}
                  {!reducedMotion && (
                    <motion.div
                      aria-hidden="true"
                      animate={{ scale: [1, 1.09, 1], opacity: [0.45, 0.78, 0.45] }}
                      transition={{ duration: 2.8, delay: 0.4, ease: 'easeInOut', repeat: Infinity }}
                      className="will-change-transform pointer-events-none absolute -inset-5 rounded-3xl"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(232, 168, 56, 0.35) 0%, transparent 72%)',
                      }}
                    />
                  )}
                  {!reducedMotion && clashPhase !== 'clash' && (
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                      {[0, 1, 2].map((sp) => (
                        <motion.span
                          key={`spark-opp-${sp}`}
                          animate={{ y: [0, -38], opacity: [0, 0.9, 0], scale: [0.6, 1.15, 0.4] }}
                          transition={{
                            duration: 2.0 + sp * 0.35,
                            delay: sp * 0.55,
                            repeat: Infinity,
                            ease: 'easeOut',
                          }}
                          style={{ left: `${20 + sp * 28}%`, bottom: `${14 + sp * 16}%` }}
                          className="will-change-transform absolute w-1.5 h-1.5 rounded-full bg-[#E8A838]"
                        />
                      ))}
                    </div>
                  )}

                  {/* Continuous Living Floating/Breathing Stance Wrapper */}
                  <motion.div
                    animate={
                      !reducedMotion && clashPhase !== 'clash'
                        ? { y: [4, -4, 4], rotate: [0.8, -0.8, 0.8] }
                        : { y: 0, rotate: 0 }
                    }
                    transition={
                      !reducedMotion && clashPhase !== 'clash'
                        ? { duration: 3.2, ease: 'easeInOut', repeat: Infinity }
                        : { duration: 0.2 }
                    }
                    className="will-change-transform relative w-full h-full preserve-3d"
                  >
                    <motion.div
                      key={`stage-opp-${res.round}`}
                      initial={reducedMotion ? false : { rotateY: 180 }}
                      animate={getStageCardMotion(oppRole)}
                      transition={
                        clashPhase === 'flip'
                          ? { duration: 0.45, ease: KNOCKOUT_EASE }
                          : clashPhase === 'clash'
                            ? { duration: 0.55, ease: 'easeOut' }
                            : SPRING_HAND
                      }
                      className={`will-change-transform relative w-full h-full rounded-2xl preserve-3d ${
                        clashPhase === 'clash' && clashBeat === 'impact' && res.winner === oppRole
                          ? 'ring-4 ring-[#E8A838]'
                          : oppCardIsTitan
                            ? 'ring-2 ring-[#E8A838]'
                            : ''
                      }`}
                    >
                      <div
                        className={`relative w-full h-full backface-hidden rounded-2xl overflow-hidden transition-[filter] duration-500 ${
                          clashPhase === 'clash' &&
                          clashBeat === 'impact' &&
                          res.winner === yourRole
                            ? 'grayscale'
                            : ''
                        }`}
                      >
                        <GodArt card={res.cards[oppRole]} activeTrait={displayTrait} />
                      </div>
                      {!reducedMotion && (
                        <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl">
                          <CardBack variant="amber" />
                        </div>
                      )}
                    </motion.div>
                  </motion.div>
                </div>

                {renderShowdownRelicSide(oppRole, 'right')}
              </div>

              {clashPhase === 'flip' ? (
                <div className="px-3 py-1 rounded-lg bg-[#141918] border border-white/20 font-mono-tech text-lg font-black text-[#F3F6F5]">
                  {traitTheme.icon} {oppBase}
                </div>
              ) : (
                renderStageEquation(
                  oppRole,
                  oppBase,
                  oppClassBonus,
                  oppRelicMod,
                  res.finals[oppRole],
                  '#E8A838'
                )
              )}
            </div>

            {/* PHASE 2 OVERLAY: FULL-SCREEN RELIC CUT-IN & KINETIC FX */}
            <AnimatePresence>{renderPhase2RelicFX()}</AnimatePresence>
          </div>

          {/* Phase 4 Outcome Victory Banner + "+18 Demolition" Callout */}
          <div className="mt-6 min-h-[68px] flex flex-col items-center justify-center gap-2">
            {showOutcomeImpact && (
              <>
                <motion.div
                  initial={reducedMotion ? false : { y: 12, scale: 0.9, opacity: 0 }}
                  animate={{ y: 0, scale: 1, opacity: 1 }}
                  transition={SPRING_POP}
                  className={`will-change-transform inline-flex items-center gap-2 px-6 py-2 rounded-full border-2 text-sm sm:text-base font-black tracking-wide shadow-2xl ${
                    res.winner === yourRole
                      ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                      : res.winner === 'draw'
                        ? 'bg-[#241C0E] border-[#E8A838] text-[#E8A838]'
                        : 'bg-[#251312] border-[#F26457] text-[#F26457]'
                  }`}
                >
                  {res.winner === 'draw' ? (
                    <span>EVEN CLASH · +1 TO POT</span>
                  ) : (
                    <>
                      <Trophy className="w-4 h-4 shrink-0" />
                      <span>
                        {res.cards[res.winner].name.toUpperCase()} WINS +{res.pointsAwarded} PT
                        {res.pointsAwarded > 1 ? 'S' : ''}
                      </span>
                    </>
                  )}
                </motion.div>

                {isDemolitionImpact && !state.winner && (
                  <motion.div
                    initial={reducedMotion ? false : { y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={SPRING_POP}
                    className="will-change-transform px-4 py-1 rounded-full bg-[#241C0E]/95 border border-[#E8A838]/75 text-xs sm:text-sm font-extrabold text-[#F3F6F5] shadow-lg"
                  >
                    {res.winner === yourRole
                      ? "Crushing victory! Pick the next round's clash trait."
                      : `Crushing blow! ${opponentName} gets to pick the next trait.`}
                  </motion.div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Full-Viewport Obsidian Battlemat */}
      <motion.div
        animate={!reducedMotion && tableShake ? { x: [-4, 4, -2, 2, 0] } : { x: 0 }}
        transition={{ duration: 0.26, ease: 'easeOut' }}
        className={`will-change-transform relative w-full rounded-[24px] border-2 bg-[#0D1110] p-4 sm:p-6 overflow-hidden transition-colors duration-500 ${
          isJackpotPot
            ? 'border-[#E8A838] shadow-[0_0_50px_-6px_rgba(232,168,56,0.55),inset_0_0_60px_rgba(232,168,56,0.12)]'
            : 'border-[#252D2B] shadow-[0_24px_70px_-20px_rgba(0,0,0,0.9)]'
        }`}
        style={{
          backgroundImage: `radial-gradient(circle at 50% 42%, ${traitTheme.glow} 0%, #141918 55%, #0D1110 100%)`,
        }}
        onClick={state.winner && !isResult && clashPhase === 'idle' ? skipResultReveal : undefined}
      >
        {/* Engraved Celestial Compass Watermark */}
        <svg
          viewBox="0 0 400 400"
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] h-[420px] text-[#E8A838]/[0.05]"
          fill="none"
        >
          <circle cx="200" cy="200" r="175" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="200" cy="200" r="140" stroke="currentColor" strokeWidth="1" strokeDasharray="6 6" />
          <circle cx="200" cy="200" r="85" stroke="currentColor" strokeWidth="1" />
          <path d="M200 15v370M15 200h370M68 68l264 264M332 68L68 332" stroke="currentColor" strokeWidth="0.9" />
        </svg>

        {/* TOP COMPACT BAR */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border ${traitTheme.badgeBg} ${traitTheme.badgeBorder} ${traitTheme.textClass} text-xs font-black tracking-wider`}
            >
              <span className="text-[#F3F6F5] tabular-nums">
                {state.winner
                  ? state.winner === yourRole
                    ? 'VICTORY'
                    : state.winner === 'draw'
                      ? 'DRAW'
                      : 'DEFEAT'
                  : state.suddenDeath
                    ? '⚡ SD'
                    : `R${state.round}/${TOTAL_ROUNDS}`}
              </span>
              <span className="text-[#F3F6F5]/45">·</span>
              <span>{traitTheme.icon}</span>
              <span>{traitTheme.label}</span>
            </div>

            {state.pot > 0 && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-black tabular-nums ${
                  isJackpotPot
                    ? 'bg-[#2A1C0A] border-[#E8A838] text-[#E8A838] motion-safe:animate-pulse'
                    : 'bg-[#241C0E] border-[#E8A838]/65 text-[#E8A838]'
                }`}
              >
                {isJackpotPot ? '🔥 JACKPOT +' : 'POT +'}
                {state.pot}
              </span>
            )}

            {isMatchPoint && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#251312] border border-[#F26457] text-[10px] font-black text-[#F26457]">
                <Zap className="w-3 h-3 fill-current" aria-hidden="true" />
                MATCH POINT
              </span>
            )}
          </div>

          {state.revealedOppCard && (
            <div className="px-3 py-1 rounded-full bg-[#102320]/95 border border-[#32E6C5]/65 text-[11px] font-bold text-[#F3F6F5] flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-[#32E6C5] shrink-0" aria-hidden="true" />
              <span>
                PEEK: <strong className="text-[#32E6C5]">{state.revealedOppCard.name}</strong> ·{' '}
                {traitTheme.label} {state.revealedOppCard[state.trait]}
              </span>
            </div>
          )}

          <div className="text-[11px] font-bold text-[#8C9895]">
            Majority over {TOTAL_ROUNDS} rounds · Ties add to Pot
          </div>
        </div>

        {/* Collapsible Battle Log Drawer */}
        <AnimatePresence>
          {showLog && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="relative z-20 mt-3"
            >
              <div className="rounded-xl bg-[#141918]/95 border border-[#252D2B] p-3 max-h-40 overflow-y-auto space-y-1 text-xs">
                {roundLog.length === 0 ? (
                  <div className="text-center text-[#8C9895]">No clashes yet.</div>
                ) : (
                  [...roundLog].reverse().map((entry) => (
                    <div
                      key={entry.round}
                      className="flex items-center justify-between gap-2 border-b border-white/5 pb-1 last:border-b-0 last:pb-0"
                    >
                      <span className="text-[#8C9895] truncate">
                        R{entry.round} ({entry.trait.toUpperCase()}):{' '}
                        <strong className="text-[#F3F6F5]">
                          {entry.cards[yourRole].name} {entry.finals[yourRole]}
                        </strong>{' '}
                        vs {entry.cards[oppRole].name} {entry.finals[oppRole]}
                      </span>
                      <span
                        className={`font-black shrink-0 ${
                          entry.winner === yourRole
                            ? 'text-[#32E6C5]'
                            : entry.winner === 'draw'
                              ? 'text-[#E8A838]'
                              : 'text-[#F26457]'
                        }`}
                      >
                        {entry.winner === yourRole
                          ? `+${entry.pointsAwarded}`
                          : entry.winner === 'draw'
                            ? 'TIE'
                            : `-${entry.pointsAwarded}`}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Match Result Overlay OR Full-Viewport 3-Column Battlemat */}
        {isResult && winInfo && !reviewingBoard ? (
          <div className="relative z-30 my-8 max-w-sm mx-auto rounded-[20px] bg-[#141918]/95 border border-[#E8A838]/55 p-5 shadow-2xl">
            <ArenaResultCard
              headline={
                state.winner === yourRole
                  ? 'You Win!'
                  : state.winner === 'draw'
                    ? 'Draw!'
                    : 'You Lose'
              }
              outcome={
                state.winner === yourRole ? 'win' : state.winner === 'draw' ? 'draw' : 'loss'
              }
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
          </div>
        ) : (
          <div className="relative z-10 flex flex-col gap-5 pt-4">
            {/* 3-COLUMN ARENA: LEFT WING (YOU HUD + HERO RELIC) | CENTER STAGE | RIGHT WING (BOT HUD) */}
            <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr_220px] xl:grid-cols-[280px_1fr_250px] gap-4 items-stretch">
              {/* LEFT WING: PLAYER HUD + DESKTOP HERO RELIC INSPECTOR */}
              <aside className="rounded-2xl bg-[#141918]/85 border border-[#246E61]/60 p-4 flex flex-col justify-between gap-3">
                <div className="flex flex-row lg:flex-col items-center lg:items-start justify-between gap-3">
                  <div className="relative">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black uppercase tracking-[0.2em] text-[#32E6C5]">
                        YOU
                      </span>
                      {myStreak >= 2 && (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-gradient-to-r from-[#F26457] to-[#E8A838] text-[#0D1110] text-[9px] font-black">
                          <Flame className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                          {myStreak >= 3 ? `${myStreak}×` : '2×'}
                        </span>
                      )}
                    </div>

                    <div className="relative mt-1 flex items-baseline gap-2">
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.div
                          key={`my-score-${myScore}`}
                          initial={{ y: 14, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          exit={{ y: -14, opacity: 0 }}
                          transition={SPRING_POP}
                          className="font-grotesk text-4xl sm:text-5xl font-black text-[#32E6C5] tabular-nums leading-none"
                        >
                          {myScore}
                        </motion.div>
                      </AnimatePresence>
                      <span className="text-xs font-bold text-[#8C9895]">PTS</span>

                      <AnimatePresence>
                        {scorePop && scorePop.role === yourRole && (
                          <motion.span
                            key={scorePop.key}
                            initial={{ y: 6, scale: 0.7, opacity: 0 }}
                            animate={{ y: -18, scale: 1.1, opacity: 1 }}
                            exit={{ y: -32, opacity: 0 }}
                            transition={{ duration: 0.6 }}
                            className="will-change-transform pointer-events-none absolute -top-2 left-14 px-2 py-0.5 rounded-full bg-[#32E6C5] text-[#0D1110] text-xs font-black shadow-lg"
                          >
                            +{scorePop.delta}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#0D1110]/80 border border-[#252D2B]">
                    <div className="w-6 shrink-0">
                      <CardBack variant="mint" />
                    </div>
                    <div className="text-[11px] font-bold text-[#F3F6F5] tabular-nums">
                      {state.myDeckCount} <span className="text-[#8C9895]">cards left</span>
                    </div>
                  </div>
                </div>

                {/* Hero-Sized Relic Spotlight Card beside your Altar on Desktop */}
                <div className="hidden lg:block">{renderHeroRelicCard()}</div>
              </aside>

              {/* CENTER BATTLEFIELD: "+18 DEMOLITION" TRAIT PICK OR STAGING PEDESTALS & PERIMETER TIMER */}
              {isTraitChoosingYou || isTraitChoosingOpp ? (
                <motion.div
                  key="demolition-trait-chooser"
                  initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={SPRING_HAND}
                  className="will-change-transform flex flex-col items-center justify-center gap-4 py-3 px-2 rounded-2xl bg-[#101615]/90 border-2 border-[#E8A838]/60 shadow-[0_0_40px_rgba(232,168,56,0.18)]"
                >
                  <div className="flex flex-col items-center text-center gap-1">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-gradient-to-r from-[#F26457] via-[#E8A838] to-[#FDE047] text-[#0D1110] text-xs font-black tracking-wider uppercase shadow">
                      <span>🔥 DEMOLITION BONUS</span>
                      <span>
                        (+{state.dominationMargin ?? state.lastResolution?.margin ?? 18} MARGIN)
                      </span>
                    </div>

                    {isTraitChoosingYou ? (
                      <div className="mt-1 flex items-center gap-2 text-sm sm:text-base font-black text-[#F3F6F5]">
                        <span>Pick the next round&apos;s clash trait</span>
                        {turnDeadlineMs && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-mono-tech tabular-nums ${
                              remainingSec <= 5
                                ? 'bg-[#F26457] text-[#0D1110] animate-pulse'
                                : 'bg-[#141918] border border-[#32E6C5]/60 text-[#32E6C5]'
                            }`}
                          >
                            {Math.max(1, remainingSec)}s
                          </span>
                        )}
                      </div>
                    ) : oppPickStage === 'locked' && oppChosenTrait ? (
                      <motion.div
                        initial={reducedMotion ? false : { scale: 0.85, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={SPRING_POP}
                        className="mt-1 text-sm sm:text-base font-black text-[#E8A838]"
                      >
                        {opponentName} selected {TRAIT_THEME[oppChosenTrait].title}!
                      </motion.div>
                    ) : (
                      <div className="mt-1 inline-flex items-center gap-1.5 text-sm sm:text-base font-black text-[#E8A838]">
                        <span>{opponentName} is choosing the next trait</span>
                        <span className="inline-flex gap-0.5">
                          <span className="animate-pulse">.</span>
                          <span className="animate-pulse [animation-delay:200ms]">.</span>
                          <span className="animate-pulse [animation-delay:400ms]">.</span>
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 4 Glowing Trait Choice Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 w-full max-w-2xl px-1">
                    {ALL_TRAITS.map((t, idx) => {
                      const meta = TRAIT_THEME[t];
                      const best = bestCardByTrait[t];
                      const isLockedYou = lockedChoiceTrait === t;
                      const isScanningThis =
                        isTraitChoosingOpp && oppPickStage === 'scanning' && oppScanIdx === idx;
                      const isLockedOpp =
                        isTraitChoosingOpp && oppPickStage === 'locked' && oppChosenTrait === t;
                      const isActiveFrame = isLockedYou || isScanningThis || isLockedOpp;

                      return (
                        <motion.button
                          key={`choice-${t}`}
                          type="button"
                          disabled={!isTraitChoosingYou || Boolean(lockedChoiceTrait)}
                          whileHover={
                            isTraitChoosingYou && !lockedChoiceTrait && !reducedMotion
                              ? { y: -4, scale: 1.03 }
                              : undefined
                          }
                          whileTap={
                            isTraitChoosingYou && !lockedChoiceTrait && !reducedMotion
                              ? { scale: 0.96 }
                              : undefined
                          }
                          transition={SPRING_HAND}
                          onMouseEnter={() => {
                            if (isTraitChoosingYou) setHoveredChoiceTrait(t);
                          }}
                          onMouseLeave={() => {
                            if (isTraitChoosingYou) {
                              setHoveredChoiceTrait((cur) => (cur === t ? null : cur));
                            }
                          }}
                          onFocus={() => {
                            if (isTraitChoosingYou) setHoveredChoiceTrait(t);
                          }}
                          onBlur={() => {
                            if (isTraitChoosingYou) {
                              setHoveredChoiceTrait((cur) => (cur === t ? null : cur));
                            }
                          }}
                          onClick={() => handleChooseNextTrait(t)}
                          className={`will-change-transform relative rounded-2xl p-3 flex flex-col items-center text-center gap-1.5 border-2 transition-colors ${
                            isTraitChoosingYou ? 'cursor-pointer' : 'cursor-default'
                          } ${
                            isActiveFrame
                              ? `${meta.badgeBg} border-[#E8A838] ring-2 ring-[#E8A838] shadow-xl`
                              : isTraitChoosingYou
                                ? `${meta.badgeBg} ${meta.badgeBorder} hover:border-white/80`
                                : 'bg-[#0D1110]/85 border-white/10 opacity-75'
                          }`}
                        >
                          <div className="text-2xl sm:text-3xl leading-none">{meta.icon}</div>
                          <div
                            className={`font-grotesk text-xs sm:text-sm font-black tracking-wider ${meta.textClass}`}
                          >
                            {meta.title}
                          </div>
                          {isTraitChoosingYou && (
                            <div className="mt-0.5 px-2 py-0.5 rounded-full bg-[#0D1110]/90 border border-white/15 text-[10px] font-black text-[#F3F6F5] tabular-nums">
                              Your Best: <span style={{ color: meta.color }}>{best.peak}</span>
                            </div>
                          )}
                          {isTraitChoosingYou && (
                            <div className="text-[9px] font-bold text-[#8C9895] truncate max-w-full">
                              {best.cardName}
                            </div>
                          )}
                          {(isLockedYou || isLockedOpp) && (
                            <span className="mt-0.5 px-2 py-0.5 rounded-full bg-[#E8A838] text-[#0D1110] text-[9px] font-black uppercase">
                              LOCKED!
                            </span>
                          )}
                        </motion.button>
                      );
                    })}
                  </div>

                  {isTraitChoosingYou && (
                    <div className="text-[11px] font-semibold text-[#8C9895]">
                      Hover any trait above to highlight that stat on your 4 hand cards below.
                    </div>
                  )}
                </motion.div>
              ) : (
              <div className="flex flex-col items-center justify-center gap-3 py-1">
                <div className="relative w-full grid grid-cols-[1fr_auto_1fr] items-center gap-4 sm:gap-8">
                  {/* YOUR ALTAR PEDESTAL WITH SVG PERIMETER TIMER */}
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="flex items-center gap-1.5 min-h-[20px]">
                      <span className="text-[10px] font-black uppercase tracking-[0.16em] text-[#32E6C5]">
                        YOUR ALTAR
                      </span>
                      {selectedCardObj && !state.myLocked && (
                        <span className="px-1.5 py-0.2 rounded-full bg-[#102320] border border-[#32E6C5]/70 text-[8px] font-black text-[#32E6C5]">
                          SUMMONED
                        </span>
                      )}
                      {state.myLocked && (
                        <span className="px-1.5 py-0.2 rounded-full bg-[#102320] border border-[#32E6C5] text-[8px] font-black text-[#32E6C5]">
                          LOCKED
                        </span>
                      )}
                    </div>

                    <div className="relative w-36 sm:w-44 xl:w-48 aspect-[2/3]">
                      {/* SVG Rounded-Rect Perimeter Timer */}
                      {turnDeadlineMs && !state.winner && (
                        <svg
                          viewBox="0 0 200 300"
                          className="pointer-events-none absolute -inset-[4px] w-[calc(100%+8px)] h-[calc(100%+8px)] z-20 overflow-visible"
                        >
                          <rect
                            x="2"
                            y="2"
                            width="196"
                            height="296"
                            rx="18"
                            ry="18"
                            fill="none"
                            stroke="rgba(255,255,255,0.08)"
                            strokeWidth="3.5"
                          />
                          <rect
                            x="2"
                            y="2"
                            width="196"
                            height="296"
                            rx="18"
                            ry="18"
                            fill="none"
                            pathLength={100}
                            strokeDasharray="100"
                            strokeDashoffset={state.myLocked ? 0 : 100 * (1 - timerProgress)}
                            stroke={timerStrokeColor}
                            strokeWidth="4.2"
                            strokeLinecap="round"
                            className={isCriticalTime ? 'animate-pulse' : ''}
                          />
                        </svg>
                      )}

                      {/* Large Pulsing Critical Countdown Digit (5, 4, 3, 2, 1) */}
                      {isCriticalTime && (
                        <div className="pointer-events-none absolute -top-3.5 left-1/2 -translate-x-1/2 z-30 px-3 py-0.5 rounded-full bg-[#F26457] text-[#0D1110] font-grotesk text-base font-black tabular-nums animate-pulse shadow-lg">
                          {remainingSec}
                        </div>
                      )}

                      {state.myLocked ? (
                        <motion.div
                          initial={reducedMotion ? false : { scale: 0.92, opacity: 0.8 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={SPRING_HAND}
                          className="will-change-transform w-full h-full rounded-xl"
                        >
                          <CardBack variant="mint" />
                        </motion.div>
                      ) : selectedCardObj ? (
                        <motion.div
                          key={`summoned-${selectedCardObj.id}`}
                          initial={reducedMotion ? false : { opacity: 0, x: -32, y: 36, scale: 0.88 }}
                          animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                          transition={SPRING_HAND}
                          className={`will-change-transform relative w-full h-full rounded-xl overflow-hidden ${
                            selectedCardObj[state.trait] >= 95
                              ? 'ring-2 ring-[#E8A838]'
                              : 'ring-2 ring-[#32E6C5]'
                          }`}
                        >
                          <GodArt card={selectedCardObj} activeTrait={state.trait} />
                          <div
                            className={`absolute top-2 right-2 px-2 py-0.5 rounded-lg border ${traitTheme.badgeBg} ${traitTheme.badgeBorder} ${traitTheme.textClass} text-sm font-black tabular-nums shadow-lg`}
                          >
                            {traitTheme.icon} {selectedCardObj[state.trait]}
                          </div>
                          {selectedRelicObj && (
                            <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-[#0D1110]/90 border border-[#E8A838] text-[10px] font-black text-[#E8A838] shadow-lg">
                              ✦ {getRelicTileTag(selectedRelicObj.id, state.trait)}
                            </div>
                          )}
                        </motion.div>
                      ) : (
                        <div className="w-full h-full rounded-xl border-2 border-dashed border-[#32E6C5]/30 bg-[#141918]/45 flex flex-col items-center justify-center p-4 text-center gap-1.5">
                          <Swords className="w-6 h-6 text-[#32E6C5]/50" aria-hidden="true" />
                          <span className="text-xs font-black uppercase tracking-wider text-[#8C9895]">
                            Pick Card
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* CENTER VS CORE */}
                  <div className="flex flex-col items-center gap-2 relative">
                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#141918] border-2 border-[#E8A838] flex items-center justify-center font-grotesk font-black text-base text-[#E8A838] shadow-[0_0_24px_rgba(232,168,56,0.25)]">
                      VS
                    </div>
                  </div>

                  {/* OPPONENT ALTAR PEDESTAL */}
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="flex items-center gap-1.5 min-h-[20px]">
                      <span className="text-[10px] font-black uppercase tracking-[0.16em] text-[#E8A838]">
                        {opponentName}
                      </span>
                      {state.oppLocked && (
                        <span className="px-1.5 py-0.2 rounded-full bg-[#241C0E] border border-[#E8A838] text-[8px] font-black text-[#E8A838]">
                          READY!
                        </span>
                      )}
                    </div>

                    <div className="relative w-36 sm:w-44 xl:w-48 aspect-[2/3]">
                      {state.oppLocked ? (
                        <motion.div
                          initial={reducedMotion ? false : { y: -24, opacity: 0.4, scale: 0.9 }}
                          animate={{ y: 0, opacity: 1, scale: 1 }}
                          transition={SPRING_HAND}
                          className="will-change-transform w-full h-full rounded-xl"
                        >
                          <CardBack variant="amber" />
                        </motion.div>
                      ) : (
                        <div className="w-full h-full rounded-xl border-2 border-dashed border-[#E8A838]/30 bg-[#141918]/45 flex flex-col items-center justify-center p-4 text-center">
                          <span className="text-xs font-black uppercase tracking-wider text-[#8C9895]">
                            Choosing…
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Replay Last Clash Button */}
                <div className="min-h-[28px] flex items-center justify-center">
                  {state.lastResolution && clashPhase === 'idle' && (
                    <button
                      type="button"
                      onClick={handleReplayLastClash}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#141918] hover:bg-[#1C2422] border border-[#E8A838]/40 text-[11px] font-bold text-[#E8A838] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      Replay R{state.lastResolution.round}
                    </button>
                  )}
                </div>

                {/* Centered Lock-In CTA */}
                <motion.button
                  type="button"
                  whileHover={
                    selectedCardObj && !state.myLocked && !state.winner && !reducedMotion
                      ? { scale: 1.03 }
                      : undefined
                  }
                  whileTap={
                    selectedCardObj && !state.myLocked && !state.winner && !reducedMotion
                      ? { scale: 0.96 }
                      : undefined
                  }
                  disabled={!selectedCardObj || state.myLocked || Boolean(state.winner)}
                  onClick={handleClashSubmit}
                  className="will-change-transform h-11 px-8 rounded-full bg-gradient-to-r from-[#32E6C5] to-[#E8A838] disabled:from-[#141918] disabled:to-[#141918] disabled:text-[#8C9895] disabled:border disabled:border-[#252D2B] text-[#0D1110] font-grotesk font-black text-xs sm:text-sm tracking-wider uppercase shadow-lg cursor-pointer disabled:cursor-default"
                >
                  {state.myLocked
                    ? `LOCKED · WAITING FOR ${opponentName.toUpperCase()}…`
                    : selectedCardObj
                      ? `LOCK IN · ${selectedCardObj.name.toUpperCase()}${selectedRelicObj ? ` + ${getRelicTileTag(selectedRelicObj.id, state.trait)}` : ''}`
                      : `SELECT A DEITY (${traitTheme.label})`}
                </motion.button>
              </div>
              )}

              {/* RIGHT WING: BOT / OPPONENT HUD */}
              <aside className="rounded-2xl bg-[#141918]/85 border border-[#E8A838]/40 p-4 flex flex-row lg:flex-col items-center lg:items-end justify-between gap-3 text-right">
                <div className="relative">
                  <div className="flex items-center lg:justify-end gap-2">
                    {oppStreak >= 2 && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-gradient-to-r from-[#F26457] to-[#E8A838] text-[#0D1110] text-[9px] font-black">
                        <Flame className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                        {oppStreak >= 3 ? `${oppStreak}×` : '2×'}
                      </span>
                    )}
                    <span className="text-xs font-black uppercase tracking-[0.2em] text-[#E8A838]">
                      {opponentName}
                    </span>
                  </div>

                  <div className="relative mt-1 flex items-baseline lg:justify-end gap-2">
                    <span className="text-xs font-bold text-[#8C9895]">PTS</span>
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.div
                        key={`opp-score-${oppScore}`}
                        initial={{ y: 14, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -14, opacity: 0 }}
                        transition={SPRING_POP}
                        className="font-grotesk text-4xl sm:text-5xl font-black text-[#E8A838] tabular-nums leading-none"
                      >
                        {oppScore}
                      </motion.div>
                    </AnimatePresence>

                    <AnimatePresence>
                      {scorePop && scorePop.role === oppRole && (
                        <motion.span
                          key={scorePop.key}
                          initial={{ y: 6, scale: 0.7, opacity: 0 }}
                          animate={{ y: -18, scale: 1.1, opacity: 1 }}
                          exit={{ y: -32, opacity: 0 }}
                          transition={{ duration: 0.6 }}
                          className="will-change-transform pointer-events-none absolute -top-2 right-14 px-2 py-0.5 rounded-full bg-[#E8A838] text-[#0D1110] text-xs font-black shadow-lg"
                        >
                          +{scorePop.delta}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2 w-auto lg:w-full">
                  <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#0D1110]/80 border border-[#252D2B]">
                    <div className="text-[11px] font-bold text-[#F3F6F5] tabular-nums text-right">
                      <div>
                        {state.oppDeckCount} <span className="text-[#8C9895]">deck</span>
                      </div>
                      <div className="text-[10px] text-[#8C9895]">
                        {state.oppHandCount} hand · {state.oppRelicCount} relics
                      </div>
                    </div>
                    <div className="w-6 shrink-0">
                      <CardBack variant="amber" />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 w-full">
                    <button
                      type="button"
                      onClick={() => setShowWheel(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0D1110] hover:bg-[#1B2220] border border-[#E8A838]/40 text-[11px] font-bold text-[#E8A838] transition-colors cursor-pointer"
                    >
                      <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                      +8 Wheel
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowLog((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                        showLog
                          ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                          : 'bg-[#0D1110] hover:bg-[#1B2220] border-[#252D2B] text-[#8C9895] hover:text-[#F3F6F5]'
                      }`}
                    >
                      <History className="w-3.5 h-3.5" aria-hidden="true" />
                      Log ({roundLog.length})
                    </button>
                  </div>
                </div>
              </aside>
            </div>

            {/* FULL-WIDTH BOTTOM TRAY: Left 55% (4 Deity Cards) | Right 45% (Mobile Hero Relic + 7 Relics in 1 Row) */}
            <div className="pt-3 border-t border-white/10 grid grid-cols-1 xl:grid-cols-[55%_1fr] gap-5 items-end overflow-visible">
              {/* LEFT 55%: 4 Deity Cards (updates live badge & highlight while hovering Demolition Trait choices) */}
              <div className="grid grid-cols-4 gap-2.5 sm:gap-4 pt-4 overflow-visible">
                {state.myHand.map((card) => {
                  const isSelected = selectedCard === card.id;
                  const heroStat = card[handDisplayTrait];
                  const isTitan = heroStat >= 95;
                  const isPreviewPeak = Boolean(
                    isTraitChoosingYou &&
                      hoveredChoiceTrait &&
                      bestCardByTrait[hoveredChoiceTrait].cardId === card.id
                  );
                  const inactiveStats = ALL_TRAITS.filter((t) => t !== handDisplayTrait)
                    .map((t) => `${TRAIT_THEME[t].label} ${card[t]}`)
                    .join(' · ');

                  return (
                    <div key={card.id} className="min-w-0 flex flex-col items-center overflow-visible">
                      <motion.div
                        initial={reducedMotion ? false : { opacity: 0, y: 14 }}
                        animate={{
                          opacity: isSelected ? 0.25 : 1,
                          y: isSelected || isPreviewPeak ? -6 : 0,
                        }}
                        whileHover={
                          !state.myLocked &&
                          !state.winner &&
                          !isSelected &&
                          state.pendingTraitChooser === null &&
                          oppPickStage === 'idle' &&
                          !reducedMotion
                            ? { y: -10, scale: 1.03, zIndex: 20 }
                            : undefined
                        }
                        whileTap={
                          !state.myLocked &&
                          !state.winner &&
                          state.pendingTraitChooser === null &&
                          oppPickStage === 'idle' &&
                          !reducedMotion
                            ? { scale: 0.97 }
                            : undefined
                        }
                        transition={SPRING_HAND}
                        onHoverStart={() => {
                          if (
                            !state.myLocked &&
                            !state.winner &&
                            !isSelected &&
                            state.pendingTraitChooser === null &&
                            oppPickStage === 'idle'
                          ) {
                            soundEngine.cardRustle();
                          }
                        }}
                        onClick={() => handleSelectHandCard(card.id)}
                        onDoubleClick={() => setInspectCard(card)}
                        className={`will-change-transform relative w-full rounded-xl cursor-pointer overflow-hidden ${
                          isSelected
                            ? 'ring-2 ring-[#32E6C5]'
                            : isPreviewPeak
                              ? 'ring-4 ring-[#E8A838]'
                              : isTitan
                                ? 'ring-2 ring-[#E8A838]'
                                : ''
                        }`}
                      >
                        <GodArt card={card} activeTrait={handDisplayTrait} />

                        {isTitan && !reducedMotion && (
                          <div className="pointer-events-none absolute inset-0 overflow-hidden">
                            <div className="titan-holo-foil absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                          </div>
                        )}

                        {isTitan && !isSelected && (
                          <span className="pointer-events-none absolute top-2 left-2 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-[#E8A838] to-[#FDE047] text-[#0D1110] text-[8px] font-black tracking-wider shadow">
                            ★ TITAN
                          </span>
                        )}

                        {!isSelected && (
                          <div
                            className={`pointer-events-none absolute top-2 right-2 px-2 py-0.5 rounded-lg border ${handDisplayTheme.badgeBg} ${handDisplayTheme.badgeBorder} ${handDisplayTheme.textClass} text-xs sm:text-sm font-black tabular-nums leading-none shadow-lg`}
                          >
                            {handDisplayTheme.icon} {heroStat}
                          </div>
                        )}
                      </motion.div>

                      <div className="w-full px-1 mt-1.5 text-center text-[9px] sm:text-[10px] font-semibold text-[#8C9895]/80 tabular-nums truncate">
                        {inactiveStats}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* RIGHT 45%: Mobile Hero Relic Spotlight + All 7 Relics in ONE Row */}
              <div className="flex flex-col gap-2.5 min-w-0">
                <div className="block lg:hidden">{renderHeroRelicCard()}</div>

                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#E8A838]">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    SPECIAL RELICS ({state.myRelics.length} / 7)
                  </span>
                  <span className="text-[#8C9895] font-semibold">1× Use</span>
                </div>

                <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                  {state.myRelics.length === 0 ? (
                    <div className="col-span-7 py-4 text-center text-xs font-bold text-[#8C9895] rounded-xl border border-dashed border-[#252D2B]">
                      All 7 Special Relics spent
                    </div>
                  ) : (
                    state.myRelics.map((rid) => {
                      const relic = RELIC_CARDS.find((r) => r.id === rid);
                      if (!relic) return null;
                      const active = selectedRelic === rid;
                      const powerTag = getRelicTileTag(rid, state.trait);

                      return (
                        <motion.button
                          key={rid}
                          type="button"
                          disabled={state.myLocked || Boolean(state.winner)}
                          whileHover={reducedMotion ? undefined : { y: -4, scale: 1.05 }}
                          whileTap={reducedMotion ? undefined : { scale: 0.95 }}
                          transition={SPRING_HAND}
                          onMouseEnter={() => setHoveredRelicId(rid)}
                          onMouseLeave={() =>
                            setHoveredRelicId((cur) => (cur === rid ? null : cur))
                          }
                          onFocus={() => setHoveredRelicId(rid)}
                          onBlur={() =>
                            setHoveredRelicId((cur) => (cur === rid ? null : cur))
                          }
                          onClick={() => handleToggleRelic(rid)}
                          aria-pressed={active}
                          aria-label={`${relic.name}: ${relic.description}`}
                          className={`will-change-transform relative w-full rounded-xl overflow-hidden cursor-pointer disabled:opacity-45 ${
                            active
                              ? 'ring-2 ring-[#32E6C5] -translate-y-1'
                              : 'ring-1 ring-[#E8A838]/40 hover:ring-[#E8A838]'
                          }`}
                        >
                          <RelicArt relic={relic} />
                          <span className="absolute inset-x-0 bottom-0 bg-[#0D1110]/90 py-0.5 text-center text-[8px] font-black tracking-tight text-[#E8A838] truncate px-0.5">
                            {powerTag}
                          </span>
                          {active && (
                            <span className="absolute top-1 right-1 px-1 rounded bg-[#32E6C5] text-[#0D1110] text-[7px] font-black">
                              ON
                            </span>
                          )}
                        </motion.button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Review Banner */}
        {state.winner && reviewingBoard && (
          <div className="relative z-20 mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => setReviewingBoard(false)}
              className="px-4 py-1.5 rounded-full bg-[#32E6C5] text-[#0D1110] text-xs font-extrabold cursor-pointer"
            >
              Show Final Result
            </button>
          </div>
        )}
      </motion.div>

      {/* Class Wheel (+8) Modal */}
      <AnimatePresence>
        {showWheel && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowWheel(false)}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="max-w-sm w-full rounded-[20px] bg-[#141918] border-2 border-[#E8A838]/55 p-5 space-y-3 text-center shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-grotesk font-extrabold text-sm uppercase tracking-wider text-[#E8A838]">
                  6-Class Advantage (+8)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowWheel(false)}
                  aria-label="Close wheel"
                  className="text-[#8C9895] hover:text-[#F3F6F5] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5 text-xs">
                {CLASS_WHEEL.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl bg-[#0D1110] border border-[#252D2B] px-3 py-2"
                  >
                    <span className="font-extrabold" style={{ color: c.color }}>
                      {c.name}
                    </span>
                    <span className="text-[#32E6C5] font-bold">+8 vs {c.beats}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Double-Click Card Inspect Modal */}
      <AnimatePresence>
        {inspectCard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInspectCard(null)}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="max-w-xs w-full rounded-[20px] bg-[#141918] border-2 border-[#E8A838]/60 p-4 space-y-3 text-center"
            >
              <GodArt card={inspectCard} activeTrait={state.trait} />
              <div className="text-[11px] font-bold text-[#8C9895]">
                {CLASS_META[inspectCard.godClass].label} · +8 vs{' '}
                <span className="text-[#32E6C5]">{CLASS_META[inspectCard.godClass].beats}</span>
              </div>
              <button
                type="button"
                onClick={() => setInspectCard(null)}
                className="w-full h-9 rounded-xl bg-[#32E6C5] text-[#0D1110] text-xs font-extrabold cursor-pointer"
              >
                Close
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
