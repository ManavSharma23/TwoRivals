import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  DraftState,
  GAME_METADATA,
  GameId,
  MatchFormat,
  PlayerRole,
  SeriesScores,
} from '@tworivals/shared';
import { draftAudio } from '../lib/draftAudio';
import { pickBotBanter } from '../lib/botBanter';
import { sound } from '../lib/sound';
import { soundEngine } from '../lib/soundEngine';
import { GameSvgIcon } from './GameSvgIcon';

interface Props {
  draft: DraftState;
  yourRole: PlayerRole;
  opponentName: string;
  isBot?: boolean;
  seriesScores?: SeriesScores;
  onVoteFormat: (format: MatchFormat) => void;
  onDraftAction: (gameId: GameId) => void;
  onDraftControl?: (
    action: 'toggle_pause' | 'auto_finish' | 'start_series' | 'reroll_pool'
  ) => void;
  onLeave?: () => void;
  skipCoinIntro?: boolean;
}

interface ShardItem {
  id: string;
  dx: number;
  dy: number;
  rot: number;
  w: number;
  h: number;
}

interface ShardBurst {
  key: string;
  gameId: GameId;
  color: string;
  shards: ShardItem[];
}

const MODE_SUBTITLE: Record<GameId, string> = {
  chess: '2+1 Blitz',
  connect_4: 'Classic',
  mini_battleship: '6×6 Naval',
  wordle_race: '5-Letter',
  gods_trump_clash: 'Card Duel',
  tic_tac_toe: 'Infinity',
  matching_fruit: 'Speed',
  dots_and_boxes: '5×5 Grid',
  rps: 'Bo3 Clash',
  greed_dice: 'First to 50',
};

const FORMAT_DETAILS: Record<MatchFormat, { label: string; desc: string }> = {
  bo1: { label: 'Best of 1', desc: '6 bans · 1 decider' },
  bo3: { label: 'Best of 3', desc: '2B · 2P · 2B · 1 decider' },
  bo5: { label: 'Best of 5', desc: '2B · 4P · 1 decider' },
};

const SPRING_SNAPPY = { type: 'spring' as const, stiffness: 320, damping: 28 };
const TURN_TOTAL_SEC = 20;
const RING_CIRCUMFERENCE = 113.1;

