import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
import { useGameUi } from './GameShell';
import { DitherExplosion } from '../MotionPrimitives';

export type { GodsTrumpMove, RoundResolution };
export type GodsPublicState = GodsTrumpPublicState;

type BoardStage = 'intro' | 'splash' | 'sudden_death' | 'play' | 'clash' | 'domination_pick';
type SuddenDeathStep = 'splash' | 'deal' | 'trait';
type ShowdownStage = 'reveal' | 'class_adv' | 'relic_self' | 'relic_opp' | 'math' | 'result';
interface ActiveShowdownSnapshot {
  roundId: string;
  res: RoundResolution;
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

function computeBestStreak(roundLog: RoundResolution[], role: PlayerRole): number {
  let best = 0;
  let cur = 0;
  for (const r of roundLog) {
    if (r.winner === role) {
      cur += 1;
      if (cur > best) best = cur;
    } else {
      cur = 0;
    }
  }
  return best;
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
  const {
    seriesProgress,
    seriesWinner,
    rematchVotes = [],
    onNextSeriesGame,
    onSeriesRematch,
  } = useGameUi();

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

  // Sudden Death ("FINAL DEATH") 3-step sequence state (keyed strictly by suddenDeathRound)
  const [activeSdRound, setActiveSdRound] = useState<number | null>(null);
  const [sdStep, setSdStep] = useState<SuddenDeathStep>('splash');
  const sdTimersRef = useRef<number[]>([]);
  const lastShownSdRoundRef = useRef<number>(
    state.suddenDeath ? Math.max(1, state.suddenDeathRound ?? 1) : 0
  );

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

  const clearSdTimers = useCallback(() => {
    for (const id of sdTimersRef.current) window.clearTimeout(id);
    sdTimersRef.current = [];
  }, []);

  // Sudden Death 3-step sequence: depends ONLY on [activeSdRound] so oppLocked/socket updates NEVER cancel timers
  useEffect(() => {
    if (!activeSdRound) return;
    clearSdTimers();
    const rm = reducedMotionRef.current;

    if (rm) {
      setSdStep('trait');
      soundEngine.matchPointSwell();
      sdTimersRef.current.push(
        window.setTimeout(() => {
          setActiveSdRound(null);
          setStage('play');
        }, 1200)
      );
      return () => clearSdTimers();
    }

    // Step 1: Final Death Splash (2600ms)
    setSdStep('splash');
    soundEngine.matchPointSwell();

    // Step 2: 1-Card Deal Animation (1800ms)
    const tDeal = window.setTimeout(() => {
      setSdStep('deal');
      sound.flip();
    }, 2600);

    // Step 3: Random Trait Reveal (1800ms)
    const tTrait = window.setTimeout(() => {
      setSdStep('trait');
      soundEngine.whoosh();
    }, 2600 + 1800);

    // Drop cleanly onto the battlemat for the final playable clash
    const tPlay = window.setTimeout(() => {
      setActiveSdRound(null);
      setStage('play');
    }, 2600 + 1800 + 1800);

    sdTimersRef.current.push(tDeal, tTrait, tPlay);
    return () => clearSdTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSdRound]);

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
    if (!r) return 400;
    if (reducedMotion) return 1600;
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

  const { isResult, skip: skipResultReveal } = useRevealThenResult(winInfo, finalShowdownTotalMs);

  const matchOverStats = useMemo(() => {
    const focusRole: PlayerRole =
      state.winner === 'A' || state.winner === 'B' ? state.winner : yourRole;
    const bestStreak = computeBestStreak(roundLog, focusRole);
    const demolitions = roundLog.filter(
      (r) => r.winner === focusRole && r.margin >= 18
    ).length;

    const candidateRounds = roundLog.filter((r) =>
      state.winner === 'A' || state.winner === 'B'
        ? r.winner === state.winner
        : r.winner !== 'draw'
    );
    const searchPool =
      candidateRounds.length > 0
        ? candidateRounds
        : roundLog.filter((r) => r.winner !== 'draw');

    let biggestWinText = 'No rounds decided';
    if (searchPool.length > 0) {
      let bestRound = searchPool[0];
      for (const entry of searchPool) {
        if (entry.margin > bestRound.margin) bestRound = entry;
      }
      const winR = bestRound.winner as PlayerRole;
      const loseR: PlayerRole = winR === 'A' ? 'B' : 'A';
      biggestWinText = `${bestRound.cards[winR].name} vs ${bestRound.cards[loseR].name} (+${bestRound.margin})`;
    }

    return { bestStreak, demolitions, biggestWinText };
  }, [roundLog, state.winner, yourRole]);

  const waterfallCards = useMemo(() => {
    const deityPool: GodCardType[] = [];
    const seenGods = new Set<string>();
    for (let i = roundLog.length - 1; i >= 0; i--) {
      const entry = roundLog[i];
      for (const c of [entry.cards[yourRole], entry.cards[oppRole]]) {
        if (!seenGods.has(c.id)) {
          seenGods.add(c.id);
          deityPool.push(c);
        }
      }
    }
    for (const c of state.myHand) {
      if (!seenGods.has(c.id)) {
        seenGods.add(c.id);
        deityPool.push(c);
      }
    }
    for (const c of GOD_CARDS) {
      if (deityPool.length >= 16) break;
      if (!seenGods.has(c.id)) {
        seenGods.add(c.id);
        deityPool.push(c);
      }
    }

    const relicPool: RelicCard[] = [];
    const seenRelics = new Set<RelicId>();
    for (let i = roundLog.length - 1; i >= 0; i--) {
      const rA = roundLog[i].relics?.A;
      const rB = roundLog[i].relics?.B;
      for (const rid of [rA, rB]) {
        if (rid && !seenRelics.has(rid)) {
          const found = RELIC_CARDS.find((r) => r.id === rid);
          if (found) {
            seenRelics.add(rid);
            relicPool.push(found);
          }
        }
      }
    }
    for (const r of RELIC_CARDS) {
      if (relicPool.length >= 6) break;
      if (!seenRelics.has(r.id)) {
        seenRelics.add(r.id);
        relicPool.push(r);
      }
    }

    const leftLanes = [1, 10, 4, 15, 7, 18, 2, 12, 5, 16];
    const rightLanes = [76, 86, 79, 90, 77, 88, 76, 91, 81, 85];
    const total = 20;
    const items: {
      key: string;
      side: 'left' | 'right';
      leftPct: number;
      dur: number;
      delay: number;
      scale: number;
      opacity: number;
      rStart: number;
      rEnd: number;
      kind: 'god' | 'relic' | 'back';
      god?: GodCardType;
      relic?: RelicCard;
      backVariant: 'amber' | 'mint';
    }[] = [];

    for (let i = 0; i < total; i++) {
      const side = i % 2 === 0 ? 'left' : 'right';
      const laneIdx = Math.floor(i / 2);
      const leftPct = side === 'left' ? leftLanes[laneIdx] : rightLanes[laneIdx];
      const dur = 6.4 + ((i * 1.37) % 5.4);
      const delay = -((i * 1.15) % dur);
      const scale = 0.66 + ((i * 0.09) % 0.34);
      const opacity = 0.58 + ((i * 0.11) % 0.36);
      const rStart = ((i % 5) - 2) * 7;
      const rEnd = rStart + (side === 'left' ? 14 : -14);
      const kind: 'god' | 'relic' | 'back' =
        i % 4 === 3 ? 'back' : i % 5 === 2 && relicPool.length > 0 ? 'relic' : 'god';

      items.push({
        key: `wf-${i}`,
        side,
        leftPct,
        dur,
        delay,
        scale,
        opacity,
        rStart,
        rEnd,
        kind,
        god: deityPool[i % deityPool.length],
        relic: relicPool[i % relicPool.length],
        backVariant: i % 2 === 0 ? 'amber' : 'mint',
      });
    }
    return items;
  }, [roundLog, state.myHand, yourRole, oppRole]);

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

  // Step 4 -> Exit clash into 'play' (if winner), 'sudden_death', 'domination_pick', or 'splash'
  const finishClashToNextStage = useCallback(() => {
    setActiveShowdown(null);
    setShowdownStage('reveal');
    setClashFadingOut(false);
    const cur = latestStateRef.current;
    const curSdRound = cur.suddenDeath ? Math.max(1, cur.suddenDeathRound ?? 1) : 0;
    if (cur.winner) {
      setStage('play');
    } else if (cur.suddenDeath && curSdRound > lastShownSdRoundRef.current) {
      lastShownSdRoundRef.current = curSdRound;
      setActiveSdRound(curSdRound);
      setStage('sudden_death');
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
  }, [oppRole]);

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
    (r: RoundResolution) => {
      clearChoreoTimers();
      setStage('clash');
      setClashFadingOut(false);
      setTableShake(false);
      setFlyScorePop(null);
      setShowdownStage('reveal');
      showdownSeqRef.current += 1;
      setActiveShowdown({
        roundId: `${r.round}-live-${showdownSeqRef.current}`,
        res: r,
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
      if (!winnerRef.current) {
        scheduleTimer(() => setClashFadingOut(true), 3000);
        scheduleTimer(() => finishClashRef.current(), 3320);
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
      if (!winnerRef.current) {
        setClashFadingOut(true);
      }
    }, tResult + 3000);

    scheduleTimer(() => {
      if (!winnerRef.current) {
        finishClashRef.current();
      }
    }, tResult + 3320);

    return () => clearChoreoTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeShowdown?.roundId]);

  // Reset all match-scoped refs cleanly when a fresh rematch starts without unmounting
  useEffect(() => {
    if (
      state.round === 1 &&
      !state.lastResolution &&
      !state.winner &&
      lastResolvedRoundRef.current > 0
    ) {
      clearChoreoTimers();
      clearIntroTimers();
      clearSdTimers();
      lastResolvedRoundRef.current = 0;
      lastShownSdRoundRef.current = 0;
      demolitionOppHandledRoundRef.current = 0;
      prevRoundRef.current = 1;
      timerRoundRef.current = null;
      prevScoresRef.current = { ...state.scores };
      prevWinnerRef.current = null;
      prevOppLockedRef.current = false;
      setActiveShowdown(null);
      setActiveSdRound(null);
      setShowdownStage('reveal');
      setClashFadingOut(false);
      setTableShake(false);
      setFlyScorePop(null);
      setScorePop(null);
      setSelectedCard(null);
      setSelectedRelic(undefined);
      setHoveredRelicId(null);
      setHoveredChoiceTrait(null);
      setLockedChoiceTrait(null);
      setReviewingBoard(false);
      if (reducedMotionRef.current) {
        setIntroStage('done');
        setStage(state.pendingTraitChooser ? 'domination_pick' : 'splash');
      } else {
        setIntroStage('deity_cascade');
        setStage('intro');
      }
    }
  }, [
    state.round,
    state.lastResolution,
    state.winner,
    state.pendingTraitChooser,
    state.scores,
    clearChoreoTimers,
    clearIntroTimers,
    clearSdTimers,
  ]);

  // Step 3 -> Step 4: when state.lastResolution advances during 'play' (or final winner arrives), enter 'clash'
  useEffect(() => {
    const r = state.lastResolution;
    if (!r || r.round <= lastResolvedRoundRef.current) return;
    if (stage !== 'play' && !state.winner) return;
    lastResolvedRoundRef.current = r.round;
    startBattleSequence(r);
  }, [stage, state.lastResolution, state.winner, startBattleSequence]);

  useEffect(() => {
    if (isResult && state.winner && prevWinnerRef.current !== state.winner) {
      prevWinnerRef.current = state.winner;
      if (state.winner === yourRole) sound.win();
      else if (state.winner === 'draw') sound.draw();
      else sound.lose();
    } else if (!state.winner) {
      prevWinnerRef.current = null;
    }
  }, [isResult, state.winner, yourRole]);

  const handleContinueFromClash = () => {
    if (stage !== 'clash') return;
    sound.click();
    clearChoreoTimers();
    if (state.winner && !reviewingBoard) {
      skipRevRef.current();
      finishClashToNextStage();
      return;
    }
    finishClashToNextStage();
  };

  const handleSkipAnimation = () => {
    if (stage !== 'clash') return;
    sound.click();
    clearChoreoTimers();
    if (showdownStage === 'result') {
      if (state.winner && !reviewingBoard) {
        skipRevRef.current();
        finishClashToNextStage();
        return;
      }
      finishClashToNextStage();
      return;
    }
    setShowdownStage('result');
    setTableShake(false);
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
    stage === 'intro' ||
    stage === 'splash' ||
    stage === 'sudden_death' ||
    Boolean(activeSdRound) ||
    demolitionNoticeActive ||
    isTraitChoosingOpp;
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
        className={`will-change-transform absolute -bottom-3 z-30 w-20 sm:w-24 rounded-xl border-2 overflow-visible shadow-2xl bg-[#0D1110] ${isLeft ? 'right-0 sm:-right-7' : 'left-0 sm:-left-7'
          } ${info.cancelled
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
          className={`px-1.5 py-1 text-center leading-tight border-t rounded-b-[10px] ${info.cancelled
            ? 'bg-[#251312] border-[#F26457]/60'
            : 'bg-[#14110B] border-[#E8A838]/60'
            }`}
        >
          <div className="text-[7px] sm:text-[8px] font-black uppercase tracking-tight text-[#F3F6F5] truncate">
            {relic.name}
          </div>
          <div
            className={`text-[8px] sm:text-[9px] font-black mt-0.2 truncate ${info.cancelled ? 'text-[#F26457] line-through' : 'text-[#E8A838]'
              }`}
          >
            {info.label}
          </div>
        </div>
      </motion.div>
    );
  };

  // Compact, Permanently Fixed-Height Relic Inspector (h-[88px] shrink-0; zero reflow/tearing)
  const renderHeroRelicCard = () => {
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
      <div
        className={`h-[88px] shrink-0 w-full rounded-2xl px-4 py-2.5 flex items-center gap-3.5 overflow-hidden bg-[#121817]/95 border ${inspectedRelicObj
          ? 'border-[#E8A838]/75'
          : 'border-dashed border-[#E8A838]/35'
          }`}
      >
        {!inspectedRelicObj ? (
          <div className="w-full text-center text-sm font-bold text-[#9BA8A5]">
            {state.myLocked
              ? 'Relic selection locked for this round — awaiting clash…'
              : 'Hover or click a Relic to inspect & equip · 1× use'}
          </div>
        ) : (
          <div
            key={inspectedRelicObj.id}
            className="flex items-center gap-3.5 min-w-0 w-full"
          >
            <div className="w-11 h-16 shrink-0 rounded-md border border-[#E8A838] overflow-hidden bg-[#0D1110]">
              <RelicArt relic={inspectedRelicObj} className="w-full h-full" />
            </div>
            <div className="min-w-0 flex-1 text-left flex flex-col justify-center gap-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-grotesk text-lg font-extrabold text-amber-300 leading-tight truncate">
                  {inspectedRelicObj.name}
                </span>
                <span className="px-2 py-0.5 rounded bg-[#241C0E] border border-[#E8A838]/75 text-xs font-bold uppercase text-amber-300 shrink-0">
                  {tag}
                </span>
                {selectedCardObj && previewDelta > 0 && (
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded bg-[#102320] border border-[#32E6C5]/75 text-xs font-bold font-mono tabular-nums text-[#32E6C5] shrink-0">
                    {selectedCardObj[state.trait]}+{previewDelta}=
                    {selectedCardObj[state.trait] + previewDelta}
                  </span>
                )}
                {selectedRelic === inspectedRelicObj.id && (
                  <span className="px-2 py-0.5 rounded bg-[#32E6C5] text-xs font-bold uppercase text-[#0D1110] shrink-0">
                    EQUIPPED
                  </span>
                )}
              </div>
              <p className="text-sm md:text-base font-bold text-white leading-snug line-clamp-1">
                {inspectedRelicObj.description}
              </p>
            </div>
          </div>
        )}
      </div>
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
              className={`will-change-transform relative w-28 sm:w-36 md:w-40 rounded-xl border-2 overflow-hidden shadow-xl ${info.blocked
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
                className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${ownerIsYou
                  ? 'bg-[#102320] border border-[#32E6C5] text-[#32E6C5]'
                  : 'bg-[#241C0E] border border-[#E8A838] text-[#E8A838]'
                  }`}
              >
                {ownerIsYou ? 'YOUR RELIC' : `${opponentName.toUpperCase()}'S RELIC`}
              </span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border ${info.blocked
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
                className={`text-lg md:text-xl font-black ${info.blocked ? 'text-[#F26457]' : 'text-[#32E6C5]'
                  }`}
              >
                {info.headline}
              </div>
            )}

            <p className="text-lg md:text-xl font-bold text-white leading-snug">
              {powerMsg}
            </p>

            {isHorus && !info.blocked && ownerIsYou && state.revealedOppCard && (
              <div className="mt-3 pt-3 border-t border-[#32E6C5]/30 flex items-center gap-3.5 rounded-2xl bg-[#0D1614] border border-[#32E6C5]/50 p-3 text-left">
                <div className="w-16 sm:w-20 shrink-0 rounded-xl overflow-hidden border border-[#32E6C5]/70">
                  <GodArt card={state.revealedOppCard} activeTrait={res.trait} />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#32E6C5]">
                    <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>👁️ EYE OF HORUS — OPPONENT HAND REVEALED!</span>
                  </div>
                  <div className="font-grotesk text-lg sm:text-xl font-black text-white truncate">
                    {state.revealedOppCard.name}{' '}
                    <span className="text-xs font-bold uppercase tracking-wider text-[#8C9895]">
                      ({CLASS_META[state.revealedOppCard.godClass].label})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono font-bold tabular-nums">
                    <span className="px-1.5 py-0.5 rounded bg-[#141E1C] text-[#F26457]">
                      ATK {state.revealedOppCard.atk}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#141E1C] text-[#38BDF8]">
                      DEF {state.revealedOppCard.def}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#141E1C] text-[#C084FC]">
                      INT {state.revealedOppCard.int}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#141E1C] text-[#32E6C5]">
                      PWR {state.revealedOppCard.pwr}
                    </span>
                  </div>
                </div>
              </div>
            )}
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

      {/* DRAMATIC 3-STEP SUDDEN DEATH ("FINAL DEATH") PORTAL (z-[9999] on document.body) */}
      {Boolean(activeSdRound) &&
        !state.winner &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="status"
            aria-live="assertive"
            className="fixed inset-0 w-screen h-screen z-[9999] flex flex-col items-center justify-center overflow-hidden pointer-events-none bg-[#090506]/92 backdrop-blur-md px-4"
            style={{
              backgroundImage:
                sdStep === 'trait'
                  ? `radial-gradient(circle at 50% 50%, ${splashTheme.aura} 0%, rgba(18, 8, 9, 0.9) 65%)`
                  : 'radial-gradient(circle at 50% 45%, rgba(242, 100, 87, 0.32) 0%, rgba(120, 22, 22, 0.16) 42%, rgba(8, 5, 6, 0.96) 78%)',
            }}
          >
            {/* Glowing Crimson & Gold Embers */}
            {!reducedMotion && (
              <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
                {Array.from({ length: 16 }).map((_, idx) => {
                  const leftPct = 10 + ((idx * 17) % 80);
                  const dur = 4.2 + ((idx * 0.7) % 3.2);
                  const del = -((idx * 0.6) % dur);
                  return (
                    <span
                      key={`sd-ember-${idx}`}
                      style={{
                        left: `${leftPct}%`,
                        top: 0,
                        ['--sd' as string]: `${dur.toFixed(2)}s`,
                        ['--sdel' as string]: `${del.toFixed(2)}s`,
                        ['--sx' as string]: `${((idx % 5) - 2) * 26}px`,
                        ['--sr' as string]: `${(idx % 2 === 0 ? 1 : -1) * 240}deg`,
                      }}
                      className={`animate-pantheon-spark pointer-events-none absolute w-2 h-2 rounded-full ${idx % 2 === 0
                        ? 'bg-[#F26457] shadow-[0_0_12px_rgba(242,100,87,0.9)]'
                        : 'bg-[#F5A623] shadow-[0_0_12px_rgba(245,166,35,0.9)]'
                        }`}
                    />
                  );
                })}
              </div>
            )}

            <AnimatePresence mode="wait">
              {sdStep === 'splash' && (
                <motion.div
                  key={`sd-splash-${activeSdRound}`}
                  initial={reducedMotion ? false : { scale: 0.78, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { scale: 1.08, opacity: 0 }}
                  transition={CARD_SPRING}
                  className="will-change-transform relative z-10 flex flex-col items-center text-center max-w-3xl gap-3"
                >
                  <span className="px-4 py-1 rounded-full bg-[#2A1010]/90 border border-[#F26457]/80 text-xs sm:text-sm font-mono font-black uppercase tracking-[0.28em] text-[#F26457]">
                    ROUND {state.round} · TIEBREAKER ROUND {activeSdRound}
                  </span>
                  <h2
                    className="font-grotesk text-5xl sm:text-7xl md:text-8xl font-black uppercase tracking-tight leading-none text-[#F3F6F5]"
                    style={{
                      textShadow:
                        '0 0 42px rgba(242, 100, 87, 0.85), 0 0 18px rgba(245, 166, 35, 0.55)',
                    }}
                  >
                    ⚡ FINAL DEATH ⚡
                  </h2>
                  <p className="text-sm sm:text-xl font-black uppercase tracking-[0.22em] text-amber-200 mt-1">
                    SUDDEN DEATH · TIED {myScore} – {oppScore} · NEXT POINT WINS!
                  </p>
                </motion.div>
              )}

              {sdStep === 'deal' && (
                <motion.div
                  key={`sd-deal-${activeSdRound}`}
                  initial={reducedMotion ? false : { opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 1.05 }}
                  transition={{ duration: 0.35, ease: CINEMATIC_EASE }}
                  className="will-change-transform relative z-10 flex flex-col items-center justify-between h-[72vh] w-full max-w-2xl"
                >
                  <div className="px-5 py-1.5 rounded-full bg-[#241B0D]/95 border border-[#E8A838] text-xs sm:text-sm font-black uppercase tracking-[0.22em] text-[#E8A838]">
                    {opponentName.toUpperCase()} DRAWS 1 FINAL DEITY
                  </div>

                  <div className="relative flex-1 w-full flex items-center justify-center">
                    {/* Center Crimson Deck Stack */}
                    <div className="relative w-28 sm:w-36 aspect-[2/3] rounded-2xl ring-2 ring-[#F26457]/75 shadow-[0_0_40px_rgba(242,100,87,0.45)] opacity-85">
                      <CardBack variant="amber" />
                    </div>

                    {/* 1 Card Flying Upward to Opponent */}
                    <motion.div
                      initial={{ y: 0, scale: 0.85, rotate: 0, opacity: 1 }}
                      animate={{ y: '-26vh', scale: 0.95, rotate: 8, opacity: 0 }}
                      transition={{ duration: 1.35, delay: 0.15, ease: CINEMATIC_EASE }}
                      className="will-change-transform absolute w-28 sm:w-36 aspect-[2/3] rounded-2xl ring-2 ring-[#E8A838] shadow-[0_0_32px_rgba(232,168,56,0.65)]"
                    >
                      <CardBack variant="amber" />
                    </motion.div>

                    {/* 1 Card Flying Downward to You */}
                    <motion.div
                      initial={{ y: 0, scale: 0.85, rotate: 0, opacity: 1 }}
                      animate={{ y: '26vh', scale: 1.05, rotate: -6, opacity: 0 }}
                      transition={{ duration: 1.35, delay: 0.25, ease: CINEMATIC_EASE }}
                      className="will-change-transform absolute w-28 sm:w-36 aspect-[2/3] rounded-2xl ring-2 ring-[#32E6C5] shadow-[0_0_32px_rgba(50,230,197,0.65)]"
                    >
                      <CardBack variant="mint" />
                    </motion.div>
                  </div>

                  <div className="px-5 py-1.5 rounded-full bg-[#102320]/95 border border-[#32E6C5] text-xs sm:text-sm font-black uppercase tracking-[0.22em] text-[#32E6C5]">
                    YOU DRAW 1 FINAL DEITY
                  </div>
                </motion.div>
              )}

              {sdStep === 'trait' && (
                <motion.div
                  key={`sd-trait-${activeSdRound}`}
                  initial={reducedMotion ? false : { scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={CARD_SPRING}
                  className="will-change-transform relative z-10 flex flex-col items-center text-center max-w-3xl gap-3"
                >
                  <div className="text-xs sm:text-sm font-black uppercase tracking-[0.3em] text-[#F26457]">
                    ⚡ SUDDEN DEATH DECIDER TRAIT
                  </div>
                  <div
                    className="font-grotesk text-4xl sm:text-6xl md:text-7xl font-black uppercase tracking-tight text-[#F3F6F5]"
                    style={{ textShadow: `0 0 42px ${splashTheme.color}` }}
                  >
                    {splashTheme.icon} FINAL TRAIT: {splashTheme.fullName} CLASH
                  </div>
                  <div className="text-xs sm:text-sm font-mono font-bold uppercase tracking-[0.2em] text-[#DCE5E2]/85">
                    EQUIP ANY REMAINING RELIC · LOCK IN YOUR FINAL CARD
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>,
          document.body
        )}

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
          className={`${reducedMotion ? '' : 'animate-round-splash'
            } pointer-events-none fixed inset-0 z-[60] flex flex-col items-center justify-center p-4 bg-[#060A09]/78 backdrop-blur-md`}
          style={{
            backgroundImage: `radial-gradient(circle at 50% 50%, ${splashTheme.aura} 0%, rgba(6, 10, 9, 0.78) 65%)`,
          }}
        >
          <div
            className={`${reducedMotion ? '' : 'animate-round-splash-pop'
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
                className={`will-change-transform z-30 inline-flex flex-col items-center rounded-2xl border-2 px-4 py-2 text-center shadow-2xl ${isNullified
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
                  <span>Skip &gt;&gt;</span>
                </button>
              </div>

              {/* Full-Width Winner Banner Sweep (ONLY during Stage 5 'result') */}
              <div className="w-full min-h-[54px] flex items-center justify-center my-1 shrink-0">
                {showBanner ? (
                  <motion.div
                    initial={reducedMotion ? false : { opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.3, ease: KNOCKOUT_EASE }}
                    className={`will-change-transform relative overflow-hidden w-full py-2.5 px-4 flex flex-wrap items-center justify-center gap-3 ${bannerBg}`}
                  >
                    {!reducedMotion && (
                      <motion.div
                        aria-hidden="true"
                        initial={{ x: '-35%' }}
                        animate={{ x: '260%' }}
                        transition={{ duration: 0.72, ease: KNOCKOUT_EASE }}
                        className="will-change-transform pointer-events-none absolute inset-y-0 left-0 w-44 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                      />
                    )}
                    {isTieRound ? (
                      <>
                        <span className="font-grotesk text-xl sm:text-3xl font-black uppercase tracking-tight text-amber-200">
                          ⚖️ TIE! +1 ADDED TO POT
                        </span>
                        <span className="px-3.5 py-1 rounded-lg bg-[#241C0E] border border-[#E8A838] font-grotesk text-sm sm:text-lg font-black text-[#E8A838] tracking-wide">
                          NEXT ROUND WORTH {(res.potAfter ?? 1) + 1} PTS!
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="font-grotesk text-2xl sm:text-4xl font-black uppercase tracking-tight text-[#F3F6F5]">
                          {res.cards[res.winner as PlayerRole].name.toUpperCase()} WINS
                        </span>
                        {(res.potBefore ?? 0) > 0 ? (
                          <motion.span
                            initial={reducedMotion ? false : { scale: 0.85, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={SPRING_POP}
                            className="will-change-transform px-3.5 py-1 rounded-lg font-grotesk text-base sm:text-xl font-black bg-gradient-to-r from-[#F5A623] to-[#FDE047] text-[#140F06] shadow-[0_0_22px_rgba(245,166,35,0.55)]"
                          >
                            🏆 JACKPOT CLAIMED! +{res.pointsAwarded} PTS
                          </motion.span>
                        ) : (
                          <span
                            className={`px-3 py-0.5 rounded-lg font-grotesk text-lg sm:text-xl font-black ${youWonRound
                              ? 'bg-[#32E6C5] text-[#081311]'
                              : 'bg-[#E8A838] text-[#140F06]'
                              }`}
                          >
                            +{res.pointsAwarded} PT{res.pointsAwarded > 1 ? 'S' : ''}
                          </span>
                        )}
                      </>
                    )}
                  </motion.div>
                ) : (
                  <div className="text-xs sm:text-sm font-mono font-bold uppercase tracking-[0.24em] text-[#DCE5E2]">
                    {showdownStage === 'reveal'
                      ? 'CARD REVEAL · BASE CALLED TRAIT'
                      : showdownStage === 'class_adv'
                        ? 'CLASS ADVANTAGE MATCHUP'
                        : showdownStage === 'relic_self' || showdownStage === 'relic_opp'
                          ? 'ANCIENT RELIC ACTIVATION'
                          : `${traitTheme.fullName} BREAKDOWN`}
                  </div>
                )}
              </div>

              {/* 3-Column Showdown Arena (Stacks cleanly < 900px) */}
              <div className="relative flex-1 min-h-0 w-full max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 min-[900px]:grid-cols-[minmax(210px,1fr)_minmax(340px,1.2fr)_minmax(210px,1fr)] items-center gap-5 min-[900px]:gap-6">
                {/* LEFT COLUMN: OVERHEAD WINGED CLASS CREST + YOUR CARD + DOCKED MINI RELIC + TOTAL BOX */}
                <div className="flex flex-col items-center gap-2.5">
                  {renderOverheadClassBanner(yourClassStatus, yourRole, true)}

                  <div className="min-h-[24px] flex items-center justify-center gap-2">
                    <span
                      className={`text-xs font-black uppercase tracking-[0.18em] ${showOutcomeImpact && youWonRound
                        ? 'text-[#32E6C5]'
                        : 'text-[#32E6C5]/85'
                        }`}
                    >
                      {showOutcomeImpact && youWonRound ? 'YOU · WINNER' : 'YOU'}
                    </span>
                    <span className="text-xs font-bold text-[#DCE5E2]">
                      {res.cards[yourRole].name} · {CLASS_META[res.cards[yourRole].godClass].label}
                    </span>
                  </div>

                  <div className="relative w-40 sm:w-48 min-[900px]:w-52 aspect-[2/3] perspective-800">
                    {!reducedMotion && (
                      <motion.div
                        aria-hidden="true"
                        animate={{ scale: [1, 1.08, 1], opacity: [0.42, 0.72, 0.42] }}
                        transition={{ duration: 2.8, ease: 'easeInOut', repeat: Infinity }}
                        className="will-change-transform pointer-events-none absolute -inset-5 rounded-3xl"
                        style={{
                          background:
                            'radial-gradient(circle, rgba(50, 230, 197, 0.32) 0%, transparent 72%)',
                        }}
                      />
                    )}
                    {/* Rotating Sunray Halo + Rising Embers on Winner */}
                    {!reducedMotion && showOutcomeImpact && youWonRound && (
                      <>
                        <motion.div
                          aria-hidden="true"
                          animate={{ rotate: 360 }}
                          transition={{ duration: 12, ease: 'linear', repeat: Infinity }}
                          className="will-change-transform pointer-events-none absolute -inset-7 rounded-full opacity-55"
                          style={{
                            background:
                              'conic-gradient(from 0deg, transparent 0deg, rgba(50,230,197,0.32) 25deg, transparent 55deg, rgba(232,168,56,0.28) 125deg, transparent 160deg, rgba(50,230,197,0.3) 235deg, transparent 275deg, rgba(232,168,56,0.22) 325deg, transparent 360deg)',
                          }}
                        />
                        {[0, 1, 2, 3].map((eb) => (
                          <motion.span
                            key={`win-ember-you-${eb}`}
                            aria-hidden="true"
                            animate={{ y: [0, -52], opacity: [0, 0.95, 0], scale: [0.6, 1.15, 0.4] }}
                            transition={{
                              duration: 1.5 + eb * 0.28,
                              delay: eb * 0.28,
                              repeat: Infinity,
                              ease: 'easeOut',
                            }}
                            style={{ left: `${18 + eb * 21}%`, bottom: `${10 + eb * 14}%` }}
                            className="will-change-transform pointer-events-none absolute w-1.5 h-1.5 rounded-full bg-[#32E6C5]"
                          />
                        ))}
                      </>
                    )}

                    <motion.div
                      animate={
                        !reducedMotion && showdownStage !== 'result'
                          ? { y: [-3, 3, -3], rotate: [-0.6, 0.6, -0.6] }
                          : { y: 0, rotate: 0 }
                      }
                      transition={
                        !reducedMotion && showdownStage !== 'result'
                          ? { duration: 3.4, ease: 'easeInOut', repeat: Infinity }
                          : { duration: 0.2 }
                      }
                      className="will-change-transform relative w-full h-full preserve-3d"
                    >
                      <motion.div
                        key={`stage-you-${activeShowdown?.roundId ?? res.round}`}
                        initial={reducedMotion ? false : { rotateY: 180 }}
                        animate={getStageCardMotion(yourRole)}
                        transition={
                          showdownStage === 'reveal'
                            ? { duration: 0.55, ease: CINEMATIC_EASE }
                            : showdownStage === 'result'
                              ? { duration: 0.52, ease: CINEMATIC_EASE }
                              : CARD_SPRING
                        }
                        className={`will-change-transform relative w-full h-full rounded-2xl preserve-3d ${showdownStage === 'result' && youWonRound
                          ? isDemolitionImpact
                            ? 'ring-4 ring-[#E8A838]'
                            : 'ring-4 ring-[#32E6C5]'
                          : yourCardIsTitan
                            ? 'ring-2 ring-[#E8A838]'
                            : ''
                          }`}
                      >
                        <div className="relative w-full h-full backface-hidden rounded-2xl overflow-hidden">
                          <GodArt card={res.cards[yourRole]} activeTrait={displayTrait} />
                          {showdownStage === 'result' && oppWonRound && (
                            <>
                              <motion.div
                                aria-hidden="true"
                                initial={reducedMotion ? false : { opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ duration: 0.32, ease: CINEMATIC_EASE }}
                                className="will-change-transform pointer-events-none absolute inset-0 z-10 grayscale brightness-75"
                              >
                                <GodArt card={res.cards[yourRole]} activeTrait={displayTrait} />
                              </motion.div>
                              <CardCrackOverlay reducedMotion={reducedMotion} />
                            </>
                          )}
                        </div>
                        {!reducedMotion && (
                          <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl">
                            <CardBack variant="mint" />
                          </div>
                        )}
                      </motion.div>
                    </motion.div>

                    {/* Docked Mini Relic Card tucked neatly at bottom-right inner corner during math & result */}
                    {renderDockedRelicMini(yourRole, 'left')}
                  </div>

                  {/* Large Framed Stat Box below Your Card */}
                  <motion.div
                    animate={
                      !reducedMotion && showOutcomeImpact && youWonRound
                        ? { scale: [1, 1.28, 1] }
                        : { scale: 1 }
                    }
                    transition={{ duration: 0.42, ease: KNOCKOUT_EASE }}
                    className="will-change-transform mt-2 px-6 py-1.5 rounded-xl bg-[#090D0C] border-2 border-[#32E6C5] shadow-[0_0_24px_-6px_rgba(50,230,197,0.45)] flex items-center gap-2"
                  >
                    <span className="text-xs font-black uppercase text-[#32E6C5]/80">
                      {traitTheme.label}
                    </span>
                    <span className="font-grotesk text-3xl sm:text-4xl font-black font-mono tabular-nums text-[#32E6C5] leading-none">
                      <AnimatedCountUpNumber
                        from={yourBase}
                        to={yourDisplayedTotal}
                        reducedMotion={reducedMotion}
                      />
                    </span>
                  </motion.div>
                </div>

                {/* CENTER COLUMN: VS CORE + STAGE-SPECIFIC CALLOUTS (NO INFO CLUTTER IN EARLY STAGES!) */}
                <div className="flex flex-col items-center gap-3 relative min-w-0">
                  {/* Energy Strike Beam during 'class_adv' */}
                  {!reducedMotion && classStrikeDir && (
                    <motion.div
                      key={`class-strike-${res.round}-${classStrikeDir}`}
                      initial={{ x: classStrikeDir === 'right' ? -130 : 130, opacity: 1, scaleX: 0.5 }}
                      animate={{ x: classStrikeDir === 'right' ? 130 : -130, opacity: 0, scaleX: 1.8 }}
                      transition={{ duration: 0.7, ease: CINEMATIC_EASE }}
                      className={`will-change-transform pointer-events-none absolute top-10 w-36 h-1.5 rounded-full ${classStrikeDir === 'right'
                        ? 'bg-gradient-to-r from-[#32E6C5] via-white to-[#32E6C5]'
                        : 'bg-gradient-to-r from-[#E8A838] via-white to-[#E8A838]'
                        }`}
                    />
                  )}

                  {!reducedMotion && showdownStage === 'result' && (
                    <>
                      <motion.div
                        key={`stage-shock-${res.round}`}
                        initial={{ scale: 0.4, opacity: 0.95 }}
                        animate={{ scale: isDemolitionImpact ? 4.1 : 3.1, opacity: 0 }}
                        transition={{ duration: isDemolitionImpact ? 0.65 : 0.5, ease: 'easeOut' }}
                        className={`will-change-transform pointer-events-none absolute top-4 w-20 h-20 rounded-full border-4 ${isDemolitionImpact ? 'border-[#F26457]' : 'border-[#E8A838]'
                          }`}
                      />
                      {[0, 1, 2, 3, 4, 5].map((sp) => {
                        const ang = (sp / 6) * Math.PI * 2;
                        return (
                          <motion.span
                            key={`vs-burst-${res.round}-${sp}`}
                            initial={{ x: 0, y: 0, scale: 1.2, opacity: 1 }}
                            animate={{
                              x: Math.cos(ang) * 76,
                              y: Math.sin(ang) * 76,
                              scale: 0.3,
                              opacity: 0,
                            }}
                            transition={{ duration: 0.45, ease: 'easeOut' }}
                            className="will-change-transform pointer-events-none absolute top-10 w-2.5 h-2.5 rounded-full bg-[#FDE047] shadow-[0_0_8px_#E8A838]"
                          />
                        );
                      })}
                    </>
                  )}

                  {/* Tie Round: Golden Energy Orb Pulsing Into Pot */}
                  {!reducedMotion && showOutcomeImpact && isTieRound && (
                    <motion.div
                      key={`pot-orb-${res.round}`}
                      initial={{ y: 0, scale: 0.7, opacity: 0.95 }}
                      animate={{ y: -135, scale: [1.35, 0.9, 0.55], opacity: [1, 1, 0] }}
                      transition={{ duration: 0.95, ease: KNOCKOUT_EASE }}
                      className="will-change-transform pointer-events-none z-40 absolute top-2 w-8 h-8 rounded-full bg-gradient-to-br from-[#FDE047] to-[#E8A838] border-2 border-white/80 shadow-[0_0_24px_rgba(245,166,35,0.85)] flex items-center justify-center font-mono text-xs font-black text-[#140F06]"
                    >
                      +1
                    </motion.div>
                  )}

                  {/* Claimed Jackpot: Brief Golden Burst Sweeping Toward Winner Score */}
                  {!reducedMotion &&
                    showOutcomeImpact &&
                    !isTieRound &&
                    (res.potBefore ?? 0) > 0 && (
                      <motion.div
                        key={`jackpot-burst-${res.round}`}
                        initial={{ x: 0, y: 0, scale: 0.6, opacity: 1 }}
                        animate={{
                          x: youWonRound ? -250 : 250,
                          y: -155,
                          scale: [1.4, 1.15, 0.65],
                          opacity: [1, 1, 0],
                        }}
                        transition={{ duration: 0.85, ease: KNOCKOUT_EASE }}
                        className="will-change-transform pointer-events-none z-40 absolute px-3 py-1 rounded-full bg-gradient-to-r from-[#F5A623] to-[#FDE047] text-[#140F06] font-grotesk font-black text-sm shadow-[0_0_26px_rgba(245,166,35,0.85)]"
                      >
                        🏆 +{res.pointsAwarded}
                      </motion.div>
                    )}

                  {/* Flying "+1" / "+Pts" */}
                  {!reducedMotion && flyScorePop && (
                    <motion.div
                      key={`fly-score-${flyScorePop.key}`}
                      initial={{ x: 0, y: 0, scale: 0.85, opacity: 1 }}
                      animate={{
                        x: flyScorePop.role === yourRole ? -260 : 260,
                        y: -170,
                        scale: [1.3, 1.1, 0.75],
                        opacity: [1, 1, 0],
                      }}
                      transition={{ duration: 0.62, ease: KNOCKOUT_EASE }}
                      className={`will-change-transform pointer-events-none z-40 absolute px-3 py-1 rounded-full font-grotesk font-black text-base shadow-xl ${flyScorePop.role === yourRole
                        ? 'bg-[#32E6C5] text-[#0D1110]'
                        : 'bg-[#E8A838] text-[#0D1110]'
                        }`}
                    >
                      +{flyScorePop.points}
                    </motion.div>
                  )}

                  {/* Circular Glowing VS Emblem */}
                  <motion.div
                    animate={!reducedMotion ? { scale: [1, 1.06, 1] } : undefined}
                    transition={{ duration: 2.2, ease: 'easeInOut', repeat: Infinity }}
                    className="will-change-transform w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#141918] border-2 border-[#E8A838] flex items-center justify-center font-grotesk font-black text-lg sm:text-xl text-[#E8A838] shadow-[0_0_28px_rgba(232,168,56,0.35)]"
                  >
                    VS
                  </motion.div>

                  {/* Impact Callout + Result Summary Line (Stage 5 'result' ONLY) */}
                  <div className="min-h-[48px] flex flex-col items-center justify-center gap-1 text-center">
                    {showOutcomeImpact && (
                      <>
                        <motion.div
                          initial={reducedMotion ? false : { scale: 1.45, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={SPRING_POP}
                          className={`will-change-transform font-grotesk text-base sm:text-xl font-black tracking-wide uppercase ${isTieRound
                            ? 'text-[#E8A838]'
                            : isDemolitionImpact
                              ? 'text-[#F26457]'
                              : isPhotoFinish
                                ? 'text-[#E8A838]'
                                : youWonRound
                                  ? 'text-[#32E6C5]'
                                  : 'text-[#E8A838]'
                            }`}
                        >
                          {isTieRound
                            ? '🤝 EVEN CLASH!'
                            : isDemolitionImpact
                              ? `🔥 +${margin} DEMOLITION!`
                              : isPhotoFinish
                                ? '⚡ PHOTO FINISH!'
                                : '💥 KNOCKOUT!'}
                        </motion.div>

                        <div className="text-xs sm:text-sm font-bold text-[#DCE5E2] font-mono tabular-nums">
                          {isTieRound ? (
                            <span>
                              {traitTheme.label}{' '}
                              <span className="text-[#32E6C5]">{res.finals[yourRole]}</span> ties{' '}
                              <span className="text-[#E8A838]">{res.finals[oppRole]}</span> ·{' '}
                              {res.tieBreakNote ?? '+1 added to Pot'}
                            </span>
                          ) : (
                            <span>
                              {traitTheme.label}{' '}
                              <span className={youWonRound ? 'text-[#32E6C5]' : 'text-[#E8A838]'}>
                                {Math.max(res.finals[yourRole], res.finals[oppRole])}
                              </span>{' '}
                              beats{' '}
                              <span className={youWonRound ? 'text-[#E8A838]' : 'text-[#32E6C5]'}>
                                {Math.min(res.finals[yourRole], res.finals[oppRole])}
                              </span>{' '}
                              · by {margin}
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {/* SINGLE-TRAIT BREAKDOWN CARD (Stage 4 'math' & Stage 5 'result' ONLY) */}
                  {(showdownStage === 'math' || showdownStage === 'result') && (
                    <motion.div
                      initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.28, ease: CINEMATIC_EASE }}
                      className="will-change-transform w-full rounded-2xl bg-[#0F1413]/95 border border-white/15 p-3.5 sm:p-4 space-y-3 shadow-2xl"
                    >
                      <div className="flex items-center justify-center gap-1.5 text-xs font-black uppercase tracking-widest text-white">
                        <span>{traitTheme.icon}</span>
                        <span>{traitTheme.fullName} BREAKDOWN</span>
                      </div>

                      {/* Single Glowing Tug-of-War Bar flanked by Totals + Dividing Spark + Centered Trait Pill */}
                      <div className="flex items-center gap-3">
                        <span className="font-grotesk text-xl sm:text-2xl font-black font-mono tabular-nums text-[#32E6C5] min-w-[36px] text-left">
                          {res.finals[yourRole]}
                        </span>

                        <div className="relative flex-1 h-3 rounded-full bg-[#E8A838] border border-white/20 overflow-visible flex items-center">
                          <div className="absolute inset-0 rounded-full overflow-hidden">
                            <motion.div
                              initial={{ scaleX: 0.5 }}
                              animate={{ scaleX: tugPercent / 100 }}
                              transition={{ duration: 0.55, ease: CINEMATIC_EASE }}
                              style={{ transformOrigin: 'left' }}
                              className="will-change-transform h-full w-full bg-[#32E6C5]"
                            />
                          </div>
                          <motion.div
                            animate={{ x: `${tugPercent}%` }}
                            transition={{ duration: 0.55, ease: CINEMATIC_EASE }}
                            className="will-change-transform pointer-events-none absolute inset-0 z-20"
                          >
                            <div className="absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white border-2 border-[#E8A838] shadow-[0_0_12px_#FFFFFF]" />
                          </motion.div>
                        </div>

                        <span className="font-grotesk text-xl sm:text-2xl font-black font-mono tabular-nums text-[#E8A838] min-w-[36px] text-right">
                          {res.finals[oppRole]}
                        </span>
                      </div>

                      {/* Clear Single-Trait Math Equations for Both Sides */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs font-mono tabular-nums">
                        <div className="rounded-lg bg-[#0B100F] border border-[#32E6C5]/25 px-3 py-2 text-center sm:text-left flex flex-wrap items-center justify-center sm:justify-start gap-1">
                          <span className="text-[#8C9895]">Base </span>
                          <span className="font-black text-[#32E6C5]">{yourBase}</span>
                          {yourClassBonus > 0 && (
                            <span className="text-[#32E6C5] font-bold"> + Class {yourClassBonus}</span>
                          )}
                          {yourRelicMod !== 0 && (
                            <span
                              className={`font-bold ${yourRelicMod > 0 ? 'text-amber-300' : 'text-[#F26457]'
                                }`}
                            >
                              {yourRelicMod > 0
                                ? ` + Relic ${yourRelicMod}`
                                : ` - ${Math.abs(yourRelicMod)}`}
                            </span>
                          )}
                          <span className="font-black text-white"> = {res.finals[yourRole]}</span>
                        </div>

                        <div className="rounded-lg bg-[#0B100F] border border-[#E8A838]/25 px-3 py-2 text-center sm:text-right flex flex-wrap items-center justify-center sm:justify-end gap-1">
                          <span className="text-[#8C9895]">Base </span>
                          <span className="font-black text-[#E8A838]">{oppBase}</span>
                          {oppClassBonus > 0 && (
                            <span className="text-[#E8A838] font-bold"> + Class {oppClassBonus}</span>
                          )}
                          {oppRelicMod !== 0 && (
                            <span
                              className={`font-bold ${oppRelicMod > 0 ? 'text-amber-300' : 'text-[#F26457]'
                                }`}
                            >
                              {oppRelicMod > 0
                                ? ` + Relic ${oppRelicMod}`
                                : ` - ${Math.abs(oppRelicMod)}`}
                            </span>
                          )}
                          <span className="font-black text-white"> = {res.finals[oppRole]}</span>
                        </div>
                      </div>

                      {/* Loki / Pandora Modification Callout */}
                      {((res.originalTrait && res.originalTrait !== res.trait) ||
                        yourRelicUsed?.id === 'pandora_box' ||
                        oppRelicUsed?.id === 'pandora_box') && (
                          <div className="text-center text-xs font-bold text-amber-300">
                            {res.originalTrait && res.originalTrait !== res.trait
                              ? `🎭 Flipped from ${res.originalTrait.toUpperCase()} → ${res.trait.toUpperCase()}`
                              : null}
                            {res.originalTrait &&
                              res.originalTrait !== res.trait &&
                              (yourRelicUsed?.id === 'pandora_box' || oppRelicUsed?.id === 'pandora_box')
                              ? ' · '
                              : null}
                            {(yourRelicUsed?.id === 'pandora_box' || oppRelicUsed?.id === 'pandora_box') &&
                              !res.relicBlocked?.[
                              yourRelicUsed?.id === 'pandora_box' ? yourRole : oppRole
                              ]
                              ? '📦 Base Stats Swapped'
                              : null}
                          </div>
                        )}

                      {/* Active Relic Strip inside Breakdown Card */}
                      {hasAnyRelic && (
                        <div className="pt-2 border-t border-white/10 space-y-1.5">
                          {([
                            { role: yourRole, relic: yourRelicUsed },
                            { role: oppRole, relic: oppRelicUsed },
                          ] as const).map((entry) => {
                            if (!entry.relic) return null;
                            const isOwnerYou = entry.role === yourRole;
                            const msg = getRelicPowerMessage(
                              entry.relic,
                              entry.role,
                              res,
                              yourRole,
                              opponentName
                            );
                            const isCancelled = Boolean(res.relicBlocked?.[entry.role]);
                            return (
                              <div
                                key={`breakdown-relic-${entry.role}`}
                                className="flex items-center gap-2.5 rounded-xl bg-[#0B100F] border border-[#E8A838]/35 px-2.5 py-1.5 text-left"
                              >
                                <div className="w-7 h-9 rounded-md border border-[#E8A838]/70 overflow-hidden shrink-0">
                                  <RelicArt relic={entry.relic} className="w-full h-full" />
                                </div>
                                <div className="min-w-0 flex-1 text-xs sm:text-sm leading-snug">
                                  <span
                                    className={`font-black text-[10px] uppercase mr-1.5 px-1.5 py-0.5 rounded ${isOwnerYou
                                      ? 'bg-[#102320] text-[#32E6C5]'
                                      : 'bg-[#241C0E] text-[#E8A838]'
                                      }`}
                                  >
                                    {isOwnerYou ? 'YOU' : opponentName.toUpperCase()}
                                  </span>
                                  <span className="font-extrabold text-amber-300">
                                    {entry.relic.name}
                                  </span>
                                  <span className="text-[#8C9895]"> — </span>
                                  <span
                                    className={`font-semibold ${isCancelled ? 'text-[#F26457]' : 'text-white'
                                      }`}
                                  >
                                    {msg}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </motion.div>
                  )}

                  {/* CONTINUE Button + Demolition Next-Trait Notice (Stage 5 'result' ONLY) */}
                  {showOutcomeImpact && (
                    <>
                      <motion.button
                        type="button"
                        initial={reducedMotion ? false : { y: 8, scale: 0.96, opacity: 0 }}
                        animate={
                          reducedMotion
                            ? { y: 0, scale: 1, opacity: 1 }
                            : { y: 0, scale: [0.96, 1.04, 1], opacity: 1 }
                        }
                        whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                        transition={{ duration: 0.45, ease: CINEMATIC_EASE }}
                        onClick={handleContinueFromClash}
                        className={`will-change-transform relative overflow-hidden w-full h-11 rounded-xl font-grotesk font-black text-sm sm:text-base uppercase tracking-wide shadow-xl cursor-pointer transition-colors ${youWonRound
                          ? 'bg-[#32E6C5] hover:bg-[#49ebd0] text-[#081311]'
                          : oppWonRound
                            ? 'bg-[#E8A838] hover:bg-[#F2B74B] text-[#140F06]'
                            : 'bg-[#32E6C5] hover:bg-[#49ebd0] text-[#081311]'
                          }`}
                      >
                        {!reducedMotion && (
                          <span
                            aria-hidden="true"
                            className="animate-button-sheen pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                          />
                        )}
                        <span className="relative z-10">
                          {isDemolitionImpact && !state.winner ? 'NEXT: DEMOLITION PICK →' : 'CONTINUE →'}
                        </span>
                      </motion.button>

                      {isDemolitionImpact && !state.winner && (
                        <div className="w-full rounded-xl bg-[#241812] border border-[#F26457]/75 px-3 py-2 text-xs sm:text-sm font-black uppercase tracking-wide text-amber-300 text-center">
                          {res.winner === yourRole
                            ? `+${margin} DEMOLITION — YOU CHOOSE NEXT TRAIT`
                            : `${opponentName.toUpperCase()} WON BY +${margin} — CHOOSING NEXT TRAIT…`}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* RIGHT COLUMN: OVERHEAD WINGED CLASS CREST + OPPONENT CARD + DOCKED MINI RELIC + TOTAL BOX */}
                <div className="flex flex-col items-center gap-2.5">
                  {renderOverheadClassBanner(oppClassStatus, oppRole, false)}

                  <div className="min-h-[24px] flex items-center justify-center gap-2">
                    <span
                      className={`text-xs font-black uppercase tracking-[0.18em] ${showOutcomeImpact && oppWonRound
                        ? 'text-[#E8A838]'
                        : 'text-[#E8A838]/85'
                        }`}
                    >
                      {showOutcomeImpact && oppWonRound
                        ? `${opponentName.toUpperCase()} · WINNER`
                        : opponentName.toUpperCase()}
                    </span>
                    <span className="text-xs font-bold text-[#DCE5E2]">
                      {res.cards[oppRole].name} · {CLASS_META[res.cards[oppRole].godClass].label}
                    </span>
                  </div>

                  <div className="relative w-40 sm:w-48 min-[900px]:w-52 aspect-[2/3] perspective-800">
                    {!reducedMotion && (
                      <motion.div
                        aria-hidden="true"
                        animate={{ scale: [1, 1.08, 1], opacity: [0.42, 0.72, 0.42] }}
                        transition={{ duration: 2.8, delay: 0.4, ease: 'easeInOut', repeat: Infinity }}
                        className="will-change-transform pointer-events-none absolute -inset-5 rounded-3xl"
                        style={{
                          background:
                            'radial-gradient(circle, rgba(232, 168, 56, 0.32) 0%, transparent 72%)',
                        }}
                      />
                    )}
                    {/* Rotating Sunray Halo + Rising Embers on Opponent Winner */}
                    {!reducedMotion && showOutcomeImpact && oppWonRound && (
                      <>
                        <motion.div
                          aria-hidden="true"
                          animate={{ rotate: 360 }}
                          transition={{ duration: 12, ease: 'linear', repeat: Infinity }}
                          className="will-change-transform pointer-events-none absolute -inset-7 rounded-full opacity-55"
                          style={{
                            background:
                              'conic-gradient(from 0deg, transparent 0deg, rgba(232,168,56,0.34) 25deg, transparent 55deg, rgba(242,100,87,0.22) 125deg, transparent 160deg, rgba(232,168,56,0.32) 235deg, transparent 275deg, rgba(242,100,87,0.2) 325deg, transparent 360deg)',
                          }}
                        />
                        {[0, 1, 2, 3].map((eb) => (
                          <motion.span
                            key={`win-ember-opp-${eb}`}
                            aria-hidden="true"
                            animate={{ y: [0, -52], opacity: [0, 0.95, 0], scale: [0.6, 1.15, 0.4] }}
                            transition={{
                              duration: 1.5 + eb * 0.28,
                              delay: eb * 0.28,
                              repeat: Infinity,
                              ease: 'easeOut',
                            }}
                            style={{ left: `${18 + eb * 21}%`, bottom: `${10 + eb * 14}%` }}
                            className="will-change-transform pointer-events-none absolute w-1.5 h-1.5 rounded-full bg-[#E8A838]"
                          />
                        ))}
                      </>
                    )}

                    <motion.div
                      animate={
                        !reducedMotion && showdownStage !== 'result'
                          ? { y: [3, -3, 3], rotate: [0.6, -0.6, 0.6] }
                          : { y: 0, rotate: 0 }
                      }
                      transition={
                        !reducedMotion && showdownStage !== 'result'
                          ? { duration: 3.8, ease: 'easeInOut', repeat: Infinity }
                          : { duration: 0.2 }
                      }
                      className="will-change-transform relative w-full h-full preserve-3d"
                    >
                      <motion.div
                        key={`stage-opp-${activeShowdown?.roundId ?? res.round}`}
                        initial={reducedMotion ? false : { rotateY: 180 }}
                        animate={getStageCardMotion(oppRole)}
                        transition={
                          showdownStage === 'reveal'
                            ? { duration: 0.55, ease: CINEMATIC_EASE }
                            : showdownStage === 'result'
                              ? { duration: 0.52, ease: CINEMATIC_EASE }
                              : CARD_SPRING
                        }
                        className={`will-change-transform relative w-full h-full rounded-2xl preserve-3d ${showdownStage === 'result' && oppWonRound
                          ? 'ring-4 ring-[#E8A838]'
                          : oppCardIsTitan
                            ? 'ring-2 ring-[#E8A838]'
                            : ''
                          }`}
                      >
                        <div className="relative w-full h-full backface-hidden rounded-2xl overflow-hidden">
                          <GodArt card={res.cards[oppRole]} activeTrait={displayTrait} />
                          {showdownStage === 'result' && youWonRound && (
                            <>
                              <motion.div
                                aria-hidden="true"
                                initial={reducedMotion ? false : { opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ duration: 0.32, ease: CINEMATIC_EASE }}
                                className="will-change-transform pointer-events-none absolute inset-0 z-10 grayscale brightness-75"
                              >
                                <GodArt card={res.cards[oppRole]} activeTrait={displayTrait} />
                              </motion.div>
                              <CardCrackOverlay reducedMotion={reducedMotion} />
                            </>
                          )}
                        </div>
                        {!reducedMotion && (
                          <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl">
                            <CardBack variant="amber" />
                          </div>
                        )}
                      </motion.div>
                    </motion.div>

                    {/* Docked Mini Relic Card tucked neatly at bottom-left inner corner during math & result */}
                    {renderDockedRelicMini(oppRole, 'right')}
                  </div>

                  {/* Large Framed Stat Box below Opponent Card */}
                  <motion.div
                    animate={
                      !reducedMotion && showOutcomeImpact && oppWonRound
                        ? { scale: [1, 1.28, 1] }
                        : { scale: 1 }
                    }
                    transition={{ duration: 0.42, ease: KNOCKOUT_EASE }}
                    className="will-change-transform mt-2 px-6 py-1.5 rounded-xl bg-[#090D0C] border-2 border-[#E8A838] shadow-[0_0_24px_-6px_rgba(232,168,56,0.45)] flex items-center gap-2"
                  >
                    <span className="text-xs font-black uppercase text-[#E8A838]/80">
                      {traitTheme.label}
                    </span>
                    <span className="font-grotesk text-3xl sm:text-4xl font-black font-mono tabular-nums text-[#E8A838] leading-none">
                      <AnimatedCountUpNumber
                        from={oppBase}
                        to={oppDisplayedTotal}
                        reducedMotion={reducedMotion}
                      />
                    </span>
                  </motion.div>
                </div>

                {/* SEQUENTIAL STAGE 3a / 3b OVERLAY: RELIC ACTIVATION SHOWCASE */}
                <AnimatePresence>{renderPhase2RelicFX()}</AnimatePresence>
              </div>

              <div className="h-2 shrink-0" />
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Full-Viewport Obsidian Slate Battlemat (#0A0E0D) */}
      <motion.div
        animate={!reducedMotion && tableShake ? { x: [-4, 4, -2, 2, 0] } : { x: 0 }}
        transition={{ duration: 0.26, ease: 'easeOut' }}
        className={`will-change-transform relative w-full rounded-[24px] border bg-[#0A0E0D] p-4 sm:p-6 overflow-hidden transition-colors duration-500 ${isJackpotPot
          ? 'border-[#F5A623]/80 shadow-[0_0_50px_-8px_rgba(245,166,35,0.45)]'
          : 'border-white/10 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.95)]'
          }`}
        style={{
          backgroundImage: [
            'radial-gradient(circle at 22% 52%, rgba(50, 230, 197, 0.09) 0%, transparent 48%)',
            'radial-gradient(circle at 78% 52%, rgba(245, 166, 35, 0.09) 0%, transparent 48%)',
            `radial-gradient(circle at 50% 6%, ${traitTheme.glow} 0%, transparent 42%)`,
          ].join(', '),
        }}
        onClick={state.winner && !isResult && !activeShowdown ? skipResultReveal : undefined}
      >
        {/* Full-Arena SVG Arcane Compass & Concentric Rune Rings Centered Behind VS Core */}
        <svg
          viewBox="0 0 800 800"
          aria-hidden="true"
          className={`pointer-events-none absolute left-1/2 top-[48%] -translate-x-1/2 -translate-y-1/2 w-[560px] sm:w-[760px] h-[560px] sm:h-[760px] text-[#9BB2AC] opacity-[0.14] ${reducedMotion ? '' : 'animate-[spin_90s_linear_infinite]'
            }`}
          fill="none"
        >
          <circle cx="400" cy="400" r="370" stroke="currentColor" strokeWidth="1" />
          <circle cx="400" cy="400" r="310" stroke="currentColor" strokeWidth="1" strokeDasharray="4 10" />
          <circle cx="400" cy="400" r="245" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="400" cy="400" r="195" stroke="currentColor" strokeWidth="1" strokeDasharray="2 8" />
          <circle cx="400" cy="400" r="135" stroke="currentColor" strokeWidth="1.2" />
          <path
            d="M400 18 V782 M18 400 H782 M138 138 L662 662 M662 138 L138 662"
            stroke="currentColor"
            strokeWidth="0.8"
          />
          <polygon
            points="400,60 442,358 740,400 442,442 400,740 358,442 60,400 358,358"
            stroke="currentColor"
            strokeWidth="0.9"
          />
        </svg>

        {/* TOP HUD BAR: R7/27 Pill (Left) | Sculpted Chamfered Crest + POT (Center) | Grouped Utility Cluster (Right) */}
        <div className="relative z-20 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-start gap-3">
          {/* Top-Left: Sleek Dark-Glass Round & Trait Pill + Match Point / Peek chips */}
          <div className="flex flex-col items-start gap-1.5 min-h-[36px]">
            <div
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#0C1211]/95 border text-xs font-mono font-bold tracking-wider uppercase"
              style={{
                borderColor: `${traitTheme.color}99`,
              }}
            >
              <span className="text-[#F3F6F5]">
                {state.suddenDeath ? 'SUDDEN DEATH' : `R${state.round} / ${TOTAL_ROUNDS}`}
              </span>
              <span className="text-[#8C9895]">·</span>
              <span style={{ color: traitTheme.color }}>{traitTheme.fullName}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {state.winner && (isResult || showdownStage === 'result') && (
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full border text-[11px] font-black tracking-wider ${state.winner === yourRole
                    ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                    : state.winner === 'draw'
                      ? 'bg-[#241C0E] border-[#E8A838] text-[#E8A838]'
                      : 'bg-[#251312] border-[#F26457] text-[#F26457]'
                    }`}
                >
                  {state.winner === yourRole ? 'VICTORY' : state.winner === 'draw' ? 'DRAW' : 'DEFEAT'}
                </span>
              )}

              {isMatchPoint && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#251312] border border-[#F26457] text-[10px] font-black text-[#F26457]">
                  <Zap className="w-3 h-3 fill-current" aria-hidden="true" />
                  MATCH POINT
                </span>
              )}
            </div>
          </div>

          {/* Top-Center: Sculpted Chamfered Hero Emblem + Integrated Recessed POT Tab */}
          <div className="relative flex flex-col items-center text-center mx-auto">
            <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.32em] text-[#9BA8A5] mb-1">
              CLASH OF PANTHEONS
            </div>

            {/* Chamfered Dark-Metallic Crest Outer Bevel */}
            <div
              className="relative p-[1.5px]"
              style={{
                background: `linear-gradient(180deg, rgba(255,255,255,0.22) 0%, ${traitTheme.color} 100%)`,
                clipPath:
                  'polygon(16px 0, calc(100% - 16px) 0, 100% 50%, calc(100% - 16px) 100%, 16px 100%, 0 50%)',
                filter: `drop-shadow(0 0 18px ${traitTheme.aura})`,
              }}
            >
              <div
                className="relative px-7 sm:px-10 py-2 bg-gradient-to-b from-[#172120] via-[#101716] to-[#0B100F] flex items-center justify-center gap-2.5 sm:gap-3"
                style={{
                  clipPath:
                    'polygon(15px 0, calc(100% - 15px) 0, 100% 50%, calc(100% - 15px) 100%, 15px 100%, 0 50%)',
                }}
              >
                <div
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#0A0E0D]/80 border flex items-center justify-center shrink-0"
                  style={{ borderColor: `${traitTheme.color}99` }}
                >
                  <TraitSvgIcon
                    trait={state.trait}
                    className="w-4 h-4 sm:w-5 sm:h-5"
                    style={{ color: traitTheme.color }}
                  />
                </div>
                <h2 className="font-grotesk text-lg sm:text-2xl md:text-3xl font-black tracking-wider uppercase leading-none text-[#F3F6F5] sm:whitespace-nowrap">
                  {traitTheme.fullName} CLASH
                </h2>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-10 bottom-0 h-[2px] opacity-90"
                  style={{ background: traitTheme.color }}
                />
              </div>
            </div>

            {/* Integrated Recessed POT Tab Tucked Directly Underneath */}
            <div
              className="-mt-[1px] px-5 py-1 text-[11px] font-mono font-black uppercase tracking-widest tabular-nums border-x border-b"
              style={{
                background: state.pot > 0 ? '#241B0D' : '#0D1312',
                borderColor: state.pot > 0 ? 'rgba(245,166,35,0.65)' : 'rgba(255,255,255,0.16)',
                color: state.pot > 0 ? '#F5A623' : '#C7D1CE',
                clipPath: 'polygon(0 0, 100% 0, calc(100% - 10px) 100%, 10px 100%)',
              }}
            >
              {state.pot > 0 ? `POT: +${state.pot}` : 'POT: 0'}
            </div>
          </div>

          {/* Top-Right: Grouped Utility Cluster (Class Help (+8) | Log ({n})) */}
          <div className="flex flex-wrap items-center justify-center md:justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setHoveredHelpClass(null);
                setPinnedHelpClass(selectedCardObj?.godClass ?? null);
                setShowWheel(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D1312]/95 hover:bg-[#17201E] border border-white/15 hover:border-[#E8A838]/60 text-xs font-bold text-[#DCE5E2] hover:text-amber-300 transition-colors cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-[#E8A838]" aria-hidden="true" />
              Class Help (+8)
            </button>
            <button
              type="button"
              onClick={() => setShowLog((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${showLog
                ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                : 'bg-[#0D1312]/95 hover:bg-[#17201E] border-white/15 text-[#DCE5E2] hover:text-white'
                }`}
            >
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              Log ({roundLog.length})
            </button>
          </div>
        </div>

        {/* MOBILE / COMPACT FLOATING SCORES (< lg): vertical stack (name -> streak -> numeral) */}
        <div className="relative z-10 flex lg:hidden items-start justify-between pt-3 px-2">
          <div className="relative flex flex-col items-center gap-1">
            <span className="text-xs font-extrabold tracking-[0.2em] text-[#32E6C5]">YOU</span>
            {myStreak >= 2 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#102320] border border-[#32E6C5]/55 text-[9px] font-black text-[#32E6C5]">
                <Flame className="w-2.5 h-2.5 fill-[#32E6C5] text-[#32E6C5]" aria-hidden="true" />
                {myStreak}× STREAK
              </span>
            )}
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={`mob-my-score-${myScore}`}
                initial={{ y: 18, scale: 0.92, opacity: 0 }}
                animate={{ y: 0, scale: 1, opacity: 1 }}
                exit={{ y: -18, scale: 0.92, opacity: 0 }}
                transition={CARD_SPRING}
                style={{
                  textShadow: '0 0 24px rgba(50, 230, 197, 0.55)',
                  filter: 'drop-shadow(0 0 8px rgba(50, 230, 197, 0.35))',
                }}
                className="will-change-transform text-5xl sm:text-6xl font-black font-mono tabular-nums text-[#32E6C5] leading-none"
              >
                {myScore}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="relative flex flex-col items-center gap-1">
            <span className="text-xs font-extrabold tracking-[0.2em] text-[#F5A623]">
              {opponentName.toUpperCase()}
            </span>
            {oppStreak >= 2 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#241812] border border-[#F5A623]/55 text-[9px] font-black text-[#F5A623]">
                <Flame className="w-2.5 h-2.5 fill-[#F5A623] text-[#F5A623]" aria-hidden="true" />
                {oppStreak}× STREAK
              </span>
            )}
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={`mob-opp-score-${oppScore}`}
                initial={{ y: 18, scale: 0.92, opacity: 0 }}
                animate={{ y: 0, scale: 1, opacity: 1 }}
                exit={{ y: -18, scale: 0.92, opacity: 0 }}
                transition={CARD_SPRING}
                style={{
                  textShadow: '0 0 24px rgba(245, 166, 35, 0.55)',
                  filter: 'drop-shadow(0 0 8px rgba(245, 166, 35, 0.35))',
                }}
                className="will-change-transform text-5xl sm:text-6xl font-black font-mono tabular-nums text-[#F5A623] leading-none"
              >
                {oppScore}
              </motion.div>
            </AnimatePresence>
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
                        className={`font-black shrink-0 ${entry.winner === yourRole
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

        {/* Full-Viewport Victory / Defeat Match-Over Overlay Portaled to document.body (z-[9999]) */}
        {isResult &&
          winInfo &&
          !reviewingBoard &&
          typeof document !== 'undefined' &&
          (() => {
            const isVictory = state.winner === yourRole;
            const isDraw = state.winner === 'draw';
            const inDraftSeries = Boolean(seriesProgress?.isDraftSeries);
            const mySeriesWins = seriesProgress?.scores?.[yourRole] ?? 0;
            const oppSeriesWins = seriesProgress?.scores?.[oppRole] ?? 0;
            const seriesNeeded = seriesProgress?.neededWins ?? 99;
            const seriesDecided =
              Boolean(seriesWinner) || mySeriesWins >= seriesNeeded || oppSeriesWins >= seriesNeeded;
            const showNextGameCta = inDraftSeries && !seriesDecided && Boolean(onNextSeriesGame);
            const rematchVoted = rematchVotes.includes(yourRole);

            const subtitleLabel = isVictory
              ? `PANTHEON CONQUERED · ${state.winReason === 'clinched'
                ? 'CLINCHED VICTORY'
                : state.winReason === 'sudden_death'
                  ? 'SUDDEN DEATH VICTORY'
                  : 'MATCH COMPLETE'
              }`
              : isDraw
                ? 'PANTHEONS DEADLOCKED · MATCH COMPLETE'
                : `${opponentName.toUpperCase()} PREVAILS · ${state.winReason === 'clinched'
                  ? 'CLINCHED VICTORY'
                  : state.winReason === 'sudden_death'
                    ? 'SUDDEN DEATH DEFEAT'
                    : 'MATCH COMPLETE'
                }`;

            return createPortal(
              <motion.div
                initial={reducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.35, ease: CINEMATIC_EASE }}
                role="dialog"
                aria-modal="true"
                aria-label={isVictory ? 'Victory' : isDraw ? 'Draw' : 'Defeat'}
                className="fixed inset-0 w-screen h-[100dvh] z-[9999] overflow-y-auto overflow-x-hidden lg:overflow-hidden bg-[#0A0E0D]/95 flex flex-col items-center justify-center px-4 py-4 font-inter select-none"
              >
                {/* Split Ambient Radial Light Burst Behind Centerpiece */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none fixed inset-0"
                  style={{
                    background: isVictory
                      ? 'radial-gradient(circle at 50% 42%, rgba(245, 166, 35, 0.24) 0%, rgba(50, 230, 197, 0.14) 32%, rgba(10, 14, 13, 0.92) 72%)'
                      : isDraw
                        ? 'radial-gradient(circle at 50% 42%, rgba(232, 168, 56, 0.16) 0%, rgba(10, 14, 13, 0.94) 72%)'
                        : 'radial-gradient(circle at 50% 42%, rgba(242, 100, 87, 0.22) 0%, rgba(45, 15, 15, 0.14) 34%, rgba(10, 14, 13, 0.95) 72%)',
                  }}
                />

                {/* Subtle Conic Sunrays on Victory */}
                {isVictory && !reducedMotion && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none fixed left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2 w-[900px] h-[900px] opacity-30 animate-[spin_65s_linear_infinite]"
                    style={{
                      background:
                        'conic-gradient(from 0deg, transparent 0deg, rgba(245,166,35,0.22) 14deg, transparent 28deg, rgba(50,230,197,0.16) 70deg, transparent 90deg, rgba(245,166,35,0.2) 140deg, transparent 162deg, rgba(50,230,197,0.16) 210deg, transparent 234deg, rgba(245,166,35,0.22) 285deg, transparent 310deg, rgba(50,230,197,0.16) 342deg, transparent 360deg)',
                      maskImage: 'radial-gradient(circle, black 0%, transparent 66%)',
                      WebkitMaskImage: 'radial-gradient(circle, black 0%, transparent 66%)',
                    }}
                  />
                )}

                {/* Top-to-Bottom Falling Cards Waterfall Along Left (0%-24%) and Right (76%-100%) Flanks */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none fixed inset-0 overflow-hidden z-10"
                >
                  {waterfallCards.map((wc) => {
                    const cardOpacity = isVictory
                      ? wc.opacity
                      : Math.max(0.22, wc.opacity * 0.48);
                    const cardDur = isVictory ? wc.dur : wc.dur * 1.45;
                    return (
                      <div
                        key={wc.key}
                        style={{
                          left: `${wc.leftPct}%`,
                          top: 0,
                          opacity: cardOpacity,
                          ['--fall-dur' as string]: `${cardDur.toFixed(2)}s`,
                          ['--fall-delay' as string]: `${wc.delay.toFixed(2)}s`,
                          ['--r-start' as string]: `${wc.rStart}deg`,
                          ['--r-end' as string]: `${wc.rEnd}deg`,
                        }}
                        className={`${reducedMotion ? 'hidden sm:block' : 'animate-pantheon-card-fall'
                          } pointer-events-none absolute opacity-35 sm:opacity-100`}
                      >
                        <div
                          style={{ transform: `scale(${wc.scale.toFixed(2)})` }}
                          className={`w-16 sm:w-24 md:w-28 aspect-[2/3] rounded-xl overflow-hidden shadow-[0_14px_34px_rgba(0,0,0,0.75)] ${!isVictory && !isDraw ? 'grayscale brightness-75' : ''
                            }`}
                        >
                          {wc.kind === 'back' ? (
                            <CardBack variant={wc.backVariant} />
                          ) : wc.kind === 'relic' && wc.relic ? (
                            <div className="w-full h-full border border-[#E8A838]/70 rounded-xl overflow-hidden bg-[#101413]">
                              <RelicArt relic={wc.relic} />
                            </div>
                          ) : wc.god ? (
                            <GodArt card={wc.god} activeTrait={state.trait} />
                          ) : (
                            <CardBack variant="amber" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Floating Mint & Gold Confetti / Spark Particles (Victory Only) */}
                {isVictory && !reducedMotion && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none fixed inset-0 overflow-hidden z-10"
                  >
                    {Array.from({ length: 18 }).map((_, idx) => {
                      const isMint = idx % 2 === 0;
                      const leftPct = 14 + ((idx * 19) % 72);
                      const dur = 5.5 + ((idx * 0.9) % 4.2);
                      const del = -((idx * 0.7) % dur);
                      const sx = ((idx % 5) - 2) * 28;
                      const sr = (idx % 2 === 0 ? 1 : -1) * (180 + idx * 18);
                      return (
                        <span
                          key={`p-spark-${idx}`}
                          style={{
                            left: `${leftPct}%`,
                            top: 0,
                            ['--sd' as string]: `${dur.toFixed(2)}s`,
                            ['--sdel' as string]: `${del.toFixed(2)}s`,
                            ['--sx' as string]: `${sx}px`,
                            ['--sr' as string]: `${sr}deg`,
                          }}
                          className={`animate-pantheon-spark pointer-events-none absolute rounded-sm ${idx % 3 === 0 ? 'w-2.5 h-1.5' : 'w-1.5 h-1.5 rounded-full'
                            } ${isMint
                              ? 'bg-[#32E6C5] shadow-[0_0_8px_rgba(50,230,197,0.8)]'
                              : 'bg-[#F5C55B] shadow-[0_0_8px_rgba(245,197,91,0.85)]'
                            }`}
                        />
                      );
                    })}
                  </div>
                )}

                {/* CENTERPIECE HERO STACK (Sized cleanly to fit unclipped within 100vh) */}
                <motion.div
                  initial={reducedMotion ? false : { scale: 0.92, y: 12, opacity: 0 }}
                  animate={{ scale: 1, y: 0, opacity: 1 }}
                  transition={CARD_SPRING}
                  className="will-change-transform relative z-20 flex flex-col items-center text-center max-w-xl w-full gap-2.5 sm:gap-3.5"
                >
                  {/* Micro Brand Title */}
                  <div className="font-grotesk text-xs sm:text-sm font-black uppercase tracking-[0.3em] text-[#F5C55B] drop-shadow-[0_2px_10px_rgba(245,166,35,0.45)]">
                    CLASH OF PANTHEONS
                  </div>

                  {/* Sculpted Golden Laurel Crest SVG */}
                  <div className="relative flex items-center justify-center">
                    <svg
                      viewBox="0 0 180 84"
                      aria-hidden="true"
                      className={`w-24 h-12 sm:w-32 sm:h-16 ${isVictory
                        ? 'drop-shadow-[0_0_24px_rgba(245,197,91,0.55)]'
                        : isDraw
                          ? 'drop-shadow-[0_0_16px_rgba(232,168,56,0.35)]'
                          : 'drop-shadow-[0_0_18px_rgba(242,100,87,0.4)] opacity-85'
                        }`}
                      fill="none"
                    >
                      <defs>
                        <linearGradient id="laurel-gold" x1="0" y1="0" x2="180" y2="84">
                          <stop offset="0%" stopColor={isVictory || isDraw ? '#FFF3C4' : '#F26457'} />
                          <stop offset="50%" stopColor={isVictory || isDraw ? '#E8A838' : '#B9382E'} />
                          <stop offset="100%" stopColor={isVictory ? '#32E6C5' : '#69231E'} />
                        </linearGradient>
                      </defs>
                      {/* Left Laurel Arc */}
                      <path
                        d="M78 72 C50 66, 30 48, 28 16 C40 24, 52 38, 56 54 C44 48, 34 36, 32 22 M64 62 C46 54, 34 38, 38 12 M72 68 C58 58, 48 44, 48 22"
                        stroke="url(#laurel-gold)"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {[
                        [30, 26, -32],
                        [36, 40, -24],
                        [46, 54, -14],
                        [60, 64, -5],
                      ].map(([lx, ly, rot], idx) => (
                        <ellipse
                          key={`ll-${idx}`}
                          cx={lx}
                          cy={ly}
                          rx="9"
                          ry="4.2"
                          transform={`rotate(${rot} ${lx} ${ly})`}
                          fill="url(#laurel-gold)"
                        />
                      ))}
                      {/* Right Laurel Arc */}
                      <path
                        d="M102 72 C130 66, 150 48, 152 16 C140 24, 128 38, 124 54 C136 48, 146 36, 148 22 M116 62 C134 54, 146 38, 142 12 M108 68 C122 58, 132 44, 132 22"
                        stroke="url(#laurel-gold)"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {[
                        [150, 26, 32],
                        [144, 40, 24],
                        [134, 54, 14],
                        [120, 64, 5],
                      ].map(([rx, ry, rot], idx) => (
                        <ellipse
                          key={`rl-${idx}`}
                          cx={rx}
                          cy={ry}
                          rx="9"
                          ry="4.2"
                          transform={`rotate(${rot} ${rx} ${ry})`}
                          fill="url(#laurel-gold)"
                        />
                      ))}
                      {/* Center Diamond Core */}
                      <polygon
                        points="90,20 104,44 90,68 76,44"
                        fill={isVictory ? '#32E6C5' : isDraw ? '#E8A838' : '#F26457'}
                        stroke="#FFF3C4"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>

                  {/* Giant Gleaming Metallic Headline + Pixel Dither Burst on Victory */}
                  <div className="relative flex items-center justify-center">
                    {isVictory && (
                      <DitherExplosion
                        trigger={state.round}
                        color="#32E6C5"
                        className="absolute inset-0 m-auto opacity-85"
                      />
                    )}
                    <h1
                      className={`relative z-10 font-grotesk text-5xl sm:text-6xl md:text-7xl font-black uppercase tracking-tight leading-none bg-clip-text text-transparent ${isVictory
                        ? 'bg-gradient-to-b from-[#FFF7D6] via-[#F5C55B] to-[#32E6C5]'
                        : isDraw
                          ? 'bg-gradient-to-b from-[#F3F6F5] via-[#E8A838] to-[#8C9895]'
                          : 'bg-gradient-to-b from-[#FFD7D2] via-[#F26457] to-[#7D211B]'
                        }`}
                      style={{
                        filter: isVictory
                          ? 'drop-shadow(0 0 34px rgba(245, 166, 35, 0.45))'
                          : isDraw
                            ? 'drop-shadow(0 0 24px rgba(232, 168, 56, 0.3))'
                            : 'drop-shadow(0 0 28px rgba(242, 100, 87, 0.45))',
                      }}
                    >
                      {isVictory ? 'YOU WIN!' : isDraw ? 'MATCH DRAW' : 'DEFEAT'}
                    </h1>
                  </div>

                  {/* Chamfered Subtitle Badge */}
                  <div
                    className="p-[1.5px]"
                    style={{
                      background: isVictory
                        ? 'linear-gradient(90deg, rgba(50,230,197,0.8), rgba(245,197,91,0.9), rgba(50,230,197,0.8))'
                        : isDraw
                          ? 'linear-gradient(90deg, rgba(232,168,56,0.7), rgba(255,255,255,0.35), rgba(232,168,56,0.7))'
                          : 'linear-gradient(90deg, rgba(242,100,87,0.8), rgba(232,168,56,0.5), rgba(242,100,87,0.8))',
                      clipPath:
                        'polygon(14px 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 14px 100%, 0 50%)',
                    }}
                  >
                    <div
                      className="px-5 sm:px-8 py-1.5 bg-[#0C1211]/95 text-[11px] sm:text-xs font-mono font-black uppercase tracking-[0.2em] text-[#F3F6F5]"
                      style={{
                        clipPath:
                          'polygon(13px 0, calc(100% - 13px) 0, 100% 50%, calc(100% - 13px) 100%, 13px 100%, 0 50%)',
                      }}
                    >
                      {subtitleLabel}
                    </div>
                  </div>

                  {/* Series Context Score Pill (Draft Battle / Best-of-N only) */}
                  {inDraftSeries && seriesProgress && (
                    <div className="px-4 py-1 rounded-full bg-[#121B19]/90 border border-[#32E6C5]/40 text-xs font-bold uppercase tracking-wider text-[#DCE5E2]">
                      {seriesProgress.format.toUpperCase()} SERIES ·{' '}
                      <span className="text-[#32E6C5]">YOU {mySeriesWins}</span> –{' '}
                      <span className="text-[#E8A838]">
                        {oppSeriesWins} {opponentName.toUpperCase()}
                      </span>
                    </div>
                  )}

                  {/* Clean Scoreboard Row */}
                  <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5 px-5 py-2 rounded-2xl bg-[#0D1312]/80 border border-white/10 backdrop-blur-sm shadow-xl">
                    <div className="flex items-center gap-2">
                      <span className="text-xs sm:text-base font-black tracking-[0.18em] text-[#32E6C5]">
                        YOU
                      </span>
                      <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#102320] border border-[#32E6C5]/60 flex items-center justify-center text-[#32E6C5]">
                        <Shield className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                      </span>
                    </div>

                    <div className="font-grotesk text-3xl sm:text-5xl font-black font-mono tabular-nums text-white tracking-tight flex items-center gap-2.5">
                      <span className="text-[#32E6C5]">{myScore}</span>
                      <span className="text-[#8C9895] text-2xl sm:text-4xl">—</span>
                      <span className="text-[#E8A838]">{oppScore}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#241B0D] border border-[#E8A838]/60 flex items-center justify-center text-[#E8A838]">
                        <Swords className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                      </span>
                      <span className="text-xs sm:text-base font-black tracking-[0.18em] text-[#E8A838]">
                        {opponentName.toUpperCase()}
                      </span>
                    </div>
                  </div>

                  {/* 3 Match Stat Pills (Best Streak | Demolitions | Biggest Win) */}
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111918]/90 border border-[#32E6C5]/40 text-xs sm:text-sm font-bold text-[#F3F6F5]">
                      <span aria-hidden="true">🔥</span>
                      <span className="text-[#8C9895]">Best Streak:</span>
                      <span className="font-black text-[#32E6C5]">{matchOverStats.bestStreak}×</span>
                    </div>

                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111918]/90 border border-[#E8A838]/40 text-xs sm:text-sm font-bold text-[#F3F6F5]">
                      <span aria-hidden="true">💥</span>
                      <span className="text-[#8C9895]">Demolitions:</span>
                      <span className="font-black text-[#E8A838]">{matchOverStats.demolitions}</span>
                    </div>

                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111918]/90 border border-[#F26457]/40 text-xs sm:text-sm font-bold text-[#F3F6F5]">
                      <span aria-hidden="true">⚔️</span>
                      <span className="text-[#8C9895]">Biggest Win:</span>
                      <span className="font-black text-amber-200">
                        {matchOverStats.biggestWinText}
                      </span>
                    </div>
                  </div>

                  {/* Chamfered Primary & Secondary Action Buttons (Draft Series Safe!) */}
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    {showNextGameCta ? (
                      <motion.button
                        type="button"
                        whileHover={reducedMotion ? undefined : { scale: 1.03 }}
                        whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                        onClick={() => {
                          sound.click();
                          onNextSeriesGame?.();
                        }}
                        className="will-change-transform relative overflow-hidden px-8 sm:px-10 h-11 sm:h-12 font-grotesk font-black text-sm sm:text-base uppercase tracking-wider bg-gradient-to-r from-[#24C6AA] via-[#32E6C5] to-[#6FF7DE] text-[#071311] shadow-[0_0_28px_rgba(50,230,197,0.5)] cursor-pointer"
                        style={{
                          clipPath:
                            'polygon(14px 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 14px 100%, 0 50%)',
                        }}
                      >
                        {!reducedMotion && (
                          <span
                            aria-hidden="true"
                            className="animate-button-sheen pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                          />
                        )}
                        <span className="relative z-10">NEXT GAME →</span>
                      </motion.button>
                    ) : (
                      onSeriesRematch && (
                        <motion.button
                          type="button"
                          disabled={rematchVoted}
                          whileHover={reducedMotion || rematchVoted ? undefined : { scale: 1.03 }}
                          whileTap={reducedMotion || rematchVoted ? undefined : { scale: 0.97 }}
                          onClick={() => {
                            sound.click();
                            onSeriesRematch();
                          }}
                          className="will-change-transform relative overflow-hidden px-8 sm:px-10 h-11 sm:h-12 font-grotesk font-black text-sm sm:text-base uppercase tracking-wider bg-gradient-to-r from-[#24C6AA] via-[#32E6C5] to-[#6FF7DE] text-[#071311] shadow-[0_0_28px_rgba(50,230,197,0.5)] disabled:opacity-70 cursor-pointer"
                          style={{
                            clipPath:
                              'polygon(14px 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 14px 100%, 0 50%)',
                          }}
                        >
                          {!reducedMotion && !rematchVoted && (
                            <span
                              aria-hidden="true"
                              className="animate-button-sheen pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                            />
                          )}
                          <span className="relative z-10">
                            {rematchVoted ? 'WAITING FOR OPPONENT (1/2)…' : 'PLAY AGAIN'}
                          </span>
                        </motion.button>
                      )
                    )}

                    {onLeave && (
                      <motion.button
                        type="button"
                        whileHover={reducedMotion ? undefined : { scale: 1.02 }}
                        whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                        onClick={() => {
                          sound.click();
                          onLeave();
                        }}
                        className="will-change-transform p-[1.5px] cursor-pointer"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(255,255,255,0.28) 0%, rgba(140,152,149,0.2) 100%)',
                          clipPath:
                            'polygon(14px 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 14px 100%, 0 50%)',
                        }}
                      >
                        <span
                          className="flex items-center justify-center px-7 sm:px-9 h-[41px] sm:h-[45px] bg-[#121918]/95 hover:bg-[#1A2422] font-grotesk font-black text-sm sm:text-base uppercase tracking-wider text-[#F3F6F5] transition-colors"
                          style={{
                            clipPath:
                              'polygon(13px 0, calc(100% - 13px) 0, 100% 50%, calc(100% - 13px) 100%, 13px 100%, 0 50%)',
                          }}
                        >
                          BACK TO LOBBY
                        </span>
                      </motion.button>
                    )}
                  </div>

                  {/* Subtle Secondary Links (Inspect Board & Optional Series Breakdown on Final Series Game) */}
                  <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-bold text-[#8C9895]">
                    <button
                      type="button"
                      onClick={() => setReviewingBoard(true)}
                      className="hover:text-[#F3F6F5] transition-colors underline underline-offset-4 cursor-pointer"
                    >
                      Inspect Final Board
                    </button>
                    {inDraftSeries && seriesDecided && onRevealComplete && (
                      <button
                        type="button"
                        onClick={onRevealComplete}
                        className="hover:text-[#32E6C5] transition-colors underline underline-offset-4 cursor-pointer"
                      >
                        Series Summary →
                      </button>
                    )}
                  </div>
                </motion.div>
              </motion.div>,
              document.body
            );
          })()}

        {/* Full-Viewport 3-Column Battlemat */}
        <div className="relative z-10 flex flex-col gap-5 pt-4">
          {/* 3-COLUMN ARENA: GIANT CLEAN WIN NUMBER (LEFT) | CENTER STAGE | GIANT CLEAN WIN NUMBER (RIGHT) */}
          <div className="grid grid-cols-1 lg:grid-cols-[140px_1fr_140px] xl:grid-cols-[180px_1fr_180px] gap-4 items-center">
            {/* LEFT WING: Clean Vertical Stack — YOU -> Streak Pill (below name) -> Pure Drop-Shadow Score -> LAST 5 ROUNDS */}
            <div className="hidden lg:flex flex-col items-center justify-center gap-1.5 relative select-none">
              <span className="text-xs font-extrabold tracking-[0.22em] text-[#32E6C5]">
                YOU
              </span>

              {myStreak >= 2 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#102320] border border-[#32E6C5]/55 text-[10px] font-black tracking-wider text-[#32E6C5]">
                  <Flame className="w-3 h-3 fill-[#32E6C5] text-[#32E6C5]" aria-hidden="true" />
                  {myStreak}× STREAK
                </span>
              )}

              <div className="relative flex items-center justify-center py-0.5">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.div
                    key={`my-score-${myScore}`}
                    initial={{ y: 18, scale: 0.92, opacity: 0 }}
                    animate={{ y: 0, scale: 1, opacity: 1 }}
                    exit={{ y: -18, scale: 0.92, opacity: 0 }}
                    transition={CARD_SPRING}
                    style={{
                      textShadow:
                        myStreak >= 3
                          ? '0 0 28px rgba(50, 230, 197, 0.7), 0 0 12px rgba(242, 100, 87, 0.4)'
                          : '0 0 24px rgba(50, 230, 197, 0.55)',
                      filter: 'drop-shadow(0 0 10px rgba(50, 230, 197, 0.35))',
                    }}
                    className="will-change-transform relative z-10 text-6xl md:text-7xl font-black font-mono tabular-nums text-[#32E6C5] leading-none"
                  >
                    {myScore}
                  </motion.div>
                </AnimatePresence>

                {/* Floating +delta brief toast (1.2s upward fade, unmounts cleanly) */}
                <AnimatePresence>
                  {scorePop && scorePop.role === yourRole && (
                    <motion.span
                      key={scorePop.key}
                      initial={{ y: 0, scale: 0.9, opacity: 1 }}
                      animate={{ y: -34, scale: 1.05, opacity: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 1.2, ease: CINEMATIC_EASE }}
                      className="will-change-transform pointer-events-none z-20 absolute -top-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[#32E6C5] text-[#0D1110] text-xs font-black whitespace-nowrap"
                    >
                      +{scorePop.delta}
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>

              {/* Sleek LAST 5 ROUNDS Pill Strips (3px colored left accent bar) */}
              {roundLog.length > 0 && (
                <div className="w-full max-w-[180px] space-y-1.5 pt-2">
                  <div className="text-[9px] font-black uppercase tracking-widest text-[#8C9895] text-center">
                    LAST 5 ROUNDS
                  </div>
                  {roundLog
                    .slice(-5)
                    .reverse()
                    .map((entry) => {
                      const won = entry.winner === yourRole;
                      const tied = entry.winner === 'draw';
                      const accentColor = won ? '#32E6C5' : tied ? '#8C9895' : '#F26457';
                      return (
                        <div
                          key={`l-hist-${entry.round}`}
                          className="relative overflow-hidden bg-white/[0.04] border border-white/10 rounded-md pl-2.5 pr-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-bold tabular-nums"
                        >
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-0 bottom-0 w-[3px]"
                            style={{ backgroundColor: accentColor }}
                          />
                          <span className="text-[#DCE5E2] truncate">
                            R{entry.round} {entry.cards[yourRole].name}{' '}
                            <span className="text-[#8C9895]">·</span>{' '}
                            <span style={{ color: accentColor }}>
                              {won ? 'W' : tied ? 'T' : 'L'}
                            </span>
                          </span>
                          {won && entry.pointsAwarded > 0 && (
                            <span className="text-[#32E6C5] font-black shrink-0">
                              +{entry.pointsAwarded}
                            </span>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {/* CENTER BATTLEFIELD: "+18 DEMOLITION" PAUSE / TRAIT PICK OR STAGING PEDESTALS & PERIMETER TIMER */}
            {stage === 'domination_pick' && !state.winner && demolitionNoticeActive ? (
              <motion.div
                key="demolition-notice-pause"
                initial={reducedMotion ? false : { opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={SPRING_POP}
                className="will-change-transform flex flex-col items-center justify-center text-center gap-3 py-8 px-6 rounded-2xl bg-[#101615]/95 border-2 border-[#E8A838] shadow-[0_0_50px_rgba(232,168,56,0.28)]"
              >
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gradient-to-r from-[#F26457] via-[#E8A838] to-[#FDE047] text-[#0D1110] text-sm sm:text-base font-black tracking-wider uppercase shadow-lg">
                  <span>🔥 DEMOLITION!</span>
                  <span>
                    (+{state.dominationMargin ?? state.lastResolution?.margin ?? 18} MARGIN)
                  </span>
                </div>
                <p className="font-grotesk text-lg sm:text-2xl font-black text-[#F3F6F5] max-w-lg leading-snug">
                  {(state.pendingTraitChooser ?? state.lastResolution?.winner) === yourRole
                    ? "You crushed that round — you get to choose the next round's trait!"
                    : `${opponentName} crushed that round — ${opponentName} gets to choose the next round's trait!`}
                </p>
              </motion.div>
            ) : isTraitChoosingYou || isTraitChoosingOpp ? (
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
                    lockedChoiceTrait ? (
                      <motion.div
                        initial={reducedMotion ? false : { scale: 0.85, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={SPRING_POP}
                        className="mt-1 text-base sm:text-lg font-black text-[#32E6C5]"
                      >
                        LOCKED {TRAIT_THEME[lockedChoiceTrait].title}!
                      </motion.div>
                    ) : (
                      <div className="mt-1 flex items-center gap-2 text-sm sm:text-base font-black text-[#F3F6F5]">
                        <span>Pick the next round&apos;s clash trait</span>
                        {turnDeadlineMs && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-mono-tech tabular-nums ${remainingSec <= 5
                              ? 'bg-[#F26457] text-[#0D1110] animate-pulse'
                              : 'bg-[#141918] border border-[#32E6C5]/60 text-[#32E6C5]'
                              }`}
                          >
                            {Math.max(1, remainingSec)}s
                          </span>
                        )}
                      </div>
                    )
                  ) : oppPickStage === 'locked' && oppChosenTrait ? (
                    <motion.div
                      initial={reducedMotion ? false : { scale: 0.85, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={SPRING_POP}
                      className="mt-1 px-4 py-1.5 rounded-xl bg-[#241C0E] border border-[#E8A838] text-base sm:text-lg font-black text-[#E8A838] shadow-lg"
                    >
                      {opponentName.toUpperCase()} CHOSE {TRAIT_THEME[oppChosenTrait].title}!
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
                        className={`will-change-transform relative rounded-2xl p-3 flex flex-col items-center text-center gap-1.5 border-2 transition-colors ${isTraitChoosingYou ? 'cursor-pointer' : 'cursor-default'
                          } ${isActiveFrame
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
            ) : (() => {
              const bothLockedTether = state.myLocked && state.oppLocked;

              return (
                <div className="flex flex-col items-center justify-center gap-5 py-1">
                  <div className="relative w-full grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-6">
                    {/* Left Horizontal Crackling Cyan/Mint Energy Tether SVG (YOUR ALTAR -> VS) */}
                    <svg
                      viewBox="0 0 220 60"
                      aria-hidden="true"
                      className={`hidden sm:block pointer-events-none absolute left-[24%] top-[54%] -translate-y-1/2 w-[26%] h-14 z-0 transition-opacity duration-300 ${bothLockedTether || selectedCardObj || state.myLocked
                        ? 'opacity-100'
                        : 'opacity-70'
                        }`}
                      fill="none"
                    >
                      <motion.path
                        d="M0 30 L 38 26 L 62 34 L 96 22 L 128 33 L 164 24 L 194 31 L 220 30"
                        stroke="#32E6C5"
                        strokeWidth={bothLockedTether || selectedCardObj ? '2.6' : '2'}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        animate={!reducedMotion ? { opacity: [0.55, 1, 0.55] } : undefined}
                        transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                      />
                      <motion.path
                        d="M0 30 L 52 36 L 94 28 L 146 35 L 220 30"
                        stroke="rgba(165, 252, 238, 0.55)"
                        strokeWidth="1.1"
                        animate={!reducedMotion ? { opacity: [0.25, 0.85, 0.25] } : undefined}
                        transition={{ duration: 0.9, delay: 0.2, repeat: Infinity, ease: 'easeInOut' }}
                      />
                    </svg>

                    {/* Right Horizontal Crackling Amber/Gold Energy Tether SVG (VS -> ATLASBOT) */}
                    <svg
                      viewBox="0 0 220 60"
                      aria-hidden="true"
                      className={`hidden sm:block pointer-events-none absolute right-[24%] top-[54%] -translate-y-1/2 w-[26%] h-14 z-0 transition-opacity duration-300 ${bothLockedTether ? 'opacity-100' : state.oppLocked ? 'opacity-95' : 'opacity-65'
                        }`}
                      fill="none"
                    >
                      <motion.path
                        d="M0 30 L 34 28 L 68 36 L 106 23 L 142 34 L 178 26 L 220 30"
                        stroke="#F5A623"
                        strokeWidth={bothLockedTether || state.oppLocked ? '2.6' : '2'}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        animate={!reducedMotion ? { opacity: [0.55, 1, 0.55] } : undefined}
                        transition={{ duration: 1.4, delay: 0.35, repeat: Infinity, ease: 'easeInOut' }}
                      />
                      <motion.path
                        d="M0 30 L 64 23 L 116 35 L 172 25 L 220 30"
                        stroke="rgba(253, 224, 71, 0.52)"
                        strokeWidth="1.1"
                        animate={!reducedMotion ? { opacity: [0.25, 0.85, 0.25] } : undefined}
                        transition={{ duration: 0.9, delay: 0.5, repeat: Infinity, ease: 'easeInOut' }}
                      />
                    </svg>

                    {/* LEFT PEDESTAL: YOUR ALTAR (Chamfered Beveled Obsidian Frame + Smooth SVG Perimeter Timer) */}
                    <div className="relative z-10 flex flex-col items-center gap-2">
                      <div className="min-h-[36px] flex flex-col items-center justify-end gap-1">
                        <div className="flex items-center gap-2">
                          <span className="hidden sm:block w-5 h-[1px] bg-gradient-to-r from-transparent to-[#32E6C5]/70" />
                          <span className="text-[11px] font-mono font-black uppercase tracking-[0.18em] text-[#32E6C5] inline-flex items-center gap-1.5">
                            <span>—&#123; YOUR ALTAR</span>
                            {turnDeadlineMs && !state.myLocked && !state.winner && (
                              <>
                                <span className="text-[#32E6C5]/60">·</span>
                                <span
                                  className={`tabular-nums ${isCriticalTime
                                    ? 'text-[#F26457] animate-pulse'
                                    : 'text-[#DCE5E2]'
                                    }`}
                                >
                                  {Math.max(1, remainingSec)}s
                                </span>
                              </>
                            )}
                            <span>&#125;—</span>
                          </span>
                          <span className="hidden sm:block w-5 h-[1px] bg-gradient-to-l from-transparent to-[#32E6C5]/70" />
                        </div>
                      </div>

                      <div className="relative w-[132px] sm:w-44 xl:w-48 aspect-[2/3]">
                        {/* Smooth SVG Perimeter Timer Wrapping Inner Pedestal Frame */}
                        {turnDeadlineMs && !state.winner && (
                          <svg
                            viewBox="0 0 200 300"
                            className="pointer-events-none absolute -inset-[5px] w-[calc(100%+10px)] h-[calc(100%+10px)] z-20 overflow-visible"
                          >
                            <rect
                              x="3"
                              y="3"
                              width="194"
                              height="294"
                              rx="16"
                              ry="16"
                              fill="none"
                              stroke="rgba(50,230,197,0.12)"
                              strokeWidth="3"
                            />
                            <rect
                              x="3"
                              y="3"
                              width="194"
                              height="294"
                              rx="16"
                              ry="16"
                              fill="none"
                              pathLength={100}
                              strokeDasharray="100"
                              strokeDashoffset={state.myLocked ? 0 : 100 * (1 - timerProgress)}
                              stroke={timerStrokeColor}
                              strokeWidth="3.8"
                              strokeLinecap="round"
                              className={isCriticalTime ? 'animate-pulse' : ''}
                            />
                          </svg>
                        )}

                        {state.myLocked ? (
                          <motion.div
                            initial={reducedMotion ? false : { scale: 0.92, opacity: 0.8 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={CARD_SPRING}
                            className="will-change-transform w-full h-full rounded-xl ring-2 ring-[#32E6C5]/60"
                          >
                            <CardBack variant="mint" />
                          </motion.div>
                        ) : selectedCardObj ? (
                          <div className="relative w-full h-full">
                            {!reducedMotion && (
                              <motion.div
                                key={`trail-${selectedCardObj.id}`}
                                initial={{ opacity: 0.48, y: 42, scale: 0.88 }}
                                animate={{ opacity: 0, y: 0, scale: 1 }}
                                transition={{ duration: 0.42, ease: CINEMATIC_EASE }}
                                className="will-change-transform pointer-events-none absolute inset-0 rounded-xl border-2 border-[#32E6C5] bg-[#32E6C5]/25"
                              />
                            )}
                            <motion.div
                              key={`summoned-${selectedCardObj.id}`}
                              initial={
                                reducedMotion ? false : { y: 36, scale: 0.9, opacity: 0 }
                              }
                              animate={{ y: 0, scale: 1, opacity: 1 }}
                              transition={CARD_SPRING}
                              className={`will-change-transform relative w-full h-full rounded-xl overflow-hidden ${selectedCardObj[state.trait] >= 95
                                ? 'ring-2 ring-[#F5A623]'
                                : 'ring-2 ring-[#32E6C5]'
                                }`}
                            >
                              <GodArt card={selectedCardObj} activeTrait={state.trait} />
                            </motion.div>
                          </div>
                        ) : (
                          /* Recessed, Beveled Obsidian Pedestal with Chamfered Corners & Etched Rune Sigil */
                          <div
                            className="relative w-full h-full p-[1.5px] bg-gradient-to-b from-[#3A4A46] via-[#1C2725] to-[#32E6C5]/55"
                            style={{
                              clipPath:
                                'polygon(12px 0, calc(100% - 12px) 0, 100% 12px, 100% calc(100% - 12px), calc(100% - 12px) 100%, 12px 100%, 0 calc(100% - 12px), 0 12px)',
                            }}
                          >
                            <div
                              className="relative w-full h-full bg-gradient-to-b from-[#0E1615] via-[#0B1110] to-[#080D0C] flex flex-col items-center justify-center p-4 text-center overflow-hidden"
                              style={{
                                clipPath:
                                  'polygon(11px 0, calc(100% - 11px) 0, 100% 11px, 100% calc(100% - 11px), calc(100% - 11px) 100%, 11px 100%, 0 calc(100% - 11px), 0 11px)',
                                boxShadow: 'inset 0 0 32px rgba(50, 230, 197, 0.16)',
                              }}
                            >
                              {/* Subtle Etched Geometric Rune SVG Sigil */}
                              <svg
                                viewBox="0 0 180 260"
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-2 w-[calc(100%-16px)] h-[calc(100%-16px)] text-[#32E6C5]/22"
                                fill="none"
                              >
                                <rect
                                  x="6"
                                  y="6"
                                  width="168"
                                  height="248"
                                  rx="8"
                                  stroke="currentColor"
                                  strokeWidth="1"
                                  strokeDasharray="4 4"
                                />
                                <circle cx="90" cy="130" r="54" stroke="currentColor" strokeWidth="1" />
                                <circle cx="90" cy="130" r="38" stroke="currentColor" strokeWidth="0.8" />
                                <polygon
                                  points="90,58 140,130 90,202 40,130"
                                  stroke="currentColor"
                                  strokeWidth="0.9"
                                />
                                <line x1="90" y1="22" x2="90" y2="238" stroke="currentColor" strokeWidth="0.7" />
                                <line x1="22" y1="130" x2="158" y2="130" stroke="currentColor" strokeWidth="0.7" />
                              </svg>

                              <span className="relative z-10 font-grotesk text-xs sm:text-sm font-black uppercase tracking-[0.2em] leading-snug text-[#DCE5E2]">
                                SELECT
                                <br />A DEITY
                              </span>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Active Trait Readout + Class Matchup Strip Cleanly BELOW the Card */}
                      {selectedCardObj && !state.myLocked && (() => {
                        const altarRelicDelta = selectedRelicObj
                          ? (() => {
                            switch (selectedRelicObj.id) {
                              case 'zeus_bolt':
                              case 'mjolnir':
                              case 'shiva_trishula':
                                return 12;
                              case 'ruyi_staff':
                                return selectedCardObj.godClass === 'warrior' ? 14 : 10;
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
                        const baseStat = selectedCardObj[state.trait];
                        const boostedStat = baseStat + altarRelicDelta;

                        return (
                          <div className="mt-2.5 flex justify-center">
                            <div className="px-4 py-1.5 rounded-lg inline-flex items-baseline gap-2.5 bg-[#0D1614] border border-emerald-400/50 shadow-[0_0_20px_rgba(16,185,129,0.18)] font-mono tabular-nums">
                              <span className="text-sm font-bold uppercase tracking-widest text-[#DCE5E2]/80">
                                {traitTheme.label}
                              </span>
                              {altarRelicDelta > 0 ? (
                                <>
                                  <span className="text-xl md:text-2xl font-black text-white">
                                    {baseStat}
                                  </span>
                                  <span className="text-lg md:text-xl font-black text-amber-300">
                                    +{altarRelicDelta}
                                  </span>
                                  <span className="text-lg md:text-xl font-bold text-[#8C9895]">
                                    =
                                  </span>
                                  <span className="font-grotesk text-3xl md:text-4xl font-black leading-none text-emerald-300">
                                    {boostedStat}
                                  </span>
                                </>
                              ) : (
                                <span className="font-grotesk text-3xl md:text-4xl font-black leading-none text-emerald-300">
                                  {baseStat}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* SCULPTED METALLIC/OBSIDIAN VS CORE + PROMINENT JACKPOT POT BANNER */}
                    <div className="relative z-10 flex flex-col items-center justify-center gap-3">
                      {state.pot > 0 && (
                        <motion.div
                          initial={reducedMotion ? false : { y: -6, scale: 0.94, opacity: 0 }}
                          animate={{ y: 0, scale: 1, opacity: 1 }}
                          transition={CARD_SPRING}
                          className="will-change-transform relative overflow-hidden rounded-xl bg-gradient-to-r from-[#2A1D0A] via-[#3A270B] to-[#2A1D0A] border-2 border-[#F5A623]/85 px-4 py-1.5 shadow-[0_0_26px_rgba(245,166,35,0.4)] text-center max-w-[260px] sm:max-w-none"
                        >
                          {!reducedMotion && (
                            <motion.div
                              aria-hidden="true"
                              animate={{ opacity: [0.25, 0.75, 0.25] }}
                              transition={{ duration: 1.8, ease: 'easeInOut', repeat: Infinity }}
                              className="will-change-[opacity] pointer-events-none absolute inset-0 rounded-xl border border-[#FDE047]"
                            />
                          )}
                          {!reducedMotion && (
                            <motion.div
                              aria-hidden="true"
                              animate={{ x: ['-120%', '220%'] }}
                              transition={{ duration: 2.8, ease: 'easeInOut', repeat: Infinity }}
                              className="will-change-transform pointer-events-none absolute inset-y-0 left-0 w-24 -skew-x-12 bg-gradient-to-r from-transparent via-[#FDE047]/35 to-transparent"
                            />
                          )}
                          <span className="relative z-10 font-grotesk text-sm sm:text-base md:text-lg font-black tracking-wide text-amber-200 whitespace-normal sm:whitespace-nowrap">
                            🏆 JACKPOT POT: +{state.pot} &nbsp;·&nbsp; WINNER TAKES {state.pot + 1} PTS!
                          </span>
                        </motion.div>
                      )}

                      <div className="relative w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center">
                        {state.pot > 0 && !reducedMotion && (
                          <motion.div
                            aria-hidden="true"
                            animate={{ scale: [1, 1.18, 1], opacity: [0.45, 0.9, 0.45] }}
                            transition={{ duration: 1.7, ease: 'easeInOut', repeat: Infinity }}
                            className="will-change-transform pointer-events-none absolute inset-1 rounded-full border-2 border-[#F5A623] shadow-[0_0_28px_rgba(245,166,35,0.55)]"
                          />
                        )}
                        <svg
                          viewBox="0 0 120 120"
                          aria-hidden="true"
                          className={`pointer-events-none absolute inset-0 w-full h-full text-[#B8A98B]/45 ${reducedMotion ? '' : 'animate-[spin_55s_linear_infinite]'
                            }`}
                          fill="none"
                        >
                          <circle cx="60" cy="60" r="54" stroke="currentColor" strokeWidth="1.2" />
                          <circle
                            cx="60"
                            cy="60"
                            r="46"
                            stroke="currentColor"
                            strokeWidth="1"
                            strokeDasharray="3 5"
                          />
                          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                            <line
                              key={deg}
                              x1="60"
                              y1="6"
                              x2="60"
                              y2="13"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              transform={`rotate(${deg} 60 60)`}
                            />
                          ))}
                        </svg>
                        <div
                          className={`relative w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-full p-[3px] bg-gradient-to-b from-[#697572] via-[#1C2322] to-[#0B0F0E] border shadow-[0_0_28px_rgba(0,0,0,0.9)] flex items-center justify-center ${state.pot > 0 ? 'border-[#F5A623]/80' : 'border-white/25'
                            }`}
                        >
                          <div className="w-full h-full rounded-full bg-gradient-to-b from-[#171E1D] to-[#0B100F] border border-[#F5A623]/45 flex items-center justify-center">
                            <span className="font-grotesk font-black text-xl sm:text-2xl tracking-wider text-[#F3F6F5] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                              VS
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* RIGHT PEDESTAL: ATLASBOT (Stacked READY gold pill above —{ ATLASBOT }— + Burnished Gold CardBack) */}
                    <div className="relative z-10 flex flex-col items-center gap-2">
                      <div className="min-h-[36px] flex flex-col items-center justify-end gap-1">
                        {state.oppLocked && (
                          <span className="px-3 py-0.5 rounded-full bg-[#241B0D] border border-[#F5A623] text-[10px] font-black uppercase tracking-wider text-[#F5A623] shadow-[0_0_12px_rgba(245,166,35,0.35)]">
                            READY
                          </span>
                        )}
                        <div className="flex items-center gap-2">
                          <span className="hidden sm:block w-5 h-[1px] bg-gradient-to-r from-transparent to-[#F5A623]/70" />
                          <span className="text-[11px] font-mono font-black uppercase tracking-[0.18em] text-[#F5A623]">
                            —&#123; {opponentName.toUpperCase()} &#125;—
                          </span>
                          <span className="hidden sm:block w-5 h-[1px] bg-gradient-to-l from-transparent to-[#F5A623]/70" />
                        </div>
                      </div>

                      <div className="relative w-[132px] sm:w-44 xl:w-48 aspect-[2/3]">
                        {state.oppLocked ? (
                          <motion.div
                            initial={reducedMotion ? false : { y: -24, opacity: 0.4, scale: 0.9 }}
                            animate={{ y: 0, opacity: 1, scale: 1 }}
                            transition={CARD_SPRING}
                            className="will-change-transform w-full h-full rounded-xl"
                            style={{
                              filter: 'drop-shadow(0 0 24px rgba(245, 166, 35, 0.45))',
                            }}
                          >
                            <CardBack variant="amber" />
                          </motion.div>
                        ) : (
                          <div
                            className="w-full h-full rounded-2xl border border-[#F5A623]/30 bg-gradient-to-b from-[#16130D] to-[#0C0B08] flex flex-col items-center justify-center p-4 text-center"
                            style={{ boxShadow: 'inset 0 0 24px rgba(245, 166, 35, 0.08)' }}
                          >
                            <span className="text-xs font-black uppercase tracking-[0.18em] text-[#8C9895]">
                              Choosing…
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Eye of Horus Scouted Opponent Card Panel */}
                      {state.revealedOppCard && (
                        <motion.div
                          initial={reducedMotion ? false : { y: 6, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          transition={CARD_SPRING}
                          className="will-change-transform mt-2 flex items-center gap-3 rounded-xl bg-[#0D1614]/95 border border-[#32E6C5]/55 px-3 py-2 shadow-[0_0_20px_rgba(50,230,197,0.18)] max-w-[230px] sm:max-w-[250px]"
                        >
                          <div className="w-12 shrink-0 rounded-lg overflow-hidden border border-[#32E6C5]/60">
                            <GodArt card={state.revealedOppCard} activeTrait={state.trait} />
                          </div>
                          <div className="min-w-0 text-left space-y-0.5">
                            <div className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-[#32E6C5]">
                              <Eye className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>👁️ SCOUTED CARD</span>
                            </div>
                            <div className="font-grotesk text-sm font-black text-white truncate">
                              {state.revealedOppCard.name}
                            </div>
                            <div className="text-[11px] font-bold text-[#8C9895]">
                              {CLASS_META[state.revealedOppCard.godClass].label} ·{' '}
                              <span className="font-mono font-black text-emerald-300">
                                {traitTheme.label} {state.revealedOppCard[state.trait]}
                              </span>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </div>
                  </div>

                  {/* CHAMFERED BOTTOM ACTION CTA BAR */}
                  <div className="pt-2 flex justify-center w-full">
                    <motion.button
                      type="button"
                      whileHover={
                        stage === 'play' && selectedCardObj && !state.myLocked && !state.winner && !reducedMotion
                          ? { scale: 1.03 }
                          : undefined
                      }
                      whileTap={
                        stage === 'play' && selectedCardObj && !state.myLocked && !state.winner && !reducedMotion
                          ? { scale: 0.97 }
                          : undefined
                      }
                      disabled={stage !== 'play' || !selectedCardObj || state.myLocked || Boolean(state.winner)}
                      onClick={handleClashSubmit}
                      className="will-change-transform relative p-[1.5px] transition-all cursor-pointer disabled:cursor-default"
                      style={{
                        background: state.myLocked
                          ? 'rgba(50, 230, 197, 0.55)'
                          : selectedCardObj
                            ? 'linear-gradient(90deg, #32E6C5 0%, #A7FCEE 50%, #32E6C5 100%)'
                            : 'linear-gradient(90deg, rgba(50,230,197,0.35) 0%, rgba(50,230,197,0.85) 50%, rgba(50,230,197,0.35) 100%)',
                        clipPath:
                          'polygon(16px 0, calc(100% - 16px) 0, 100% 50%, calc(100% - 16px) 100%, 16px 100%, 0 50%)',
                        filter: selectedCardObj && !state.myLocked
                          ? 'drop-shadow(0 0 18px rgba(50, 230, 197, 0.5))'
                          : 'drop-shadow(0 0 12px rgba(50, 230, 197, 0.22))',
                      }}
                    >
                      <div
                        className={`relative overflow-hidden h-11 sm:h-12 px-8 sm:px-12 flex items-center justify-center gap-2 font-grotesk font-black text-xs sm:text-sm tracking-[0.14em] uppercase ${state.myLocked
                          ? 'bg-[#0F2420] text-[#32E6C5]'
                          : selectedCardObj
                            ? 'bg-[#32E6C5] text-[#071310]'
                            : 'bg-gradient-to-b from-[#111C1A] to-[#0B1211] text-[#E6F4F1]'
                          }`}
                        style={{
                          clipPath:
                            'polygon(15px 0, calc(100% - 15px) 0, 100% 50%, calc(100% - 15px) 100%, 15px 100%, 0 50%)',
                        }}
                      >
                        {!reducedMotion && selectedCardObj && !state.myLocked && (
                          <span
                            aria-hidden="true"
                            className="animate-button-sheen pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                          />
                        )}
                        {/* Subtle Bottom Light Reflection */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-12 bottom-0 h-[2px] bg-[#32E6C5]/75 blur-[1px]"
                        />

                        {state.myLocked ? (
                          <span className="relative z-10">
                            LOCKED · WAITING FOR {opponentName.toUpperCase()}…
                          </span>
                        ) : selectedCardObj ? (
                          <span className="relative z-10">
                            LOCK IN {selectedCardObj.name.toUpperCase()} ({traitTheme.label})
                          </span>
                        ) : (
                          <span className="relative z-10">
                            CHOOSE A DEITY FROM HAND ({traitTheme.label})
                          </span>
                        )}
                      </div>
                    </motion.button>
                    {!state.myLocked && !selectedCardObj && (
                      <span className="text-[11px] text-[#8C9895] text-center">
                        Tap any Deity card in your hand below (and optional Relic) to enable Lock In.
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* RIGHT WING: Clean Vertical Stack — ATLASBOT -> Streak Pill (below name) -> Pure Drop-Shadow Score -> LAST 5 ROUNDS */}
            <div className="hidden lg:flex flex-col items-center justify-center gap-1.5 relative select-none">
              <span className="text-xs font-extrabold tracking-[0.22em] text-[#F5A623]">
                {opponentName.toUpperCase()}
              </span>

              {oppStreak >= 2 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#241812] border border-[#F5A623]/55 text-[10px] font-black tracking-wider text-[#F5A623]">
                  <Flame className="w-3 h-3 fill-[#F5A623] text-[#F5A623]" aria-hidden="true" />
                  {oppStreak}× STREAK
                </span>
              )}

              <div className="relative flex items-center justify-center py-0.5">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.div
                    key={`opp-score-${oppScore}`}
                    initial={{ y: 18, scale: 0.92, opacity: 0 }}
                    animate={{ y: 0, scale: 1, opacity: 1 }}
                    exit={{ y: -18, scale: 0.92, opacity: 0 }}
                    transition={CARD_SPRING}
                    style={{
                      textShadow:
                        oppStreak >= 3
                          ? '0 0 28px rgba(245, 166, 35, 0.7), 0 0 12px rgba(242, 100, 87, 0.4)'
                          : '0 0 24px rgba(245, 166, 35, 0.55)',
                      filter: 'drop-shadow(0 0 10px rgba(245, 166, 35, 0.35))',
                    }}
                    className="will-change-transform relative z-10 text-6xl md:text-7xl font-black font-mono tabular-nums text-[#F5A623] leading-none"
                  >
                    {oppScore}
                  </motion.div>
                </AnimatePresence>

                {/* Floating +delta brief toast (1.2s upward fade, unmounts cleanly) */}
                <AnimatePresence>
                  {scorePop && scorePop.role === oppRole && (
                    <motion.span
                      key={scorePop.key}
                      initial={{ y: 0, scale: 0.9, opacity: 1 }}
                      animate={{ y: -34, scale: 1.05, opacity: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 1.2, ease: CINEMATIC_EASE }}
                      className="will-change-transform pointer-events-none z-20 absolute -top-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[#F5A623] text-[#0D1110] text-xs font-black whitespace-nowrap"
                    >
                      +{scorePop.delta}
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>

              {/* Sleek LAST 5 ROUNDS Pill Strips (3px colored left accent bar) */}
              {roundLog.length > 0 && (
                <div className="w-full max-w-[180px] space-y-1.5 pt-2">
                  <div className="text-[9px] font-black uppercase tracking-widest text-[#8C9895] text-center">
                    LAST 5 ROUNDS
                  </div>
                  {roundLog
                    .slice(-5)
                    .reverse()
                    .map((entry) => {
                      const won = entry.winner === oppRole;
                      const tied = entry.winner === 'draw';
                      const accentColor = won ? '#F5A623' : tied ? '#8C9895' : '#F26457';
                      return (
                        <div
                          key={`r-hist-${entry.round}`}
                          className="relative overflow-hidden bg-white/[0.04] border border-white/10 rounded-md pl-2.5 pr-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-bold tabular-nums"
                        >
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-0 bottom-0 w-[3px]"
                            style={{ backgroundColor: accentColor }}
                          />
                          <span className="text-[#DCE5E2] truncate">
                            R{entry.round} {entry.cards[oppRole].name}{' '}
                            <span className="text-[#8C9895]">·</span>{' '}
                            <span style={{ color: accentColor }}>
                              {won ? 'W' : tied ? 'T' : 'L'}
                            </span>
                          </span>
                          {won && entry.pointsAwarded > 0 && (
                            <span className="text-[#32E6C5] font-black shrink-0">
                              +{entry.pointsAwarded}
                            </span>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>

          {/* FULL-WIDTH BOTTOM TRAY: Left 55% (4 Deity Cards) | Right 45% (Mobile Hero Relic + 7 Relics in 1 Row) */}
          <div className="pt-3 border-t border-white/10 grid grid-cols-1 xl:grid-cols-[55%_1fr] gap-5 items-end overflow-visible">
            {/* LEFT 55%: 4 Deity Cards (updates live badge & highlight while hovering Demolition Trait choices) */}
            <div className="grid grid-cols-4 gap-1.5 sm:gap-4 pt-4 overflow-visible">
              {state.myHand.map((card) => {
                const isSelected = selectedCard === card.id;
                const heroStat = card[handDisplayTrait];
                const isTitan = heroStat >= 95;
                const isPreviewPeak = Boolean(
                  isTraitChoosingYou &&
                  hoveredChoiceTrait &&
                  bestCardByTrait[hoveredChoiceTrait].cardId === card.id
                );

                return (
                  <div key={card.id} className="min-w-0 flex flex-col items-center overflow-visible">
                    {/* Centered Top Tab cleanly ABOVE Card Artwork (never covers card's +8 vs / Weak: header) */}
                    <div className="w-full mb-1.5 flex items-center justify-center gap-1.5 min-h-[24px]">
                      {isTitan && (
                        <span className="px-1.5 py-0.5 rounded-full bg-gradient-to-r from-[#E8A838] to-[#FDE047] text-[#0D1110] text-[8px] font-black tracking-wider shadow">
                          ★ TITAN
                        </span>
                      )}
                      <div
                        className={`px-2.5 py-0.5 rounded-full border ${handDisplayTheme.badgeBg} ${handDisplayTheme.badgeBorder} ${handDisplayTheme.textClass} text-xs font-black tabular-nums leading-none shadow`}
                      >
                        {handDisplayTheme.icon} {heroStat}
                      </div>
                      {isSelected && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#32E6C5] text-[#0D1110] text-[8px] font-black tracking-wider shadow">
                          PICKED
                        </span>
                      )}
                    </div>

                    <motion.div
                      initial={reducedMotion ? false : { opacity: 0, y: 14 }}
                      animate={{
                        opacity: 1,
                        y: isSelected || isPreviewPeak ? -12 : 0,
                        scale: isSelected || isPreviewPeak ? 1.03 : 1,
                        rotate: 0,
                      }}
                      whileHover={
                        stage === 'play' &&
                          !state.myLocked &&
                          !state.winner &&
                          !isSelected &&
                          !reducedMotion
                          ? { y: -12, scale: 1.045, rotate: 0, zIndex: 20 }
                          : undefined
                      }
                      whileTap={
                        stage === 'play' &&
                          !state.myLocked &&
                          !state.winner &&
                          !reducedMotion
                          ? { scale: 0.97 }
                          : undefined
                      }
                      transition={CARD_SPRING}
                      onHoverStart={() => {
                        if (
                          stage === 'play' &&
                          !state.myLocked &&
                          !state.winner &&
                          !isSelected
                        ) {
                          soundEngine.cardRustle();
                        }
                      }}
                      onClick={() => handleSelectHandCard(card.id)}
                      onDoubleClick={() => setInspectCard(card)}
                      className={`group will-change-transform relative w-full rounded-xl cursor-pointer overflow-visible ${isSelected
                        ? 'ring-2 ring-[#32E6C5]'
                        : isPreviewPeak
                          ? 'ring-4 ring-[#E8A838]'
                          : isTitan
                            ? 'ring-2 ring-[#E8A838]'
                            : ''
                        }`}
                    >
                      {/* Pure opacity GPU teal glow on hover / selected */}
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute -inset-1.5 rounded-2xl transition-opacity duration-200 ${isSelected
                          ? 'opacity-100'
                          : 'opacity-0 group-hover:opacity-100'
                          }`}
                        style={{
                          background:
                            'radial-gradient(circle, rgba(50, 230, 197, 0.36) 0%, transparent 74%)',
                        }}
                      />

                      <div className="relative rounded-xl overflow-hidden">
                        <GodArt card={card} activeTrait={handDisplayTrait} />

                        {/* Subtle diagonal specular gloss sweep on magnetic hover */}
                        {!reducedMotion && (
                          <div
                            aria-hidden="true"
                            className="card-specular-gloss pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                          />
                        )}

                        {isTitan && !reducedMotion && (
                          <div className="pointer-events-none absolute inset-0 overflow-hidden">
                            <div className="titan-holo-foil absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                          </div>
                        )}
                      </div>
                    </motion.div>
                  </div>
                );
              })}
            </div>

            {/* RIGHT 45%: Fixed-Height Relic Inspector + All 7 Relics in ONE Row ([contain:layout_paint]) */}
            <div className="flex flex-col gap-2.5 min-w-0">
              {renderHeroRelicCard()}

              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#E8A838]">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  SPECIAL RELICS ({state.myRelics.length} / 7)
                </span>
                <span className="text-[#8C9895] font-semibold">1× Use</span>
              </div>

              <div className="grid grid-cols-7 gap-1.5 sm:gap-2 [contain:layout_paint]">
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
                      <div key={rid} className="relative">
                        {active && !reducedMotion && (
                          <motion.div
                            aria-hidden="true"
                            animate={{ opacity: [0.45, 0.9, 0.45] }}
                            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                            className="pointer-events-none absolute -inset-1 rounded-2xl border-2 border-[#E8A838]"
                          />
                        )}

                        <button
                          type="button"
                          disabled={stage !== 'play' || state.myLocked || Boolean(state.winner)}
                          onMouseEnter={() => setHoveredRelicId(rid)}
                          onMouseLeave={() =>
                            setHoveredRelicId((cur) => (cur === rid ? null : cur))
                          }
                          onFocus={() => setHoveredRelicId(rid)}
                          onBlur={() =>
                            setHoveredRelicId((cur) => (cur === rid ? null : cur))
                          }
                          onPointerDown={() => {
                            longPressTriggeredRef.current = false;
                            if (longPressTimerRef.current !== null) {
                              window.clearTimeout(longPressTimerRef.current);
                            }
                            longPressTimerRef.current = window.setTimeout(() => {
                              longPressTriggeredRef.current = true;
                              setHoveredRelicId(rid);
                            }, 350);
                          }}
                          onPointerUp={() => {
                            if (longPressTimerRef.current !== null) {
                              window.clearTimeout(longPressTimerRef.current);
                              longPressTimerRef.current = null;
                            }
                            if (longPressTriggeredRef.current) {
                              window.setTimeout(() => {
                                setHoveredRelicId((cur) => (cur === rid ? null : cur));
                              }, 1400);
                            }
                          }}
                          onPointerCancel={() => {
                            if (longPressTimerRef.current !== null) {
                              window.clearTimeout(longPressTimerRef.current);
                              longPressTimerRef.current = null;
                            }
                            setHoveredRelicId((cur) => (cur === rid ? null : cur));
                          }}
                          onClick={() => {
                            if (longPressTriggeredRef.current) {
                              longPressTriggeredRef.current = false;
                              return;
                            }
                            handleToggleRelic(rid);
                          }}
                          aria-pressed={active}
                          aria-label={`${relic.name}: ${relic.description}`}
                          className={`relative w-full rounded-xl overflow-hidden cursor-pointer disabled:opacity-45 will-change-transform ${reducedMotion
                            ? ''
                            : 'transition-transform duration-150 ease-out hover:-translate-y-1 hover:scale-[1.03] active:scale-[0.97]'
                            } ${active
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
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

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

      {/* Interactive Class Help (+8) Modal — Fixed 360x360 Circular Diagram + Text Cheat Sheet */}
      <AnimatePresence>
        {showWheel && (() => {
          const highlightedClass = hoveredHelpClass ?? pinnedHelpClass ?? null;
          const highlightedMatchup = highlightedClass
            ? CLASS_MATCHUPS.find((m) => m.id === highlightedClass) ?? null
            : null;
          const cx = 180;
          const cy = 180;
          const radius = 132;

          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: CINEMATIC_EASE }}
              onClick={() => setShowWheel(false)}
              className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <motion.div
                initial={reducedMotion ? false : { scale: 0.94, y: 8, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { scale: 0.95, y: 8, opacity: 0 }}
                transition={{ duration: 0.24, ease: CINEMATIC_EASE }}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="Class Help (+8)"
                className="will-change-transform max-w-4xl w-full rounded-[24px] bg-[#101615]/95 border-2 border-[#E8A838]/55 p-5 sm:p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto"
              >
                <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div>
                    <h3 className="font-grotesk font-black text-base sm:text-lg uppercase tracking-wider text-[#E8A838]">
                      Class Help (+8)
                    </h3>
                    <p className="text-xs text-[#8C9895]">
                      Hover or tap any class node to inspect its +8 advantage and weakness
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowWheel(false)}
                    aria-label="Close Class Help"
                    className="w-8 h-8 rounded-full bg-[#18201E] hover:bg-[#232D2A] border border-white/10 flex items-center justify-center text-[#8C9895] hover:text-[#F3F6F5] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                  {/* LEFT SIDE: Fixed 360x360 Interactive SVG Class Advantage Diagram */}
                  <div className="w-[360px] h-[360px] max-w-full max-sm:scale-[0.86] origin-center relative mx-auto select-none">
                    <svg
                      viewBox="0 0 360 360"
                      className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
                    >
                      <defs>
                        <marker
                          id="help-arrow-muted"
                          viewBox="0 0 10 10"
                          refX="8"
                          refY="5"
                          markerWidth="5.5"
                          markerHeight="5.5"
                          orient="auto-start-reverse"
                        >
                          <path d="M0 1.5 L9 5 L0 8.5 z" fill="rgba(140,152,149,0.55)" />
                        </marker>
                        <marker
                          id="help-arrow-mint"
                          viewBox="0 0 10 10"
                          refX="8"
                          refY="5"
                          markerWidth="6.5"
                          markerHeight="6.5"
                          orient="auto-start-reverse"
                        >
                          <path d="M0 1.2 L9.5 5 L0 8.8 z" fill="#32E6C5" />
                        </marker>
                        <marker
                          id="help-arrow-coral"
                          viewBox="0 0 10 10"
                          refX="8"
                          refY="5"
                          markerWidth="6.5"
                          markerHeight="6.5"
                          orient="auto-start-reverse"
                        >
                          <path d="M0 1.2 L9.5 5 L0 8.8 z" fill="#F26457" />
                        </marker>
                      </defs>

                      {/* Outer subtle dashed ring */}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={radius}
                        fill="none"
                        stroke="rgba(255,255,255,0.08)"
                        strokeWidth="1.5"
                        strokeDasharray="4 6"
                      />

                      {/* Curved directional arrows pointing from attacker -> target (+8) */}
                      {CLASS_MATCHUPS.map((entry, idx) => {
                        const targetIdx = CLASS_MATCHUPS.findIndex((m) => m.id === entry.beats);
                        const a1 = -Math.PI / 2 + (idx * 2 * Math.PI) / 6;
                        const a2 = -Math.PI / 2 + (targetIdx * 2 * Math.PI) / 6;
                        let delta = a2 - a1;
                        if (delta <= 0) delta += 2 * Math.PI;
                        const pad = 0.27;
                        const startA = a1 + pad;
                        const endA = a1 + delta - pad;
                        const midA = a1 + delta / 2;

                        const sx = cx + radius * Math.cos(startA);
                        const sy = cy + radius * Math.sin(startA);
                        const ex = cx + radius * Math.cos(endA);
                        const ey = cy + radius * Math.sin(endA);
                        const ctrlR = radius + 16;
                        const qx = cx + ctrlR * Math.cos(midA);
                        const qy = cy + ctrlR * Math.sin(midA);

                        const isOutgoingMint = highlightedClass === entry.id;
                        const isIncomingCoral = highlightedClass === entry.beats;
                        const stroke = isOutgoingMint
                          ? '#32E6C5'
                          : isIncomingCoral
                            ? '#F26457'
                            : 'rgba(140, 152, 149, 0.38)';
                        const markerUrl = isOutgoingMint
                          ? 'url(#help-arrow-mint)'
                          : isIncomingCoral
                            ? 'url(#help-arrow-coral)'
                            : 'url(#help-arrow-muted)';

                        return (
                          <path
                            key={`arrow-${entry.id}`}
                            d={`M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${qx.toFixed(1)} ${qy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={isOutgoingMint || isIncomingCoral ? 3 : 1.75}
                            strokeDasharray={!isOutgoingMint && !isIncomingCoral ? '4 4' : undefined}
                            markerEnd={markerUrl}
                            opacity={
                              highlightedClass && !isOutgoingMint && !isIncomingCoral ? 0.28 : 1
                            }
                          />
                        );
                      })}
                    </svg>

                    {/* Center Matchup Readout Strictly at (180, 180) inside Ring */}
                    <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-36 text-center space-y-1">
                      {highlightedMatchup ? (
                        <>
                          <div
                            className="font-grotesk text-sm font-black uppercase tracking-wide"
                            style={{ color: CLASS_META[highlightedMatchup.id].accent }}
                          >
                            {CLASS_META[highlightedMatchup.id].label}
                          </div>
                          <div className="text-[11px] font-extrabold text-[#32E6C5]">
                            ⚡ Beats {CLASS_META[highlightedMatchup.beats].label} (+8)
                          </div>
                          <div className="text-[10px] font-bold text-[#F26457]">
                            ⚠ Weak to {CLASS_META[highlightedMatchup.weakTo].label}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="font-grotesk text-sm font-black text-[#E8A838]">
                            +8 CLASS
                          </div>
                          <div className="text-[11px] font-semibold text-[#8C9895]">
                            Hover or tap a class node
                          </div>
                        </>
                      )}
                    </div>

                    {/* 6 Interactive Class Nodes (Outer div: static polar position; Inner button: hover scale-105 ONLY) */}
                    {CLASS_MATCHUPS.map((entry, idx) => {
                      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / 6;
                      const nx = cx + radius * Math.cos(angle);
                      const ny = cy + radius * Math.sin(angle);
                      const meta = CLASS_META[entry.id];

                      const isSelectedNode = highlightedClass === entry.id;
                      const isTargetBeat = highlightedMatchup?.beats === entry.id;
                      const isThreatAttacker = highlightedMatchup?.weakTo === entry.id;
                      const dimmed =
                        Boolean(highlightedClass) &&
                        !isSelectedNode &&
                        !isTargetBeat &&
                        !isThreatAttacker;

                      return (
                        <div
                          key={`node-${entry.id}`}
                          style={{
                            position: 'absolute',
                            left: `${nx.toFixed(1)}px`,
                            top: `${ny.toFixed(1)}px`,
                            transform: 'translate(-50%, -50%)',
                          }}
                        >
                          <button
                            type="button"
                            onMouseEnter={() => setHoveredHelpClass(entry.id)}
                            onMouseLeave={() =>
                              setHoveredHelpClass((cur) => (cur === entry.id ? null : cur))
                            }
                            onFocus={() => setHoveredHelpClass(entry.id)}
                            onBlur={() =>
                              setHoveredHelpClass((cur) => (cur === entry.id ? null : cur))
                            }
                            onClick={() =>
                              setPinnedHelpClass((cur) => (cur === entry.id ? null : entry.id))
                            }
                            className={`flex flex-col items-center cursor-pointer transition-transform duration-150 ease-out origin-center ${reducedMotion ? '' : 'hover:scale-105'
                              } ${dimmed ? 'opacity-45' : 'opacity-100'}`}
                          >
                            <div
                              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#0D1110] border-2 flex items-center justify-center shadow-lg ${isTargetBeat
                                ? 'border-[#32E6C5] ring-2 ring-[#32E6C5]/40'
                                : isThreatAttacker
                                  ? 'border-[#F26457] ring-2 ring-[#F26457]/40'
                                  : isSelectedNode
                                    ? 'border-[#E8A838] ring-2 ring-[#E8A838]/40'
                                    : 'border-white/20'
                                }`}
                            >
                              <ClassSymbolSvg
                                godClass={entry.id}
                                color={meta.accent}
                                className="w-7 h-7 sm:w-8 sm:h-8"
                              />
                            </div>

                            <span
                              className="mt-1 px-2 py-0.5 rounded-full bg-[#0B100F]/95 border border-white/10 text-[10px] font-black tracking-wide leading-none whitespace-nowrap"
                              style={{ color: meta.accent }}
                            >
                              {meta.label}
                            </span>

                            {isTargetBeat && (
                              <span className="mt-0.5 px-1.5 py-0.5 rounded bg-[#102320] border border-[#32E6C5] text-[8px] font-black text-[#32E6C5] leading-none whitespace-nowrap">
                                BEATS +8
                              </span>
                            )}
                            {isThreatAttacker && (
                              <span className="mt-0.5 px-1.5 py-0.5 rounded bg-[#251312] border border-[#F26457] text-[8px] font-black text-[#F26457] leading-none whitespace-nowrap">
                                WEAK TO
                              </span>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* RIGHT SIDE: Scannable Plain-Text Matchup List + Summary + Class Relics */}
                  <div className="space-y-3">
                    <div className="space-y-1.5 text-xs sm:text-sm">
                      {CLASS_MATCHUPS.map((row) => {
                        const attackerMeta = CLASS_META[row.id];
                        const defenderMeta = CLASS_META[row.beats];
                        const isActiveRow = highlightedClass === row.id;

                        return (
                          <button
                            key={`list-${row.id}`}
                            type="button"
                            onMouseEnter={() => setHoveredHelpClass(row.id)}
                            onMouseLeave={() =>
                              setHoveredHelpClass((cur) => (cur === row.id ? null : cur))
                            }
                            onClick={() =>
                              setPinnedHelpClass((cur) => (cur === row.id ? null : row.id))
                            }
                            className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${isActiveRow
                              ? 'bg-[#17211F] border-[#32E6C5]/75'
                              : 'bg-[#0D1110] border-[#252D2B] hover:border-white/25'
                              }`}
                          >
                            <div className="flex items-center gap-2 font-bold">
                              <span
                                className="px-2 py-0.5 rounded-md bg-[#141918] border border-white/10 font-black"
                                style={{ color: attackerMeta.accent }}
                              >
                                {attackerMeta.label}
                              </span>
                              <span className="text-[#8C9895] text-xs font-semibold">beats</span>
                              <span
                                className="px-2 py-0.5 rounded-md bg-[#141918] border border-white/10 font-black"
                                style={{ color: defenderMeta.accent }}
                              >
                                {defenderMeta.label}
                              </span>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-[#102320] border border-[#32E6C5]/50 text-[#32E6C5] font-mono font-black text-xs shrink-0">
                              +8
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="rounded-xl bg-[#0D1110] border border-[#E8A838]/35 p-3 space-y-1.5 text-xs">
                      <p className="font-semibold text-[#DCE5E2] leading-snug">
                        Winning a class matchup adds{' '}
                        <span className="font-black text-[#32E6C5]">+8</span> to your Deity&apos;s
                        called trait stat before Relic bonuses.
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#8C9895]">
                        <span>
                          <strong className="text-[#E8A838]">Gungnir Spear</strong> (guarantees{' '}
                          <span className="text-[#32E6C5] font-bold">+8</span>)
                        </span>
                        <span>·</span>
                        <span>
                          <strong className="text-[#E8A838]">Anubis&apos;s Scales</strong> (nullifies
                          enemy <span className="text-[#F26457] font-bold">+8</span>)
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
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
