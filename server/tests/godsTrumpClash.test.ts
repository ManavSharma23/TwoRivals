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

    // Round 14 at 13-0 (remaining 13, pot 0, no Amrit Kalash) -> winning reaches 14 > 0 + 13 -> clinched
    const sClinch = makeTestState({
      round: 14,
      trait: 'atk',
      scores: { A: 13, B: 0 },
      hands: { A: [zeus], B: [hecate] },
      relics: { A: [], B: [] },
    });
    const rClinch = resolveGodsRound(sClinch, { cardId: zeus.id }, { cardId: hecate.id });
    expect(rClinch.scores.A).toBe(14);
    expect(rClinch.winner).toBe('A');
    expect(rClinch.winReason).toBe('clinched');

    // If trailing player B still holds unused Amrit Kalash, 14-0 at Round 14 does NOT clinch (maxGainForB = 2*(13+0) = 26)
    const sHoldAmrit = makeTestState({
      round: 14,
      trait: 'atk',
      scores: { A: 13, B: 0 },
      hands: { A: [zeus], B: [hecate] },
      relics: { A: [], B: ['amrit_kalash'] },
    });
    const rNotClinched = resolveGodsRound(sHoldAmrit, { cardId: zeus.id }, { cardId: hecate.id });
    expect(rNotClinched.scores.A).toBe(14);
    expect(rNotClinched.winner).toBeNull();

    // At Round 19 (remaining 8, pot 0, B holds Amrit Kalash -> maxGainForB = 16), reaching 17 clinches
    const sClinchWithAmrit = makeTestState({
      round: 19,
      trait: 'atk',
      scores: { A: 16, B: 0 },
      hands: { A: [zeus], B: [hecate] },
      relics: { A: [], B: ['amrit_kalash'] },
    });
    const rClinchedWithAmrit = resolveGodsRound(
      sClinchWithAmrit,
      { cardId: zeus.id },
      { cardId: hecate.id }
    );
    expect(rClinchedWithAmrit.scores.A).toBe(17);
    expect(rClinchedWithAmrit.winner).toBe('A');
    expect(rClinchedWithAmrit.winReason).toBe('clinched');

    // End of deck (Round 27) tied -> stays null and enters Sudden Death, where next win ends it
    const sFinalTie = makeTestState({
      round: 27,
      trait: 'atk',
      scores: { A: 13, B: 13 },
      hands: { A: [zeus], B: [hecate] },
      relics: { A: [], B: ['isis_ankh'] },
    });
    const rTie = resolveGodsRound(sFinalTie, { cardId: zeus.id }, { cardId: hecate.id, relicId: 'isis_ankh' });
    expect(rTie.winner).toBeNull();

    const sSudden = makeTestState({
      round: 28,
      suddenDeath: true,
      trait: 'atk',
      scores: { A: 13, B: 13 },
      hands: { A: [zeus], B: [hecate] },
      relics: { A: [], B: [] },
    });
    const rSudden = resolveGodsRound(sSudden, { cardId: zeus.id }, { cardId: hecate.id });
    expect(rSudden.winner).toBe('A');
    expect(rSudden.winReason).toBe('sudden_death');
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

  it('reveals and persists an opponent card with Eye of Horus unless cancelled, and tracks potBefore', () => {
    let state = godsTrumpClashEngine.init();
    state = {
      ...state,
      trait: 'atk',
      pot: 1,
      relics: {
        A: [...state.relics.A.filter((r) => r !== 'horus_eye'), 'horus_eye'],
        B: [...state.relics.B],
      },
    };

    const cardA1 = state.hands.A[0];
    const cardB1 = state.hands.B[0];
    const afterA1 = godsTrumpClashEngine.validateAndApplyMove(
      state,
      'A',
      { cardId: cardA1.id, relicId: 'horus_eye' },
      1000
    );
    const afterB1 = godsTrumpClashEngine.validateAndApplyMove(
      afterA1.state,
      'B',
      { cardId: cardB1.id },
      1001
    );
    state = afterB1.state;

    // potBefore preserved even if A or B won/reset pot
    expect(state.lastResolution?.potBefore).toBe(1);

    const viewA1 = godsTrumpClashEngine.maskStateForPlayer(state, 'A');
    const viewB1 = godsTrumpClashEngine.maskStateForPlayer(state, 'B');
    expect(viewA1.revealedOppCard).not.toBeNull();
    expect(viewA1.revealedOppCard?.id).not.toBe(cardB1.id);
    expect(state.hands.B.some((c) => c.id === viewA1.revealedOppCard!.id)).toBe(true);
    expect(viewB1.revealedOppCard).toBeNull();

    // Clear pendingTraitChooser if a +18 domination occurred
    if (state.pendingTraitChooser) {
      state = godsTrumpClashEngine.validateAndApplyMove(
        state,
        state.pendingTraitChooser,
        { action: 'choose_trait', trait: 'atk' },
        1002
      ).state;
    }

    // Play a round where B does NOT play the revealed card -> should persist
    const revealedId = viewA1.revealedOppCard!.id;
    const unrevealedB = state.hands.B.find((c) => c.id !== revealedId)!;
    const r2A = godsTrumpClashEngine.validateAndApplyMove(
      state,
      'A',
      { cardId: state.hands.A[0].id },
      1003
    );
    const r2B = godsTrumpClashEngine.validateAndApplyMove(
      r2A.state,
      'B',
      { cardId: unrevealedB.id },
      1004
    );
    state = r2B.state;
    expect(godsTrumpClashEngine.maskStateForPlayer(state, 'A').revealedOppCard?.id).toBe(
      revealedId
    );

    if (state.pendingTraitChooser) {
      state = godsTrumpClashEngine.validateAndApplyMove(
        state,
        state.pendingTraitChooser,
        { action: 'choose_trait', trait: 'atk' },
        1005
      ).state;
    }

    // Play a round where B DOES play the revealed card -> should clear
    const r3A = godsTrumpClashEngine.validateAndApplyMove(
      state,
      'A',
      { cardId: state.hands.A[0].id },
      1006
    );
    const r3B = godsTrumpClashEngine.validateAndApplyMove(
      r3A.state,
      'B',
      { cardId: revealedId },
      1007
    );
    state = r3B.state;
    expect(godsTrumpClashEngine.maskStateForPlayer(state, 'A').revealedOppCard).toBeNull();

    // Blocked by Aegis Shield -> does NOT reveal
    const sBlocked = makeTestState({
      trait: 'atk',
      relics: { A: ['horus_eye'], B: ['aegis_shield'] },
    });
    const b1 = godsTrumpClashEngine.validateAndApplyMove(
      sBlocked,
      'A',
      { cardId: sBlocked.hands.A[0].id, relicId: 'horus_eye' },
      1008
    );
    const b2 = godsTrumpClashEngine.validateAndApplyMove(
      b1.state,
      'B',
      { cardId: b1.state.hands.B[0].id, relicId: 'aegis_shield' },
      1009
    );
    expect(godsTrumpClashEngine.maskStateForPlayer(b2.state, 'A').revealedOppCard).toBeNull();
  });

  it('triggers interactive Sudden Death with incremented suddenDeathRound and 1 fresh card each on tied Round 27 and tied Sudden Death', () => {
    const zeus = GOD_CARDS.find((g) => g.id === 'zeus')!;
    const hecate = GOD_CARDS.find((g) => g.id === 'hecate')!;

    let state = makeTestState({
      round: 27,
      trait: 'atk',
      scores: { A: 14, B: 14 },
      hands: { A: [zeus], B: [hecate] },
      decks: { A: [], B: [] },
      relics: { A: ['zeus_bolt'], B: ['isis_ankh', 'amrit_kalash'] },
    });

    const lockA = godsTrumpClashEngine.validateAndApplyMove(state, 'A', { cardId: zeus.id }, 1000);
    const lockB = godsTrumpClashEngine.validateAndApplyMove(
      lockA.state,
      'B',
      { cardId: hecate.id, relicId: 'isis_ankh' },
      1001
    );
    state = lockB.state;

    // Tied Round 27 -> enters Sudden Death round 1, deals 1 fresh card each, keeps unused relics
    expect(state.winner).toBeNull();
    expect(state.suddenDeath).toBe(true);
    expect(state.suddenDeathRound).toBe(1);
    expect(state.hands.A).toHaveLength(1);
    expect(state.hands.B).toHaveLength(1);
    expect(state.relics.A).toEqual(['zeus_bolt']);
    expect(state.relics.B).toEqual(['amrit_kalash']);
    expect(godsTrumpClashEngine.getCurrentTurn(state)).toBe('both');

    // If Sudden Death round 1 ties again -> increments suddenDeathRound to 2 and deals 1 new card each
    const tiedCardA = state.hands.A[0];
    const tiedCardB = state.hands.B[0];
    // Give A ankh so even if stats differ, A forces a tie
    state = {
      ...state,
      relics: { A: ['isis_ankh'], B: [] },
      hands: { A: [{ ...tiedCardA, atk: 10, def: 10, int: 10, pwr: 10 }], B: [{ ...tiedCardB, atk: 90, def: 90, int: 90, pwr: 90 }] },
    };
    const sd1A = godsTrumpClashEngine.validateAndApplyMove(
      state,
      'A',
      { cardId: tiedCardA.id, relicId: 'isis_ankh' },
      1002
    );
    const sd1B = godsTrumpClashEngine.validateAndApplyMove(
      sd1A.state,
      'B',
      { cardId: tiedCardB.id },
      1003
    );
    expect(sd1B.state.winner).toBeNull();
    expect(sd1B.state.suddenDeath).toBe(true);
    expect(sd1B.state.suddenDeathRound).toBe(2);
    expect(sd1B.state.hands.A).toHaveLength(1);
    expect(sd1B.state.hands.B).toHaveLength(1);
  });
});
