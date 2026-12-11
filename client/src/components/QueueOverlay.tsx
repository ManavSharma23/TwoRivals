import { Loader2, Bot, X } from 'lucide-react';

interface QueueOverlayProps {
  elapsedSec: number;
  onCancel: () => void;
  onPlayBotNow: () => void;
}

export function QueueOverlay({ elapsedSec, onCancel, onPlayBotNow }: QueueOverlayProps) {
  return (
    <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-6 z-50">
      <div className="max-w-sm w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-5 shadow-2xl">
        <Loader2 className="w-10 h-10 text-indigo-400 animate-spin mx-auto" />
        <div>
          <h2 className="text-xl font-bold text-white">Searching for Rival...</h2>
          <p className="text-slate-400 text-sm mt-1 font-mono">{elapsedSec}s / 15s</p>
        </div>
        <p className="text-xs text-slate-500">
          If no rival is found in 15s, you will be matched with AtlasBot.
        </p>
        <div className="flex gap-2">
          <button
            onClick={onCancel}
            className="flex-1 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold flex items-center justify-center gap-1.5"
          >
            <X className="w-4 h-4" /> Cancel
          </button>
          <button
            onClick={onPlayBotNow}
            className="flex-1 py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
          >
            <Bot className="w-4 h-4" /> Play Bot Now
          </button>
        </div>
      </div>
    </div>
  );
}
