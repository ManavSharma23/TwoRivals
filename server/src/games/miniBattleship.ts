import { z } from 'zod';
import { GameEngine, MoveResult, PlayerRole } from '@tworivals/shared';

export interface Ship {
  id: number;
  cells: { x: number; y: number }[];
}

export interface ShotResult {
  x: number;
  y: number;
  hit: boolean;
  sunkShipId?: number;
}

export interface LastBattleAction {
  player: PlayerRole;
  type: 'hit' | 'miss' | 'sunk' | 'sonar' | 'salvo';
  x: number;
  y: number;
  shipId?: number;
  sonarCount?: number;
  salvoHits?: number;
}

export interface ShotHistoryEntry {
  player: PlayerRole;
  x: number;
  y: number;
  hit: boolean;
  sunkShipId?: number;
}

export interface MiniBattleshipState {
  phase: 'place' | 'battle';
  ships: Partial<Record<PlayerRole, Ship[]>>;
  shots: { A: ShotResult[]; B: ShotResult[] };
  shotHistory?: ShotHistoryEntry[];
  streaks: { A: number; B: number };
  sonarUsed: { A: boolean; B: boolean };
  salvoUsed?: { A: boolean; B: boolean };
  lastSonar: Partial<Record<PlayerRole, { x: number; y: number; count: number }>>;
  lastAction: LastBattleAction | null;
  turn: PlayerRole;
  winner: PlayerRole | null;
}

export interface MiniBattleshipPublicState {
  phase: 'place' | 'battle';
  myShips: Ship[];
  myPlaced: boolean;
  oppPlaced: boolean;
  myShots: ShotResult[];
  oppShots: ShotResult[];
  shotHistory?: ShotHistoryEntry[];
  mySunkEnemyShips: Ship[];
  oppShips?: Ship[];
  myStreak: number;
  oppStreak: number;
  mySonarUsed: boolean;
  mySalvoUsed?: boolean;
  myLastSonar: { x: number; y: number; count: number } | null;
  lastAction: LastBattleAction | null;
  turn: PlayerRole;
  winner: PlayerRole | null;
}

const PlaceSchema = z.object({
  action: z.literal('place'),
  ships: z
    .array(
      z.object({
        id: z.number().int(),
        cells: z.array(z.object({ x: z.number().int().min(0).max(5), y: z.number().int().min(0).max(5) })),
      })
    )
    .length(3),
});

const FireSchema = z.object({
  action: z.literal('fire'),
  x: z.number().int().min(0).max(5),
  y: z.number().int().min(0).max(5),
});

const SonarSchema = z.object({
  action: z.literal('sonar'),
  x: z.number().int().min(0).max(4),
  y: z.number().int().min(0).max(4),
});

const SalvoSchema = z.object({
  action: z.literal('salvo'),
  targets: z
    .array(z.object({ x: z.number().int().min(0).max(5), y: z.number().int().min(0).max(5) }))
    .min(1)
    .max(3),
});

const RestartSchema = z.object({
  action: z.literal('restart'),
});

function validateShips(ships: Ship[]): boolean {
  const lengths = ships.map((s) => s.cells.length).sort((a, b) => a - b);
  if (lengths[0] !== 2 || lengths[1] !== 2 || lengths[2] !== 3) return false;
  const seen = new Set<string>();
  for (const s of ships) {
    for (const c of s.cells) {
      const k = `${c.x},${c.y}`;
      if (seen.has(k)) return false;
      seen.add(k);
    }
  }
  return true;
}

export const miniBattleshipEngine: GameEngine<
  MiniBattleshipState,
  unknown,
  MiniBattleshipPublicState
