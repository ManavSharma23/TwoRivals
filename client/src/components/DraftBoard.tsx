import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  DraftState,
  GAME_METADATA,
  GameId,
  MatchFormat,
  PlayerCountry,
  PlayerRole,
  SeriesScores,
} from '@tworivals/shared';
import { MessageSquare, Send, X } from 'lucide-react';
import { draftAudio } from '../lib/draftAudio';
import { pickBotBanter } from '../lib/botBanter';
import { sound } from '../lib/sound';
import { soundEngine } from '../lib/soundEngine';
import { GameSvgIcon } from './GameSvgIcon';
import type { ChatMessage } from './RivalChatDock';

interface Props {
  draft: DraftState;
  yourRole: PlayerRole;
  opponentName: string;
  yourCountry?: PlayerCountry | null;
  opponentCountry?: PlayerCountry | null;
  messages?: ChatMessage[];
  onSendChat?: (text: string) => void;
  onSendEmote?: (emote: string) => void;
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
  yourCountry,
  opponentCountry,
  messages = [],
  onSendChat,
  onSendEmote,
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
  const [preChatOpen, setPreChatOpen] = useState(false);
  const [preChatInput, setPreChatInput] = useState('');
  const [seenChatLen, setSeenChatLen] = useState(messages.length);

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

  const phaseWatermark = (() => {
    if (visualDraft.phase === 'complete') return 'SERIES LOCKED';
    if (!currentStep) return '';
    const act = currentStep.action === 'ban' ? 'BAN PHASE' : 'PICK PHASE';
    return `${act} · ${visualDraft.currentStepIndex + 1} OF ${visualDraft.steps.length}`;
  })();

  const defaultBotLine = (() => {
    if (visualDraft.phase === 'complete') return 'Lineup locked. See you in the arena.';
    if (isBotTurn) return currentStep?.action === 'ban' ? 'Evaluating threats...' : 'Scanning my comfort picks...';
    if (currentStep?.action === 'ban') return 'Ban wisely. I adapt fast.';
    return 'My comfort pick.';
  })();

  return (
    <div
      data-tone={activeTone}
      className="relative w-full min-h-[100dvh] min-[900px]:h-[100dvh] min-[900px]:overflow-hidden overflow-x-hidden pb-[env(safe-area-inset-bottom)] flex flex-col font-tactical select-none"
    >
      {/* 1. Ambient Tactical Fixed Background Layers */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: 'radial-gradient(rgba(234, 243, 241, 0.08) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            maskImage: 'radial-gradient(ellipse at 50% 45%, black 35%, transparent 82%)',
            WebkitMaskImage: 'radial-gradient(ellipse at 50% 45%, black 35%, transparent 82%)',
          }}
        />
        <div className="animate-orb-a absolute -top-28 -left-28 w-[520px] h-[520px] rounded-full bg-[#2EE6C5]/[0.09] blur-[120px]" />
        <div className="animate-orb-b absolute -bottom-32 -right-28 w-[560px] h-[560px] rounded-full bg-[#F6B02C]/[0.08] blur-[130px]" />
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

      {/* 1. Full-Width Header with Centered Score */}
      <header className="relative z-10 w-full px-3 sm:px-5 h-12 border-b border-white/[0.08] bg-[#0D1110]/70 backdrop-blur-sm shrink-0 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[#2EE6C5] text-sm font-black shrink-0" aria-hidden="true">
            ↗
          </span>
          <span className="font-display font-extrabold text-base sm:text-lg uppercase tracking-wider text-[#EAF3F1] truncate">
            TwoRivals <span className="text-[#2EE6C5]">// Veto</span>
          </span>
          <motion.div
            layoutId="draft-format-pill"
            transition={SPRING_SNAPPY}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#141918] border border-white/10 font-mono-tech text-[10px] font-bold text-[#EAF3F1] shrink-0"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#F6B02C]" />
            <span>{formatLabel} PROTOCOL</span>
          </motion.div>
        </div>

