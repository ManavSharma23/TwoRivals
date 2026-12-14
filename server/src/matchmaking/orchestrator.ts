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
import { greedDiceEngine } from '../games/greedDice.js';
import { connect4Engine } from '../games/connect4.js';
import { dotsAndBoxesEngine } from '../games/dotsAndBoxes.js';
import { ticTacToeEngine } from '../games/ticTacToe.js';
import { chessEngine } from '../games/chess.js';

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
      votes: rt.draft.votes,
    };
    this.emitToPlayer(players.A.playerId, 'draft_update', payload);
    if (!room.state.isBot && players.B.playerId) {
      this.emitToPlayer(players.B.playerId, 'draft_update', payload);
    }
  }

  private scheduleDraftStep(room: ManagedRoom, rt: ActiveMatchRuntime): void {
    if (rt.draftTimer) clearTimeout(rt.draftTimer);

    if (rt.draft.phase === 'format_vote') {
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
        }, 750);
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
      rt.draftTimer = setTimeout(() => {
        this.startNextGame(room, rt);
      }, 1500);
    }
  }

  syncPlayerState(room: ManagedRoom, role: PlayerRole): void {
    const rt = this.runtimes.get(room.state.roomId);
    if (!rt) return;
    const playerId = room.state.players[role].playerId;
    if (!playerId) return;

    if (rt.draft.phase !== 'complete' || !rt.activeGameId || !rt.gameState) {
      this.emitToPlayer(playerId, 'draft_update', {
        phase: rt.draft.phase,
        format: rt.draft.format,
        pool: rt.draft.pool,
        steps: rt.draft.steps,
        currentStepIndex: rt.draft.currentStepIndex,
        turnActor: rt.draft.turnActor,
        deadlineMs: rt.draft.deadlineMs,
        selectedGames: rt.draft.selectedGames,
        votes: rt.draft.votes,
      });
      return;
    }

    const engine = GAME_REGISTRY[rt.activeGameId];
    this.emitToPlayer(playerId, 'game_start', {
      gameId: rt.activeGameId,
      gameIndex: room.state.currentGameIndex,
      seriesScores: room.state.seriesScores,
      publicState: engine.maskStateForPlayer(rt.gameState, role),
      deadlineMs: rt.turnDeadlineMs,
    });
  }

  handleVoteFormat(room: ManagedRoom, role: PlayerRole, format: MatchFormat): void {
    const rt = this.runtimes.get(room.state.roomId);
    if (!rt || rt.draft.phase !== 'format_vote') return;
    let res = submitFormatVote(rt.draft, role, format);
    if (room.state.isBot && !res.transitioned) {
      // Bot agrees with human's chosen format in Draft vs Bot
      res = submitFormatVote(res.draft, 'B', format);
    }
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

  private computeTurnDeadlineMs(gameId: GameId, state: any, nowMs: number): number {
    if (gameId === 'wordle_race') {
      return typeof state?.matchDeadlineMs === 'number' ? state.matchDeadlineMs : nowMs + 120_000;
    }
    if (gameId === 'chess') {
      const started = (state?.moves?.length ?? 0) > 0;
      if (!started) return nowMs + 30_000;
      const turn: PlayerRole = state?.turn === 'B' ? 'B' : 'A';
      const rem = state?.clocksMs?.[turn] ?? 30_000;
      return nowMs + Math.max(1_000, rem);
    }
    if (gameId === 'rps') return nowMs + 12_000;
    if (gameId === 'mini_battleship') return nowMs + (state?.phase === 'place' ? 16_000 : 18_000);
    if (gameId === 'connect_4') return nowMs + (state?.turnTimerSec === 10 ? 11_000 : 25_000);
    return nowMs + 25_000;
  }

  private scheduleTurnTimer(room: ManagedRoom, rt: ActiveMatchRuntime): void {
    if (rt.gameTimer) {
      clearTimeout(rt.gameTimer);
      rt.gameTimer = undefined;
    }
    if (!rt.activeGameId || !rt.gameState) return;
    const engine = GAME_REGISTRY[rt.activeGameId];
    const turn = engine.getCurrentTurn(rt.gameState);
    if (!turn) return;

    const delayMs = Math.max(500, rt.turnDeadlineMs - Date.now());
    rt.gameTimer = setTimeout(() => {
      rt.gameTimer = undefined;
      this.handleTurnTimeout(room, rt);
    }, delayMs);
  }

  private pickAutoMoveForPlayer(gameId: GameId, state: any, player: PlayerRole): unknown {
    if (gameId === 'chess') return { action: 'timeout' };
    if (gameId === 'wordle_race') return { action: 'timeout' };
    if (gameId === 'rps') {
      const opts = ['rock', 'paper', 'scissors'] as const;
      return { choice: opts[Math.floor(Math.random() * opts.length)] };
    }
    if (gameId === 'gods_trump_clash') {
      const hand = state?.hands?.[player] ?? [];
      if (hand.length === 0) return null;
      return { cardId: hand[0].id };
    }
    if (gameId === 'mini_battleship') {
      if (state?.phase === 'place') {
        return {
          action: 'place',
          ships: [
            { id: 1, cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }] },
            { id: 2, cells: [{ x: 0, y: 2 }, { x: 1, y: 2 }] },
            { id: 3, cells: [{ x: 4, y: 4 }, { x: 4, y: 5 }] },
          ],
        };
      }
      const shots = state?.shots?.[player] ?? [];
      const hitSet = new Set(shots.map((s: any) => `${s.x},${s.y}`));
      for (let y = 0; y < 6; y++) {
        for (let x = 0; x < 6; x++) {
          if (!hitSet.has(`${x},${y}`)) return { action: 'fire', x, y };
        }
      }
      return null;
    }
    if (gameId === 'greed_dice') {
      return (state?.turnPoints ?? 0) > 0 ? { action: 'bank' } : { action: 'roll' };
    }
    return pickBotMove(gameId, state);
  }

  private handleTurnTimeout(room: ManagedRoom, rt: ActiveMatchRuntime): void {
    if (!rt.activeGameId || !rt.gameState) return;
    const gameId = rt.activeGameId;
    const engine = GAME_REGISTRY[gameId];
    const turn = engine.getCurrentTurn(rt.gameState);
    if (!turn) return;

    if (turn === 'both') {
      if (gameId === 'wordle_race') {
        this.handleMove(room, 'A', { action: 'timeout' });
        return;
      }
      const roles: PlayerRole[] = ['A', 'B'];
      for (const r of roles) {
        const alreadyDone =
          gameId === 'mini_battleship'
            ? Boolean(rt.gameState?.ships?.[r])
            : Boolean(rt.gameState?.locked?.[r]);
        if (!alreadyDone && (r === 'A' || !room.state.isBot)) {
          const mv = this.pickAutoMoveForPlayer(gameId, rt.gameState, r);
          if (mv) this.handleMove(room, r, mv);
        }
      }
      return;
    }

    const mv = this.pickAutoMoveForPlayer(gameId, rt.gameState, turn);
    if (mv) {
      this.handleMove(room, turn, mv);
    }
  }

  private startNextGame(room: ManagedRoom, rt: ActiveMatchRuntime): void {
    const idx = room.state.currentGameIndex;
    const gameId = rt.draft.selectedGames[idx];
    if (!gameId) return;

    const engine = GAME_REGISTRY[gameId];
    rt.activeGameId = gameId;
    const starter: PlayerRole = (room.matchCount + idx) % 2 === 1 ? 'B' : 'A';
    let initState = engine.init();
    if (starter === 'B') {
      if (gameId === 'chess') {
        initState = chessEngine.validateAndApplyMove(initState, 'A', { action: 'restart', playerColor: 'b' }, Date.now()).state;
      } else if (gameId === 'connect_4') {
        initState = connect4Engine.validateAndApplyMove(initState, 'A', { action: 'restart', firstPlayer: 'B' }, Date.now()).state;
      } else if (gameId === 'dots_and_boxes') {
        initState = dotsAndBoxesEngine.validateAndApplyMove(initState, 'A', { action: 'restart', firstPlayer: 'B' }, Date.now()).state;
      } else if (gameId === 'tic_tac_toe') {
        initState = ticTacToeEngine.validateAndApplyMove(initState, 'A', { action: 'restart', firstPlayer: 'B' }, Date.now()).state;
      } else if (gameId === 'greed_dice') {
        initState = greedDiceEngine.validateAndApplyMove(initState, 'A', { action: 'restart', firstPlayer: 'B' }, Date.now()).state;
      }
    }
    rt.gameState = initState;
    rt.turnDeadlineMs = this.computeTurnDeadlineMs(gameId, rt.gameState, Date.now());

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

    this.scheduleTurnTimer(room, rt);
    this.maybeTriggerBotMove(room, rt);
  }

  handleMove(room: ManagedRoom, role: PlayerRole, move: unknown): string | null {
    const rt = this.runtimes.get(room.state.roomId);
    if (!rt || !rt.activeGameId) return 'NO_ACTIVE_GAME';

    const engine = GAME_REGISTRY[rt.activeGameId];

    // Connect 4, Chess, Matching Fruit, Wordle Race, Dots & Boxes, TicTacToe, GreedDice, Battleship, RPS table controls
    if (
      (rt.activeGameId === 'connect_4' ||
        rt.activeGameId === 'chess' ||
        rt.activeGameId === 'matching_fruit' ||
        rt.activeGameId === 'wordle_race' ||
        rt.activeGameId === 'dots_and_boxes' ||
        rt.activeGameId === 'tic_tac_toe' ||
        rt.activeGameId === 'greed_dice' ||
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
            (action === 'resign' || action === 'offer_draw' || action === 'accept_draw' || action === 'timeout')) ||
          (rt.activeGameId === 'wordle_race' && (action === 'round_timeout' || action === 'timeout')) ||
          (rt.activeGameId === 'matching_fruit' && action === 'peek') ||
          (rt.activeGameId === 'mini_battleship' && (action === 'place' || action === 'fire' || action === 'sonar'));
        if (!allowedVsHuman) {
          return 'BOT_MATCH_ONLY';
        }
      }
    }

    const res = engine.validateAndApplyMove(rt.gameState, role, move, Date.now());
    if (!res.valid) return res.error ?? 'INVALID_MOVE';

    rt.gameState = res.state;
    rt.turnDeadlineMs = this.computeTurnDeadlineMs(rt.activeGameId, rt.gameState, Date.now());
    this.broadcastState(room, rt);

    if (res.scheduleMs && engine.onScheduledTick) {
      if (rt.botTimer) {
        clearTimeout(rt.botTimer);
        rt.botTimer = undefined;
      }
      if (rt.gameTimer) {
        clearTimeout(rt.gameTimer);
        rt.gameTimer = undefined;
      }
      if (rt.scheduledTimer) clearTimeout(rt.scheduledTimer);
      rt.scheduledTimer = setTimeout(() => {
        const tickRes = engine.onScheduledTick!(rt.gameState, Date.now());
        rt.gameState = tickRes.state;
        rt.turnDeadlineMs = this.computeTurnDeadlineMs(rt.activeGameId!, rt.gameState, Date.now());
        this.broadcastState(room, rt);
        this.scheduleTurnTimer(room, rt);
        this.maybeTriggerBotMove(room, rt);
      }, res.scheduleMs);
      return null;
    }

    if (res.winner) {
      if (rt.botTimer) {
        clearTimeout(rt.botTimer);
        rt.botTimer = undefined;
      }
      if (rt.gameTimer) {
        clearTimeout(rt.gameTimer);
        rt.gameTimer = undefined;
      }
      this.handleGameOver(room, rt, res.winner, res.summary);
      return null;
    }

    this.scheduleTurnTimer(room, rt);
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
