import { PlayerRole } from '@tworivals/shared';

export function DotsAndBoxesBoard({
  state,
  yourRole,
  onMove,
}: {
  state: { hEdges: boolean[][]; vEdges: boolean[][]; boxes: (PlayerRole | null)[][]; scores: { A: number; B: number }; turn: PlayerRole };
  yourRole: PlayerRole;
  onMove: (m: { type: 'h' | 'v'; row: number; col: number }) => void;
}) {
  const isMyTurn = state.turn === yourRole;
  const opp: PlayerRole = yourRole === 'A' ? 'B' : 'A';
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="text-xs font-mono text-navy-200">
        You {state.scores[yourRole]} - {state.scores[opp]} Opp · {isMyTurn ? 'Your Turn' : "Opp's Turn"}
      </div>
      <div className="bg-navy-950 p-4 rounded-2xl border border-navy-800 space-y-1">
        {[0, 1, 2, 3].map((r) => (
          <div key={r} className="space-y-1">
            <div className="flex items-center gap-1">
              {[0, 1, 2, 3].map((c) => (
                <div key={c} className="flex items-center gap-1">
                  <div className="w-3 h-3 rounded-full bg-navy-200" />
                  {c < 3 && (
                    <button
                      disabled={!isMyTurn || state.hEdges[r][c]}
                      onClick={() => onMove({ type: 'h', row: r, col: c })}
                      className={`w-10 h-2 rounded ${
                        state.hEdges[r][c] ? 'bg-coral-400' : 'bg-navy-800 hover:bg-blue-500/60'
                      }`}
                    />
                  )}
                </div>
              ))}
            </div>
            {r < 3 && (
              <div className="flex items-center gap-1">
                {[0, 1, 2, 3].map((c) => (
                  <div key={c} className="flex items-center gap-1">
                    <button
                      disabled={!isMyTurn || state.vEdges[r][c]}
                      onClick={() => onMove({ type: 'v', row: r, col: c })}
                      className={`w-2 h-10 rounded ${
                        state.vEdges[r][c] ? 'bg-coral-400' : 'bg-navy-800 hover:bg-blue-500/60'
                      }`}
                    />
                    {c < 3 && (
                      <div className="w-10 h-10 flex items-center justify-center text-xs font-bold">
                        {state.boxes[r][c] ?? ''}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