function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function makeShards(gameId: GameId, color: string): ShardBurst {
  const shards: ShardItem[] = Array.from({ length: 14 }, (_, i) => {
    const angle = (i / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
    const dist = 50 + Math.random() * 60;
    return {
      id: `${i}`,
      dx: Math.round(Math.cos(angle) * dist),
      dy: Math.round(Math.sin(angle) * dist),
      rot: Math.round((angle * 180) / Math.PI),
      w: Math.round(9 + Math.random() * 8),
      h: Math.round(2 + Math.random() * 2),
    };
  });
  return { key: `${gameId}-${Date.now()}-${Math.random()}`, gameId, color, shards };
}

export function DraftBoard({
  draft,
  yourRole,
  opponentName,
  isBot = false,
  seriesScores = { A: 0, B: 0 },
  onVoteFormat,
  onDraftAction,
  onDraftControl,
  onLeave,
  skipCoinIntro = false,
}: Props) {
  const [reducedMotion, setReducedMotion] = useState<boolean>(getPrefersReducedMotion);
  const [visualDraft, setVisualDraft] = useState<DraftState>(draft);
  const [exactSecLeft, setExactSecLeft] = useState<number>(TURN_TOTAL_SEC);
  const [secondsLeft, setSecondsLeft] = useState<number>(TURN_TOTAL_SEC);
  const [previewGameId, setPreviewGameId] = useState<GameId | null>(null);
  const [muted, setMuted] = useState(sound.muted);
  const [showCoinIntro, setShowCoinIntro] = useState(
    () =>
      !skipCoinIntro &&
      draft.phase === 'veto' &&
      draft.currentStepIndex === 0 &&
      draft.steps.every((s) => !s.gameId)
  );
  const [coinLanded, setCoinLanded] = useState(false);

  // Bot decelerating scan state
  const [botScanGameId, setBotScanGameId] = useState<GameId | null>(null);
  const [botLockedGameId, setBotLockedGameId] = useState<GameId | null>(null);

  // Animation states
  const [recentBanId, setRecentBanId] = useState<GameId | null>(null);
  const [recentPickId, setRecentPickId] = useState<GameId | null>(null);
  const [recentSlotNum, setRecentSlotNum] = useState<number | null>(null);
  const [shardBursts, setShardBursts] = useState<ShardBurst[]>([]);
  const [redFlash, setRedFlash] = useState(false);
  const [panelShake, setPanelShake] = useState(false);
  const [rerollPhase, setRerollPhase] = useState<'idle' | 'exiting'>('idle');
  const [dealEpoch, setDealEpoch] = useState(0);

  const [autoLaunchSec, setAutoLaunchSec] = useState<number | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [botBanter, setBotBanter] = useState<string | null>(null);

  const prevVisualCompletedRef = useRef<number>(0);
  const prevVisualPhaseRef = useRef(visualDraft.phase);
  const prevPoolKeyRef = useRef(draft.pool.join(','));
  const coinPlayedRef = useRef(false);
  const banterTimerRef = useRef<number | null>(null);
  const autoFinishSnapRef = useRef(false);

  // Ref for pause-aware bot scan progression
  const botScanRef = useRef<{
    active: boolean;
    stepIdx: number;
    hopIdx: number;
    hops: GameId[];
    target: GameId;
    phase: 'scanning' | 'locked';
    nextDraft: DraftState;
    timerId: number | null;
  } | null>(null);

  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const yourScore = seriesScores[yourRole] ?? 0;
  const oppScore = seriesScores[oppRole] ?? 0;
  const formatLabel = (visualDraft.format ?? 'bo3').toUpperCase();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  const clearBotScan = useCallback(() => {
    if (botScanRef.current?.timerId != null) {
      window.clearTimeout(botScanRef.current.timerId);
    }
    botScanRef.current = null;
    setBotScanGameId(null);
    setBotLockedGameId(null);
  }, []);

  const runBotScanLoop = useCallback(
    (paused: boolean) => {
      const scan = botScanRef.current;
      if (!scan || !scan.active) return;

      if (scan.timerId != null) {
        window.clearTimeout(scan.timerId);
        scan.timerId = null;
      }

      if (paused) return;

      if (scan.phase === 'locked') {
        setBotScanGameId(null);
        setBotLockedGameId(scan.target);
        scan.timerId = window.setTimeout(() => {
          const cur = botScanRef.current;
          if (!cur || !cur.active) return;
          const committed = cur.nextDraft;
          clearBotScan();
          setVisualDraft(committed);
        }, 650);
        return;
      }

      const advanceHop = () => {
        const cur = botScanRef.current;
        if (!cur || !cur.active) return;
        const hopGame = cur.hops[cur.hopIdx];
        setBotScanGameId(hopGame);
        draftAudio.botScanBlip();

        const isLastHop = cur.hopIdx >= cur.hops.length - 1;
        if (isLastHop) {
          cur.phase = 'locked';
          cur.timerId = window.setTimeout(() => {
            setBotScanGameId(null);
            setBotLockedGameId(cur.target);
            cur.timerId = window.setTimeout(() => {
              const latest = botScanRef.current;
              if (!latest || !latest.active) return;
              const committed = latest.nextDraft;
              clearBotScan();
              setVisualDraft(committed);
            }, 650);
          }, 160);
        } else {
          const delay = Math.round(95 * Math.pow(1.13, cur.hopIdx));
          cur.hopIdx += 1;
          cur.timerId = window.setTimeout(advanceHop, delay);
        }
      };

      advanceHop();
    },
    [clearBotScan]
  );

  // Sync incoming server `draft` -> `visualDraft` (buffering single AtlasBot turns for decelerating scan)
  useEffect(() => {
    const incomingCompleted = draft.steps.filter((s) => Boolean(s.gameId)).length;
    const currentCompleted = visualDraft.steps.filter((s) => Boolean(s.gameId)).length;
    const poolChanged = draft.pool.join(',') !== visualDraft.pool.join(',');

    // Always sync pause/deadline immediately if a bot scan is running
    if (botScanRef.current?.active) {
      botScanRef.current.nextDraft = draft;
      if (draft.paused !== visualDraft.paused) {
        setVisualDraft((prev) => ({
          ...prev,
          paused: draft.paused,
          deadlineMs: draft.deadlineMs,
        }));
        runBotScanLoop(Boolean(draft.paused));
      }
      if (autoFinishSnapRef.current || poolChanged || reducedMotion) {
        autoFinishSnapRef.current = false;
        clearBotScan();
        setVisualDraft(draft);
      }
      return;
    }

    if (
      autoFinishSnapRef.current ||
      !isBot ||
      reducedMotion ||
      poolChanged ||
      draft.phase === 'format_vote' ||
      incomingCompleted - currentCompleted !== 1
    ) {
      autoFinishSnapRef.current = false;
      setVisualDraft(draft);
      return;
    }

    const newlyDone = draft.steps[currentCompleted];
    if (newlyDone?.actor === oppRole && newlyDone.gameId) {
      const usedSet = new Set(
        visualDraft.steps.map((s) => s.gameId).filter(Boolean) as GameId[]
      );
      const avail = visualDraft.pool.filter((g) => !usedSet.has(g));
      const target = newlyDone.gameId;

      if (avail.length <= 1) {
        setVisualDraft(draft);
        return;
      }

      const stepsTotal = 13 + Math.floor(Math.random() * 6); // 13..18 steps
      const hops: GameId[] = [];
      let prevGame: GameId | null = null;
      for (let i = 0; i < stepsTotal - 1; i++) {
        const candidates = avail.filter((g) => g !== prevGame);
        const pick = candidates[Math.floor(Math.random() * candidates.length)] ?? avail[0];
        hops.push(pick);
        prevGame = pick;
      }
      hops.push(target);

      botScanRef.current = {
        active: true,
        stepIdx: currentCompleted,
        hopIdx: 0,
        hops,
        target,
        phase: 'scanning',
        nextDraft: draft,
        timerId: null,
      };
      runBotScanLoop(Boolean(draft.paused));
      return;
    }

    setVisualDraft(draft);
  }, [
    draft,
    visualDraft,
    isBot,
    oppRole,
    reducedMotion,
    clearBotScan,
    runBotScanLoop,
  ]);

  useEffect(() => {
    return () => clearBotScan();
  }, [clearBotScan]);

  // Coin toss intro choreography (online matches)
  useEffect(() => {
    if (!showCoinIntro) return;
    if (!coinPlayedRef.current) {
      coinPlayedRef.current = true;
      draftAudio.coinSpin();
      visualDraft.pool.forEach((_, idx) => {
        window.setTimeout(() => draftAudio.cardDealTick(idx), 650 + idx * 45);
      });
    }
    const landTimer = window.setTimeout(() => {
      setCoinLanded(true);
      draftAudio.coinLand();
    }, 640);
    const doneTimer = window.setTimeout(() => {
      setShowCoinIntro(false);
    }, 1150);
    return () => {
      window.clearTimeout(landTimer);
      window.clearTimeout(doneTimer);
    };
  }, [showCoinIntro, visualDraft.pool]);

  // Smooth SVG Countdown Ring + 900Hz urgent ticks <= 5s
  useEffect(() => {
    if (visualDraft.paused || visualDraft.phase === 'complete') return;
    const update = () => {
      const rawSec = Math.max(0, (visualDraft.deadlineMs - Date.now()) / 1000);
      const ceilSec = Math.ceil(rawSec);
      setExactSecLeft(Math.min(TURN_TOTAL_SEC, rawSec));
      setSecondsLeft((prev) => {
        if (
          ceilSec !== prev &&
          ceilSec > 0 &&
          ceilSec <= 5 &&
          visualDraft.phase === 'veto' &&
          visualDraft.turnActor === yourRole
        ) {
          draftAudio.countdownTick(true);
        }
        return ceilSec;
      });
    };
    update();
    const id = window.setInterval(update, 80);
    return () => window.clearInterval(id);
  }, [
    visualDraft.deadlineMs,
    visualDraft.paused,
    visualDraft.phase,
    visualDraft.turnActor,
    yourRole,
  ]);

  // Clear preview when step or pool changes
  useEffect(() => {
    setPreviewGameId(null);
  }, [visualDraft.currentStepIndex, visualDraft.pool]);

  // Detect newly committed Ban / Pick / Decider -> Shards, Slashes, Stamps, Shake, Flash, Roadmap Slot, SFX
  useEffect(() => {
    const completed = visualDraft.steps.filter((s) => Boolean(s.gameId));
    if (completed.length > prevVisualCompletedRef.current) {
      const latest = completed[completed.length - 1];
      if (latest?.gameId) {
        const gameId = latest.gameId;
        const gameName = GAME_METADATA[gameId]?.name ?? gameId;

        if (latest.action === 'ban') {
          setRecentBanId(gameId);
          draftAudio.banLock();

          if (!reducedMotion) {
            setRedFlash(true);
            setPanelShake(true);
            const burst = makeShards(gameId, '#FF4757');
            setShardBursts((prev) => [...prev, burst]);
            window.setTimeout(() => setRedFlash(false), 550);
            window.setTimeout(() => setPanelShake(false), 380);
            window.setTimeout(() => {
              setShardBursts((prev) => prev.filter((b) => b.key !== burst.key));
            }, 720);
          }
          window.setTimeout(() => setRecentBanId(null), 900);
        } else {
          setRecentPickId(gameId);
          draftAudio.pickLock();
          const pickColor = latest.actor === yourRole ? '#2EE6C5' : '#F6B02C';
          const pickNumber = completed.filter((s) => s.action === 'pick').length;
          setRecentSlotNum(pickNumber);

          if (!reducedMotion) {
            const burst = makeShards(gameId, pickColor);
            setShardBursts((prev) => [...prev, burst]);
            window.setTimeout(() => {
              setShardBursts((prev) => prev.filter((b) => b.key !== burst.key));
            }, 720);
          }
          window.setTimeout(() => setRecentPickId(null), 920);
          window.setTimeout(() => setRecentSlotNum(null), 750);
        }

        if (isBot) {
          const trigger =
            latest.actor === yourRole
              ? latest.action === 'ban'
                ? 'draft_ban_you'
                : 'draft_pick_you'
              : latest.action === 'ban'
                ? 'draft_ban_bot'
                : 'draft_pick_bot';
          const line = pickBotBanter(trigger, { gameName });
          if (line) {
            if (banterTimerRef.current) window.clearTimeout(banterTimerRef.current);
            setBotBanter(line);
            soundEngine.banterPing();
            banterTimerRef.current = window.setTimeout(() => setBotBanter(null), 3200);
          }
        }
      }
    }
    prevVisualCompletedRef.current = completed.length;

    if (prevVisualPhaseRef.current !== 'complete' && visualDraft.phase === 'complete') {
      draftAudio.deciderLock();
      const totalGames =
        visualDraft.format === 'bo1' ? 1 : visualDraft.format === 'bo5' ? 5 : 3;
      setRecentSlotNum(totalGames);
      window.setTimeout(() => setRecentSlotNum(null), 800);
    }
    prevVisualPhaseRef.current = visualDraft.phase;
  }, [visualDraft.steps, visualDraft.phase, visualDraft.format, isBot, yourRole, reducedMotion]);

  // Card deal flutter when pool changes (reroll)
  useEffect(() => {
    const key = visualDraft.pool.join(',');
    if (key !== prevPoolKeyRef.current) {
      prevPoolKeyRef.current = key;
      setDealEpoch((e) => e + 1);
      visualDraft.pool.forEach((_, idx) => {
        window.setTimeout(() => draftAudio.cardDealTick(idx), idx * 55);
      });
    }
  }, [visualDraft.pool]);

  const currentStep =
    visualDraft.phase === 'veto' && visualDraft.currentStepIndex < visualDraft.steps.length
      ? visualDraft.steps[visualDraft.currentStepIndex]
      : null;
  const isYourTurn = visualDraft.phase === 'veto' && visualDraft.turnActor === yourRole;
  const isBotTurn = visualDraft.phase === 'veto' && visualDraft.turnActor === oppRole;

  // Dynamic data-tone: "ban" | "you" | "bot" | "fin"
  const activeTone: 'ban' | 'you' | 'bot' | 'fin' = useMemo(() => {
    if (visualDraft.phase === 'complete') return 'fin';
    if (visualDraft.turnActor === oppRole) return 'bot';
    if (currentStep?.action === 'ban') return 'ban';
    return 'you';
  }, [visualDraft.phase, visualDraft.turnActor, oppRole, currentStep]);

  // Optional 3s auto-launch countdown when draft completes
  useEffect(() => {
    if (visualDraft.phase !== 'complete' || !onDraftControl) {
      setAutoLaunchSec(null);
      return;
    }
    setAutoLaunchSec(3);
  }, [visualDraft.phase, onDraftControl]);

  useEffect(() => {
    if (autoLaunchSec === null) return;
    if (autoLaunchSec <= 0) {
      onDraftControl?.('start_series');
      setAutoLaunchSec(null);
      return;
    }
    const id = window.setTimeout(() => {
      draftAudio.countdownTick(autoLaunchSec <= 1);
      setAutoLaunchSec((s) => (s === null ? null : s - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [autoLaunchSec, onDraftControl]);

  const handleReroll = useCallback(() => {
    if (
      !onDraftControl ||
      visualDraft.phase !== 'veto' ||
      visualDraft.currentStepIndex !== 0 ||
      visualDraft.rerolled ||
      visualDraft.paused ||
      rerollPhase === 'exiting'
    ) {
      return;
    }
    draftAudio.coinSpin();
    if (reducedMotion) {
      onDraftControl('reroll_pool');
      return;
    }
    setRerollPhase('exiting');
    window.setTimeout(() => {
      setRerollPhase('idle');
      onDraftControl('reroll_pool');
    }, 420);
  }, [
    onDraftControl,
    visualDraft.phase,
    visualDraft.currentStepIndex,
    visualDraft.rerolled,
    visualDraft.paused,
    rerollPhase,
    reducedMotion,
  ]);

  const handleLockSelection = useCallback(() => {
    if (!previewGameId || !isYourTurn || visualDraft.paused) return;
    const chosen = previewGameId;
    setPreviewGameId(null);
    onDraftAction(chosen);
  }, [previewGameId, isYourTurn, visualDraft.paused, onDraftAction]);

  // Keyboard shortcuts: 1-7 select card, Enter lock, P pause/resume, A auto-draft, R reroll
  useEffect(() => {
    if (visualDraft.phase === 'format_vote') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (confirmLeave) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key >= '1' && e.key <= '7') {
        if (!isYourTurn || visualDraft.paused || rerollPhase === 'exiting') return;
        const idx = Number(e.key) - 1;
        const gId = visualDraft.pool[idx];
        if (!gId) return;
        const alreadyUsed = visualDraft.steps.some((s) => s.gameId === gId);
        if (!alreadyUsed) {
          e.preventDefault();
          draftAudio.hoverSelect();
          setPreviewGameId(gId);
        }
        return;
      }

      if (e.key === 'Enter') {
        if (previewGameId && isYourTurn && !visualDraft.paused) {
          e.preventDefault();
          handleLockSelection();
        }
        return;
      }

      if (e.key === 'p' || e.key === 'P') {
        if (visualDraft.phase === 'veto' && onDraftControl) {
          e.preventDefault();
          onDraftControl('toggle_pause');
        }
        return;
      }

      if (e.key === 'a' || e.key === 'A') {
        if (visualDraft.phase !== 'complete' && onDraftControl) {
          e.preventDefault();
          autoFinishSnapRef.current = true;
          draftAudio.deciderLock();
          onDraftControl('auto_finish');
        }
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        if (
          visualDraft.phase === 'veto' &&
          visualDraft.currentStepIndex === 0 &&
          !visualDraft.rerolled &&
          !visualDraft.paused
        ) {
          e.preventDefault();
          handleReroll();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    confirmLeave,
    visualDraft.phase,
    visualDraft.paused,
    visualDraft.pool,
    visualDraft.steps,
    visualDraft.currentStepIndex,
    visualDraft.rerolled,
    isYourTurn,
    rerollPhase,
    previewGameId,
    handleLockSelection,
    onDraftControl,
    handleReroll,
  ]);

  const roadmapSlots = useMemo(() => {
    const format = visualDraft.format ?? 'bo3';
    const totalGames = format === 'bo1' ? 1 : format === 'bo5' ? 5 : 3;
    const pickSteps = visualDraft.steps
      .map((s, stepIdx) => ({ ...s, stepIdx }))
      .filter((s) => s.action === 'pick');

    const used = new Set(visualDraft.steps.map((s) => s.gameId).filter(Boolean) as GameId[]);
    const remaining = visualDraft.pool.filter((g) => !used.has(g));
    const deciderId =
      visualDraft.phase === 'complete' && remaining.length === 1
        ? remaining[0]
        : visualDraft.selectedGames[totalGames - 1];

    const slots: {
      gameNum: number;
      ownerLabel: string;
      ownerType: 'you' | 'bot' | 'decider';
      gameId?: GameId;
      isPreview?: boolean;
      isActiveTarget: boolean;
      statusText: string;
      stampText: string;
    }[] = [];

    for (let i = 0; i < totalGames - 1; i++) {
      const ps = pickSteps[i];
      const isYou = ps?.actor === yourRole;
      const isActiveTarget = Boolean(
        currentStep &&
          currentStep.action === 'pick' &&
          ps &&
          ps.stepIdx === visualDraft.currentStepIndex
      );
      const shownId = ps?.gameId ?? (isActiveTarget && previewGameId ? previewGameId : undefined);
      slots.push({
        gameNum: i + 1,
        ownerLabel: isYou ? 'YOUR PICK' : `${opponentName.toUpperCase()} PICK`,
        ownerType: isYou ? 'you' : 'bot',
        gameId: shownId,
        isPreview: Boolean(!ps?.gameId && isActiveTarget && previewGameId),
        isActiveTarget,
        statusText: ps?.gameId
          ? GAME_METADATA[ps.gameId].name
          : isActiveTarget
            ? isYou
              ? 'Select from pool...'
              : `${opponentName} scanning...`
            : `Next · ${isYou ? 'You' : opponentName}`,
        stampText: isYou ? 'YOU' : 'BOT',
      });
    }

    slots.push({
      gameNum: totalGames,
      ownerLabel: 'DECIDER',
      ownerType: 'decider',
      gameId: deciderId,
      isActiveTarget: visualDraft.phase === 'complete',
      statusText: deciderId ? GAME_METADATA[deciderId].name : 'Last remaining game',
      stampText: 'LAST',
    });

    return slots;
  }, [visualDraft, yourRole, opponentName, currentStep, previewGameId]);

  const completedLogEntries = useMemo(() => {
    const done = visualDraft.steps
      .map((s, idx) => ({ ...s, stepIndex: idx }))
      .filter((s): s is typeof s & { gameId: GameId } => Boolean(s.gameId));
    return done.reverse().slice(0, 4);
  }, [visualDraft.steps]);

  const toggleMute = () => {
    const next = !sound.muted;
    sound.muted = next;
    setMuted(next);
  };

  const timeFormatted = `0:${String(secondsLeft).padStart(2, '0')}`;
  const isUrgent =
    secondsLeft <= 5 && !visualDraft.paused && visualDraft.phase === 'veto' && isYourTurn;
  const ringOffset = RING_CIRCUMFERENCE * (1 - Math.min(1, exactSecLeft / TURN_TOTAL_SEC));

  // Online Random Matchmaking Format Vote
  if (visualDraft.phase === 'format_vote') {
    const yourVote = visualDraft.votes[yourRole];
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={SPRING_SNAPPY}
        className="w-full max-w-4xl mx-auto flex flex-col gap-5 font-tactical"
      >
        <div className="bg-[#141918] border border-[#252D2B] rounded-[20px] p-6 sm:p-8 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#102320] border border-[#246E61] font-mono-tech text-xs font-bold text-[#2EE6C5] uppercase tracking-wider mb-3">
            Series Format Vote · {timeFormatted}
          </div>
          <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-[#EAF3F1] mb-1">
            Vote Match Length
          </h2>
          <p className="text-xs text-[#8C9895] mb-6">
            Both players vote on the series format. Ties default to Best of 3.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl mx-auto">
            {(['bo1', 'bo3', 'bo5'] as MatchFormat[]).map((fmt) => {
              const info = FORMAT_DETAILS[fmt];
              const selected = yourVote === fmt;
              return (
                <motion.button
                  key={fmt}
                  type="button"
                  whileHover={{ y: -3, scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    draftAudio.pickLock();
                    onVoteFormat(fmt);
                  }}
                  className={`p-5 rounded-[14px] border text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#102320] border-[#2EE6C5] text-[#EAF3F1]'
                      : 'bg-[#101413] border-[#252D2B] text-[#EAF3F1] hover:border-[#2EE6C5]/60'
                  }`}
                >
                  <div className="font-display text-xl font-extrabold uppercase">{info.label}</div>
                  <div className="text-xs text-[#8C9895] mt-1">{info.desc}</div>
                  {selected && (
                    <div className="mt-3 inline-block px-2 py-0.5 rounded bg-[#2EE6C5] text-[#0B1210] font-mono-tech text-[10px] font-bold uppercase">
                      Locked
                    </div>
                  )}
                </motion.button>
              );
            })}
          </div>
        </div>
      </motion.div>
    );
  }

  const firstStepActor = visualDraft.steps[0]?.actor ?? 'A';
  const youGoFirst = firstStepActor === yourRole;

  const bannerConfig = (() => {
    if (visualDraft.phase === 'complete') {
      return {
        title: 'DRAFT LOCKED',
        sub: 'Series lineup ready to launch',
      };
    }
    if (visualDraft.paused) {
      return {
        title: 'DRAFT PAUSED',
        sub: 'Timers & bot scan frozen · Press P to resume',
      };
    }
    if (isYourTurn && currentStep) {
      if (currentStep.action === 'ban') {
        return {
          title: 'YOUR BAN',
          sub: 'Select 1 game to eliminate',
        };
      }
      const pickNum =
        visualDraft.steps
          .slice(0, visualDraft.currentStepIndex)
          .filter((s) => s.action === 'pick').length + 1;
      return {
        title: 'YOUR PICK',
        sub: `Lock in Game ${pickNum} for the series`,
      };
    }
    return {
      title: `${opponentName.toUpperCase()} TURN`,
      sub: currentStep?.action === 'ban' ? 'Scanning pool for ban' : 'Scanning pool for pick',
    };
  })();

  const bannerKey = `${visualDraft.phase}-${visualDraft.currentStepIndex}-${visualDraft.turnActor}-${Boolean(visualDraft.paused)}`;

  const handleTileClick = (gameId: GameId, available: boolean) => {
    if (!available || !isYourTurn || visualDraft.paused || rerollPhase === 'exiting') return;
    draftAudio.hoverSelect();
    setPreviewGameId(gameId);
  };

  const handleTileDoubleClick = (gameId: GameId, available: boolean) => {
    if (!available || !isYourTurn || visualDraft.paused || rerollPhase === 'exiting') return;
    setPreviewGameId(null);
    onDraftAction(gameId);
  };

  const handleCardPointerMove = (
    e: React.MouseEvent<HTMLButtonElement>,
    interactive: boolean
  ) => {
    if (!interactive || reducedMotion) return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const nx = (x / rect.width - 0.5) * 2;
    const ny = (y / rect.height - 0.5) * 2;
    el.style.setProperty('--mx', `${x}px`);
    el.style.setProperty('--my', `${y}px`);
    el.style.setProperty('--rx', `${(-ny * 4).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${(nx * 5).toFixed(2)}deg`);
  };

  const handleCardPointerLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    const el = e.currentTarget;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  };

  // Helper to compute which Game N pick number a gameId represents
  const pickOrderMap = new Map<GameId, number>();
  let pCounter = 0;
  for (const s of visualDraft.steps) {
    if (s.action === 'pick' && s.gameId) {
      pCounter += 1;
      pickOrderMap.set(s.gameId, pCounter);
    }
  }

  return (
    <div
      data-tone={activeTone}
      className="relative w-full max-w-[1100px] mx-auto flex flex-col gap-3.5 font-tactical select-none"
    >
      {/* 1. Ambient Tactical Fixed Background Layers */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        {/* Masked radial dot-grid (24px spacing) */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: 'radial-gradient(rgba(234, 243, 241, 0.08) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            maskImage: 'radial-gradient(ellipse at 50% 45%, black 35%, transparent 82%)',
            WebkitMaskImage: 'radial-gradient(ellipse at 50% 45%, black 35%, transparent 82%)',
          }}
        />
        {/* Two blurred ambient glow orbs (teal top-left 22s, amber bottom-right 26s) */}
        <div className="animate-orb-a absolute -top-28 -left-28 w-[520px] h-[520px] rounded-full bg-[#2EE6C5]/[0.09] blur-[120px]" />
        <div className="animate-orb-b absolute -bottom-32 -right-28 w-[560px] h-[560px] rounded-full bg-[#F6B02C]/[0.08] blur-[130px]" />
        {/* Diagonal light beam sweeping left-to-right every 14s */}
        <div className="animate-diag-beam absolute inset-y-0 left-0 w-72 bg-gradient-to-r from-transparent via-white to-transparent opacity-0" />
      </div>

      {/* Signature Ban Screen Flash */}
      {redFlash && !reducedMotion && (
        <div
          aria-hidden="true"
          className="animate-red-flash pointer-events-none fixed inset-0 z-50"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(255, 71, 87, 0.35), rgba(255, 71, 87, 0.12) 60%, transparent 90%)',
          }}
        />
      )}

      {/* Top Tactical Header */}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 pr-1">
            <span className="w-7 h-7 rounded-md bg-[#102320] border border-[#2EE6C5]/40 flex items-center justify-center text-[#2EE6C5]">
              <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
                <path
                  d="M6 14L14 6M14 6H9M14 6v5M4 9l2-2M11 16l2-2"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="font-display font-extrabold text-xl uppercase tracking-wider text-[#EAF3F1]">
              TwoRivals <span className="text-[#2EE6C5]">// Veto</span>
            </span>
          </div>

          <motion.div
            layoutId="draft-format-pill"
            transition={SPRING_SNAPPY}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#141918]/90 border border-[#252D2B] font-mono-tech text-[11px] font-bold text-[#EAF3F1]"
          >
            <span className="w-2 h-2 rounded-full bg-[#F6B02C]" />
            <span>{formatLabel} PROTOCOL</span>
          </motion.div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#141918]/90 border border-[#252D2B] font-mono-tech text-[11px] font-bold tabular-nums">
            <span className="text-[#2EE6C5]">YOU {yourScore}</span>
            <span className="text-[#252D2B]">|</span>
            <span className="text-[#F6B02C]">
              {oppScore} {opponentName.toUpperCase()}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onDraftControl && visualDraft.phase === 'veto' && (
            <button
              type="button"
              onClick={() => onDraftControl('toggle_pause')}
              className={`px-3 h-9 rounded-lg border font-mono-tech text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                visualDraft.paused
                  ? 'bg-[#2EE6C5] border-[#2EE6C5] text-[#0D1110]'
                  : 'bg-[#141918] border-[#252D2B] hover:border-[#2EE6C5]/60 text-[#EAF3F1]'
              }`}
            >
              {visualDraft.paused ? '▶ Resume [P]' : '❚❚ Pause [P]'}
            </button>
          )}

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="w-9 h-9 rounded-lg bg-[#141918] border border-[#252D2B] hover:border-[#3A4744] flex items-center justify-center text-[#EAF3F1] transition-colors cursor-pointer"
          >
            {muted ? '🔇' : '🔊'}
          </button>

          {onLeave && (
            <button
              type="button"
              onClick={() => setConfirmLeave(true)}
              className="px-3 h-9 rounded-lg bg-[#141918] border border-[#252D2B] hover:border-[#FF4757]/60 font-mono-tech text-[11px] font-bold uppercase text-[#F6B02C] hover:text-[#FF4757] transition-colors cursor-pointer"
            >
              Exit
            </button>
          )}
        </div>
      </header>

      {/* 7. Top Step Rail (Segmented BAN / PICK progress bar) */}
      <div className="relative z-10 grid grid-cols-6 gap-1.5">
        {visualDraft.steps.map((s, idx) => {
          const done = Boolean(s.gameId);
          const isCurrent =
            visualDraft.phase === 'veto' && idx === visualDraft.currentStepIndex;

          let barBg = 'rgba(255,255,255,0.06)';
          let barBorder = 'rgba(255,255,255,0.1)';
          let textColor = '#8C9895';

          if (done) {
            if (s.action === 'ban') {
              barBg = 'rgba(255, 71, 87, 0.22)';
              barBorder = '#FF4757';
              textColor = '#FF4757';
            } else if (s.actor === yourRole) {
              barBg = 'rgba(46, 230, 197, 0.22)';
              barBorder = '#2EE6C5';
              textColor = '#2EE6C5';
            } else {
              barBg = 'rgba(246, 176, 44, 0.22)';
              barBorder = '#F6B02C';
              textColor = '#F6B02C';
            }
          } else if (isCurrent) {
            barBg = 'rgba(var(--tone-rgb), 0.16)';
            barBorder = 'var(--tone)';
            textColor = 'var(--tone)';
          }

          return (
            <div
              key={idx}
              style={{ backgroundColor: barBg, borderColor: barBorder, color: textColor }}
              className={`h-7 rounded-md border px-2 flex items-center justify-between font-mono-tech text-[10px] font-bold uppercase tracking-wider transition-all ${
                isCurrent && !visualDraft.paused ? 'animate-pulse shadow-[0_0_14px_-4px_var(--tone)]' : ''
              }`}
            >
              <span>
                {s.action === 'ban' ? 'BAN' : 'PICK'} {idx + 1}
              </span>
              <span className="opacity-75 text-[9px]">
                {done ? (s.actor === yourRole ? 'YOU' : 'BOT') : isCurrent ? 'NOW' : '·'}
              </span>
            </div>
          );
        })}
      </div>

      {/* 2. Skewed Esports Turn Banner + SVG Countdown Ring */}
      <div className="relative z-10 flex justify-center">
        <div
          key={bannerKey}
          className="draft-skew-banner relative w-full max-w-2xl p-[1.5px] shadow-2xl"
          style={{ backgroundColor: 'var(--tone)' }}
        >
          <div
            className="draft-skew-banner relative px-7 py-2.5 flex items-center justify-between gap-4 overflow-hidden"
            style={{
              background:
                'linear-gradient(90deg, rgba(13,17,16,0.96) 0%, rgba(var(--tone-rgb), 0.16) 50%, rgba(13,17,16,0.96) 100%)',
            }}
          >
            {/* Skewed translucent sweep on turn swap */}
            <div
              aria-hidden="true"
              className="animate-banner-sweep pointer-events-none absolute inset-y-0 w-40 bg-gradient-to-r from-transparent via-white/25 to-transparent"
            />

            <div className="animate-banner-slide relative z-10 min-w-0">
              <div
                className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wider leading-none"
                style={{ color: 'var(--tone)' }}
              >
                {bannerConfig.title}
              </div>
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#EAF3F1]/80 mt-0.5">
                <span>{bannerConfig.sub}</span>
                {isBotTurn && !visualDraft.paused && (
                  <span className="inline-flex items-center gap-1 ml-1" aria-hidden="true">
                    <span
                      className="animate-ai-dot w-1.5 h-1.5 rounded-full bg-[#F6B02C]"
                      style={{ animationDelay: '0ms' }}
                    />
                    <span
                      className="animate-ai-dot w-1.5 h-1.5 rounded-full bg-[#F6B02C]"
                      style={{ animationDelay: '200ms' }}
                    />
                    <span
                      className="animate-ai-dot w-1.5 h-1.5 rounded-full bg-[#F6B02C]"
                      style={{ animationDelay: '400ms' }}
                    />
                  </span>
                )}
              </div>
            </div>

            {/* SVG Circular Countdown Ring (stroke-dasharray: 113.1) */}
            {visualDraft.phase === 'veto' && (
              <div
                className={`relative z-10 w-12 h-12 shrink-0 flex items-center justify-center ${
                  isUrgent ? 'animate-ring-urgent' : ''
                }`}
              >
                <svg
                  viewBox="0 0 44 44"
                  className={`w-12 h-12 ${
                    isBotTurn && !visualDraft.paused ? 'animate-ai-spin' : '-rotate-90'
                  }`}
                >
                  <circle
                    cx="22"
                    cy="22"
                    r="18"
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="3"
                  />
                  <circle
                    cx="22"
                    cy="22"
                    r="18"
                    fill="none"
                    stroke={isUrgent ? '#FF4757' : 'var(--tone)'}
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={
                      isBotTurn ? 78 : visualDraft.paused ? 0 : ringOffset
                    }
                    style={{ transition: isBotTurn ? undefined : 'stroke-dashoffset 90ms linear' }}
                  />
                </svg>
                <span
                  className={`absolute font-mono-tech text-xs font-extrabold tabular-nums ${
                    isUrgent ? 'text-[#FF4757]' : 'text-[#EAF3F1]'
                  }`}
                >
                  {visualDraft.paused ? '||' : isBotTurn ? 'AI' : secondsLeft}
                </span>
              </div>
            )}

            {visualDraft.phase === 'complete' && (
              <div className="relative z-10 px-3 py-1 rounded border border-[#EAF3F1]/60 bg-[#EAF3F1]/10 font-mono-tech text-xs font-extrabold text-[#EAF3F1]">
                READY
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main 2-Column Arena */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-start">
        {/* Left Panel: 7-Game Pool + Draft Log */}
        <section
          className={`relative bg-[#141918]/90 backdrop-blur-md border border-[#252D2B] rounded-[18px] p-4 sm:p-5 overflow-hidden ${
            panelShake && !reducedMotion ? 'animate-panel-shake' : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-sm font-extrabold uppercase tracking-[0.16em] text-[#EAF3F1]">
                7-Game Draft Pool
              </h2>
              {onDraftControl &&
                visualDraft.phase === 'veto' &&
                visualDraft.currentStepIndex === 0 &&
                !visualDraft.rerolled && (
                  <button
                    type="button"
                    disabled={Boolean(visualDraft.paused) || rerollPhase === 'exiting'}
                    onClick={handleReroll}
                    className="px-2.5 py-0.5 rounded-full bg-[#101413] border border-[#252D2B] hover:border-[#2EE6C5]/75 font-mono-tech text-[10px] font-bold text-[#2EE6C5] transition-colors cursor-pointer disabled:opacity-40"
                  >
                    ↻ Reroll 1× [R]
                  </button>
                )}
            </div>

            <span className="font-mono-tech text-[10px] text-[#8C9895]">
              [1–7] Select · [Enter] Lock · [A] Auto
            </span>
          </div>

          {/* 3. 3D Perspective Card Pool Grid */}
          <div className="draft-perspective relative grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            {visualDraft.pool.map((gameId, idx) => {
              const meta = GAME_METADATA[gameId];
              const stepForGame = visualDraft.steps.find((s) => s.gameId === gameId);
              const isBanned = stepForGame?.action === 'ban';
              const isPicked = stepForGame?.action === 'pick';
              const pickedByYou = isPicked && stepForGame?.actor === yourRole;
              const pickedByBot = isPicked && stepForGame?.actor === oppRole;
              const isDecider =
                visualDraft.phase === 'complete' &&
                !isBanned &&
                !isPicked &&
                visualDraft.selectedGames.includes(gameId);
              const isAvailable = !stepForGame && visualDraft.phase === 'veto';
              const isPreviewed = previewGameId === gameId && isAvailable;
              const isBotScanned = botScanGameId === gameId && isAvailable;
              const isBotLocked = botLockedGameId === gameId && isAvailable;
              const isSelectedCard = isPreviewed || isBotLocked;
              const isJustBanned = recentBanId === gameId;
              const isJustPicked = recentPickId === gameId;
              const interactive = isAvailable && isYourTurn && !visualDraft.paused && rerollPhase !== 'exiting';
              const activeBurst = shardBursts.find((b) => b.gameId === gameId);
              const gameNum = pickOrderMap.get(gameId);

              const dealClass =
                rerollPhase === 'exiting'
                  ? 'animate-draft-dealout'
                  : 'animate-draft-deal';
              const dealDelayMs =
                rerollPhase === 'exiting' ? idx * 30 : idx * 75;

              let cardBorder = 'border-[#252D2B] bg-[#101413]';
              if (isDecider) {
                cardBorder = 'border-[#EAF3F1] bg-[#192120] animate-decider-breathe';
              } else if (pickedByYou) {
                cardBorder = 'border-[#2EE6C5] bg-[#102320]/85 shadow-[0_0_24px_-6px_rgba(46,230,197,0.45)]';
              } else if (pickedByBot) {
                cardBorder = 'border-[#F6B02C] bg-[#1E190E] shadow-[0_0_24px_-6px_rgba(246,176,44,0.45)]';
              } else if (isBotLocked) {
                cardBorder = 'border-[#F6B02C] bg-[#1E190E] shadow-[0_0_28px_-4px_rgba(246,176,44,0.6)]';
              } else if (isPreviewed) {
                cardBorder = 'border-[var(--tone)] bg-[#141A19] shadow-[0_0_28px_-4px_var(--tone)]';
              } else if (isBotScanned) {
                cardBorder = 'border-[#F6B02C] bg-[#1D180E] shadow-[0_0_22px_-4px_rgba(246,176,44,0.5)]';
              } else if (isBanned) {
                cardBorder = 'border-[#FF4757]/35 bg-[#101212]';
              }

              return (
                <div
                  key={`${gameId}-${dealEpoch}`}
                  style={{ animationDelay: `${dealDelayMs}ms` }}
                  className={`${dealClass} relative`}
                >
                  <button
                    type="button"
                    disabled={!interactive}
                    onClick={() => handleTileClick(gameId, isAvailable)}
                    onDoubleClick={() => handleTileDoubleClick(gameId, isAvailable)}
                    onMouseMove={(e) => handleCardPointerMove(e, interactive)}
                    onMouseLeave={handleCardPointerLeave}
                    className={`draft-card group relative w-full rounded-[12px] border p-4 min-h-[128px] flex flex-col items-center justify-center text-center ${cardBorder} ${
                      isSelectedCard ? 'is-sel' : isBotScanned ? 'is-scan' : ''
                    } ${interactive ? 'is-interactive cursor-pointer' : 'cursor-default'}`}
                  >
                    {/* 4. Four 16px L-Shaped Corner Lock-On Brackets */}
                    <span className="cn tl" aria-hidden="true" />
                    <span className="cn tr" aria-hidden="true" />
                    <span className="cn bl" aria-hidden="true" />
                    <span className="cn br" aria-hidden="true" />

                    {/* 14-Shard Particle Burst (outside inner overflow-hidden so shards fly freely) */}
                    {activeBurst && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute left-1/2 top-1/2 z-40"
                      >
                        {activeBurst.shards.map((sh) => (
                          <span
                            key={sh.id}
                            className="animate-shard-fly absolute rounded-full"
                            style={
                              {
                                width: `${sh.w}px`,
                                height: `${sh.h}px`,
                                backgroundColor: activeBurst.color,
                                boxShadow: `0 0 8px ${activeBurst.color}`,
                                '--dx': `${sh.dx}px`,
                                '--dy': `${sh.dy}px`,
                                '--rot': `${sh.rot}deg`,
                              } as React.CSSProperties
                            }
                          />
                        ))}
                      </div>
                    )}

                    {/* Inner Overflow-Hidden Artwork &FX Layer */}
                    <div className="absolute inset-0 rounded-[12px] overflow-hidden pointer-events-none">
                      {/* Pointer Radial 220px Glare Spotlight */}
                      {interactive && (
                        <div
                          className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                          style={{
                            background:
                              'radial-gradient(220px circle at var(--mx, 50%) var(--my, 50%), rgba(255,255,255,0.12), transparent 70%)',
                          }}
                        />
                      )}

                      {/* Vertical Scanline Sweep on Selected / Scanned */}
                      {(isSelectedCard || isBotScanned) && (
                        <div
                          className="animate-scanline absolute inset-x-0 h-8"
                          style={{
                            background: isBotScanned || isBotLocked
                              ? 'linear-gradient(180deg, transparent, rgba(246,176,44,0.35), transparent)'
                              : 'linear-gradient(180deg, transparent, rgba(var(--tone-rgb), 0.35), transparent)',
                          }}
                        />
                      )}

                      {/* Pick Sheen Sweep */}
                      {isJustPicked && (
                        <div
                          className={`animate-pick-sheen absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent ${
                            pickedByYou ? 'via-[#2EE6C5]/40' : 'via-[#F6B02C]/40'
                          } to-transparent`}
                        />
                      )}

                      {/* Diagonal #FF4757 Laser Slash on Ban */}
                      {isBanned && (
                        <div
                          className={`absolute inset-0 flex items-center justify-center ${
                            isJustBanned ? 'animate-ban-laser' : ''
                          }`}
                        >
                          <div
                            className="w-[140%] h-[3px] bg-[#FF4757] shadow-[0_0_16px_#FF4757] -rotate-[26deg]"
                          />
                        </div>
                      )}
                    </div>

                    {/* Card Keybind Number [1..7] */}
                    <span className="absolute top-2 left-2.5 font-mono-tech text-[10px] font-bold text-[#8C9895]/70">
                      {idx + 1}
                    </span>

                    {/* Top-Right Status Tag */}
                    {pickedByYou && (
                      <span
                        className={`${
                          isJustPicked ? 'animate-pick-tag-pop' : ''
                        } absolute top-2 right-2.5 px-2 py-0.5 rounded bg-[#2EE6C5] text-[#0D1110] font-mono-tech text-[9px] font-extrabold uppercase tracking-wider shadow`}
                      >
                        GAME {gameNum}
                      </span>
                    )}
                    {pickedByBot && (
                      <span
                        className={`${
                          isJustPicked ? 'animate-pick-tag-pop' : ''
                        } absolute top-2 right-2.5 px-2 py-0.5 rounded bg-[#F6B02C] text-[#0D1110] font-mono-tech text-[9px] font-extrabold uppercase tracking-wider shadow`}
                      >
                        GAME {gameNum}
                      </span>
                    )}
                    {isDecider && (
                      <span className="animate-pick-tag-pop absolute top-2 right-2.5 px-2 py-0.5 rounded bg-[#EAF3F1] text-[#0D1110] font-mono-tech text-[9px] font-extrabold uppercase tracking-wider shadow">
                        DECIDER
                      </span>
                    )}

                    {/* Overshoot BANNED Stamp Slam */}
                    {isBanned && (
                      <div
                        className={`${
                          isJustBanned ? 'animate-ban-stamp-slam' : '-rotate-[11deg]'
                        } pointer-events-none absolute inset-0 z-30 flex items-center justify-center`}
                      >
                        <div className="px-3 py-1 rounded border-2 border-[#FF4757] bg-[#0D1110]/90 text-center shadow-[0_0_24px_rgba(255,71,87,0.45)]">
                          <div className="font-display text-base font-extrabold tracking-widest text-[#FF4757] leading-none">
                            BANNED
                          </div>
                          <div className="font-mono-tech text-[8px] font-bold uppercase text-[#EAF3F1]/80 mt-0.5">
                            BY {stepForGame?.actor === yourRole ? 'YOU' : opponentName.toUpperCase()}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Card Content (Desaturates when Banned) */}
                    <div
                      className={`relative z-10 flex flex-col items-center transition-all duration-300 ${
                        isBanned ? 'grayscale brightness-[0.42]' : ''
                      }`}
                    >
                      <div className="relative mb-2 flex items-center justify-center">
                        {/* Dashed spinning circular halo behind icon */}
                        <span
                          aria-hidden="true"
                          className={`animate-halo-spin absolute w-12 h-12 rounded-full border border-dashed transition-opacity duration-200 ${
                            interactive
                              ? 'opacity-0 group-hover:opacity-65 border-[var(--tone)]'
                              : isSelectedCard || isBotScanned
                                ? 'opacity-70 border-[#F6B02C]'
                                : 'opacity-0'
                          }`}
                        />
                        <div
                          className={`transition-transform duration-200 ${
                            interactive ? 'group-hover:scale-[1.12] group-hover:-rotate-3' : ''
                          } ${
                            pickedByYou
                              ? 'text-[#2EE6C5]'
                              : isDecider
                                ? 'text-[#EAF3F1]'
                                : pickedByBot || isBotScanned || isBotLocked
                                  ? 'text-[#F6B02C]'
                                  : isPreviewed
                                    ? 'text-[var(--tone)]'
                                    : 'text-[#8C9895] group-hover:text-[#EAF3F1]'
                          }`}
                        >
                          <GameSvgIcon gameId={gameId} className="w-9 h-9" />
                        </div>
                      </div>

                      <div className="font-display font-bold text-base tracking-wide uppercase text-[#EAF3F1] leading-tight">
                        {meta.name}
                      </div>
                      <div className="font-mono-tech text-[10px] text-[#8C9895] mt-0.5">
                        {MODE_SUBTITLE[gameId]}
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}

            {/* 7. Pause Blur Overlay */}
            {visualDraft.paused && (
              <div className="absolute inset-0 z-40 rounded-[12px] bg-[#0D1110]/70 backdrop-blur-sm flex flex-col items-center justify-center gap-2">
                <div className="px-6 py-2.5 rounded-lg border-2 border-[#EAF3F1]/70 bg-[#141918]/90 font-display text-3xl font-extrabold uppercase tracking-[0.25em] text-[#EAF3F1] animate-pulse shadow-2xl">
                  PAUSED
                </div>
                <span className="font-mono-tech text-[11px] text-[#8C9895]">
                  Press P or click Resume to continue
                </span>
              </div>
            )}
          </div>

          {/* 7. Tactical Draft Log (Bottom of Pool, max 4 visible lines with fading opacity) */}
          <div className="mt-4 pt-3 border-t border-[#252D2B]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#8C9895]">
                Tactical Feed
              </span>
              <span className="font-mono-tech text-[10px] text-[#8C9895]/65">
                {visualDraft.steps.filter((s) => s.gameId).length}/{visualDraft.steps.length} Locked
              </span>
            </div>
            <div className="space-y-1 min-h-[76px]">
              {completedLogEntries.length === 0 ? (
                <div className="font-mono-tech text-[11px] text-[#8C9895]/60">
                  Awaiting first tactical action...
                </div>
              ) : (
                completedLogEntries.map((entry, idx) => {
                  const opacities = [1, 0.75, 0.55, 0.38];
                  const isBan = entry.action === 'ban';
                  const actorName =
                    entry.actor === yourRole ? 'YOU' : opponentName.toUpperCase();
                  const accent = isBan
                    ? '#FF4757'
                    : entry.actor === yourRole
                      ? '#2EE6C5'
                      : '#F6B02C';
                  return (
                    <div
                      key={`${entry.stepIndex}-${entry.gameId}`}
                      style={{ opacity: opacities[idx] ?? 0.38 }}
                      className="animate-log-in flex items-center justify-between gap-2 font-mono-tech text-[11px]"
                    >
                      <span className="truncate">
                        <span style={{ color: accent }} className="font-bold mr-1.5">
                          [{actorName}]
                        </span>
                        <span className="text-[#8C9895]">
                          {isBan ? 'BANNED' : 'PICKED'}
                        </span>{' '}
                        <strong className="text-[#EAF3F1]">
                          {GAME_METADATA[entry.gameId].name}
                        </strong>
                      </span>
                      <span className="text-[10px] text-[#8C9895] shrink-0">
                        STEP {entry.stepIndex + 1}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Pre-Draft Coin Toss (Online matches) */}
          <AnimatePresence>
            {showCoinIntro && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowCoinIntro(false)}
                className="absolute inset-0 z-40 bg-[#0D1110]/92 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center cursor-pointer"
              >
                <div className="perspective-800 mb-4">
                  <div
                    className={`animate-coin-spin w-20 h-20 rounded-full border-2 flex items-center justify-center shadow-lg ${
                      youGoFirst
                        ? 'bg-[#102320] border-[#2EE6C5] text-[#2EE6C5]'
                        : 'bg-[#241D11] border-[#F6B02C] text-[#F6B02C]'
                    }`}
                  >
                    <span className="font-display text-2xl font-black">
                      {youGoFirst ? 'YOU' : 'OPP'}
                    </span>
                  </div>
                </div>
                <div className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#8C9895] font-bold">
                  {coinLanded ? 'Coin Toss Decided' : 'Flipping Coin...'}
                </div>
                <div
                  className={`mt-1.5 font-display text-2xl font-extrabold uppercase ${
                    youGoFirst ? 'text-[#2EE6C5]' : 'text-[#F6B02C]'
                  }`}
                >
                  {youGoFirst ? 'YOU BAN FIRST' : `${opponentName.toUpperCase()} BANS FIRST`}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Right Panel: Series Roadmap Sidebar + Shimmering CTA */}
        <aside className="relative bg-[#141918]/90 backdrop-blur-md border border-[#252D2B] rounded-[18px] p-4 sm:p-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-extrabold uppercase tracking-[0.16em] text-[#EAF3F1]">
              {formatLabel} Series Roadmap
            </h2>
            <span className="font-mono-tech text-[10px] font-bold text-[#2EE6C5]">
              {roadmapSlots.filter((s) => s.gameId && !s.isPreview).length}/{roadmapSlots.length}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {roadmapSlots.map((slot) => {
              const slotName = slot.gameId ? GAME_METADATA[slot.gameId].name : null;
              const isFilled = Boolean(slot.gameId && !slot.isPreview);
              const isPopping = recentSlotNum === slot.gameNum && isFilled;

              let rowClasses = 'border-[#222A28] bg-[#101413]';
              if (slot.isActiveTarget) {
                rowClasses = 'border-[var(--tone)] bg-[#141B1A]';
              } else if (isFilled) {
                rowClasses =
                  slot.ownerType === 'bot'
                    ? 'border-[#F6B02C]/60 bg-[#1B170D]'
                    : slot.ownerType === 'decider'
                      ? 'border-[#EAF3F1]/75 bg-[#19201F]'
                      : 'border-[#2EE6C5]/60 bg-[#102320]/70';
              }

              const accentBarColor =
                slot.ownerType === 'bot'
                  ? '#F6B02C'
                  : slot.ownerType === 'decider'
                    ? '#EAF3F1'
                    : '#2EE6C5';

              return (
                <div
                  key={slot.gameNum}
                  className={`relative overflow-hidden rounded-[11px] border px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors ${rowClasses} ${
                    isPopping ? 'animate-roadmap-slot-in' : ''
                  }`}
                >
                  {/* Active 3px Left Accent Bar */}
                  {slot.isActiveTarget && (
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: accentBarColor }}
                      className="absolute left-0 top-0 bottom-0 w-[3px] animate-pulse"
                    />
                  )}

                  {/* Diagonal Light Gleam on Slot Fill */}
                  {isPopping && (
                    <div
                      aria-hidden="true"
                      className="animate-pick-sheen pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                    />
                  )}

                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border border-[#252D2B] bg-[#141918] ${
                        slot.gameId
                          ? slot.ownerType === 'bot'
                            ? 'text-[#F6B02C]'
                            : slot.ownerType === 'decider'
                              ? 'text-[#EAF3F1]'
                              : 'text-[#2EE6C5]'
                          : 'text-[#8C9895]'
                      }`}
                    >
                      {slot.gameId ? (
                        <GameSvgIcon gameId={slot.gameId} className="w-4 h-4" />
                      ) : (
                        <span className="font-mono-tech text-[11px] font-bold tabular-nums">
                          {slot.gameNum}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div
                        className="font-mono-tech text-[9px] font-bold uppercase tracking-wider"
                        style={{ color: accentBarColor }}
                      >
                        Game {slot.gameNum} · {slot.ownerLabel}
                      </div>
                      <div className="font-display text-sm font-bold text-[#EAF3F1] truncate">
                        {slotName ?? slot.statusText}
                      </div>
                    </div>
                  </div>

                  {isFilled && (
                    <span
                      style={{
                        borderColor: accentBarColor,
                        color: accentBarColor,
                      }}
                      className="shrink-0 px-2 py-0.5 rounded border bg-[#0D1110]/80 font-mono-tech text-[9px] font-extrabold uppercase"
                    >
                      {slot.stampText}
                    </span>
                  )}

                  {slot.isPreview && (
                    <span className="shrink-0 px-2 py-0.5 rounded border border-[#2EE6C5]/50 bg-[#2EE6C5]/15 font-mono-tech text-[9px] font-bold text-[#2EE6C5] uppercase">
                      PREVIEW
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* AtlasBot Banter */}
          <AnimatePresence>
            {botBanter && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4 }}
                transition={SPRING_SNAPPY}
                className="px-3 py-2 rounded-lg bg-[#241D11] border border-[#F6B02C]/65 text-xs font-medium text-[#EAF3F1] flex items-center gap-2 shadow-lg"
              >
                <span className="font-mono-tech text-[10px] font-extrabold uppercase text-[#F6B02C] shrink-0">
                  {opponentName}:
                </span>
                <span className="truncate">{botBanter}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 7. Shimmering Primary Lock CTA + Auto-Draft */}
          <div className="flex flex-col gap-2 pt-2 border-t border-[#222A28]">
            {visualDraft.phase === 'complete' ? (
              <button
                type="button"
                onClick={() => {
                  setAutoLaunchSec(null);
                  soundEngine.whoosh();
                  onDraftControl?.('start_series');
                }}
                className="animate-cta-pulse relative overflow-hidden w-full h-11 rounded-[12px] bg-[#EAF3F1] hover:bg-white text-[#0D1110] font-display font-extrabold text-base uppercase tracking-wider transition-colors cursor-pointer"
              >
                <span
                  aria-hidden="true"
                  className="animate-cta-shimmer pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                />
                <span className="relative z-10">
                  {autoLaunchSec !== null
                    ? `Start Series (${autoLaunchSec}s) →`
                    : 'Start Series →'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!isYourTurn || !previewGameId || Boolean(visualDraft.paused)}
                onClick={handleLockSelection}
                style={
                  isYourTurn && previewGameId && !visualDraft.paused
                    ? { backgroundColor: 'var(--tone)' }
                    : undefined
                }
                className={`relative overflow-hidden w-full h-11 rounded-[12px] font-display font-extrabold text-base uppercase tracking-wider transition-all ${
                  isYourTurn && previewGameId && !visualDraft.paused
                    ? 'animate-cta-pulse text-[#0D1110] cursor-pointer'
                    : 'bg-[#101413] border border-[#252D2B] text-[#8C9895] cursor-not-allowed'
                }`}
              >
                {isYourTurn && previewGameId && !visualDraft.paused && (
                  <span
                    aria-hidden="true"
                    className="animate-cta-shimmer pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/60 to-transparent"
                  />
                )}
                <span className="relative z-10">
                  {visualDraft.paused
                    ? 'Draft Paused'
                    : isYourTurn
                      ? previewGameId
                        ? currentStep?.action === 'ban'
                          ? `Lock Ban · ${GAME_METADATA[previewGameId].name}`
                          : `Lock Pick · ${GAME_METADATA[previewGameId].name}`
                        : currentStep?.action === 'ban'
                          ? 'Select Game to Ban'
                          : 'Select Game to Pick'
                      : `${opponentName} Scanning...`}
                </span>
              </button>
            )}

            {visualDraft.phase !== 'complete' && onDraftControl && (
              <button
                type="button"
                onClick={() => {
                  autoFinishSnapRef.current = true;
                  clearBotScan();
                  draftAudio.deciderLock();
                  onDraftControl('auto_finish');
                }}
                className="w-full h-9 rounded-[10px] bg-[#101413] border border-[#252D2B] hover:border-[#3A4744] font-mono-tech text-[11px] font-bold uppercase text-[#EAF3F1] transition-colors cursor-pointer"
              >
                Auto-Draft [A]
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* Confirm Leave Modal */}
      {confirmLeave && onLeave && (
        <div className="animate-modal-fade-in fixed inset-0 z-50 bg-[#0D1110]/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="animate-modal-card-in max-w-sm w-full bg-[#141918] border border-[#252D2B] rounded-[18px] p-6 text-center space-y-4">
            <h3 className="font-display text-xl font-extrabold uppercase text-[#EAF3F1]">
              Leave Tactical Veto?
            </h3>
            <p className="text-xs text-[#8C9895]">
              Leaving mid-draft will forfeit this series and return you to the lobby.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmLeave(false)}
                className="h-10 rounded-[10px] bg-[#101413] border border-[#252D2B] text-xs font-bold text-[#EAF3F1] cursor-pointer"
              >
                Stay
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmLeave(false);
                  onLeave();
                }}
                className="h-10 rounded-[10px] bg-[#FF4757] text-[#0D1110] text-xs font-extrabold cursor-pointer"
              >
                Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
