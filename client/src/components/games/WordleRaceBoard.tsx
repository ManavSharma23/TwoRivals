import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlayerRole } from '@tworivals/shared';
import { Delete, Eye, RotateCcw, Swords } from 'lucide-react';
import { sound } from '../../lib/sound';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';

type TileState = 'correct' | 'present' | 'absent';
type Difficulty = 'easy' | 'medium' | 'hard';
type EndReason = 'solved' | 'most_greens' | 'fewest_guesses' | 'earliest_best_row' | 'draw';

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
];

const EVAL_PRIORITY: Record<TileState, number> = {
  absent: 1,
  present: 2,
  correct: 3,
};

const END_REASON_TEXT: Record<EndReason, string> = {
  solved: 'First to solve the word!',
  most_greens: 'Tie-break: Most unique green positions!',
  fewest_guesses: 'Tie-break: Fewest guesses used!',
  earliest_best_row: 'Tie-break: Earliest best row!',
  draw: 'Evenly matched — Draw!',
};

function formatTime(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function countUniqueGreens(rows: TileState[][]): number {
  const locked = new Set<number>();
  for (const row of rows) {
    for (let i = 0; i < 5; i++) {
      if (row[i] === 'correct') locked.add(i);
    }
  }
  return locked.size;
}

export function WordleRaceBoard({
  state,
  yourRole = 'A',
  opponentName = 'Opponent',
  onLeave,
  onRevealComplete,
  onMove,
}: {
  state: {
    myGuesses: { word: string; evals: TileState[] }[];
    oppEvals: TileState[][];
    matchDeadlineMs?: number;
    difficulty?: Difficulty;
    winner?: PlayerRole | 'draw' | null;
    endReason?: EndReason;
    targetWord?: string;
  };
  yourRole?: PlayerRole;
  opponentName?: string;
  onLeave?: () => void;
  onRevealComplete?: () => void;
  onMove: (
    m:
      | { word: string }
      | { action: 'restart' | 'timeout'; difficulty?: Difficulty }
  ) => void;
}) {
  const isBotMatch = opponentName === 'AtlasBot';
  const difficulty: Difficulty = state.difficulty ?? 'medium';

  const [currentGuess, setCurrentGuess] = useState('');
  const [shakeMsg, setShakeMsg] = useState<string | null>(null);
  const [colorBlind, setColorBlind] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tworivals:wordle_cb') === '1';
    } catch {
      return false;
    }
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [announcement, setAnnouncement] = useState('');

  const timeoutSentRef = useRef<number | null>(null);
  const prevGuessCountRef = useRef(state.myGuesses.length);
  const prevOppCountRef = useRef(state.oppEvals.length);

  const isSolvedRowIdx = state.myGuesses.findIndex((g) => g.evals.every((e) => e === 'correct'));
  const isSolved = isSolvedRowIdx !== -1;
  const oppSolvedRowIdx = state.oppEvals.findIndex((row) =>
    row.every((e) => e === 'correct')
  );
  const oppSolved = oppSolvedRowIdx !== -1;
  const canType = !state.winner && !oppSolved && !isSolved && state.myGuesses.length < 6;

  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    let reason = state.endReason ? END_REASON_TEXT[state.endReason] : 'Match complete';
    if (state.winner === yourRole && isSolved) {
      const n = isSolvedRowIdx + 1;
      reason = `Solved in ${n} ${n === 1 ? 'guess' : 'guesses'}`;
    } else if (state.winner !== 'draw' && state.winner !== yourRole && oppSolved) {
      reason = `${opponentName} solved it in ${oppSolvedRowIdx + 1}`;
    }
    return { winner: state.winner, reason };
  }, [state.winner, state.endReason, yourRole, isSolved, isSolvedRowIdx, oppSolved, oppSolvedRowIdx, opponentName]);

  const { isRevealing, isResult, reducedMotion, skip } = useRevealThenResult(
    winInfo,
    2000,
    { onResult: onRevealComplete },
  );

  useEffect(() => {
    try {
      localStorage.setItem('tworivals:wordle_cb', colorBlind ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [colorBlind]);

  useEffect(() => {
    if (state.myGuesses.length === 0) {
      setCurrentGuess('');
      setShakeMsg(null);
      timeoutSentRef.current = null;
    }
  }, [state.myGuesses.length, state.matchDeadlineMs]);

  // 120-second shared match clock
  useEffect(() => {
    if (!state.matchDeadlineMs || state.winner) return;
    setNowMs(Date.now());
    const id = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (
        state.matchDeadlineMs &&
        now >= state.matchDeadlineMs &&
        timeoutSentRef.current !== state.matchDeadlineMs
      ) {
        timeoutSentRef.current = state.matchDeadlineMs;
        onMove({ action: 'timeout' });
      }
    }, 500);
    return () => clearInterval(id);
  }, [state.matchDeadlineMs, state.winner, onMove]);

  // Sound + screen-reader announcements
  useEffect(() => {
    if (state.myGuesses.length > prevGuessCountRef.current) {
      const last = state.myGuesses[state.myGuesses.length - 1];
      if (last.evals.every((e) => e === 'correct')) {
        sound.win();
        setAnnouncement(`Solved ${last.word}!`);
      } else {
        sound.flip();
        const summary = last.word
          .split('')
          .map((ch, i) => `${ch} ${last.evals[i]}`)
          .join(', ');
        setAnnouncement(`Guess ${state.myGuesses.length}: ${summary}`);
      }
    }
    prevGuessCountRef.current = state.myGuesses.length;
  }, [state.myGuesses]);

  useEffect(() => {
    if (state.oppEvals.length > prevOppCountRef.current && oppSolved) {
      sound.lose();
      setAnnouncement(`${opponentName} solved the word in ${oppSolvedRowIdx + 1}!`);
    }
    prevOppCountRef.current = state.oppEvals.length;
  }, [state.oppEvals.length, oppSolved, oppSolvedRowIdx, opponentName]);

  const triggerShake = useCallback((msg: string) => {
    sound.missSound();
    setShakeMsg(msg);
    setAnnouncement(msg);
    setTimeout(() => setShakeMsg(null), 1300);
  }, []);

  const submit = useCallback(() => {
    if (!canType) return;
    if (currentGuess.length < 5) {
      triggerShake('Not enough letters');
      return;
    }
    onMove({ word: currentGuess });
    setCurrentGuess('');
  }, [canType, currentGuess, onMove, triggerShake]);

  const handleKey = useCallback(
    (key: string) => {
      if (!canType) return;
      if (key === 'ENTER') {
        submit();
        return;
      }
      if (key === 'BACK' || key === 'BACKSPACE') {
        setCurrentGuess((prev) => prev.slice(0, -1));
        return;
      }
      if (/^[A-Z]$/.test(key) && currentGuess.length < 5) {
        sound.click();
        setCurrentGuess((prev) => prev + key);
      }
    },
    [canType, currentGuess.length, submit]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        handleKey('ENTER');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleKey('BACK');
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        handleKey(e.key.toUpperCase());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleKey]);

  const keyStates = useMemo(() => {
    const map: Record<string, TileState> = {};
    for (const guess of state.myGuesses) {
      guess.word.split('').forEach((ch, idx) => {
        const ev = guess.evals[idx];
        const existing = map[ch];
        if (!existing || EVAL_PRIORITY[ev] > EVAL_PRIORITY[existing]) {
          map[ch] = ev;
        }
      });
    }
    return map;
  }, [state.myGuesses]);

  const myUniqueGreens = useMemo(
    () => countUniqueGreens(state.myGuesses.map((g) => g.evals)),
    [state.myGuesses]
  );
  const oppUniqueGreens = useMemo(
    () => countUniqueGreens(state.oppEvals),
    [state.oppEvals]
  );

  const correctClass = colorBlind
    ? 'bg-[#EA580C] shadow-[0_2px_8px_rgba(234,88,12,0.4)]'
    : 'bg-[#3B9B54] shadow-[0_2px_8px_rgba(59,155,84,0.35)]';
  const presentClass = colorBlind
    ? 'bg-[#2563EB] shadow-[0_2px_8px_rgba(37,99,235,0.35)]'
    : 'bg-[#D49B2A] shadow-[0_2px_8px_rgba(212,155,42,0.3)]';
  const miniCorrectClass = colorBlind ? 'bg-[#EA580C]' : 'bg-[#3B9B54]';
  const miniPresentClass = colorBlind ? 'bg-[#2563EB]' : 'bg-[#D49B2A]';

  const oppStatusText = oppSolved
    ? `Solved in ${oppSolvedRowIdx + 1}!`
    : state.oppEvals.length >= 6
    ? `${opponentName} is out of guesses`
    : `${opponentName} is guessing... (${state.oppEvals.length}/6)`;

  const remainingMs = state.matchDeadlineMs ? Math.max(0, state.matchDeadlineMs - nowMs) : null;
  const timerPct = remainingMs !== null ? Math.min(100, (remainingMs / 120_000) * 100) : 100;
  const lowTime = remainingMs !== null && remainingMs < 20_000;

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {/* Single Info Row + 120s Clock + Difficulty + Color-Blind Toggle */}
      <div className="w-full flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-white/75">
          Your guess {Math.min(6, state.myGuesses.length + (canType ? 1 : 0))}/6 ·{' '}
          <span className="text-emerald-300">{myUniqueGreens}/5 greens</span>
        </span>

        <div className="flex items-center gap-2">
          {remainingMs !== null && !state.winner && (
            <span
              className={`font-mono font-black tabular-nums px-2 py-0.5 rounded-md ${
                lowTime ? 'bg-coral-500/20 text-coral-300' : 'text-white/80'
              }`}
            >
              {formatTime(remainingMs)}
            </span>
          )}

          {isBotMatch && (
            <div className="flex items-center rounded-lg bg-[#22253A] border border-white/10 p-0.5 text-[11px]">
              {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onMove({ action: 'restart', difficulty: d })}
                  className={`px-2 py-0.5 rounded-md font-bold capitalize transition ${
                    difficulty === d
                      ? 'bg-indigo-500/35 text-indigo-200'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setColorBlind((v) => !v)}
            title="Toggle high-contrast color-blind mode"
            aria-pressed={colorBlind}
            className={`px-2 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 transition ${
              colorBlind
                ? 'bg-[#EA580C]/25 border-[#EA580C] text-orange-200'
                : 'bg-[#22253A] border-white/10 text-white/65 hover:text-white'
            }`}
          >
            <Eye className="w-3 h-3" aria-hidden="true" />
            HC
          </button>
        </div>
      </div>

      {/* Thin 120s Clock Bar */}
      {remainingMs !== null && !state.winner && (
        <div className="w-full h-1 rounded-full bg-white/[0.07] overflow-hidden">
          <div
            className={`h-full transition-all duration-500 ${
              lowTime ? 'bg-coral-400' : 'bg-indigo-400'
            }`}
            style={{ width: `${timerPct}%` }}
          />
        </div>
      )}

      {/* Short Guess / Waiting / Opponent Solved Banners */}
      {shakeMsg && (
        <div
          role="alert"
          className="px-4 py-1.5 rounded-full bg-coral-500/20 border border-coral-400/60 text-coral-200 text-xs font-bold"
        >
          {shakeMsg}
        </div>
      )}

      {!state.winner && state.myGuesses.length >= 6 && !isSolved && (
        <div className="px-4 py-1.5 rounded-full bg-white/[0.07] border border-white/15 text-xs font-semibold text-white/85">
          Out of guesses — Waiting for opponent…
        </div>
      )}

      {!state.winner && oppSolved && !isSolved && (
        <div className="px-4 py-1.5 rounded-full bg-coral-500/20 border border-coral-400/50 text-xs font-bold text-coral-200">
          {opponentName} solved it in {oppSolvedRowIdx + 1}!
        </div>
      )}

      {/* Main Two-Column Area: 6x5 Player Grid + Opponent Mini-Grid Card */}
      <div className="flex flex-col sm:flex-row items-center sm:items-stretch justify-center gap-5 w-full">
        {/* Left: Player 6x5 Grid */}
        <div className="space-y-1.5" aria-label="Your Wordle guesses">
          {Array.from({ length: 6 }).map((_, rowIdx) => {
            const submitted = state.myGuesses[rowIdx];
            const isActiveRow = rowIdx === state.myGuesses.length && canType;
            const isRowSolved = Boolean(submitted?.evals.every((e) => e === 'correct'));

            return (
              <div
                key={rowIdx}
                className={`flex gap-1.5 ${isActiveRow && shakeMsg ? 'animate-card-shake' : ''} ${
                  isRowSolved ? 'animate-row-bounce' : ''
                }`}
              >
                {Array.from({ length: 5 }).map((__, colIdx) => {
                  if (submitted) {
                    const ch = submitted.word[colIdx] ?? '';
                    const ev = submitted.evals[colIdx];
                    const isWinningRow = isSolved && rowIdx === isSolvedRowIdx;
                    return (
                      <div
                        key={colIdx}
                        aria-label={`Row ${rowIdx + 1}, letter ${colIdx + 1}, ${ch}, ${ev}`}
                        style={{ animationDelay: `${colIdx * (isWinningRow ? 90 : 75)}ms` }}
                        className={`${
                          isWinningRow && !reducedMotion ? 'animate-bounce ring-2 ring-emerald-300/80' : 'animate-tile-flip'
                        } relative w-11 h-11 sm:w-12 sm:h-12 rounded-lg flex items-center justify-center font-black text-lg text-white select-none ${
                          ev === 'correct'
                            ? correctClass
                            : ev === 'present'
                            ? presentClass
                            : 'bg-[#3A3E52] text-white/90'
                        }`}
                      >
                        {ch}
                        {colorBlind && ev !== 'absent' && (
                          <span className="absolute top-0.5 right-1 text-[9px] font-black leading-none">
                            {ev === 'correct' ? '✓' : '•'}
                          </span>
                        )}
                      </div>
                    );
                  }

                  const activeChar = isActiveRow ? currentGuess[colIdx] ?? '' : '';
                  const isNextSlot = isActiveRow && colIdx === currentGuess.length;
                  return (
                    <div
                      key={colIdx}
                      aria-label={`Row ${rowIdx + 1}, letter ${colIdx + 1}, ${activeChar || 'empty'}`}
                      className={`w-11 h-11 sm:w-12 sm:h-12 rounded-lg border flex items-center justify-center font-black text-lg select-none transition ${
                        isActiveRow
                          ? activeChar
                            ? 'animate-tile-pop bg-[#262A44] border-indigo-400 text-white'
                            : isNextSlot
                            ? 'bg-[#21243B] border-indigo-400 ring-2 ring-indigo-400/50 text-white/40'
                            : 'bg-[#21243B] border-indigo-400/35 text-white/25'
                          : 'bg-[#1F2235]/60 border-white/10 text-transparent'
                      }`}
                    >
                      {activeChar || (isActiveRow ? '_' : '')}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Right: Opponent Mini-Grid Card (Zero Spoilers) */}
        <div className="rounded-2xl bg-[#22253A]/90 border border-white/10 p-4 flex flex-col justify-between gap-3 w-full sm:w-auto sm:min-w-[210px] max-w-[260px]">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-coral-400 shrink-0" aria-hidden="true" />
              <span className="font-bold text-white truncate">
                {opponentName} · {state.oppEvals.length}/6
              </span>
            </div>
            <span className="text-[11px] font-mono text-white/50">{oppUniqueGreens}/5</span>
          </div>

          <div className="space-y-1.5 mx-auto" aria-label="Opponent progress grid">
            {Array.from({ length: 6 }).map((_, rowIdx) => {
              const rowEval = state.oppEvals[rowIdx];
              return (
                <div key={rowIdx} className="flex gap-1.5">
                  {Array.from({ length: 5 }).map((__, colIdx) => {
                    const ev = rowEval?.[colIdx];
                    return (
                      <div
                        key={colIdx}
                        className={`w-6 h-6 rounded-md transition-colors ${
                          ev === 'correct'
                            ? miniCorrectClass
                            : ev === 'present'
                            ? miniPresentClass
                            : ev === 'absent'
                            ? 'bg-[#3A3E52]'
                            : 'bg-[#2B2F48]'
                        }`}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>

          <p
            className={`text-[11px] text-center font-medium ${
              oppSolved ? 'text-coral-300 font-bold' : 'text-white/55'
            }`}
          >
            {oppStatusText}
          </p>
        </div>
      </div>

      {/* Reveal Banner (hold ~2s before showing result card) */}
      {isRevealing && winInfo && (
        <div
          onClick={skip}
          className="animate-phase-fade w-full max-w-md rounded-2xl bg-[#22253A] border border-emerald-400/50 p-4 text-center space-y-2 shadow-xl cursor-pointer"
        >
          <p className="text-sm font-extrabold text-emerald-300">{winInfo.reason}</p>
          {state.targetWord && (
            <div className="flex items-center justify-center gap-1.5" aria-label={`Answer: ${state.targetWord}`}>
              {state.targetWord.split('').map((ch, idx) => (
                <span
                  key={idx}
                  style={!reducedMotion ? { animationDelay: `${idx * 90}ms` } : undefined}
                  className={`w-8 h-8 rounded-md bg-emerald-600/90 border border-emerald-300/60 flex items-center justify-center font-mono font-black text-sm text-white ${!reducedMotion ? 'animate-tile-flip' : ''}`}
                >
                  {ch}
                </span>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              skip();
            }}
            className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition"
          >
            Skip
          </button>
        </div>
      )}

      {/* Match Over Banner (shown only after reveal phase completes) */}
      {isResult && winInfo && (
        <div className="animate-modal-card-in w-full max-w-md rounded-2xl bg-[#22253A] border border-indigo-400/50 p-5 text-center space-y-3 shadow-2xl">
          <h3 className="text-xl font-black text-white">
            {state.winner === 'draw'
              ? 'Draw!'
              : state.winner === yourRole
              ? 'You Win!'
              : `${opponentName} Wins!`}
          </h3>
          <p className="text-xs font-semibold text-indigo-200">{winInfo.reason}</p>
          {state.targetWord && (
            <p className="text-xs text-[#FDE68A]">
              Answer:{' '}
              <span className="font-mono font-black tracking-widest text-white text-sm">
                {state.targetWord}
              </span>
            </p>
          )}
          <div className="flex gap-2.5 pt-1">
            {isBotMatch && (
              <button
                type="button"
                onClick={() => onMove({ action: 'restart' })}
                className="flex-1 py-2.5 px-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-sm flex items-center justify-center gap-1.5 transition"
              >
                <RotateCcw className="w-4 h-4" />
                Rematch
              </button>
            )}
            {onLeave && (
              <button
                type="button"
                onClick={onLeave}
                className="flex-1 py-2.5 px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-white font-bold text-sm flex items-center justify-center gap-1.5 transition"
              >
                <Swords className="w-4 h-4" />
                New Game
              </button>
            )}
          </div>
        </div>
      )}

      {/* On-Screen QWERTY Keyboard */}
      {!state.winner && (
        <div className="w-full max-w-lg space-y-1.5 pt-1" role="group" aria-label="Wordle keyboard">
          {KEYBOARD_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="flex items-center justify-center gap-1 sm:gap-1.5">
              {row.map((k) => {
                const isAction = k === 'ENTER' || k === 'BACK';
                const ev = !isAction ? keyStates[k] : undefined;
                const enterReady = k === 'ENTER' && currentGuess.length === 5 && canType;
                const disabled = !canType || (k === 'ENTER' && currentGuess.length < 5);

                return (
                  <button
                    key={k}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleKey(k)}
                    aria-label={k === 'BACK' ? 'Backspace' : k}
                    className={`h-10 sm:h-11 rounded-lg font-bold text-xs sm:text-sm flex items-center justify-center select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition active:scale-95 ${
                      isAction ? 'px-2.5 sm:px-3.5 text-[11px]' : 'flex-1 max-w-[42px]'
                    } ${
                      enterReady
                        ? 'bg-indigo-500 hover:bg-indigo-400 text-white shadow-[0_0_12px_rgba(99,102,241,0.5)]'
                        : ev === 'correct'
                        ? miniCorrectClass + ' text-white'
                        : ev === 'present'
                        ? miniPresentClass + ' text-white'
                        : ev === 'absent'
                        ? 'bg-[#222538] text-white/40'
                        : 'bg-[#343852] hover:bg-[#3F4463] text-white'
                    } disabled:opacity-45`}
                  >
                    {k === 'BACK' ? <Delete className="w-4 h-4" aria-hidden="true" /> : k}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
