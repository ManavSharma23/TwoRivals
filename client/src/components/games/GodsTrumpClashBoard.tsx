import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  GodCard as GodCardType,
  GodClass,
  GodTrait,
  PlayerRole,
  RELIC_CARDS,
  RelicCard,
  RelicId,
} from '@tworivals/shared';
import {
  Compass,
  Eye,
  FastForward,
  Flame,
  History,
  RotateCcw,
  Sparkles,
  Swords,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { CardBack, CLASS_META, GodArt, RelicArt } from './CardArt';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { sound } from '../../lib/sound';
import { soundEngine } from '../../lib/soundEngine';
import { ArenaResultCard } from './GameShell';

export interface RoundResolution {
  round: number;
  trait: GodTrait;
  originalTrait?: GodTrait;
  cards: { A: GodCardType; B: GodCardType };
  relics?: { A?: RelicId; B?: RelicId };
  baseStats?: { A: number; B: number };
  classBonus?: { A: number; B: number };
  relicBonus?: { A: number; B: number };
  relicBlocked?: { A?: boolean; B?: boolean };
  finals: { A: number; B: number };
  winner: PlayerRole | 'draw';
  tieBreakNote?: string;
  pointsAwarded: number;
  potAfter?: number;
}

export interface GodsPublicState {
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
  winner?: PlayerRole | 'draw' | null;
}

type ClashPhase = 'idle' | 'flip' | 'relic' | 'calc' | 'clash';

const TRAIT_THEME: Record<
  GodTrait,
  {
    title: string;
    label: string;
    icon: string;
    color: string;
    glow: string;
    badgeBg: string;
    badgeBorder: string;
    textClass: string;
  }
> = {
  atk: {
    title: '⚔️ ATTACK CLASH',
    label: 'ATK',
    icon: '⚔️',
    color: '#F26457',
    glow: 'rgba(242, 100, 87, 0.2)',
    badgeBg: 'bg-[#251312]',
    badgeBorder: 'border-[#F26457]',
    textClass: 'text-[#F26457]',
  },
  def: {
    title: '🛡️ DEFENSE CLASH',
    label: 'DEF',
    icon: '🛡️',
    color: '#38BDF8',
    glow: 'rgba(56, 189, 248, 0.2)',
    badgeBg: 'bg-[#0F202B]',
    badgeBorder: 'border-[#38BDF8]',
    textClass: 'text-[#38BDF8]',
  },
  int: {
    title: '🧠 INTELLECT CLASH',
    label: 'INT',
    icon: '🧠',
    color: '#C084FC',
    glow: 'rgba(192, 132, 252, 0.2)',
    badgeBg: 'bg-[#1F142D]',
    badgeBorder: 'border-[#C084FC]',
    textClass: 'text-[#C084FC]',
  },
  pwr: {
    title: '⚡ POWER CLASH',
    label: 'PWR',
    icon: '⚡',
    color: '#32E6C5',
    glow: 'rgba(50, 230, 197, 0.2)',
    badgeBg: 'bg-[#102320]',
    badgeBorder: 'border-[#32E6C5]',
    textClass: 'text-[#32E6C5]',
  },
};

const ALL_TRAITS: GodTrait[] = ['atk', 'def', 'int', 'pwr'];

const CLASS_WHEEL: { id: GodClass; name: string; color: string; beats: string }[] = [
  { id: 'cosmic', name: 'Cosmic', color: CLASS_META.cosmic.accent, beats: 'Mystic' },
  { id: 'mystic', name: 'Mystic', color: CLASS_META.mystic.accent, beats: 'Villain' },
  { id: 'villain', name: 'Villain', color: CLASS_META.villain.accent, beats: 'Warrior' },
  { id: 'warrior', name: 'Warrior', color: CLASS_META.warrior.accent, beats: 'Beast' },
  { id: 'beast', name: 'Beast', color: CLASS_META.beast.accent, beats: 'Elemental' },
  { id: 'elemental', name: 'Elemental', color: CLASS_META.elemental.accent, beats: 'Cosmic' },
];

const FAN_ANGLES = [-2.5, -0.8, 0.8, 2.5];
const SPRING_CARD = { type: 'spring' as const, stiffness: 360, damping: 25 };
const MAX_ROUNDS = 7;
const TARGET_WINS = 4;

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
  const remainingAfter = Math.max(0, MAX_ROUNDS - round);
  if (nextIfWin >= TARGET_WINS && nextIfWin > otherScore) return true;
  if (nextIfWin > otherScore + remainingAfter) return true;
  return false;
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

function getRelicCutIn(
  relicId: RelicId,
  ownerRole: PlayerRole,
  res: RoundResolution,
  yourRole: PlayerRole,
  opponentName: string
): { stamp: string; sub: string; blocked: boolean } {
  const oppToOwner: PlayerRole = ownerRole === 'A' ? 'B' : 'A';
  const relic = RELIC_CARDS.find((r) => r.id === relicId);
  const relicName = relic?.name ?? relicId;
  const ownerLabel = ownerRole === yourRole ? 'YOU' : opponentName.toUpperCase();

  if (res.relicBlocked?.[ownerRole]) {
    if (relicId === 'aegis_shield' && res.relics?.[oppToOwner] === 'aegis_shield') {
      return { stamp: '🛡️ AEGIS CLASH!', sub: `${ownerLabel} · Both cancelled`, blocked: true };
    }
    return { stamp: '🛡️ RELIC CANCELLED!', sub: `${ownerLabel} · ${relicName}`, blocked: true };
  }

  switch (relicId) {
    case 'aegis_shield':
      return res.relics?.[oppToOwner] && res.relicBlocked?.[oppToOwner]
        ? { stamp: '🛡️ RELIC CANCELLED!', sub: `${ownerLabel} · +6 Guard`, blocked: false }
        : { stamp: '🛡️ AEGIS +6!', sub: `${ownerLabel} · Guard Raised`, blocked: false };
    case 'loki_trick':
      return {
        stamp: `🎭 TRAIT FLIPPED → ${res.trait.toUpperCase()}!`,
        sub: `${ownerLabel} · ${(res.originalTrait ?? res.trait).toUpperCase()} → ${res.trait.toUpperCase()}`,
        blocked: false,
      };
    case 'pandora_box':
      return {
        stamp: '📦 STATS SWAPPED!',
        sub: `${ownerLabel} · Base ${res.trait.toUpperCase()} traded`,
        blocked: false,
      };
    case 'sudarshana_chakra':
      return {
        stamp: ownerRole === yourRole ? '🌀 ENEMY -12!' : '🌀 YOU -12!',
        sub: `${ownerLabel} · ${relicName}`,
        blocked: false,
      };
    case 'amrit_kalash':
      return {
        stamp: '🏺 2× DOUBLE POINTS!',
        sub: `${ownerLabel} · +8 ${res.trait.toUpperCase()}`,
        blocked: false,
      };
    case 'zeus_bolt':
    case 'mjolnir':
    case 'shiva_trishula':
      return {
        stamp: '⚡ +12 OVERDRIVE!',
        sub: `${ownerLabel} · ${relicName}`,
        blocked: false,
      };
    case 'ruyi_staff': {
      const boost = res.cards[ownerRole].godClass === 'warrior' ? 14 : 10;
      return {
        stamp: `⚡ +${boost} OVERDRIVE!`,
        sub: `${ownerLabel} · ${boost === 14 ? 'Warrior Boost' : relicName}`,
        blocked: false,
      };
    }
    case 'kusanagi_blade':
      return {
        stamp: '⚔️ +10 · WIN TIES!',
        sub: `${ownerLabel} · ${relicName}`,
        blocked: false,
      };
    case 'horus_eye':
      return {
        stamp: '👁️ +8 · PEEK FOE!',
        sub: `${ownerLabel} · Reveals 1 card next`,
        blocked: false,
      };
    case 'anubis_scales':
      return {
        stamp: '⚖️ NO CLASS +6!',
        sub: `${ownerLabel} · Class Advantage nulled`,
        blocked: false,
      };
    case 'gungnir_spear':
      return {
        stamp: '🔱 AUTO +8 CLASS!',
        sub: `${ownerLabel} · ${relicName}`,
        blocked: false,
      };
    case 'isis_ankh':
      return {
        stamp: '☥ LOSS → TIE!',
        sub: `${ownerLabel} · ${relicName}`,
        blocked: false,
      };
  }
}

function AnimatedPowerNumber({
  from,
  to,
  animateToFinal,
  reducedMotion,
}: {
  from: number;
  to: number;
  animateToFinal: boolean;
  reducedMotion: boolean;
}) {
  const [val, setVal] = useState(animateToFinal ? to : from);

  useEffect(() => {
    if (!animateToFinal) {
      setVal(from);
      return;
    }
    if (reducedMotion || from === to) {
      setVal(to);
      return;
    }
    const start = performance.now();
    const duration = 260;
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(from + (to - from) * eased));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [from, to, animateToFinal, reducedMotion]);

  return <span className="tabular-nums">{val}</span>;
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
  const [hoveredRelic, setHoveredRelic] = useState<RelicId | null>(null);
  const [showWheel, setShowWheel] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [inspectCard, setInspectCard] = useState<GodCardType | null>(null);
  const [reviewingBoard, setReviewingBoard] = useState(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(getPrefersReducedMotion);

  // Big Round Splash Banner
  const [showRoundSplash, setShowRoundSplash] = useState(false);
  const announcedRoundRef = useRef<number | null>(null);
  const splashTimerRef = useRef<number | null>(null);

  // 5-phase choreographed battle state machine
  const [clashPhase, setClashPhase] = useState<ClashPhase>('idle');
  const [calcStep, setCalcStep] = useState<0 | 1 | 2 | 3>(0);
  const [clashBeat, setClashBeat] = useState<'windup' | 'impact'>('windup');
  const [activeResolution, setActiveResolution] = useState<RoundResolution | null>(null);
  const [tableShake, setTableShake] = useState(false);

  const timersRef = useRef<number[]>([]);
  const prevResRoundRef = useRef<number | null>(null);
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

  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    if (state.winner === 'draw') {
      return { winner: 'draw', reason: `Tied ${myScore}–${oppScore} pts` };
    }
    return {
      winner: state.winner,
      reason: `Won ${myScore}–${oppScore} pts${state.lastResolution ? ` · ${state.lastResolution.cards[state.winner].name}` : ''}`,
    };
  }, [state.winner, myScore, oppScore, state.lastResolution]);

  const finalHasRelic = Boolean(
    state.lastResolution?.relics?.A || state.lastResolution?.relics?.B
  );
  const revealDurationMs = reducedMotion ? 800 : finalHasRelic ? 5400 : 3900;

  const { isResult, skip: skipResultReveal } = useRevealThenResult(winInfo, revealDurationMs, {
    onResult: onRevealComplete,
  });

  useEffect(() => {
    if (!state.winner) setReviewingBoard(false);
  }, [state.winner]);

  // Round Splash Banner (1.1s slam-in at start of every round when staging)
  useEffect(() => {
    if (splashTimerRef.current !== null) {
      window.clearTimeout(splashTimerRef.current);
      splashTimerRef.current = null;
    }
    if (state.winner || clashPhase !== 'idle' || state.myLocked) {
      setShowRoundSplash(false);
      return;
    }
    if (announcedRoundRef.current === state.round) return;
    announcedRoundRef.current = state.round;
    setShowRoundSplash(true);
    soundEngine.whoosh();
    splashTimerRef.current = window.setTimeout(
      () => {
        setShowRoundSplash(false);
        splashTimerRef.current = null;
      },
      reducedMotion ? 650 : 1100
    );
    return () => {
      if (splashTimerRef.current !== null) {
        window.clearTimeout(splashTimerRef.current);
        splashTimerRef.current = null;
      }
    };
  }, [state.round, state.winner, state.myLocked, clashPhase, reducedMotion]);

  // Opponent lock-in thud
  useEffect(() => {
    if (state.oppLocked && !prevOppLockedRef.current && clashPhase === 'idle') {
      soundEngine.cardRustle();
    }
    prevOppLockedRef.current = state.oppLocked;
  }, [state.oppLocked, clashPhase]);

  const startBattleSequence = useCallback(
    (r: RoundResolution, isReplay = false) => {
      clearChoreoTimers();
      setShowRoundSplash(false);
      setActiveResolution(r);

      const preTrait = r.originalTrait ?? r.trait;
      const hasTitanReveal =
        r.cards.A[preTrait] >= 95 ||
        r.cards.B[preTrait] >= 95 ||
        r.cards.A[r.trait] >= 95 ||
        r.cards.B[r.trait] >= 95;

      if (reducedMotion) {
        setClashPhase('clash');
        setCalcStep(3);
        setClashBeat('impact');
        setTableShake(false);
        if (hasTitanReveal) soundEngine.matchPointSwell();
        if (!state.winner || isReplay) {
          scheduleTimer(() => {
            setClashPhase('idle');
            setActiveResolution(null);
          }, 2600);
        }
        return;
      }

      const hasRelic = Boolean(r.relics?.A || r.relics?.B);
      const calcStartMs = hasRelic ? 2250 : 700;
      const clashStartMs = hasRelic ? 3500 : 1950;

      // Phase 1: Simultaneous 3D Card Flip Reveal (0ms -> 700ms)
      setClashPhase('flip');
      setCalcStep(0);
      setClashBeat('windup');
      sound.flip();
      if (hasTitanReveal) {
        scheduleTimer(() => soundEngine.matchPointSwell(), 180);
      }

      // Phase 2: Anime Relic Cut-In (700ms -> 2250ms, auto-skipped if no relic)
      if (hasRelic) {
        scheduleTimer(() => {
          setClashPhase('relic');
          soundEngine.relicActivate();
        }, 700);
      }

      // Phase 3: Live On-Screen Calculation Ticker (2250ms -> 3500ms, or shifted)
      scheduleTimer(() => {
        setClashPhase('calc');
        setCalcStep(0);
        soundEngine.statTick(0);
      }, calcStartMs);

      scheduleTimer(() => {
        setCalcStep(1);
        if ((r.classBonus?.A ?? 0) > 0 || (r.classBonus?.B ?? 0) > 0) {
          soundEngine.statTick(1);
        }
      }, calcStartMs + 310);

      scheduleTimer(() => {
        setCalcStep(2);
        const modA =
          r.finals.A - (r.baseStats?.A ?? r.cards.A[r.trait]) - (r.classBonus?.A ?? 0);
        const modB =
          r.finals.B - (r.baseStats?.B ?? r.cards.B[r.trait]) - (r.classBonus?.B ?? 0);
        if (modA !== 0 || modB !== 0) {
          soundEngine.statTick(2);
        }
      }, calcStartMs + 620);

      scheduleTimer(() => {
        setCalcStep(3);
        soundEngine.statTick(3);
      }, calcStartMs + 930);

      // Phase 4: Knockout Fight & Kick-Out Animation (3500ms -> 5500ms)
      scheduleTimer(() => {
        setClashPhase('clash');
        setClashBeat('windup');

        scheduleTimer(() => {
          setClashBeat('impact');
          soundEngine.cardClashImpact();
          setTableShake(true);
          scheduleTimer(() => setTableShake(false), 350);

          scheduleTimer(() => {
            if (r.winner === yourRole) sound.matchChime();
            else if (r.winner === 'draw') sound.draw();
            else sound.missSound();
          }, 240);
        }, 130);
      }, clashStartMs);

      scheduleTimer(() => {
        if (!state.winner || isReplay) {
          setClashPhase('idle');
          setActiveResolution(null);
        }
      }, clashStartMs + 2000);
    },
    [clearChoreoTimers, reducedMotion, scheduleTimer, state.winner, yourRole]
  );

  useEffect(() => {
    const r = state.lastResolution;
    if (!r || r.round === prevResRoundRef.current) return;
    prevResRoundRef.current = r.round;
    startBattleSequence(r, false);
  }, [state.lastResolution, startBattleSequence]);

  useEffect(() => {
    return () => clearChoreoTimers();
  }, [clearChoreoTimers]);

  useEffect(() => {
    if (state.winner && state.winner !== prevWinnerRef.current) {
      if (state.winner === yourRole) sound.win();
      else if (state.winner === 'draw') sound.draw();
      else sound.lose();
    }
    prevWinnerRef.current = state.winner;
  }, [state.winner, yourRole]);

  const handleSkipAnimation = () => {
    if (clashPhase === 'idle') return;
    sound.click();
    clearChoreoTimers();
    setClashPhase('clash');
    setCalcStep(3);
    setClashBeat('impact');
    setTableShake(false);

    if (state.winner && !reviewingBoard) {
      skipResultReveal();
      return;
    }
    scheduleTimer(() => {
      setClashPhase('idle');
      setActiveResolution(null);
    }, 1300);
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
  const hoveredRelicObj: RelicCard | null = useMemo(() => {
    const id = hoveredRelic ?? selectedRelic;
    return id ? RELIC_CARDS.find((r) => r.id === id) ?? null : null;
  }, [hoveredRelic, selectedRelic]);

  const handleSelectHandCard = (cardId: string) => {
    if (state.myLocked || state.winner) return;
    if (clashPhase !== 'idle') {
      clearChoreoTimers();
      setClashPhase('idle');
      setActiveResolution(null);
    }
    soundEngine.cardRustle();
    setSelectedCard((prev) => (prev === cardId ? null : cardId));
  };

  const handleToggleRelic = (rid: RelicId) => {
    if (state.myLocked || state.winner) return;
    setSelectedRelic((prev) => {
      const next = prev === rid ? undefined : rid;
      if (next) soundEngine.relicAttachChime();
      else sound.tick();
      return next;
    });
  };

  const handleClashSubmit = () => {
    if (!selectedCard || state.myLocked || state.winner) return;
    clearChoreoTimers();
    setShowRoundSplash(false);
    setClashPhase('idle');
    setActiveResolution(null);
    soundEngine.relicAttachChime();
    onMove({ cardId: selectedCard, relicId: selectedRelic });
    setSelectedCard(null);
    setSelectedRelic(undefined);
  };

  const res = activeResolution;
  const preRelicTrait = res ? (res.originalTrait ?? res.trait) : state.trait;
  const displayTrait: GodTrait =
    res && clashPhase === 'flip' ? preRelicTrait : (res?.trait ?? state.trait);
  const traitTheme = TRAIT_THEME[displayTrait];

  const yourBase = res
    ? clashPhase === 'flip'
      ? res.cards[yourRole][preRelicTrait]
      : (res.baseStats?.[yourRole] ?? res.cards[yourRole][res.trait])
    : 0;
  const oppBase = res
    ? clashPhase === 'flip'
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

  // Aura Moments checks
  const isJackpotPot = state.pot >= 2;
  const yourCardIsTitan = res ? res.cards[yourRole][displayTrait] >= 95 : false;
  const oppCardIsTitan = res ? res.cards[oppRole][displayTrait] >= 95 : false;

  const showOutcomeImpact = Boolean(res && clashPhase === 'clash' && clashBeat === 'impact');
  const margin = res ? Math.abs(res.finals.A - res.finals.B) : 0;
  const isPhotoFinish = Boolean(
    showOutcomeImpact && res && res.winner !== 'draw' && margin >= 1 && margin <= 3
  );
  const isOutplayed = useMemo(() => {
    if (!showOutcomeImpact || !res || res.winner === 'draw') return false;
    const loserRole: PlayerRole = res.winner === 'A' ? 'B' : 'A';
    const winBase = res.baseStats?.[res.winner] ?? res.cards[res.winner][res.trait];
    const loseBase = res.baseStats?.[loserRole] ?? res.cards[loserRole][res.trait];
    const winPrinted = res.cards[res.winner][res.trait];
    const losePrinted = res.cards[loserRole][res.trait];
    return winPrinted < losePrinted || winBase < loseBase;
  }, [showOutcomeImpact, res]);

  const outcomeBannerText = useMemo(() => {
    if (!res) return '';
    if (res.winner === 'draw') {
      return state.suddenDeath ? 'EVEN CLASH · SUDDEN DEATH!' : 'EVEN CLASH · +1 POT';
    }
    const winCard = res.cards[res.winner];
    const loseRole: PlayerRole = res.winner === 'A' ? 'B' : 'A';
    const loseCard = res.cards[loseRole];
    const ptsLabel = `+${res.pointsAwarded} PT${res.pointsAwarded > 1 ? 'S' : ''}`;
    return `${winCard.name.toUpperCase()} KO'D ${loseCard.name.toUpperCase()} · ${ptsLabel}`;
  }, [res, state.suddenDeath]);

  const getPedestalMotion = (role: PlayerRole) => {
    const isLeft = role === yourRole;
    if (!res || clashPhase !== 'clash' || reducedMotion) {
      return { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 };
    }
    if (res.winner === 'draw') {
      if (clashBeat === 'windup') {
        return { x: isLeft ? -10 : 10, y: 0, scale: 1, rotate: 0, opacity: 1 };
      }
      return {
        x: [isLeft ? 38 : -38, 0],
        y: 0,
        scale: [1.04, 1],
        rotate: [isLeft ? 4 : -4, 0],
        opacity: 1,
      };
    }
    const isWinner = res.winner === role;
    if (clashBeat === 'windup') {
      return {
        x: isWinner ? (isLeft ? -14 : 14) : 0,
        y: 0,
        scale: isWinner ? 1.02 : 1,
        rotate: 0,
        opacity: 1,
      };
    }
    if (isWinner) {
      return {
        x: [isLeft ? 72 : -72, isLeft ? 18 : -18],
        y: [0, -6],
        scale: [1.09, 1.04],
        rotate: [isLeft ? 6 : -6, isLeft ? 2 : -2],
        opacity: 1,
      };
    }
    return {
      x: isLeft ? -180 : 180,
      y: -48,
      rotate: isLeft ? -28 : 28,
      scale: 0.68,
      opacity: 0.12,
    };
  };

  return (
    <div className="w-full max-w-4xl mx-auto font-inter select-none">
      {/* Mythic Battlemat tinted by Active Trait + Jackpot Ember Glow */}
      <motion.div
        animate={
          !reducedMotion && tableShake
            ? { x: [-4, 4, -3, 3, -1, 0], y: [3, -2, 2, -1, 0] }
            : { x: 0, y: 0 }
        }
        transition={{ duration: 0.35 }}
        className={`relative rounded-[24px] border-2 bg-[#0D1110] p-3 sm:p-5 overflow-hidden transition-colors duration-500 ${
          isJackpotPot
            ? 'border-[#E8A838] shadow-[0_0_50px_-6px_rgba(232,168,56,0.55),inset_0_0_60px_rgba(232,168,56,0.12)]'
            : 'border-[#252D2B] shadow-[0_24px_70px_-20px_rgba(0,0,0,0.9)]'
        }`}
        style={{
          backgroundImage: `radial-gradient(circle at 50% 40%, ${traitTheme.glow} 0%, #141918 52%, #0D1110 100%)`,
        }}
        onClick={state.winner && !isResult && clashPhase === 'idle' ? skipResultReveal : undefined}
      >
        {/* Engraved Celestial Compass Watermark */}
        <svg
          viewBox="0 0 400 400"
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[360px] h-[360px] text-[#E8A838]/[0.06]"
          fill="none"
        >
          <circle cx="200" cy="200" r="175" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="200" cy="200" r="140" stroke="currentColor" strokeWidth="1" strokeDasharray="6 6" />
          <circle cx="200" cy="200" r="85" stroke="currentColor" strokeWidth="1" />
          <path d="M200 15v370M15 200h370M68 68l264 264M332 68L68 332" stroke="currentColor" strokeWidth="0.9" />
        </svg>

        {/* FULL-ARENA 1.1s ROUND ANNOUNCEMENT SPLASH (pointer-events-none) */}
        <AnimatePresence>
          {showRoundSplash && (
            <motion.div
              key={`splash-${state.round}`}
              initial={reducedMotion ? { opacity: 0 } : { scale: 1.25, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { scale: 0.72, opacity: 0, y: -42 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center p-4"
            >
              <div
                className="px-7 py-5 rounded-3xl bg-[#0D1110]/90 backdrop-blur-md border-2 text-center shadow-2xl"
                style={{
                  borderColor: traitTheme.color,
                  boxShadow: `0 0 60px -8px ${traitTheme.color}`,
                }}
              >
                <div className="text-[11px] sm:text-xs font-black uppercase tracking-[0.26em] text-[#E8A838] mb-1">
                  {state.suddenDeath
                    ? '⚡ SUDDEN DEATH'
                    : isJackpotPot
                      ? `🔥 JACKPOT · ${1 + state.pot} PTS UP FOR GRABS!`
                      : `ROUND ${state.round}`}
                </div>
                <div
                  className="font-grotesk text-3xl sm:text-5xl font-black tracking-tight text-[#F3F6F5]"
                  style={{ textShadow: `0 0 28px ${traitTheme.color}` }}
                >
                  {traitTheme.title}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* TOP HUD: Compact Score Cards (with Hot-Streak Auras) + Trait Medallion + Utility Pills */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
          {/* Score Cards */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Your Score Card */}
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#141918] border text-xs font-black tabular-nums ${
                myStreak >= 2
                  ? 'border-[#E8A838] shadow-[0_0_18px_rgba(232,168,56,0.45)]'
                  : 'border-[#246E61]'
              }`}
            >
              <span className="text-[#32E6C5]">YOU {myScore}</span>
              {myStreak >= 2 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-[#F26457] to-[#E8A838] text-[#0D1110] text-[9px] font-black">
                  <Flame className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                  {myStreak >= 3 ? `${myStreak}× UNSTOPPABLE` : '2× STREAK'}
                </span>
              )}
            </div>

            {/* Opponent Score Card */}
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#141918] border text-xs font-black tabular-nums ${
                oppStreak >= 2
                  ? 'border-[#F26457] shadow-[0_0_18px_rgba(242,100,87,0.45)]'
                  : 'border-[#E8A838]/40'
              }`}
            >
              <span className="text-[#E8A838]">
                {oppScore} {opponentName.toUpperCase()}
              </span>
              {oppStreak >= 2 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-[#F26457] to-[#E8A838] text-[#0D1110] text-[9px] font-black">
                  <Flame className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                  {oppStreak >= 3 ? `${oppStreak}× UNSTOPPABLE` : '2× STREAK'}
                </span>
              )}
            </div>

            {state.pot > 0 && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-black tabular-nums ${
                  isJackpotPot
                    ? 'bg-[#2A1C0A] border-[#E8A838] text-[#E8A838] shadow-[0_0_16px_rgba(232,168,56,0.55)] motion-safe:animate-pulse'
                    : 'bg-[#241C0E] border-[#E8A838]/65 text-[#E8A838]'
                }`}
              >
                {isJackpotPot ? '🔥 JACKPOT +' : 'POT +'}
                {state.pot}
              </span>
            )}

            {isMatchPoint && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#251312] border border-[#F26457] text-[10px] font-black text-[#F26457]">
                <Zap className="w-3 h-3 fill-current" aria-hidden="true" />
                MATCH PT
              </span>
            )}
          </div>

          {/* Persistent Trait Medallion + Round */}
          <div className="flex items-center gap-2">
            <motion.div
              key={displayTrait}
              initial={reducedMotion ? false : { scale: 0.9, opacity: 0.7 }}
              animate={{ scale: 1, opacity: 1 }}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border ${traitTheme.badgeBg} ${traitTheme.badgeBorder} ${traitTheme.textClass} text-xs font-black tracking-wider shadow-md`}
            >
              <span>{traitTheme.icon}</span>
              <span>{traitTheme.label}</span>
              <span className="text-[#F3F6F5]/60">·</span>
              <span className="text-[#F3F6F5] tabular-nums">
                {state.winner
                  ? state.winner === yourRole
                    ? 'VICTORY'
                    : state.winner === 'draw'
                      ? 'DRAW'
                      : 'DEFEAT'
                  : state.suddenDeath
                    ? 'SD'
                    : `R${Math.min(state.round, MAX_ROUNDS)}/${MAX_ROUNDS}`}
              </span>
            </motion.div>
          </div>

          {/* Compact Wheel & Log Toggles */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowWheel(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#141918] hover:bg-[#1B2220] border border-[#E8A838]/40 text-[11px] font-bold text-[#E8A838] transition-colors cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              +8 Wheel
            </button>
            <button
              type="button"
              onClick={() => setShowLog((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold transition-colors cursor-pointer ${
                showLog
                  ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                  : 'bg-[#141918] hover:bg-[#1B2220] border-[#252D2B] text-[#8C9895] hover:text-[#F3F6F5]'
              }`}
            >
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              Log ({roundLog.length})
            </button>
          </div>
        </div>

        {/* Horus Reveal Alert (1-line scannable) */}
        {state.revealedOppCard && (
          <div className="relative z-20 mt-2 mx-auto max-w-sm px-3 py-1 rounded-full bg-[#102320]/95 border border-[#32E6C5]/65 text-[11px] font-bold text-[#F3F6F5] flex items-center justify-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-[#32E6C5] shrink-0" aria-hidden="true" />
            <span>
              PEEK: <strong className="text-[#32E6C5]">{state.revealedOppCard.name}</strong> ·{' '}
              {traitTheme.label} {state.revealedOppCard[state.trait]}
            </span>
          </div>
        )}

        {/* Collapsible Battle Log Drawer */}
        <AnimatePresence>
          {showLog && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="relative z-20 mt-2 overflow-hidden"
            >
              <div className="rounded-xl bg-[#141918]/95 border border-[#252D2B] p-2.5 max-h-36 overflow-y-auto space-y-1 text-xs">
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

        {/* Match Result Overlay */}
        {isResult && winInfo && !reviewingBoard ? (
          <div className="relative z-30 my-6 max-w-sm mx-auto rounded-[20px] bg-[#141918]/95 border border-[#E8A838]/55 p-5 shadow-2xl">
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
          <div className="relative z-10 flex flex-col gap-3 pt-2.5">
            {/* TOP OF TABLE: Compact Opponent Deck + Fanned Face-Down Hand */}
            <div className="flex items-center justify-between px-2 sm:px-6">
              <div className="flex items-center gap-2">
                <div className="relative w-10 sm:w-12">
                  <CardBack variant="amber" />
                  <span className="absolute -bottom-1 -right-1 px-1.5 py-0.2 rounded-full bg-[#0D1110] border border-[#E8A838] text-[9px] font-black text-[#E8A838] tabular-nums">
                    {state.oppDeckCount}
                  </span>
                </div>
                <div>
                  <div className="text-[11px] font-black text-[#E8A838]">{opponentName}</div>
                  <div className="text-[10px] font-bold text-[#8C9895]">
                    {state.oppLocked ? 'LOCKED IN' : `${state.oppHandCount} cards · ${state.oppRelicCount} relics`}
                  </div>
                </div>
              </div>

              <div className="flex items-start justify-center -mt-2 h-14 sm:h-16 overflow-visible">
                {Array.from({
                  length: Math.min(4, Math.max(0, state.oppHandCount - (state.oppLocked ? 1 : 0))),
                }).map((_, i) => (
                  <div
                    key={i}
                    style={{ transform: `rotate(${FAN_ANGLES[i] ?? 0}deg)` }}
                    className="w-9 sm:w-11 -ml-3 first:ml-0"
                  >
                    <CardBack />
                  </div>
                ))}
              </div>
            </div>

            {/* CENTER CLASH STAGE */}
            <div className="relative flex flex-col items-center gap-2.5 py-1">
              <div className="relative w-full grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-5 max-w-xl mx-auto">
                {/* LEFT ALTAR: YOUR DEITY */}
                <div className="flex flex-col items-center gap-1.5">
                  <div className="flex items-center gap-1.5 h-4">
                    <span className="text-[10px] font-black uppercase tracking-[0.16em] text-[#32E6C5]">
                      YOU
                    </span>
                    {!res && selectedCardObj && !state.myLocked && (
                      <span className="px-1.5 py-0.2 rounded-full bg-[#102320] border border-[#32E6C5]/70 text-[8px] font-black text-[#32E6C5]">
                        READY
                      </span>
                    )}
                    {!res && state.myLocked && (
                      <span className="px-1.5 py-0.2 rounded-full bg-[#102320] border border-[#32E6C5] text-[8px] font-black text-[#32E6C5]">
                        LOCKED
                      </span>
                    )}
                  </div>

                  <div className="relative w-32 sm:w-44 aspect-[2/3] perspective-800">
                    {/* Titan Reveal Spotlight Flash */}
                    {!reducedMotion && res && yourCardIsTitan && clashPhase === 'flip' && (
                      <motion.div
                        initial={{ scale: 0.7, opacity: 0.9 }}
                        animate={{ scale: 1.5, opacity: 0 }}
                        transition={{ duration: 0.65 }}
                        className="pointer-events-none absolute -inset-3 rounded-2xl blur-md z-0"
                        style={{
                          background:
                            'radial-gradient(circle, rgba(232,168,56,0.75) 0%, transparent 70%)',
                        }}
                      />
                    )}

                    {/* OUTPLAYED! Comic Stamp above Winner */}
                    {isOutplayed && res?.winner === yourRole && (
                      <motion.div
                        initial={reducedMotion ? false : { scale: 1.8, rotate: -14, opacity: 0 }}
                        animate={{ scale: 1, rotate: -8, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 480, damping: 18 }}
                        className="pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 z-30 px-2.5 py-0.5 rounded-md bg-gradient-to-r from-[#E8A838] to-[#FDE047] text-[#0D1110] font-grotesk font-black text-[11px] tracking-wider uppercase shadow-[0_6px_22px_rgba(232,168,56,0.75)] border-2 border-[#0D1110] whitespace-nowrap"
                      >
                        ✦ OUTPLAYED!
                      </motion.div>
                    )}

                    {res ? (
                      <motion.div
                        key={`res-you-${res.round}`}
                        initial={reducedMotion ? false : { rotateY: 180 }}
                        animate={{
                          rotateY: 0,
                          ...getPedestalMotion(yourRole),
                        }}
                        transition={
                          clashPhase === 'flip'
                            ? { duration: 0.55, ease: [0.22, 1, 0.36, 1] }
                            : SPRING_CARD
                        }
                        className={`relative w-full h-full rounded-xl preserve-3d ${
                          yourCardIsTitan
                            ? 'ring-2 ring-[#E8A838] shadow-[0_0_28px_rgba(232,168,56,0.55)]'
                            : clashPhase === 'clash' &&
                                clashBeat === 'impact' &&
                                res.winner === yourRole
                              ? 'ring-2 ring-[#32E6C5] shadow-[0_0_32px_rgba(50,230,197,0.55)]'
                              : ''
                        }`}
                      >
                        <div className="relative w-full h-full backface-hidden rounded-xl overflow-hidden">
                          <GodArt card={res.cards[yourRole]} activeTrait={displayTrait} />

                          {/* Titan Holographic Foil Sweep */}
                          {yourCardIsTitan && !reducedMotion && (
                            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
                              <div className="titan-holo-foil absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                            </div>
                          )}

                          {/* Big Floating Math Pop Overlay on Card */}
                          {(clashPhase === 'calc' || clashPhase === 'clash') && (
                            <div className="pointer-events-none absolute inset-x-1.5 bottom-1.5 z-20 flex flex-col items-center gap-1">
                              <div className="flex flex-wrap items-center justify-center gap-1">
                                <motion.span
                                  initial={{ scale: 0.7, opacity: 0 }}
                                  animate={{ scale: 1, opacity: 1 }}
                                  className="px-2 py-0.5 rounded-full bg-[#0D1110]/90 border border-white/25 text-xs font-black text-[#F3F6F5] tabular-nums shadow"
                                >
                                  {yourBase}
                                </motion.span>
                                {(clashPhase !== 'calc' || calcStep >= 1) && yourClassBonus > 0 && (
                                  <motion.span
                                    initial={reducedMotion ? false : { scale: 0.6, opacity: 0, y: 4 }}
                                    animate={{ scale: 1, opacity: 1, y: 0 }}
                                    className="px-2 py-0.5 rounded-full bg-[#102320]/95 border border-[#32E6C5] text-[10px] font-black text-[#32E6C5] tabular-nums shadow"
                                  >
                                    +{yourClassBonus} CLASS
                                  </motion.span>
                                )}
                                {(clashPhase !== 'calc' || calcStep >= 2) && yourRelicMod !== 0 && (
                                  <motion.span
                                    initial={reducedMotion ? false : { scale: 0.6, opacity: 0, y: 4 }}
                                    animate={{ scale: 1, opacity: 1, y: 0 }}
                                    className={`px-2 py-0.5 rounded-full border text-[10px] font-black tabular-nums shadow ${
                                      yourRelicMod > 0
                                        ? 'bg-[#241C0E]/95 border-[#E8A838] text-[#E8A838]'
                                        : 'bg-[#251312]/95 border-[#F26457] text-[#F26457]'
                                    }`}
                                  >
                                    {yourRelicMod > 0 ? `+${yourRelicMod} RELIC` : `${yourRelicMod}`}
                                  </motion.span>
                                )}
                              </div>

                              {(clashPhase === 'clash' || (clashPhase === 'calc' && calcStep >= 3)) && (
                                <motion.div
                                  key={`pop-you-${res.round}`}
                                  initial={reducedMotion ? false : { scale: 1.45, opacity: 0.5 }}
                                  animate={{ scale: 1, opacity: 1 }}
                                  transition={{ type: 'spring', stiffness: 460, damping: 18 }}
                                  className="px-3.5 py-0.5 rounded-xl bg-[#0D1110]/95 border-2 border-[#32E6C5] text-2xl sm:text-3xl font-grotesk font-black text-[#32E6C5] shadow-[0_0_24px_rgba(50,230,197,0.6)]"
                                >
                                  <AnimatedPowerNumber
                                    from={yourBase}
                                    to={res.finals[yourRole]}
                                    animateToFinal={true}
                                    reducedMotion={reducedMotion}
                                  />
                                </motion.div>
                              )}
                            </div>
                          )}
                        </div>

                        {!reducedMotion && (
                          <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-xl">
                            <CardBack variant="mint" />
                          </div>
                        )}
                      </motion.div>
                    ) : state.myLocked ? (
                      <motion.div
                        initial={reducedMotion ? false : { scale: 0.92, opacity: 0.8 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={SPRING_CARD}
                        className="w-full h-full rounded-xl"
                      >
                        <CardBack variant="mint" />
                      </motion.div>
                    ) : selectedCardObj ? (
                      <motion.div
                        layoutId={reducedMotion ? undefined : `hand-card-${selectedCardObj.id}`}
                        transition={SPRING_CARD}
                        className={`relative w-full h-full rounded-xl overflow-hidden ${
                          selectedCardObj[state.trait] >= 95
                            ? 'ring-2 ring-[#E8A838] shadow-[0_0_28px_rgba(232,168,56,0.5)]'
                            : 'ring-2 ring-[#32E6C5] shadow-[0_0_24px_rgba(50,230,197,0.35)]'
                        }`}
                      >
                        <GodArt card={selectedCardObj} activeTrait={state.trait} />
                        {selectedCardObj[state.trait] >= 95 && !reducedMotion && (
                          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
                            <div className="titan-holo-foil absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                          </div>
                        )}
                        {/* Hero Stat Pill on Altar */}
                        <div
                          className={`absolute top-1.5 right-1.5 px-2.5 py-0.5 rounded-lg border ${traitTheme.badgeBg} ${traitTheme.badgeBorder} ${traitTheme.textClass} text-base font-black tabular-nums shadow-lg`}
                        >
                          {traitTheme.icon} {selectedCardObj[state.trait]}
                        </div>
                        {selectedRelicObj && (
                          <div className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full bg-[#0D1110]/90 border border-[#E8A838] text-[10px] font-black text-[#E8A838] shadow-lg">
                            ✦ {getRelicTileTag(selectedRelicObj.id, state.trait)}
                          </div>
                        )}
                      </motion.div>
                    ) : (
                      <div className="w-full h-full rounded-xl border-2 border-dashed border-[#32E6C5]/35 bg-[#141918]/45 flex flex-col items-center justify-center p-3 text-center gap-1">
                        <Swords className="w-5 h-5 text-[#32E6C5]/50" aria-hidden="true" />
                        <span className="text-[11px] font-black uppercase tracking-wider text-[#8C9895]">
                          Pick Card
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* CENTER VS + IMPACT SHOCKWAVE + KO! + PHOTO FINISH! */}
                <div className="flex flex-col items-center gap-1.5 relative">
                  {!reducedMotion && clashPhase === 'clash' && clashBeat === 'impact' && (
                    <motion.div
                      key={`shock-${res?.round}`}
                      initial={{ scale: 0.35, opacity: 0.95 }}
                      animate={{ scale: 2.9, opacity: 0 }}
                      transition={{ duration: 0.48, ease: 'easeOut' }}
                      className="pointer-events-none absolute inset-0 m-auto w-16 h-16 rounded-full border-4 border-[#E8A838] shadow-[0_0_26px_#32E6C5]"
                    />
                  )}

                  {showOutcomeImpact && res && res.winner !== 'draw' && (
                    <motion.div
                      key={`ko-${res.round}`}
                      initial={reducedMotion ? false : { scale: 1.8, rotate: -14, opacity: 0 }}
                      animate={{ scale: 1, rotate: -6, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 480, damping: 16 }}
                      className="z-30 px-3 py-0.5 rounded-lg bg-gradient-to-r from-[#F26457] to-[#E8A838] text-[#0D1110] font-grotesk font-black text-sm tracking-wider shadow-[0_6px_24px_rgba(242,100,87,0.75)] border-2 border-white/60"
                    >
                      KO!
                    </motion.div>
                  )}

                  {isPhotoFinish && (
                    <motion.div
                      key={`pf-${res?.round}`}
                      initial={reducedMotion ? false : { scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 0.08, type: 'spring', stiffness: 420, damping: 20 }}
                      className="z-30 px-2 py-0.5 rounded-full bg-[#0D1110] border border-[#32E6C5] text-[9px] font-black uppercase tracking-wider text-[#32E6C5] shadow-[0_0_16px_rgba(50,230,197,0.5)] whitespace-nowrap"
                    >
                      PHOTO FINISH!
                    </motion.div>
                  )}

                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#141918] border-2 border-[#E8A838] flex items-center justify-center font-grotesk font-black text-sm sm:text-base text-[#E8A838] shadow-[0_0_20px_rgba(232,168,56,0.3)]">
                    VS
                  </div>

                  {res?.originalTrait &&
                    res.originalTrait !== res.trait &&
                    clashPhase !== 'flip' && (
                      <span className="px-2 py-0.5 rounded-full bg-[#241C0E] border border-[#E8A838] text-[9px] font-black text-[#E8A838] whitespace-nowrap">
                        {res.originalTrait.toUpperCase()}→{res.trait.toUpperCase()}
                      </span>
                    )}
                </div>

                {/* RIGHT ALTAR: OPPONENT */}
                <div className="flex flex-col items-center gap-1.5">
                  <div className="flex items-center gap-1.5 h-4">
                    <span className="text-[10px] font-black uppercase tracking-[0.16em] text-[#E8A838]">
                      {opponentName}
                    </span>
                    {!res && state.oppLocked && (
                      <span className="px-1.5 py-0.2 rounded-full bg-[#241C0E] border border-[#E8A838] text-[8px] font-black text-[#E8A838]">
                        READY!
                      </span>
                    )}
                  </div>

                  <div className="relative w-32 sm:w-44 aspect-[2/3] perspective-800">
                    {!reducedMotion && res && oppCardIsTitan && clashPhase === 'flip' && (
                      <motion.div
                        initial={{ scale: 0.7, opacity: 0.9 }}
                        animate={{ scale: 1.5, opacity: 0 }}
                        transition={{ duration: 0.65 }}
                        className="pointer-events-none absolute -inset-3 rounded-2xl blur-md z-0"
                        style={{
                          background:
                            'radial-gradient(circle, rgba(232,168,56,0.75) 0%, transparent 70%)',
                        }}
                      />
                    )}

                    {isOutplayed && res?.winner === oppRole && (
                      <motion.div
                        initial={reducedMotion ? false : { scale: 1.8, rotate: 14, opacity: 0 }}
                        animate={{ scale: 1, rotate: 6, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 480, damping: 18 }}
                        className="pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 z-30 px-2.5 py-0.5 rounded-md bg-gradient-to-r from-[#E8A838] to-[#FDE047] text-[#0D1110] font-grotesk font-black text-[11px] tracking-wider uppercase shadow-[0_6px_22px_rgba(232,168,56,0.75)] border-2 border-[#0D1110] whitespace-nowrap"
                      >
                        ✦ OUTPLAYED!
                      </motion.div>
                    )}

                    {res ? (
                      <motion.div
                        key={`res-opp-${res.round}`}
                        initial={reducedMotion ? false : { rotateY: 180 }}
                        animate={{
                          rotateY: 0,
                          ...getPedestalMotion(oppRole),
                        }}
                        transition={
                          clashPhase === 'flip'
                            ? { duration: 0.55, ease: [0.22, 1, 0.36, 1] }
                            : SPRING_CARD
                        }
                        className={`relative w-full h-full rounded-xl preserve-3d ${
                          oppCardIsTitan
                            ? 'ring-2 ring-[#E8A838] shadow-[0_0_28px_rgba(232,168,56,0.55)]'
                            : clashPhase === 'clash' &&
                                clashBeat === 'impact' &&
                                res.winner === oppRole
                              ? 'ring-2 ring-[#E8A838] shadow-[0_0_32px_rgba(232,168,56,0.55)]'
                              : ''
                        }`}
                      >
                        <div className="relative w-full h-full backface-hidden rounded-xl overflow-hidden">
                          <GodArt card={res.cards[oppRole]} activeTrait={displayTrait} />

                          {oppCardIsTitan && !reducedMotion && (
                            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
                              <div className="titan-holo-foil absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                            </div>
                          )}

                          {(clashPhase === 'calc' || clashPhase === 'clash') && (
                            <div className="pointer-events-none absolute inset-x-1.5 bottom-1.5 z-20 flex flex-col items-center gap-1">
                              <div className="flex flex-wrap items-center justify-center gap-1">
                                <motion.span
                                  initial={{ scale: 0.7, opacity: 0 }}
                                  animate={{ scale: 1, opacity: 1 }}
                                  className="px-2 py-0.5 rounded-full bg-[#0D1110]/90 border border-white/25 text-xs font-black text-[#F3F6F5] tabular-nums shadow"
                                >
                                  {oppBase}
                                </motion.span>
                                {(clashPhase !== 'calc' || calcStep >= 1) && oppClassBonus > 0 && (
                                  <motion.span
                                    initial={reducedMotion ? false : { scale: 0.6, opacity: 0, y: 4 }}
                                    animate={{ scale: 1, opacity: 1, y: 0 }}
                                    className="px-2 py-0.5 rounded-full bg-[#241C0E]/95 border border-[#E8A838] text-[10px] font-black text-[#E8A838] tabular-nums shadow"
                                  >
                                    +{oppClassBonus} CLASS
                                  </motion.span>
                                )}
                                {(clashPhase !== 'calc' || calcStep >= 2) && oppRelicMod !== 0 && (
                                  <motion.span
                                    initial={reducedMotion ? false : { scale: 0.6, opacity: 0, y: 4 }}
                                    animate={{ scale: 1, opacity: 1, y: 0 }}
                                    className={`px-2 py-0.5 rounded-full border text-[10px] font-black tabular-nums shadow ${
                                      oppRelicMod > 0
                                        ? 'bg-[#241C0E]/95 border-[#E8A838] text-[#E8A838]'
                                        : 'bg-[#251312]/95 border-[#F26457] text-[#F26457]'
                                    }`}
                                  >
                                    {oppRelicMod > 0 ? `+${oppRelicMod} RELIC` : `${oppRelicMod}`}
                                  </motion.span>
                                )}
                              </div>

                              {(clashPhase === 'clash' || (clashPhase === 'calc' && calcStep >= 3)) && (
                                <motion.div
                                  key={`pop-opp-${res.round}`}
                                  initial={reducedMotion ? false : { scale: 1.45, opacity: 0.5 }}
                                  animate={{ scale: 1, opacity: 1 }}
                                  transition={{ type: 'spring', stiffness: 460, damping: 18 }}
                                  className="px-3.5 py-0.5 rounded-xl bg-[#0D1110]/95 border-2 border-[#E8A838] text-2xl sm:text-3xl font-grotesk font-black text-[#E8A838] shadow-[0_0_24px_rgba(232,168,56,0.6)]"
                                >
                                  <AnimatedPowerNumber
                                    from={oppBase}
                                    to={res.finals[oppRole]}
                                    animateToFinal={true}
                                    reducedMotion={reducedMotion}
                                  />
                                </motion.div>
                              )}
                            </div>
                          )}
                        </div>

                        {!reducedMotion && (
                          <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-xl">
                            <CardBack variant="amber" />
                          </div>
                        )}
                      </motion.div>
                    ) : state.oppLocked ? (
                      <motion.div
                        initial={reducedMotion ? false : { y: -28, opacity: 0.4, scale: 0.88 }}
                        animate={{ y: 0, opacity: 1, scale: 1 }}
                        transition={SPRING_CARD}
                        className="w-full h-full rounded-xl"
                      >
                        <CardBack variant="amber" />
                      </motion.div>
                    ) : (
                      <div className="w-full h-full rounded-xl border-2 border-dashed border-[#E8A838]/30 bg-[#141918]/45 flex flex-col items-center justify-center p-3 text-center">
                        <span className="text-[11px] font-black uppercase tracking-wider text-[#8C9895]">
                          Choosing…
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* PHASE 2: ANIME / FIGHTING-GAME RELIC CUT-IN STRIP */}
                <AnimatePresence>
                  {res && clashPhase === 'relic' && (yourRelicUsed || oppRelicUsed) && (
                    <motion.div
                      initial={reducedMotion ? false : { x: -40, scale: 0.88, opacity: 0 }}
                      animate={{ x: 0, scale: 1, opacity: 1 }}
                      exit={reducedMotion ? { opacity: 0 } : { x: 40, scale: 0.92, opacity: 0 }}
                      transition={SPRING_CARD}
                      className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-30 px-1"
                    >
                      <div className="flex flex-col gap-2">
                        {yourRelicUsed &&
                          (() => {
                            const cut = getRelicCutIn(
                              yourRelicUsed.id,
                              yourRole,
                              res,
                              yourRole,
                              opponentName
                            );
                            return (
                              <div className="-skew-x-6 rounded-xl bg-gradient-to-r from-[#0D1110]/95 via-[#102320]/95 to-[#0D1110]/95 border-y-2 border-x border-[#32E6C5] px-4 py-2.5 shadow-[0_0_36px_rgba(50,230,197,0.45)] flex items-center justify-center gap-3">
                                <div className="w-10 shrink-0 skew-x-6">
                                  <RelicArt relic={yourRelicUsed} />
                                </div>
                                <div className="skew-x-6 text-center sm:text-left">
                                  <div
                                    className={`font-grotesk text-lg sm:text-2xl font-black tracking-tight uppercase ${
                                      cut.blocked ? 'text-[#F26457]' : 'text-[#32E6C5]'
                                    }`}
                                  >
                                    {cut.stamp}
                                  </div>
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#F3F6F5]/75">
                                    {cut.sub}
                                  </div>
                                </div>
                              </div>
                            );
                          })()}

                        {oppRelicUsed &&
                          (() => {
                            const cut = getRelicCutIn(
                              oppRelicUsed.id,
                              oppRole,
                              res,
                              yourRole,
                              opponentName
                            );
                            return (
                              <div className="-skew-x-6 rounded-xl bg-gradient-to-r from-[#0D1110]/95 via-[#241C0E]/95 to-[#0D1110]/95 border-y-2 border-x border-[#E8A838] px-4 py-2.5 shadow-[0_0_36px_rgba(232,168,56,0.45)] flex items-center justify-center gap-3">
                                <div className="w-10 shrink-0 skew-x-6">
                                  <RelicArt relic={oppRelicUsed} />
                                </div>
                                <div className="skew-x-6 text-center sm:text-left">
                                  <div
                                    className={`font-grotesk text-lg sm:text-2xl font-black tracking-tight uppercase ${
                                      cut.blocked ? 'text-[#F26457]' : 'text-[#E8A838]'
                                    }`}
                                  >
                                    {cut.stamp}
                                  </div>
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#F3F6F5]/75">
                                    {cut.sub}
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Outcome Pop Banner OR Skip / Replay Controls */}
              <div className="min-h-[34px] flex flex-wrap items-center justify-center gap-2">
                {showOutcomeImpact && res && (
                  <motion.div
                    initial={reducedMotion ? false : { y: 8, scale: 0.9, opacity: 0 }}
                    animate={{ y: 0, scale: 1, opacity: 1 }}
                    transition={SPRING_CARD}
                    className={`inline-flex items-center gap-1.5 px-4 py-1 rounded-full border text-xs font-black tracking-wide shadow-lg ${
                      res.winner === yourRole
                        ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                        : res.winner === 'draw'
                          ? 'bg-[#241C0E] border-[#E8A838] text-[#E8A838]'
                          : 'bg-[#251312] border-[#F26457] text-[#F26457]'
                    }`}
                  >
                    {res.winner !== 'draw' && <Trophy className="w-3.5 h-3.5 shrink-0" />}
                    <span>{outcomeBannerText}</span>
                  </motion.div>
                )}

                {clashPhase !== 'idle' && (
                  <button
                    type="button"
                    onClick={handleSkipAnimation}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#141918] hover:bg-[#1E2624] border border-[#252D2B] text-[11px] font-bold text-[#8C9895] hover:text-[#F3F6F5] cursor-pointer"
                  >
                    <FastForward className="w-3 h-3" aria-hidden="true" />
                    Skip
                  </button>
                )}

                {clashPhase === 'idle' && state.lastResolution && (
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

              {/* Primary LOCK-IN Action Button */}
              <motion.button
                type="button"
                whileHover={
                  selectedCardObj && !state.myLocked && !state.winner && !reducedMotion
                    ? { scale: 1.04 }
                    : undefined
                }
                whileTap={
                  selectedCardObj && !state.myLocked && !state.winner && !reducedMotion
                    ? { scale: 0.95 }
                    : undefined
                }
                disabled={!selectedCardObj || state.myLocked || Boolean(state.winner)}
                onClick={handleClashSubmit}
                className="h-10 px-7 rounded-full bg-gradient-to-r from-[#32E6C5] to-[#E8A838] disabled:from-[#141918] disabled:to-[#141918] disabled:text-[#8C9895] disabled:border disabled:border-[#252D2B] text-[#0D1110] font-grotesk font-black text-xs sm:text-sm tracking-wider uppercase shadow-lg cursor-pointer disabled:cursor-default"
              >
                {state.myLocked
                  ? `LOCKED · WAITING FOR ${opponentName.toUpperCase()}…`
                  : selectedCardObj
                    ? `LOCK IN · ${selectedCardObj.name.toUpperCase()}${selectedRelicObj ? ` + ${getRelicTileTag(selectedRelicObj.id, state.trait)}` : ''}`
                    : `SELECT A DEITY (${traitTheme.label})`}
              </motion.button>
            </div>

            {/* BOTTOM OF TABLE: 1-Second Scannable Fanned Hand + Visual Relic Tiles */}
            <div className="pt-2 border-t border-white/10 flex flex-col lg:flex-row items-center lg:items-end justify-between gap-4">
              {/* Your 4-Card Fanned Hand with HUGE Hero Stat Badge & Titan Aura */}
              <div className="flex items-end justify-center pt-4 pb-1 px-2">
                {state.myHand.map((card, idx) => {
                  const isSelected = selectedCard === card.id;
                  const angle = FAN_ANGLES[idx] ?? 0;
                  const meta = CLASS_META[card.godClass];
                  const heroStat = card[state.trait];
                  const isTitan = heroStat >= 95;
                  const inactiveStats = ALL_TRAITS.filter((t) => t !== state.trait)
                    .map((t) => `${TRAIT_THEME[t].label} ${card[t]}`)
                    .join(' · ');

                  return (
                    <div key={card.id} className="flex flex-col items-center -ml-2.5 first:ml-0">
                      <motion.div
                        layoutId={!reducedMotion && !isSelected ? `hand-card-${card.id}` : undefined}
                        initial={reducedMotion ? false : { opacity: 0, y: 18 }}
                        animate={{
                          opacity: isSelected ? 0.25 : 1,
                          y: isSelected ? -6 : 0,
                          rotate: isSelected ? 0 : angle,
                        }}
                        whileHover={
                          !state.myLocked && !state.winner && !isSelected && !reducedMotion
                            ? {
                                y: -10,
                                scale: 1.04,
                                rotate: 0,
                                zIndex: 30,
                                boxShadow: `0 14px 32px -4px ${isTitan ? 'rgba(232,168,56,0.75)' : meta.glow}`,
                              }
                            : undefined
                        }
                        whileTap={
                          !state.myLocked && !state.winner && !reducedMotion
                            ? { scale: 0.97 }
                            : undefined
                        }
                        transition={SPRING_CARD}
                        onHoverStart={() => {
                          if (!state.myLocked && !state.winner && !isSelected) {
                            soundEngine.cardRustle();
                          }
                        }}
                        onClick={() => handleSelectHandCard(card.id)}
                        onDoubleClick={() => setInspectCard(card)}
                        className={`relative w-24 sm:w-28 origin-bottom rounded-xl cursor-pointer transition-shadow ${
                          isSelected
                            ? 'ring-2 ring-[#32E6C5]'
                            : isTitan
                              ? 'ring-2 ring-[#E8A838] shadow-[0_0_20px_rgba(232,168,56,0.45)]'
                              : ''
                        }`}
                      >
                        <div className="relative rounded-xl overflow-hidden">
                          <GodArt card={card} activeTrait={state.trait} />
                          {isTitan && !reducedMotion && (
                            <div className="pointer-events-none absolute inset-0 overflow-hidden">
                              <div className="titan-holo-foil absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                            </div>
                          )}
                        </div>

                        {/* ★ TITAN Spark Tag */}
                        {isTitan && !isSelected && (
                          <span className="pointer-events-none absolute -top-2 left-1 px-1.5 py-0.2 rounded-full bg-gradient-to-r from-[#E8A838] to-[#FDE047] text-[#0D1110] text-[8px] font-black tracking-wider shadow-md">
                            ★ TITAN
                          </span>
                        )}

                        {/* HUGE Active-Trait Hero Stat Badge */}
                        {!isSelected && (
                          <div
                            className={`pointer-events-none absolute -top-2 -right-1.5 px-2 py-0.5 rounded-lg border-2 ${traitTheme.badgeBg} ${traitTheme.badgeBorder} ${traitTheme.textClass} text-base sm:text-lg font-black tabular-nums leading-none shadow-xl`}
                          >
                            {traitTheme.icon} {heroStat}
                          </div>
                        )}
                      </motion.div>

                      {/* Ultra-compact inactive stats row */}
                      <span className="mt-1 text-[8px] sm:text-[9px] font-semibold text-[#8C9895]/75 tabular-nums whitespace-nowrap">
                        {inactiveStats}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Glossy Relic Pouch + 2-Word Power Tags + 1-Line Hover Strip */}
              <div className="w-full lg:w-[410px] flex flex-col items-center lg:items-end gap-1.5">
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#E8A838]">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>RELICS ({state.myRelics.length})</span>
                </div>

                <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2">
                  {state.myRelics.length === 0 ? (
                    <span className="text-[11px] font-bold text-[#8C9895] py-2">
                      All Relics spent
                    </span>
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
                          whileHover={reducedMotion ? undefined : { y: -4, scale: 1.06 }}
                          whileTap={reducedMotion ? undefined : { scale: 0.94 }}
                          onMouseEnter={() => setHoveredRelic(rid)}
                          onMouseLeave={() => setHoveredRelic((cur) => (cur === rid ? null : cur))}
                          onFocus={() => setHoveredRelic(rid)}
                          onBlur={() => setHoveredRelic((cur) => (cur === rid ? null : cur))}
                          onClick={() => handleToggleRelic(rid)}
                          aria-pressed={active}
                          aria-label={`${relic.name}: ${relic.description}`}
                          className={`relative w-12 sm:w-14 rounded-xl overflow-hidden transition-all cursor-pointer disabled:opacity-45 ${
                            active
                              ? 'ring-2 ring-[#32E6C5] shadow-[0_0_18px_rgba(50,230,197,0.55)] -translate-y-1'
                              : 'ring-1 ring-[#E8A838]/40 hover:ring-[#E8A838]'
                          }`}
                        >
                          <RelicArt relic={relic} />
                          <span className="absolute inset-x-0 bottom-0 bg-[#0D1110]/90 py-0.5 text-center text-[8px] font-black tracking-tight text-[#E8A838]">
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

                {/* Crisp 1-line Hover/Equipped Strip */}
                <div className="w-full h-7 rounded-lg bg-[#141918]/80 border border-[#252D2B] px-2.5 flex items-center truncate text-[11px]">
                  {hoveredRelicObj ? (
                    <span className="truncate">
                      <strong className="text-[#E8A838] mr-1.5">{hoveredRelicObj.name}</strong>
                      <span className="text-[#F3F6F5]/85">{hoveredRelicObj.description}</span>
                    </span>
                  ) : (
                    <span className="text-[#8C9895]/75 text-[10px] font-semibold">
                      Hover a relic to inspect · Click to equip
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Review Banner */}
        {state.winner && reviewingBoard && (
          <div className="relative z-20 mt-3 flex justify-center">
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
