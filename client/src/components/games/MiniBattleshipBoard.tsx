import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlayerRole, SeriesScores } from '@tworivals/shared';
import { RotateCw, Shuffle, Trash2 } from 'lucide-react';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { sound } from '../../lib/sound';

interface ShipCell {
  x: number;
  y: number;
}

interface Ship {
  id: number;
  cells: ShipCell[];
}

interface ShotResult {
  x: number;
  y: number;
  hit: boolean;
  sunkShipId?: number;
}

interface MiniBattleshipPublicState {
  phase: 'place' | 'battle';
  myShips?: Ship[];
  myPlaced: boolean;
  oppPlaced: boolean;
  myShots: ShotResult[];
  oppShots?: ShotResult[];
  oppShips?: Ship[];
  turn: PlayerRole;
  winner?: PlayerRole | null;
}

const SHIP_SPECS: { id: number; name: string; len: number }[] = [
  { id: 1, name: 'Cruiser', len: 3 },
  { id: 2, name: 'Patrol A', len: 2 },
  { id: 3, name: 'Patrol B', len: 2 },
];

const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

function generateRandomFleet(): Ship[] {
  const occupied = new Set<string>();
  const fleet: Ship[] = [];
  for (const spec of SHIP_SPECS) {
    let placed = false;
    for (let attempt = 0; attempt < 100 && !placed; attempt++) {
      const horiz = Math.random() < 0.5;
      const maxX = horiz ? 6 - spec.len : 5;
      const maxY = horiz ? 5 : 6 - spec.len;
      const sx = Math.floor(Math.random() * (maxX + 1));
      const sy = Math.floor(Math.random() * (maxY + 1));
      const cells: ShipCell[] = Array.from({ length: spec.len }, (_, i) => ({
        x: horiz ? sx + i : sx,
        y: horiz ? sy : sy + i,
      }));
      if (cells.every((c) => !occupied.has(`${c.x},${c.y}`))) {
        cells.forEach((c) => occupied.add(`${c.x},${c.y}`));
        fleet.push({ id: spec.id, cells });
        placed = true;
      }
    }
    if (!placed) {
      return [
        { id: 1, cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }] },
        { id: 2, cells: [{ x: 0, y: 2 }, { x: 1, y: 2 }] },
        { id: 3, cells: [{ x: 4, y: 4 }, { x: 4, y: 5 }] },
      ];
    }
  }
  return fleet;
}

