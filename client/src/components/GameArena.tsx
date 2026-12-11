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

  const isGreedDice = gameId === 'greed_dice';
  const isConnect4 = gameId === 'connect_4';
  const round = typeof publicState?.round === 'number' ? publicState.round : 1;

  return (
    <div
      className={
        isGreedDice
          ? 'max-w-2xl w-full text-white'
          : isConnect4
          ? 'max-w-3xl w-full text-white'
          : 'max-w-4xl w-full rounded-3xl bg-[#070E1D]/95 border border-white/[0.08] shadow-[0_28px_70px_-15px_rgba(0,0,0,0.85)] overflow-hidden'
      }
    >
      {/* Compact Header */}
      <header
        className={`flex items-center justify-between ${
          isGreedDice
            ? 'pb-4'
            : isConnect4
            ? 'pb-4 mb-2 border-b border-white/[0.08]'
            : 'px-5 sm:px-7 py-3.5 border-b border-white/[0.06]'
        }`}
      >
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
            {GAME_METADATA[gameId].name}
          </h2>
          {isGreedDice ? (
            <p className="text-xs font-medium text-[#8AA39B]">
              Round {round} · Series {seriesScores[yourRole]}–{seriesScores[oppRole]}
            </p>
          ) : isConnect4 ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1B2B48]/80 border border-[#3B82F6]/40 text-xs font-semibold text-blue-100">
                <span className="w-2.5 h-2.5 rounded-full bg-[#3B82F6] shadow-[0_0_6px_rgba(59,130,246,0.8)]" />
                You: {seriesScores[yourRole]}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#3B1E1C]/80 border border-[#EF4444]/40 text-xs font-semibold text-red-100">
                <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444] shadow-[0_0_6px_rgba(239,68,68,0.8)]" />
                {opponentName}: {seriesScores[oppRole]}
              </span>
            </div>
          ) : (
            <p className="text-xs text-navy-300 flex items-center gap-1.5">
              <span>Series</span>
              <span className="font-semibold text-blue-300">You {seriesScores[yourRole]}</span>
              <span className="text-navy-500">–</span>
              <span className="font-semibold text-coral-300">
                {seriesScores[oppRole]} {opponentName}
              </span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {lastReaction && !isGreedDice && (
            <span
              role="status"
              aria-live="polite"
              className="px-2.5 py-0.5 rounded-full bg-coral-500/15 text-coral-200 text-xs font-semibold motion-safe:animate-bounce"
            >
              {opponentName}: {lastReaction.toUpperCase()}
            </span>
          )}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            className={
              isGreedDice
                ? 'w-9 h-9 rounded-lg border border-white/15 bg-white/[0.03] hover:bg-white/[0.08] text-[#B8CCC5] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B82E] transition'
                : isConnect4
                ? 'w-9 h-9 rounded-lg text-[#B5AAA0] hover:text-white hover:bg-white/[0.06] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition'
                : 'p-2 rounded-lg text-navy-200 hover:text-white hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition'
            }
            title={muted ? 'Unmute' : 'Mute'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onLeave}
            aria-label="Leave match"
            className={
              isGreedDice
                ? 'w-9 h-9 rounded-lg border border-white/15 bg-white/[0.03] hover:bg-white/[0.08] text-[#B8CCC5] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B82E] transition'
                : isConnect4
                ? 'w-9 h-9 rounded-lg text-[#E07A5F] hover:text-coral-200 hover:bg-white/[0.06] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-400 transition'
                : 'p-2 rounded-lg text-coral-300 hover:text-coral-200 hover:bg-coral-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-400 transition'
            }
            title="Leave match"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className={isGreedDice || isConnect4 ? 'pt-2' : 'px-5 sm:px-8 py-6'}>
        {gameId === 'gods_trump_clash' && <GodsTrumpClashBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'tic_tac_toe' && <TicTacToeBoard state={publicState} yourRole={yourRole} onMove={handleMove} />}
        {gameId === 'connect_4' && (
          <Connect4Board
            state={publicState}
            yourRole={yourRole}
            opponentName={opponentName}
            onMove={handleMove}
          />
        )}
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

      {!isGreedDice && (
        <div
          aria-label="Quick chat reactions"
          className="flex flex-wrap items-center justify-center gap-2 px-5 pb-5 pt-1"
        >
          {REACTIONS.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onReaction(r.id)}
              className="px-3 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.09] text-[11px] font-semibold text-navy-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition active:scale-95"
            >
              {r.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
