export const ALL_GAME_IDS = [
  'gods_trump_clash',
  'chess',
  'tic_tac_toe',
  'connect_4',
  'matching_fruit',
  'rps',
  'dots_and_boxes',
  'mini_battleship',
  'greed_dice',
  'wordle_race',
] as const;

export type GameId = (typeof ALL_GAME_IDS)[number];

export const GAME_METADATA: Record<GameId, { name: string; shortDesc: string }> = {
  gods_trump_clash: { name: 'Clash of Pantheons', shortDesc: 'Mythic Deities, 14 Relics & Class Wheel' },
  chess: { name: 'Chess (2+1)', shortDesc: '2-minute blitz with 1s increment' },
  tic_tac_toe: { name: 'Tic-Tac-Toe', shortDesc: '3x3 with instant draw replay' },
  connect_4: { name: 'Connect 4', shortDesc: '7x6 gravity disc drop' },
  matching_fruit: { name: 'Matching Fruit', shortDesc: '4x4 memory grid' },
  rps: { name: 'Rock Paper Scissors', shortDesc: 'First to 3 simultaneous lock-in' },
  dots_and_boxes: { name: 'Dots & Boxes', shortDesc: '4x4 dots, bonus turn on box close' },
  mini_battleship: { name: 'Mini Battleship', shortDesc: '6x6 grid, 3 ships' },
  greed_dice: { name: 'Greed Dice', shortDesc: 'First to 50, roll or bank' },
  wordle_race: { name: 'Wordle Race', shortDesc: '5-letter word race' },
};

export type MatchFormat = 'bo1' | 'bo3' | 'bo5';
export type PlayerRole = 'A' | 'B';
export type ReactionId = 'gg' | 'nice' | 'close' | 'wow' | 'rematch';

export interface DraftStep {
  action: 'ban' | 'pick';
  actor: PlayerRole;
  gameId?: GameId;
}

export interface DraftState {
  phase: 'format_vote' | 'veto' | 'complete';
  format?: MatchFormat;
  pool: GameId[];
  steps: DraftStep[];
  currentStepIndex: number;
  turnActor: PlayerRole | null;
  deadlineMs: number;
  paused?: boolean;
  rerolled?: boolean;
  selectedGames: GameId[];
  votes: Partial<Record<PlayerRole, MatchFormat>>;
}

export interface SeriesGameRecord {
  gameIndex: number;
  gameId: GameId;
  pickedBy: PlayerRole | 'decider';
  winner?: PlayerRole | 'draw';
}

export interface SeriesProgress {
  isDraftSeries: boolean;
  format: MatchFormat;
  neededWins: number;
  currentGameIndex: number;
  selectedGames: GameId[];
  pickedBy: (PlayerRole | 'decider')[];
  bannedGames: { gameId: GameId; actor: PlayerRole }[];
  history: SeriesGameRecord[];
  scores: SeriesScores;
}

export interface SeriesScores {
  A: number;
  B: number;
}

export interface PlayerCountry {
  countryCode: string;
  countryName: string;
  countryFlag: string;
}

export interface RoomState {
  roomId: string;
  roomCode?: string;
  mode: 'random' | 'friend';
  isBot: boolean;
  players: {
    A: { playerId: string; name: string; connected: boolean; country?: PlayerCountry };
    B: { playerId: string; name: string; connected: boolean; country?: PlayerCountry };
  };
  seriesScores: SeriesScores;
  sessionScores?: SeriesScores;
  currentGameIndex: number;
}

export interface MoveResult<TState> {
  state: TState;
  valid: boolean;
  error?: string;
  winner?: PlayerRole | 'draw' | null;
  summary?: unknown;
  nextTurn?: PlayerRole | 'both' | null;
  /** Optional delay in ms before server should trigger a follow-up (e.g. mismatch flip back) */
  scheduleMs?: number;
}

