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
  const isConnect4 = gameId === 'connect_4';
  const isMatchingFruit = gameId === 'matching_fruit';
  const isChess = gameId === 'chess';
  const isWordle = gameId === 'wordle_race';
  const isDots = gameId === 'dots_and_boxes';
  const isRps = gameId === 'rps';
  const isMiniBattleship = gameId === 'mini_battleship';
  const isTealTheme = isDots || isRps || isMiniBattleship;
  const isCleanHeader = isGreedDice || isConnect4 || isMatchingFruit || isChess || isTealTheme;
  const round = typeof publicState?.round === 'number' ? publicState.round : 1;
  const fruitScores = publicState?.scores;

  return (
    <div
      className={
        isGreedDice
          ? 'max-w-2xl w-full text-white'
          : isTealTheme
          ? 'max-w-5xl w-full text-[#eaf3ee] font-inter'
          : isChess
          ? 'max-w-4xl w-full text-white'
          : isWordle
          ? 'max-w-3xl w-full rounded-3xl bg-[#1A1C2E]/95 border border-white/10 shadow-[0_28px_70px_-15px_rgba(0,0,0,0.85)] overflow-hidden text-white'
          : isConnect4 || isMatchingFruit
          ? 'max-w-3xl w-full text-white'
          : 'max-w-4xl w-full rounded-3xl bg-[#070E1D]/95 border border-white/[0.08] shadow-[0_28px_70px_-15px_rgba(0,0,0,0.85)] overflow-hidden'
      }
    >
      {/* Compact Header */}
      <header
        className={`flex items-center justify-between gap-3 ${
          isGreedDice
            ? 'pb-4'
            : isTealTheme
            ? 'pb-4 mb-2'
            : isConnect4 || isMatchingFruit || isChess
            ? 'pb-4 mb-3 border-b border-white/[0.08]'
            : 'px-5 sm:px-7 py-3.5 border-b border-white/[0.06]'
        }`}
      >
        <div className="flex items-center gap-3 flex-wrap">
          {isChess ? (
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#161B26] border border-white/15 text-xs font-bold tracking-wide text-white">
              <span className="w-2 h-2 rounded-full bg-[#F5B82E]" aria-hidden="true" />
              Chess · {publicState?.timeControl?.label ?? '2+1'} Blitz
            </span>
          ) : isWordle ? (
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#22253A] border border-white/10 text-xs font-semibold text-blue-200">
                You {seriesScores[yourRole]}
                <span className="text-white/30">–</span>
                <span className="text-coral-200">
                  {seriesScores[oppRole]} {opponentName}
                </span>
              </span>
              {sentReaction && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-500/25 border border-indigo-400/50 text-[11px] font-bold text-indigo-100 motion-safe:animate-bounce">
                  {sentReaction}
                </span>
              )}
            </div>
          ) : isTealTheme ? (
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="font-grotesk text-lg sm:text-xl font-bold text-[#eaf3ee] tracking-tight">
                {GAME_METADATA[gameId].name}
              </h2>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#151c19] border border-[#2a3a34] text-xs font-medium">
                <span className="text-[#a8bdb4]">Series</span>
                <span className="font-bold text-[#5eead4]">You {seriesScores[yourRole]}</span>
                <span className="text-[#a8bdb4]">–</span>
                <span className="font-bold text-[#ffc766]">
                  {seriesScores[oppRole]} {opponentName}
                </span>
              </div>
            </div>
          ) : (
            <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
              {GAME_METADATA[gameId].name}
            </h2>
          )}
          {isGreedDice ? (
            <p className="text-xs font-medium text-[#8AA39B]">
              Round {round} · Series {seriesScores[yourRole]}–{seriesScores[oppRole]}
            </p>
          ) : isChess ? null : isConnect4 ? (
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
          ) : isMatchingFruit ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                  publicState?.turn === yourRole && !publicState?.winner
                    ? 'bg-[#15352E] border-[#34D399] text-emerald-100 shadow-[0_0_14px_-3px_rgba(52,211,153,0.6)]'
                    : 'bg-[#15352E]/60 border-[#34D399]/25 text-emerald-100/80'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#34D399] shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
                You: {fruitScores?.[yourRole] ?? seriesScores[yourRole]}
              </span>
              {sentReaction && (
                <span className="px-2 py-0.5 rounded-full bg-[#34D399]/20 border border-[#34D399]/50 text-[11px] font-bold text-emerald-200 motion-safe:animate-bounce">
                  {sentReaction}
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                  publicState?.turn === oppRole && !publicState?.winner
                    ? 'bg-[#3B1E21] border-[#F87171] text-red-100 shadow-[0_0_14px_-3px_rgba(248,113,113,0.6)]'
                    : 'bg-[#2D1F21]/70 border-[#F87171]/25 text-red-100/80'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#F87171]" />
                {opponentName}: {fruitScores?.[oppRole] ?? seriesScores[oppRole]}
              </span>
            </div>
          ) : isWordle ? (
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#22253A] border border-white/10 text-xs font-semibold text-blue-200">
                You {seriesScores[yourRole]}
                <span className="text-white/30">–</span>
                <span className="text-coral-200">
                  {seriesScores[oppRole]} {opponentName}
                </span>
              </span>
              {sentReaction && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-500/25 border border-indigo-400/50 text-[11px] font-bold text-indigo-100 motion-safe:animate-bounce">
                  {sentReaction}
                </span>
              )}
            </div>
          ) : isTealTheme ? (
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="font-grotesk text-lg sm:text-xl font-bold text-[#eaf3ee] tracking-tight">
                {GAME_METADATA[gameId].name}
              </h2>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#151c19] border border-[#2a3a34] text-xs font-medium">
                <span className="text-[#a8bdb4]">Series</span>
                <span className="font-bold text-[#5eead4]">You {seriesScores[yourRole]}</span>
                <span className="text-[#a8bdb4]">–</span>
                <span className="font-bold text-[#ffc766]">
                  {seriesScores[oppRole]} {opponentName}
                </span>
              </div>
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
        {isChess && (
          <div className="hidden sm:flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#161B26] border border-white/10 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-[#3B82F6]" aria-hidden="true" />
            <span className="text-blue-200">You {seriesScores[yourRole]}</span>
            <span className="text-white/30">—</span>
            <span className="text-red-200">
              {seriesScores[oppRole]} {opponentName}
            </span>
            <span className="w-2 h-2 rounded-full bg-[#EF4444]" aria-hidden="true" />
          </div>
        )}
        <div className="flex items-center gap-2">
          {lastReaction && !isGreedDice && !isChess && (
            <span
              role="status"
              aria-live="polite"
              className="px-2.5 py-0.5 rounded-full bg-coral-500/15 text-coral-200 text-xs font-semibold motion-safe:animate-bounce"
            >
              {opponentName}: {lastReaction.toUpperCase()}
            </span>
          )}
          {!isChess && (
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              className={
                isTealTheme
                  ? 'w-11 h-11 rounded-xl border border-[#2a3a34] bg-[#151c19] hover:border-[#3f554b] text-[#eaf3ee] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2dd4bf] transition'
                  : isGreedDice
                  ? 'w-9 h-9 rounded-lg border border-white/15 bg-white/[0.03] hover:bg-white/[0.08] text-[#B8CCC5] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B82E] transition'
                  : isCleanHeader
                  ? 'w-9 h-9 rounded-lg text-[#B5CCC4] hover:text-white hover:bg-white/[0.06] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition'
                  : 'p-2 rounded-lg text-navy-200 hover:text-white hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition'
              }
              title={muted ? 'Unmute' : 'Mute'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={handleLeaveClick}
            aria-label={confirmLeave ? 'Confirm leave match' : 'Leave match'}
            className={
              isTealTheme
                ? confirmLeave
                  ? 'px-3 h-11 rounded-xl bg-[#3a2208] border border-[#ffb547] text-[#ffc766] text-xs font-bold flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffb547] transition'
                  : 'w-11 h-11 rounded-xl border border-[#2a3a34] bg-[#151c19] hover:border-[#ffb547] text-[#ffb547] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffb547] transition'
                : isGreedDice
                ? 'w-9 h-9 rounded-lg border border-white/15 bg-white/[0.03] hover:bg-white/[0.08] text-[#B8CCC5] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B82E] transition'
                : isCleanHeader
                ? confirmLeave
                  ? 'px-2.5 h-9 rounded-lg bg-coral-500/20 border border-coral-400 text-coral-200 text-xs font-bold flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-400 transition'
                  : 'w-9 h-9 rounded-lg text-[#E07A5F] hover:text-coral-200 hover:bg-white/[0.06] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-400 transition'
                : 'p-2 rounded-lg text-coral-300 hover:text-coral-200 hover:bg-coral-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-400 transition'
            }
            title={confirmLeave ? 'Click again to leave' : 'Leave match'}
          >
            {confirmLeave ? <span>Leave?</span> : <LogOut className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <div className={isCleanHeader ? 'pt-2' : 'px-5 sm:px-8 py-6'}>
        {gameId === 'gods_trump_clash' && (
          <GodsTrumpClashBoard state={publicState} yourRole={yourRole} onRevealComplete={onRevealComplete} onMove={handleMove} />
        )}
        {gameId === 'tic_tac_toe' && (
          <TicTacToeBoard state={publicState} yourRole={yourRole} opponentName={opponentName} onRevealComplete={onRevealComplete} onMove={handleMove} />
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
          className="flex flex-wrap items-center justify-center gap-2.5 px-5 pb-4 pt-3"
        >
          {REACTIONS.map((r) => (
            <button
              key={r.id}
              type="button"
              disabled={reactionCooldown}
              onClick={() => handleReactionClick(r.id, r.label)}
              className={
                isTealTheme
                  ? 'h-11 px-5 rounded-full bg-[#151c19] hover:bg-[#1e2824] disabled:opacity-45 border border-[#2a3a34] hover:border-[#3f554b] text-sm font-semibold text-[#eaf3ee] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2dd4bf] transition active:scale-95'
                  : 'px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] disabled:opacity-45 border border-white/15 text-xs font-bold text-white/90 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] transition active:scale-95'
              }
            >
              {r.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
