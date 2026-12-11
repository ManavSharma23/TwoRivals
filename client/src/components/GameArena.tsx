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
    <div className="max-w-3xl w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-2xl">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div>
          <h2 className="text-lg font-bold text-white">{GAME_METADATA[gameId].name}</h2>
          <p className="text-xs text-slate-400">
            Series: You {seriesScores[yourRole]} - {seriesScores[oppRole]} {opponentName}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {lastReaction && (
            <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold animate-bounce">
              {opponentName}: {lastReaction.toUpperCase()}
            </span>
          )}
          <button onClick={toggleMute} className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300">
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button onClick={onLeave} className="p-2 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="py-2">
        {gameId === 'gods_trump_clash' && <GodsTrumpClashBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'tic_tac_toe' && <TicTacToeBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'connect_4' && <Connect4Board state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'rps' && <RpsBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'greed_dice' && <GreedDiceBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'matching_fruit' && <MatchingFruitBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'chess' && <ChessBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'dots_and_boxes' && <DotsAndBoxesBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'mini_battleship' && <MiniBattleshipBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'wordle_race' && <WordleRaceBoard state={publicState} onMove={handleMove} />}
      </div>

      <div className="flex items-center justify-center gap-2 pt-3 border-t border-slate-800">
        {REACTIONS.map((r) => (
          <button
            key={r.id}
            onClick={() => onReaction(r.id)}
            className="px-3 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
          >
            {r.label}
          </button>
        ))}
      </div>
    </div>
  );
}
