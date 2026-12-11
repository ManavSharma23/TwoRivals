import { GAME_METADATA, GameId } from '@tworivals/shared';
import { Loader2, Bot, X } from 'lucide-react';

interface QueueOverlayProps {
  elapsedSec: number;
  gameId?: GameId | null;
  onCancel: () => void;
  onPlayBotNow: () => void;
}

export function QueueOverlay({ elapsedSec, gameId, onCancel, onPlayBotNow }: QueueOverlayProps) {
  const gameName = gameId ? GAME_METADATA[gameId]?.name : null;

  return (
    <div className="fixed inset-0 bg-[#141414]/65 backdrop-blur-sm flex items-center justify-center p-6 z-50">
      <div className="max-w-sm w-full bg-[#FAF8F2] border-[3px] border-[#141414] rounded-2xl p-6 text-center space-y-5 shadow-[7px_7px_0px_#141414]">
        <div className="w-14 h-14 rounded-2xl bg-[#FDF6E2] border-2 border-[#141414] flex items-center justify-center mx-auto shadow-[3px_3px_0px_#141414]">
          <Loader2 className="w-8 h-8 text-[#141414] animate-spin" />
        </div>
        <div>
          <h2 className="text-xl font-black text-[#141414]">
            {gameName ? `Queuing for ${gameName}...` : 'Searching for Rival...'}
          </h2>
          <p className="text-[#6B2D38] text-sm mt-1 font-mono font-bold">{elapsedSec}s / 15s</p>
        </div>
        <p className="text-xs text-[#4B5563] font-medium">
          If no rival is found in 15s, you will be matched with AtlasBot.
        </p>
        <div className="flex gap-2.5">
          <button
            onClick={onCancel}
            className="flex-1 py-2.5 px-3 rounded-xl bg-white hover:bg-[#F3F4F6] border-2 border-[#141414] shadow-[3px_3px_0px_#141414] text-[#141414] text-sm font-black flex items-center justify-center gap-1.5 transition"
          >
            <X className="w-4 h-4" /> Cancel
          </button>
          <button
            onClick={onPlayBotNow}
            className="flex-1 py-2.5 px-3 rounded-xl bg-[#F6BE38] hover:bg-[#F4B41A] border-2 border-[#141414] shadow-[3px_3px_0px_#141414] text-[#141414] text-sm font-black flex items-center justify-center gap-1.5 transition"
          >
            <Bot className="w-4 h-4" /> Play Bot Now
          </button>
        </div>
      </div>
    </div>
  );
}
