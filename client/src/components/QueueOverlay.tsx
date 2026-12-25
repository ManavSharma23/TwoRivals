import { GameId } from '@tworivals/shared';
import { motion } from 'framer-motion';
import { Loader2, Bot, X } from 'lucide-react';
import { AsciiArenaBanner, OdometerNumber } from './MotionPrimitives';
import { GameSvgIcon } from './GameSvgIcon';
import { GAME_THEMES } from '../lib/gameThemes';

interface QueueOverlayProps {
  elapsedSec: number;
  waitingCount?: number;
  gameId?: GameId | null;
  onCancel: () => void;
  onPlayBotNow: () => void;
}

export function QueueOverlay({ elapsedSec, waitingCount = 1, gameId, onCancel, onPlayBotNow }: QueueOverlayProps) {
  const theme = gameId ? GAME_THEMES[gameId] : null;
  const pct = Math.min(100, Math.round((elapsedSec / 15) * 100));

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-[#070B0A]/85 backdrop-blur-md flex items-center justify-center p-5 z-50 font-inter"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 26 }}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.22}
        onDragEnd={(_, info) => {
          if (info.offset.x > 90) onCancel();
        }}
        className="max-w-sm w-full bg-[#141918] border border-[#246E61] rounded-[22px] p-6 text-center space-y-5 shadow-[0_24px_80px_rgba(0,0,0,0.75)]"
      >
        <div
          style={theme ? { borderColor: `${theme.hex}75`, color: theme.hex } : undefined}
          className="w-14 h-14 rounded-2xl bg-[#102320] border border-[#246E61] text-[#32E6C5] flex items-center justify-center mx-auto shadow-[0_0_24px_-6px_rgba(50,230,197,0.4)]"
        >
          {gameId ? (
            <GameSvgIcon gameId={gameId} animated className="w-8 h-8" />
          ) : (
            <Loader2 className="w-7 h-7 animate-spin" />
          )}
        </div>
        <div className="space-y-2">
          <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#32E6C5] font-bold">
            Live Matchmaking
          </p>
          <h2 className="font-grotesk text-xl md:text-2xl font-black tracking-tight text-white">
            {theme ? theme.name : 'All 10 Games Series'}
          </h2>
          <div className="flex items-center justify-center gap-2 text-xs font-mono font-bold text-[#32E6C5] tabular-nums">
            <OdometerNumber value={elapsedSec} />
            <span>/ 15s</span>
            <span className="text-[#8C9895]">·</span>
            <span className="text-[#E8A838]">
              <OdometerNumber value={waitingCount} /> in queue
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#101413] border border-[#222A28] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#32E6C5] to-[#E8A838] transition-all duration-1000 ease-linear"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <AsciiArenaBanner mode="queue" className="text-left text-[10px]" />

        <p className="text-xs text-[#8C9895] leading-relaxed">
          {theme
            ? `Matching online for ${theme.name}. AtlasBot steps in at 15s if no rival joins.`
            : 'Pairs you into a tactical Ban/Pick Draft, or tap below to start against AtlasBot right now.'}
        </p>

        {/* Primary CTA on right/prominent, Destructive Cancel separated on left */}
        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] py-2.5 px-3.5 rounded-[12px] bg-[#251312] hover:bg-[#321918] border border-[#F26457]/45 text-[#F26457] text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <X className="w-4 h-4" /> Cancel
          </button>
          <button
            type="button"
            onClick={onPlayBotNow}
            className="flex-1 min-h-[44px] py-2.5 px-4 rounded-[12px] bg-[#E8A838] hover:bg-[#f2b84f] text-[#141008] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-[0_6px_20px_-6px_rgba(232,168,56,0.5)]"
          >
            <Bot className="w-4 h-4" /> {theme ? 'Play Bot Now' : 'Draft Bot Now'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
