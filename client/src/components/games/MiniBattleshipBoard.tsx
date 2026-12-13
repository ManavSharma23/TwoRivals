import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlayerRole, SeriesScores } from '@tworivals/shared';
import { Crosshair, Flame, Radar, RotateCw, Shuffle, Trash2 } from 'lucide-react';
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

interface LastBattleAction {
  player: PlayerRole;
  type: 'hit' | 'miss' | 'sunk' | 'sonar';
  x: number;
  y: number;
  shipId?: number;
  sonarCount?: number;
}

interface MiniBattleshipPublicState {
  phase: 'place' | 'battle';
  myShips?: Ship[];
  myPlaced: boolean;
  oppPlaced: boolean;
  myShots: ShotResult[];
  oppShots?: ShotResult[];
  mySunkEnemyShips?: Ship[];
  oppShips?: Ship[];
  myStreak?: number;
  oppStreak?: number;
  mySonarUsed?: boolean;
  myLastSonar?: { x: number; y: number; count: number } | null;
  lastAction?: LastBattleAction | null;
  turn: PlayerRole;
  winner?: PlayerRole | null;
}

const SHIP_SPECS: { id: number; name: string; len: number }[] = [
  { id: 1, name: 'Cruiser', len: 3 },
  { id: 2, name: 'Patrol A', len: 2 },
  { id: 3, name: 'Patrol B', len: 2 },
];

const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];
const PLACE_SECONDS = 15;
const TURN_SECONDS = 15;

function coordLabel(x: number, y: number): string {
  return `${COL_LABELS[x] ?? '?'}${y + 1}`;
}

