import { GAME_METADATA, GameId, PlayerRole, ReactionId, SeriesScores } from '@tworivals/shared';
import { Volume2, VolumeX, LogOut, HelpCircle, Clock, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { sound } from '../lib/sound';
import { GameUiProvider } from './games/GameShell';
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
];

const GAME_TUTORIALS: Record<GameId, string> = {
  chess: 'Tap or drag a piece to move. Legal targets show dots; captures show rings. Clocks tick after Move 1.',
  connect_4: 'Drop discs into columns 1–7 to connect four in a row. Toggle Threat Hint or Pop-Out mode in settings.',
  tic_tac_toe: 'Place your mark on the 3×3 grid. Try Fading Marks (max 3 per player) to eliminate draws!',
  matching_fruit: 'Flip two cards to find pairs. Matching earns an extra turn; use the 1s Peek before your first move!',
  wordle_race: 'Race to guess the 5-letter word in 6 tries. Green = exact spot, amber = wrong spot. Opp grid hides letters.',
  dots_and_boxes: 'Draw lines between dots. Closing the 4th side claims the box and grants an extra turn.',
  rps: 'Pick Rock (1), Paper (2), or Scissors (3) before the timer runs out. Ties replay without using a round.',
  mini_battleship: 'Place 3 ships (press R to rotate), then fire across Enemy waters. Hits grant a bonus shot!',
  greed_dice: 'Roll to build your turn pot or Bank to save points. Avoid each round’s bust number; first to 50 wins!',
  gods_trump_clash: 'Choose a Deity and optional Relic to compete on the active trait. Class advantage gives +10!',
};

