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

export interface MiniBattleshipState {
  phase: 'place' | 'battle';
  ships: Partial<Record<PlayerRole, Ship[]>>;
  shots: { A: ShotResult[]; B: ShotResult[] };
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
  oppShips?: Ship[];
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
    return { phase: 'place', ships: {}, shots: { A: [], B: [] }, turn: 'A', winner: null };
  },
  validateAndApplyMove(state, player, rawMove): MoveResult<MiniBattleshipState> {
    if (RestartSchema.safeParse(rawMove).success) {
      return {
        state: { phase: 'place', ships: {}, shots: { A: [], B: [] }, turn: 'A', winner: null },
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
    const parsed = FireSchema.safeParse(rawMove);
    if (!parsed.success) return { state, valid: false, error: 'INVALID_SHOT' };
    const { x, y } = parsed.data;

    if (state.shots[player].some((s) => s.x === x && s.y === y)) {
      return { state, valid: false, error: 'ALREADY_SHOT' };
    }

    const opp: PlayerRole = player === 'A' ? 'B' : 'A';
    const oppShips = state.ships[opp] ?? [];
    const hitShip = oppShips.find((s) => s.cells.some((c) => c.x === x && c.y === y));
    const myShots = [...state.shots[player], { x, y, hit: Boolean(hitShip) }];

    if (hitShip) {
      const allSunk = hitShip.cells.every((c) => myShots.some((s) => s.x === c.x && s.y === c.y));
      if (allSunk) {
        myShots[myShots.length - 1].sunkShipId = hitShip.id;
      }
    }

    const totalHits = myShots.filter((s) => s.hit).length;
    const winner: PlayerRole | null = totalHits >= 7 ? player : null;

    return {
      state: {
        ...state,
        shots: { ...state.shots, [player]: myShots },
        turn: winner ? player : opp,
        winner,
      },
      valid: true,
      winner,
      nextTurn: winner ? null : opp,
    };
  },
  maskStateForPlayer(state, player): MiniBattleshipPublicState {
    const opp: PlayerRole = player === 'A' ? 'B' : 'A';
    return {
      phase: state.phase,
      myShips: state.ships[player] ?? [],
      myPlaced: Boolean(state.ships[player]),
      oppPlaced: Boolean(state.ships[opp]),
      myShots: state.shots[player],
      oppShots: state.shots[opp],
      oppShips: state.winner ? state.ships[opp] ?? [] : undefined,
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
