import crypto from 'node:crypto';
import { z } from 'zod';
import {
  GOD_CARDS,
  RELIC_CARDS,
  GameEngine,
  GodCard,
  GodClass,
  GodTrait,
  MoveResult,
  PlayerRole,
  RelicId,
} from '@tworivals/shared';

const TRAITS: GodTrait[] = ['atk', 'def', 'int', 'pwr'];

const MAX_ROUNDS = 7;
const TARGET_WINS = 4;

const CLASS_BEATS: Record<GodClass, GodClass> = {
  cosmic: 'mystic',
  mystic: 'villain',
  villain: 'warrior',
  warrior: 'beast',
  beast: 'elemental',
  elemental: 'cosmic',
};

export function hasClassAdvantage(attacker: GodClass, defender: GodClass): boolean {
  return CLASS_BEATS[attacker] === defender;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function randomTrait(exclude?: GodTrait): GodTrait {
  const pool = exclude ? TRAITS.filter((t) => t !== exclude) : TRAITS;
  return pool[crypto.randomInt(0, pool.length)];
}

export interface LockedPlay {
  cardId: string;
  relicId?: RelicId;
}

export interface RoundResolution {
  round: number;
  trait: GodTrait;
  originalTrait: GodTrait;
  cards: { A: GodCard; B: GodCard };
  relics: { A?: RelicId; B?: RelicId };
  baseStats?: { A: number; B: number };
  classBonus?: { A: number; B: number };
  relicBonus?: { A: number; B: number };
  relicBlocked?: { A?: boolean; B?: boolean };
  finals: { A: number; B: number };
  winner: PlayerRole | 'draw';
  tieBreakNote?: string;
  pointsAwarded: number;
  potAfter: number;
}

export interface GodsTrumpState {
  round: number;
  suddenDeath: boolean;
  trait: GodTrait;
  pot: number;
  scores: { A: number; B: number };
  hands: { A: GodCard[]; B: GodCard[] };
  decks: { A: GodCard[]; B: GodCard[] };
  relics: { A: RelicId[]; B: RelicId[] };
  locked: Partial<Record<PlayerRole, LockedPlay>>;
  revealedOppCard: Partial<Record<PlayerRole, GodCard | null>>;
  lastResolution: RoundResolution | null;
  roundLog?: RoundResolution[];
  winner: PlayerRole | 'draw' | null;
}

export interface GodsTrumpMove {
  cardId: string;
  relicId?: RelicId;
}

const GodsTrumpMoveSchema = z.object({
  cardId: z.string().min(1),
  relicId: z.string().optional(),
});

export interface GodsTrumpPublicState {
  round: number;
  suddenDeath: boolean;
  trait: GodTrait;
  pot: number;
  scores: { A: number; B: number };
  myHand: GodCard[];
  myDeckCount: number;
  myRelics: RelicId[];
  oppHandCount: number;
  oppDeckCount: number;
  oppRelicCount: number;
  myLocked: boolean;
  oppLocked: boolean;
  revealedOppCard: GodCard | null;
  lastResolution: RoundResolution | null;
  roundLog?: RoundResolution[];
  winner: PlayerRole | 'draw' | null;
}

export function resolveGodsRound(
  state: GodsTrumpState,
  playA: LockedPlay,
  playB: LockedPlay
): {
  resolution: RoundResolution;
  scores: { A: number; B: number };
  pot: number;
  winner: PlayerRole | 'draw' | null;
} {
  const cardA = state.hands.A.find((c) => c.id === playA.cardId)!;
  const cardB = state.hands.B.find((c) => c.id === playB.cardId)!;

  let relicA: RelicId | undefined = playA.relicId;
  let relicB: RelicId | undefined = playB.relicId;

  // (1) Aegis Shield cancels opponent's Special Relic
  const aegisA = relicA === 'aegis_shield';
  const aegisB = relicB === 'aegis_shield';
  const relicBlocked: { A?: boolean; B?: boolean } = {};
  if (aegisA && !aegisB && relicB) {
    relicBlocked.B = true;
    relicB = undefined;
  }
  if (aegisB && !aegisA && relicA) {
    relicBlocked.A = true;
    relicA = undefined;
  }
  if (aegisA && aegisB) {
    relicBlocked.A = true;
    relicBlocked.B = true;
    relicA = undefined;
    relicB = undefined;
  }

  // (2) Loki's Trick flips called trait to a different random trait
  const originalTrait = state.trait;
  let activeTrait = state.trait;
  if (relicA === 'loki_trick' || relicB === 'loki_trick') {
    activeTrait = randomTrait(originalTrait);
  }

  // (3) Pandora's Box swaps base called-trait values before bonuses
  let baseA = cardA[activeTrait];
  let baseB = cardB[activeTrait];
  if (relicA === 'pandora_box' || relicB === 'pandora_box') {
    [baseA, baseB] = [baseB, baseA];
  }

  // (4) Class Advantage (+8), modified by Anubis's Scales / Gungnir Spear
  let classA = hasClassAdvantage(cardA.godClass, cardB.godClass) ? 8 : 0;
  let classB = hasClassAdvantage(cardB.godClass, cardA.godClass) ? 8 : 0;
  if (relicA === 'gungnir_spear') classA = 8;
  if (relicB === 'gungnir_spear') classB = 8;
  if (relicA === 'anubis_scales') classB = 0;
  if (relicB === 'anubis_scales') classA = 0;

  // (5) Relic stat modifiers
  const statBonus = (relic: RelicId | undefined, card: GodCard): number => {
    switch (relic) {
      case 'zeus_bolt':
      case 'mjolnir':
      case 'shiva_trishula':
        return 12;
      case 'ruyi_staff':
        return card.godClass === 'warrior' ? 14 : 10;
      case 'amrit_kalash':
      case 'horus_eye':
        return 8;
      case 'aegis_shield':
      case 'anubis_scales':
        return 6;
      case 'kusanagi_blade':
        return 10;
      default:
        return 0;
    }
  };

  const relicBonusA = statBonus(relicA, cardA) - (relicB === 'sudarshana_chakra' ? 12 : 0);
  const relicBonusB = statBonus(relicB, cardB) - (relicA === 'sudarshana_chakra' ? 12 : 0);
  const finalA = baseA + classA + relicBonusA;
  const finalB = baseB + classB + relicBonusB;

  // (6) Compare final values
  let roundWinner: PlayerRole | 'draw' = 'draw';
  let tieBreakNote: string | undefined;
  if (finalA > finalB) roundWinner = 'A';
  else if (finalB > finalA) roundWinner = 'B';
  else {
    // Tie: Kusanagi Blade wins ties
    if (relicA === 'kusanagi_blade' && relicB !== 'kusanagi_blade') {
      roundWinner = 'A';
      tieBreakNote = 'Tie broken by Kusanagi Blade';
    } else if (relicB === 'kusanagi_blade' && relicA !== 'kusanagi_blade') {
      roundWinner = 'B';
      tieBreakNote = 'Tie broken by Kusanagi Blade';
    } else {
      tieBreakNote = state.suddenDeath ? 'Sudden Death tie continues' : 'Equal finals — +1 added to Pot';
    }
  }

  // Isis's Ankh: turns a loss into a Tie
  if (roundWinner === 'A' && relicB === 'isis_ankh') {
    roundWinner = 'draw';
    tieBreakNote = "Turned into a Tie by Isis's Ankh";
  }
  if (roundWinner === 'B' && relicA === 'isis_ankh') {
    roundWinner = 'draw';
    tieBreakNote = "Turned into a Tie by Isis's Ankh";
  }

  // (7) Award 1 + pot (2x if Amrit Kalash), or tie (pot += 1)
  const scores = { ...state.scores };
  let pot = state.pot;
  let pointsAwarded = 0;

  if (roundWinner === 'A') {
    const mult = relicA === 'amrit_kalash' ? 2 : 1;
    pointsAwarded = (1 + pot) * mult;
    scores.A += pointsAwarded;
    pot = 0;
  } else if (roundWinner === 'B') {
    const mult = relicB === 'amrit_kalash' ? 2 : 1;
    pointsAwarded = (1 + pot) * mult;
    scores.B += pointsAwarded;
    pot = 0;
  } else {
    pot += 1;
  }

  // 7 Rounds (First to 4 Wins), Mercy Rule & Sudden Death check
  let matchWinner: PlayerRole | 'draw' | null = null;
  if (state.suddenDeath) {
    if (roundWinner !== 'draw') matchWinner = roundWinner;
  } else if (scores.A >= TARGET_WINS && scores.A > scores.B) {
    matchWinner = 'A';
  } else if (scores.B >= TARGET_WINS && scores.B > scores.A) {
    matchWinner = 'B';
  } else {
    const remainingRounds = MAX_ROUNDS - state.round;
    if (scores.A > scores.B + remainingRounds + pot) {
      matchWinner = 'A';
    } else if (scores.B > scores.A + remainingRounds + pot) {
      matchWinner = 'B';
    } else if (state.round >= MAX_ROUNDS) {
      if (scores.A > scores.B) matchWinner = 'A';
      else if (scores.B > scores.A) matchWinner = 'B';
    }
  }

  return {
    resolution: {
      round: state.round,
      trait: activeTrait,
      originalTrait,
      cards: { A: cardA, B: cardB },
      relics: { A: playA.relicId, B: playB.relicId },
      baseStats: { A: baseA, B: baseB },
      classBonus: { A: classA, B: classB },
      relicBonus: { A: relicBonusA, B: relicBonusB },
      relicBlocked,
      finals: { A: finalA, B: finalB },
      winner: roundWinner,
      tieBreakNote,
      pointsAwarded,
      potAfter: pot,
    },
    scores,
    pot,
    winner: matchWinner,
  };
}

export const godsTrumpClashEngine: GameEngine<
  GodsTrumpState,
  GodsTrumpMove,
  GodsTrumpPublicState
> = {
  id: 'gods_trump_clash',

  init(): GodsTrumpState {
    const deck = shuffle(GOD_CARDS);
    const half = Math.floor(deck.length / 2);
    const cardsA = deck.slice(0, half);
    const cardsB = deck.slice(half, half * 2);
    const relics = shuffle(RELIC_CARDS.map((r) => r.id));

    return {
      round: 1,
      suddenDeath: false,
      trait: randomTrait(),
      pot: 0,
      scores: { A: 0, B: 0 },
      hands: { A: cardsA.slice(0, 4), B: cardsB.slice(0, 4) },
      decks: { A: cardsA.slice(4), B: cardsB.slice(4) },
      relics: { A: relics.slice(0, 7), B: relics.slice(7, 14) },
      locked: {},
      revealedOppCard: {},
      lastResolution: null,
      winner: null,
    };
  },

  validateAndApplyMove(
    state: GodsTrumpState,
    player: PlayerRole,
    rawMove: GodsTrumpMove
  ): MoveResult<GodsTrumpState> {
    if (state.winner) {
      return { state, valid: false, error: 'GAME_OVER' };
    }
    const parsed = GodsTrumpMoveSchema.safeParse(rawMove);
    if (!parsed.success) {
      return { state, valid: false, error: 'INVALID_MOVE' };
    }
    if (state.locked[player]) {
      return { state, valid: false, error: 'ALREADY_LOCKED' };
    }

    const { cardId, relicId } = parsed.data;
    const hasCard = state.hands[player].some((c) => c.id === cardId);
    if (!hasCard) {
      return { state, valid: false, error: 'CARD_NOT_IN_HAND' };
    }
    if (relicId && !state.relics[player].includes(relicId as RelicId)) {
      return { state, valid: false, error: 'RELIC_NOT_OWNED' };
    }

    const locked = {
      ...state.locked,
      [player]: { cardId, relicId: relicId as RelicId | undefined },
    };

    if (!locked.A || !locked.B) {
      return {
        state: { ...state, locked },
        valid: true,
        nextTurn: locked.A ? 'B' : 'A',
      };
    }

    // Both locked in — resolve round
    const res = resolveGodsRound(state, locked.A, locked.B);

    const nextHandA = state.hands.A.filter((c) => c.id !== locked.A!.cardId);
    const nextDeckA = [...state.decks.A];
    if (nextDeckA.length > 0) nextHandA.push(nextDeckA.shift()!);

    const nextHandB = state.hands.B.filter((c) => c.id !== locked.B!.cardId);
    const nextDeckB = [...state.decks.B];
    if (nextDeckB.length > 0) nextHandB.push(nextDeckB.shift()!);

    const nextRelicsA = locked.A.relicId
      ? state.relics.A.filter((r) => r !== locked.A!.relicId)
      : state.relics.A;
    const nextRelicsB = locked.B.relicId
      ? state.relics.B.filter((r) => r !== locked.B!.relicId)
      : state.relics.B;

    const revealedOppCard: Partial<Record<PlayerRole, GodCard | null>> = {};
    if (locked.A.relicId === 'horus_eye' && nextHandB.length > 0) {
      revealedOppCard.A = nextHandB[crypto.randomInt(0, nextHandB.length)];
    }
    if (locked.B.relicId === 'horus_eye' && nextHandA.length > 0) {
      revealedOppCard.B = nextHandA[crypto.randomInt(0, nextHandA.length)];
    }

    const enterSuddenDeath =
      !res.winner && (state.suddenDeath || state.round >= MAX_ROUNDS);

    if (enterSuddenDeath && nextHandA.length === 0) {
      const sdPool = shuffle(GOD_CARDS);
      nextHandA.push(sdPool[0]);
      nextHandB.push(sdPool[1]);
    }

    const nextState: GodsTrumpState = {
      round: state.round + 1,
      suddenDeath: enterSuddenDeath,
      trait: randomTrait(),
      pot: res.pot,
      scores: res.scores,
      hands: { A: nextHandA, B: nextHandB },
      decks: { A: nextDeckA, B: nextDeckB },
      relics: { A: nextRelicsA, B: nextRelicsB },
      locked: {},
      revealedOppCard,
      lastResolution: res.resolution,
      roundLog: [...(state.roundLog ?? []), res.resolution],
      winner: res.winner,
    };

    return {
      state: nextState,
      valid: true,
      winner: res.winner,
      nextTurn: res.winner ? null : 'both',
      summary: res.resolution,
    };
  },

  maskStateForPlayer(state: GodsTrumpState, player: PlayerRole): GodsTrumpPublicState {
    const opp: PlayerRole = player === 'A' ? 'B' : 'A';
    return {
      round: state.round,
      suddenDeath: state.suddenDeath,
      trait: state.trait,
      pot: state.pot,
      scores: state.scores,
      myHand: state.hands[player],
      myDeckCount: state.decks[player].length,
      myRelics: state.relics[player],
      oppHandCount: state.hands[opp].length,
      oppDeckCount: state.decks[opp].length,
      oppRelicCount: state.relics[opp].length,
      myLocked: Boolean(state.locked[player]),
      oppLocked: Boolean(state.locked[opp]),
      revealedOppCard: state.revealedOppCard[player] ?? null,
      lastResolution: state.lastResolution,
      roundLog: state.roundLog ?? (state.lastResolution ? [state.lastResolution] : []),
      winner: state.winner,
    };
  },

  getCurrentTurn(state: GodsTrumpState): PlayerRole | 'both' | null {
    if (state.winner) return null;
    if (!state.locked.A && !state.locked.B) return 'both';
    if (!state.locked.A) return 'A';
    if (!state.locked.B) return 'B';
    return null;
  },
};
