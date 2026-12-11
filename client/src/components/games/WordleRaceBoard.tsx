import { useState } from 'react';

export function WordleRaceBoard({
  state,
  onMove,
}: {
  state: {
    myGuesses: { word: string; evals: ('correct' | 'present' | 'absent')[] }[];
    oppEvals: ('correct' | 'present' | 'absent')[][];
  };
  onMove: (m: { word: string }) => void;
}) {
  const [word, setWord] = useState('');
  const submit = () => {
    if (word.trim().length !== 5) return;
    onMove({ word: word.trim().toUpperCase() });
    setWord('');
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="text-xs text-navy-300">
        Your Guesses ({state.myGuesses.length}/6) · Opponent Guesses ({state.oppEvals.length}/6)
      </div>
      <div className="space-y-1.5">
        {state.myGuesses.map((g, i) => (
          <div key={i} className="flex gap-1.5">
            {g.word.split('').map((ch, j) => (
              <div
                key={j}
                className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-sm ${
                  g.evals[j] === 'correct'
                    ? 'bg-emerald-600 text-white'
                    : g.evals[j] === 'present'
                    ? 'bg-coral-500 text-white'
                    : 'bg-navy-800 text-navy-200'
                }`}
              >
                {ch}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          maxLength={5}
          value={word}
          onChange={(e) => setWord(e.target.value.toUpperCase())}
          placeholder="5-LETTER"
          className="bg-navy-950 border border-navy-700 focus:border-blue-400 focus:outline-none rounded-xl px-3 py-2 text-sm font-mono uppercase w-32 text-center text-white placeholder:text-navy-400"
        />
        <button
          onClick={submit}
          disabled={word.trim().length !== 5}
          className="px-4 py-2 rounded-xl bg-coral-500 hover:bg-coral-400 disabled:opacity-40 font-bold text-white text-sm transition"
        >
          Guess
        </button>
      </div>
    </div>
  );
}