export function GameArena({
  gameId,
  publicState,
  yourRole,
  opponentName,
  seriesScores,
  lastReaction,
  turnDeadlineMs,
  opponentStatus,
  isBot = false,
  onMove,
  onReaction,
  onRevealComplete,
  onSeriesRematch,
  onLeave,
}: {
  gameId: GameId;
  publicState: any;
  yourRole: PlayerRole;
  opponentName: string;
  seriesScores: SeriesScores;
  lastReaction: string | null;
  turnDeadlineMs?: number | null;
  opponentStatus?: { status: 'active' | 'reconnecting' | 'left'; graceSec?: number };
  isBot?: boolean;
  onMove: (move: unknown) => void;
  onReaction: (r: ReactionId) => void;
  onRevealComplete?: () => void;
  onSeriesRematch?: () => void;
  onLeave: () => void;
}) {
  const [muted, setMuted] = useState(sound.muted);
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
        gameId !== 'wordle_race'
      ) {
        lastTickSecRef.current = rem;
        sound.lowTimeTick();
      }
    };
    update();
    const id = window.setInterval(update, 350);
    return () => window.clearInterval(id);
  }, [turnDeadlineMs, publicState?.winner, publicState?.turn, yourRole, gameId]);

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
    sound.tick();
    onReaction(id);
    setSentReaction(label);
    setReactionCooldown(true);
    setTimeout(() => setSentReaction(null), 1800);
    setTimeout(() => setReactionCooldown(false), 2000);
  };

  const isChess = gameId === 'chess';
  const isWordle = gameId === 'wordle_race';
  const showGlobalTurnClock = !isChess && !isWordle && !publicState?.winner && turnSecLeft !== null;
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

  return (
    <GameUiProvider sentReaction={sentReaction} lastReaction={lastReaction}>
      <div className="max-w-5xl w-full text-[#F3F6F5] font-inter">
        {/* Unified Top Header Bar (identical across every game) */}
        <header className="flex items-center justify-between gap-3 pb-3 mb-1">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#141918] border border-[#252D2B] text-xs font-bold text-[#F3F6F5]">
              <span className="w-2 h-2 rounded-full bg-[#E8A838] shrink-0" aria-hidden="true" />
              <span>{modeLabel}</span>
            </div>

            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#141918] border border-[#252D2B] text-xs font-semibold tabular-nums">
              <span className="text-[#32E6C5]">You {seriesScores[yourRole]}</span>
              <span className="text-[#8C9895]">–</span>
              <span className="text-[#E8A838]">
                {seriesScores[oppRole]} {opponentName}
              </span>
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
            <button
              type="button"
              onClick={handleLeaveClick}
              aria-label={confirmLeave ? 'Confirm leave match' : 'Leave match'}
              title={confirmLeave ? 'Click again to leave' : 'Leave match'}
              className={
                confirmLeave
                  ? 'px-3 h-10 rounded-[10px] bg-[#251312] border border-[#F26457] text-[#F26457] text-xs font-bold flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F26457] transition-colors duration-150 cursor-pointer'
                  : 'w-10 h-10 rounded-[10px] border border-[#252D2B] bg-[#141918] hover:border-[#E8A838] text-[#E8A838] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A838] transition-colors duration-150 cursor-pointer'
              }
            >
              {confirmLeave ? <span>Leave?</span> : <LogOut className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Opponent Disconnect Countdown Banner */}
        {opponentStatus?.status === 'reconnecting' && (
          <div
            role="alert"
            aria-live="assertive"
            className="mb-3 rounded-[12px] bg-[#241C0E] border border-[#E8A838]/60 px-4 py-2 text-xs font-semibold text-[#E8A838] flex items-center justify-center gap-2"
          >
            <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {opponentName} disconnected, waiting {opponentStatus.graceSec ?? 20}s…
            </span>
          </div>
        )}

        {/* First-time How-To-Play Tutorial Tooltip */}
        {showTutorial && (
          <div className="mb-3 rounded-[14px] bg-[#141918] border border-[#246E61] px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
            <div>
              <span className="font-bold text-[#32E6C5] mr-1.5">How to play:</span>
              <span className="text-[#F3F6F5]">{GAME_TUTORIALS[gameId]}</span>
            </div>
            <button
              type="button"
              onClick={dismissTutorial}
              className="shrink-0 px-3 py-1 rounded-[8px] bg-[#32E6C5] text-[#0B1210] font-bold text-[11px] cursor-pointer"
            >
              Got it
            </button>
          </div>
        )}

        <div className="pt-1">
          {gameId === 'gods_trump_clash' && (
            <GodsTrumpClashBoard
              state={publicState}
              yourRole={yourRole}
              opponentName={opponentName}
              onLeave={onLeave}
              onRevealComplete={onRevealComplete}
              onMove={handleMove}
            />
          )}
          {gameId === 'tic_tac_toe' && (
            <TicTacToeBoard
              state={publicState}
              yourRole={yourRole}
              opponentName={opponentName}
              onLeave={onLeave}
              onRevealComplete={onRevealComplete}
              onMove={(m) =>
                m && typeof m === 'object' && 'action' in (m as Record<string, unknown>) && (m as { action: string }).action === 'restart' && !isBot
                  ? handleHumanOrBotRematch(m)
                  : handleMove(m)
              }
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
          {gameId === 'rps' && (
            <RpsBoard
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
          {gameId === 'chess' && (
            <ChessBoard
              state={publicState}
              yourRole={yourRole}
              opponentName={opponentName}
              seriesScores={seriesScores}
              lastReaction={lastReaction}
              muted={muted}
              onToggleMute={toggleMute}
              onReaction={onReaction}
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
          {gameId === 'wordle_race' && (
            <WordleRaceBoard
              state={publicState}
              yourRole={yourRole}
              opponentName={opponentName}
              onLeave={onLeave}
              onRevealComplete={onRevealComplete}
              onMove={handleMove}
            />
          )}
        </div>

        {/* Shared Quick Reactions Bar Across ALL Games */}
        {!(isWordle && publicState?.winner) && (
          <div
            aria-label="Quick chat reactions"
            className="flex flex-wrap items-center justify-center gap-2.5 px-5 pb-4 pt-4"
          >
            {REACTIONS.map((r) => (
              <button
                key={r.id}
                type="button"
                disabled={reactionCooldown}
                onClick={() => handleReactionClick(r.id, r.label)}
                className="h-10 px-4 rounded-full bg-[#141918] hover:bg-[#1C2321] disabled:opacity-45 border border-[#252D2B] hover:border-[#32E6C5]/50 text-xs font-semibold text-[#F3F6F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#32E6C5] transition-colors duration-150 active:scale-95 cursor-pointer"
              >
                {r.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </GameUiProvider>
  );
}
