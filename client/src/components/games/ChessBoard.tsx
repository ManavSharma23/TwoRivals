import { useState } from 'react';
import { Chess } from 'chess.js';
import { PlayerRole } from '@tworivals/shared';

export function ChessBoard({
  state,
  yourRole,
  onMove,
}: {
  state: { fen: string; clocksMs: { A: number; B: number }; turn: PlayerRole };
  yourRole: PlayerRole;
  onMove: (m: { from: string; to: string; promotion?: 'q' }) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const chess = new Chess(state.fen);
  const board = chess.board();
  const isMyTurn = state.turn === yourRole;

  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const handleSquare = (sq: string) => {
    if (!isMyTurn) return;
    if (!selected) {
      setSelected(sq);
      return;
    }
    if (selected === sq) {
      setSelected(null);
      return;
    }
    onMove({ from: selected, to: sq, promotion: 'q' });
    setSelected(null);
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="text-xs font-mono text-navy-200">
        A: {Math.ceil(state.clocksMs.A / 1000)}s · B: {Math.ceil(state.clocksMs.B / 1000)}s ·{' '}
        {isMyTurn ? 'Your Turn' : "Opp's Turn"}
      </div>
      <div className="grid grid-cols-8 border border-navy-600 rounded-lg overflow-hidden shadow-navy-card">
        {board.map((row, r) =>
          row.map((piece, c) => {
            const sq = `${files[c]}${8 - r}`;
            const dark = (r + c) % 2 === 1;
            const isSel = selected === sq;
            return (
              <button
                key={sq}
                onClick={() => handleSquare(sq)}
                className={`w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center text-sm font-bold ${
                  isSel ? 'bg-coral-500' : dark ? 'bg-navy-800' : 'bg-navy-500'
                } ${piece?.color === 'w' ? 'text-white' : 'text-navy-950'}`}
              >
                {piece ? `${piece.color === 'w' ? piece.type.toUpperCase() : piece.type}` : ''}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
