import { GAME_METADATA, GameId } from '@tworivals/shared';

export interface GameVisualTheme {
  id: GameId;
  name: string;
  tagline: string;
  category: 'strategy' | 'word_cards' | 'arcade';
  modeBadge: string;
  hex: string;
  accentText: string;
  accentBg: string;
  accentBorder: string;
  glowRgba: string;
}

export const GAME_ORDER: GameId[] = [
  'chess',
  'wordle_race',
  'connect_4',
  'mini_battleship',
  'dots_and_boxes',
  'greed_dice',
  'matching_fruit',
  'rps',
  'tic_tac_toe',
  'gods_trump_clash',
];

export const GAME_THEMES: Record<GameId, GameVisualTheme> = {
  chess: {
    id: 'chess',
    name: 'Blitz Chess',
    tagline: '2+1 blitz clock · 0x88 engine & move scrubber',
    category: 'strategy',
    modeBadge: 'Blitz 2+1',
    hex: '#32E6C5',
    accentText: 'text-[#32E6C5]',
    accentBg: 'bg-[#102320]',
    accentBorder: 'border-[#32E6C5]/40',
    glowRgba: 'rgba(50, 230, 197, 0.28)',
  },
  wordle_race: {
    id: 'wordle_race',
    name: 'Wordle Race',
    tagline: 'Head-to-head 5-letter sprint with live color radar',
    category: 'word_cards',
    modeBadge: 'Speed Word',
    hex: '#4ADE80',
    accentText: 'text-[#4ADE80]',
    accentBg: 'bg-[#102518]',
    accentBorder: 'border-[#4ADE80]/40',
    glowRgba: 'rgba(74, 222, 128, 0.28)',
  },
  connect_4: {
    id: 'connect_4',
    name: 'Connect 4',
    tagline: '7×6 gravity disc drop · Classic & Pop-Out modes',
    category: 'strategy',
    modeBadge: '7×6 Drop',
    hex: '#38BDF8',
    accentText: 'text-[#38BDF8]',
    accentBg: 'bg-[#0F202B]',
    accentBorder: 'border-[#38BDF8]/40',
    glowRgba: 'rgba(56, 189, 248, 0.28)',
  },
  mini_battleship: {
    id: 'mini_battleship',
    name: 'Mini Battleship',
    tagline: 'Deploy 3 ships & strike with Sonar + Salvo sweeps',
    category: 'strategy',
    modeBadge: '6×6 Naval',
    hex: '#22D3EE',
    accentText: 'text-[#22D3EE]',
    accentBg: 'bg-[#0E2228]',
    accentBorder: 'border-[#22D3EE]/40',
    glowRgba: 'rgba(34, 211, 238, 0.28)',
  },
  dots_and_boxes: {
    id: 'dots_and_boxes',
    name: 'Dots & Boxes',
    tagline: 'Close boxes to score chains & steal bonus turns',
    category: 'strategy',
    modeBadge: 'Grid Chain',
    hex: '#C084FC',
    accentText: 'text-[#C084FC]',
    accentBg: 'bg-[#1C1427]',
    accentBorder: 'border-[#C084FC]/40',
    glowRgba: 'rgba(192, 132, 252, 0.28)',
  },
  greed_dice: {
    id: 'greed_dice',
    name: 'Greed Dice',
    tagline: 'Push your luck to 50 pts before the bust die hits',
    category: 'arcade',
    modeBadge: 'First to 50',
    hex: '#F97316',
    accentText: 'text-[#F97316]',
    accentBg: 'bg-[#26160C]',
    accentBorder: 'border-[#F97316]/40',
    glowRgba: 'rgba(249, 115, 22, 0.28)',
  },
  matching_fruit: {
    id: 'matching_fruit',
    name: 'Matching Fruit',
    tagline: 'Memorize pairs with 1s Peek & chain bonus turns',
    category: 'arcade',
    modeBadge: 'Memory Grid',
    hex: '#FB7185',
    accentText: 'text-[#FB7185]',
    accentBg: 'bg-[#281319]',
    accentBorder: 'border-[#FB7185]/40',
    glowRgba: 'rgba(251, 113, 133, 0.28)',
  },
  rps: {
    id: 'rps',
    name: 'Rock Paper Scissors',
    tagline: 'Simultaneous lock-in Bo1 / Bo3 / Bo5 showdown',
    category: 'arcade',
    modeBadge: 'First to 3',
    hex: '#FACC15',
    accentText: 'text-[#FACC15]',
    accentBg: 'bg-[#26200D]',
    accentBorder: 'border-[#FACC15]/40',
    glowRgba: 'rgba(250, 204, 21, 0.26)',
  },
  tic_tac_toe: {
    id: 'tic_tac_toe',
    name: 'Tic-Tac-Toe',
    tagline: 'Classic 3×3 or Fading Marks with 1–9 key speed',
    category: 'arcade',
    modeBadge: '3×3 Fast',
    hex: '#2DD4BF',
    accentText: 'text-[#2DD4BF]',
    accentBg: 'bg-[#0F2321]',
    accentBorder: 'border-[#2DD4BF]/40',
    glowRgba: 'rgba(45, 212, 191, 0.28)',
  },
  gods_trump_clash: {
    id: 'gods_trump_clash',
    name: GAME_METADATA.gods_trump_clash.name,
    tagline: '54 Deities, 14 single-use Relics & 6-Class Wheel',
    category: 'word_cards',
    modeBadge: 'Card Duel',
    hex: '#E8A838',
    accentText: 'text-[#E8A838]',
    accentBg: 'bg-[#241C0E]',
    accentBorder: 'border-[#E8A838]/40',
    glowRgba: 'rgba(232, 168, 56, 0.28)',
  },
};
