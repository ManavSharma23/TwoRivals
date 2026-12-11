import { GodCard } from '../types.js';

const RAW_GODS: Omit<GodCard, 'imageUrl'>[] = [
  // Cosmic (13)
  { id: 'zeus', name: 'Zeus', godClass: 'cosmic', mythology: 'Greek', atk: 92, def: 84, int: 88, pwr: 96 },
  { id: 'odin', name: 'Odin', godClass: 'cosmic', mythology: 'Norse', atk: 88, def: 86, int: 97, pwr: 94 },
  { id: 'vishnu', name: 'Vishnu', godClass: 'cosmic', mythology: 'Hindu', atk: 86, def: 94, int: 96, pwr: 95 },
  { id: 'ra', name: 'Ra', godClass: 'cosmic', mythology: 'Egyptian', atk: 89, def: 82, int: 90, pwr: 93 },
  { id: 'amaterasu', name: 'Amaterasu', godClass: 'cosmic', mythology: 'Japanese', atk: 84, def: 88, int: 91, pwr: 92 },
  { id: 'brahma', name: 'Brahma', godClass: 'cosmic', mythology: 'Hindu', atk: 76, def: 89, int: 98, pwr: 91 },
  { id: 'krishna', name: 'Krishna', godClass: 'cosmic', mythology: 'Hindu', atk: 85, def: 87, int: 99, pwr: 94 },
  { id: 'apollo', name: 'Apollo', godClass: 'cosmic', mythology: 'Greek', atk: 83, def: 78, int: 89, pwr: 85 },
  { id: 'artemis', name: 'Artemis', godClass: 'cosmic', mythology: 'Greek', atk: 87, def: 79, int: 86, pwr: 82 },
  { id: 'cronus', name: 'Cronus', godClass: 'cosmic', mythology: 'Greek', atk: 91, def: 85, int: 84, pwr: 92 },
  { id: 'heimdall', name: 'Heimdall', godClass: 'cosmic', mythology: 'Norse', atk: 80, def: 91, int: 92, pwr: 81 },
  { id: 'surya', name: 'Surya', godClass: 'cosmic', mythology: 'Hindu', atk: 86, def: 83, int: 85, pwr: 90 },
  { id: 'baldur', name: 'Baldur', godClass: 'cosmic', mythology: 'Norse', atk: 79, def: 96, int: 82, pwr: 84 },

  // Elemental (13)
  { id: 'thor', name: 'Thor', godClass: 'elemental', mythology: 'Norse', atk: 95, def: 85, int: 76, pwr: 94 },
  { id: 'poseidon', name: 'Poseidon', godClass: 'elemental', mythology: 'Greek', atk: 90, def: 86, int: 84, pwr: 93 },
  { id: 'surtur', name: 'Surtur', godClass: 'elemental', mythology: 'Norse', atk: 96, def: 82, int: 72, pwr: 95 },
  { id: 'quetzalcoatl', name: 'Quetzalcoatl', godClass: 'elemental', mythology: 'Aztec', atk: 87, def: 84, int: 91, pwr: 89 },
  { id: 'susanoo', name: 'Susanoo', godClass: 'elemental', mythology: 'Japanese', atk: 91, def: 80, int: 78, pwr: 88 },
  { id: 'indra', name: 'Indra', godClass: 'elemental', mythology: 'Hindu', atk: 89, def: 83, int: 84, pwr: 91 },
  { id: 'fenrir', name: 'Fenrir', godClass: 'elemental', mythology: 'Norse', atk: 94, def: 78, int: 70, pwr: 87 },
  { id: 'jormungandr', name: 'Jormungandr', godClass: 'elemental', mythology: 'Norse', atk: 92, def: 90, int: 74, pwr: 91 },
  { id: 'set', name: 'Set', godClass: 'elemental', mythology: 'Egyptian', atk: 88, def: 79, int: 86, pwr: 86 },
  { id: 'agni', name: 'Agni', godClass: 'elemental', mythology: 'Hindu', atk: 86, def: 77, int: 83, pwr: 88 },
  { id: 'atlas', name: 'Atlas', godClass: 'elemental', mythology: 'Greek', atk: 85, def: 97, int: 75, pwr: 89 },
  { id: 'hephaestus', name: 'Hephaestus', godClass: 'elemental', mythology: 'Greek', atk: 82, def: 89, int: 93, pwr: 84 },
  { id: 'sobek', name: 'Sobek', godClass: 'elemental', mythology: 'Egyptian', atk: 87, def: 85, int: 73, pwr: 82 },

  // Warrior (13)
  { id: 'sun_wukong', name: 'Sun Wukong', godClass: 'warrior', mythology: 'Chinese', atk: 96, def: 86, int: 89, pwr: 94 },
  { id: 'durga', name: 'Durga', godClass: 'warrior', mythology: 'Hindu', atk: 94, def: 90, int: 87, pwr: 93 },
  { id: 'kali', name: 'Kali', godClass: 'warrior', mythology: 'Hindu', atk: 98, def: 81, int: 80, pwr: 95 },
  { id: 'ares', name: 'Ares', godClass: 'warrior', mythology: 'Greek', atk: 93, def: 82, int: 74, pwr: 86 },
  { id: 'athena', name: 'Athena', godClass: 'warrior', mythology: 'Greek', atk: 86, def: 91, int: 96, pwr: 87 },
  { id: 'hanuman', name: 'Hanuman', godClass: 'warrior', mythology: 'Hindu', atk: 94, def: 92, int: 88, pwr: 93 },
  { id: 'hercules', name: 'Hercules', godClass: 'warrior', mythology: 'Greek', atk: 95, def: 88, int: 71, pwr: 89 },
  { id: 'rama', name: 'Rama', godClass: 'warrior', mythology: 'Hindu', atk: 90, def: 87, int: 91, pwr: 90 },
  { id: 'gilgamesh', name: 'Gilgamesh', godClass: 'warrior', mythology: 'Mesopotamian', atk: 91, def: 85, int: 83, pwr: 88 },
  { id: 'achilles', name: 'Achilles', godClass: 'warrior', mythology: 'Greek', atk: 94, def: 79, int: 77, pwr: 83 },
  { id: 'guan_yu', name: 'Guan Yu', godClass: 'warrior', mythology: 'Chinese', atk: 90, def: 88, int: 85, pwr: 84 },
  { id: 'tyr', name: 'Tyr', godClass: 'warrior', mythology: 'Norse', atk: 88, def: 89, int: 82, pwr: 83 },
  { id: 'valkyrie', name: 'Valkyrie', godClass: 'warrior', mythology: 'Norse', atk: 87, def: 84, int: 81, pwr: 82 },

  // Mystic (13)
  { id: 'shiva', name: 'Shiva', godClass: 'mystic', mythology: 'Hindu', atk: 95, def: 91, int: 97, pwr: 99 },
  { id: 'hades', name: 'Hades', godClass: 'mystic', mythology: 'Greek', atk: 88, def: 89, int: 92, pwr: 93 },
  { id: 'anubis', name: 'Anubis', godClass: 'mystic', mythology: 'Egyptian', atk: 84, def: 88, int: 93, pwr: 89 },
  { id: 'loki', name: 'Loki', godClass: 'mystic', mythology: 'Norse', atk: 81, def: 77, int: 97, pwr: 88 },
  { id: 'hela', name: 'Hela', godClass: 'mystic', mythology: 'Norse', atk: 90, def: 85, int: 89, pwr: 94 },
  { id: 'osiris', name: 'Osiris', godClass: 'mystic', mythology: 'Egyptian', atk: 82, def: 90, int: 91, pwr: 87 },
  { id: 'isis', name: 'Isis', godClass: 'mystic', mythology: 'Egyptian', atk: 78, def: 86, int: 95, pwr: 90 },
  { id: 'freya', name: 'Freya', godClass: 'mystic', mythology: 'Norse', atk: 83, def: 82, int: 90, pwr: 88 },
  { id: 'ganesha', name: 'Ganesha', godClass: 'mystic', mythology: 'Hindu', atk: 77, def: 93, int: 98, pwr: 89 },
  { id: 'hermes', name: 'Hermes', godClass: 'mystic', mythology: 'Greek', atk: 80, def: 76, int: 92, pwr: 83 },
  { id: 'medusa', name: 'Medusa', godClass: 'mystic', mythology: 'Greek', atk: 85, def: 79, int: 84, pwr: 86 },
  { id: 'aphrodite', name: 'Aphrodite', godClass: 'mystic', mythology: 'Greek', atk: 74, def: 80, int: 89, pwr: 85 },
  { id: 'cupid', name: 'Cupid', godClass: 'mystic', mythology: 'Roman', atk: 76, def: 75, int: 85, pwr: 81 },
];

/** File slug for a god portrait, e.g. `sun_wukong` -> `sun-wukong`. */
export function godSlug(id: string): string {
  return id.replace(/_/g, '-');
}

export const GOD_CARDS: GodCard[] = RAW_GODS.map((g) => ({
  ...g,
  imageUrl: `/cards/gods/${godSlug(g.id)}.webp`,
}));
