import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlayerRole, SeriesScores } from '@tworivals/shared';
import { Crosshair, Flame, Radar, RotateCw, Shuffle, Trash2, Zap } from 'lucide-react';
import { useRevealThenResult, WinInfo } from '../../hooks/useRevealThenResult';
import { sound } from '../../lib/sound';
import { DitherExplosion, LiquidDistortionBox } from '../MotionPrimitives';
import { ArenaResultCard, GameStatusPill } from './GameShell';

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
  type: 'hit' | 'miss' | 'sunk' | 'sonar' | 'salvo';
  x: number;
  y: number;
  shipId?: number;
  sonarCount?: number;
  salvoHits?: number;
}

interface ShotHistoryEntry {
  player: PlayerRole;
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
  shotHistory?: ShotHistoryEntry[];
  mySunkEnemyShips?: Ship[];
  oppShips?: Ship[];
  myStreak?: number;
  oppStreak?: number;
  mySonarUsed?: boolean;
  mySalvoUsed?: boolean;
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
  const [placementError, setPlacementError] = useState<string | null>(null);
  const [placeTimeLeft, setPlaceTimeLeft] = useState<number>(PLACE_SECONDS);

  // Battle state: 15s turn timer, Sonar mode, Salvo mode, hover, combat juice
  const [turnTimeLeft, setTurnTimeLeft] = useState<number>(TURN_SECONDS);
  const [sonarMode, setSonarMode] = useState<boolean>(false);
  const [salvoMode, setSalvoMode] = useState<boolean>(false);
  const [salvoTargets, setSalvoTargets] = useState<ShipCell[]>([]);
  const [battleHover, setBattleHover] = useState<ShipCell | null>(null);
  const [boardShake, setBoardShake] = useState<boolean>(false);
  const [sunkToast, setSunkToast] = useState<string | null>(null);
  const [reviewingBoard, setReviewingBoard] = useState<boolean>(false);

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
      setPlacementError(null);
      setPlaceTimeLeft(PLACE_SECONDS);
      autoPlacedRef.current = false;
      autoFiredTurnKeyRef.current = null;
      setSonarMode(false);
      setSalvoMode(false);
      setSalvoTargets([]);
      setReviewingBoard(false);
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
  const turnKey = `${state.phase}-${state.turn}-${state.myShots.length}-${oppShots.length}-${state.mySonarUsed ? 1 : 0}-${state.mySalvoUsed ? 1 : 0}`;
  useEffect(() => {
    if (isMyTurn) {
      setTurnTimeLeft(TURN_SECONDS);
    } else {
      setSonarMode(false);
      setSalvoMode(false);
      setSalvoTargets([]);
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
      if (!inBounds || !cells.every((c) => !otherOccupied.has(`${c.x},${c.y}`))) {
        sound.missSound();
        setHoverCell(null);
        setPlacementError('Ship extends past grid or overlaps another ship — press R to rotate or pick an open cell.');
        return;
      }
      setPlacementError(null);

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
        <GameStatusPill
          title={state.myPlaced ? `Waiting for ${opponentName}…` : 'Place your fleet'}
          detail={state.myPlaced ? '3 of 3 ships ready' : `${draftShips.length}/3 · ${placeTimeLeft}s`}
          progressPct={!state.myPlaced ? placePct : undefined}
          urgent={placeTimeLeft <= 4}
        />

        <div className="w-full flex flex-col md:flex-row items-center md:items-stretch justify-center gap-6">
          {/* 6x6 Placement Grid with Connected Hull Preview */}
          <div
            onMouseLeave={() => setHoverCell(null)}
            className="rounded-[20px] bg-[#141918] border border-[#252D2B] p-4 sm:p-5"
          >
            <div className="grid grid-cols-[20px_repeat(6,1fr)] gap-1.5 sm:gap-2 mb-1.5">
              <div />
              {COL_LABELS.map((col) => (
                <div key={col} className="text-center text-[11px] font-semibold text-[#8C9895] w-10 sm:w-12">
                  {col}
                </div>
              ))}
            </div>

            <div className="space-y-1.5 sm:space-y-2">
              {Array.from({ length: 6 }).map((_, y) => (
                <div key={y} className="grid grid-cols-[20px_repeat(6,1fr)] gap-1.5 sm:gap-2 items-center">
                  <div className="text-[11px] font-semibold text-[#8C9895] text-right pr-1">{y + 1}</div>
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
                        className={`relative w-10 h-10 sm:w-12 sm:h-12 rounded-[10px] border border-[#222A28] bg-[#101413] transition-colors ${
                          state.myPlaced ? 'cursor-default' : 'cursor-pointer hover:border-[#3A4743]'
                        }`}
                      >
                        {placedShip && seg && (
                          <span
                            className={`absolute inset-1 bg-[#102320] border-2 border-[#32E6C5] flex items-center justify-center ${seg.roundClass} ${
                              seg.hasLeft ? '-left-2 border-l-0' : ''
                            } ${seg.hasRight ? '-right-2 border-r-0' : ''} ${
                              seg.hasUp ? '-top-2 border-t-0' : ''
                            } ${seg.hasDown ? '-bottom-2 border-b-0' : ''}`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-[#32E6C5]/65" />
                          </span>
                        )}
                        {!placedShip && isPreview && (
                          <span
                            className={`absolute inset-0.5 rounded-[10px] border-2 border-dashed ${
                              previewValid
                                ? 'bg-[#102320]/80 border-[#32E6C5]'
                                : 'bg-[#251312]/80 border-[#F26457]'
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
          <div className="w-full max-w-sm rounded-[20px] bg-[#141918] border border-[#252D2B] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <h3 className="font-grotesk font-bold text-base text-[#F3F6F5]">Your ships</h3>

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
                      className={`w-full rounded-[12px] px-4 py-3 flex items-center justify-between border transition-all text-left ${
                        isActive
                          ? 'bg-[#102320]/80 border-[#32E6C5]'
                          : isPlaced
                            ? 'bg-[#101413] border-[#252D2B]'
                            : 'bg-[#101413]/70 border-[#222A28] hover:border-[#3A4743]'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="font-grotesk font-semibold text-sm text-[#F3F6F5]">{spec.name}</div>
                        <div className="flex items-center gap-1">
                          {Array.from({ length: spec.len }).map((_, idx) => (
                            <span
                              key={idx}
                              className={`w-3.5 h-2.5 rounded-xs ${
                                isPlaced
                                  ? 'bg-[#32E6C5]'
                                  : isActive
                                    ? 'border border-[#32E6C5] bg-[#32E6C5]/20'
                                    : 'border border-[#3A4743]'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          isPlaced ? 'text-[#32E6C5]' : isActive ? 'text-[#32E6C5]' : 'text-[#8C9895]'
                        }`}
                      >
                        {isPlaced ? 'Placed' : isActive ? 'Placing…' : 'Waiting'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] leading-relaxed text-[#8C9895] pt-1">
                Click a square to place or pick up a ship. Press{' '}
                <kbd className="px-1 py-0.5 rounded bg-[#101413] border border-[#222A28] text-[#F3F6F5]">R</kbd>{' '}
                to rotate. Auto-locks at 0s.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={state.myPlaced}
                  onClick={() => setOrientation((o) => (o === 'h' ? 'v' : 'h'))}
                  className="min-h-[44px] sm:min-h-0 h-11 sm:h-10 rounded-[10px] bg-[#101413] hover:bg-[#19201E] border border-[#252D2B] text-xs font-semibold text-[#F3F6F5] flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer transition"
                >
                  <RotateCw className="w-3.5 h-3.5 text-[#32E6C5]" aria-hidden="true" />
                  <span className="sm:hidden">{orientation === 'h' ? 'Rotate (H)' : 'Rotate (V)'}</span>
                  <span className="hidden sm:inline">{orientation === 'h' ? 'Horiz (R)' : 'Vert (R)'}</span>
                </button>
                <button
                  type="button"
                  disabled={state.myPlaced}
                  onClick={handleRandomize}
                  className="min-h-[44px] sm:min-h-0 h-11 sm:h-10 rounded-[10px] bg-[#101413] hover:bg-[#19201E] border border-[#252D2B] text-xs font-semibold text-[#F3F6F5] flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer transition"
                >
                  <Shuffle className="w-3.5 h-3.5 text-[#32E6C5]" aria-hidden="true" />
                  <span>Randomize</span>
                </button>
                <button
                  type="button"
                  disabled={state.myPlaced || draftShips.length === 0}
                  onClick={handleClear}
                  className="min-h-[44px] sm:min-h-0 h-11 sm:h-10 rounded-[10px] bg-[#101413] hover:bg-[#19201E] border border-[#252D2B] text-xs font-semibold text-[#F3F6F5] flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer transition"
                >
                  <Trash2 className="w-3.5 h-3.5 text-[#8C9895]" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              </div>

              <button
                type="button"
                disabled={draftShips.length !== 3 || state.myPlaced}
                onClick={handleReady}
                className="w-full h-11 rounded-[12px] bg-[#32E6C5] hover:bg-[#49ebd0] disabled:bg-[#222A28] disabled:text-[#8C9895] text-[#0B1210] font-grotesk font-bold text-sm transition cursor-pointer disabled:cursor-not-allowed"
              >
                {state.myPlaced ? 'Ready — Waiting…' : 'Ready'}
              </button>
              {!state.myPlaced && draftShips.length !== 3 && (
                <p className="text-[11px] text-[#8C9895] text-center">
                  Place all 3 ships ({draftShips.length}/3 placed) to enable Ready.
                </p>
              )}
              {placementError && (
                <p role="alert" className="text-[11px] text-[#F26457] text-center font-semibold">
                  {placementError}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // SCREEN 3: RESULT SCREEN (after reveal finishes, unified obsidian 2-col layout)
  if (isResult && winInfo && !reviewingBoard) {
    const oppAccuracy = oppShots.length > 0 ? Math.round((oppHits / oppShots.length) * 100) : 0;
    const isWin = winInfo.winner === yourRole;
    const enemyShips = state.oppShips ?? [];

    return (
      <div className="animate-phase-fade w-full flex flex-col items-center gap-4">
        <GameStatusPill
          title={isWin ? 'Victory' : 'Defeat'}
          detail={winInfo.reason}
          danger={!isWin}
        />

        <div className="w-full flex flex-col lg:flex-row items-center lg:items-start justify-center gap-5">
          {/* Final Enemy Waters Grid */}
          <div className="rounded-[20px] bg-[#141918] border border-[#252D2B] p-4 sm:p-5">
            <div className="grid grid-cols-[18px_repeat(6,1fr)] gap-1.5 mb-1.5">
              <div />
              {COL_LABELS.map((col) => (
                <div key={col} className="text-center text-[11px] font-semibold text-[#8C9895] w-9 sm:w-11">
                  {col}
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              {Array.from({ length: 6 }).map((_, y) => (
                <div key={y} className="grid grid-cols-[18px_repeat(6,1fr)] gap-1.5 items-center">
                  <div className="text-[11px] font-semibold text-[#8C9895] text-right pr-1">{y + 1}</div>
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
                        className={`relative w-9 h-9 sm:w-11 sm:h-11 rounded-[10px] flex items-center justify-center text-sm font-black border border-[#222A28] bg-[#101413] ${
                          shot && !shot.hit ? 'text-[#8C9895]' : ''
                        }`}
                      >
                        {enemyShip && seg && (
                          <span
                            className={`absolute inset-1 border-2 flex items-center justify-center ${
                              shot?.hit
                                ? 'bg-[#F26457] border-[#F26457] text-[#0B1210]'
                                : 'bg-[#251E10] border-[#E8A838] text-[#E8A838]'
                            } ${seg.roundClass} ${seg.hasLeft ? '-left-1.5 border-l-0' : ''} ${
                              seg.hasRight ? '-right-1.5 border-r-0' : ''
                            } ${seg.hasUp ? '-top-1.5 border-t-0' : ''} ${
                              seg.hasDown ? '-bottom-1.5 border-b-0' : ''
                            } ${isLatest ? 'ring-2 ring-[#F3F6F5]' : ''}`}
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
            <div className="mt-2 flex items-center justify-center gap-3 text-[11px] text-[#8C9895]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#F26457] inline-block" /> Sunk / Hit
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#E8A838] inline-block" /> Opponent unsunk
              </span>
            </div>
          </div>

          {/* Right Result Card */}
          <aside className="w-full max-w-md lg:w-[300px] shrink-0 rounded-[20px] bg-[#141918] border border-[#252D2B] p-5">
            <ArenaResultCard
              headline={isWin ? 'You Win!' : 'You Lose'}
              outcome={isWin ? 'win' : 'loss'}
              subtitle={
                isWin
                  ? `${opponentName}'s fleet sunk in ${state.myShots.length} shots`
                  : `Your fleet sunk in ${oppShots.length} shots`
              }
              statLabel="Accuracy"
              statValue={`${isWin ? accuracy : oppAccuracy}% (${isWin ? myHits : oppHits} hits)`}
              yourValue={`${myHits}/7 hits`}
              oppValue={`${oppHits}/7 hits`}
              opponentName={opponentName}
              onRematch={() => onMove({ action: 'restart' })}
              onReview={() => setReviewingBoard(true)}
              onNewGame={onLeave}
              extra={
                <div className="space-y-1.5">
                  {SHIP_SPECS.map((spec) => {
                    const sunkIdx = state.myShots.findIndex((s) => s.sunkShipId === spec.id);
                    const sunk = sunkIdx !== -1;
                    return (
                      <div
                        key={spec.id}
                        className="rounded-[10px] bg-[#101413] border border-[#222A28] px-3 py-1.5 flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-[#F3F6F5]">
                          {spec.name} ({spec.len})
                        </span>
                        <span className={sunk ? 'font-semibold text-[#F26457]' : 'text-[#8C9895]'}>
                          {sunk ? `Sunk · #${sunkIdx + 1}` : 'Survived'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              }
            />
          </aside>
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
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#251312] border border-[#F26457] text-[11px] font-extrabold text-[#F26457]">
              <Flame className="w-3.5 h-3.5 text-[#F26457]" aria-hidden="true" />
              HIT! FIRE AGAIN · {myStreak}x Streak
            </span>
          )}

          <GameStatusPill
            title={
              isRevealing && winInfo
                ? winInfo.reason
                : reviewingBoard && state.winner
                  ? 'Final Board'
                  : isMyTurn
                    ? `Your turn · ${turnTimeLeft}s`
                    : `${opponentName} is firing…`
            }
            detail={
              !isRevealing && !state.winner
                ? `Accuracy ${accuracy}% · ${remainingEnemySegments} seg left`
                : undefined
            }
            canSkip={isRevealing}
            onSkip={skip}
            progressPct={isMyTurn && !isRevealing ? turnPct : undefined}
            urgent={turnTimeLeft <= 4}
          />

          {reviewingBoard && state.winner && (
            <button
              type="button"
              onClick={() => setReviewingBoard(false)}
              className="px-3 py-1.5 rounded-full bg-[#32E6C5] text-[#0B1210] text-xs font-bold cursor-pointer"
            >
              View Result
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
        <div className="w-full max-w-[min(94vw,360px)] space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[#F3F6F5]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E8A838]" aria-hidden="true" />
              <span>Enemy waters</span>
            </div>
            <span className="text-[11px] font-bold tracking-wider uppercase text-[#32E6C5] flex items-center gap-1">
              {sonarMode && sonarAnchor ? (
                <>
                  <Radar className="w-3 h-3 text-[#E8A838]" aria-hidden="true" />
                  <span className="text-[#E8A838]">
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

          <LiquidDistortionBox intensity={7}>
            <div
              onMouseLeave={() => setBattleHover(null)}
              className={`relative rounded-[20px] bg-[#141918] p-4 border transition-colors duration-150 ${
                sonarMode
                  ? 'border-[#E8A838]'
                  : isMyTurn
                    ? 'border-[#32E6C5]'
                    : isRevealing
                      ? 'border-[#F26457]'
                      : 'border-[#252D2B]'
              }`}
            >
              <DitherExplosion trigger={sunkEnemyShips.length} color="#F26457" className="z-20" />
            <div className="grid grid-cols-[16px_repeat(6,1fr)] gap-1.5 mb-1.5">
              <div />
              {COL_LABELS.map((col) => (
                <div key={col} className="text-center text-[10px] font-semibold text-[#8C9895]">
                  {col}
                </div>
              ))}
            </div>
            <div className="relative space-y-1.5">
              {state.myLastSonar && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute z-20 rounded-[10px] border-2 border-dashed border-[#E8A838] bg-[#E8A838]/10 flex items-start justify-end p-1"
                  style={{
                    left: `calc(22px + ${(state.myLastSonar.x / 6) * 100}% - ${(state.myLastSonar.x * 22) / 6}px)`,
                    top: `${(state.myLastSonar.y / 6) * 100}%`,
                    width: `calc((100% - 22px) * 2 / 6)`,
                    height: `${(2 / 6) * 100}%`,
                  }}
                >
                  <span className="px-1.5 py-0.5 rounded bg-[#E8A838] text-[#0B1210] text-[9px] font-black leading-none">
                    {state.myLastSonar.count} seg
                  </span>
                </div>
              )}
              {Array.from({ length: 6 }).map((_, y) => (
                <div key={y} className="grid grid-cols-[16px_repeat(6,1fr)] gap-1.5 items-center">
                  <div className="text-[10px] font-semibold text-[#8C9895] text-right pr-1">{y + 1}</div>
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

                    const salvoIdx = salvoTargets.findIndex((t) => t.x === x && t.y === y);
                    const isSalvoPicked = salvoIdx !== -1;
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
                          } else if (salvoMode && !shot) {
                            setSalvoTargets((prev) => {
                              if (prev.some((t) => t.x === x && t.y === y)) {
                                return prev.filter((t) => !(t.x === x && t.y === y));
                              }
                              if (prev.length >= 3) return prev;
                              sound.tick();
                              return [...prev, { x, y }];
                            });
                          } else if (!shot) {
                            onMove({ action: 'fire', x, y });
                          }
                        }}
                        aria-label={`Enemy square ${coordLabel(x, y)}${shot ? (shot.hit ? ', hit' : ', miss') : ', uncharted'}`}
                        className={`relative aspect-square w-full rounded-[10px] border text-sm font-black flex items-center justify-center transition-all duration-150 ${
                          isSalvoPicked
                            ? 'bg-[#102320] border-2 border-[#32E6C5] text-[#32E6C5] cursor-pointer'
                            : inSonarHover
                            ? 'bg-[#241C0E] border-2 border-[#E8A838] cursor-crosshair'
                            : inLastSonar && !shot
                              ? 'bg-[#102320] border-[#E8A838]/45'
                              : shot && !shot.hit
                                ? `bg-[#101413] border-[#222A28] text-[#8C9895] ${isLatest && !reducedMotion ? 'animate-card-match-pop' : ''}`
                                : canClick
                                  ? 'bg-[#101413] border-[#222A28] hover:border-[#32E6C5] hover:bg-[#102320]/60 cursor-crosshair'
                                  : 'bg-[#101413] border-[#222A28] cursor-default'
                        }`}
                      >
                        {isSalvoPicked && (
                          <span className="text-xs font-extrabold text-[#32E6C5]">{salvoIdx + 1}</span>
                        )}
                        {/* Connected crimson hull silhouette when an enemy ship is sunk */}
                        {sunkShip && sunkSeg ? (
                          <span
                            className={`absolute inset-0.5 bg-[#9f2320] border-2 border-[#F26457] text-white flex items-center justify-center ${sunkSeg.roundClass} ${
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
                            className={`w-full h-full rounded-[10px] bg-[#F26457] border border-[#F26457] text-[#0B1210] flex items-center justify-center ${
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
          </LiquidDistortionBox>

          {/* Sonar Ping + Salvo (3 shots) + Enemy Ship Pips */}
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={!isMyTurn || Boolean(state.mySonarUsed)}
                onClick={() => {
                  setSalvoMode(false);
                  setSalvoTargets([]);
                  setSonarMode((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  sonarMode
                    ? 'bg-[#E8A838] text-[#0B1210] border-[#E8A838]'
                    : 'bg-[#141918] text-[#F3F6F5] border-[#252D2B] hover:border-[#E8A838]'
                }`}
              >
                <Radar className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {state.mySonarUsed
                    ? `Sonar (${state.myLastSonar?.count ?? 0})`
                    : sonarMode
                      ? 'Cancel Sonar'
                      : '1× Sonar (2×2)'}
                </span>
              </button>

              <button
                type="button"
                disabled={!isMyTurn || Boolean(state.mySalvoUsed)}
                onClick={() => {
                  setSonarMode(false);
                  if (salvoMode && salvoTargets.length > 0) {
                    sound.boxPop();
                    onMove({ action: 'salvo', targets: salvoTargets });
                    setSalvoMode(false);
                    setSalvoTargets([]);
                  } else {
                    setSalvoMode((v) => !v);
                    setSalvoTargets([]);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  salvoMode
                    ? 'bg-[#32E6C5] text-[#0B1210] border-[#32E6C5]'
                    : 'bg-[#141918] text-[#F3F6F5] border-[#252D2B] hover:border-[#32E6C5]'
                }`}
              >
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {state.mySalvoUsed
                    ? 'Salvo used'
                    : salvoMode
                      ? salvoTargets.length > 0
                        ? `Fire Salvo (${salvoTargets.length}/3)`
                        : 'Pick up to 3 (Cancel)'
                      : '1× Salvo (3 shots)'}
                </span>
              </button>
            </div>

            <div className="flex items-center justify-center gap-2 flex-wrap">
              {SHIP_SPECS.map((spec) => {
                const sunk = sunkEnemyShipIds.has(spec.id);
                return (
                  <div
                    key={spec.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#141918] border border-[#252D2B] text-[11px] font-medium text-[#8C9895]"
                  >
                    <span className={sunk ? 'line-through text-[#F26457]' : 'text-[#F3F6F5]'}>
                      {spec.name}
                    </span>
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: spec.len }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`w-1.5 h-1.5 rounded-full ${sunk ? 'bg-[#F26457]' : 'bg-[#3A4743]'}`}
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
        <div className="w-full max-w-[min(94vw,360px)] space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[#F3F6F5]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#32E6C5]" aria-hidden="true" />
              <span>Your fleet</span>
            </div>
            <span className="text-[11px] font-medium text-[#8C9895]">
              {opponentName} hit {oppHits}
            </span>
          </div>

          <div className="rounded-[20px] bg-[#141918] p-4 border border-[#252D2B]">
            <div className="grid grid-cols-[16px_repeat(6,1fr)] gap-1.5 mb-1.5">
              <div />
              {COL_LABELS.map((col) => (
                <div key={col} className="text-center text-[10px] font-semibold text-[#8C9895]">
                  {col}
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              {Array.from({ length: 6 }).map((_, y) => (
                <div key={y} className="grid grid-cols-[16px_repeat(6,1fr)] gap-1.5 items-center">
                  <div className="text-[10px] font-semibold text-[#8C9895] text-right pr-1">{y + 1}</div>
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
                        className={`relative aspect-square w-full rounded-[10px] border border-[#222A28] bg-[#101413] text-sm font-black flex items-center justify-center ${
                          shot && !shot.hit ? 'text-[#8C9895]' : ''
                        } ${isLatest && !shot?.hit ? 'ring-1 ring-[#E8A838]/70' : ''}`}
                      >
                        {ship && seg && (
                          <span
                            className={`absolute inset-1 border-2 flex items-center justify-center ${
                              shot?.hit
                                ? 'bg-[#251312] border-[#F26457] text-[#F26457]'
                                : 'bg-[#102320] border-[#32E6C5]'
                            } ${seg.roundClass} ${seg.hasLeft ? '-left-1.5 border-l-0' : ''} ${
                              seg.hasRight ? '-right-1.5 border-r-0' : ''
                            } ${seg.hasUp ? '-top-1.5 border-t-0' : ''} ${
                              seg.hasDown ? '-bottom-1.5 border-b-0' : ''
                            } ${isLatest && shot?.hit ? 'ring-2 ring-white/80' : ''}`}
                          >
                            {shot?.hit ? '×' : <span className="w-1.5 h-1.5 rounded-full bg-[#32E6C5]/50" />}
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
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#141918] border border-[#252D2B] text-[11px] font-medium text-[#8C9895]"
                >
                  <span className={hitsOnShip >= spec.len ? 'line-through text-[#F26457]' : 'text-[#F3F6F5]'}>
                    {spec.name}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: spec.len }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`w-1.5 h-1.5 rounded-full ${
                          idx < hitsOnShip ? 'bg-[#F26457]' : 'bg-[#32E6C5]'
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

      {/* Shot Log */}
      {(state.shotHistory?.length ?? 0) > 0 && (
        <div className="w-full max-w-[744px] rounded-[14px] bg-[#141918] border border-[#252D2B] px-4 py-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#8C9895] mb-1.5">
            Shot Log
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
            {[...(state.shotHistory ?? [])]
              .reverse()
              .slice(0, 12)
              .map((entry, idx, arr) => {
                const isMine = entry.player === yourRole;
                const sunkName = entry.sunkShipId
                  ? SHIP_SPECS.find((sp) => sp.id === entry.sunkShipId)?.name ?? 'Ship'
                  : null;
                return (
                  <span
                    key={idx}
                    className={`px-2 py-0.5 rounded-[8px] border text-[11px] font-medium tabular-nums ${
                      sunkName
                        ? 'bg-[#251312] border-[#F26457]/60 text-[#F26457] font-bold'
                        : entry.hit
                          ? 'bg-[#102320] border-[#246E61] text-[#32E6C5]'
                          : 'bg-[#101413] border-[#222A28] text-[#8C9895]'
                    }`}
                  >
                    #{ (state.shotHistory?.length ?? arr.length) - idx }{' '}
                    {isMine ? 'You' : opponentName} · {coordLabel(entry.x, entry.y)}{' '}
                    {sunkName ? `Sunk: ${sunkName}!` : entry.hit ? 'Hit' : 'Miss'}
                  </span>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
}