> = {
  id: 'mini_battleship',
  init(): MiniBattleshipState {
    return {
      phase: 'place',
      ships: {},
      shots: { A: [], B: [] },
      shotHistory: [],
      streaks: { A: 0, B: 0 },
      sonarUsed: { A: false, B: false },
      salvoUsed: { A: false, B: false },
      lastSonar: {},
      lastAction: null,
      turn: 'A',
      winner: null,
    };
  },
  validateAndApplyMove(state, player, rawMove): MoveResult<MiniBattleshipState> {
    if (RestartSchema.safeParse(rawMove).success) {
      return {
        state: miniBattleshipEngine.init(),
        valid: true,
        nextTurn: 'both',
      };
    }

    if (state.winner) return { state, valid: false, error: 'GAME_OVER' };

    if (state.phase === 'place') {
      const parsed = PlaceSchema.safeParse(rawMove);
      if (!parsed.success) return { state, valid: false, error: 'INVALID_PLACEMENT' };
      if (!validateShips(parsed.data.ships)) return { state, valid: false, error: 'INVALID_SHIP_LAYOUT' };

      const ships = { ...state.ships, [player]: parsed.data.ships };
      const bothPlaced = Boolean(ships.A && ships.B);
      return {
        state: { ...state, ships, phase: bothPlaced ? 'battle' : 'place' },
        valid: true,
        nextTurn: bothPlaced ? 'A' : 'both',
      };
    }

    if (state.turn !== player) return { state, valid: false, error: 'NOT_YOUR_TURN' };
    const opp: PlayerRole = player === 'A' ? 'B' : 'A';
    const oppShips = state.ships[opp] ?? [];
    const streaks = state.streaks ?? { A: 0, B: 0 };
    const sonarUsed = state.sonarUsed ?? { A: false, B: false };

    // 1x Sonar Ping (2x2 scan, costs turn)
    const sonarParsed = SonarSchema.safeParse(rawMove);
    if (sonarParsed.success) {
      if (sonarUsed[player]) return { state, valid: false, error: 'SONAR_ALREADY_USED' };
      const { x, y } = sonarParsed.data;
      const hitSet = new Set(
        state.shots[player].filter((s) => s.hit).map((s) => `${s.x},${s.y}`),
      );
      let count = 0;
      for (const sp of oppShips) {
        for (const c of sp.cells) {
          if (c.x >= x && c.x <= x + 1 && c.y >= y && c.y <= y + 1 && !hitSet.has(`${c.x},${c.y}`)) {
            count++;
          }
        }
      }
      return {
        state: {
          ...state,
          streaks: { ...streaks, [player]: 0 },
          sonarUsed: { ...sonarUsed, [player]: true },
          lastSonar: { ...(state.lastSonar ?? {}), [player]: { x, y, count } },
          lastAction: { player, type: 'sonar', x, y, sonarCount: count },
          turn: opp,
        },
        valid: true,
        nextTurn: opp,
      };
    }

    // 1x Salvo Power (up to 3 distinct unshot targets at once, passes turn unless win)
    const salvoParsed = SalvoSchema.safeParse(rawMove);
    if (salvoParsed.success) {
      const salvoUsed = state.salvoUsed ?? { A: false, B: false };
      if (salvoUsed[player]) return { state, valid: false, error: 'SALVO_ALREADY_USED' };
      const uniqueKeys = new Set<string>();
      const validTargets: { x: number; y: number }[] = [];
      for (const t of salvoParsed.data.targets) {
        const key = `${t.x},${t.y}`;
        if (uniqueKeys.has(key)) return { state, valid: false, error: 'DUPLICATE_TARGET' };
        if (state.shots[player].some((s) => s.x === t.x && s.y === t.y)) {
          return { state, valid: false, error: 'ALREADY_SHOT' };
        }
        uniqueKeys.add(key);
        validTargets.push(t);
      }

      const myShots = [...state.shots[player]];
      const shotHistory = [...(state.shotHistory ?? [])];
      let salvoHits = 0;
      let lastSunkShipId: number | undefined;

      for (const { x, y } of validTargets) {
        const hitShip = oppShips.find((s) => s.cells.some((c) => c.x === x && c.y === y));
        const shotObj: ShotResult = { x, y, hit: Boolean(hitShip) };
        myShots.push(shotObj);
        if (hitShip) {
          salvoHits++;
          const allSunk = hitShip.cells.every((c) => myShots.some((s) => s.x === c.x && s.y === c.y));
          if (allSunk) {
            shotObj.sunkShipId = hitShip.id;
            lastSunkShipId = hitShip.id;
          }
        }
        shotHistory.push({
          player,
          x,
          y,
          hit: Boolean(hitShip),
          sunkShipId: shotObj.sunkShipId,
        });
      }

      const totalHits = myShots.filter((s) => s.hit).length;
      const winner: PlayerRole | null = totalHits >= 7 ? player : null;
      const lastT = validTargets[validTargets.length - 1];
      return {
        state: {
          ...state,
          shots: { ...state.shots, [player]: myShots },
          shotHistory,
          streaks: { ...streaks, [player]: 0 },
          salvoUsed: { ...salvoUsed, [player]: true },
          lastAction: {
            player,
            type: lastSunkShipId ? 'sunk' : 'salvo',
            x: lastT.x,
            y: lastT.y,
            shipId: lastSunkShipId,
            salvoHits,
          },
          turn: winner ? player : opp,
          winner,
        },
        valid: true,
        winner,
        nextTurn: winner ? null : opp,
      };
    }

    const parsed = FireSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_SHOT' };
    const { x, y } = parsed.data;

    if (state.shots[player].some((s) => s.x === x && s.y === y)) {
      return { state, valid: false, error: 'ALREADY_SHOT' };
    }

    const hitShip = oppShips.find((s) => s.cells.some((c) => c.x === x && c.y === y));
    const myShots = [...state.shots[player], { x, y, hit: Boolean(hitShip) }];

    let sunkShipId: number | undefined;
    if (hitShip) {
      const allSunk = hitShip.cells.every((c) => myShots.some((s) => s.x === c.x && s.y === c.y));
      if (allSunk) {
        sunkShipId = hitShip.id;
        myShots[myShots.length - 1].sunkShipId = hitShip.id;
      }
    }

    const totalHits = myShots.filter((s) => s.hit).length;
    const winner: PlayerRole | null = totalHits >= 7 ? player : null;
    const nextStreak = hitShip ? streaks[player] + 1 : 0;
    // Hit-streak bonus: landing a hit awards an immediate bonus shot!
    const nextTurn: PlayerRole = winner ? player : hitShip ? player : opp;

    return {
      state: {
        ...state,
        shots: { ...state.shots, [player]: myShots },
        shotHistory: [
          ...(state.shotHistory ?? []),
          { player, x, y, hit: Boolean(hitShip), sunkShipId },
        ],
        streaks: { ...streaks, [player]: nextStreak },
        lastAction: {
          player,
          type: sunkShipId ? 'sunk' : hitShip ? 'hit' : 'miss',
          x,
          y,
          shipId: sunkShipId,
        },
        turn: nextTurn,
        winner,
      },
      valid: true,
      winner,
      nextTurn: winner ? null : nextTurn,
    };
  },
  maskStateForPlayer(state, player): MiniBattleshipPublicState {
    const opp: PlayerRole = player === 'A' ? 'B' : 'A';
    const myShots = state.shots[player];
    const sunkIds = new Set(
      myShots.map((s) => s.sunkShipId).filter((id): id is number => Boolean(id)),
    );
    const oppShips = state.ships[opp] ?? [];
    const mySunkEnemyShips = oppShips.filter((s) => sunkIds.has(s.id));

    return {
      phase: state.phase,
      myShips: state.ships[player] ?? [],
      myPlaced: Boolean(state.ships[player]),
      oppPlaced: Boolean(state.ships[opp]),
      myShots,
      oppShots: state.shots[opp],
      shotHistory: state.shotHistory ?? [],
      mySunkEnemyShips,
      oppShips: state.winner ? oppShips : undefined,
      myStreak: state.streaks?.[player] ?? 0,
      oppStreak: state.streaks?.[opp] ?? 0,
      mySonarUsed: state.sonarUsed?.[player] ?? false,
      mySalvoUsed: state.salvoUsed?.[player] ?? false,
      myLastSonar: state.lastSonar?.[player] ?? null,
      lastAction: state.lastAction ?? null,
      turn: state.turn,
      winner: state.winner,
    };
  },
  getCurrentTurn(state) {
    if (state.winner) return null;
    if (state.phase === 'place') return 'both';
    return state.turn;
  },
};
