import { useEffect, useRef, useState } from 'react';
import { motion, LayoutGroup } from 'framer-motion';
import {
  ALL_GAME_IDS,
  DraftState,
  GAME_METADATA,
  GameId,
  MatchFormat,
  PlayerCountry,
  PlayerRole,
} from '@tworivals/shared';
import { soundEngine } from '../lib/soundEngine';
import { sound } from '../lib/sound';
import { DraftBoard } from './DraftBoard';
import { GameSvgIcon } from './GameSvgIcon';
import type { ChatMessage } from './RivalChatDock';

interface Props {
  initialMode: 'bot_format_select' | 'online_veto';
  draft: DraftState | null;
  yourRole: PlayerRole;
  opponentName: string;
  yourCountry?: PlayerCountry | null;
  opponentCountry?: PlayerCountry | null;
  messages?: ChatMessage[];
  onSendChat?: (text: string) => void;
  onSendEmote?: (emote: string) => void;
  isBot: boolean;
  onSelectBotFormat: (format: MatchFormat) => void;
  onVoteFormat: (format: MatchFormat) => void;
  onDraftAction: (gameId: GameId) => void;
  onDraftControl: (
    action: 'toggle_pause' | 'auto_finish' | 'start_series' | 'reroll_pool'
  ) => void;
  onLeave: () => void;
}

const FORMAT_CARDS: {
  id: MatchFormat;
  title: string;
  subtitle: string;
  detail: string;
  popular?: boolean;
}[] = [
  {
    id: 'bo1',
    title: 'BO1',
    subtitle: 'Sudden Death · First to 1',
    detail: '6 Alternating Bans · 1 Decider',
  },
  {
    id: 'bo3',
    title: 'BO3',
    subtitle: 'Classic Series · First to 2',
    detail: '2 Bans · 2 Picks · 2 Bans · 1 Decider',
    popular: true,
  },
  {
    id: 'bo5',
    title: 'BO5',
    subtitle: 'Full Gauntlet · First to 3',
    detail: '2 Bans · 4 Picks · 1 Decider',
  },
];

const SPRING_FORMAT = { type: 'spring' as const, stiffness: 340, damping: 26 };
const SPRING_POOL = { type: 'spring' as const, stiffness: 320, damping: 28 };

