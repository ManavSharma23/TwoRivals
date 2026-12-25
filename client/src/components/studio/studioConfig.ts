import { GameId, RelicId } from '@tworivals/shared';

export type StudioItemId =
  | 'motion_curves'
  | 'accordion_spiral'
  | 'carousel_exploded'
  | 'dither_particle_ascii'
  | 'game_chess'
  | 'game_wordle'
  | 'game_connect4'
  | 'game_battleship'
  | 'game_dots_boxes'
  | 'game_greed_dice'
  | 'game_matching_fruit'
  | 'game_rps'
  | 'game_ttt'
  | 'game_clash'
  | 'draft_ban_slash'
  | 'nav_choreography'
  | 'swipe_fan_out'
  | 'social_country_banners'
  | 'sound_board'
  | 'asset_audit';

export type ViewportPreset = 'desktop1440' | 'laptop1280' | 'mobile390' | 'compact360';
export type SpeedPreset = 0.5 | 1 | 1.5;

export interface StudioControlsState {
  revealHoldMs: number;
  relicHoldMs: number;
  springStiffness: number;
  springDamping: number;
  cardFallSpeed: number;
  outcome: 'win' | 'loss' | 'tie';
  potCount: 0 | 1 | 2 | 3;
  classAdv: boolean;
  seriesMode: 'standalone' | 'draft';
  selectedRelicId: RelicId;
  showdownStage: 0 | 1 | 2 | 3 | 4;
  bannerState: 'connecting' | 'waking' | 'reconnecting';
  disconnectMode: 'rematch' | 'forfeit';
}

export const DEFAULT_CONTROLS: StudioControlsState = {
  revealHoldMs: 2400,
  relicHoldMs: 2800,
  springStiffness: 320,
  springDamping: 26,
  cardFallSpeed: 1,
  outcome: 'win',
  potCount: 1,
  classAdv: true,
  seriesMode: 'standalone',
  selectedRelicId: 'zeus_bolt',
  showdownStage: 0,
  bannerState: 'connecting',
  disconnectMode: 'forfeit',
};

export interface StudioNavItem {
  id: StudioItemId;
  num: number;
  title: string;
  subtitle: string;
  gameId?: GameId;
  checklist: string[];
}

export interface StudioNavGroup {
  groupLabel: string;
  items: StudioNavItem[];
}

