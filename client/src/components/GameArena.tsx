import { GAME_METADATA, GameId, PlayerCountry, PlayerRole, ReactionId, SeriesProgress, SeriesScores } from '@tworivals/shared';
import { Volume2, VolumeX, LogOut, HelpCircle, Clock, WifiOff, Eye, FlaskConical } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { sound } from '../lib/sound';
import { soundEngine } from '../lib/soundEngine';
import { getBotChatReply, pickBotBanter } from '../lib/botBanter';
import { ChatMessage, RivalChatDock } from './RivalChatDock';
import { TextDecode } from './MotionPrimitives';
import { GameSvgIcon } from './GameSvgIcon';
import { GAME_THEMES } from '../lib/gameThemes';
import { GameUiProvider, SeriesTrackerStrip } from './games/GameShell';
import { GodsTrumpClashBoard } from './games/GodsTrumpClashBoard';
import { TicTacToeBoard } from './games/TicTacToeBoard';
import { Connect4Board } from './games/Connect4Board';
import { RpsBoard } from './games/RpsBoard';
import { GreedDiceBoard } from './games/GreedDiceBoard';
import { MatchingFruitBoard } from './games/MatchingFruitBoard';
import { ChessBoard } from './games/ChessBoard';
import { DotsAndBoxesBoard } from './games/DotsAndBoxesBoard';
import { MiniBattleshipBoard } from './games/MiniBattleshipBoard';
import { WordleRaceBoard } from './games/WordleRaceBoard';

const REACTIONS: { id: ReactionId; label: string }[] = [
  { id: 'gg', label: 'GG' },
  { id: 'nice', label: 'Nice!' },
  { id: 'close', label: 'Close!' },
  { id: 'wow', label: 'Wow!' },
  { id: 'nice', label: '🔥' },
  { id: 'wow', label: '👀' },
];

const GAME_TUTORIAL_STEPS: Record<GameId, [string, string, string]> = {
  chess: [
    'Tap or drag pieces to move; dots show legal squares.',
    'Clocks start ticking after Move 1 with increment.',
    'Checkmate, stalemate, or flagging decides the match.',
  ],
  connect_4: [
    'Pick columns 1–7 to drop a disc to the lowest slot.',
    'Optional Threat Hint marks winning/blocking columns.',
    'Connect four in a row—or try Pop-Out mode!',
  ],
  tic_tac_toe: [
    'Place X or O on the 3×3 grid before the turn clock ends.',
    'Classic draws replay cleanly with X alternating.',
    'Try Fading Marks (max 3 per side) so no game ties!',
  ],
  matching_fruit: [
    'Use the 1s Peek power-up before your first flip.',
    'Match two cards to score a point and earn a go-again.',
    'Most claimed pairs when all cards open wins.',
  ],
  wordle_race: [
    'Type a 5-letter word to match the secret target.',
    'Mint = right spot, Amber = wrong spot, Slate = absent.',
    'First to solve—or most unique greens in 2:00—wins!',
  ],
  dots_and_boxes: [
    'Draw horizontal or vertical lines between dots.',
    'Closing the 4th side claims the box and grants a bonus turn.',
    'Most claimed boxes when all grids close wins.',
  ],
  rps: [
    'Lock Rock (1), Paper (2), or Scissors (3) quickly.',
    'Both throws reveal together after a 3-2-1 countdown.',
    'Ties replay without spending a round; first to clinch wins!',
  ],
  mini_battleship: [
    'Place 3 ships (press R to rotate) or hit Randomize.',
    'Fire at Enemy waters—hits grant bonus shots; 1× Sonar & 1× Salvo!',
    'Sink all 7 enemy ship segments first to win.',
  ],
  greed_dice: [
    'Roll the die to accumulate turn points in your pot.',
    'Bank before rolling the round’s bust number (1→6 cycling).',
    'First player to reach 50 points wins immediately!',
  ],
  gods_trump_clash: [
    'Pick a Deity and optional 1× Relic matching the active trait.',
    '6-Class Wheel adds +8 (Cosmic→Mystic→Villain→Warrior→Beast→Elemental).',
    'Win points + tied pots; uncatchable majority lead wins!',
  ],
};

function buildShareText(
  gameId: GameId,
  publicState: any,
  yourRole: PlayerRole,
  opponentName: string
): string | undefined {
  if (!publicState?.winner) return undefined;
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const result =
    publicState.winner === 'draw' ? 'Draw' : publicState.winner === yourRole ? 'Win' : 'Loss';
  if (gameId === 'wordle_race' && Array.isArray(publicState.myGuesses)) {
    const grid = (publicState.myGuesses as { evals: string[] }[])
      .map((g) =>
        g.evals.map((e) => (e === 'correct' ? '🟩' : e === 'present' ? '🟨' : '⬛')).join('')
      )
      .join('\n');
    return `TwoRivals Wordle Race (${result} · ${publicState.myGuesses.length}/6)\n${grid}`;
  }
  if (gameId === 'mini_battleship' && Array.isArray(publicState.myShots)) {
    const hits = publicState.myShots.filter((s: any) => s.hit).length;
    const shots = publicState.myShots.length;
    return `TwoRivals Mini Battleship vs ${opponentName} — ${result}\n${hits} hits in ${shots} shots`;
  }
  if (gameId === 'rps' && Array.isArray(publicState.history)) {
    const strip = publicState.history
      .map((h: any) => (h === 'draw' ? '🟨' : h === yourRole ? '🟩' : '🟥'))
      .join('');
    return `TwoRivals RPS vs ${opponentName} — ${result} (${publicState.scores?.[yourRole] ?? 0}-${publicState.scores?.[oppRole] ?? 0})\n${strip}`;
  }
  return `TwoRivals ${GAME_METADATA[gameId].name} vs ${opponentName} — ${result}`;
}

