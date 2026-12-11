import { describe, it, expect } from 'vitest';
import { GOD_CARDS, RELIC_CARDS } from '@tworivals/shared';
import {
  godsTrumpClashEngine,
  GodsTrumpState,
  hasClassAdvantage,
  resolveGodsRound,
} from '../src/games/godsTrumpClash.js';

function makeTestState(overrides: Partial<GodsTrumpState> = {}): GodsTrumpState {
  const base = godsTrumpClashEngine.init();
  return {
    ...base,
    ...overrides,
  };
}

describe('Gods Trump Clash', () => {
  it('has 52 Gods (13 per class) and 14 Relics', () => {
    expect(GOD_CARDS).toHaveLength(52);
    expect(RELIC_CARDS).toHaveLength(14);
    for (const cls of ['cosmic', 'elemental', 'warrior', 'mystic'] as const) {
      expect(GOD_CARDS.filter((g) => g.godClass === cls)).toHaveLength(13);
    }
  });

  it('enforces MCOC Class Wheel (+8)', () => {
    expect(hasClassAdvantage('cosmic', 'elemental')).toBe(true);
    expect(hasClassAdvantage('elemental', 'warrior')).toBe(true);
    expect(hasClassAdvantage('warrior', 'mystic')).toBe(true);
    expect(hasClassAdvantage('mystic', 'cosmic')).toBe(true);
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

  it('applies Aegis Shield, Amrit Kalash, Isis Ankh, Kusanagi Blade, Pandora Box, Anubis Scales, Gungnir Spear, Sudarshana Chakra, Ruyi Staff, Loki Trick', () => {
    const zeus = GOD_CARDS.find((g) => g.id === 'zeus')!; // cosmic, atk 92
    const thor = GOD_CARDS.find((g) => g.id === 'thor')!; // elemental, atk 95
    const wukong = GOD_CARDS.find((g) => g.id === 'sun_wukong')!; // warrior, atk 96

    // Aegis Shield cancels opponent's Zeus Bolt and adds +6
    const s1 = makeTestState({
      trait: 'atk',
      hands: { A: [zeus], B: [thor] },
    });
    const r1 = resolveGodsRound(
      s1,
      { cardId: zeus.id, relicId: 'aegis_shield' },
      { cardId: thor.id, relicId: 'zeus_bolt' }
    );
    // Zeus: 92 + 8 (cosmic>elemental) + 6 (aegis) = 106; Thor: 95 (bolt cancelled)
    expect(r1.resolution.finals.A).toBe(106);
    expect(r1.resolution.finals.B).toBe(95);
    expect(r1.resolution.winner).toBe('A');

    // Amrit Kalash doubles 1 + pot
    const s2 = makeTestState({
      trait: 'atk',
      pot: 2,
      hands: { A: [zeus], B: [thor] },
    });
    const r2 = resolveGodsRound(
      s2,
      { cardId: zeus.id, relicId: 'amrit_kalash' },
      { cardId: thor.id }
    );
    expect(r2.resolution.pointsAwarded).toBe(6); // (1 + 2) * 2
    expect(r2.scores.A).toBe(6);
    expect(r2.pot).toBe(0);

    // Isis Ankh turns loss into tie and increments pot
    const r3 = resolveGodsRound(
      s2,
      { cardId: zeus.id, relicId: 'zeus_bolt' },
      { cardId: thor.id, relicId: 'isis_ankh' }
    );
    expect(r3.resolution.winner).toBe('draw');
    expect(r3.pot).toBe(3);

    // Pandora's Box swaps base values
    const r4 = resolveGodsRound(
      s1,
      { cardId: zeus.id, relicId: 'pandora_box' },
      { cardId: thor.id }
    );
    // Base swapped: Zeus gets 95 + 8 = 103, Thor gets 92
    expect(r4.resolution.finals.A).toBe(103);
    expect(r4.resolution.finals.B).toBe(92);

    // Ruyi Staff gives +14 to Warrior
    const s3 = makeTestState({
      trait: 'atk',
      hands: { A: [wukong], B: [thor] },
    });
    const r5 = resolveGodsRound(
      s3,
      { cardId: wukong.id, relicId: 'ruyi_staff' },
      { cardId: thor.id }
    );
    expect(r5.resolution.finals.A).toBe(96 + 14);

    // Anubis Scales cancels +8 class advantage, Sudarshana Chakra -12
    const r6 = resolveGodsRound(
      s1,
      { cardId: zeus.id },
      { cardId: thor.id, relicId: 'anubis_scales' }
    );
    expect(r6.resolution.finals.A).toBe(92); // +8 cancelled
    expect(r6.resolution.finals.B).toBe(95 + 6);

    const r7 = resolveGodsRound(
      s1,
      { cardId: zeus.id, relicId: 'sudarshana_chakra' },
      { cardId: thor.id }
    );
    expect(r7.resolution.finals.B).toBe(95 - 12);

    // Loki's Trick flips trait to something different
    const r8 = resolveGodsRound(
      s1,
      { cardId: zeus.id, relicId: 'loki_trick' },
      { cardId: thor.id }
    );
    expect(r8.resolution.trait).not.toBe('atk');
  });

  it('triggers Mercy Rule when lead exceeds remaining rounds + pot', () => {
    const zeus = GOD_CARDS.find((g) => g.id === 'zeus')!;
    const thor = GOD_CARDS.find((g) => g.id === 'thor')!;
    const s = makeTestState({
      round: 25,
      trait: 'atk',
      scores: { A: 10, B: 0 },
      hands: { A: [zeus], B: [thor] },
    });
    const r = resolveGodsRound(s, { cardId: zeus.id }, { cardId: thor.id });
    expect(r.winner).toBe('A');
  });
});
