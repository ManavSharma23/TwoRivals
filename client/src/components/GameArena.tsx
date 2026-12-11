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
  onLeave: () => void;
}) {
  const [muted, setMuted] = useState(sound.muted);
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';

  const toggleMute = () => {
    sound.muted = !sound.muted;
    setMuted(sound.muted);
  };

  const handleMove = (m: unknown) => {
    sound.click();
    onMove(m);
  };

  return (
    <div className="max-w-3xl w-full bg-navy-900/90 backdrop-blur-md border border-navy-700/80 rounded-2xl p-6 space-y-5 shadow-navy-card">
      <div className="flex items-center justify-between border-b border-navy-800 pb-3.5">
        <div>
          <h2 className="text-lg font-bold text-white">{GAME_METADATA[gameId].name}</h2>
          <p className="text-xs text-navy-300 mt-0.5 flex items-center gap-1.5">
            <span>Series:</span>
            <span className="font-semibold text-blue-300">You {seriesScores[yourRole]}</span>
            <span className="text-navy-500">-</span>
            <span className="font-semibold text-coral-300">
              {seriesScores[oppRole]} {opponentName}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {lastReaction && (
            <span
              role="status"
              aria-live="polite"
              className="px-3 py-1 rounded-full bg-coral-500/20 border border-coral-400/40 text-coral-200 text-xs font-bold animate-bounce"
            >
              {opponentName}: {lastReaction.toUpperCase()}
            </span>
          )}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            className="p-2 rounded-lg bg-navy-800/90 hover:bg-navy-700 border border-navy-600/80 text-navy-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition"
            title={muted ? 'Unmute' : 'Mute'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onLeave}
            aria-label="Leave match"
            className="p-2 rounded-lg bg-coral-950/80 hover:bg-coral-900 border border-coral-600/60 text-coral-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-400 transition"
            title="Leave match"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="py-2">
        {gameId === 'gods_trump_clash' && <GodsTrumpClashBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'tic_tac_toe' && <TicTacToeBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'connect_4' && <Connect4Board state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'rps' && <RpsBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'greed_dice' && (
          <GreedDiceBoard
            state={publicState}
            yourRole={yourRole}
            opponentName={opponentName}
            onMove={handleMove}
          />
        )}
        {gameId === 'matching_fruit' && <MatchingFruitBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'chess' && <ChessBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'dots_and_boxes' && <DotsAndBoxesBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'mini_battleship' && <MiniBattleshipBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'wordle_race' && <WordleRaceBoard state={publicState} onMove={handleMove} />}
      </div>

      <div
        aria-label="Quick chat reactions"
        className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-navy-800/80"
      >
        <span className="text-[11px] uppercase tracking-wider text-navy-400 font-semibold mr-1">
          React
        </span>
        {REACTIONS.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => onReaction(r.id)}
            className="px-3.5 py-1 rounded-full bg-navy-800/70 hover:bg-navy-700 border border-navy-600/60 hover:border-amber-400/50 text-xs font-semibold text-navy-100 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition active:scale-95"
          >
            {r.label}
          </button>
        ))}
      </div>
    </div>
  );
}
