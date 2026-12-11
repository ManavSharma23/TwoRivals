import crypto from 'node:crypto';
import {
  ALL_GAME_IDS,
  DraftState,
  DraftStep,
  GameId,
  MatchFormat,
  PlayerRole,
} from '@tworivals/shared';

export const FORMAT_VOTE_MS = 10_000;
export const VETO_STEP_MS = 15_000;

export function drawGamePool(): GameId[] {
  const copy = [...ALL_GAME_IDS];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, 7);
}

export function buildVetoSteps(format: MatchFormat, firstActor: PlayerRole): DraftStep[] {
  const secondActor: PlayerRole = firstActor === 'A' ? 'B' : 'A';
  if (format === 'bo1') {
    return [
      { action: 'ban', actor: firstActor },
      { action: 'ban', actor: secondActor },
      { action: 'ban', actor: firstActor },
      { action: 'ban', actor: secondActor },
      { action: 'ban', actor: firstActor },
      { action: 'ban', actor: secondActor },
    ];
  }
  if (format === 'bo3') {
    return [
      { action: 'ban', actor: firstActor },
      { action: 'ban', actor: secondActor },
      { action: 'pick', actor: firstActor },
      { action: 'pick', actor: secondActor },
      { action: 'ban', actor: firstActor },
      { action: 'ban', actor: secondActor },
    ];
  }
  // bo5
  return [
    { action: 'ban', actor: firstActor },
    { action: 'ban', actor: secondActor },
    { action: 'pick', actor: firstActor },
    { action: 'pick', actor: secondActor },
    { action: 'pick', actor: firstActor },
    { action: 'pick', actor: secondActor },
  ];
}

export function createDraftState(
  mode: 'random' | 'friend',
  friendFormat?: MatchFormat,
  nowMs: number = Date.now(),
  firstActor: PlayerRole = crypto.randomInt(0, 2) === 0 ? 'A' : 'B'
): DraftState {
  const pool = drawGamePool();
  if (mode === 'friend' && friendFormat) {
    const steps = buildVetoSteps(friendFormat, firstActor);
    return {
      phase: 'veto',
      format: friendFormat,
      pool,
      steps,
      currentStepIndex: 0,
      turnActor: steps[0].actor,
      deadlineMs: nowMs + VETO_STEP_MS,
      selectedGames: [],
      votes: {},
    };
  }

  return {
    phase: 'format_vote',
    pool,
    steps: [],
    currentStepIndex: 0,
    turnActor: null,
    deadlineMs: nowMs + FORMAT_VOTE_MS,
    selectedGames: [],
    votes: {},
  };
}

export function submitFormatVote(
  draft: DraftState,
  role: PlayerRole,
  format: MatchFormat,
  nowMs: number = Date.now()
): { draft: DraftState; transitioned: boolean } {
  if (draft.phase !== 'format_vote') {
    return { draft, transitioned: false };
  }
  const votes = { ...draft.votes, [role]: format };
  const updated: DraftState = { ...draft, votes };

  if (votes.A && votes.B) {
    const resolvedFormat: MatchFormat = votes.A === votes.B ? votes.A : 'bo3';
    return {
      draft: startVetoPhase(updated, resolvedFormat, nowMs),
      transitioned: true,
    };
  }
  return { draft: updated, transitioned: false };
}

export function finalizeFormatVote(draft: DraftState, nowMs: number = Date.now()): DraftState {
  if (draft.phase !== 'format_vote') return draft;
  const resolvedFormat: MatchFormat =
    draft.votes.A && draft.votes.B && draft.votes.A === draft.votes.B ? draft.votes.A : 'bo3';
  return startVetoPhase(draft, resolvedFormat, nowMs);
}

function startVetoPhase(draft: DraftState, format: MatchFormat, nowMs: number): DraftState {
  const firstActor: PlayerRole = crypto.randomInt(0, 2) === 0 ? 'A' : 'B';
  const steps = buildVetoSteps(format, firstActor);
  return {
    ...draft,
    phase: 'veto',
    format,
    steps,
    currentStepIndex: 0,
    turnActor: steps[0].actor,
    deadlineMs: nowMs + VETO_STEP_MS,
  };
}

export function getRemainingPool(draft: DraftState): GameId[] {
  const used = new Set(draft.steps.map((s) => s.gameId).filter(Boolean) as GameId[]);
  return draft.pool.filter((g) => !used.has(g));
}

export function applyDraftAction(
  draft: DraftState,
  role: PlayerRole,
  gameId: GameId,
  nowMs: number = Date.now()
): { draft: DraftState; valid: boolean; error?: string } {
  if (draft.phase !== 'veto') {
    return { draft, valid: false, error: 'NOT_IN_VETO_PHASE' };
  }
  if (draft.turnActor !== role) {
    return { draft, valid: false, error: 'NOT_YOUR_TURN' };
  }
  const remaining = getRemainingPool(draft);
  if (!remaining.includes(gameId)) {
    return { draft, valid: false, error: 'GAME_NOT_AVAILABLE' };
  }

  const steps = draft.steps.map((s, idx) =>
    idx === draft.currentStepIndex ? { ...s, gameId } : s
  );
  const nextIndex = draft.currentStepIndex + 1;

  if (nextIndex >= steps.length) {
    const picks = steps.filter((s) => s.action === 'pick' && s.gameId).map((s) => s.gameId!);
    const used = new Set(steps.map((s) => s.gameId).filter(Boolean) as GameId[]);
    const decider = draft.pool.find((g) => !used.has(g))!;
    return {
      draft: {
        ...draft,
        phase: 'complete',
        steps,
        currentStepIndex: nextIndex,
        turnActor: null,
        deadlineMs: 0,
        selectedGames: [...picks, decider],
      },
      valid: true,
    };
  }

  return {
    draft: {
      ...draft,
      steps,
      currentStepIndex: nextIndex,
      turnActor: steps[nextIndex].actor,
      deadlineMs: nowMs + VETO_STEP_MS,
    },
    valid: true,
  };
}

export function autoVeto(draft: DraftState, nowMs: number = Date.now()): DraftState {
  if (draft.phase !== 'veto' || !draft.turnActor) return draft;
  const remaining = getRemainingPool(draft);
  if (remaining.length === 0) return draft;
  const pick = remaining[crypto.randomInt(0, remaining.length)];
  return applyDraftAction(draft, draft.turnActor, pick, nowMs).draft;
}
