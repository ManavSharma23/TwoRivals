import crypto from 'node:crypto';
import { z } from 'zod';
import {
  CLASS_BEATS,
  GOD_CARDS,
  RELIC_CARDS,
  GameEngine,
  GodCard,
  GodClass,
  GodTrait,
  GodsTrumpMove,
  GodsTrumpPublicState,
  GodsWinReason,
  MoveResult,
  PlayerRole,
  RelicId,
  RoundResolution,
} from '@tworivals/shared';

export type { GodsTrumpMove, GodsTrumpPublicState, RoundResolution };

const TRAITS: GodTrait[] = ['atk', 'def', 'int', 'pwr'];

export const TOTAL_ROUNDS = Math.floor(GOD_CARDS.length / 2);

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

export interface GodsTrumpState {
  round: number;
  suddenDeath: boolean;
  suddenDeathRound?: number;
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
  winReason?: GodsWinReason;
  pendingTraitChooser: PlayerRole | null;
  dominationMargin?: number;
}

const GodsTrumpCardMoveSchema = z.object({
  cardId: z.string().min(1),
  relicId: z.string().optional(),
});

const GodsTrumpChooseTraitSchema = z.object({
  action: z.literal('choose_trait'),
  trait: z.enum(['atk', 'def', 'int', 'pwr']),
});

const GodsTrumpMoveSchema = z.union([GodsTrumpCardMoveSchema, GodsTrumpChooseTraitSchema]);

