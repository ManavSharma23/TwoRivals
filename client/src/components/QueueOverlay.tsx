import { GAME_METADATA, GameId } from '@tworivals/shared';
import { Loader2, Bot, X } from 'lucide-react';

interface QueueOverlayProps {
  elapsedSec: number;
  waitingCount?: number;
  gameId?: GameId | null;
  onCancel: () => void;
  onPlayBotNow: () => void;
}

export function QueueOverlay({ elapsedSec, waitingCount = 1, gameId, onCancel, onPlayBotNow }: QueueOverlayProps) {
  const gameName = gameId ? GAME_METADATA[gameId]?.name : null;
  const pct = Math.min(100, Math.round((elapsedSec / 15) * 100));

  return (
    <div className="fixed inset-0 bg-[#141414]/65 backdrop-blur-sm flex items-center justify-center p-6 z-50">
      <div className="max-w-sm w-full bg-[#FAF8F2] border-[3px] border-[#141414] rounded-2xl p-6 text-center space-y-5 shadow-[7px_7px_0px_#141414]">
        <div className="w-14 h-14 rounded-2xl bg-[#FDF6E2] border-2 border-[#141414] flex items-center justify-center mx-auto shadow-[3px_3px_0px_#141414]">
          <Loader2 className="w-8 h-8 text-[#141414] animate-spin" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-xl font-black text-[#141414]">
            {gameName ? `Queuing for ${gameName}...` : 'Searching for Online Rival...'}
          </h2>
          <p className="text-[#6B2D38] text-sm font-mono font-bold tabular-nums">
            {elapsedSec}s / 15s · {waitingCount} in queue
          </p>
          <div className="h-2 w-full rounded-full bg-[#E5E7EB] border border-[#141414] overflow-hidden">
            <div
              className="h-full bg-[#F6BE38] transition-all duration-1000 ease-linear"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
        <p className="text-xs text-[#4B5563] font-medium">
          {gameName
            ? `Matching with an online player for ${gameName}. AtlasBot fills in at 15s.`
            : 'Matches two strangers into a Valorant-style Ban/Pick Draft, or press below to draft AtlasBot now.'}
        </p>
        <div className="flex gap-2.5">
          <button
            onClick={onCancel}
            className="flex-1 py-2.5 px-3 rounded-xl bg-white hover:bg-[#F3F4F6] border-2 border-[#141414] shadow-[3px_3px_0px_#141414] text-[#141414] text-sm font-black flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <X className="w-4 h-4" /> Cancel
          </button>
          <button
            onClick={onPlayBotNow}
            className="flex-1 py-2.5 px-3 rounded-xl bg-[#F6BE38] hover:bg-[#F4B41A] border-2 border-[#141414] shadow-[3px_3px_0px_#141414] text-[#141414] text-sm font-black flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Bot className="w-4 h-4" /> {gameName ? 'Play Bot Now' : 'Draft Bot Now'}
          </button>
        </div>
      </div>
    </div>
  );
}