        {/* Centered Series Score + Country Badges */}
        <div className="flex items-center justify-center gap-2 sm:gap-2.5 font-display text-lg sm:text-xl font-black tracking-wide tabular-nums">
          <span
            title={yourCountry?.countryName ?? 'You'}
            className="text-[#2EE6C5] inline-flex items-center gap-1"
          >
            {yourCountry?.countryFlag && (
              <span className="text-sm sm:text-base">{yourCountry.countryFlag}</span>
            )}
            <span>YOU {yourScore}</span>
          </span>
          <span className="font-mono-tech text-[11px] font-bold text-[#8C9895]">vs</span>
          <span
            title={opponentCountry?.countryName ?? opponentName}
            className="text-[#F6B02C] inline-flex items-center gap-1"
          >
            <span>
              {oppScore} {opponentName.toUpperCase()}
            </span>
            {opponentCountry?.countryFlag && (
              <span className="text-sm sm:text-base">{opponentCountry.countryFlag}</span>
            )}
          </span>
        </div>

        <div className="flex items-center justify-end gap-1.5 sm:gap-2">
          {onDraftControl && visualDraft.phase === 'veto' && (
            <button
              type="button"
              onClick={() => onDraftControl('toggle_pause')}
              className={`px-2.5 sm:px-3 h-8 rounded-full border font-mono-tech text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                visualDraft.paused
                  ? 'bg-[#2EE6C5] border-[#2EE6C5] text-[#0D1110]'
                  : 'bg-[#141918] border-white/15 hover:border-[#2EE6C5]/60 text-[#EAF3F1]'
              }`}
            >
              {visualDraft.paused ? '▶ RESUME [P]' : '❚❚ PAUSE [P]'}
            </button>
          )}

