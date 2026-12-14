import { useEffect, useState } from 'react';
import {
  DraftState,
  GAME_METADATA,
  GameId,
  MatchFormat,
  PlayerRole,
} from '@tworivals/shared';
import { ShieldBan, CheckCircle2, Clock, Swords, Sparkles, Pause, Play, FastForward } from 'lucide-react';
import { sound } from '../lib/sound';

const GAME_EMOJI: Record<GameId, string> = {
  chess: '♟️',
  connect_4: '🔴',
  dots_and_boxes: '🔵',
  gods_trump_clash: '⚡',
  greed_dice: '🎲',
  matching_fruit: '🍓',
  mini_battleship: '🚢',
  rps: '✊',
  tic_tac_toe: '⭕',
  wordle_race: '🟩',
};

const FORMAT_DETAILS: Record<MatchFormat, { title: string; sub: string }> = {
  bo1: { title: 'Best of 1', sub: '6 Bans · 1 Decider' },
  bo3: { title: 'Best of 3', sub: '4 Bans · 2 Picks · 1 Decider' },
  bo5: { title: 'Best of 5', sub: '2 Bans · 4 Picks · 1 Decider' },
};

interface DraftBoardProps {
  draft: DraftState;
  yourRole: PlayerRole;
  opponentName: string;
  onVoteFormat: (format: MatchFormat) => void;
  onDraftAction: (gameId: GameId) => void;
  onDraftControl?: (action: 'toggle_pause' | 'auto_finish' | 'start_series') => void;
}

