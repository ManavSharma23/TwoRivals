import { useEffect, useState } from 'react';
import {
  DraftState,
  GAME_METADATA,
  GameId,
  MatchFormat,
  PlayerRole,
} from '@tworivals/shared';
import { ShieldBan, CheckCircle2, Clock } from 'lucide-react';

interface DraftBoardProps {
  draft: DraftState;
  yourRole: PlayerRole;
  opponentName: string;
  onVoteFormat: (format: MatchFormat) => void;
  onDraftAction: (gameId: GameId) => void;
}

export function DraftBoard({
  draft,
  yourRole,
  opponentName,
  onVoteFormat,
  onDraftAction,
}: DraftBoardProps) {
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(id);
  }, []);

  const remainingSec = Math.max(0, Math.ceil((draft.deadlineMs - nowMs) / 1000));
  const usedMap = new Map<GameId, { action: 'ban' | 'pick'; actor: PlayerRole }>();
  for (const step of draft.steps) {
    if (step.gameId) {
      usedMap.set(step.gameId, { action: step.action, actor: step.actor });
    }
  }

  if (draft.phase === 'format_vote') {
    const myVote = draft.votes[yourRole];
    return (
      <div className="max-w-lg w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6 text-center shadow-2xl">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>vs {opponentName}</span>
          <span className="flex items-center gap-1 font-mono text-amber-400">
            <Clock className="w-3.5 h-3.5" /> {remainingSec}s
          </span>
        </div>
        <div>
          <h2 className="text-2xl font-bold text-white">Vote Match Format</h2>
          <p className="text-xs text-slate-400 mt-1">
            If both players agree, that format is used. Otherwise defaults to Bo3.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {(['bo1', 'bo3', 'bo5'] as MatchFormat[]).map((fmt) => (
            <button
              key={fmt}
              onClick={() => onVoteFormat(fmt)}
              className={`py-4 rounded-xl font-bold uppercase border transition ${
                myVote === fmt
                  ? 'bg-indigo-600 border-indigo-400 text-white'
                  : 'bg-slate-950 border-slate-800 hover:border-slate-600 text-slate-300'
              }`}
            >
              {fmt}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const currentStep = draft.steps[draft.currentStepIndex];
  const isYourTurn = draft.turnActor === yourRole;

  return (
    <div className="max-w-3xl w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-2xl">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs uppercase tracking-wider text-indigo-400 font-bold">
            {draft.format?.toUpperCase()} Map Veto
          </span>
          <h2 className="text-xl font-bold text-white mt-0.5">
            {draft.phase === 'complete'
              ? 'Draft Complete!'
              : isYourTurn
              ? `Your Turn to ${currentStep?.action.toUpperCase()}`
              : `${opponentName} is ${currentStep?.action === 'ban' ? 'Banning' : 'Picking'}...`}
          </h2>
        </div>
        {draft.phase === 'veto' && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-sm text-amber-400">
            <Clock className="w-4 h-4" /> {remainingSec}s
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        {draft.pool.map((gameId) => {
          const meta = GAME_METADATA[gameId];
          const used = usedMap.get(gameId);
          const isDecider = draft.phase === 'complete' && !used;
          const canClick = draft.phase === 'veto' && isYourTurn && !used;

          return (
            <button
              key={gameId}
              disabled={!canClick}
              onClick={() => onDraftAction(gameId)}
              className={`text-left p-4 rounded-xl border transition relative ${
                used?.action === 'ban'
                  ? 'bg-rose-950/30 border-rose-800/50 opacity-50'
                  : used?.action === 'pick' || isDecider
                  ? 'bg-emerald-950/40 border-emerald-500/60'
                  : canClick
                  ? 'bg-slate-950 border-slate-700 hover:border-indigo-400 cursor-pointer'
                  : 'bg-slate-950 border-slate-800 opacity-80'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-white">{meta.name}</span>
                {used?.action === 'ban' && <ShieldBan className="w-4 h-4 text-rose-400" />}
                {(used?.action === 'pick' || isDecider) && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                )}
              </div>
              <p className="text-xs text-slate-400 mt-1">{meta.shortDesc}</p>
              {used && (
                <span className="inline-block mt-2 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  {used.action} by {used.actor === yourRole ? 'You' : opponentName}
                </span>
              )}
              {isDecider && (
                <span className="inline-block mt-2 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-700 text-white">
                  Decider
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
