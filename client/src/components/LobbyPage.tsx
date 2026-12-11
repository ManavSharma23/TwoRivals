import { useState } from 'react';
import { MatchFormat } from '@tworivals/shared';
import { Swords, Users, Bot, Copy, Check } from 'lucide-react';

interface LobbyPageProps {
  guestName: string;
  onlineCount: number;
  createdRoomCode: string | null;
  onJoinQueue: (preferBot: boolean) => void;
  onCreateRoom: (format: MatchFormat) => void;
  onJoinRoom: (code: string) => void;
  errorMsg: string | null;
}

export function LobbyPage({
  guestName,
  onlineCount,
  createdRoomCode,
  onJoinQueue,
  onCreateRoom,
  onJoinRoom,
  errorMsg,
}: LobbyPageProps) {
  const [format, setFormat] = useState<MatchFormat>('bo3');
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const copyCode = () => {
    if (!createdRoomCode) return;
    navigator.clipboard.writeText(createdRoomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-950 text-slate-100">
      <div className="max-w-lg w-full space-y-6">
        <div className="text-center">
          <h1 className="text-4xl font-black tracking-tight bg-gradient-to-r from-indigo-400 via-cyan-400 to-emerald-400 bg-clip-text text-transparent">
            TwoRivals
          </h1>
          <p className="text-slate-400 text-sm mt-2">
            Playing as <span className="text-cyan-300 font-mono font-semibold">{guestName}</span> ·{' '}
            <span className="text-emerald-400">{onlineCount}</span> online
          </p>
        </div>

        {errorMsg && (
          <div className="bg-rose-950/60 border border-rose-700 text-rose-200 px-4 py-2.5 rounded-xl text-sm text-center">
            {errorMsg}
          </div>
        )}

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
          <button
            onClick={() => onJoinQueue(false)}
            className="w-full py-3.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-white flex items-center justify-center gap-2 transition"
          >
            <Swords className="w-5 h-5" />
            Play Random Stranger
          </button>

          <button
            onClick={() => onJoinQueue(true)}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 font-semibold text-slate-200 flex items-center justify-center gap-2 transition text-sm"
          >
            <Bot className="w-4 h-4 text-cyan-400" />
            Practice vs Smart Bot
          </button>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
            <Users className="w-4 h-4 text-indigo-400" />
            Play with a Friend
          </div>

          {createdRoomCode ? (
            <div className="bg-slate-950 border border-indigo-500/40 rounded-xl p-4 text-center space-y-2">
              <p className="text-xs text-slate-400 uppercase tracking-wider">Share Room Code</p>
              <div className="flex items-center justify-center gap-3">
                <span className="text-2xl font-mono font-black tracking-widest text-indigo-300">
                  {createdRoomCode}
                </span>
                <button
                  onClick={copyCode}
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                  title="Copy room code"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-xs text-slate-500">Waiting for friend to join...</p>
            </div>
          ) : (
            <div className="flex gap-2">
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as MatchFormat)}
                className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm font-semibold"
              >
                <option value="bo1">Bo1</option>
                <option value="bo3">Bo3</option>
                <option value="bo5">Bo5</option>
              </select>
              <button
                onClick={() => onCreateRoom(format)}
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-white text-sm transition"
              >
                Create Friend Room
              </button>
            </div>
          )}

          <div className="flex gap-2 pt-2 border-t border-slate-800">
            <input
              type="text"
              maxLength={6}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="ENTER CODE"
              className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm font-mono uppercase tracking-widest"
            />
            <button
              onClick={() => onJoinRoom(joinCode)}
              disabled={joinCode.trim().length !== 6}
              className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 font-bold text-white text-sm transition"
            >
              Join
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
