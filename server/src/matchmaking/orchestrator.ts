import {
  DraftState,
  GameId,
  MatchFormat,
  PlayerRole,
  SeriesGameRecord,
  SeriesProgress,
} from '@tworivals/shared';
import { ManagedRoom } from './rooms.js';
import {
  applyDraftAction,
  autoVeto,
  createDraftState,
  drawGamePool,
  finalizeFormatVote,
  submitFormatVote,
  VETO_STEP_MS,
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
  seriesHistory: SeriesGameRecord[];
  awaitingNextSeriesGame?: boolean;
  replayCurrentSlotOnNext?: boolean;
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
      const rt: ActiveMatchRuntime = { draft, turnDeadlineMs: 0, seriesHistory: [] };
      this.runtimes.set(room.state.roomId, rt);
      this.startNextGame(room, rt);
      return;
    }

    const useDirectFormat = Boolean(room.format);
    const firstActor: PlayerRole = room.state.isBot ? 'A' : room.matchCount % 2 === 1 ? 'B' : 'A';
    const draft = createDraftState(
      useDirectFormat ? 'friend' : room.state.mode,
      room.format,
      Date.now(),
      firstActor
    );
    const rt: ActiveMatchRuntime = { draft, turnDeadlineMs: 0, seriesHistory: [] };
    this.runtimes.set(room.state.roomId, rt);
    this.broadcastDraft(room, rt);
    this.scheduleDraftStep(room, rt);
  }

  private buildSeriesProgress(room: ManagedRoom, rt: ActiveMatchRuntime): SeriesProgress {
    const selectedGames = rt.draft.selectedGames;
    const total = Math.max(1, selectedGames.length);
    const pickedBy: (PlayerRole | 'decider')[] = [];
    const pickSteps = rt.draft.steps.filter((s) => s.action === 'pick' && s.gameId);
    for (let i = 0; i < selectedGames.length; i++) {
      if (i < pickSteps.length) {
        pickedBy.push(pickSteps[i].actor);
      } else {
        pickedBy.push('decider');
      }
    }
    const bannedGames = rt.draft.steps
      .filter((s) => s.action === 'ban' && s.gameId)
      .map((s) => ({ gameId: s.gameId!, actor: s.actor }));

    return {
      isDraftSeries: !room.fixedGameId,
      format: rt.draft.format ?? room.format ?? 'bo1',
      neededWins: Math.floor(total / 2) + 1,
      currentGameIndex: room.state.currentGameIndex,
      selectedGames,
      pickedBy,
      bannedGames,
      history: rt.seriesHistory,
      scores: { ...room.state.seriesScores },
    };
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
      paused: Boolean(rt.draft.paused),
      rerolled: Boolean(rt.draft.rerolled),
      selectedGames: rt.draft.selectedGames,
      votes: rt.draft.votes,
    };
    this.emitToPlayer(players.A.playerId, 'draft_update', payload);
    if (!room.state.isBot && players.B.playerId) {
      this.emitToPlayer(players.B.playerId, 'draft_update', payload);
    }
  }

  private scheduleDraftStep(room: ManagedRoom, rt: ActiveMatchRuntime): void {
    if (rt.draftTimer) {
      clearTimeout(rt.draftTimer);
      rt.draftTimer = undefined;
    }

    if (rt.draft.paused) return;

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
      if (rt.draft.paused) return;
      if (room.state.isBot && rt.draft.turnActor === 'B') {
        rt.draftTimer = setTimeout(() => {
          const pick = pickBotDraftGame(rt.draft);
          if (pick) {
            rt.draft = applyDraftAction(rt.draft, 'B', pick).draft;
            this.broadcastDraft(room, rt);
            this.scheduleDraftStep(room, rt);
          }
        }, 700);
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
      // For Bot Draft Battle, let the user inspect the roadmap and press "Start Series"
      if (room.state.isBot) return;
      rt.draftTimer = setTimeout(() => {
        this.startNextGame(room, rt);
      }, 1500);
    }
  }

  handleDraftControl(
    room: ManagedRoom,
    role: PlayerRole,
    action: 'toggle_pause' | 'auto_finish' | 'start_series' | 'reroll_pool'
  ): void {
    const rt = this.runtimes.get(room.state.roomId);
    if (!rt) return;

    if (action === 'reroll_pool') {
      if (
        !room.state.isBot ||
        rt.draft.phase !== 'veto' ||
        rt.draft.currentStepIndex !== 0 ||
        rt.draft.rerolled ||
        role !== 'A'
      ) {
        return;
      }
      rt.draft = {
        ...rt.draft,
        pool: drawGamePool(),
        rerolled: true,
        deadlineMs: Date.now() + VETO_STEP_MS,
      };
      this.broadcastDraft(room, rt);
      this.scheduleDraftStep(room, rt);
      return;
    }

    if (action === 'toggle_pause') {
      if (rt.draft.phase === 'complete') return;
      const nextPaused = !rt.draft.paused;
      rt.draft = {
        ...rt.draft,
        paused: nextPaused,
        deadlineMs: nextPaused ? rt.draft.deadlineMs : Date.now() + VETO_STEP_MS,
      };
      this.broadcastDraft(room, rt);
      this.scheduleDraftStep(room, rt);
      return;
    }

    if (action === 'auto_finish') {
      if (rt.draftTimer) {
        clearTimeout(rt.draftTimer);
        rt.draftTimer = undefined;
      }
      if (rt.draft.phase === 'format_vote') {
        rt.draft = finalizeFormatVote(rt.draft);
      }
      let guard = 0;
      while (rt.draft.phase === 'veto' && guard < 10) {
        const nextGame =
          rt.draft.turnActor === 'B' && room.state.isBot
            ? pickBotDraftGame(rt.draft)
            : undefined;
        rt.draft = nextGame
          ? applyDraftAction(rt.draft, 'B', nextGame).draft
          : autoVeto(rt.draft);
        guard++;
      }
      rt.draft = { ...rt.draft, paused: false };
      this.broadcastDraft(room, rt);
      return;
    }

    if (action === 'start_series' && rt.draft.phase === 'complete' && !rt.activeGameId) {
      this.startNextGame(room, rt);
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
        paused: Boolean(rt.draft.paused),
        rerolled: Boolean(rt.draft.rerolled),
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
      seriesProgress: this.buildSeriesProgress(room, rt),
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
      if (!started) return nowMs + 120_000;
      const turn: PlayerRole = state?.turn === 'B' ? 'B' : 'A';
      const elapsed = state?.lastMoveAtMs ? Math.max(0, nowMs - state.lastMoveAtMs) : 0;
      const rem = Math.max(0, (state?.clocksMs?.[turn] ?? 120_000) - elapsed);
      return nowMs + Math.max(1_000, rem);
    }
    if (gameId === 'rps') return nowMs + 40_000;
    if (gameId === 'mini_battleship') return nowMs + (state?.phase === 'place' ? 18_000 : 18_000);
    if (gameId === 'connect_4') return nowMs + (state?.turnTimerSec === 10 ? 11_000 : 45_000);
    if (gameId === 'greed_dice') return nowMs + 40_000;
    if (gameId === 'gods_trump_clash') {
      if (state?.pendingTraitChooser) {
        // Generous window to accommodate showdown + Demolition banner + trait decision
        return nowMs + 42_000;
      }
      return nowMs + (state?.round === 1 && !state?.lastResolution ? 50_000 : 48_000);
    }
    return nowMs + 30_000;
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

    // Respect Chess Move-1 ("clocks start after Move 1") and Connect 4 "Timer Off" in Bot matches
    if (room.state.isBot) {
      if (rt.activeGameId === 'chess' && (rt.gameState?.moves?.length ?? 0) === 0 && turn === 'A') {
        return;
      }
      if (rt.activeGameId === 'connect_4' && !rt.gameState?.turnTimerSec && turn === 'A') {
        return;
      }
    }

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
      if (state?.pendingTraitChooser === player) {
        const traits = ['atk', 'def', 'int', 'pwr'] as const;
        return {
          action: 'choose_trait',
          trait: traits[Math.floor(Math.random() * traits.length)],
        };
      }
      const hand = state?.hands?.[player] ?? [];
      if (hand.length === 0) return null;
      const trait = (state?.trait as 'atk' | 'def' | 'int' | 'pwr') ?? 'pwr';
      const bestCard = [...hand].sort((a: any, b: any) => (b[trait] ?? 0) - (a[trait] ?? 0))[0];
      return { cardId: bestCard.id };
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
    if (gameId === 'connect_4') {
      return pickBotMove('connect_4', state, player);
    }
    return pickBotMove(gameId, state, player);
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

    if (rt.botTimer) {
      clearTimeout(rt.botTimer);
      rt.botTimer = undefined;
    }
    if (rt.gameTimer) {
      clearTimeout(rt.gameTimer);
      rt.gameTimer = undefined;
    }
    if (rt.scheduledTimer) {
      clearTimeout(rt.scheduledTimer);
      rt.scheduledTimer = undefined;
    }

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

    const { players, seriesScores, sessionScores } = room.state;
    const seriesProgress = this.buildSeriesProgress(room, rt);
    this.emitToPlayer(players.A.playerId, 'game_start', {
      gameId,
      gameIndex: idx,
      seriesScores,
      sessionScores: sessionScores ?? { A: 0, B: 0 },
      seriesProgress,
      publicState: engine.maskStateForPlayer(rt.gameState, 'A'),
      deadlineMs: rt.turnDeadlineMs,
    });
    if (!room.state.isBot && players.B.playerId) {
      this.emitToPlayer(players.B.playerId, 'game_start', {
        gameId,
        gameIndex: idx,
        seriesScores,
        sessionScores: sessionScores ?? { A: 0, B: 0 },
        seriesProgress,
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
            ((action === 'restart' && rt.gameState?.winner === 'draw') || action === 'pop_out')) ||
          (rt.activeGameId === 'chess' &&
            (action === 'resign' || action === 'offer_draw' || action === 'accept_draw' || action === 'timeout')) ||
          (rt.activeGameId === 'wordle_race' &&
            (action === 'round_timeout' || action === 'timeout' || action === 'hint' || action === 'start_clock')) ||
          (rt.activeGameId === 'matching_fruit' && action === 'peek') ||
          (rt.activeGameId === 'greed_dice' && (action === 'roll' || action === 'bank')) ||
          (rt.activeGameId === 'mini_battleship' &&
            (action === 'place' || action === 'fire' || action === 'sonar' || action === 'salvo'));
        if (!allowedVsHuman) {
          return 'BOT_MATCH_ONLY';
        }
      }
    }

    const res = engine.validateAndApplyMove(rt.gameState, role, move, Date.now());
    if (!res.valid) return res.error ?? 'INVALID_MOVE';

    if (rt.scheduledTimer) {
      clearTimeout(rt.scheduledTimer);
      rt.scheduledTimer = undefined;
    }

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
      if (rt.activeGameId === 'chess') {
        const botClock = rt.gameState?.clocksMs?.B ?? 120_000;
        delayMs =
          botClock < 8_000
            ? 140
            : botClock < 20_000
              ? 240
              : 400 + Math.floor(Math.random() * 250);
      } else if (rt.activeGameId === 'gods_trump_clash' && rt.gameState?.pendingTraitChooser === 'B') {
        delayMs = 3200;
      } else if (rt.activeGameId === 'dots_and_boxes') {
        delayMs = 650;
      } else if (rt.activeGameId === 'wordle_race') {
        const diff = rt.gameState?.difficulty ?? 'medium';
        const botGuessesCount = rt.gameState?.guesses?.B?.length ?? 0;
        if (botGuessesCount === 0) {
          delayMs = 2_500 + Math.floor(Math.random() * 1_500); // 2.5s - 4.0s prompt opener
        } else {
          delayMs =
            diff === 'hard'
              ? 2_500 + Math.floor(Math.random() * 2_000) // 2.5s - 4.5s
              : diff === 'easy'
                ? 6_000 + Math.floor(Math.random() * 3_000) // 6.0s - 9.0s
                : 4_000 + Math.floor(Math.random() * 2_500); // 4.0s - 6.5s
        }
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

    if (seriesWinner) {
      if (!room.state.sessionScores) room.state.sessionScores = { A: 0, B: 0 };
      room.state.sessionScores[seriesWinner] += 1;
    }

    const progressBeforePush = this.buildSeriesProgress(room, rt);
    const currentIdx = room.state.currentGameIndex;
    const pickedBy = progressBeforePush.pickedBy[currentIdx] ?? 'decider';

    if (winner !== 'draw') {
      rt.seriesHistory.push({
        gameIndex: currentIdx,
        gameId: rt.activeGameId!,
        pickedBy,
        winner,
      });
    }

    const seriesProgress = this.buildSeriesProgress(room, rt);
    const payload = {
      gameId: rt.activeGameId!,
      winner,
      seriesScores: room.state.seriesScores,
      sessionScores: room.state.sessionScores ?? { A: 0, B: 0 },
      seriesWinner,
      seriesProgress,
      summary,
    };

    this.emitToPlayer(room.state.players.A.playerId, 'game_over', payload);
    if (!room.state.isBot && room.state.players.B.playerId) {
      this.emitToPlayer(room.state.players.B.playerId, 'game_over', payload);
    }

    if (!seriesWinner && !room.fixedGameId) {
      rt.awaitingNextSeriesGame = true;
      rt.replayCurrentSlotOnNext = winner === 'draw' || currentIdx + 1 >= totalGames;
      if (!room.state.isBot) {
        rt.nextGameTimer = setTimeout(() => {
          rt.nextGameTimer = undefined;
          this.advanceSeriesGame(room);
        }, 7000);
      }
    }
  }

  advanceSeriesGame(room: ManagedRoom): void {
    const rt = this.runtimes.get(room.state.roomId);
    if (!rt || !rt.awaitingNextSeriesGame) return;
    if (rt.nextGameTimer) {
      clearTimeout(rt.nextGameTimer);
      rt.nextGameTimer = undefined;
    }
    const replaySame = Boolean(rt.replayCurrentSlotOnNext);
    rt.awaitingNextSeriesGame = false;
    rt.replayCurrentSlotOnNext = false;
    if (!replaySame && room.state.currentGameIndex + 1 < rt.draft.selectedGames.length) {
      room.state.currentGameIndex += 1;
    }
    this.startNextGame(room, rt);
  }

  simulateBotGameOutcome(
    room: ManagedRoom,
    role: PlayerRole,
    outcome: 'win' | 'loss' | 'draw'
  ): string | null {
    if (!room.state.isBot) return 'BOT_MATCH_ONLY';
    const rt = this.runtimes.get(room.state.roomId);
    if (!rt || !rt.activeGameId || !rt.gameState) return 'NO_ACTIVE_GAME';
    if (rt.gameState.winner) return 'GAME_OVER';

    if (rt.botTimer) {
      clearTimeout(rt.botTimer);
      rt.botTimer = undefined;
    }
    if (rt.gameTimer) {
      clearTimeout(rt.gameTimer);
      rt.gameTimer = undefined;
    }
    if (rt.scheduledTimer) {
      clearTimeout(rt.scheduledTimer);
      rt.scheduledTimer = undefined;
    }

    const opp: PlayerRole = role === 'A' ? 'B' : 'A';
    const simWinner: PlayerRole | 'draw' =
      outcome === 'win' ? role : outcome === 'loss' ? opp : 'draw';

    rt.gameState = {
      ...rt.gameState,
      winner: simWinner,
      winReason: outcome === 'draw' ? 'Simulated Draw' : 'Simulated Result',
    };
    this.broadcastState(room, rt);
    this.handleGameOver(room, rt, simWinner, { simulated: true });
    return null;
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
