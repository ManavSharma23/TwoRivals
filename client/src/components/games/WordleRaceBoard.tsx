import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isValidWordleWord, PlayerRole } from '@tworivals/shared';
import { Delete, Eye, Lightbulb } from 'lucide-react';
import { sound } from '../../lib/sound';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { ArenaResultCard, GameTwoColShell, SidebarPlayerRows, useGameUi } from './GameShell';

type TileState = 'correct' | 'present' | 'absent';
type Difficulty = 'easy' | 'medium' | 'hard';
type EndReason = 'solved' | 'most_greens' | 'fewest_guesses' | 'earliest_best_row' | 'draw';

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
];

const KEY_PRIORITY: Record<TileState, number> = {
  absent: 1,
  present: 2,
  correct: 3,
};

const END_REASON_TEXT: Record<EndReason, string> = {
  solved: 'First to solve the secret word!',
  most_greens: 'Won on most unique green positions',
  fewest_guesses: 'Won on fewest guesses used',
  earliest_best_row: 'Won on earliest best row',
  draw: 'Deadlock — both players tied',
};

function formatTime(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function countUniqueGreens(evalRows: TileState[][]): number {
  const locked = new Set<number>();
  for (const row of evalRows) {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === 'correct') locked.add(i);
    }
  }
  return locked.size;
}

