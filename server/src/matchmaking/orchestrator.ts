import {
  DraftState,
  GameId,
  MatchFormat,
  PlayerRole,
} from '@tworivals/shared';
import { ManagedRoom } from './rooms.js';
import {
  applyDraftAction,
  autoVeto,
  createDraftState,
  finalizeFormatVote,
  submitFormatVote,
} from './draft.js';
import { GAME_REGISTRY } from '../games/registry.js';
import { pickBotDraftGame, pickBotMove } from './bot.js';

export interface ActiveMatchRuntime {
  draft: DraftState;
  draftTimer?: ReturnType<typeof setTimeout>;
  activeGameId?: GameId;
  gameState?: any;
  gameTimer?: ReturnType<typeof setTimeout>;
  scheduledTimer?: ReturnType<typeof setTimeout>;
  nextGameTimer?: ReturnType<typeof setTimeout>;
  botTimer?: ReturnType<typeof setTimeout>;
  turnDeadlineMs: number;
}

export class MatchOrchestrator {
  private readonly runtimes = new Map<string, ActiveMatchRuntime>();

  constructor(
    private readonly emitToPlayer: (playerId: string, event: string, payload: unknown) => void
  ) {}

  startDraft(room: ManagedRoom): void {
    if (room.fixedGameId) {
      const draft: DraftState = {
        phase: 'complete',
        format: 'bo1',
        pool: [room.fixedGameId],
        steps: [],
        currentStepIndex: 0,
        turnActor: null,
        deadlineMs: Date.now(),
        selectedGames: [room.fixedGameId],
        votes: {},
      };
      const rt: ActiveMatchRuntime = { draft, turnDeadlineMs: 0 };
      this.runtimes.set(room.state.roomId, rt);
      this.startNextGame(room, rt);
      return;
    }

    const draft = createDraftState(room.state.mode, room.format);
    const rt: ActiveMatchRuntime = { draft, turnDeadlineMs: 0 };
    this.runtimes.set(room.state.roomId, rt);
    this.broadcastDraft(room, rt);
    this.scheduleDraftStep(room, rt);
  }

  private broadcastDraft(room: ManagedRoom, rt: ActiveMatchRuntime): void {
    const { players } = room.state;
    const payload = {
      phase: rt.draft.phase,
      format: rt.draft.format,
      pool: rt.draft.pool,
      steps: rt.draft.steps,
      currentStepIndex: rt.draft.currentStepIndex,
      turnActor: rt.draft.turnActor,
      deadlineMs: rt.draft.deadlineMs,
      selectedGames: rt.draft.selectedGames,
    };
    this.emitToPlayer(players.A.playerId, 'draft_update', payload);
    if (!room.state.isBot && players.B.playerId) {
      this.emitToPlayer(players.B.playerId, 'draft_update', payload);
    }
  }

  private scheduleDraftStep(room: ManagedRoom, rt: ActiveMatchRuntime): void {
    if (rt.draftTimer) clearTimeout(rt.draftTimer);

    if (rt.draft.phase === 'format_vote') {
      if (room.state.isBot) {
        const res = submitFormatVote(rt.draft, 'B', 'bo3');
        rt.draft = res.draft;
      }
      const delay = Math.max(200, rt.draft.deadlineMs - Date.now());
      rt.draftTimer = setTimeout(() => {
        rt.draft = finalizeFormatVote(rt.draft);
        this.broadcastDraft(room, rt);
        this.scheduleDraftStep(room, rt);
      }, delay);
      return;
    }

    if (rt.draft.phase === 'veto') {
      if (room.state.isBot && rt.draft.turnActor === 'B') {
        rt.draftTimer = setTimeout(() => {
          const pick = pickBotDraftGame(rt.draft);
          if (pick) {
            rt.draft = applyDraftAction(rt.draft, 'B', pick).draft;
            this.broadcastDraft(room, rt);
            this.scheduleDraftStep(room, rt);
          }
        }, 600);
        return;
      }

      const delay = Math.max(200, rt.draft.deadlineMs - Date.now());
      rt.draftTimer = setTimeout(() => {
        rt.draft = autoVeto(rt.draft);
        this.broadcastDraft(room, rt);
        this.scheduleDraftStep(room, rt);
      }, delay);
      return;
    }

    if (rt.draft.phase === 'complete') {
      this.startNextGame(room, rt);
    }
  }