export interface GameEngine<TState = unknown, TMove = unknown, TPublic = unknown> {
  id: GameId;
  init(seed?: number): TState;
  validateAndApplyMove(state: TState, player: PlayerRole, move: TMove, nowMs: number): MoveResult<TState>;
  maskStateForPlayer(state: TState, player: PlayerRole): TPublic;
  onTimeout?(state: TState, player: PlayerRole, nowMs: number): MoveResult<TState>;
  onScheduledTick?(state: TState, nowMs: number): MoveResult<TState>;
  getTurnDeadlineMs?(state: TState, nowMs: number): number;
  getCurrentTurn(state: TState): PlayerRole | 'both' | null;
}

// Gods Trump Clash types
export type GodClass = 'cosmic' | 'mystic' | 'villain' | 'warrior' | 'beast' | 'elemental';
export type GodTrait = 'atk' | 'def' | 'int' | 'pwr';

export interface GodCard {
  id: string;
  name: string;
  godClass: GodClass;
  mythology: string;
  atk: number;
  def: number;
  int: number;
  pwr: number;
  /** Public URL of the card portrait (360x480 webp). Client falls back to an SVG crest if it fails to load. */
  imageUrl: string;
}

export type RelicId =
  | 'zeus_bolt'
  | 'mjolnir'
  | 'shiva_trishula'
  | 'ruyi_staff'
  | 'amrit_kalash'
  | 'aegis_shield'
  | 'anubis_scales'
  | 'gungnir_spear'
  | 'loki_trick'
  | 'pandora_box'
  | 'isis_ankh'
  | 'sudarshana_chakra'
  | 'horus_eye'
  | 'kusanagi_blade';

export interface RelicCard {
  id: RelicId;
  name: string;
  description: string;
  shortTag: string;
  /** Public URL of the relic artwork (360x480 webp). Client falls back to an SVG glyph if it fails to load. */
  imageUrl: string;
}

export interface RoundResolution {
  round: number;
  trait: GodTrait;
  originalTrait?: GodTrait;
  cards: { A: GodCard; B: GodCard };
  relics?: { A?: RelicId; B?: RelicId };
  baseStats?: { A: number; B: number };
  classBonus?: { A: number; B: number };
  relicBonus?: { A: number; B: number };
  relicBlocked?: { A?: boolean; B?: boolean };
  finals: { A: number; B: number };
  winner: PlayerRole | 'draw';
  tieBreakNote?: string;
  pointsAwarded: number;
  potBefore?: number;
  potAfter?: number;
  margin: number;
  isDomination: boolean;
}

export type GodsWinReason = 'clinched' | 'end_of_deck' | 'sudden_death';

export interface GodsTrumpPublicState {
  round: number;
  suddenDeath: boolean;
  suddenDeathRound?: number;
  trait: GodTrait;
  pot: number;
  scores: { A: number; B: number };
  myHand: GodCard[];
  myDeckCount: number;
  myRelics: RelicId[];
  oppHandCount: number;
  oppDeckCount: number;
  oppRelicCount: number;
  myLocked: boolean;
  oppLocked: boolean;
  revealedOppCard: GodCard | null;
  lastResolution: RoundResolution | null;
  roundLog?: RoundResolution[];
  winner: PlayerRole | 'draw' | null;
  winReason?: GodsWinReason;
  pendingTraitChooser: PlayerRole | null;
  dominationMargin?: number;
}

export type GodsTrumpMove =
  | {
      cardId: string;
      relicId?: RelicId;
    }
  | {
      action: 'choose_trait';
      trait: GodTrait;
    };

// Greed Dice round chaos rules
export type GreedChaosRuleId =
  | 'ones_out'
  | 'odds_out'
  | 'evens_out'
  | 'bottom_half'
  | 'top_half'
  | 'lucky_number'
  | 'double_trouble'
  | 'hot_streak';

export interface GreedChaosRule {
  id: GreedChaosRuleId;
  /** Chosen bust number (1-6) when id === 'lucky_number' */
  luckyNumber?: number;
}
