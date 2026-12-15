import { RelicCard } from '../types.js';

const RAW_RELICS: Omit<RelicCard, 'imageUrl'>[] = [
  { id: 'zeus_bolt', name: 'Thunderbolt of Zeus', description: '+12 to called trait this round', shortTag: '+12 Trait' },
  { id: 'mjolnir', name: 'Storm Hammer of Asgard', description: '+12 to called trait this round', shortTag: '+12 Trait' },
  { id: 'shiva_trishula', name: 'Trishula of Shiva', description: '+12 to called trait this round', shortTag: '+12 Trait' },
  {
    id: 'ruyi_staff',
    name: 'Ruyi Jingu Bang',
    description: '+10 to called trait (+14 if Warrior)',
    shortTag: '+10/+14',
  },
  {
    id: 'amrit_kalash',
    name: 'Amrit Kalash',
    description: '+8 to trait & 2x points won this round',
    shortTag: '+8 & 2x Pts',
  },
  {
    id: 'aegis_shield',
    name: 'Aegis Shield',
    description: 'Blocks enemy Relic & +6 to called trait',
    shortTag: 'Block & +6',
  },
  {
    id: 'anubis_scales',
    name: 'Scales of Anubis',
    description: 'Cancels enemy +8 Class Boost & +6',
    shortTag: 'No Class +6',
  },
  {
    id: 'gungnir_spear',
    name: 'Gungnir',
    description: 'Automatic +8 Class Boost this round',
    shortTag: 'Auto +8 Class',
  },
  {
    id: 'loki_trick',
    name: "Trickster's Mask",
    description: 'Flips called trait randomly after lock-in',
    shortTag: 'Flip Trait',
  },
  {
    id: 'pandora_box',
    name: "Pandora's Box",
    description: 'Swaps base called-trait stats between cards',
    shortTag: 'Swap Base',
  },
  {
    id: 'isis_ankh',
    name: 'Ankh of Isis',
    description: 'Turns a round loss into a Tie (Pot)',
    shortTag: 'Loss -> Tie',
  },
  {
    id: 'sudarshana_chakra',
    name: 'Sudarshana Chakra',
    description: "-12 to opponent's called trait",
    shortTag: '-12 Opp',
  },
  {
    id: 'horus_eye',
    name: 'Eye of Horus',
    description: '+8 to trait & reveals 1 enemy card next round',
    shortTag: '+8 & Reveal',
  },
  {
    id: 'kusanagi_blade',
    name: 'Kusanagi Blade',
    description: '+10 to called trait & wins ties',
    shortTag: '+10 & Win Tie',
  },
];

export const RELIC_CARDS: RelicCard[] = RAW_RELICS.map((r) => ({
  ...r,
  imageUrl: `/cards/${r.id.replace(/_/g, '-')}.webp`,
}));
