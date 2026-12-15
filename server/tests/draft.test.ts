import { describe, it, expect } from 'vitest';
import {
  applyDraftAction,
  autoVeto,
  createDraftState,
  finalizeFormatVote,
  getRemainingPool,
  submitFormatVote,
} from '../src/matchmaking/draft.js';
import { MatchmakingQueue } from '../src/matchmaking/queue.js';
import { RoomManager } from '../src/matchmaking/rooms.js';
import { MatchOrchestrator } from '../src/matchmaking/orchestrator.js';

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

  it('MatchmakingQueue pairs online rivals by queue mode and prunes dead sockets', () => {
    const q = new MatchmakingQueue();
    const paired: [string, string][] = [];

    // Dead socket entry gets pruned instead of pairing
    q.enqueue(
      { playerId: 'dead-p', name: 'Dead', socketId: 'sock-dead' },
      () => {},
      () => {},
      () => {},
      () => false
    );
    expect(q.size()).toBe(1);

    // P1 queues for chess (direct game)
    q.enqueue(
      { playerId: 'p1', name: 'One', socketId: 'sock-1', gameId: 'chess' },
      (a, b) => paired.push([a.playerId, b.playerId]),
      () => {},
      () => {},
      (sid) => sid !== 'sock-dead'
    );
    expect(q.getWaitingCount('chess')).toBe(1);

    // P2 queues for random full draft (does not match chess)
    q.enqueue(
      { playerId: 'p2', name: 'Two', socketId: 'sock-2' },
      (a, b) => paired.push([a.playerId, b.playerId]),
      () => {},
      () => {},
      (sid) => sid !== 'sock-dead'
    );
    expect(paired).toHaveLength(0);
    expect(q.getWaitingCount(undefined)).toBe(1);

    // P3 queues for random full draft -> prunes dead-p and pairs with p2
    q.enqueue(
      { playerId: 'p3', name: 'Three', socketId: 'sock-3' },
      (a, b) => paired.push([a.playerId, b.playerId]),
      () => {},
      () => {},
      (sid) => sid !== 'sock-dead'
    );
    expect(paired).toEqual([['p2', 'p3']]);

    q.remove('p1');
    expect(q.size()).toBe(0);
  });

  it('MatchOrchestrator executes Bo3 Bot Draft Series with autoFinish, sim win/loss, advance, and clinch', () => {
    const events: { playerId: string; event: string; payload: any }[] = [];
    const orch = new MatchOrchestrator((playerId, event, payload) => {
      events.push({ playerId, event, payload });
    });
    const rm = new RoomManager();
    const room = rm.createRandomRoom(
      { playerId: 'pA', name: 'Guest_A' },
      { playerId: 'bot-1', name: 'AtlasBot' },
      true,
      undefined,
      'bo3'
    );

    orch.startDraft(room);
    const firstDraft = events.find((e) => e.event === 'draft_update')!.payload;
    expect(firstDraft.phase).toBe('veto');
    expect(firstDraft.format).toBe('bo3');
    expect(firstDraft.steps[0]).toMatchObject({ action: 'ban', actor: 'A' });
    expect(firstDraft.steps[1]).toMatchObject({ action: 'ban', actor: 'B' });

    orch.handleDraftControl(room, 'A', 'auto_finish');
    const doneDraft = events[events.length - 1].payload;
    expect(doneDraft.phase).toBe('complete');
    expect(doneDraft.selectedGames).toHaveLength(3);

    orch.handleDraftControl(room, 'A', 'start_series');
    const gs1 = events.filter((e) => e.event === 'game_start').pop()!.payload;
    expect(gs1.seriesProgress.isDraftSeries).toBe(true);
    expect(gs1.seriesProgress.currentGameIndex).toBe(0);

    // Game 1: Sim Win -> score 1-0, no clinch yet
    expect(orch.simulateBotGameOutcome(room, 'A', 'win')).toBeNull();
    const go1 = events.filter((e) => e.event === 'game_over').pop()!.payload;
    expect(go1.seriesWinner).toBeNull();
    expect(go1.seriesScores).toEqual({ A: 1, B: 0 });
    expect(go1.seriesProgress.history).toHaveLength(1);

    // Advance to Game 2 -> Sim Loss -> score 1-1
    orch.advanceSeriesGame(room);
    expect(room.state.currentGameIndex).toBe(1);
    expect(orch.simulateBotGameOutcome(room, 'A', 'loss')).toBeNull();

    // Advance to Game 3 (Decider) -> Sim Win -> Clinches 2-1
    orch.advanceSeriesGame(room);
    expect(room.state.currentGameIndex).toBe(2);
    expect(orch.simulateBotGameOutcome(room, 'A', 'win')).toBeNull();
    const go3 = events.filter((e) => e.event === 'game_over').pop()!.payload;
    expect(go3.seriesWinner).toBe('A');
    expect(go3.seriesScores).toEqual({ A: 2, B: 1 });
    expect(go3.seriesProgress.history).toHaveLength(3);

    orch.cleanup(room.state.roomId);
  });

  it('MatchOrchestrator allows 1x reroll_pool before Ban 1 and blocks a second reroll', () => {
    const events: { playerId: string; event: string; payload: any }[] = [];
    const orch = new MatchOrchestrator((playerId, event, payload) => {
      events.push({ playerId, event, payload });
    });
    const rm = new RoomManager();
    const room = rm.createRandomRoom(
      { playerId: 'pA2', name: 'Guest_A2' },
      { playerId: 'bot-2', name: 'AtlasBot' },
      true,
      undefined,
      'bo3'
    );

    orch.startDraft(room);
    const initialDraft = events.filter((e) => e.event === 'draft_update').pop()!.payload;
    expect(initialDraft.rerolled).toBe(false);

    orch.handleDraftControl(room, 'A', 'reroll_pool');
    const afterFirstReroll = events.filter((e) => e.event === 'draft_update').pop()!.payload;
    expect(afterFirstReroll.rerolled).toBe(true);
    expect(afterFirstReroll.pool).toHaveLength(7);

    // Second reroll attempt should be ignored
    const countBefore = events.length;
    orch.handleDraftControl(room, 'A', 'reroll_pool');
    expect(events.length).toBe(countBefore);

    orch.cleanup(room.state.roomId);
  });
});