  handleVoteFormat(room: ManagedRoom, role: PlayerRole, format: MatchFormat): void {
    const rt = this.runtimes.get(room.state.roomId);
    if (!rt || rt.draft.phase !== 'format_vote') return;
    const res = submitFormatVote(rt.draft, role, format);
    rt.draft = res.draft;
    this.broadcastDraft(room, rt);
    if (res.transitioned) {
      this.scheduleDraftStep(room, rt);
    }
  }

  handleDraftAction(room: ManagedRoom, role: PlayerRole, gameId: GameId): string | null {
    const rt = this.runtimes.get(room.state.roomId);
    if (!rt) return 'NO_ACTIVE_DRAFT';
    const res = applyDraftAction(rt.draft, role, gameId);
    if (!res.valid) return res.error ?? 'INVALID_DRAFT_ACTION';
    rt.draft = res.draft;
    this.broadcastDraft(room, rt);
    this.scheduleDraftStep(room, rt);
    return null;
  }

  private startNextGame(room: ManagedRoom, rt: ActiveMatchRuntime): void {
    const idx = room.state.currentGameIndex;
    const gameId = rt.draft.selectedGames[idx];
    if (!gameId) return;

    const engine = GAME_REGISTRY[gameId];
    rt.activeGameId = gameId;
    rt.gameState = engine.init();
    rt.turnDeadlineMs = Date.now() + 15_000;

    const { players, seriesScores } = room.state;
    this.emitToPlayer(players.A.playerId, 'game_start', {
      gameId,
      gameIndex: idx,
      seriesScores,
      publicState: engine.maskStateForPlayer(rt.gameState, 'A'),
      deadlineMs: rt.turnDeadlineMs,
    });
    if (!room.state.isBot && players.B.playerId) {
      this.emitToPlayer(players.B.playerId, 'game_start', {
        gameId,
        gameIndex: idx,
        seriesScores,
        publicState: engine.maskStateForPlayer(rt.gameState, 'B'),
        deadlineMs: rt.turnDeadlineMs,
      });
    }

    this.maybeTriggerBotMove(room, rt);
  }

  handleMove(room: ManagedRoom, role: PlayerRole, move: unknown): string | null {
    const rt = this.runtimes.get(room.state.roomId);
    if (!rt || !rt.activeGameId) return 'NO_ACTIVE_GAME';

    const engine = GAME_REGISTRY[rt.activeGameId];

    // Connect 4, Chess, Matching Fruit, Wordle Race, Dots & Boxes, & RPS table controls
    if (
      (rt.activeGameId === 'connect_4' ||
        rt.activeGameId === 'chess' ||
        rt.activeGameId === 'matching_fruit' ||
        rt.activeGameId === 'wordle_race' ||
        rt.activeGameId === 'dots_and_boxes' ||
        rt.activeGameId === 'rps' ||
        rt.activeGameId === 'mini_battleship') &&
      move !== null &&
      typeof move === 'object' &&
      'action' in (move as Record<string, unknown>)
    ) {
      if (rt.nextGameTimer) return 'NEXT_GAME_PENDING';
      const action = (move as { action: unknown }).action;
      if (!room.state.isBot) {
        const allowedVsHuman =
          (rt.activeGameId === 'connect_4' &&
            action === 'restart' &&
            rt.gameState?.winner === 'draw') ||
          (rt.activeGameId === 'chess' &&
            (action === 'resign' || action === 'offer_draw' || action === 'accept_draw')) ||
          (rt.activeGameId === 'wordle_race' && action === 'round_timeout');
        if (!allowedVsHuman) {
          return 'BOT_MATCH_ONLY';
        }
      }
    }

    const res = engine.validateAndApplyMove(rt.gameState, role, move, Date.now());
    if (!res.valid) return res.error ?? 'INVALID_MOVE';

    rt.gameState = res.state;
    rt.turnDeadlineMs = Date.now() + 15_000;
    this.broadcastState(room, rt);

    if (res.scheduleMs && engine.onScheduledTick) {
      if (rt.botTimer) {
        clearTimeout(rt.botTimer);
        rt.botTimer = undefined;
      }
      if (rt.scheduledTimer) clearTimeout(rt.scheduledTimer);
      rt.scheduledTimer = setTimeout(() => {
        const tickRes = engine.onScheduledTick!(rt.gameState, Date.now());
        rt.gameState = tickRes.state;
        this.broadcastState(room, rt);
        this.maybeTriggerBotMove(room, rt);
      }, res.scheduleMs);
      return null;
    }

    if (res.winner) {
      if (rt.botTimer) {
        clearTimeout(rt.botTimer);
        rt.botTimer = undefined;
      }
      this.handleGameOver(room, rt, res.winner, res.summary);
      return null;
    }

    this.maybeTriggerBotMove(room, rt);
    return null;
  }

