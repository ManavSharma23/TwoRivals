import { describe, it, expect } from 'vitest';
import {
  applyDraftAction,
  autoVeto,
  createDraftState,
  finalizeFormatVote,
  getRemainingPool,
  submitFormatVote,
} from '../src/matchmaking/draft.js';

describe('Valorant Draft Engine', () => {
  it('draws 7 unique games from the 10-game catalog', () => {
    const draft = createDraftState('friend', 'bo3', 1000, 'A');
    expect(draft.pool).toHaveLength(7);
    expect(new Set(draft.pool).size).toBe(7);
  });

  it('completes Bo1 with 6 bans and 1 decider', () => {
    let draft = createDraftState('friend', 'bo1', 1000, 'A');
    expect(draft.phase).toBe('veto');
    expect(draft.steps).toHaveLength(6);

    for (let i = 0; i < 6; i++) {
      const actor = draft.turnActor!;
      const game = getRemainingPool(draft)[0];
      const res = applyDraftAction(draft, actor, game, 2000 + i * 1000);
      expect(res.valid).toBe(true);
      draft = res.draft;
    }

    expect(draft.phase).toBe('complete');
    expect(draft.selectedGames).toHaveLength(1);
  });

  it('completes Bo3 with 2 bans, 2 picks, 2 bans, and 1 decider', () => {
    let draft = createDraftState('friend', 'bo3', 1000, 'A');
    for (let i = 0; i < 6; i++) {
      draft = autoVeto(draft, 2000 + i * 1000);
    }
    expect(draft.phase).toBe('complete');
    expect(draft.selectedGames).toHaveLength(3);
  });

  it('completes Bo5 with 2 bans, 4 picks, and 1 decider', () => {
    let draft = createDraftState('friend', 'bo5', 1000, 'B');
    for (let i = 0; i < 6; i++) {
      draft = autoVeto(draft, 2000 + i * 1000);
    }
    expect(draft.phase).toBe('complete');
    expect(draft.selectedGames).toHaveLength(5);
  });

  it('resolves format vote: matching votes use voted format, mismatch defaults to bo3', () => {
    let d1 = createDraftState('random', undefined, 1000);
    expect(d1.phase).toBe('format_vote');
    d1 = submitFormatVote(d1, 'A', 'bo5', 2000).draft;
    const res1 = submitFormatVote(d1, 'B', 'bo5', 3000);
    expect(res1.transitioned).toBe(true);
    expect(res1.draft.format).toBe('bo5');

    let d2 = createDraftState('random', undefined, 1000);
    d2 = submitFormatVote(d2, 'A', 'bo1', 2000).draft;
    const res2 = submitFormatVote(d2, 'B', 'bo5', 3000);
    expect(res2.draft.format).toBe('bo3');

    const d3 = finalizeFormatVote(createDraftState('random', undefined, 1000), 12000);
    expect(d3.phase).toBe('veto');
    expect(d3.format).toBe('bo3');
  });

  it('rejects out-of-turn draft actions', () => {
    const draft = createDraftState('friend', 'bo1', 1000, 'A');
    const game = draft.pool[0];
    const res = applyDraftAction(draft, 'B', game, 2000);
    expect(res.valid).toBe(false);
    expect(res.error).toBe('NOT_YOUR_TURN');
  });
});