function generateRandomFleet(existing: Ship[] = []): Ship[] {
  const occupied = new Set<string>();
  const fleet: Ship[] = [...existing];
  for (const s of existing) {
    s.cells.forEach((c) => occupied.add(`${c.x},${c.y}`));
  }
  for (const spec of SHIP_SPECS) {
    if (fleet.some((s) => s.id === spec.id)) continue;
    let placed = false;
    for (let attempt = 0; attempt < 120 && !placed; attempt++) {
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

/**
 * Computes connected naval hull styling for a cell belonging to `ship`
 * so cells within the same ship connect seamlessly while separate adjacent
 * ships keep a crisp gap and never visually merge.
 */
function getHullSegment(ship: Ship, x: number, y: number) {
  const hasLeft = ship.cells.some((c) => c.x === x - 1 && c.y === y);
  const hasRight = ship.cells.some((c) => c.x === x + 1 && c.y === y);
  const hasUp = ship.cells.some((c) => c.x === x && c.y === y - 1);
  const hasDown = ship.cells.some((c) => c.x === x && c.y === y + 1);

  const isHorizontal = hasLeft || hasRight;
  const isVertical = hasUp || hasDown;

  let roundClass = 'rounded-xl';
  if (isHorizontal) {
    if (!hasLeft && hasRight) roundClass = 'rounded-l-full rounded-r-none';
    else if (hasLeft && hasRight) roundClass = 'rounded-none';
    else if (hasLeft && !hasRight) roundClass = 'rounded-r-full rounded-l-none';
  } else if (isVertical) {
    if (!hasUp && hasDown) roundClass = 'rounded-t-full rounded-b-none';
    else if (hasUp && hasDown) roundClass = 'rounded-none';
    else if (hasUp && !hasDown) roundClass = 'rounded-b-full rounded-t-none';
  }

  return {
    roundClass,
    hasLeft,
    hasRight,
    hasUp,
    hasDown,
    isHorizontal,
  };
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
  // Placement draft & 15s timer
  const [draftShips, setDraftShips] = useState<Ship[]>([]);
  const [activeShipId, setActiveShipId] = useState<number>(1);
  const [orientation, setOrientation] = useState<'h' | 'v'>('h');
  const [hoverCell, setHoverCell] = useState<ShipCell | null>(null);
  const [placeTimeLeft, setPlaceTimeLeft] = useState<number>(PLACE_SECONDS);

  // Battle state: 15s turn timer, Sonar mode, hover, combat juice
  const [turnTimeLeft, setTurnTimeLeft] = useState<number>(TURN_SECONDS);
  const [sonarMode, setSonarMode] = useState<boolean>(false);
  const [battleHover, setBattleHover] = useState<ShipCell | null>(null);
  const [boardShake, setBoardShake] = useState<boolean>(false);
  const [sunkToast, setSunkToast] = useState<string | null>(null);

  const prevWinnerRef = useRef<PlayerRole | null | undefined>(state.winner);
  const prevShotsLenRef = useRef<number>(state.myShots.length);
  const prevOppShotsLenRef = useRef<number>(state.oppShots?.length ?? 0);
  const autoPlacedRef = useRef<boolean>(false);
  const autoFiredTurnKeyRef = useRef<string | null>(null);

  // Reset placement draft on fresh place phase
  useEffect(() => {
    if (state.phase === 'place' && !state.myPlaced) {
      setDraftShips([]);
      setActiveShipId(1);
      setOrientation('h');
      setHoverCell(null);
      setPlaceTimeLeft(PLACE_SECONDS);
      autoPlacedRef.current = false;
      setSonarMode(false);
    }
  }, [state.phase, state.myPlaced]);

  // 15s placement countdown (auto-locks layout on expiry)
  useEffect(() => {
    if (state.phase !== 'place' || state.myPlaced) return;
    if (placeTimeLeft <= 0) {
      if (!autoPlacedRef.current) {
        autoPlacedRef.current = true;
        const completed = generateRandomFleet(draftShips);
        setDraftShips(completed);
        onMove({ action: 'place', ships: completed });
      }
      return;
    }
    const id = window.setTimeout(() => setPlaceTimeLeft((p) => Math.max(0, p - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [state.phase, state.myPlaced, placeTimeLeft, draftShips, onMove]);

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

  const oppShots = state.oppShots ?? [];
  const isMyTurn = state.phase === 'battle' && state.turn === yourRole && !state.winner && !isRevealing;

  // Reset & tick 15s turn timer on every turn / bonus shot
  const turnKey = `${state.phase}-${state.turn}-${state.myShots.length}-${oppShots.length}-${state.mySonarUsed ? 1 : 0}`;
  useEffect(() => {
    if (isMyTurn) {
      setTurnTimeLeft(TURN_SECONDS);
    } else {
      setSonarMode(false);
    }
  }, [isMyTurn, turnKey]);

  useEffect(() => {
    if (!isMyTurn) return;
    if (turnTimeLeft <= 0) {
      if (autoFiredTurnKeyRef.current !== turnKey) {
        autoFiredTurnKeyRef.current = turnKey;
        const shotSet = new Set(state.myShots.map((s) => `${s.x},${s.y}`));
        const avail: ShipCell[] = [];
        for (let y = 0; y < 6; y++) {
          for (let x = 0; x < 6; x++) {
            if (!shotSet.has(`${x},${y}`)) avail.push({ x, y });
          }
        }
        if (avail.length > 0) {
          const pick = avail[Math.floor(Math.random() * avail.length)];
          onMove({ action: 'fire', x: pick.x, y: pick.y });
        }
      }
      return;
    }
    const id = window.setTimeout(() => setTurnTimeLeft((p) => Math.max(0, p - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [isMyTurn, turnTimeLeft, turnKey, state.myShots, onMove]);

  // Combat juice: sound, board shake, SUNK! toast
  useEffect(() => {
    if (state.myShots.length > prevShotsLenRef.current) {
      const latest = state.myShots[state.myShots.length - 1];
      if (latest?.hit) {
        sound.boxPop();
        if (!reducedMotion) {
          setBoardShake(true);
          window.setTimeout(() => setBoardShake(false), 380);
        }
        if (latest.sunkShipId) {
          const name = SHIP_SPECS.find((s) => s.id === latest.sunkShipId)?.name ?? 'Ship';
          setSunkToast(`SUNK! ${name}`);
          window.setTimeout(() => setSunkToast(null), 2200);
        }
      } else {
        sound.tick();
      }
    }
    prevShotsLenRef.current = state.myShots.length;
  }, [state.myShots, reducedMotion]);

  useEffect(() => {
    if (oppShots.length > prevOppShotsLenRef.current) {
      const latest = oppShots[oppShots.length - 1];
      if (latest?.hit && !reducedMotion) {
        setBoardShake(true);
        window.setTimeout(() => setBoardShake(false), 380);
      }
    }
    prevOppShotsLenRef.current = oppShots.length;
  }, [oppShots, reducedMotion]);

  useEffect(() => {
    if (state.winner && state.winner !== prevWinnerRef.current) {
      if (state.winner === yourRole) sound.win();
      else sound.lose();
    }
    prevWinnerRef.current = state.winner;
  }, [state.winner, yourRole]);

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

  const handleRandomize = () => {
    if (state.myPlaced) return;
    setDraftShips(generateRandomFleet());
    sound.tick();
  };

  const handleClear = () => {
    if (state.myPlaced) return;
    setDraftShips([]);
    setActiveShipId(1);
    sound.tick();
  };

  const handleReady = () => {
    if (draftShips.length !== 3 || state.myPlaced) return;
    onMove({ action: 'place', ships: draftShips });
  };

  const myEffectiveShips = state.myPlaced ? (state.myShips ?? draftShips) : draftShips;
  const myHits = state.myShots.filter((s) => s.hit).length;
  const oppHits = oppShots.filter((s) => s.hit).length;
  const accuracy = state.myShots.length > 0 ? Math.round((myHits / state.myShots.length) * 100) : 0;
  const remainingEnemySegments = Math.max(0, 7 - myHits);
  const myStreak = state.myStreak ?? 0;

  const sunkEnemyShipIds = useMemo(
    () => new Set(state.myShots.map((s) => s.sunkShipId).filter((id): id is number => Boolean(id))),
    [state.myShots],
  );
  const sunkEnemyShips = state.mySunkEnemyShips ?? [];

  // Sonar 2x2 origin clamped to 0..4
  const sonarAnchor = useMemo(() => {
    if (!sonarMode || !battleHover) return null;
    return {
      x: Math.min(4, Math.max(0, battleHover.x)),
      y: Math.min(4, Math.max(0, battleHover.y)),
    };
  }, [sonarMode, battleHover]);

  const lastActionText = useMemo(() => {
    const la = state.lastAction;
    if (!la) return null;
    const actor = la.player === yourRole ? 'You' : opponentName;
    if (la.type === 'sonar') {
      const end = coordLabel(la.x + 1, la.y + 1);
      return `${actor} scanned ${coordLabel(la.x, la.y)}–${end}: ${la.sonarCount ?? 0} hidden segment${la.sonarCount === 1 ? '' : 's'}`;
    }
    const sq = coordLabel(la.x, la.y);
    if (la.type === 'sunk') {
      const name = SHIP_SPECS.find((s) => s.id === la.shipId)?.name ?? 'a ship';
      return `${actor} sank ${name} at ${sq}!`;
    }
    return la.type === 'hit' ? `${actor} hit ${sq}!` : `${actor} missed ${sq}`;
  }, [state.lastAction, yourRole, opponentName]);

  // SCREEN 1: PLACE YOUR FLEET (15s Timer)
  if (state.phase === 'place') {
    const placePct = Math.max(0, Math.min(100, (placeTimeLeft / PLACE_SECONDS) * 100));
    return (
      <div className="animate-phase-fade w-full max-w-4xl mx-auto flex flex-col items-center gap-6 py-2">
        {/* Status Pill with 15s Timer */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="relative overflow-hidden inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[#10302b] border border-[#2dd4bf]/35 text-xs font-medium text-[#eaf3ee]">
            <span className="font-semibold">
              {state.myPlaced ? `Waiting for ${opponentName}…` : 'Place your fleet'}
            </span>
            <span className="text-[#a8bdb4]">
              {state.myPlaced
                ? '3 of 3 ships ready'
                : `${draftShips.length}/3 · ${placeTimeLeft}s`}
            </span>
            {!state.myPlaced && (
              <span
                className={`absolute bottom-0 left-0 h-0.5 transition-all duration-1000 ease-linear ${
                  placeTimeLeft <= 4 ? 'bg-[#ffb547]' : 'bg-[#2dd4bf]'
                }`}
                style={{ width: `${placePct}%` }}
              />
            )}
          </div>
        </div>

        <div className="w-full flex flex-col md:flex-row items-center md:items-stretch justify-center gap-6">
          {/* 6x6 Placement Grid with Connected Hull Preview */}
          <div
            onMouseLeave={() => setHoverCell(null)}
            className="rounded-3xl bg-[#151c19] border border-[#2a3a34] p-4 sm:p-5 shadow-2xl"
          >
            <div className="grid grid-cols-[20px_repeat(6,1fr)] gap-1.5 sm:gap-2 mb-1.5">
              <div />
              {COL_LABELS.map((col) => (
                <div key={col} className="text-center text-[11px] font-semibold text-[#a8bdb4] w-10 sm:w-12">
                  {col}
                </div>
              ))}
            </div>

            <div className="space-y-1.5 sm:space-y-2">
              {Array.from({ length: 6 }).map((_, y) => (
                <div key={y} className="grid grid-cols-[20px_repeat(6,1fr)] gap-1.5 sm:gap-2 items-center">
                  <div className="text-[11px] font-semibold text-[#a8bdb4] text-right pr-1">{y + 1}</div>
                  {Array.from({ length: 6 }).map((__, x) => {
                    const placedShip = myEffectiveShips.find((s) =>
                      s.cells.some((c) => c.x === x && c.y === y),
                    );
                    const isPreview = previewPlacement?.cells.some((c) => c.x === x && c.y === y);
                    const previewValid = previewPlacement?.valid ?? false;
                    const seg = placedShip ? getHullSegment(placedShip, x, y) : null;

                    return (
                      <button
                        key={`${x}-${y}`}
                        type="button"
                        disabled={state.myPlaced}
                        onMouseEnter={() => setHoverCell({ x, y })}
                        onFocus={() => setHoverCell({ x, y })}
                        onClick={() => handlePlaceCellClick(x, y)}
                        aria-label={`Square ${coordLabel(x, y)}${placedShip ? ', ship placed' : ', empty'}`}
                        className={`relative w-10 h-10 sm:w-12 sm:h-12 rounded-xl border border-[#2a3a34] bg-[#18221e] transition-colors ${
                          state.myPlaced ? 'cursor-default' : 'cursor-pointer hover:border-[#3f554b]'
                        }`}
                      >
                        {placedShip && seg && (
                          <span
                            className={`absolute inset-1 bg-[#10302b] border-2 border-[#2dd4bf] shadow-[0_0_12px_rgba(45,212,191,0.2)] flex items-center justify-center ${seg.roundClass} ${
                              seg.hasLeft ? '-left-2 border-l-0' : ''
                            } ${seg.hasRight ? '-right-2 border-r-0' : ''} ${
                              seg.hasUp ? '-top-2 border-t-0' : ''
                            } ${seg.hasDown ? '-bottom-2 border-b-0' : ''}`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-[#5eead4]/55" />
                          </span>
                        )}
                        {!placedShip && isPreview && (
                          <span
                            className={`absolute inset-0.5 rounded-xl border-2 border-dashed ${
                              previewValid
                                ? 'bg-[#10302b]/70 border-[#2dd4bf]'
                                : 'bg-[#3b1518]/70 border-[#fb7185]'
                            }`}
                          />
                        )}
                      </button>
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
                        <div className="font-grotesk font-semibold text-sm text-[#eaf3ee]">{spec.name}</div>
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
                          isPlaced ? 'text-[#5eead4]' : isActive ? 'text-[#2dd4bf]' : 'text-[#a8bdb4]'
                        }`}
                      >
                        {isPlaced ? 'Placed' : isActive ? 'Placing…' : 'Waiting'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] leading-relaxed text-[#a8bdb4] pt-1">
                Click a square to place or pick up a ship. Press{' '}
                <kbd className="px-1 py-0.5 rounded bg-[#18221e] border border-[#2a3a34] text-[#eaf3ee]">R</kbd>{' '}
                to rotate. Auto-locks at 0s.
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
                  onClick={handleRandomize}
                  className="h-10 rounded-xl bg-[#18221e] hover:bg-[#1e2a25] border border-[#2a3a34] text-xs font-semibold text-[#eaf3ee] flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer transition"
                >
                  <Shuffle className="w-3.5 h-3.5 text-[#2dd4bf]" aria-hidden="true" />
                  <span>Randomize</span>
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
                onClick={handleReady}
                className="w-full h-11 rounded-xl bg-[#2dd4bf] hover:bg-[#5eead4] disabled:bg-[#2a3a34] disabled:text-[#a8bdb4] text-[#04201c] font-grotesk font-bold text-sm transition cursor-pointer disabled:cursor-not-allowed"
              >
                {state.myPlaced ? 'Ready — Waiting…' : 'Ready'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // SCREEN 3: RESULT SCREEN (after reveal finishes)
  if (isResult && winInfo) {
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
                    const enemyShip = enemyShips.find((sp) => sp.cells.some((c) => c.x === x && c.y === y));
                    const seg = enemyShip ? getHullSegment(enemyShip, x, y) : null;
                    return (
                      <div
                        key={`${x}-${y}`}
                        className={`relative w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center text-sm font-black border border-[#2a3a34] bg-[#18221e] ${
                          shot && !shot.hit ? 'text-[#a8bdb4]' : ''
                        }`}
                      >
                        {enemyShip && seg && (
                          <span
                            className={`absolute inset-1 border-2 flex items-center justify-center ${
                              shot?.hit
                                ? 'bg-[#f46a55] border-[#fb7185] text-[#2b0905]'
                                : 'bg-[#2b1e08] border-[#ffb547]/70 text-[#ffb547]'
                            } ${seg.roundClass} ${seg.hasLeft ? '-left-1.5 border-l-0' : ''} ${
                              seg.hasRight ? '-right-1.5 border-r-0' : ''
                            } ${seg.hasUp ? '-top-1.5 border-t-0' : ''} ${
                              seg.hasDown ? '-bottom-1.5 border-b-0' : ''
                            } ${isLatest ? 'ring-2 ring-white' : ''}`}
                          >
                            {shot?.hit ? '×' : ''}
                          </span>
                        )}
                        {!enemyShip && shot ? '•' : ''}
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

  // SCREEN 2: BATTLE & REVEAL PHASE
  const myLatestShot = state.myShots[state.myShots.length - 1] ?? null;
  const oppLatestShot = oppShots[oppShots.length - 1] ?? null;
  const finalSunkShipId = myLatestShot?.sunkShipId;
  const turnPct = Math.max(0, Math.min(100, (turnTimeLeft / TURN_SECONDS) * 100));

  return (
    <div
      className={`animate-phase-fade w-full max-w-4xl mx-auto flex flex-col items-center gap-4 py-1 ${
        boardShake && !reducedMotion ? 'animate-card-shake' : ''
      }`}
      onClick={isRevealing ? skip : undefined}
    >
      <div className="sr-only" aria-live="polite">
        {winInfo
          ? winInfo.reason
          : isMyTurn
            ? `Your turn. ${turnTimeLeft} seconds left.`
            : `${opponentName}'s turn.`}
      </div>

      {/* Center Status Pill with 15s Timer Bar, Streak Badge, Accuracy & Segments Left */}
      <div className="flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-2 flex-wrap justify-center">
          {isMyTurn && myStreak > 0 && !isRevealing && (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#3b1518] border border-[#f46a55] text-[11px] font-extrabold text-[#fca5a5] shadow-sm">
              <Flame className="w-3.5 h-3.5 text-[#f46a55]" aria-hidden="true" />
              HIT! FIRE AGAIN · {myStreak}x Streak
            </span>
          )}

          <div
            className={`relative overflow-hidden inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full border text-xs font-medium ${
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
                  ? `Your turn · ${turnTimeLeft}s`
                  : `${opponentName} is firing…`}
            </span>
            {!isRevealing && (
              <span className="text-[#a8bdb4]">
                Accuracy {accuracy}% · {remainingEnemySegments} seg left
              </span>
            )}
            {isMyTurn && !isRevealing && (
              <span
                className={`absolute bottom-0 left-0 h-0.5 transition-all duration-1000 ease-linear ${
                  turnTimeLeft <= 4 ? 'bg-[#ffb547]' : 'bg-[#2dd4bf]'
                }`}
                style={{ width: `${turnPct}%` }}
              />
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

        {/* 1-line Last Action Indicator or SUNK! Toast */}
        <div className="h-4 flex items-center justify-center text-[11px]">
          {sunkToast ? (
            <span className="px-2.5 py-0.5 rounded-full bg-[#f46a55]/20 border border-[#f46a55]/60 text-[#fca5a5] font-bold">
              {sunkToast}
            </span>
          ) : lastActionText ? (
            <span className="text-[#a8bdb4]">{lastActionText}</span>
          ) : null}
        </div>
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
            <span className="text-[11px] font-bold tracking-wider uppercase text-[#5eead4] flex items-center gap-1">
              {sonarMode && sonarAnchor ? (
                <>
                  <Radar className="w-3 h-3 text-[#ffb547]" aria-hidden="true" />
                  <span className="text-[#ffb547]">
                    Scan {coordLabel(sonarAnchor.x, sonarAnchor.y)}–{coordLabel(sonarAnchor.x + 1, sonarAnchor.y + 1)}
                  </span>
                </>
              ) : isMyTurn && battleHover ? (
                <>
                  <Crosshair className="w-3 h-3" aria-hidden="true" />
                  <span>Fire at {coordLabel(battleHover.x, battleHover.y)}</span>
                </>
              ) : isMyTurn ? (
                'FIRE HERE'
              ) : isRevealing ? (
                'DESTROYED'
              ) : (
                'STANDBY'
              )}
            </span>
          </div>

          <div
            onMouseLeave={() => setBattleHover(null)}
            className={`rounded-3xl bg-[#151c19] p-4 border-2 transition-all duration-300 ${
              sonarMode
                ? 'border-[#ffb547] shadow-[0_0_28px_rgba(255,181,71,0.2)]'
                : isMyTurn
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
                    const sunkShip = sunkEnemyShips.find((sp) =>
                      sp.cells.some((c) => c.x === x && c.y === y),
                    );
                    const sunkSeg = sunkShip ? getHullSegment(sunkShip, x, y) : null;
                    const isFinalSunkCell =
                      isRevealing &&
                      finalSunkShipId !== undefined &&
                      sunkShip?.id === finalSunkShipId;

                    const inSonarHover =
                      sonarAnchor !== null &&
                      x >= sonarAnchor.x &&
                      x <= sonarAnchor.x + 1 &&
                      y >= sonarAnchor.y &&
                      y <= sonarAnchor.y + 1;

                    const inLastSonar =
                      state.myLastSonar &&
                      x >= state.myLastSonar.x &&
                      x <= state.myLastSonar.x + 1 &&
                      y >= state.myLastSonar.y &&
                      y <= state.myLastSonar.y + 1;

                    const canClick = isMyTurn && (sonarMode || !shot);

                    return (
                      <button
                        key={`${x}-${y}`}
                        type="button"
                        disabled={!canClick}
                        onMouseEnter={() => setBattleHover({ x, y })}
                        onFocus={() => setBattleHover({ x, y })}
                        onClick={() => {
                          if (!isMyTurn) return;
                          if (sonarMode && sonarAnchor) {
                            sound.tick();
                            onMove({ action: 'sonar', x: sonarAnchor.x, y: sonarAnchor.y });
                            setSonarMode(false);
                          } else if (!shot) {
                            onMove({ action: 'fire', x, y });
                          }
                        }}
                        aria-label={`Enemy square ${coordLabel(x, y)}${shot ? (shot.hit ? ', hit' : ', miss') : ', uncharted'}`}
                        className={`relative aspect-square w-full rounded-xl border text-sm font-black flex items-center justify-center transition-all duration-150 ${
                          inSonarHover
                            ? 'bg-[#2b1e08] border-2 border-[#ffb547] cursor-crosshair'
                            : inLastSonar && !shot
                              ? 'bg-[#1b2b28] border-[#ffb547]/45'
                              : shot && !shot.hit
                                ? `bg-[#18221e] border-[#2a3a34] text-[#a8bdb4] ${isLatest && !reducedMotion ? 'animate-card-match-pop' : ''}`
                                : canClick
                                  ? 'bg-[#18221e] border-[#2a3a34] hover:border-[#2dd4bf] hover:bg-[#10302b]/60 cursor-crosshair'
                                  : 'bg-[#18221e] border-[#2a3a34] cursor-default'
                        }`}
                      >
                        {/* Connected crimson hull silhouette when an enemy ship is sunk */}
                        {sunkShip && sunkSeg ? (
                          <span
                            className={`absolute inset-0.5 bg-[#9f2320] border-2 border-[#fb7185] text-white flex items-center justify-center ${sunkSeg.roundClass} ${
                              sunkSeg.hasLeft ? '-left-1.5 border-l-0' : ''
                            } ${sunkSeg.hasRight ? '-right-1.5 border-r-0' : ''} ${
                              sunkSeg.hasUp ? '-top-1.5 border-t-0' : ''
                            } ${sunkSeg.hasDown ? '-bottom-1.5 border-b-0' : ''} ${
                              isFinalSunkCell && !reducedMotion ? 'animate-pulse ring-2 ring-white' : ''
                            }`}
                          >
                            ×
                          </span>
                        ) : shot?.hit ? (
                          <span
                            className={`w-full h-full rounded-xl bg-[#f46a55] border border-[#fb7185] text-[#2b0905] flex items-center justify-center ${
                              isLatest ? 'ring-2 ring-white/85 animate-card-match-pop' : ''
                            }`}
                          >
                            ×
                          </span>
                        ) : shot ? (
                          '•'
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Sonar Ping + Enemy Ship Pips */}
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={!isMyTurn || Boolean(state.mySonarUsed)}
                onClick={() => setSonarMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  sonarMode
                    ? 'bg-[#ffb547] text-[#2b1a00] border-[#ffb547]'
                    : 'bg-[#151c19] text-[#eaf3ee] border-[#2a3a34] hover:border-[#ffb547]'
                }`}
              >
                <Radar className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {state.mySonarUsed
                    ? `Sonar used (${state.myLastSonar?.count ?? 0} found)`
                    : sonarMode
                      ? 'Cancel Sonar'
                      : 'Sonar Ping (2×2)'}
                </span>
              </button>

              {state.myLastSonar && (
                <span className="px-2.5 py-1 rounded-full bg-[#2b1e08] border border-[#ffb547]/50 text-[11px] font-bold text-[#ffc766]">
                  {coordLabel(state.myLastSonar.x, state.myLastSonar.y)}–
                  {coordLabel(state.myLastSonar.x + 1, state.myLastSonar.y + 1)}: {state.myLastSonar.count} seg
                </span>
              )}
            </div>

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
                          className={`w-1.5 h-1.5 rounded-full ${sunk ? 'bg-[#f46a55]' : 'bg-[#3f554b]'}`}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Your Fleet with Connected Naval Hulls */}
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
                    const ship = myEffectiveShips.find((s) =>
                      s.cells.some((c) => c.x === x && c.y === y),
                    );
                    const seg = ship ? getHullSegment(ship, x, y) : null;
                    const shot = oppShots.find((s) => s.x === x && s.y === y);
                    const isLatest = oppLatestShot?.x === x && oppLatestShot?.y === y;
                    return (
                      <div
                        key={`${x}-${y}`}
                        aria-label={`Your square ${coordLabel(x, y)}${ship ? ', your ship' : ''}${shot ? (shot.hit ? ', hit' : ', miss') : ''}`}
                        className={`relative aspect-square w-full rounded-xl border border-[#2a3a34] bg-[#18221e] text-sm font-black flex items-center justify-center ${
                          shot && !shot.hit ? 'text-[#a8bdb4]' : ''
                        } ${isLatest && !shot?.hit ? 'ring-1 ring-[#ffb547]/70' : ''}`}
                      >
                        {ship && seg && (
                          <span
                            className={`absolute inset-1 border-2 flex items-center justify-center ${
                              shot?.hit
                                ? 'bg-[#3b1518] border-[#f46a55] text-[#f46a55]'
                                : 'bg-[#10302b] border-[#2dd4bf]'
                            } ${seg.roundClass} ${seg.hasLeft ? '-left-1.5 border-l-0' : ''} ${
                              seg.hasRight ? '-right-1.5 border-r-0' : ''
                            } ${seg.hasUp ? '-top-1.5 border-t-0' : ''} ${
                              seg.hasDown ? '-bottom-1.5 border-b-0' : ''
                            } ${isLatest && shot?.hit ? 'ring-2 ring-white/80' : ''}`}
                          >
                            {shot?.hit ? '×' : <span className="w-1.5 h-1.5 rounded-full bg-[#5eead4]/45" />}
                          </span>
                        )}
                        {!ship && shot ? '•' : ''}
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
