import { PlayerRole } from '@tworivals/shared';

const FRUIT_EMOJI: Record<string, string> = {
  apple: '🍎',
  banana: '🍌',
  cherry: '🍒',
  grape: '🍇',
  lemon: '🍋',
  mango: '🥭',
  orange: '🍊',
  peach: '🍑',
};

export function MatchingFruitBoard({
  state,
  yourRole,
  onMove,
}: {
  state: { tiles: { status: string; fruit?: string }[]; scores: { A: number; B: number }; turn: PlayerRole };
  yourRole: PlayerRole;
  onMove: (m: { index: number }) => void;
}) {
  const isMyTurn = state.turn === yourRole;
  const opp: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="text-xs font-mono text-navy-200">
        You {state.scores[yourRole]} - {state.scores[opp]} Opp · {isMyTurn ? 'Your Turn' : "Opp's Turn"}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {state.tiles.map((t, i) => (
          <button
            key={i}
            disabled={!isMyTurn || t.status !== 'hidden'}
            onClick={() => onMove({ index: i })}
            className={`w-16 h-16 rounded-xl border text-2xl flex items-center justify-center transition ${
              t.status === 'matched'
                ? 'bg-blue-950/50 border-blue-400/60'
                : t.status === 'flipped'
                ? 'bg-coral-950/50 border-coral-400'
                : 'bg-navy-950 border-navy-700 hover:border-blue-400'
            }`}
          >
            {t.fruit ? FRUIT_EMOJI[t.fruit] ?? t.fruit : '?'}
          </button>
        ))}
      </div>
    </div>
  );
}