export function GameArena({
  gameId,
  publicState,
  yourRole,
  opponentName,
  yourCountry,
  opponentCountry,
  seriesScores,
  sessionScores,
  seriesProgress,
  seriesWinner,
  lastGameWinner,
  rematchVotes,
  lastReaction,
  incomingChat,
  initialMessages = [],
  incomingEmote,
  turnDeadlineMs,
  opponentStatus,
  isBot = false,
  onMove,
  onReaction,
  onSendChat,
  onSendEmote,
  onRevealComplete,
  onSeriesRematch,
  onNextSeriesGame,
  onSimOutcome,
  onLeave,
}: {
  gameId: GameId;
  publicState: any;
  yourRole: PlayerRole;
  opponentName: string;
  yourCountry?: PlayerCountry | null;
  opponentCountry?: PlayerCountry | null;
  seriesScores: SeriesScores;
  sessionScores?: SeriesScores;
  seriesProgress?: SeriesProgress | null;
  seriesWinner?: PlayerRole | null;
  lastGameWinner?: PlayerRole | 'draw' | null;
  rematchVotes?: PlayerRole[];
  lastReaction: string | null;
  incomingChat?: { from?: string; senderName: string; senderFlag?: string; text: string; ts: number } | null;
  initialMessages?: ChatMessage[];
  incomingEmote?: { emote: string; ts: number } | null;
  turnDeadlineMs?: number | null;
  opponentStatus?: { status: 'active' | 'reconnecting' | 'left'; graceSec?: number };
  isBot?: boolean;
  onMove: (move: unknown) => void;
  onReaction: (r: ReactionId) => void;
  onSendChat?: (text: string) => void;
  onSendEmote?: (emote: string) => void;
  onRevealComplete?: () => void;
  onSeriesRematch?: () => void;
  onNextSeriesGame?: () => void;
  onSimOutcome?: (outcome: 'win' | 'loss' | 'draw') => void;
  onLeave: () => void;
}) {
  const [muted, setMuted] = useState(sound.muted);
  const [testControlsOpen, setTestControlsOpen] = useState(false);
  const [highContrast, setHighContrast] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tworivals:hc') === '1';
    } catch {
      return false;
    }
  });
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [sentReaction, setSentReaction] = useState<string | null>(null);
  const [reactionCooldown, setReactionCooldown] = useState(false);
  const [showTutorial, setShowTutorial] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`tworivals:tutorial_seen:${gameId}`) !== '1';
    } catch {
      return false;
    }
  });
  const [turnSecLeft, setTurnSecLeft] = useState<number | null>(null);
  const lastTickSecRef = useRef<number | null>(null);
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';

  // Live Chat, Floating Emote/Banter Speech Pills & Odometer Score tracking
  const [chatMuted, setChatMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tworivals:chat_muted') === '1';
    } catch {
      return false;
    }
  });
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const seededInitialChatRef = useRef<boolean>(initialMessages.length > 0);
  useEffect(() => {
    if (!seededInitialChatRef.current && initialMessages.length > 0) {
      seededInitialChatRef.current = true;
      setMessages((prev) => [...initialMessages, ...prev].slice(-50));
    }
  }, [initialMessages]);
  const [floatingYouBubble, setFloatingYouBubble] = useState<{ key: number; text: string } | null>(null);
  const [floatingRivalBubble, setFloatingRivalBubble] = useState<{ key: number; text: string } | null>(null);
  const prevGameIdRef = useRef<GameId | null>(null);
  const prevWinnerLoggedRef = useRef<string | null>(null);
  const prevScoresRef = useRef<SeriesScores>(seriesScores);
  const prevCheckRef = useRef<boolean>(false);
  const prevSunkCountRef = useRef<number>(0);

  const pushMessage = useCallback((msg: Omit<ChatMessage, 'id' | 'ts'>) => {
    setMessages((prev) => [
      ...prev.slice(-49),
      { ...msg, id: `${Date.now()}-${Math.random()}`, ts: Date.now() },
    ]);
  }, []);

  const showRivalSpeech = useCallback(
    (text: string, alsoLogToChat = true) => {
      if (chatMuted) return;
      const key = Date.now() + Math.random();
      setFloatingRivalBubble({ key, text });
      window.setTimeout(() => {
        setFloatingRivalBubble((cur) => (cur?.key === key ? null : cur));
      }, 3200);
      if (alsoLogToChat) {
        pushMessage({ sender: 'rival', senderName: opponentName, text });
      }
    },
    [chatMuted, opponentName, pushMessage]
  );

  // Odometer score flip sound + Match Point bass pulse
  useEffect(() => {
    const yourDiff = seriesScores[yourRole] !== prevScoresRef.current[yourRole];
    const oppDiff = seriesScores[oppRole] !== prevScoresRef.current[oppRole];
    if (yourDiff || oppDiff) {
      soundEngine.odometerDing();
      prevScoresRef.current = { ...seriesScores };
    }
  }, [seriesScores, yourRole, oppRole]);

  // Log Game start & Match Point trigger
  useEffect(() => {
    if (prevGameIdRef.current !== gameId) {
      prevGameIdRef.current = gameId;
      prevWinnerLoggedRef.current = null;
      prevCheckRef.current = false;
      prevSunkCountRef.current = 0;
      const gameTitle = GAME_METADATA[gameId]?.name ?? gameId;
      pushMessage({
        sender: 'system',
        senderName: 'System',
        text: seriesProgress?.isDraftSeries
          ? `Game ${seriesProgress.currentGameIndex + 1} · ${gameTitle} started`
          : `${gameTitle} started`,
      });
      if (
        isBot &&
        seriesProgress?.isDraftSeries &&
        (seriesScores[yourRole] === seriesProgress.neededWins - 1 ||
          seriesScores[oppRole] === seriesProgress.neededWins - 1)
      ) {
        const line = pickBotBanter('game_match_point', { gameName: gameTitle });
        if (line) {
          soundEngine.matchPointSwell();
          showRivalSpeech(line);
        }
      }
    }
  }, [gameId, seriesProgress, isBot, seriesScores, yourRole, oppRole, pushMessage, showRivalSpeech]);

  // Context-aware in-game AtlasBot banter triggers (check, Battleship sunk, match end, stolen pick)
  useEffect(() => {
    if (!isBot || !publicState) return;
    const gameName = GAME_METADATA[gameId]?.name ?? gameId;

    if (gameId === 'chess' && Boolean(publicState.inCheck) && !prevCheckRef.current) {
      prevCheckRef.current = true;
      const line = pickBotBanter('game_big_swing', { gameName });
      if (line) {
        soundEngine.banterPing();
        showRivalSpeech(line);
      }
    } else if (gameId === 'chess' && !publicState.inCheck) {
      prevCheckRef.current = false;
    }

    if (gameId === 'mini_battleship' && Array.isArray(publicState.oppShipsSunk)) {
      const sunkCount = publicState.oppShipsSunk.length;
      if (sunkCount > prevSunkCountRef.current) {
        prevSunkCountRef.current = sunkCount;
        const line = pickBotBanter('game_close_call', { gameName });
        if (line) {
          soundEngine.banterPing();
          showRivalSpeech(line);
        }
      }
    }

    if (publicState.winner && prevWinnerLoggedRef.current !== String(publicState.winner)) {
      prevWinnerLoggedRef.current = String(publicState.winner);
      const outcomeText =
        publicState.winner === yourRole
          ? `You won ${gameName}`
          : publicState.winner === oppRole
            ? `${opponentName} won ${gameName}`
            : `${gameName} ended in a Draw`;
      pushMessage({ sender: 'system', senderName: 'System', text: outcomeText });

      const pickedBy = seriesProgress?.pickedBy[seriesProgress.currentGameIndex];
      const stolePick =
        publicState.winner === yourRole &&
        pickedBy !== undefined &&
        pickedBy !== 'decider' &&
        pickedBy !== yourRole;
      const trigger = stolePick
        ? 'game_stolen_pick'
        : publicState.winner === yourRole
          ? 'game_win'
          : 'game_loss';
      const line = pickBotBanter(trigger, { gameName }, true);
      if (line) {
        window.setTimeout(() => {
          soundEngine.banterPing();
          showRivalSpeech(line);
        }, 700);
      }
    }
  }, [
    isBot,
    publicState,
    gameId,
    yourRole,
    oppRole,
    opponentName,
    seriesProgress,
    pushMessage,
    showRivalSpeech,
  ]);

  // Human 1v1 incoming chat & emote listeners
  useEffect(() => {
    if (!incomingChat) return;
    if (incomingChat.from === 'system') {
      pushMessage({
        sender: 'system',
        senderName: 'System',
        text: incomingChat.text,
      });
      return;
    }
    if (!chatMuted) {
      soundEngine.chatPop();
      showRivalSpeech(incomingChat.text, false);
    }
    pushMessage({
      sender: 'rival',
      senderName: incomingChat.senderName || opponentName,
      senderFlag: incomingChat.senderFlag ?? opponentCountry?.countryFlag,
      text: incomingChat.text,
    });
  }, [incomingChat, chatMuted, opponentName, opponentCountry?.countryFlag, pushMessage, showRivalSpeech]);

  useEffect(() => {
    if (!incomingEmote) return;
    if (!chatMuted) {
      soundEngine.emoteSparkle();
      showRivalSpeech(incomingEmote.emote, false);
    }
  }, [incomingEmote, chatMuted, showRivalSpeech]);

  const toggleChatMute = () => {
    setChatMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('tworivals:chat_muted', next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const handleSendChat = (text: string) => {
    pushMessage({
      sender: 'you',
      senderName: 'You',
      senderFlag: yourCountry?.countryFlag,
      text,
    });
    soundEngine.chatPop();
    onSendChat?.(text);

    if (isBot && !chatMuted) {
      const reply = getBotChatReply(text);
      if (reply) {
        const delay = 600 + Math.floor(Math.random() * 500);
        window.setTimeout(() => {
          soundEngine.chatPop();
          showRivalSpeech(reply);
        }, delay);
      }
    }
  };

  useEffect(() => {
    try {
      const seen = localStorage.getItem(`tworivals:tutorial_seen:${gameId}`) === '1';
      setShowTutorial(!seen);
    } catch {
      setShowTutorial(false);
    }
  }, [gameId]);

  const dismissTutorial = () => {
    setShowTutorial(false);
    try {
      localStorage.setItem(`tworivals:tutorial_seen:${gameId}`, '1');
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (!turnDeadlineMs || publicState?.winner) {
      setTurnSecLeft(null);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((turnDeadlineMs - Date.now()) / 1000));
      setTurnSecLeft(rem);
      if (
        rem > 0 &&
        rem <= 5 &&
        rem !== lastTickSecRef.current &&
        publicState?.turn === yourRole &&
        gameId !== 'chess' &&
        gameId !== 'wordle_race' &&
        gameId !== 'rps'
      ) {
        lastTickSecRef.current = rem;
        sound.lowTimeTick();
      }
    };
    update();
    const id = window.setInterval(update, 350);
    return () => window.clearInterval(id);
  }, [turnDeadlineMs, publicState?.winner, publicState?.turn, yourRole, gameId]);

  const toggleHighContrast = () => {
    setHighContrast((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('tworivals:hc', next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const shareText = useMemo(
    () => buildShareText(gameId, publicState, yourRole, opponentName),
    [gameId, publicState, yourRole, opponentName]
  );

  const toggleMute = () => {
    sound.muted = !sound.muted;
    setMuted(sound.muted);
  };

  const handleMove = (m: unknown) => {
    if (
      gameId !== 'chess' &&
      gameId !== 'matching_fruit' &&
      gameId !== 'wordle_race' &&
      gameId !== 'dots_and_boxes'
    ) {
      sound.click();
    }
    onMove(m);
  };

  const handleLeaveClick = () => {
    const inProgress = !publicState?.winner;
    if (inProgress && !confirmLeave) {
      setConfirmLeave(true);
      setTimeout(() => setConfirmLeave(false), 3000);
      return;
    }
    setConfirmLeave(false);
    onLeave();
  };

  const handleReactionClick = (id: ReactionId, label: string) => {
    if (reactionCooldown) return;
    soundEngine.emoteSparkle();
    onReaction(id);
    onSendEmote?.(label);
    setSentReaction(label);
    const key = Date.now() + Math.random();
    setFloatingYouBubble({ key, text: label });
    setReactionCooldown(true);
    window.setTimeout(() => {
      setFloatingYouBubble((cur) => (cur?.key === key ? null : cur));
    }, 1600);
    setTimeout(() => setSentReaction(null), 1500);
    setTimeout(() => setReactionCooldown(false), 1500);

    if (isBot && !chatMuted) {
      const reply = getBotChatReply(label);
      if (reply && Math.random() < 0.65) {
        const delay = 650 + Math.floor(Math.random() * 450);
        window.setTimeout(() => {
          soundEngine.banterPing();
          showRivalSpeech(reply);
        }, delay);
      }
    }
  };

  const isChess = gameId === 'chess';
  const isWordle = gameId === 'wordle_race';
  const isPantheon = gameId === 'gods_trump_clash';
  const isBattleship = gameId === 'mini_battleship';
  const isConnect4NoTimer = gameId === 'connect_4' && !publicState?.turnTimerSec;
  const showGlobalTurnClock =
    !isChess &&
    !isWordle &&
    !isPantheon &&
    !isBattleship &&
    !isConnect4NoTimer &&
    !publicState?.winner &&
    turnSecLeft !== null;
  const clockWarning = turnSecLeft !== null && turnSecLeft <= 10;

  let modeLabel = GAME_METADATA[gameId].name;
  if (isChess) {
    modeLabel = `Chess · ${publicState?.timeControl?.label ?? '2+1'} Blitz`;
  } else if (gameId === 'connect_4') {
    modeLabel = `Connect 4 · ${publicState?.mode === 'pop_out' ? 'Pop-Out' : 'Classic'}`;
  } else if (gameId === 'tic_tac_toe') {
    modeLabel = `Tic-Tac-Toe${publicState?.variant === 'fading' ? ' · Fading' : ''}`;
  }

  const handleHumanOrBotRematch = (botMove: unknown) => {
    if (isBot) {
      handleMove(botMove);
    } else if (onSeriesRematch) {
      onSeriesRematch();
    } else {
      handleMove(botMove);
    }
  };

  const needed = seriesProgress?.neededWins ?? 99;
  const yourMatchPoint =
    Boolean(seriesProgress?.isDraftSeries) &&
    seriesScores[yourRole] === needed - 1 &&
    seriesScores[oppRole] < needed;
  const oppMatchPoint =
    Boolean(seriesProgress?.isDraftSeries) &&
    seriesScores[oppRole] === needed - 1 &&
    seriesScores[yourRole] < needed;
  const urgentDangerVignette = oppMatchPoint || (showGlobalTurnClock && clockWarning);

  return (
    <GameUiProvider
      sentReaction={sentReaction}
      lastReaction={lastReaction}
      highContrast={highContrast}
      shareText={shareText}
      seriesProgress={seriesProgress}
      seriesWinner={seriesWinner}
      lastGameWinner={lastGameWinner}
      yourRole={yourRole}
      isBot={isBot}
      rematchVotes={rematchVotes}
      onNextSeriesGame={onNextSeriesGame}
      onSeriesRematch={onSeriesRematch}
    >
      {/* Dynamic Ambient Vignette on Match Point or Low Clock */}
      <AnimatePresence>
        {(yourMatchPoint || urgentDangerVignette) && (
          <motion.div
            key={urgentDangerVignette ? 'danger-vignette' : 'mint-vignette'}
            initial={{ opacity: 0 }}
            animate={{ opacity: [0.06, 0.16, 0.06] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0"
            style={{
              boxShadow: urgentDangerVignette
                ? 'inset 0 0 110px rgba(242, 100, 87, 0.55)'
                : 'inset 0 0 110px rgba(50, 230, 197, 0.45)',
            }}
          />
        )}
      </AnimatePresence>

      {gameId === 'rps' ? (
        <RpsBoard
          state={publicState}
          yourRole={yourRole}
          opponentName={opponentName}
          seriesScores={seriesScores}
          seriesProgress={seriesProgress}
          seriesWinner={seriesWinner}
          lastGameWinner={lastGameWinner}
          turnDeadlineMs={turnDeadlineMs}
          opponentStatus={opponentStatus}
          isBot={isBot}
          muted={muted}
          onToggleMute={toggleMute}
          showRules={showTutorial}
          onToggleRules={() => (showTutorial ? dismissTutorial() : setShowTutorial(true))}
          onDismissRules={dismissTutorial}
          tutorialSteps={GAME_TUTORIAL_STEPS.rps}
          testControlsOpen={testControlsOpen}
          onToggleTestControls={
            isBot && seriesProgress?.isDraftSeries && onSimOutcome
              ? () => setTestControlsOpen((v) => !v)
              : undefined
          }
          onSimOutcome={onSimOutcome}
          sentReaction={sentReaction}
          lastReaction={lastReaction}
          floatingYouBubble={floatingYouBubble}
          floatingRivalBubble={floatingRivalBubble}
          messages={messages}
          chatMuted={chatMuted}
          onToggleChatMute={toggleChatMute}
          onSendChat={handleSendChat}
          onSendEmote={(label) => {
            const found = REACTIONS.find((r) => r.label === label);
            handleReactionClick(found?.id ?? 'gg', label);
          }}
          quickEmotes={REACTIONS.map((r, idx) => ({ id: `${r.id}-${idx}`, label: r.label }))}
          emoteCooldown={reactionCooldown}
          onNextSeriesGame={onNextSeriesGame}
          onLeave={handleLeaveClick}
          confirmLeave={confirmLeave}
          onRevealComplete={onRevealComplete}
          onMove={handleMove}
        />
      ) : gameId === 'tic_tac_toe' ? (
        <TicTacToeBoard
          state={publicState}
          yourRole={yourRole}
          opponentName={opponentName}
          seriesScores={seriesScores}
          seriesProgress={seriesProgress}
          seriesWinner={seriesWinner}
          lastGameWinner={lastGameWinner}
          turnSecLeft={turnSecLeft}
          turnDeadlineMs={turnDeadlineMs}
          opponentStatus={opponentStatus}
          isBot={isBot}
          muted={muted}
          onToggleMute={toggleMute}
          showRules={showTutorial}
          onToggleRules={() => (showTutorial ? dismissTutorial() : setShowTutorial(true))}
          onDismissRules={dismissTutorial}
          tutorialSteps={GAME_TUTORIAL_STEPS.tic_tac_toe}
          testControlsOpen={testControlsOpen}
          onToggleTestControls={
            isBot && seriesProgress?.isDraftSeries && onSimOutcome
              ? () => setTestControlsOpen((v) => !v)
              : undefined
          }
          onSimOutcome={onSimOutcome}
          floatingYouBubble={floatingYouBubble}
          floatingRivalBubble={floatingRivalBubble}
          messages={messages}
          chatMuted={chatMuted}
          onToggleChatMute={toggleChatMute}
          onSendChat={handleSendChat}
          onSendEmote={(label) => {
            const found = REACTIONS.find((r) => r.label === label);
            handleReactionClick(found?.id ?? 'gg', label);
          }}
          quickEmotes={REACTIONS.map((r, idx) => ({ id: `${r.id}-${idx}`, label: r.label }))}
          emoteCooldown={reactionCooldown}
          onNextSeriesGame={onNextSeriesGame}
          onLeave={handleLeaveClick}
          confirmLeave={confirmLeave}
          onRevealComplete={onRevealComplete}
          onMove={(m) =>
            m && typeof m === 'object' && 'action' in (m as Record<string, unknown>) && (m as { action: string }).action === 'restart' && !isBot
              ? handleHumanOrBotRematch(m)
              : handleMove(m)
          }
        />
      ) : gameId === 'chess' ? (
        <ChessBoard
          state={publicState}
          yourRole={yourRole}
          opponentName={opponentName}
          seriesScores={seriesScores}
          seriesProgress={seriesProgress}
          seriesWinner={seriesWinner}
          lastGameWinner={lastGameWinner}
          onNextSeriesGame={onNextSeriesGame}
          opponentStatus={opponentStatus}
          isBot={isBot}
          muted={muted}
          onToggleMute={toggleMute}
          showRules={showTutorial}
          onToggleRules={() => (showTutorial ? dismissTutorial() : setShowTutorial(true))}
          onDismissRules={dismissTutorial}
          tutorialSteps={GAME_TUTORIAL_STEPS.chess}
          lastReaction={lastReaction}
          messages={messages}
          chatMuted={chatMuted}
          onToggleChatMute={toggleChatMute}
          onSendChat={handleSendChat}
          onSendEmote={(label) => {
            const found = REACTIONS.find((r) => r.label === label);
            handleReactionClick(found?.id ?? 'gg', label);
          }}
          quickEmotes={REACTIONS.map((r, idx) => ({ id: `${r.id}-${idx}`, label: r.label }))}
          emoteCooldown={reactionCooldown}
          onReaction={onReaction}
          onLeave={handleLeaveClick}
          confirmLeave={confirmLeave}
          onRevealComplete={onRevealComplete}
          onMove={(m) =>
            m &&
            typeof m === 'object' &&
            'action' in (m as Record<string, unknown>) &&
            (m as { action: string }).action === 'restart' &&
            !isBot
              ? handleHumanOrBotRematch(m)
              : handleMove(m)
          }
        />
      ) : gameId === 'wordle_race' ? (
        <WordleRaceBoard
          state={publicState}
          yourRole={yourRole}
          opponentName={opponentName}
          seriesScores={seriesScores}
          seriesProgress={seriesProgress}
          seriesWinner={seriesWinner}
          lastGameWinner={lastGameWinner}
          isBot={isBot}
          muted={muted}
          onToggleMute={toggleMute}
          showRules={showTutorial}
          onToggleRules={() => (showTutorial ? dismissTutorial() : setShowTutorial(true))}
          onDismissRules={dismissTutorial}
          tutorialSteps={GAME_TUTORIAL_STEPS.wordle_race}
          floatingYouBubble={floatingYouBubble}
          floatingRivalBubble={floatingRivalBubble}
          messages={messages}
          chatMuted={chatMuted}
          onToggleChatMute={toggleChatMute}
          onSendChat={handleSendChat}
          onSendEmote={(label) => {
            const found = REACTIONS.find((r) => r.label === label);
            handleReactionClick(found?.id ?? 'gg', label);
          }}
          quickEmotes={REACTIONS.map((r, idx) => ({ id: `${r.id}-${idx}`, label: r.label }))}
          emoteCooldown={reactionCooldown}
          onReaction={onReaction}
          onNextSeriesGame={onNextSeriesGame}
          onLeave={handleLeaveClick}
          onRevealComplete={onRevealComplete}
          onMove={(m) =>
            m &&
            typeof m === 'object' &&
            'action' in (m as Record<string, unknown>) &&
            (m as { action: string }).action === 'restart' &&
            !isBot
              ? handleHumanOrBotRematch(m)
              : handleMove(m)
          }
        />
      ) : (
      <div
        onTouchStart={(e) => {
          if (e.touches.length === 1 && e.touches[0].clientX < 36) {
            (e.currentTarget as HTMLDivElement).dataset.edgeStartX = String(e.touches[0].clientX);
          } else {
            delete (e.currentTarget as HTMLDivElement).dataset.edgeStartX;
          }
        }}
        onTouchEnd={(e) => {
          const rawStart = (e.currentTarget as HTMLDivElement).dataset.edgeStartX;
          if (!rawStart) return;
          const dx = e.changedTouches[0].clientX - Number(rawStart);
          if (dx > 105) {
            handleLeaveClick();
          }
          delete (e.currentTarget as HTMLDivElement).dataset.edgeStartX;
        }}
        className={`relative z-10 w-full text-[#F3F6F5] font-inter ${
          gameId === 'gods_trump_clash'
            ? 'max-w-[1440px] mx-auto px-4 lg:px-8'
            : 'max-w-5xl'
        }`}
      >
        {/* Unified Top Header Bar (with Odometer Score Flip & Floating Speech Pills) */}
        <header className="relative flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 sm:gap-3 pb-3 mb-1">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-2xl bg-[#141918] border border-white/15">
              <span style={{ color: GAME_THEMES[gameId]?.hex ?? '#E8A838' }} className="shrink-0">
                <GameSvgIcon gameId={gameId} animated className="w-6 h-6" />
              </span>
              <h1 className="font-grotesk text-lg sm:text-xl font-black tracking-tight text-white">
                <TextDecode text={modeLabel} triggerKey={gameId} />
              </h1>
            </div>

            <div className="relative inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#141918] border border-[#252D2B] text-xs font-semibold tabular-nums">
              {seriesProgress?.isDraftSeries && (
                <span className="text-[#8C9895] mr-0.5">
                  {seriesProgress.format.toUpperCase()} Series · Game {seriesProgress.currentGameIndex + 1}/{seriesProgress.selectedGames.length} ·
                </span>
              )}
              <span
                title={yourCountry?.countryName ?? 'You'}
                className="inline-flex items-center gap-1 text-[#32E6C5] overflow-hidden"
              >
                {yourCountry?.countryFlag && <span aria-hidden="true">{yourCountry.countryFlag}</span>}
                <span>You</span>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={`you-${seriesScores[yourRole]}`}
                    initial={{ y: 12, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -12, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                    className="inline-block font-extrabold"
                  >
                    {seriesScores[yourRole]}
                  </motion.span>
                </AnimatePresence>
              </span>
              <span className="text-[#8C9895]">–</span>
              <span
                title={opponentCountry?.countryName ?? opponentName}
                className="inline-flex items-center gap-1 text-[#E8A838] overflow-hidden"
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={`opp-${seriesScores[oppRole]}`}
                    initial={{ y: 12, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -12, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                    className="inline-block font-extrabold"
                  >
                    {seriesScores[oppRole]}
                  </motion.span>
                </AnimatePresence>
                <span>{opponentName}</span>
                {opponentCountry?.countryFlag && (
                  <span aria-hidden="true">{opponentCountry.countryFlag}</span>
                )}
              </span>
              {sessionScores && (sessionScores.A > 0 || sessionScores.B > 0) && (
                <span className="hidden sm:inline-flex items-center pl-2 ml-1 border-l border-[#252D2B] text-[10px] font-bold text-[#8C9895]">
                  Session {sessionScores[yourRole]}–{sessionScores[oppRole]}
                </span>
              )}

              {/* Floating Glass Speech Pills (Your Emote & Rival Banter/Emote) */}
              <AnimatePresence>
                {floatingYouBubble && (
                  <motion.div
                    key={floatingYouBubble.key}
                    initial={{ opacity: 0, y: 6, scale: 0.72 }}
                    animate={{ opacity: 1, y: -32, scale: 1 }}
                    exit={{ opacity: 0, y: -44, scale: 0.9 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                    className="pointer-events-none absolute left-2 top-0 z-30 px-2.5 py-1 rounded-full bg-[#102320]/95 backdrop-blur-md border border-[#32E6C5]/75 text-[11px] font-bold text-[#32E6C5] shadow-lg whitespace-nowrap"
                  >
                    {floatingYouBubble.text}
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {floatingRivalBubble && (
                  <motion.div
                    key={floatingRivalBubble.key}
                    initial={{ opacity: 0, y: 6, scale: 0.72 }}
                    animate={{ opacity: 1, y: -34, scale: 1 }}
                    exit={{ opacity: 0, y: -46, scale: 0.9 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                    className="pointer-events-none absolute right-0 top-0 z-30 max-w-[230px] truncate px-3 py-1 rounded-full bg-[#241D11]/95 backdrop-blur-md border border-[#E8A838]/75 text-[11px] font-semibold text-[#F3F6F5] shadow-lg"
                  >
                    <span className="text-[#E8A838] font-bold mr-1">{opponentName}:</span>
                    {floatingRivalBubble.text}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {showGlobalTurnClock && (
              <div
                aria-label={`Turn timer ${turnSecLeft} seconds`}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold tabular-nums transition-colors duration-150 ${
                  clockWarning
                    ? 'bg-[#251312] border-[#F26457] text-[#F26457] motion-safe:animate-pulse'
                    : 'bg-[#141918] border-[#252D2B] text-[#F3F6F5]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{turnSecLeft}s</span>
              </div>
            )}

            {sentReaction && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#102320] border border-[#246E61] text-[11px] font-bold text-[#32E6C5]">
                You: {sentReaction}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isBot && seriesProgress?.isDraftSeries && onSimOutcome && (
              <button
                type="button"
                onClick={() => setTestControlsOpen((v) => !v)}
                className={`h-10 px-3 rounded-[10px] border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  testControlsOpen
                    ? 'bg-[#241C0E] border-[#E8A838] text-[#E8A838]'
                    : 'bg-[#141918] border-[#252D2B] text-[#8C9895] hover:text-[#F3F6F5]'
                }`}
                title="Toggle Test Controls for fast Series verification"
              >
                <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Test Controls</span>
              </button>
            )}
            {lastReaction && !isChess && (
              <span
                role="status"
                aria-live="polite"
                className="px-2.5 py-1 rounded-full bg-[#141918] border border-[#252D2B] text-[#E8A838] text-xs font-semibold"
              >
                {opponentName}: {lastReaction.toUpperCase()}
              </span>
            )}
            <button
              type="button"
              onClick={toggleHighContrast}
              aria-pressed={highContrast}
              aria-label={highContrast ? 'Disable high-contrast shapes' : 'Enable high-contrast shapes'}
              title="Color-blind / High-contrast shapes"
              className={`w-10 h-10 rounded-[10px] border flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#32E6C5] transition-colors duration-150 cursor-pointer ${
                highContrast
                  ? 'bg-[#241C0E] border-[#E8A838] text-[#E8A838]'
                  : 'bg-[#141918] border-[#252D2B] hover:border-[#3A4743] text-[#8C9895] hover:text-[#F3F6F5]'
              }`}
            >
              <Eye className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => (showTutorial ? dismissTutorial() : setShowTutorial(true))}
              aria-label="How to play"
              title="How to play"
              className={`w-10 h-10 rounded-[10px] border flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#32E6C5] transition-colors duration-150 cursor-pointer ${
                showTutorial
                  ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                  : 'bg-[#141918] border-[#252D2B] hover:border-[#3A4743] text-[#8C9895] hover:text-[#F3F6F5]'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              title={muted ? 'Unmute' : 'Mute'}
              className="w-10 h-10 rounded-[10px] border border-[#252D2B] bg-[#141918] hover:border-[#3A4743] text-[#F3F6F5] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#32E6C5] transition-colors duration-150 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <div className="pl-2 ml-1 border-l border-[#252D2B]/80 flex items-center">
              <button
                type="button"
                onClick={handleLeaveClick}
                aria-label={confirmLeave ? 'Confirm leave match' : 'Leave match'}
                title={confirmLeave ? 'Click again to leave' : 'Leave match'}
                className={
                  confirmLeave
                    ? 'px-3 h-10 rounded-[10px] bg-[#251312] border border-[#F26457] text-[#F26457] text-xs font-bold flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F26457] transition-colors duration-150 cursor-pointer'
                    : 'w-10 h-10 rounded-[10px] border border-[#F26457]/35 bg-[#251312]/60 hover:border-[#F26457] text-[#F26457] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F26457] transition-colors duration-150 cursor-pointer'
                }
              >
                {confirmLeave ? <span>Leave?</span> : <LogOut className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Compact Series Tracker Strip (Draft Series only) */}
        {seriesProgress?.isDraftSeries && (
          <SeriesTrackerStrip
            progress={seriesProgress}
            yourRole={yourRole}
            opponentName={opponentName}
          />
        )}

        {/* Built-In Bot-Test Fast-Forward Controls */}
        {isBot && testControlsOpen && seriesProgress?.isDraftSeries && !publicState?.winner && onSimOutcome && (
          <div className="mb-3 rounded-[12px] bg-[#141918] border border-[#E8A838]/50 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#E8A838] flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5" /> Test Controls (Dev Helper)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSimOutcome('win')}
                className="px-3 py-1 rounded-[8px] bg-[#102320] hover:bg-[#193832] border border-[#32E6C5] text-[#32E6C5] font-bold cursor-pointer"
              >
                Sim Win
              </button>
              <button
                type="button"
                onClick={() => onSimOutcome('loss')}
                className="px-3 py-1 rounded-[8px] bg-[#251312] hover:bg-[#381B1A] border border-[#F26457] text-[#F26457] font-bold cursor-pointer"
              >
                Sim Loss
              </button>
              <button
                type="button"
                onClick={() => onSimOutcome('draw')}
                className="px-3 py-1 rounded-[8px] bg-[#241C0E] hover:bg-[#382B16] border border-[#E8A838] text-[#E8A838] font-bold cursor-pointer"
              >
                Sim Draw
              </button>
            </div>
          </div>
        )}

        {/* Opponent Disconnect Countdown Banner */}
        {opponentStatus?.status === 'reconnecting' && (
          <div
            role="alert"
            aria-live="assertive"
            className="mb-3 rounded-[12px] bg-[#241C0E] border border-[#E8A838]/60 px-4 py-2 text-xs font-semibold text-[#E8A838] flex items-center justify-center gap-2"
          >
            <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {opponentName} disconnected, {opponentStatus.graceSec ?? 3}s to return…
            </span>
          </div>
        )}

        {/* First-time 3-step How-To-Play Tutorial Overlay */}
        {showTutorial && (
          <div className="mb-3 rounded-[14px] bg-[#141918] border border-[#246E61] px-4 py-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#32E6C5]">How {GAME_METADATA[gameId].name} works</span>
              <button
                type="button"
                onClick={dismissTutorial}
                className="shrink-0 px-3 py-1 rounded-[8px] bg-[#32E6C5] text-[#0B1210] font-bold text-[11px] cursor-pointer"
              >
                Got it
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {GAME_TUTORIAL_STEPS[gameId].map((stepText, idx) => (
                <div key={idx} className="rounded-[10px] bg-[#101413] border border-[#222A28] px-2.5 py-2 flex items-start gap-2">
                  <span className="w-4 h-4 rounded-full bg-[#102320] border border-[#246E61] text-[#32E6C5] text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span className="text-[#F3F6F5] leading-snug">{stepText}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="pt-1">
          {gameId === 'gods_trump_clash' && (
            <GodsTrumpClashBoard
              state={publicState}
              yourRole={yourRole}
              opponentName={opponentName}
              turnDeadlineMs={turnDeadlineMs}
              onLeave={onLeave}
              onRevealComplete={onRevealComplete}
              onMove={handleMove}
            />
          )}
          {gameId === 'connect_4' && (
            <Connect4Board
              state={publicState}
              yourRole={yourRole}
              opponentName={opponentName}
              seriesScores={seriesScores}
              onLeave={onLeave}
              onRevealComplete={onRevealComplete}
              onMove={handleMove}
            />
          )}
          {gameId === 'greed_dice' && (
            <GreedDiceBoard
              state={publicState}
              yourRole={yourRole}
              opponentName={opponentName}
              onLeave={onLeave}
              onRevealComplete={onRevealComplete}
              onMove={handleMove}
            />
          )}
          {gameId === 'matching_fruit' && (
            <MatchingFruitBoard
              state={publicState}
              yourRole={yourRole}
              opponentName={opponentName}
              onLeave={onLeave}
              onRevealComplete={onRevealComplete}
              onMove={handleMove}
            />
          )}
          {gameId === 'dots_and_boxes' && (
            <DotsAndBoxesBoard
              state={publicState}
              yourRole={yourRole}
              opponentName={opponentName}
              seriesScores={seriesScores}
              sentReaction={sentReaction}
              lastReaction={lastReaction}
              onLeave={onLeave}
              onRevealComplete={onRevealComplete}
              onMove={handleMove}
            />
          )}
          {gameId === 'mini_battleship' && (
            <MiniBattleshipBoard
              state={publicState}
              yourRole={yourRole}
              opponentName={opponentName}
              seriesScores={seriesScores}
              onLeave={onLeave}
              onRevealComplete={onRevealComplete}
              onMove={handleMove}
            />
          )}
        </div>

        {/* Shared Quick Reactions & Rival Chat Dock */}
        {!(isWordle && publicState?.winner) && (
          <RivalChatDock
            messages={messages}
            opponentName={opponentName}
            chatMuted={chatMuted}
            onToggleChatMute={toggleChatMute}
            onSendChat={handleSendChat}
            onSendEmote={(label) => {
              const found = REACTIONS.find((r) => r.label === label);
              handleReactionClick(found?.id ?? 'gg', label);
            }}
            quickEmotes={REACTIONS.map((r, idx) => ({ id: `${r.id}-${idx}`, label: r.label }))}
            emoteCooldown={reactionCooldown}
          />
        )}
      </div>
      )}
    </GameUiProvider>
  );
}