export function DraftBoard({
  draft,
  yourRole,
  opponentName,
  onVoteFormat,
  onDraftAction,
  onDraftControl,
}: DraftBoardProps) {
  const [nowMs, setNowMs] = useState(Date.now());
  const oppRole: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  const oppShort = opponentName === 'AtlasBot' ? 'Bot' : opponentName;

  useEffect(() => {
    if (draft.paused) return;
    const id = setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(id);
  }, [draft.paused]);

  const remainingSec = draft.paused
    ? 15
    : Math.max(0, Math.ceil((draft.deadlineMs - nowMs) / 1000));

  const usedMap = new Map<GameId, { action: 'ban' | 'pick'; actor: PlayerRole; stepIdx: number }>();
  draft.steps.forEach((step, idx) => {
    if (step.gameId) {
      usedMap.set(step.gameId, { action: step.action, actor: step.actor, stepIdx: idx });
    }
  });

  const currentStep = draft.steps[draft.currentStepIndex];
  const isYourTurn = draft.phase === 'veto' && draft.turnActor === yourRole;

  useEffect(() => {
    if (!isYourTurn) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key >= '1' && e.key <= '7') {
        const idx = Number(e.key) - 1;
        const g = draft.pool[idx];
        if (g && !usedMap.has(g)) {
          e.preventDefault();
          sound.click();
          onDraftAction(g);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isYourTurn, draft.pool, usedMap, onDraftAction]);

  // STAGE 1: FORMAT VOTE (Online Stranger matches)
  if (draft.phase === 'format_vote') {
    const myVote = draft.votes?.[yourRole];
    const oppVote = draft.votes?.[oppRole];
    const pct = Math.max(0, Math.min(100, (remainingSec / 10) * 100));

    return (
      <div className="animate-phase-fade max-w-xl w-full bg-[#141918] border border-[#252D2B] rounded-[20px] p-6 sm:p-7 space-y-6 text-center font-inter">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#101413] border border-[#222A28]">
            <span className="w-2 h-2 rounded-full bg-[#E8A838]" />
            <span className="font-semibold text-[#F3F6F5]">
              You vs <span className="text-[#E8A838]">{opponentName}</span>
            </span>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border font-bold tabular-nums ${
              remainingSec <= 4
                ? 'bg-[#251312] border-[#F26457] text-[#F26457] animate-pulse'
                : 'bg-[#101413] border-[#222A28] text-[#F3F6F5]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" /> {remainingSec}s
          </span>
        </div>

        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#102320] border border-[#246E61] text-[11px] font-bold uppercase tracking-wider text-[#32E6C5]">
            <Swords className="w-3.5 h-3.5" /> Valorant-Style Draft · Format Vote
          </span>
          <h2 className="font-grotesk text-2xl sm:text-3xl font-extrabold text-[#F3F6F5] mt-3">
            Choose Series Length
          </h2>
          <p className="text-xs text-[#8C9895] mt-1">
            Agree on Bo1, Bo3, or Bo5 before the ban/pick veto begins.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(['bo1', 'bo3', 'bo5'] as MatchFormat[]).map((fmt) => {
            const selected = myVote === fmt;
            const oppPicked = oppVote === fmt;
            return (
              <button
                key={fmt}
                type="button"
                onClick={() => {
                  sound.click();
                  onVoteFormat(fmt);
                }}
                className={`p-4 rounded-[14px] border text-left transition-all duration-150 cursor-pointer ${
                  selected
                    ? 'bg-[#102320] border-[#32E6C5]'
                    : 'bg-[#101413] border-[#222A28] hover:border-[#32E6C5]/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`font-grotesk font-extrabold text-xl uppercase ${selected ? 'text-[#32E6C5]' : 'text-[#F3F6F5]'}`}>
                    {fmt}
                  </span>
                  {selected && (
                    <span className="px-2 py-0.5 rounded-full bg-[#32E6C5] text-[#0B1210] text-[10px] font-extrabold">
                      You
                    </span>
                  )}
                </div>
                <div className="text-xs font-semibold text-[#F3F6F5] mt-1">
                  {FORMAT_DETAILS[fmt].title}
                </div>
                <div className="text-[11px] text-[#8C9895] mt-0.5">{FORMAT_DETAILS[fmt].sub}</div>
                {oppPicked && (
                  <div className="mt-2 text-[10px] font-bold text-[#E8A838]">
                    ✓ {opponentName} voted
                  </div>
                )}
              </button>
            );
          })}
        </div>

        <div className="h-1 w-full rounded-full bg-[#101413] overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${remainingSec <= 4 ? 'bg-[#F26457]' : 'bg-[#32E6C5]'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  }

  // STAGE 2: PICK & BAN DRAFT ARENA (7-Game Pool)
  const isBanTurn = currentStep?.action === 'ban';
  const picksSoFar = draft.steps.filter((s) => s.action === 'pick' && s.gameId).map((s) => s.gameId!);
  const nextPickNum = picksSoFar.length + 1;
  const pickOrderMap = new Map<GameId, { gameNum: number; actor: PlayerRole }>();
  picksSoFar.forEach((g, idx) => {
    const st = draft.steps.find((s) => s.gameId === g && s.action === 'pick');
    if (st) pickOrderMap.set(g, { gameNum: idx + 1, actor: st.actor });
  });

  const targetMatchCount = draft.format === 'bo1' ? 1 : draft.format === 'bo5' ? 5 : 3;
  const deciderGame =
    draft.phase === 'complete'
      ? draft.selectedGames[draft.selectedGames.length - 1]
      : null;

  return (
    <div className="animate-phase-fade max-w-4xl w-full space-y-4 font-inter text-[#F3F6F5]">
      {/* Top Draft Header & Dev Quick-Test Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#141918] border border-[#252D2B] text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-[#E8A838]" />
            <span>{(draft.format ?? 'bo3').toUpperCase()} Pick &amp; Ban Draft</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#141918] border border-[#252D2B] text-xs font-semibold">
            <span className="text-[#32E6C5]">You</span>
            <span className="text-[#8C9895]">vs</span>
            <span className="text-[#E8A838]">{opponentName}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {draft.phase === 'veto' && onDraftControl && (
            <>
              <button
                type="button"
                onClick={() => onDraftControl('toggle_pause')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-bold transition cursor-pointer ${
                  draft.paused
                    ? 'bg-[#241C0E] border-[#E8A838] text-[#E8A838]'
                    : 'bg-[#141918] border-[#252D2B] text-[#8C9895] hover:text-[#F3F6F5]'
                }`}
              >
                {draft.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                {draft.paused ? 'Resume Timer' : 'Pause Timer'}
              </button>
              <button
                type="button"
                onClick={() => onDraftControl('auto_finish')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#141918] hover:bg-[#19201E] border border-[#252D2B] text-xs font-bold text-[#32E6C5] transition cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" />
                Auto-Finish Draft
              </button>
            </>
          )}

          {draft.phase === 'veto' && (
            <div
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold tabular-nums ${
                draft.paused
                  ? 'bg-[#241C0E] border-[#E8A838] text-[#E8A838]'
                  : remainingSec <= 5
                    ? 'bg-[#251312] border-[#F26457] text-[#F26457] animate-pulse'
                    : 'bg-[#141918] border-[#252D2B] text-[#F3F6F5]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{draft.paused ? 'PAUSED' : `${remainingSec}s`}</span>
            </div>
          )}
        </div>
      </div>

      {/* Main Draft Container */}
      <div className="rounded-[20px] bg-[#141918] border border-[#252D2B] p-5 sm:p-6 space-y-5">
        {/* Top Action Banner */}
        <div className="flex flex-col items-center gap-2 text-center">
          <div
            role="status"
            className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-xs sm:text-sm font-extrabold uppercase tracking-wide ${
              draft.phase === 'complete'
                ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                : isYourTurn
                  ? isBanTurn
                    ? 'bg-[#251312] border-[#F26457] text-[#F26457]'
                    : 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                  : 'bg-[#241C0E] border-[#E8A838] text-[#E8A838]'
            }`}
          >
            {draft.phase === 'complete' ? (
              <>
                <Sparkles className="w-4 h-4" />
                <span>DRAFT COMPLETE · READY TO PLAY SERIES</span>
              </>
            ) : isYourTurn ? (
              <span>
                {isBanTurn
                  ? 'YOUR BAN · Eliminate 1 game'
                  : `YOUR PICK · Choose Game ${nextPickNum}`}
              </span>
            ) : (
              <span className="animate-pulse">
                {opponentName.toUpperCase()} IS THINKING…
              </span>
            )}
          </div>
        </div>

        {/* 7-Step Veto Timeline Strip */}
        <div className="grid grid-cols-7 gap-1.5">
          {draft.steps.map((step, idx) => {
            const active = draft.phase === 'veto' && idx === draft.currentStepIndex;
            const done = Boolean(step.gameId);
            const isBan = step.action === 'ban';
            return (
              <div
                key={idx}
                className={`rounded-[10px] px-2 py-1.5 border text-center transition-all ${
                  active
                    ? isBan
                      ? 'bg-[#251312] border-[#F26457]'
                      : 'bg-[#102320] border-[#32E6C5]'
                    : done
                      ? 'bg-[#101413] border-[#252D2B]'
                      : 'bg-[#101413]/60 border-[#222A28] opacity-65'
                }`}
              >
                <div
                  className={`text-[9px] font-black uppercase tracking-wider ${
                    isBan ? 'text-[#F26457]' : 'text-[#32E6C5]'
                  }`}
                >
                  {step.action}
                </div>
                <div className="text-[10px] font-semibold text-[#8C9895] truncate">
                  {step.actor === yourRole ? 'You' : oppShort}
                </div>
                <div className="text-xs mt-0.5 truncate font-bold text-[#F3F6F5]">
                  {step.gameId ? GAME_EMOJI[step.gameId] : active ? '•••' : '—'}
                </div>
              </div>
            );
          })}
          <div
            className={`rounded-[10px] px-2 py-1.5 border text-center ${
              deciderGame
                ? 'bg-[#241C0E] border-[#E8A838]'
                : 'bg-[#101413]/60 border-[#222A28] opacity-75'
            }`}
          >
            <div className="text-[9px] font-black uppercase tracking-wider text-[#E8A838]">
              Decider
            </div>
            <div className="text-[10px] font-semibold text-[#8C9895]">G{targetMatchCount}</div>
            <div className="text-xs mt-0.5 font-bold text-[#F3F6F5]">
              {deciderGame ? GAME_EMOJI[deciderGame] : '⚔️'}
            </div>
          </div>
        </div>

        {/* Center 7-Game Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {draft.pool.map((gameId, idx) => {
            const meta = GAME_METADATA[gameId];
            const used = usedMap.get(gameId);
            const isDecider = deciderGame === gameId;
            const pickMeta = pickOrderMap.get(gameId);
            const isBotPick = pickMeta && pickMeta.actor !== yourRole;
            const isYourPick = pickMeta && pickMeta.actor === yourRole;
            const isBanned = used?.action === 'ban';
            const canClick = isYourTurn && !used;

            return (
              <button
                key={gameId}
                type="button"
                disabled={!canClick}
                onClick={() => {
                  sound.click();
                  onDraftAction(gameId);
                }}
                className={`group text-left p-4 rounded-[14px] border transition-all duration-150 relative flex flex-col justify-between gap-2.5 ${
                  isBanned
                    ? 'bg-[#101413] border-[#F26457]/40 opacity-30 cursor-default'
                    : isDecider
                      ? 'bg-[#241C0E] border-[#E8A838] ring-1 ring-[#32E6C5]/40 cursor-default'
                      : isYourPick
                        ? 'bg-[#102320] border-[#32E6C5] cursor-default'
                        : isBotPick
                          ? 'bg-[#241C0E] border-[#E8A838] cursor-default'
                          : canClick
                            ? isBanTurn
                              ? 'bg-[#141918] border-[#252D2B] hover:border-[#F26457] hover:bg-[#251312]/40 cursor-pointer'
                              : 'bg-[#141918] border-[#252D2B] hover:border-[#32E6C5] hover:bg-[#102320]/40 cursor-pointer'
                            : 'bg-[#101413]/75 border-[#222A28] opacity-80 cursor-default'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-2xl leading-none" aria-hidden="true">
                    {GAME_EMOJI[gameId]}
                  </span>
                  {isBanned ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#251312] border border-[#F26457] text-[10px] font-black uppercase text-[#F26457]">
                      <ShieldBan className="w-3 h-3" /> BANNED
                    </span>
                  ) : isDecider ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#32E6C5] text-[#0B1210] text-[10px] font-black uppercase">
                      DECIDER · Game {targetMatchCount}
                    </span>
                  ) : isYourPick && pickMeta ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#32E6C5] text-[#0B1210] text-[10px] font-black uppercase">
                      <CheckCircle2 className="w-3 h-3" /> Your Pick · Game {pickMeta.gameNum}
                    </span>
                  ) : isBotPick && pickMeta ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E8A838] text-[#0B1210] text-[10px] font-black uppercase">
                      <CheckCircle2 className="w-3 h-3" /> {oppShort} Pick · Game {pickMeta.gameNum}
                    </span>
                  ) : canClick ? (
                    <span
                      className={`px-2 py-0.5 rounded-[6px] border text-[10px] font-bold uppercase transition-colors ${
                        isBanTurn
                          ? 'border-[#252D2B] text-[#8C9895] group-hover:bg-[#F26457] group-hover:border-[#F26457] group-hover:text-[#0B1210]'
                          : 'border-[#252D2B] text-[#8C9895] group-hover:bg-[#32E6C5] group-hover:border-[#32E6C5] group-hover:text-[#0B1210]'
                      }`}
                    >
                      {idx + 1} · {isBanTurn ? 'Ban' : 'Pick'}
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono text-[#8C9895]">#{idx + 1}</span>
                  )}
                </div>

                <div>
                  <div className={`font-grotesk font-bold text-sm ${isBanned ? 'line-through text-[#8C9895]' : 'text-[#F3F6F5]'}`}>
                    {meta.name}
                  </div>
                  <p className="text-[11px] text-[#8C9895] mt-0.5 leading-snug">{meta.shortDesc}</p>
                </div>

                {used && (
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#8C9895]">
                    {used.action === 'ban' ? 'Banned' : 'Picked'} by{' '}
                    <span className={used.actor === yourRole ? 'text-[#32E6C5]' : 'text-[#E8A838]'}>
                      {used.actor === yourRole ? 'You' : oppShort}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom Series Roadmap Bar + Start Series CTA */}
        <div className="rounded-[14px] bg-[#101413] border border-[#222A28] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#8C9895] mr-1">
              Roadmap:
            </span>
            {Array.from({ length: targetMatchCount }).map((_, idx) => {
              const isFinalSlot = idx === targetMatchCount - 1;
              const gId = isFinalSlot ? deciderGame : picksSoFar[idx] ?? null;
              return (
                <div
                  key={idx}
                  className={`px-3 py-1.5 rounded-[10px] border text-xs font-bold flex items-center gap-1.5 ${
                    gId
                      ? isFinalSlot
                        ? 'bg-[#241C0E] border-[#E8A838] text-[#E8A838]'
                        : 'bg-[#102320] border-[#246E61] text-[#32E6C5]'
                      : 'bg-[#141918] border-[#222A28] text-[#8C9895]'
                  }`}
                >
                  <span className="text-[10px] uppercase opacity-75">
                    Game {idx + 1}{isFinalSlot ? ' (Decider)' : ''}:
                  </span>
                  <span>
                    {gId ? `${GAME_EMOJI[gId]} ${GAME_METADATA[gId].name}` : 'TBD'}
                  </span>
                </div>
              );
            })}
          </div>

          {draft.phase === 'complete' && onDraftControl && (
            <button
              type="button"
              onClick={() => {
                sound.click();
                onDraftControl('start_series');
              }}
              className="px-5 h-10 rounded-[12px] bg-[#32E6C5] hover:bg-[#49ebd0] text-[#0B1210] font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Start Series
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
