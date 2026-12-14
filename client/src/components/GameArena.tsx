import { GAME_METADATA, GameId, PlayerRole, ReactionId, SeriesScores } from '@tworivals/shared';
import { Volume2, VolumeX, LogOut } from 'lucide-react';
import { useState } from 'react';
import { sound } from '../lib/sound';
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

export function GameArena({
  gameId,
  publicState,
  yourRole,
  opponentName,
  seriesScores,
  lastReaction,
  onMove,
  onReaction,
  onRevealComplete,
  onLeave,
}: {
  gameId: GameId;
  publicState: any;
  yourRole: PlayerRole;
  opponentName: string;
  seriesScores: SeriesScores;
  lastReaction: string | null;
  onMove: (move: unknown) => void;
  onReaction: (r: ReactionId) => void;
  onRevealComplete?: () => void;
  onLeave: () => void;
}) {
  const [muted, setMuted] = useState(sound.muted);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [sentReaction, setSentReaction] = useState<string | null>(null);
  const [reactionCooldown, setReactionCooldown] = useState(false);
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';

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
    if (
      (gameId === 'matching_fruit' ||
        gameId === 'wordle_race' ||
        gameId === 'dots_and_boxes' ||
        gameId === 'rps' ||
        gameId === 'mini_battleship') &&
      inProgress &&
      !confirmLeave
    ) {
      setConfirmLeave(true);
      setTimeout(() => setConfirmLeave(false), 3000);
      return;
    }
    setConfirmLeave(false);
    onLeave();
  };

  const handleReactionClick = (id: ReactionId, label: string) => {
    if (reactionCooldown) return;
    onReaction(id);
    setSentReaction(label);
    setReactionCooldown(true);
    setTimeout(() => setSentReaction(null), 1800);
    setTimeout(() => setReactionCooldown(false), 2000);
  };

  const isGreedDice = gameId === 'greed_dice';
  const isChess = gameId === 'chess';
  const isWordle = gameId === 'wordle_race';

  let modeLabel = GAME_METADATA[gameId].name;
  if (isChess) {
    modeLabel = `Chess · ${publicState?.timeControl?.label ?? '2+1'} Blitz`;
  } else if (gameId === 'connect_4') {
    modeLabel = `Connect 4 · ${publicState?.mode === 'pop_out' ? 'Pop-Out' : 'Classic'}`;
  }

  return (
    <div className="max-w-5xl w-full text-[#F3F6F5] font-inter">
      {/* Unified Top Header Bar (identical across every game) */}
      <header className="flex items-center justify-between gap-3 pb-4 mb-2">
        <div className="flex items-center gap-2.5 flex-wrap">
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

          {sentReaction && (
            <span className="px-2.5 py-0.5 rounded-full bg-[#102320] border border-[#246E61] text-[11px] font-bold text-[#32E6C5]">
              {sentReaction}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {lastReaction && !isGreedDice && !isChess && (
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

      {!isGreedDice && !isChess && !(isWordle && publicState?.winner) && (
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
  );
}