export function WordleRaceBoard({
  state,
  yourRole = 'A',
  opponentName = 'AtlasBot',
  onLeave,
  onRevealComplete,
  onMove,
}: {
  state: {
    myGuesses: { word: string; evals: TileState[] }[];
    oppEvals: TileState[][];
    myHint?: { index: number; letter: string } | null;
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
      | { action: 'restart' | 'timeout' | 'hint'; difficulty?: Difficulty }
  ) => void;
}) {
  const isBotMatch = opponentName === 'AtlasBot';
  const difficulty: Difficulty = state.difficulty ?? 'medium';

  const { highContrast } = useGameUi();
  const [currentGuess, setCurrentGuess] = useState('');
  const [shakeMsg, setShakeMsg] = useState<string | null>(null);
  const [reviewingBoard, setReviewingBoard] = useState(false);
  const [hardMode, setHardMode] = useState(false);
  const [localColorBlind, setLocalColorBlind] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tworivals:wordle_cb') === '1';
    } catch {
      return false;
    }
  });
  const colorBlind = Boolean(highContrast || localColorBlind);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [announcement, setAnnouncement] = useState('');

  const timeoutSentRef = useRef<number | null>(null);
  const prevGuessCountRef = useRef(state.myGuesses.length);
  const prevOppCountRef = useRef(state.oppEvals.length);

  const isSolvedRowIdx = state.myGuesses.findIndex((g) => g.evals.every((e) => e === 'correct'));
  const isSolved = isSolvedRowIdx !== -1;
  const oppSolvedRowIdx = state.oppEvals.findIndex((row) => row.every((e) => e === 'correct'));
  const oppSolved = oppSolvedRowIdx !== -1;
  const canType = !state.winner && !oppSolved && !isSolved && state.myGuesses.length < 6;

  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    let reason = state.endReason ? END_REASON_TEXT[state.endReason] : 'Match complete';
    if (state.winner === yourRole && isSolved) {
      const n = isSolvedRowIdx + 1;
      reason = `Solved in ${n}/6`;
    } else if (state.winner !== 'draw' && state.winner !== yourRole && oppSolved) {
      reason = `${opponentName} solved in ${oppSolvedRowIdx + 1}/6`;
    }
    return { winner: state.winner, reason };
  }, [state.winner, state.endReason, yourRole, isSolved, isSolvedRowIdx, oppSolved, oppSolvedRowIdx, opponentName]);

  const { isRevealing, isResult, reducedMotion, skip } = useRevealThenResult(
    winInfo,
    2000,
    { onResult: onRevealComplete },
  );

  useEffect(() => {
    if (!state.winner) setReviewingBoard(false);
  }, [state.winner]);

  useEffect(() => {
    try {
      localStorage.setItem('tworivals:wordle_cb', localColorBlind ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [localColorBlind]);

  useEffect(() => {
    if (state.myGuesses.length === 0) {
      setCurrentGuess('');
      setShakeMsg(null);
      timeoutSentRef.current = null;
    }
  }, [state.myGuesses.length]);

  useEffect(() => {
    setNowMs(Date.now());
    if (!state.matchDeadlineMs || state.winner) return;
    const id = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (
        state.matchDeadlineMs &&
        now >= state.matchDeadlineMs &&
        (timeoutSentRef.current === null || now - timeoutSentRef.current >= 1000)
      ) {
        timeoutSentRef.current = now;
        onMove({ action: 'timeout' });
      }
    }, 250);
    return () => clearInterval(id);
  }, [state.matchDeadlineMs, state.winner, onMove]);

  useEffect(() => {
    if (state.myGuesses.length > prevGuessCountRef.current) {
      const last = state.myGuesses[state.myGuesses.length - 1];
      const solved = last.evals.every((e) => e === 'correct');
      if (solved) {
        sound.win();
        setAnnouncement(`Solved in ${state.myGuesses.length} guesses! ${last.word}`);
      } else {
        sound.flip();
        const greens = last.evals.filter((e) => e === 'correct').length;
        const yellows = last.evals.filter((e) => e === 'present').length;
        setAnnouncement(`${last.word}: ${greens} correct, ${yellows} misplaced.`);
      }
    }
    prevGuessCountRef.current = state.myGuesses.length;
  }, [state.myGuesses]);

  useEffect(() => {
    if (state.oppEvals.length > prevOppCountRef.current) {
      const last = state.oppEvals[state.oppEvals.length - 1];
      if (last.every((e) => e === 'correct')) {
        sound.lose();
        setAnnouncement(`${opponentName} solved the word!`);
      }
    }
    prevOppCountRef.current = state.oppEvals.length;
  }, [state.oppEvals, opponentName]);

  const triggerShake = useCallback((msg: string) => {
    setShakeMsg(msg);
    sound.missSound();
    setTimeout(() => setShakeMsg((prev) => (prev === msg ? null : prev)), 1400);
  }, []);

  const submitGuess = useCallback(() => {
    if (!canType) return;
    if (currentGuess.length < 5) {
      triggerShake('Not enough letters');
      return;
    }
    if (!isValidWordleWord(currentGuess)) {
      triggerShake('Not in word list');
      return;
    }
    if (hardMode && state.myGuesses.length > 0) {
      for (const prev of state.myGuesses) {
        for (let i = 0; i < 5; i++) {
          if (prev.evals[i] === 'correct' && currentGuess[i] !== prev.word[i]) {
            triggerShake(`Hard mode: ${prev.word[i]} must stay at spot ${i + 1}`);
            return;
          }
          if (prev.evals[i] === 'present' && !currentGuess.includes(prev.word[i])) {
            triggerShake(`Hard mode: must include ${prev.word[i]}`);
            return;
          }
        }
      }
    }
    onMove({ word: currentGuess });
    setCurrentGuess('');
  }, [canType, currentGuess, hardMode, state.myGuesses, onMove, triggerShake]);

  const handleKeyInput = useCallback(
    (key: string) => {
      if (!canType) return;
      if (key === 'ENTER') {
        submitGuess();
      } else if (key === 'BACK') {
        setCurrentGuess((prev) => prev.slice(0, -1));
      } else if (/^[A-Z]$/.test(key) && currentGuess.length < 5) {
        sound.tick();
        setCurrentGuess((prev) => prev + key);
      }
    },
    [canType, currentGuess.length, submitGuess]
  );

  useEffect(() => {
    if (!canType) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        handleKeyInput('ENTER');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleKeyInput('BACK');
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        handleKeyInput(e.key.toUpperCase());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canType, handleKeyInput]);

  const keyStates = useMemo(() => {
    const map: Record<string, TileState> = {};
    for (const g of state.myGuesses) {
      for (let i = 0; i < 5; i++) {
        const ch = g.word[i];
        const ev = g.evals[i];
        if (!ch || !ev) continue;
        const cur = map[ch];
        if (!cur || KEY_PRIORITY[ev] > KEY_PRIORITY[cur]) {
          map[ch] = ev;
        }
      }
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
    ? 'bg-[#EA580C] border-[#EA580C] text-[#0B1210]'
    : 'bg-[#32E6C5] border-[#32E6C5] text-[#0B1210]';
  const presentClass = colorBlind
    ? 'bg-[#2563EB] border-[#2563EB] text-[#F3F6F5]'
    : 'bg-[#E8A838] border-[#E8A838] text-[#0B1210]';
  const miniCorrectClass = colorBlind ? 'bg-[#EA580C]' : 'bg-[#32E6C5]';
  const miniPresentClass = colorBlind ? 'bg-[#2563EB]' : 'bg-[#E8A838]';

  const oppStatusText = oppSolved
    ? `Solved in ${oppSolvedRowIdx + 1}`
    : state.oppEvals.length >= 6
      ? 'Out of guesses'
      : `Guessing ${state.oppEvals.length}/6`;

  const remainingMs = state.matchDeadlineMs ? Math.max(0, state.matchDeadlineMs - nowMs) : null;
  const timerPct = remainingMs !== null ? Math.min(100, (remainingMs / 120_000) * 100) : 100;
  const lowTime = remainingMs !== null && remainingMs < 20_000;

  const statusTitle = state.winner
    ? state.winner === yourRole
      ? `Solved in ${isSolvedRowIdx + 1 || state.myGuesses.length} guesses!`
      : state.winner === 'draw'
        ? 'Draw!'
        : oppSolved
          ? `${opponentName} solved it in ${oppSolvedRowIdx + 1}!`
          : `${opponentName} wins!`
    : 'Wordle Race';
  const statusDetail = state.winner
    ? `${winInfo?.reason ?? ''}${state.targetWord ? ` · Word: ${state.targetWord}` : ''}`
    : `Guess ${Math.min(6, state.myGuesses.length + (canType ? 1 : 0))}/6${remainingMs !== null ? ` · ${formatTime(remainingMs)}` : ''}`;

  const boardContent = (
    <div className="flex flex-col items-center gap-4">
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {oppSolved && !isSolved && state.winner && (
        <div
          role="status"
          className="px-4 py-1.5 rounded-full bg-[#251312] border border-[#F26457]/60 text-[#F26457] text-xs font-bold"
        >
          {opponentName} solved it! Board locked.
        </div>
      )}

      {shakeMsg && (
        <div
          role="alert"
          className="px-3.5 py-1 rounded-full bg-[#251312] border border-[#F26457]/60 text-[#F26457] text-xs font-bold"
        >
          {shakeMsg}
        </div>
      )}

      {/* 5x6 Guess Grid */}
      <div
        className={`space-y-1.5 ${shakeMsg ? 'animate-card-shake' : ''}`}
        aria-label="Your guess board"
      >
        {Array.from({ length: 6 }).map((_, rowIdx) => {
          const submitted = state.myGuesses[rowIdx];
          const isActiveRow = !state.winner && rowIdx === state.myGuesses.length && canType;

          return (
            <div key={rowIdx} className="flex gap-1.5">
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
                        isWinningRow && !reducedMotion ? 'animate-bounce ring-2 ring-[#F3F6F5]/70' : 'animate-tile-flip'
                      } relative w-11 h-11 sm:w-12 sm:h-12 rounded-[10px] border flex items-center justify-center font-extrabold text-lg select-none ${
                        ev === 'correct'
                          ? correctClass
                          : ev === 'present'
                            ? presentClass
                            : 'bg-[#101413] border-[#222A28] text-[#8C9895]'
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
                const hintMatch = isActiveRow && !activeChar && state.myHint?.index === colIdx ? state.myHint.letter : '';
                const isNextSlot = isActiveRow && colIdx === currentGuess.length;
                return (
                  <div
                    key={colIdx}
                    aria-label={`Row ${rowIdx + 1}, letter ${colIdx + 1}, ${activeChar || hintMatch || 'empty'}`}
                    className={`w-11 h-11 sm:w-12 sm:h-12 rounded-[10px] border flex items-center justify-center font-extrabold text-lg select-none transition-colors duration-150 ${
                      isActiveRow
                        ? activeChar
                          ? 'animate-tile-pop bg-[#101413] border-[#32E6C5] text-[#F3F6F5]'
                          : hintMatch
                            ? 'bg-[#102320] border-[#32E6C5]/70 text-[#32E6C5]/75'
                            : isNextSlot
                              ? 'bg-[#102320] border-[#32E6C5] text-[#8C9895]'
                              : 'bg-[#101413] border-[#252D2B] text-[#8C9895]/40'
                        : 'bg-[#101413]/70 border-[#222A28] text-transparent'
                    }`}
                  >
                    {activeChar || hintMatch || (isActiveRow ? '_' : '')}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* QWERTY Keyboard */}
      <div className="w-full max-w-md space-y-1.5 pt-1" role="group" aria-label="Wordle keyboard">
        {KEYBOARD_ROWS.map((row, rIdx) => (
          <div key={rIdx} className="flex items-center justify-center gap-1">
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
                  onClick={() => handleKeyInput(k)}
                  aria-label={k === 'BACK' ? 'Backspace' : k}
                  className={`h-10 rounded-[8px] border font-bold text-xs flex items-center justify-center transition-colors duration-150 disabled:cursor-default ${
                    isAction ? 'px-2.5 sm:px-3.5 text-[11px]' : 'w-8 sm:w-9'
                  } ${
                    enterReady
                      ? 'bg-[#32E6C5] hover:bg-[#49ebd0] border-[#32E6C5] text-[#0B1210] cursor-pointer'
                      : k === 'ENTER'
                        ? 'bg-[#101413] border-[#222A28] text-[#8C9895]/50'
                        : ev === 'correct'
                          ? `${correctClass} cursor-pointer`
                          : ev === 'present'
                            ? `${presentClass} cursor-pointer`
                            : ev === 'absent'
                              ? 'bg-[#0D1110] border-[#222A28] text-[#8C9895]/45'
                              : 'bg-[#101413] hover:bg-[#19201E] border-[#252D2B] text-[#F3F6F5] cursor-pointer'
                  }`}
                >
                  {k === 'BACK' ? <Delete className="w-4 h-4" aria-hidden="true" /> : k}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );

  const sidebarContent =
    isResult && winInfo && !reviewingBoard ? (
      <ArenaResultCard
        headline={
          state.winner === yourRole
            ? 'You Win!'
            : state.winner === 'draw'
              ? 'Draw'
              : 'You Lose'
        }
        outcome={
          state.winner === yourRole
            ? 'win'
            : state.winner === 'draw'
              ? 'draw'
              : 'loss'
        }
        subtitle={winInfo.reason}
        statLabel="Secret word"
        statValue={state.targetWord ?? '—'}
        yourValue={`${myUniqueGreens}/5 green · ${state.myGuesses.length}/6`}
        oppValue={`${oppUniqueGreens}/5 green · ${state.oppEvals.length}/6`}
        opponentName={opponentName}
        canRematch={isBotMatch}
        onRematch={() => onMove({ action: 'restart' })}
        onReview={() => setReviewingBoard(true)}
        onNewGame={onLeave}
        extra={
          state.targetWord ? (
            <div className="space-y-1.5">
              <div className="text-[11px] text-[#8C9895]">The word was</div>
              <div className="grid grid-cols-5 gap-1.5">
                {state.targetWord.split('').map((ch, idx) => (
                  <div
                    key={idx}
                    className={`h-9 rounded-[8px] flex items-center justify-center font-extrabold text-sm ${correctClass}`}
                  >
                    {ch}
                  </div>
                ))}
              </div>
            </div>
          ) : undefined
        }
      />
    ) : (
      <>
        <div className="flex items-center justify-between gap-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#8C9895]">
            Race Radar
          </h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setHardMode((v) => !v)}
              aria-pressed={hardMode}
              title="Hard Mode: must reuse revealed greens and yellows"
              className={`px-2 py-1 rounded-[8px] border text-[11px] font-bold transition-colors duration-150 cursor-pointer ${
                hardMode
                  ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                  : 'bg-[#101413] border-[#222A28] text-[#8C9895] hover:text-[#F3F6F5]'
              }`}
            >
              Hard
            </button>
            <button
              type="button"
              onClick={() => setLocalColorBlind((v) => !v)}
              title="Toggle high-contrast mode"
              aria-pressed={colorBlind}
              className={`px-2 py-1 rounded-[8px] border text-[11px] font-bold inline-flex items-center gap-1 transition-colors duration-150 cursor-pointer ${
                colorBlind
                  ? 'bg-[#251312] border-[#EA580C] text-[#EA580C]'
                  : 'bg-[#101413] border-[#222A28] text-[#8C9895] hover:text-[#F3F6F5]'
              }`}
            >
              <Eye className="w-3 h-3" aria-hidden="true" />
              HC
            </button>
          </div>
        </div>

        {!state.winner && canType && (
          <button
            type="button"
            disabled={Boolean(state.myHint)}
            onClick={() => {
              sound.tick();
              onMove({ action: 'hint' });
            }}
            className="w-full h-9 rounded-[10px] bg-[#241C0E] hover:bg-[#312614] disabled:opacity-45 border border-[#E8A838]/40 text-xs font-bold text-[#E8A838] flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer disabled:cursor-default"
          >
            <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
            {state.myHint
              ? `Hint: Spot ${state.myHint.index + 1} is ${state.myHint.letter}`
              : 'Reveal 1 Letter (-15s clock)'}
          </button>
        )}

        <SidebarPlayerRows
          activeRole={!state.winner ? yourRole : null}
          yourRole={yourRole}
          opponentName={opponentName}
          yourStat={`${state.myGuesses.length}/6`}
          oppStat={`${state.oppEvals.length}/6`}
          yourSub={`${myUniqueGreens}/5 locked`}
          oppSub={oppStatusText}
          isOver={Boolean(state.winner)}
        />

        {/* Opponent 5x6 Mini-Grid */}
        <div className="rounded-[12px] bg-[#101413] border border-[#222A28] p-3 flex flex-col items-center gap-2">
          <span className="text-[11px] font-semibold text-[#8C9895]">
            {opponentName} Progress
          </span>
          <div className="space-y-1" aria-label="Opponent progress grid">
            {Array.from({ length: 6 }).map((_, rowIdx) => {
              const rowEval = state.oppEvals[rowIdx];
              return (
                <div key={rowIdx} className="flex gap-1">
                  {Array.from({ length: 5 }).map((__, colIdx) => {
                    const ev = rowEval?.[colIdx];
                    return (
                      <div
                        key={colIdx}
                        className={`w-5 h-5 rounded-[4px] ${
                          ev === 'correct'
                            ? miniCorrectClass
                            : ev === 'present'
                              ? miniPresentClass
                              : ev === 'absent'
                                ? 'bg-[#141918]'
                                : 'bg-[#19201E]'
                        }`}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        {isBotMatch && (
          <div className="grid grid-cols-3 gap-1.5">
            {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onMove({ action: 'restart', difficulty: d })}
                className={`py-1.5 rounded-[10px] border text-[11px] font-bold capitalize transition-colors duration-150 cursor-pointer ${
                  difficulty === d
                    ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                    : 'bg-[#101413] border-[#222A28] text-[#8C9895] hover:text-[#F3F6F5]'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        )}

        {reviewingBoard && state.winner && (
          <button
            type="button"
            onClick={() => setReviewingBoard(false)}
            className="w-full h-10 rounded-[10px] bg-[#32E6C5] text-[#0B1210] text-xs font-bold cursor-pointer"
          >
            View Result
          </button>
        )}
      </>
    );

  return (
    <GameTwoColShell
      statusTitle={statusTitle}
      statusDetail={statusDetail}
      statusDanger={Boolean(state.winner && state.winner !== yourRole && state.winner !== 'draw')}
      canSkip={isRevealing}
      onSkip={skip}
      statusProgressPct={remainingMs !== null && !state.winner ? timerPct : undefined}
      statusUrgent={lowTime}
      boardContent={boardContent}
      sidebarContent={sidebarContent}
      onBoardClick={isRevealing ? skip : undefined}
    />
  );
}