export function resolveGodsRound(
  state: GodsTrumpState,
  playA: LockedPlay,
  playB: LockedPlay
): {
  resolution: RoundResolution;
  scores: { A: number; B: number };
  pot: number;
  winner: PlayerRole | 'draw' | null;
  winReason?: GodsWinReason;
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
  const potBefore = state.pot;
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

  // Mathematical Clinch Auto-Win Logic (accounts for unused 2x Amrit Kalash & pot)
  let matchWinner: PlayerRole | 'draw' | null = null;
  let winReason: GodsWinReason | undefined;
  if (state.suddenDeath) {
    if (roundWinner !== 'draw') {
      matchWinner = roundWinner;
      winReason = 'sudden_death';
    }
  } else {
    const remainingRounds = Math.max(0, TOTAL_ROUNDS - state.round);
    const hasUnusedAmritA =
      state.relics.A.includes('amrit_kalash') && playA.relicId !== 'amrit_kalash';
    const hasUnusedAmritB =
      state.relics.B.includes('amrit_kalash') && playB.relicId !== 'amrit_kalash';
    const maxGainForA = hasUnusedAmritA
      ? remainingRounds > 0
        ? 2 * (remainingRounds + pot)
        : 0
      : remainingRounds + pot;
    const maxGainForB = hasUnusedAmritB
      ? remainingRounds > 0
        ? 2 * (remainingRounds + pot)
        : 0
      : remainingRounds + pot;

    if (scores.A > scores.B + maxGainForB) {
      matchWinner = 'A';
      winReason = remainingRounds > 0 ? 'clinched' : 'end_of_deck';
    } else if (scores.B > scores.A + maxGainForA) {
      matchWinner = 'B';
      winReason = remainingRounds > 0 ? 'clinched' : 'end_of_deck';
    } else if (state.round >= TOTAL_ROUNDS) {
      if (scores.A > scores.B) {
        matchWinner = 'A';
        winReason = 'end_of_deck';
      } else if (scores.B > scores.A) {
        matchWinner = 'B';
        winReason = 'end_of_deck';
      }
    }
  }

  const margin = Math.abs(finalA - finalB);
  const isDomination = roundWinner !== 'draw' && margin >= 18;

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
      potBefore,
      potAfter: pot,
      margin,
      isDomination,
    },
    scores,
    pot,
    winner: matchWinner,
    winReason,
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
      suddenDeathRound: 0,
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
      pendingTraitChooser: null,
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

    if ('action' in parsed.data && parsed.data.action === 'choose_trait') {
      if (state.pendingTraitChooser !== player) {
        return { state, valid: false, error: 'NOT_TRAIT_CHOOSER' };
      }
      const nextState: GodsTrumpState = {
        ...state,
        trait: parsed.data.trait,
        pendingTraitChooser: null,
        dominationMargin: undefined,
      };
      return {
        state: nextState,
        valid: true,
        nextTurn: 'both',
      };
    }

    if (state.pendingTraitChooser !== null) {
      return { state, valid: false, error: 'TRAIT_CHOICE_PENDING' };
    }

    if (state.locked[player]) {
      return { state, valid: false, error: 'ALREADY_LOCKED' };
    }

    const { cardId, relicId } = parsed.data as { cardId: string; relicId?: string };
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

    const pickRevealedCard = (
      playerRole: PlayerRole,
      oppHandAfter: GodCard[],
      playedRelicId?: RelicId
    ): GodCard | null => {
      const blocked = Boolean(res.resolution.relicBlocked?.[playerRole]);
      if (playedRelicId === 'horus_eye' && !blocked && oppHandAfter.length > 0) {
        const prevId = state.revealedOppCard[playerRole]?.id;
        const freshCandidates = prevId ? oppHandAfter.filter((c) => c.id !== prevId) : oppHandAfter;
        const pool = freshCandidates.length > 0 ? freshCandidates : oppHandAfter;
        return pool[crypto.randomInt(0, pool.length)];
      }
      const existing = state.revealedOppCard[playerRole];
      if (existing && oppHandAfter.some((c) => c.id === existing.id)) {
        return existing;
      }
      return null;
    };

    const revealedOppCard: Partial<Record<PlayerRole, GodCard | null>> = {
      A: pickRevealedCard('A', nextHandB, locked.A.relicId),
      B: pickRevealedCard('B', nextHandA, locked.B.relicId),
    };

    const enterSuddenDeath =
      !res.winner && (state.suddenDeath || state.round >= TOTAL_ROUNDS);
    const suddenDeathRound = enterSuddenDeath ? (state.suddenDeathRound ?? 0) + 1 : 0;

    if (enterSuddenDeath) {
      const sdPool = shuffle(GOD_CARDS);
      nextHandA.length = 0;
      nextHandB.length = 0;
      nextHandA.push(sdPool[0]);
      nextHandB.push(sdPool[1]);
      nextDeckA.length = 0;
      nextDeckB.length = 0;
    }

    const margin = res.resolution.margin;
    const pendingTraitChooser: PlayerRole | null =
      !res.winner && !enterSuddenDeath && res.resolution.winner !== 'draw' && margin >= 18
        ? res.resolution.winner
        : null;

    const nextState: GodsTrumpState = {
      round: state.round + 1,
      suddenDeath: enterSuddenDeath,
      suddenDeathRound,
      trait: randomTrait(state.trait),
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
      winReason: res.winReason,
      pendingTraitChooser,
      dominationMargin: pendingTraitChooser ? margin : undefined,
    };

    return {
      state: nextState,
      valid: true,
      winner: res.winner,
      nextTurn: res.winner ? null : pendingTraitChooser ?? 'both',
      summary: res.resolution,
    };
  },

  maskStateForPlayer(state: GodsTrumpState, player: PlayerRole): GodsTrumpPublicState {
    const opp: PlayerRole = player === 'A' ? 'B' : 'A';
    return {
      round: state.round,
      suddenDeath: state.suddenDeath,
      suddenDeathRound: state.suddenDeathRound ?? 0,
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
      winReason: state.winReason,
      pendingTraitChooser: state.pendingTraitChooser,
      dominationMargin: state.dominationMargin,
    };
  },

  getCurrentTurn(state: GodsTrumpState): PlayerRole | 'both' | null {
    if (state.winner) return null;
    if (state.pendingTraitChooser) return state.pendingTraitChooser;
    if (!state.locked.A && !state.locked.B) return 'both';
    if (!state.locked.A) return 'A';
    if (!state.locked.B) return 'B';
    return null;
  },
};