export function MiniBattleshipBoard({
  state,
  yourRole,
  opponentName = 'AtlasBot',
  onLeave,
  onRevealComplete,
  onMove,
}: {
  state: MiniBattleshipPublicState;
  yourRole: PlayerRole;
  opponentName?: string;
  seriesScores?: SeriesScores;
  onLeave?: () => void;
  onRevealComplete?: () => void;
  onMove: (m: unknown) => void;
}) {
  // Placement draft state
  const [draftShips, setDraftShips] = useState<Ship[]>([]);
  const [activeShipId, setActiveShipId] = useState<number>(1);
  const [orientation, setOrientation] = useState<'h' | 'v'>('h');
  const [hoverCell, setHoverCell] = useState<ShipCell | null>(null);

  const prevWinnerRef = useRef<PlayerRole | null | undefined>(state.winner);
  const prevShotsLenRef = useRef<number>(state.myShots.length);

  // Reset local draft when returning to place phase
  useEffect(() => {
    if (state.phase === 'place' && !state.myPlaced) {
      setDraftShips([]);
      setActiveShipId(1);
      setOrientation('h');
      setHoverCell(null);
    }
  }, [state.phase, state.myPlaced]);

  // Press R to rotate during placement
  useEffect(() => {
    if (state.phase !== 'place' || state.myPlaced) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        setOrientation((o) => (o === 'h' ? 'v' : 'h'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.phase, state.myPlaced]);

  // Sound feedback on shots & winner
  useEffect(() => {
    if (state.myShots.length > prevShotsLenRef.current) {
      const latest = state.myShots[state.myShots.length - 1];
      if (latest?.hit) sound.boxPop();
      else sound.tick();
    }
    prevShotsLenRef.current = state.myShots.length;
  }, [state.myShots]);

  useEffect(() => {
    if (state.winner && state.winner !== prevWinnerRef.current) {
      if (state.winner === yourRole) sound.win();
      else sound.lose();
    }
    prevWinnerRef.current = state.winner;
  }, [state.winner, yourRole]);

  const winInfo: WinInfo | null = useMemo(() => {
    if (!state.winner) return null;
    return {
      winner: state.winner,
      reason:
        state.winner === yourRole
          ? 'Final shot · fleet destroyed'
          : `${opponentName} destroyed your fleet`,
    };
  }, [state.winner, yourRole, opponentName]);

  const { isRevealing, isResult, reducedMotion, skip } = useRevealThenResult(
    winInfo,
    2200,
    { onResult: onRevealComplete },
  );

  // Placement helpers
  const activeSpec = SHIP_SPECS.find((s) => s.id === activeShipId) ?? null;

  const previewPlacement = useMemo(() => {
    if (!hoverCell || !activeSpec || state.myPlaced) return null;
    const cells: ShipCell[] = Array.from({ length: activeSpec.len }, (_, i) => ({
      x: orientation === 'h' ? hoverCell.x + i : hoverCell.x,
      y: orientation === 'h' ? hoverCell.y : hoverCell.y + i,
    }));
    const inBounds = cells.every((c) => c.x >= 0 && c.x < 6 && c.y >= 0 && c.y < 6);
    const otherOccupied = new Set(
      draftShips
        .filter((s) => s.id !== activeSpec.id)
        .flatMap((s) => s.cells.map((c) => `${c.x},${c.y}`)),
    );
    const noOverlap = cells.every((c) => !otherOccupied.has(`${c.x},${c.y}`));
    return { cells, valid: inBounds && noOverlap };
  }, [hoverCell, activeSpec, orientation, draftShips, state.myPlaced]);

  const handlePlaceCellClick = useCallback(
    (x: number, y: number) => {
      if (state.myPlaced) return;
      // Clicking an already placed ship picks it back up
      const existing = draftShips.find((s) => s.cells.some((c) => c.x === x && c.y === y));
      if (existing) {
        setDraftShips((prev) => prev.filter((s) => s.id !== existing.id));
        setActiveShipId(existing.id);
        return;
      }
      if (!activeSpec) return;
      const cells: ShipCell[] = Array.from({ length: activeSpec.len }, (_, i) => ({
        x: orientation === 'h' ? x + i : x,
        y: orientation === 'h' ? y : y + i,
      }));
      const inBounds = cells.every((c) => c.x >= 0 && c.x < 6 && c.y >= 0 && c.y < 6);
      const otherOccupied = new Set(
        draftShips
          .filter((s) => s.id !== activeSpec.id)
          .flatMap((s) => s.cells.map((c) => `${c.x},${c.y}`)),
      );
      if (!inBounds || !cells.every((c) => !otherOccupied.has(`${c.x},${c.y}`))) return;

      const nextShips = [...draftShips.filter((s) => s.id !== activeSpec.id), { id: activeSpec.id, cells }];
      setDraftShips(nextShips);
      sound.tick();
      const nextUnplaced = SHIP_SPECS.find((sp) => !nextShips.some((ns) => ns.id === sp.id));
      if (nextUnplaced) setActiveShipId(nextUnplaced.id);
    },
    [state.myPlaced, draftShips, activeSpec, orientation],
  );

  const handleAutoPlace = () => {
    if (state.myPlaced) return;
    const fleet = generateRandomFleet();
    setDraftShips(fleet);
    sound.tick();
  };

  const handleClear = () => {
    if (state.myPlaced) return;
    setDraftShips([]);
    setActiveShipId(1);
    sound.tick();
  };

  const handleStartBattle = () => {
    if (draftShips.length !== 3 || state.myPlaced) return;
    onMove({ action: 'place', ships: draftShips });
  };

  const myEffectiveShips = state.myPlaced ? (state.myShips ?? draftShips) : draftShips;
  const oppShots = state.oppShots ?? [];
  const myHits = state.myShots.filter((s) => s.hit).length;
  const oppHits = oppShots.filter((s) => s.hit).length;
  const isMyTurn = state.phase === 'battle' && state.turn === yourRole && !state.winner && !isRevealing;

  const sunkEnemyShipIds = useMemo(
    () => new Set(state.myShots.map((s) => s.sunkShipId).filter((id): id is number => Boolean(id))),
    [state.myShots],
  );

  // Render Place Screen
  if (state.phase === 'place') {
    return (
      <div className="animate-phase-fade w-full max-w-4xl mx-auto flex flex-col items-center gap-6 py-2">
        {/* Status Pill */}
        <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[#10302b] border border-[#2dd4bf]/35 text-xs font-medium text-[#eaf3ee]">
          <span className="font-semibold">
            {state.myPlaced ? `Waiting for ${opponentName}…` : 'Place your fleet'}
          </span>
          <span className="text-[#a8bdb4]">
            {state.myPlaced ? '3 of 3 ships ready' : `${draftShips.length} of 3 ships placed`}
          </span>
        </div>

        {/* 2-Column Placement Area */}
        <div className="w-full flex flex-col md:flex-row items-center md:items-stretch justify-center gap-6">
          {/* 6x6 Placement Grid */}
          <div
            onMouseLeave={() => setHoverCell(null)}
            className="rounded-3xl bg-[#151c19] border border-[#2a3a34] p-4 sm:p-5 shadow-2xl"
          >
            <div className="grid grid-cols-[20px_repeat(6,1fr)] gap-1.5 sm:gap-2 mb-1.5">
              <div />
              {COL_LABELS.map((col) => (
                <div
                  key={col}
                  className="text-center text-[11px] font-semibold text-[#a8bdb4] w-10 sm:w-12"
                >
                  {col}
                </div>
              ))}
            </div>

            <div className="space-y-1.5 sm:space-y-2">
              {Array.from({ length: 6 }).map((_, y) => (
                <div key={y} className="grid grid-cols-[20px_repeat(6,1fr)] gap-1.5 sm:gap-2 items-center">
                  <div className="text-[11px] font-semibold text-[#a8bdb4] text-right pr-1">
                    {y + 1}
                  </div>
                  {Array.from({ length: 6 }).map((__, x) => {
                    const placedShip = myEffectiveShips.find((s) =>
                      s.cells.some((c) => c.x === x && c.y === y),
                    );
                    const isPreview = previewPlacement?.cells.some((c) => c.x === x && c.y === y);
                    const previewValid = previewPlacement?.valid ?? false;

                    return (
                      <button
                        key={`${x}-${y}`}
                        type="button"
                        disabled={state.myPlaced}
                        onMouseEnter={() => setHoverCell({ x, y })}
                        onFocus={() => setHoverCell({ x, y })}
                        onClick={() => handlePlaceCellClick(x, y)}
                        aria-label={`Square ${COL_LABELS[x]}${y + 1}${placedShip ? ', ship placed' : ', empty'}`}
                        className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl border transition-all duration-150 ${
                          placedShip
                            ? 'bg-[#10302b] border-2 border-[#2dd4bf] shadow-[0_0_12px_rgba(45,212,191,0.2)]'
                            : isPreview
                              ? previewValid
                                ? 'bg-[#10302b]/70 border-2 border-dashed border-[#2dd4bf]'
                                : 'bg-[#3b1518]/70 border-2 border-dashed border-[#fb7185]'
                              : 'bg-[#18221e] border-[#2a3a34] hover:border-[#3f554b]'
                        } ${state.myPlaced ? 'cursor-default' : 'cursor-pointer'}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Right Panel: Your Ships */}
          <div className="w-full max-w-sm rounded-3xl bg-[#151c19] border border-[#2a3a34] p-5 flex flex-col justify-between gap-4 shadow-2xl">
            <div className="space-y-3">
              <h3 className="font-grotesk font-bold text-base text-[#eaf3ee]">Your ships</h3>

              <div className="space-y-2.5">
                {SHIP_SPECS.map((spec) => {
                  const isPlaced = myEffectiveShips.some((s) => s.id === spec.id);
                  const isActive = !isPlaced && activeShipId === spec.id && !state.myPlaced;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      disabled={state.myPlaced}
                      onClick={() => setActiveShipId(spec.id)}
                      className={`w-full rounded-2xl px-4 py-3 flex items-center justify-between border transition-all text-left ${
                        isActive
                          ? 'bg-[#10302b]/80 border-[#2dd4bf] shadow-[0_0_18px_rgba(45,212,191,0.16)]'
                          : isPlaced
                            ? 'bg-[#18221e] border-[#2a3a34]'
                            : 'bg-[#18221e]/70 border-[#2a3a34] hover:border-[#3f554b]'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="font-grotesk font-semibold text-sm text-[#eaf3ee]">
                          {spec.name}
                        </div>
                        <div className="flex items-center gap-1">
                          {Array.from({ length: spec.len }).map((_, idx) => (
                            <span
                              key={idx}
                              className={`w-3.5 h-2.5 rounded-xs ${
                                isPlaced
                                  ? 'bg-[#2dd4bf]'
                                  : isActive
                                    ? 'border border-[#2dd4bf] bg-[#2dd4bf]/20'
                                    : 'border border-[#3f554b]'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          isPlaced
                            ? 'text-[#5eead4]'
                            : isActive
                              ? 'text-[#2dd4bf]'
                              : 'text-[#a8bdb4]'
                        }`}
                      >
                        {isPlaced ? 'Placed' : isActive ? 'Placing…' : 'Waiting'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] leading-relaxed text-[#a8bdb4] pt-1">
                Click a square to place the ship. Press <kbd className="px-1 py-0.5 rounded bg-[#18221e] border border-[#2a3a34] text-[#eaf3ee]">R</kbd> or use Rotate to switch between horizontal and vertical. Ships can&apos;t overlap.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={state.myPlaced}
                  onClick={() => setOrientation((o) => (o === 'h' ? 'v' : 'h'))}
                  className="h-10 rounded-xl bg-[#18221e] hover:bg-[#1e2a25] border border-[#2a3a34] text-xs font-semibold text-[#eaf3ee] flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer transition"
                >
                  <RotateCw className="w-3.5 h-3.5 text-[#2dd4bf]" aria-hidden="true" />
                  <span>{orientation === 'h' ? 'Horiz (R)' : 'Vert (R)'}</span>
                </button>
                <button
                  type="button"
                  disabled={state.myPlaced}
                  onClick={handleAutoPlace}
                  className="h-10 rounded-xl bg-[#18221e] hover:bg-[#1e2a25] border border-[#2a3a34] text-xs font-semibold text-[#eaf3ee] flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer transition"
                >
                  <Shuffle className="w-3.5 h-3.5 text-[#2dd4bf]" aria-hidden="true" />
                  <span>Auto-place</span>
                </button>
                <button
                  type="button"
                  disabled={state.myPlaced || draftShips.length === 0}
                  onClick={handleClear}
                  className="h-10 rounded-xl bg-[#18221e] hover:bg-[#1e2a25] border border-[#2a3a34] text-xs font-semibold text-[#eaf3ee] flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer transition"
                >
                  <Trash2 className="w-3.5 h-3.5 text-[#a8bdb4]" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              </div>

              <button
                type="button"
                disabled={draftShips.length !== 3 || state.myPlaced}
                onClick={handleStartBattle}
                className="w-full h-11 rounded-xl bg-[#2dd4bf] hover:bg-[#5eead4] disabled:bg-[#2a3a34] disabled:text-[#a8bdb4] text-[#04201c] font-grotesk font-bold text-sm transition cursor-pointer disabled:cursor-not-allowed"
              >
                {state.myPlaced ? 'Ready — Waiting…' : 'Start battle'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Render Result Screen (Screen 3 from reference) after reveal finishes
  if (isResult && winInfo) {
    const accuracy = state.myShots.length > 0 ? Math.round((myHits / state.myShots.length) * 100) : 0;
    const oppAccuracy = oppShots.length > 0 ? Math.round((oppHits / oppShots.length) * 100) : 0;
    const isWin = winInfo.winner === yourRole;
    const enemyShips = state.oppShips ?? [];

    return (
      <div className="animate-phase-fade w-full max-w-4xl mx-auto flex flex-col items-center gap-6 py-2">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#10302b] border border-[#2dd4bf]/40 text-xs font-semibold text-[#5eead4]">
          {winInfo.reason}
        </div>

        <div className="w-full flex flex-col md:flex-row items-center md:items-stretch justify-center gap-6">
          {/* Final Enemy Waters Grid */}
          <div className="rounded-3xl bg-[#151c19] border-2 border-[#2dd4bf]/60 p-4 sm:p-5 shadow-2xl">
            <div className="grid grid-cols-[18px_repeat(6,1fr)] gap-1.5 mb-1.5">
              <div />
              {COL_LABELS.map((col) => (
                <div key={col} className="text-center text-[11px] font-semibold text-[#a8bdb4] w-9 sm:w-11">
                  {col}
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              {Array.from({ length: 6 }).map((_, y) => (
                <div key={y} className="grid grid-cols-[18px_repeat(6,1fr)] gap-1.5 items-center">
                  <div className="text-[11px] font-semibold text-[#a8bdb4] text-right pr-1">{y + 1}</div>
                  {Array.from({ length: 6 }).map((__, x) => {
                    const shot = state.myShots.find((s) => s.x === x && s.y === y);
                    const isLatest =
                      state.myShots.length > 0 &&
                      state.myShots[state.myShots.length - 1].x === x &&
                      state.myShots[state.myShots.length - 1].y === y;
                    const hasEnemyShip = enemyShips.some((sp) => sp.cells.some((c) => c.x === x && c.y === y));
                    return (
                      <div
                        key={`${x}-${y}`}
                        className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center text-sm font-black border ${
                          shot?.hit
                            ? `bg-[#f46a55] border-[#fb7185] text-[#2b0905] ${isLatest ? 'ring-2 ring-white' : ''}`
                            : hasEnemyShip
                              ? 'bg-[#2b1e08] border-[#ffb547]/60 text-[#ffb547]'
                              : shot
                                ? 'bg-[#18221e] border-[#2a3a34] text-[#a8bdb4]'
                                : 'bg-[#18221e] border-[#2a3a34]'
                        }`}
                      >
                        {shot ? (shot.hit ? '×' : '•') : ''}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Result Summary Card */}
          <div className="animate-modal-card-in w-full max-w-md rounded-3xl bg-[#151c19] border border-[#2a3a34] p-6 flex flex-col justify-between gap-5 shadow-2xl">
            <div>
              <h2
                className={`font-grotesk font-bold text-3xl ${
                  isWin ? 'text-[#5eead4]' : 'text-[#ffc766]'
                }`}
              >
                {isWin ? 'You sank the fleet!' : `${opponentName} sank your fleet`}
              </h2>
              <p className="mt-1 text-xs text-[#a8bdb4]">
                {isWin
                  ? `${opponentName}'s last ship went down on shot ${state.myShots.length}.`
                  : `Your last ship went down on shot ${oppShots.length}.`}
              </p>

              {/* 3 Stat Cards */}
              <div className="mt-5 grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-[#18221e] border border-[#2a3a34] p-3 text-center">
                  <div className="font-grotesk font-bold text-2xl text-[#eaf3ee] tabular-nums">
                    {isWin ? state.myShots.length : oppShots.length}
                  </div>
                  <div className="text-[11px] text-[#a8bdb4]">Shots</div>
                </div>
                <div className="rounded-2xl bg-[#18221e] border border-[#2a3a34] p-3 text-center">
                  <div className="font-grotesk font-bold text-2xl text-[#f46a55] tabular-nums">
                    {isWin ? myHits : oppHits}
                  </div>
                  <div className="text-[11px] text-[#a8bdb4]">Hits</div>
                </div>
                <div className="rounded-2xl bg-[#18221e] border border-[#2a3a34] p-3 text-center">
                  <div className="font-grotesk font-bold text-2xl text-[#5eead4] tabular-nums">
                    {isWin ? accuracy : oppAccuracy}%
                  </div>
                  <div className="text-[11px] text-[#a8bdb4]">Accuracy</div>
                </div>
              </div>

              {/* Per-Ship Breakdown */}
              <div className="mt-4 space-y-2">
                {SHIP_SPECS.map((spec) => {
                  const sunkIdx = state.myShots.findIndex((s) => s.sunkShipId === spec.id);
                  const sunk = sunkIdx !== -1;
                  return (
                    <div
                      key={spec.id}
                      className="rounded-xl bg-[#18221e] border border-[#2a3a34] px-3.5 py-2 flex items-center justify-between text-xs"
                    >
                      <span className="font-semibold text-[#eaf3ee]">
                        {spec.name} ({spec.len})
                      </span>
                      <span className={sunk ? 'font-semibold text-[#f46a55]' : 'text-[#a8bdb4]'}>
                        {sunk ? `Sunk · shot ${sunkIdx + 1}` : 'Survived'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onMove({ action: 'restart' })}
                className="h-11 rounded-xl bg-[#2dd4bf] hover:bg-[#5eead4] text-[#04201c] font-grotesk font-bold text-sm transition cursor-pointer"
              >
                Play again
              </button>
              {onLeave && (
                <button
                  type="button"
                  onClick={onLeave}
                  className="h-11 rounded-xl bg-[#18221e] hover:bg-[#1e2a25] border border-[#2a3a34] text-[#eaf3ee] font-semibold text-sm transition cursor-pointer"
                >
                  Back to menu
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Render Battle Screen (Screen 2) & Revealing Phase
  const myLatestShot = state.myShots[state.myShots.length - 1] ?? null;
  const oppLatestShot = oppShots[oppShots.length - 1] ?? null;
  const finalSunkShipId = myLatestShot?.sunkShipId;

  return (
    <div
      className="animate-phase-fade w-full max-w-4xl mx-auto flex flex-col items-center gap-5 py-2"
      onClick={isRevealing ? skip : undefined}
    >
      <div className="sr-only" aria-live="polite">
        {winInfo
          ? winInfo.reason
          : isMyTurn
            ? 'Your turn. Pick a square to fire.'
            : `${opponentName}'s turn.`}
      </div>

      {/* Top Status Pill */}
      <div className="flex items-center gap-2.5 flex-wrap justify-center">
        <div
          className={`inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full border text-xs font-medium ${
            isRevealing
              ? 'bg-[#10302b] border-[#2dd4bf]/60 text-[#5eead4]'
              : isMyTurn
                ? 'bg-[#10302b] border-[#2dd4bf]/45 text-[#eaf3ee]'
                : 'bg-[#151c19] border-[#2a3a34] text-[#a8bdb4]'
          }`}
        >
          <span className="font-semibold">
            {isRevealing && winInfo
              ? winInfo.reason
              : isMyTurn
                ? 'Your turn · pick a square to fire'
                : `${opponentName} is firing…`}
          </span>
          {!isRevealing && (
            <span className="text-[#a8bdb4]">
              Shots {state.myShots.length} · Hits {myHits}
            </span>
          )}
        </div>

        {isRevealing && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              skip();
            }}
            className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#eaf3ee] cursor-pointer transition"
          >
            Skip
          </button>
        )}
      </div>

      {/* Side-by-Side Battle Grids */}
      <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-6 place-items-center">
        {/* Left: Enemy Waters */}
        <div className="w-full max-w-[360px] space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[#eaf3ee]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#ffb547]" aria-hidden="true" />
              <span>Enemy waters</span>
            </div>
            <span className="text-[11px] font-bold tracking-wider uppercase text-[#5eead4]">
              {isMyTurn ? 'FIRE HERE' : isRevealing ? 'DESTROYED' : 'STANDBY'}
            </span>
          </div>

          <div
            className={`rounded-3xl bg-[#151c19] p-4 border-2 transition-all duration-300 ${
              isMyTurn
                ? 'border-[#2dd4bf] shadow-[0_0_28px_rgba(45,212,191,0.16)]'
                : isRevealing
                  ? 'border-[#f46a55] shadow-[0_0_28px_rgba(244,106,85,0.2)]'
                  : 'border-[#2a3a34]'
            }`}
          >
            <div className="grid grid-cols-[16px_repeat(6,1fr)] gap-1.5 mb-1.5">
              <div />
              {COL_LABELS.map((col) => (
                <div key={col} className="text-center text-[10px] font-semibold text-[#a8bdb4]">
                  {col}
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              {Array.from({ length: 6 }).map((_, y) => (
                <div key={y} className="grid grid-cols-[16px_repeat(6,1fr)] gap-1.5 items-center">
                  <div className="text-[10px] font-semibold text-[#a8bdb4] text-right pr-1">{y + 1}</div>
                  {Array.from({ length: 6 }).map((__, x) => {
                    const shot = state.myShots.find((s) => s.x === x && s.y === y);
                    const isLatest = myLatestShot?.x === x && myLatestShot?.y === y;
                    const isFinalSunkCell =
                      isRevealing &&
                      finalSunkShipId !== undefined &&
                      state.oppShips
                        ?.find((sp) => sp.id === finalSunkShipId)
                        ?.cells.some((c) => c.x === x && c.y === y);
                    const canFire = isMyTurn && !shot;

                    return (
                      <button
                        key={`${x}-${y}`}
                        type="button"
                        disabled={!canFire}
                        onClick={() => onMove({ action: 'fire', x, y })}
                        aria-label={`Enemy square ${COL_LABELS[x]}${y + 1}${shot ? (shot.hit ? ', hit' : ', miss') : ', uncharted'}`}
                        className={`aspect-square w-full rounded-xl border text-sm font-black flex items-center justify-center transition-all duration-150 ${
                          shot?.hit
                            ? `bg-[#f46a55] border-[#fb7185] text-[#2b0905] ${
                                isFinalSunkCell && !reducedMotion ? 'animate-pulse ring-2 ring-white' : isLatest ? 'ring-2 ring-white/85' : ''
                              }`
                            : shot
                              ? 'bg-[#18221e] border-[#2a3a34] text-[#a8bdb4]'
                              : canFire
                                ? 'bg-[#18221e] border-[#2a3a34] hover:border-[#2dd4bf] hover:bg-[#10302b]/60 cursor-crosshair'
                                : 'bg-[#18221e] border-[#2a3a34] cursor-default'
                        }`}
                      >
                        {shot ? (shot.hit ? '×' : '•') : ''}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Enemy Ship Pips */}
          <div className="flex items-center justify-center gap-2 flex-wrap">
            {SHIP_SPECS.map((spec) => {
              const sunk = sunkEnemyShipIds.has(spec.id);
              return (
                <div
                  key={spec.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#151c19] border border-[#2a3a34] text-[11px] font-medium text-[#a8bdb4]"
                >
                  <span className={sunk ? 'line-through text-[#f46a55]' : 'text-[#eaf3ee]'}>
                    {spec.name}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: spec.len }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`w-1.5 h-1.5 rounded-full ${
                          sunk ? 'bg-[#f46a55]' : 'bg-[#3f554b]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Your Fleet */}
        <div className="w-full max-w-[360px] space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[#eaf3ee]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2dd4bf]" aria-hidden="true" />
              <span>Your fleet</span>
            </div>
            <span className="text-[11px] font-medium text-[#a8bdb4]">
              {opponentName} hit {oppHits}
            </span>
          </div>

          <div className="rounded-3xl bg-[#151c19] p-4 border border-[#2a3a34]">
            <div className="grid grid-cols-[16px_repeat(6,1fr)] gap-1.5 mb-1.5">
              <div />
              {COL_LABELS.map((col) => (
                <div key={col} className="text-center text-[10px] font-semibold text-[#a8bdb4]">
                  {col}
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              {Array.from({ length: 6 }).map((_, y) => (
                <div key={y} className="grid grid-cols-[16px_repeat(6,1fr)] gap-1.5 items-center">
                  <div className="text-[10px] font-semibold text-[#a8bdb4] text-right pr-1">{y + 1}</div>
                  {Array.from({ length: 6 }).map((__, x) => {
                    const hasShip = myEffectiveShips.some((s) =>
                      s.cells.some((c) => c.x === x && c.y === y),
                    );
                    const shot = oppShots.find((s) => s.x === x && s.y === y);
                    const isLatest = oppLatestShot?.x === x && oppLatestShot?.y === y;
                    return (
                      <div
                        key={`${x}-${y}`}
                        aria-label={`Your square ${COL_LABELS[x]}${y + 1}${hasShip ? ', your ship' : ''}${shot ? (shot.hit ? ', hit' : ', miss') : ''}`}
                        className={`aspect-square w-full rounded-xl border text-sm font-black flex items-center justify-center ${
                          shot?.hit
                            ? `bg-[#2c1514] border-2 border-[#f46a55] text-[#f46a55] ${isLatest ? 'ring-2 ring-white/80' : ''}`
                            : hasShip
                              ? 'bg-[#10302b] border-2 border-[#2dd4bf]'
                              : shot
                                ? `bg-[#18221e] border-[#2a3a34] text-[#a8bdb4] ${isLatest ? 'ring-1 ring-[#ffb547]/70' : ''}`
                                : 'bg-[#18221e] border-[#2a3a34]'
                        }`}
                      >
                        {shot ? (shot.hit ? '×' : '•') : ''}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Your Ship Pips */}
          <div className="flex items-center justify-center gap-2 flex-wrap">
            {SHIP_SPECS.map((spec) => {
              const ship = myEffectiveShips.find((s) => s.id === spec.id);
              const hitsOnShip = ship
                ? ship.cells.filter((c) => oppShots.some((sh) => sh.x === c.x && sh.y === c.y)).length
                : 0;
              return (
                <div
                  key={spec.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#151c19] border border-[#2a3a34] text-[11px] font-medium text-[#a8bdb4]"
                >
                  <span className={hitsOnShip >= spec.len ? 'line-through text-[#f46a55]' : 'text-[#eaf3ee]'}>
                    {spec.name}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: spec.len }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`w-1.5 h-1.5 rounded-full ${
                          idx < hitsOnShip ? 'bg-[#f46a55]' : 'bg-[#2dd4bf]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