export function DraftChoreography({
  initialMode,
  draft,
  yourRole,
  opponentName,
  yourCountry,
  opponentCountry,
  messages = [],
  onSendChat,
  onSendEmote,
  isBot,
  onSelectBotFormat,
  onVoteFormat,
  onDraftAction,
  onDraftControl,
  onLeave,
}: Props) {
  const [stage, setStage] = useState<'format_select' | 'pool_draw' | 'veto'>(
    initialMode === 'bot_format_select' ? 'format_select' : 'veto'
  );
  const [chosenFormat, setChosenFormat] = useState<MatchFormat | null>(null);
  const [lockedGames, setLockedGames] = useState<GameId[]>([]);
  const [scannerId, setScannerId] = useState<GameId | null>(ALL_GAME_IDS[0]);
  const [dissolvingUnselected, setDissolvingUnselected] = useState(false);
  const [muted, setMuted] = useState(sound.muted);
  const rouletteStartedRef = useRef(false);

  // Kinetic 10 -> 7 Selection Roulette Animation (~2.0s) once server sends draft.pool
  useEffect(() => {
    if (stage !== 'pool_draw' || !draft?.pool || draft.pool.length !== 7) return;
    if (rouletteStartedRef.current) return;
    rouletteStartedRef.current = true;

    const targetPool = draft.pool;
    let tickCount = 0;
    let lockedIdx = 0;
    const lockedSet = new Set<GameId>();

    const id = window.setInterval(() => {
      const unlocked = ALL_GAME_IDS.filter((g) => !lockedSet.has(g));
      if (unlocked.length > 0) {
        const nextScan = unlocked[tickCount % unlocked.length];
        setScannerId(nextScan);
        soundEngine.rouletteTick();
      }
      tickCount++;

      // Lock 1 real pool card every 3 ticks (~210ms * 7 = ~1.47s)
      if (tickCount % 3 === 0 && lockedIdx < targetPool.length) {
        const pickedGame = targetPool[lockedIdx];
        lockedSet.add(pickedGame);
        setLockedGames([...lockedSet]);
        setScannerId(pickedGame);
        soundEngine.rouletteLock(lockedIdx);
        lockedIdx++;

        if (lockedIdx >= targetPool.length) {
          window.clearInterval(id);
          setScannerId(null);
          setDissolvingUnselected(true);
          window.setTimeout(() => {
            soundEngine.whoosh();
            setStage('veto');
          }, 480);
        }
      }
    }, 70);

    return () => window.clearInterval(id);
  }, [stage, draft?.pool]);

  const handleSelectFormat = (fmt: MatchFormat) => {
    if (chosenFormat) return;
    setChosenFormat(fmt);
    soundEngine.formatLock();
    soundEngine.whoosh();
    onSelectBotFormat(fmt);
    window.setTimeout(() => {
      setStage('pool_draw');
    }, 180);
  };

  const skipRoulette = () => {
    if (!draft?.pool) return;
    setLockedGames(draft.pool);
    setScannerId(null);
    soundEngine.whoosh();
    setStage('veto');
  };

  const toggleMute = () => {
    sound.muted = !sound.muted;
    setMuted(sound.muted);
  };

  const isFullViewportVeto = stage === 'veto' && Boolean(draft) && draft?.phase !== 'format_vote';

  return (
    <LayoutGroup>
      {/* Living Obsidian Canvas Background */}
      <div
        className={`relative w-full bg-[#0D1110] text-[#F3F6F5] font-inter ${
          isFullViewportVeto
            ? 'min-h-[100dvh] min-[900px]:h-[100dvh] min-[900px]:overflow-hidden flex flex-col'
            : 'min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 overflow-hidden'
        }`}
        style={{
          backgroundImage: 'radial-gradient(rgba(243, 246, 245, 0.045) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      >
        {/* Slow drifting 3% mint ambient glow */}
        <motion.div
          aria-hidden="true"
          animate={{ x: [-40, 40, -40], y: [-20, 30, -20] }}
          transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute w-[540px] h-[540px] rounded-full bg-[#32E6C5]/[0.035] blur-[110px]"
        />

        <div
          className={
            isFullViewportVeto
              ? 'relative z-10 w-full flex-1 min-h-0 flex flex-col'
              : 'relative z-10 w-full max-w-[1080px] mx-auto'
          }
        >
          {/* STAGE 1: Animated Format Selection */}
          {stage === 'format_select' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={SPRING_FORMAT}
              className="flex flex-col items-center gap-8 py-6"
            >
              <header className="w-full flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-md bg-[#102320] border border-[#246E61] flex items-center justify-center text-[#32E6C5]">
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
                  <span className="font-grotesk font-extrabold text-lg text-[#F3F6F5]">
                    TwoRivals
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted ? 'Unmute' : 'Mute'}
                    className="w-10 h-10 rounded-[10px] bg-[#141918] border border-[#252D2B] text-[#F3F6F5] flex items-center justify-center cursor-pointer"
                  >
                    {muted ? '🔇' : '🔊'}
                  </button>
                  <button
                    type="button"
                    onClick={onLeave}
                    className="px-3.5 h-10 rounded-[10px] bg-[#141918] border border-[#252D2B] hover:border-[#E8A838] text-xs font-bold text-[#E8A838] cursor-pointer"
                  >
                    ← Lobby
                  </button>
                </div>
              </header>

              <div className="text-center space-y-2 max-w-lg">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#102320] border border-[#246E61] text-[11px] font-bold uppercase tracking-[0.16em] text-[#32E6C5]">
                  Draft Battle vs AtlasBot
                </div>
                <h1 className="font-grotesk text-3xl sm:text-4xl font-black tracking-tight text-[#F3F6F5]">
                  Choose Series Format
                </h1>
                <p className="text-xs sm:text-sm text-[#8C9895]">
                  Pick your series length. Seven random arcade games will be drawn for the Pick &amp; Ban arena.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-3xl">
                {FORMAT_CARDS.map((card, idx) => {
                  const isChosen = chosenFormat === card.id;
                  const fadeOther = chosenFormat !== null && !isChosen;

                  return (
                    <motion.button
                      key={card.id}
                      type="button"
                      initial={{ opacity: 0, y: 36 }}
                      animate={{
                        opacity: fadeOther ? 0 : 1,
                        y: 0,
                        scale: isChosen ? 0.96 : fadeOther ? 0.92 : 1,
                      }}
                      transition={{
                        delay: chosenFormat ? 0 : idx * 0.07,
                        ...SPRING_FORMAT,
                      }}
                      whileHover={
                        !chosenFormat
                          ? {
                              scale: 1.04,
                              y: -6,
                              boxShadow: '0 14px 36px -12px rgba(50, 230, 197, 0.28)',
                            }
                          : undefined
                      }
                      whileTap={!chosenFormat ? { scale: 0.96 } : undefined}
                      onClick={() => handleSelectFormat(card.id)}
                      className={`relative rounded-[18px] border p-6 text-left flex flex-col justify-between min-h-[190px] transition-colors cursor-pointer ${
                        isChosen
                          ? 'bg-[#102320] border-[#32E6C5]'
                          : 'bg-[#141918] border-[#252D2B] hover:border-[#32E6C5]'
                      }`}
                    >
                      {card.popular && (
                        <span className="absolute top-4 right-4 px-2.5 py-0.5 rounded-full bg-[#32E6C5] text-[#0B1210] text-[10px] font-black uppercase tracking-wider">
                          Popular
                        </span>
                      )}

                      <div>
                        <motion.div
                          layoutId={isChosen ? 'draft-format-pill' : undefined}
                          className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#101413] border border-[#222A28] text-xs font-black text-[#32E6C5] mb-4"
                        >
                          {isChosen ? `Draft Battle · ${card.title}` : card.title}
                        </motion.div>
                        <h2 className="font-grotesk text-2xl font-extrabold text-[#F3F6F5]">
                          {card.subtitle}
                        </h2>
                      </div>

                      <p className="text-xs text-[#8C9895] pt-4 border-t border-[#222A28]">
                        {card.detail}
                      </p>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* STAGE 2: Kinetic 10 -> 7 Random Pool Selection */}
          {stage === 'pool_draw' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={SPRING_POOL}
              className="flex flex-col items-center gap-6 py-4"
            >
              <div className="flex flex-col items-center gap-3 text-center">
                <motion.div
                  layoutId="draft-format-pill"
                  transition={SPRING_POOL}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#141918] border border-[#252D2B] text-xs font-semibold text-[#F3F6F5]"
                >
                  <span className="w-2 h-2 rounded-full bg-[#E8A838]" />
                  <span>Draft Battle · {(chosenFormat ?? 'bo3').toUpperCase()}</span>
                </motion.div>

                <div className="flex items-center gap-3">
                  <h1 className="font-grotesk text-xl sm:text-2xl font-black uppercase tracking-[0.14em] text-[#F3F6F5]">
                    Drawing 7-Game Draft Pool
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#102320] border border-[#246E61] font-grotesk text-sm font-black text-[#32E6C5] tabular-nums">
                    {lockedGames.length} / 7
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 w-full max-w-4xl">
                {ALL_GAME_IDS.map((gameId) => {
                  const isLocked = lockedGames.includes(gameId);
                  const isScanned = scannerId === gameId;
                  const shouldShrinkOut = dissolvingUnselected && !isLocked;

                  return (
                    <motion.div
                      key={gameId}
                      layoutId={isLocked ? `draft-card-${gameId}` : undefined}
                      animate={{
                        scale: shouldShrinkOut ? 0.84 : isLocked ? 1.02 : 1,
                        opacity: shouldShrinkOut ? 0 : 1,
                      }}
                      transition={SPRING_POOL}
                      className={`relative rounded-[14px] border p-4 min-h-[124px] flex flex-col items-center justify-center text-center overflow-hidden transition-colors ${
                        isLocked
                          ? 'bg-[#102320] border-[#32E6C5]'
                          : 'bg-[#141918] border-[#252D2B]'
                      }`}
                    >
                      {isScanned && (
                        <motion.div
                          layoutId="pool-scanner"
                          transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                          className="absolute inset-0 rounded-[14px] border-2 border-[#32E6C5] bg-[#32E6C5]/10 pointer-events-none"
                        />
                      )}

                      {isLocked && (
                        <motion.span
                          initial={{ scale: 1.35, opacity: 0.4 }}
                          animate={{ scale: 1, opacity: 1 }}
                          className="absolute top-2 right-2 px-1.5 py-0.5 rounded-full bg-[#32E6C5] text-[#0B1210] text-[9px] font-black uppercase"
                        >
                          Pool
                        </motion.span>
                      )}

                      <div className={`mb-2 ${isLocked ? 'text-[#32E6C5]' : 'text-[#8C9895]'}`}>
                        <GameSvgIcon gameId={gameId} className="w-8 h-8" />
                      </div>
                      <div className="font-grotesk font-bold text-xs sm:text-sm text-[#F3F6F5]">
                        {GAME_METADATA[gameId].name}
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {draft?.pool && (
                <button
                  type="button"
                  onClick={skipRoulette}
                  className="px-4 py-1.5 rounded-full bg-[#141918] border border-[#252D2B] hover:border-[#32E6C5]/60 text-xs font-semibold text-[#8C9895] hover:text-[#F3F6F5] transition-colors cursor-pointer"
                >
                  Skip Animation →
                </button>
              )}
            </motion.div>
          )}

          {/* STAGE 3: Pick & Ban Arena (Receives FLIP-morphed cards smoothly!) */}
          {stage === 'veto' && draft && (
            <DraftBoard
              draft={draft}
              yourRole={yourRole}
              opponentName={opponentName}
              yourCountry={yourCountry}
              opponentCountry={opponentCountry}
              messages={messages}
              onSendChat={onSendChat}
              onSendEmote={onSendEmote}
              isBot={isBot}
              skipCoinIntro={initialMode === 'bot_format_select'}
              onVoteFormat={onVoteFormat}
              onDraftAction={onDraftAction}
              onDraftControl={onDraftControl}
              onLeave={onLeave}
            />
          )}
        </div>
      </div>
    </LayoutGroup>
  );
}