export const STUDIO_GROUPS: StudioNavGroup[] = [
  {
    groupLabel: '01 · MOTION ENGINE & 20 ANIMATIONS',
    items: [
      {
        id: 'motion_curves',
        num: 1,
        title: 'Springs, Dark Swipe & Split',
        subtitle: 'Live CARD_SPRING / Easing curves, circular Dark-Mode Swipe & Before/After hero comparator',
        checklist: ['Live Spring Sliders', 'Dark-Mode Swipe', 'Before/After Split', 'Speed Scaling'],
      },
      {
        id: 'accordion_spiral',
        num: 2,
        title: '10-Game Accordion & Spiral',
        subtitle: 'Expandable 10-game Image Accordion with custom artwork & orbital Spiral Gallery',
        checklist: ['Image Accordion', 'Spiral Gallery', '10 Game Artworks', 'GPU Transform Only'],
      },
      {
        id: 'carousel_exploded',
        num: 3,
        title: '3D Carousel, Parallax & Exploded',
        subtitle: '3D Perspective Carousel, pointer 3D Parallax Tilt, Venom CTA, TextDecode & Exploded View',
        checklist: ['Carousel Depth', '3D Parallax Tilt', 'Venom Button', 'Exploded 5-Layer'],
      },
      {
        id: 'dither_particle_ascii',
        num: 4,
        title: 'Dither Canvas, Particles & ASCII',
        subtitle: 'Click-to-detonate Dither Explosion, Canvas Particle Portrait & multi-mode ASCII Radar',
        checklist: ['Dither Explosion', 'Particle Portrait', 'ASCII Radar', '60fps Canvas'],
      },
    ],
  },
  {
    groupLabel: '02 · ALL 10 GAMES MOTION',
    items: [
      {
        id: 'game_chess',
        num: 5,
        title: 'Blitz Chess (2+1)',
        subtitle: 'Drag-lift glide, SVG Checkmate Draw, check pulse, SVG captured tray & ply scrubber',
        gameId: 'chess',
        checklist: ['Drag-Lift Glide', 'Checkmate SVG Draw', 'Move Scrubber (←/→)', 'Captured Tray'],
      },
      {
        id: 'game_wordle',
        num: 6,
        title: 'Wordle Race',
        subtitle: 'TextDecode resolve, staggered 3D rotateX tile flips, key pop & color-only AtlasBot radar',
        gameId: 'wordle_race',
        checklist: ['3D RotateX Flip', 'TextDecode Header', 'Color-Only Radar', 'Keyboard Pop'],
      },
      {
        id: 'game_connect4',
        num: 7,
        title: 'Connect 4',
        subtitle: 'Gravity disc bounce, SVG win-line sweep, Threat Hints & Odometer disc telemetry',
        gameId: 'connect_4',
        checklist: ['Gravity Bounce', 'SVG Win Line Draw', 'Odometer Counter', '60fps GPU Drop'],
      },
      {
        id: 'game_battleship',
        num: 8,
        title: 'Mini Battleship',
        subtitle: 'SVG Liquid Distortion enemy waters, drag-lift ship placement, Sonar & dither sink burst',
        gameId: 'mini_battleship',
        checklist: ['Liquid Distortion', 'Drag-Lift Ships', 'Sonar Overlay', 'Dither Sink Burst'],
      },
      {
        id: 'game_dots_boxes',
        num: 9,
        title: 'Dots & Boxes',
        subtitle: 'Edge snap preview, SVG 4th-side box claim draw, chain bonus turn & odometer score',
        gameId: 'dots_and_boxes',
        checklist: ['SVG Stroke Claim', 'Odometer Score', 'Bonus Turn Cue', 'Chain Delay'],
      },
      {
        id: 'game_greed_dice',
        num: 10,
        title: 'Greed Dice',
        subtitle: 'Dice tumble physics, rolling Odometer pot, 50-pt race bar & Bust danger feedback',
        gameId: 'greed_dice',
        checklist: ['Odometer Turn Pot', '50-Pt Race Progress', 'Dice Tumble Spring', 'Bust Risk Visual'],
      },
      {
        id: 'game_matching_fruit',
        num: 11,
        title: 'Matching Fruit',
        subtitle: '3D card flip spring, 1s Peek power-up, dither pair burst & pair counter progress',
        gameId: 'matching_fruit',
        checklist: ['3D Flip Spring', 'Dither Match Burst', 'Pair Progress Bar', 'Peek Flash'],
      },
      {
        id: 'game_rps',
        num: 12,
        title: 'Rock Paper Scissors',
        subtitle: 'Single-fire revealKey 3-2-1 countdown tester preventing duplicate reveal loops',
        gameId: 'rps',
        checklist: ['Single-Fire Key', '3-2-1 Clash Pop', 'Bo1/Bo3/Bo5 Progress', 'Zero Overlap'],
      },
      {
        id: 'game_ttt',
        num: 13,
        title: 'Tic-Tac-Toe',
        subtitle: 'Stroke-by-stroke X/O SVG draw, win line sweep & Fading Marks vanish warning',
        gameId: 'tic_tac_toe',
        checklist: ['SVG Stroke Draw', 'Win Line Sweep', 'Fading Mark Pulse', '1-9 Hotkey Grid'],
      },
      {
        id: 'game_clash',
        num: 14,
        title: 'Clash of Pantheons',
        subtitle: 'Showdown math surge, Relic VFX, 6-Class +8 wheel & Active Relic Inspector sync',
        gameId: 'gods_trump_clash',
        checklist: ['3D Parallax Cards', '6-Class Wheel Intact', 'Odometer Math Surge', 'Synced Relic Select'],
      },
    ],
  },
  {
    groupLabel: '03 · DRAFT, NAV, SOCIAL & AUDIO QA',
    items: [
      {
        id: 'draft_ban_slash',
        num: 15,
        title: 'Veto Ban Slash & 14 Shards',
        subtitle: 'Decelerating bot scan -> corner target lock -> diagonal laser slash + 14-shard shatter',
        checklist: ['Bot Scan Decelerate', 'Corner Brackets', '14-Shard Burst', 'Micro-Shake'],
      },
      {
        id: 'nav_choreography',
        num: 16,
        title: 'App Navigation Choreography',
        subtitle: 'Shrink-on-scroll, Collapsing Title, Floating Pill, Grows-into-Menu, Hold Shortcut & ⌘K Search',
        checklist: ['Floating Pill', 'Hold 400ms Shortcut', 'Grows Into Menu', 'Search at Bottom ⌘K'],
      },
      {
        id: 'swipe_fan_out',
        num: 17,
        title: 'Swipe Actions, Collapse & Fan-Out',
        subtitle: 'Tinder Ban/Accept swipe card, Delete Collapse exit animation & overlapping Avatar Fan-Out',
        checklist: ['Swipe Ban/Accept', 'Delete Collapse', 'Avatar Fan-Out', 'Touch Drag Safe'],
      },
      {
        id: 'social_country_banners',
        num: 18,
        title: 'Emotes, Country VS & Banners',
        subtitle: 'Floating Emote bubbles, Country VS 🇮🇳/🇺🇸 badges, Rematch/Forfeit & Wake-Up Banners',
        checklist: ['GPU Float Emotes', 'Country Privacy', 'Rematch / Forfeit', 'Cold-Start Banners'],
      },
      {
        id: 'sound_board',
        num: 19,
        title: '16-Pad Web Audio SFX Lab',
        subtitle: 'Interactive Web Audio synthesizer triggers across sound, soundEngine & draftAudio',
        checklist: ['16 Web Audio SFX', 'Animated Waveform', 'Mute Sync', 'Zero Audio Files'],
      },
      {
        id: 'asset_audit',
        num: 20,
        title: '68-Asset WebP Integrity QA',
        subtitle: 'Live Image() probe verifying all 54 Deities & 14 Relics (/cards/*.webp) load cleanly',
        checklist: ['54 Deity Portraits', '14 Relic Cards', 'Live Load Progress', 'Failure Path Guard'],
      },
    ],
  },
];

export const ALL_STUDIO_ITEMS: StudioNavItem[] = STUDIO_GROUPS.flatMap((g) => g.items);

export function getStudioItem(id: StudioItemId): StudioNavItem {
  return ALL_STUDIO_ITEMS.find((item) => item.id === id) ?? ALL_STUDIO_ITEMS[0];
}
