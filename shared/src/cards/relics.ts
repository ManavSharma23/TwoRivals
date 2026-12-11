import { RelicCard } from '../types.js';

const RAW_RELICS: Omit<RelicCard, 'imageUrl'>[] = [
  { id: 'zeus_bolt', name: "Zeus's Bolt", description: '+12 to called trait', shortTag: '+12 Trait' },
  { id: 'mjolnir', name: 'Mjolnir', description: '+12 to called trait', shortTag: '+12 Trait' },
  { id: 'shiva_trishula', name: "Shiva's Trishula", description: '+12 to called trait', shortTag: '+12 Trait' },
  {
    id: 'ruyi_staff',
    name: 'Ruyi Staff',
    description: '+10 to called trait (+14 if Warrior)',
    shortTag: '+10/+14',
  },
  {
    id: 'amrit_kalash',
    name: 'Amrit Kalash',
    description: '+8 to called trait & 2x points won this round',
    shortTag: '+8 & 2x Pts',
  },
  {
    id: 'aegis_shield',
    name: 'Aegis Shield',
    description: "Cancels opponent's Relic & +6 to called trait",
    shortTag: 'Cancel & +6',
  },
  {
    id: 'anubis_scales',
    name: "Anubis's Scales",
    description: "Cancels opponent's +8 Class Advantage & +6 to called trait",
    shortTag: 'No Class +6',
  },
  {
    id: 'gungnir_spear',
    name: 'Gungnir Spear',
    description: 'Grants automatic +8 Class Advantage this round',
    shortTag: 'Auto +8 Class',
  },
  {
    id: 'loki_trick',
    name: "Loki's Trick",
    description: 'Flips called trait to a different random trait after lock-in',
    shortTag: 'Flip Trait',
  },
  {
    id: 'pandora_box',
    name: "Pandora's Box",
    description: 'Swaps base called-trait values between both Deities before bonuses',
    shortTag: 'Swap Base',
  },
  {
    id: 'isis_ankh',
    name: "Isis's Ankh",
    description: 'If you lose this round, turns the loss into a Tie',
    shortTag: 'Loss -> Tie',
  },
  {
    id: 'sudarshana_chakra',
    name: 'Sudarshana Chakra',
    description: "Subtracts -12 from opponent's called trait",
    shortTag: '-12 Opp',
  },
  {
    id: 'horus_eye',
    name: "Horus's Eye",
    description: "+8 to called trait & reveals 1 random card in opponent's hand",
    shortTag: '+8 & Reveal',
  },
  {
    id: 'kusanagi_blade',
    name: 'Kusanagi Blade',
    description: '+10 to called trait & you win ties this round',
    shortTag: '+10 & Win Tie',
  },
];

export const RELIC_CARDS: RelicCard[] = RAW_RELICS.map((r) => ({
  ...r,
  imageUrl: `/cards/relics/${r.id}.webp`,
}));