  private broadcastState(room: ManagedRoom, rt: ActiveMatchRuntime): void {
    if (!rt.activeGameId) return;
    const engine = GAME_REGISTRY[rt.activeGameId];
    const currentTurn = engine.getCurrentTurn(rt.gameState);
    const { players } = room.state;

    this.emitToPlayer(players.A.playerId, 'state_update', {
      gameId: rt.activeGameId,
      publicState: engine.maskStateForPlayer(rt.gameState, 'A'),
      currentTurn,
      deadlineMs: rt.turnDeadlineMs,
    });
    if (!room.state.isBot && players.B.playerId) {
      this.emitToPlayer(players.B.playerId, 'state_update', {
        gameId: rt.activeGameId,
        publicState: engine.maskStateForPlayer(rt.gameState, 'B'),
        currentTurn,
        deadlineMs: rt.turnDeadlineMs,
      });
    }
  }

  private maybeTriggerBotMove(room: ManagedRoom, rt: ActiveMatchRuntime): void {
    if (!room.state.isBot || !rt.activeGameId) return;
    const engine = GAME_REGISTRY[rt.activeGameId];
    const turn = engine.getCurrentTurn(rt.gameState);
    if (turn === 'B' || turn === 'both') {
      // In simultaneous-turn games (e.g. Wordle Race), don't re-schedule if bot timer is already ticking
      if (turn === 'both' && rt.botTimer) return;
      if (rt.botTimer) clearTimeout(rt.botTimer);

      let delayMs = 450;
      if (rt.activeGameId === 'dots_and_boxes') {
        delayMs = 650;
      } else if (rt.activeGameId === 'wordle_race') {
        const diff = rt.gameState?.difficulty ?? 'medium';
        delayMs =
          diff === 'hard'
            ? 8_500 + Math.floor(Math.random() * 2500)
            : diff === 'easy'
            ? 15_500 + Math.floor(Math.random() * 4500)
            : 11_000 + Math.floor(Math.random() * 3000);
      }

      rt.botTimer = setTimeout(() => {
        const currentRt = this.runtimes.get(room.state.roomId);
        if (!currentRt || !currentRt.activeGameId) return;
        currentRt.botTimer = undefined;
        const botMove = pickBotMove(currentRt.activeGameId, currentRt.gameState);
        if (botMove) {
          this.handleMove(room, 'B', botMove);
        }
      }, delayMs);
    }
  }

  private handleGameOver(
    room: ManagedRoom,
    rt: ActiveMatchRuntime,
    winner: PlayerRole | 'draw',
    summary: unknown
  ): void {
    if (winner === 'A') room.state.seriesScores.A += 1;
    if (winner === 'B') room.state.seriesScores.B += 1;

    const totalGames = rt.draft.selectedGames.length;
    const needed = Math.floor(totalGames / 2) + 1;
    let seriesWinner: PlayerRole | null = null;
    if (room.state.seriesScores.A >= needed) seriesWinner = 'A';
    else if (room.state.seriesScores.B >= needed) seriesWinner = 'B';

    const payload = {
      gameId: rt.activeGameId!,
      winner,
      seriesScores: room.state.seriesScores,
      seriesWinner,
      summary,
    };

    this.emitToPlayer(room.state.players.A.playerId, 'game_over', payload);
    if (!room.state.isBot && room.state.players.B.playerId) {
      this.emitToPlayer(room.state.players.B.playerId, 'game_over', payload);
    }

    if (!seriesWinner && room.state.currentGameIndex + 1 < totalGames) {
      room.state.currentGameIndex += 1;
      rt.nextGameTimer = setTimeout(() => {
        rt.nextGameTimer = undefined;
        this.startNextGame(room, rt);
      }, 2600);
    }
  }

  cleanup(roomId: string): void {
    const rt = this.runtimes.get(roomId);
    if (!rt) return;
    if (rt.draftTimer) clearTimeout(rt.draftTimer);
    if (rt.gameTimer) clearTimeout(rt.gameTimer);
    if (rt.scheduledTimer) clearTimeout(rt.scheduledTimer);
    if (rt.nextGameTimer) clearTimeout(rt.nextGameTimer);
    if (rt.botTimer) clearTimeout(rt.botTimer);
    this.runtimes.delete(roomId);
  }
}