          {onSendChat && !isBot && (
            <button
              type="button"
              onClick={() => {
                setPreChatOpen((v) => !v);
                setSeenChatLen(messages.length);
              }}
              className="relative px-2.5 sm:px-3 h-8 rounded-full bg-[#141918] border border-white/15 hover:border-[#2EE6C5]/60 font-mono-tech text-[10px] font-bold uppercase text-[#EAF3F1] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <MessageSquare className="w-3 h-3 text-[#2EE6C5]" />
              <span className="hidden sm:inline">CHAT</span>
              {!preChatOpen && messages.length > seenChatLen && (
                <span className="w-2 h-2 rounded-full bg-[#2EE6C5]" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="px-2.5 sm:px-3 h-8 rounded-full bg-[#141918] border border-white/15 hover:border-white/30 font-mono-tech text-[10px] font-bold uppercase text-[#EAF3F1] transition-colors cursor-pointer"
          >
            {muted ? 'MUTED' : 'SOUND'}
          </button>

          {onLeave && (
            <button
              type="button"
              onClick={() => setConfirmLeave(true)}
              className="px-2.5 sm:px-3 h-8 rounded-full bg-[#141918] border border-[#F6B02C]/40 hover:border-[#FF4757] font-mono-tech text-[10px] font-bold uppercase text-[#F6B02C] hover:text-[#FF4757] transition-colors cursor-pointer"
            >
              EXIT
            </button>
          )}
        </div>
      </header>

      {/* 2. Six Ban/Pick Steps Across Full Width (Current is Solid & Glowing) */}
      <div className="relative z-10 w-full px-3 sm:px-5 py-2 grid grid-cols-3 min-[900px]:grid-cols-6 gap-1.5 sm:gap-2 shrink-0 bg-[#0D1110]/55">
        {visualDraft.steps.map((s, idx) => {
          const done = Boolean(s.gameId);
          const isCurrent =
            visualDraft.phase === 'veto' && idx === visualDraft.currentStepIndex;
          const isNext =
            visualDraft.phase === 'veto' && idx === visualDraft.currentStepIndex + 1;

          let barBg = 'rgba(20, 25, 24, 0.85)';
          let barBorder = 'rgba(255, 255, 255, 0.1)';
          let textColor = '#8C9895';

          if (done) {
            if (s.action === 'ban') {
              barBg = 'rgba(255, 71, 87, 0.14)';
              barBorder = 'rgba(255, 71, 87, 0.65)';
              textColor = '#FF7B87';
            } else if (s.actor === yourRole) {
              barBg = 'rgba(46, 230, 197, 0.14)';
              barBorder = 'rgba(46, 230, 197, 0.7)';
              textColor = '#2EE6C5';
            } else {
              barBg = 'rgba(246, 176, 44, 0.14)';
              barBorder = 'rgba(246, 176, 44, 0.7)';
              textColor = '#F6B02C';
            }
          } else if (isCurrent) {
            barBg = 'var(--tone)';
            barBorder = 'var(--tone)';
            textColor = activeTone === 'ban' ? '#FFFFFF' : '#0D1110';
          }

          return (
            <div
              key={idx}
              style={{
                backgroundColor: barBg,
                borderColor: barBorder,
                color: textColor,
                boxShadow: isCurrent ? '0 0 22px -2px var(--tone)' : undefined,
              }}
              className="h-7 sm:h-8 rounded-md border px-2.5 flex items-center justify-between font-mono-tech text-[10px] font-extrabold uppercase tracking-wider transition-all"
            >
              <span>
                {s.action === 'ban' ? 'BAN' : 'PICK'} {idx + 1}
              </span>
              <span className="opacity-90 text-[9px] tabular-nums">
                {done
                  ? `${s.actor === yourRole ? 'YOU' : 'BOT'} ✓`
                  : isCurrent
                    ? '• NOW'
                    : isNext
                      ? 'NEXT'
                      : '·'}
              </span>
            </div>
          );
        })}
      </div>

      {/* 3. Edge-to-Edge Phase Banner with Watermark & Countdown on the Right */}
      <div
        key={bannerKey}
        className="relative z-10 w-full shrink-0 border-y px-4 sm:px-6 py-2 flex items-center justify-between gap-4 overflow-hidden"
        style={{
          borderColor: 'rgba(var(--tone-rgb), 0.55)',
          background:
            'linear-gradient(90deg, rgba(var(--tone-rgb), 0.24) 0%, rgba(16, 20, 19, 0.92) 45%, rgba(16, 20, 19, 0.96) 100%)',
        }}
      >
        <div
          aria-hidden="true"
          className="animate-banner-sweep pointer-events-none absolute inset-y-0 w-56 bg-gradient-to-r from-transparent via-white/25 to-transparent"
        />

        <div className="animate-banner-slide relative z-10 min-w-0">
          <div
            className="font-display text-2xl sm:text-3xl font-black uppercase tracking-wider leading-none"
            style={{ color: '#EAF3F1' }}
          >
            {bannerConfig.title}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#EAF3F1]/75 mt-0.5">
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

        {/* Center Watermark */}
        {phaseWatermark && (
          <div className="hidden md:block pointer-events-none font-display text-2xl lg:text-3xl font-black uppercase tracking-[0.22em] text-white/[0.14] select-none">
            {phaseWatermark}
          </div>
        )}

        {/* Right: SVG Circular Countdown Ring (pulses <= 5s) */}
        {visualDraft.phase === 'veto' ? (
          <div
            className={`relative z-10 w-11 h-11 shrink-0 flex items-center justify-center ${
              isUrgent ? 'animate-ring-urgent' : ''
            }`}
          >
            <svg
              viewBox="0 0 44 44"
              className={`w-11 h-11 ${
                isBotTurn && !visualDraft.paused ? 'animate-ai-spin' : '-rotate-90'
              }`}
            >
              <circle
                cx="22"
                cy="22"
                r="18"
                fill="none"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="3"
              />
              <circle
                cx="22"
                cy="22"
                r="18"
                fill="none"
                stroke={isUrgent ? '#FF4757' : '#EAF3F1'}
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={isBotTurn ? 78 : visualDraft.paused ? 0 : ringOffset}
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
        ) : (
          <div className="relative z-10 px-3 py-1 rounded border border-[#EAF3F1]/60 bg-[#EAF3F1]/10 font-mono-tech text-xs font-extrabold text-[#EAF3F1]">
            READY
          </div>
        )}
      </div>

      {/* 4. Main Area Filling Remaining Viewport Height: 4x2 Card Grid + 310px Sidebar */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col min-[900px]:flex-row">
        {/* Left Area: 4x2 Grid (7 Games + Action Tile) */}
        <section
          className={`relative flex-1 min-h-0 flex flex-col justify-between p-3 sm:p-4 lg:p-5 overflow-hidden ${
            panelShake && !reducedMotion ? 'animate-panel-shake' : ''
          }`}
        >
          {/* 4x2 Perspective Grid (2 columns under 900px, 4 columns x 2 rows on >=900px) */}
          <div className="draft-perspective relative flex-1 min-h-0 grid grid-cols-2 min-[900px]:grid-cols-4 min-[900px]:grid-rows-2 gap-3 sm:gap-3.5">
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
              const interactive =
                isAvailable && isYourTurn && !visualDraft.paused && rerollPhase !== 'exiting';
              const activeBurst = shardBursts.find((b) => b.gameId === gameId);
              const gameNum = pickOrderMap.get(gameId);

              const dealClass =
                rerollPhase === 'exiting' ? 'animate-draft-dealout' : 'animate-draft-deal';
              const dealDelayMs = rerollPhase === 'exiting' ? idx * 30 : idx * 75;

              let cardBorder = 'border-white/10 bg-[#141918]/80';
              if (isDecider) {
                cardBorder = 'border-[#EAF3F1] bg-[#192120] animate-decider-breathe';
              } else if (pickedByYou) {
                cardBorder =
                  'border-[#2EE6C5] bg-[#102320]/85 shadow-[0_0_26px_-6px_rgba(46,230,197,0.5)]';
              } else if (pickedByBot) {
                cardBorder =
                  'border-[#F6B02C] bg-[#1E190E]/90 shadow-[0_0_26px_-6px_rgba(246,176,44,0.5)]';
              } else if (isBotLocked) {
                cardBorder =
                  'border-[#F6B02C] bg-[#1E190E] shadow-[0_0_28px_-4px_rgba(246,176,44,0.65)]';
              } else if (isPreviewed) {
                cardBorder =
                  activeTone === 'ban'
                    ? 'border-[#FF4757] bg-[#1D1214] shadow-[0_0_32px_-4px_rgba(255,71,87,0.72)]'
                    : 'border-[var(--tone)] bg-[#141A19] shadow-[0_0_30px_-4px_var(--tone)]';
              } else if (isBotScanned) {
                cardBorder =
                  'border-[#F6B02C] bg-[#1D180E] shadow-[0_0_22px_-4px_rgba(246,176,44,0.55)]';
              } else if (isBanned) {
                cardBorder = 'border-[#FF4757]/25 bg-[#101212]/90 opacity-65';
              }

              return (
                <div
                  key={`${gameId}-${dealEpoch}`}
                  style={{ animationDelay: `${dealDelayMs}ms` }}
                  className={`${dealClass} relative h-full min-h-[130px]`}
                >
                  <button
                    type="button"
                    disabled={!interactive}
                    onClick={() => handleTileClick(gameId, isAvailable)}
                    onDoubleClick={() => handleTileDoubleClick(gameId, isAvailable)}
                    onMouseMove={(e) => handleCardPointerMove(e, interactive)}
                    onMouseLeave={handleCardPointerLeave}
                    className={`draft-card group relative w-full h-full rounded-[12px] border p-4 flex flex-col items-center justify-center text-center ${cardBorder} ${
                      isSelectedCard ? 'is-sel' : isBotScanned ? 'is-scan' : ''
                    } ${interactive ? 'is-interactive cursor-pointer' : 'cursor-default'}`}
                  >
                    {/* Corner Lock-On Brackets */}
                    <span className="cn tl" aria-hidden="true" />
                    <span className="cn tr" aria-hidden="true" />
                    <span className="cn bl" aria-hidden="true" />
                    <span className="cn br" aria-hidden="true" />

                    {/* 14-Shard Particle Burst */}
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

                    {/* Flying Card Token into Roadmap Slot on Pick */}
                    {isJustPicked && !reducedMotion && (
                      <div
                        aria-hidden="true"
                        className="animate-pick-fly pointer-events-none absolute z-50 px-3 py-1 rounded-lg border font-mono-tech text-[10px] font-black uppercase shadow-2xl"
                        style={{
                          backgroundColor: pickedByYou ? '#2EE6C5' : '#F6B02C',
                          borderColor: '#FFFFFF',
                          color: '#0D1110',
                        }}
                      >
                        GAME {gameNum} →
                      </div>
                    )}

                    {/* Inner Striped / Sheen / Spotlight FX Layer */}
                    <div className="absolute inset-0 rounded-[12px] overflow-hidden pointer-events-none">
                      {isBanned && (
                        <div className="draft-banned-stripes absolute inset-0" />
                      )}

                      {interactive && (
                        <div
                          className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                          style={{
                            background:
                              'radial-gradient(220px circle at var(--mx, 50%) var(--my, 50%), rgba(255,255,255,0.12), transparent 70%)',
                          }}
                        />
                      )}

                      {(isSelectedCard || isBotScanned) && (
                        <div
                          className="animate-scanline absolute inset-x-0 h-8"
                          style={{
                            background:
                              isBotScanned || isBotLocked
                                ? 'linear-gradient(180deg, transparent, rgba(246,176,44,0.35), transparent)'
                                : 'linear-gradient(180deg, transparent, rgba(var(--tone-rgb), 0.35), transparent)',
                          }}
                        />
                      )}

                      {isJustPicked && (
                        <div
                          className={`animate-pick-sheen absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent ${
                            pickedByYou ? 'via-[#2EE6C5]/40' : 'via-[#F6B02C]/40'
                          } to-transparent`}
                        />
                      )}
                    </div>

                    {/* Top-Left Index [1..7] */}
                    <span className="absolute top-2.5 left-3 font-mono-tech text-[10px] font-bold text-[#8C9895]/75">
                      {idx + 1}
                    </span>

                    {/* Top-Right Status Badge */}
                    {isPreviewed && (
                      <span
                        style={{ backgroundColor: activeTone === 'ban' ? '#FF4757' : 'var(--tone)' }}
                        className={`absolute top-2.5 right-3 px-2 py-0.5 rounded font-mono-tech text-[9px] font-extrabold uppercase tracking-wider shadow ${
                          activeTone === 'ban' ? 'text-white' : 'text-[#0D1110]'
                        }`}
                      >
                        ◎ TARGETED
                      </span>
                    )}
                    {pickedByYou && (
                      <span
                        className={`${
                          isJustPicked ? 'animate-pick-tag-pop' : ''
                        } absolute top-2.5 right-3 px-2 py-0.5 rounded bg-[#2EE6C5] text-[#0D1110] font-mono-tech text-[9px] font-extrabold uppercase tracking-wider shadow`}
                      >
                        GAME {gameNum}
                      </span>
                    )}
                    {pickedByBot && (
                      <span
                        className={`${
                          isJustPicked ? 'animate-pick-tag-pop' : ''
                        } absolute top-2.5 right-3 px-2 py-0.5 rounded bg-[#F6B02C] text-[#0D1110] font-mono-tech text-[9px] font-extrabold uppercase tracking-wider shadow`}
                      >
                        GAME {gameNum}
                      </span>
                    )}
                    {isDecider && (
                      <span className="animate-pick-tag-pop absolute top-2.5 right-3 px-2 py-0.5 rounded bg-[#EAF3F1] text-[#0D1110] font-mono-tech text-[9px] font-extrabold uppercase tracking-wider shadow">
                        DECIDER
                      </span>
                    )}

                    {/* Center Content */}
                    <div
                      className={`relative z-10 flex flex-col items-center transition-all duration-300 ${
                        isBanned ? 'grayscale opacity-75' : ''
                      }`}
                    >
                      <div className="relative mb-2 flex items-center justify-center">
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
                            isBanned
                              ? 'text-[#8C9895]'
                              : pickedByYou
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
                          <GameSvgIcon gameId={gameId} className="w-9 h-9 sm:w-10 sm:h-10" />
                        </div>
                      </div>

                      <div
                        className={`font-display font-black text-lg sm:text-xl tracking-tight leading-tight ${
                          isBanned
                            ? 'line-through decoration-[#FF4757] decoration-2 text-[#8C9895]'
                            : 'text-white'
                        }`}
                      >
                        {meta.name}
                      </div>
                      <div className="font-mono-tech text-[10px] text-[#8C9895] mt-0.5">
                        {MODE_SUBTITLE[gameId]}
                      </div>

                      {/* Small Tilted Ban Stamp below title */}
                      {isBanned && (
                        <div
                          className={`${
                            isJustBanned ? 'animate-ban-stamp-slam' : '-rotate-[6deg]'
                          } mt-2.5 px-2.5 py-0.5 rounded border border-[#FF4757]/75 bg-[#0D1110]/85 font-mono-tech text-[8px] font-extrabold uppercase tracking-wider text-[#FF4757]`}
                        >
                          BANNED · {stepForGame?.actor === yourRole ? 'YOU' : opponentName.toUpperCase()}
                        </div>
                      )}
                    </div>
                  </button>
                </div>
              );
            })}

            {/* 8th Slot of 4x2 Grid: Action Tile (Lock Ban / Lock Pick + Auto-Draft) */}
            <div className="relative h-full min-h-[130px] rounded-[12px] border-2 border-dashed border-[var(--tone)]/45 bg-[#101413]/75 p-4 flex flex-col items-center justify-center gap-2 text-center">
              <div className="font-display font-bold text-base uppercase tracking-wide text-[#EAF3F1] leading-tight">
                {visualDraft.phase === 'complete'
                  ? 'SERIES READY'
                  : previewGameId
                    ? GAME_METADATA[previewGameId].name
                    : isYourTurn
                      ? currentStep?.action === 'ban'
                        ? 'SELECT TO BAN'
                        : 'SELECT TO PICK'
                      : `${opponentName.toUpperCase()} TURN`}
              </div>
              <div className="font-mono-tech text-[10px] font-bold text-[var(--tone)]">
                {visualDraft.phase === 'complete'
                  ? 'all matchups locked'
                  : visualDraft.paused
                    ? 'draft paused [P]'
                    : previewGameId
                      ? currentStep?.action === 'ban'
                        ? 'ready to ban'
                        : 'ready to pick'
                      : isYourTurn
                        ? 'choose [1–7] or click a card'
                        : 'scanning draft pool...'}
              </div>

              {visualDraft.phase === 'complete' ? (
                <button
                  type="button"
                  onClick={() => {
                    setAutoLaunchSec(null);
                    soundEngine.whoosh();
                    onDraftControl?.('start_series');
                  }}
                  className="animate-cta-pulse relative overflow-hidden w-full min-h-[44px] h-10 rounded-[10px] bg-[#EAF3F1] hover:bg-white text-[#0D1110] font-display font-extrabold text-sm uppercase tracking-wider transition-colors cursor-pointer"
                >
                  <span
                    aria-hidden="true"
                    className="animate-cta-shimmer pointer-events-none absolute inset-y-0 w-20 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                  />
                  <span className="relative z-10">
                    {autoLaunchSec !== null ? `Start Series (${autoLaunchSec}s) →` : 'Start Series →'}
                  </span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!isYourTurn || !previewGameId || Boolean(visualDraft.paused)}
                    onClick={handleLockSelection}
                    style={
                      isYourTurn && previewGameId && !visualDraft.paused
                        ? { backgroundColor: 'var(--tone)' }
                        : undefined
                    }
                    className={`relative overflow-hidden w-full h-10 rounded-[10px] font-display font-extrabold text-sm uppercase tracking-wider transition-all ${
                      isYourTurn && previewGameId && !visualDraft.paused
                        ? `animate-cta-pulse cursor-pointer ${
                            activeTone === 'ban' ? 'text-white' : 'text-[#0D1110]'
                          }`
                        : 'bg-[#141918] border border-white/10 text-[#8C9895] cursor-not-allowed'
                    }`}
                  >
                    {isYourTurn && previewGameId && !visualDraft.paused && (
                      <span
                        aria-hidden="true"
                        className="animate-cta-shimmer pointer-events-none absolute inset-y-0 w-20 bg-gradient-to-r from-transparent via-white/60 to-transparent"
                      />
                    )}
                    <span className="relative z-10">
                      {currentStep?.action === 'ban' ? 'LOCK BAN ↵' : 'LOCK PICK ↵'}
                    </span>
                  </button>
                  {(!isYourTurn || !previewGameId || Boolean(visualDraft.paused)) && (
                    <div className="text-[10px] font-mono text-[#8C9895]">
                      {visualDraft.paused
                        ? 'Resume draft [P] to unlock'
                        : !isYourTurn
                          ? `Wait for ${opponentName} to lock`
                          : 'Tap any open game card to lock'}
                    </div>
                  )}

                  {onDraftControl && (
                    <button
                      type="button"
                      onClick={() => {
                        autoFinishSnapRef.current = true;
                        clearBotScan();
                        draftAudio.deciderLock();
                        onDraftControl('auto_finish');
                      }}
                      className="w-full h-8 rounded-[8px] bg-[#141918] border border-white/10 hover:border-white/25 font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#EAF3F1]/85 transition-colors cursor-pointer"
                    >
                      AUTO-DRAFT [A]
                    </button>
                  )}

                  {onDraftControl &&
                    visualDraft.phase === 'veto' &&
                    visualDraft.currentStepIndex === 0 &&
                    !visualDraft.rerolled && (
                      <button
                        type="button"
                        disabled={Boolean(visualDraft.paused) || rerollPhase === 'exiting'}
                        onClick={handleReroll}
                        className="font-mono-tech text-[9px] font-bold uppercase text-[#2EE6C5] hover:underline cursor-pointer disabled:opacity-40"
                      >
                        ↻ Reroll Pool 1× [R]
                      </button>
                    )}
                </>
              )}
            </div>

            {/* Pause Blur Overlay */}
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

          {/* Bottom Pool / Shortcut Footer */}
          <div className="pt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[10px] text-[#8C9895]/75 shrink-0">
            <span>7-GAME DRAFT POOL</span>
            <span>[1–7] Select · [Enter] Lock · [A] Auto · [P] Pause</span>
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

        {/* ~310px Right Sidebar: Series Roadmap + AtlasBot Message + Tactical Feed */}
        <aside className="relative w-full min-[900px]:w-[310px] min-[900px]:h-full min-[900px]:border-l border-t min-[900px]:border-t-0 border-white/[0.08] bg-[#0F1413]/90 backdrop-blur-md p-4 flex flex-col justify-between gap-3 shrink-0 min-h-0">
          <div className="flex flex-col gap-2.5 min-h-0 overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-extrabold uppercase tracking-[0.16em] text-[#EAF3F1]">
                {formatLabel} Series Roadmap
              </h2>
              <span className="font-mono-tech text-[11px] font-bold text-[#2EE6C5]">
                {roadmapSlots.filter((s) => s.gameId && !s.isPreview).length}/{roadmapSlots.length}
              </span>
            </div>

            <div className="flex flex-col gap-2">
              {roadmapSlots.map((slot) => {
                const slotName = slot.gameId ? GAME_METADATA[slot.gameId].name : null;
                const isFilled = Boolean(slot.gameId && !slot.isPreview);
                const isPopping = recentSlotNum === slot.gameNum && isFilled;

                let rowClasses = 'border-white/10 bg-[#141918]/75';
                if (slot.isActiveTarget) {
                  rowClasses = 'border-[var(--tone)] bg-[#141B1A]';
                } else if (isFilled) {
                  rowClasses =
                    slot.ownerType === 'bot'
                      ? 'border-[#F6B02C]/65 bg-[#1B170D]/90'
                      : slot.ownerType === 'decider'
                        ? 'border-[#EAF3F1]/75 bg-[#19201F]'
                        : 'border-[#2EE6C5]/65 bg-[#102320]/75';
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
                    className={`relative overflow-hidden rounded-[10px] border px-3 py-2 flex items-center justify-between gap-2 transition-colors ${rowClasses} ${
                      isPopping ? 'animate-roadmap-slot-in' : ''
                    }`}
                  >
                    {slot.isActiveTarget && (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: accentBarColor }}
                        className="absolute left-0 top-0 bottom-0 w-[3px] animate-pulse"
                      />
                    )}

                    {isPopping && (
                      <div
                        aria-hidden="true"
                        className="animate-pick-sheen pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                      />
                    )}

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

                    {isFilled ? (
                      <span
                        style={{ color: accentBarColor }}
                        className="shrink-0 font-mono-tech text-[9px] font-extrabold uppercase"
                      >
                        {slot.stampText}
                      </span>
                    ) : slot.isPreview ? (
                      <span className="shrink-0 font-mono-tech text-[9px] font-bold text-[#2EE6C5] uppercase">
                        PREVIEW
                      </span>
                    ) : (
                      <span className="shrink-0 font-mono-tech text-[10px] font-bold text-[#8C9895]">
                        ?
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Persistent AtlasBot Message */}
            {isBot && (
              <div className="px-3 py-2 rounded-lg bg-[#241D11]/90 border border-[#F6B02C]/45 text-xs font-medium text-[#EAF3F1] flex items-center gap-2">
                <span className="font-mono-tech text-[10px] font-extrabold uppercase text-[#F6B02C] shrink-0">
                  {opponentName}:
                </span>
                <span className="truncate">{botBanter ?? defaultBotLine}</span>
              </div>
            )}
          </div>

          {/* Bottom Tactical Feed */}
          <div className="pt-3 border-t border-white/[0.08] shrink-0">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#8C9895]">
                Tactical Feed · {visualDraft.steps.filter((s) => s.gameId).length}/{visualDraft.steps.length}
              </span>
            </div>
            <div className="space-y-1 min-h-[76px]">
              {completedLogEntries.length === 0 ? (
                <div className="font-mono-tech text-[11px] text-[#8C9895]/60">
                  Awaiting first tactical action...
                </div>
              ) : (
                completedLogEntries.map((entry, idx) => {
                  const opacities = [1, 0.78, 0.58, 0.4];
                  const isBan = entry.action === 'ban';
                  const actorName =
                    entry.actor === yourRole ? 'YOU' : opponentName === 'AtlasBot' ? 'BOT' : opponentName.toUpperCase();
                  const accent = isBan
                    ? '#FF4757'
                    : entry.actor === yourRole
                      ? '#2EE6C5'
                      : '#F6B02C';
                  return (
                    <div
                      key={`${entry.stepIndex}-${entry.gameId}`}
                      style={{ opacity: opacities[idx] ?? 0.4 }}
                      className="animate-log-in flex items-center gap-1.5 font-mono-tech text-[11px] truncate"
                    >
                      <span style={{ color: accent }} className="font-bold shrink-0">
                        [{actorName}]
                      </span>
                      <span className="text-[#8C9895] shrink-0">
                        {isBan ? 'BANNED' : 'PICKED'}
                      </span>
                      <strong className="text-[#EAF3F1] truncate">
                        {GAME_METADATA[entry.gameId].name}
                      </strong>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Pre-Match Rival Chat Floating Panel */}
      {preChatOpen && onSendChat && (
        <div className="fixed bottom-4 right-4 z-50 w-80 max-w-[92vw] rounded-2xl bg-[#101615]/95 backdrop-blur-md border border-[#246E61] p-3.5 shadow-2xl flex flex-col gap-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#EAF3F1] inline-flex items-center gap-1.5">
              <span>{opponentCountry?.countryFlag ?? '💬'}</span>
              <span>Rival Chat · {opponentName}</span>
            </span>
            <button
              type="button"
              onClick={() => setPreChatOpen(false)}
              className="text-[#8C9895] hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="max-h-44 overflow-y-auto space-y-1.5 text-xs bg-[#0B0F0E] rounded-xl p-2.5 border border-white/10">
            {messages.length === 0 ? (
              <p className="text-[#8C9895] text-center py-4">Say hi before the series starts!</p>
            ) : (
              messages.map((m) => (
                <div key={m.id} className="leading-snug break-words">
                  {m.sender === 'system' ? (
                    <span className="text-[11px] text-[#8C9895] italic">• {m.text}</span>
                  ) : (
                    <>
                      <span
                        className={`font-bold mr-1.5 ${
                          m.sender === 'you' ? 'text-[#2EE6C5]' : 'text-[#F6B02C]'
                        }`}
                      >
                        {m.senderFlag ? `${m.senderFlag} ` : ''}
                        {m.sender === 'you' ? 'You' : m.senderName}:
                      </span>
                      <span className="text-[#EAF3F1]">{m.text}</span>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
          {onSendEmote && (
            <div className="grid grid-cols-4 gap-1">
              {['GG', 'Nice!', '🔥', '👀'].map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => onSendEmote(em)}
                  className="h-7 rounded-lg bg-[#141A18] hover:bg-[#1C2421] border border-white/10 text-[11px] font-bold text-[#EAF3F1] cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = preChatInput.trim();
              if (!clean) return;
              onSendChat(clean);
              setPreChatInput('');
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              maxLength={200}
              value={preChatInput}
              onChange={(e) => setPreChatInput(e.target.value)}
              placeholder="Say hi…"
              className="flex-1 h-8 rounded-lg bg-[#0B0F0E] border border-white/15 px-2.5 text-xs text-white focus:border-[#2EE6C5] focus:outline-none"
            />
            <button
              type="submit"
              className="w-8 h-8 rounded-lg bg-[#2EE6C5] text-[#0D1110] flex items-center justify-center cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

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
