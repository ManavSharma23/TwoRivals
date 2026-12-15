import { describe, it, expect } from 'vitest';
import { GOD_CARDS, RELIC_CARDS } from '@tworivals/shared';
import {
  godsTrumpClashEngine,
  GodsTrumpState,
  hasClassAdvantage,
  resolveGodsRound,
} from '../src/games/godsTrumpClash.js';
import { pickBotMove } from '../src/matchmaking/bot.js';

function makeTestState(overrides: Partial<GodsTrumpState> = {}): GodsTrumpState {
  const base = godsTrumpClashEngine.init();
  return {
    ...base,
    ...overrides,
  };
}

describe('Gods Trump Clash', () => {
  it('has 54 Gods (9 per class across 6 classes) and 14 Relics (68 total cards)', () => {
    expect(GOD_CARDS).toHaveLength(54);
    expect(RELIC_CARDS).toHaveLength(14);
    for (const cls of ['cosmic', 'mystic', 'villain', 'warrior', 'beast', 'elemental'] as const) {
      expect(GOD_CARDS.filter((g) => g.godClass === cls)).toHaveLength(9);
    }
    expect(GOD_CARDS.some((g) => g.name === 'Hecate')).toBe(true);
    expect(GOD_CARDS.some((g) => g.name === 'Thoth')).toBe(true);
    expect(GOD_CARDS.some((g) => g.name === 'Izanami')).toBe(true);
    expect(GOD_CARDS.some((g) => g.name === 'Ymir')).toBe(true);
    expect(GOD_CARDS.some((g) => g.name === 'Ares')).toBe(true);
    expect(GOD_CARDS.some((g) => g.name === 'Karna')).toBe(true);
    expect(RELIC_CARDS.some((r) => r.name === 'Storm Hammer of Asgard')).toBe(true);
    expect(RELIC_CARDS.some((r) => r.name === "Trickster's Mask")).toBe(true);
  });

  it('enforces 6-Class Wheel (+8): Cosmic -> Mystic -> Villain -> Warrior -> Beast -> Elemental -> Cosmic', () => {
    expect(hasClassAdvantage('cosmic', 'mystic')).toBe(true);
    expect(hasClassAdvantage('mystic', 'villain')).toBe(true);
    expect(hasClassAdvantage('villain', 'warrior')).toBe(true);
    expect(hasClassAdvantage('warrior', 'beast')).toBe(true);
    expect(hasClassAdvantage('beast', 'elemental')).toBe(true);
    expect(hasClassAdvantage('elemental', 'cosmic')).toBe(true);
    expect(hasClassAdvantage('cosmic', 'warrior')).toBe(false);
    expect(hasClassAdvantage('cosmic', 'cosmic')).toBe(false);
  });

  it('masks opponent hand, deck, and locked play in maskStateForPlayer', () => {
    let state = godsTrumpClashEngine.init();
    const cardB = state.hands.B[0];
    const res = godsTrumpClashEngine.validateAndApplyMove(state, 'B', { cardId: cardB.id }, 1000);
    state = res.state;

    const pubA = godsTrumpClashEngine.maskStateForPlayer(state, 'A');
    expect(pubA.myHand).toHaveLength(4);
    expect(pubA.oppHandCount).toBe(4);
    expect(pubA.oppLocked).toBe(true);
    expect(pubA.myLocked).toBe(false);
    expect((pubA as unknown as Record<string, unknown>).hands).toBeUndefined();
    expect((pubA as unknown as Record<string, unknown>).decks).toBeUndefined();
    expect((pubA as unknown as Record<string, unknown>).locked).toBeUndefined();
    expect(pubA.myHand.some((c) => c.id === cardB.id)).toBe(false);
  });

  it('applies Relics cleanly against updated 6-class stats', () => {
    const zeus = GOD_CARDS.find((g) => g.id === 'zeus')!; // cosmic, atk 92
    const hecate = GOD_CARDS.find((g) => g.id === 'hecate')!; // mystic, atk 80
    const wukong = GOD_CARDS.find((g) => g.id === 'sun_wukong')!; // warrior, atk 85

    // Aegis Shield cancels opponent's Zeus Bolt and adds +6
    const s1 = makeTestState({
      trait: 'atk',
      hands: { A: [zeus], B: [hecate] },
    });
    const r1 = resolveGodsRound(
      s1,
      { cardId: zeus.id, relicId: 'aegis_shield' },
      { cardId: hecate.id, relicId: 'zeus_bolt' }
    );
    // Zeus: 92 + 8 (cosmic>mystic) + 6 (aegis) = 106; Hecate: 80 (bolt cancelled)
    expect(r1.resolution.finals.A).toBe(106);
    expect(r1.resolution.finals.B).toBe(80);
    expect(r1.resolution.relicBlocked?.B).toBe(true);
    expect(r1.resolution.winner).toBe('A');

    // Amrit Kalash doubles 1 + pot
    const s2 = makeTestState({
      trait: 'atk',
      pot: 2,
      hands: { A: [zeus], B: [hecate] },
    });
    const r2 = resolveGodsRound(
      s2,
      { cardId: zeus.id, relicId: 'amrit_kalash' },
      { cardId: hecate.id }
    );
    expect(r2.resolution.pointsAwarded).toBe(6); // (1 + 2) * 2
    expect(r2.scores.A).toBe(6);
    expect(r2.pot).toBe(0);

    // Isis Ankh turns loss into tie and increments pot
    const r3 = resolveGodsRound(
      s2,
      { cardId: zeus.id, relicId: 'zeus_bolt' },
      { cardId: hecate.id, relicId: 'isis_ankh' }
    );
    expect(r3.resolution.winner).toBe('draw');
    expect(r3.pot).toBe(3);

    // Pandora's Box swaps base values
    const r4 = resolveGodsRound(
      s1,
      { cardId: zeus.id, relicId: 'pandora_box' },
      { cardId: hecate.id }
    );
    // Base swapped: Zeus gets 80 + 8 = 88, Hecate gets 92
    expect(r4.resolution.finals.A).toBe(88);
    expect(r4.resolution.finals.B).toBe(92);

    // Ruyi Jingu Bang gives +14 to Warrior
    const s3 = makeTestState({
      trait: 'atk',
      hands: { A: [wukong], B: [hecate] },
    });
    const r5 = resolveGodsRound(
      s3,
      { cardId: wukong.id, relicId: 'ruyi_staff' },
      { cardId: hecate.id }
    );
    expect(r5.resolution.finals.A).toBe(85 + 14);

    // Anubis Scales cancels +8 class advantage, Sudarshana Chakra -12
    const r6 = resolveGodsRound(
      s1,
      { cardId: zeus.id },
      { cardId: hecate.id, relicId: 'anubis_scales' }
    );
    expect(r6.resolution.finals.A).toBe(92); // +8 cancelled
    expect(r6.resolution.finals.B).toBe(80 + 6);

    const r7 = resolveGodsRound(
      s1,
      { cardId: zeus.id, relicId: 'sudarshana_chakra' },
      { cardId: hecate.id }
    );
    expect(r7.resolution.finals.B).toBe(80 - 12);

    // Trickster's Mask flips trait to something different
    const r8 = resolveGodsRound(
      s1,
      { cardId: zeus.id, relicId: 'loki_trick' },
      { cardId: hecate.id }
    );
    expect(r8.resolution.trait).not.toBe('atk');
  });

  it('continues past 4 wins and ends only on uncatchable majority or end of deck / sudden death', () => {
    const zeus = GOD_CARDS.find((g) => g.id === 'zeus')!;
    const hecate = GOD_CARDS.find((g) => g.id === 'hecate')!;

    // Round 4 at 3-0 -> winning reaches 4-0, still catchable over 23 remaining rounds
    const sEarly = makeTestState({
      round: 4,
      trait: 'atk',
      scores: { A: 3, B: 0 },
      hands: { A: [zeus], B: [hecate] },
    });
    const rEarly = resolveGodsRound(sEarly, { cardId: zeus.id }, { cardId: hecate.id });
    expect(rEarly.scores.A).toBe(4);
    expect(rEarly.winner).toBeNull();

    // Round 14 at 13-0 (remaining 13, pot 0) -> winning reaches 14 > 0 + 13 -> uncatchable majority
    const sClinch = makeTestState({
      round: 14,
      trait: 'atk',
      scores: { A: 13, B: 0 },
      hands: { A: [zeus], B: [hecate] },
    });
    const rClinch = resolveGodsRound(sClinch, { cardId: zeus.id }, { cardId: hecate.id });
    expect(rClinch.scores.A).toBe(14);
    expect(rClinch.winner).toBe('A');

    // End of deck (Round 27) tied -> stays null and enters Sudden Death, where next win ends it
    const sFinalTie = makeTestState({
      round: 27,
      trait: 'atk',
      scores: { A: 13, B: 13 },
      hands: { A: [zeus], B: [hecate] },
    });
    const rTie = resolveGodsRound(sFinalTie, { cardId: zeus.id }, { cardId: hecate.id, relicId: 'isis_ankh' });
    expect(rTie.winner).toBeNull();

    const sSudden = makeTestState({
      round: 28,
      suddenDeath: true,
      trait: 'atk',
      scores: { A: 13, B: 13 },
      hands: { A: [zeus], B: [hecate] },
    });
    const rSudden = resolveGodsRound(sSudden, { cardId: zeus.id }, { cardId: hecate.id });
    expect(rSudden.winner).toBe('A');
  });

  it('triggers +18 Demolition trait-pick, blocks card play until chosen, and lets bot pick highest stat', () => {
    const zeus = GOD_CARDS.find((g) => g.id === 'zeus')!; // cosmic, atk 92
    const hecate = GOD_CARDS.find((g) => g.id === 'hecate')!; // mystic, atk 80
    // Zeus gets 92 + 8 (class) + 12 (zeus_bolt) = 112 vs Hecate 80 -> margin 32 (>= 18)
    let state = makeTestState({
      round: 1,
      trait: 'atk',
      hands: { A: [zeus], B: [hecate] },
      relics: { A: ['zeus_bolt'], B: [] },
    });

    const lockA = godsTrumpClashEngine.validateAndApplyMove(
      state,
      'A',
      { cardId: zeus.id, relicId: 'zeus_bolt' },
      1000
    );
    expect(lockA.valid).toBe(true);
    state = lockA.state;

    const lockB = godsTrumpClashEngine.validateAndApplyMove(
      state,
      'B',
      { cardId: hecate.id },
      1000
    );
    expect(lockB.valid).toBe(true);
    state = lockB.state;

    expect(state.lastResolution?.margin).toBe(32);
    expect(state.lastResolution?.isDomination).toBe(true);
    expect(state.pendingTraitChooser).toBe('A');
    expect(state.dominationMargin).toBe(32);
    expect(lockB.nextTurn).toBe('A');
    expect(godsTrumpClashEngine.getCurrentTurn(state)).toBe('A');

    // Card plays blocked until trait is chosen
    const blockedCard = godsTrumpClashEngine.validateAndApplyMove(
      state,
      'B',
      { cardId: state.hands.B[0].id },
      1000
    );
    expect(blockedCard.valid).toBe(false);
    expect(blockedCard.error).toBe('TRAIT_CHOICE_PENDING');

    // Wrong player cannot choose trait
    const wrongChooser = godsTrumpClashEngine.validateAndApplyMove(
      state,
      'B',
      { action: 'choose_trait', trait: 'def' },
      1000
    );
    expect(wrongChooser.valid).toBe(false);
    expect(wrongChooser.error).toBe('NOT_TRAIT_CHOOSER');

    // Winner chooses 'int'
    const chosen = godsTrumpClashEngine.validateAndApplyMove(
      state,
      'A',
      { action: 'choose_trait', trait: 'int' },
      1000
    );
    expect(chosen.valid).toBe(true);
    expect(chosen.nextTurn).toBe('both');
    expect(chosen.state.trait).toBe('int');
    expect(chosen.state.pendingTraitChooser).toBeNull();
    expect(godsTrumpClashEngine.getCurrentTurn(chosen.state)).toBe('both');

    // Bot picks the trait with highest single-card stat in hand
    const athena = GOD_CARDS.find((g) => g.id === 'athena')!;
    const botState = makeTestState({
      pendingTraitChooser: 'B',
      hands: { A: [zeus], B: [athena] },
    });
    const bestBotTrait = (['atk', 'def', 'int', 'pwr'] as const).sort(
      (t1, t2) => athena[t2] - athena[t1]
    )[0];
    expect(pickBotMove('gods_trump_clash', botState)).toEqual({
      action: 'choose_trait',
      trait: bestBotTrait,
    });
  });
});
