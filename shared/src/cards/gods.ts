import { GodCard, GodClass } from '../types.js';

export const CLASS_ORDER: GodClass[] = [
  'cosmic',
  'mystic',
  'villain',
  'warrior',
  'beast',
  'elemental',
];

export const CLASS_BEATS: Record<GodClass, GodClass> = {
  cosmic: 'mystic',
  mystic: 'villain',
  villain: 'warrior',
  warrior: 'beast',
  beast: 'elemental',
  elemental: 'cosmic',
};

const RAW_GODS: Omit<GodCard, 'imageUrl'>[] = [
  // Cosmic (9) — +8 vs Mystic | Weak: Elemental
  { id: 'zeus', name: 'Zeus', godClass: 'cosmic', mythology: 'Greek', atk: 92, def: 72, int: 88, pwr: 98 },
  { id: 'odin', name: 'Odin', godClass: 'cosmic', mythology: 'Norse', atk: 84, def: 80, int: 98, pwr: 88 },
  { id: 'vishnu', name: 'Vishnu', godClass: 'cosmic', mythology: 'Hindu', atk: 80, def: 94, int: 86, pwr: 90 },
  { id: 'ra', name: 'Ra', godClass: 'cosmic', mythology: 'Egyptian', atk: 90, def: 78, int: 86, pwr: 96 },
  { id: 'amaterasu', name: 'Amaterasu', godClass: 'cosmic', mythology: 'Japanese', atk: 82, def: 88, int: 86, pwr: 94 },
  { id: 'brahma', name: 'Brahma', godClass: 'cosmic', mythology: 'Hindu', atk: 72, def: 84, int: 99, pwr: 95 },
  { id: 'krishna', name: 'Krishna', godClass: 'cosmic', mythology: 'Hindu', atk: 80, def: 78, int: 97, pwr: 95 },
  { id: 'apollo', name: 'Apollo', godClass: 'cosmic', mythology: 'Greek', atk: 88, def: 78, int: 92, pwr: 92 },
  { id: 'poseidon', name: 'Poseidon', godClass: 'cosmic', mythology: 'Greek', atk: 91, def: 84, int: 81, pwr: 94 },

  // Mystic (9) — +8 vs Villain | Weak: Cosmic
  { id: 'shiva', name: 'Shiva', godClass: 'mystic', mythology: 'Hindu', atk: 92, def: 78, int: 73, pwr: 92 },
  { id: 'thoth', name: 'Thoth', godClass: 'mystic', mythology: 'Egyptian', atk: 68, def: 80, int: 98, pwr: 89 },
  { id: 'hecate', name: 'Hecate', godClass: 'mystic', mythology: 'Greek', atk: 80, def: 78, int: 91, pwr: 86 },
  { id: 'anubis', name: 'Anubis', godClass: 'mystic', mythology: 'Egyptian', atk: 78, def: 84, int: 88, pwr: 85 },
  { id: 'osiris', name: 'Osiris', godClass: 'mystic', mythology: 'Egyptian', atk: 74, def: 94, int: 83, pwr: 84 },
  { id: 'isis', name: 'Isis', godClass: 'mystic', mythology: 'Egyptian', atk: 66, def: 88, int: 94, pwr: 87 },
  { id: 'freya', name: 'Freya', godClass: 'mystic', mythology: 'Norse', atk: 84, def: 80, int: 86, pwr: 85 },
  { id: 'ganesha', name: 'Ganesha', godClass: 'mystic', mythology: 'Hindu', atk: 68, def: 88, int: 97, pwr: 82 },
  { id: 'hermes', name: 'Hermes', godClass: 'mystic', mythology: 'Greek', atk: 80, def: 74, int: 94, pwr: 87 },

  // Villain (9) — +8 vs Warrior | Weak: Mystic
  { id: 'typhon', name: 'Typhon', godClass: 'villain', mythology: 'Greek', atk: 94, def: 84, int: 52, pwr: 90 },
  { id: 'cronus', name: 'Cronus', godClass: 'villain', mythology: 'Greek', atk: 86, def: 80, int: 64, pwr: 90 },
  { id: 'apophis', name: 'Apophis', godClass: 'villain', mythology: 'Egyptian', atk: 88, def: 82, int: 62, pwr: 88 },
  { id: 'ymir', name: 'Ymir', godClass: 'villain', mythology: 'Norse', atk: 88, def: 92, int: 54, pwr: 86 },
  { id: 'mahishasura', name: 'Mahishasura', godClass: 'villain', mythology: 'Hindu', atk: 90, def: 82, int: 66, pwr: 82 },
  { id: 'set', name: 'Set', godClass: 'villain', mythology: 'Egyptian', atk: 88, def: 72, int: 76, pwr: 84 },
  { id: 'ravana', name: 'Ravana', godClass: 'villain', mythology: 'Hindu', atk: 82, def: 70, int: 88, pwr: 80 },
  { id: 'medusa', name: 'Medusa', godClass: 'villain', mythology: 'Greek', atk: 84, def: 68, int: 86, pwr: 82 },
  { id: 'izanami', name: 'Izanami', godClass: 'villain', mythology: 'Japanese', atk: 80, def: 74, int: 82, pwr: 84 },

  // Warrior (9) — +8 vs Beast | Weak: Villain
  { id: 'kali', name: 'Kali', godClass: 'warrior', mythology: 'Hindu', atk: 97, def: 58, int: 58, pwr: 92 },
  { id: 'ares', name: 'Ares', godClass: 'warrior', mythology: 'Greek', atk: 95, def: 74, int: 48, pwr: 88 },
  { id: 'achilles', name: 'Achilles', godClass: 'warrior', mythology: 'Greek', atk: 95, def: 69, int: 69, pwr: 72 },
  { id: 'karna', name: 'Karna', godClass: 'warrior', mythology: 'Hindu', atk: 93, def: 81, int: 51, pwr: 80 },
  { id: 'durga', name: 'Durga', godClass: 'warrior', mythology: 'Hindu', atk: 84, def: 82, int: 69, pwr: 70 },
  { id: 'hanuman', name: 'Hanuman', godClass: 'warrior', mythology: 'Hindu', atk: 86, def: 83, int: 64, pwr: 72 },
  { id: 'sun_wukong', name: 'Sun Wukong', godClass: 'warrior', mythology: 'Chinese', atk: 85, def: 72, int: 76, pwr: 72 },
  { id: 'rama', name: 'Rama', godClass: 'warrior', mythology: 'Hindu', atk: 80, def: 75, int: 85, pwr: 65 },
  { id: 'athena', name: 'Athena', godClass: 'warrior', mythology: 'Greek', atk: 65, def: 86, int: 96, pwr: 58 },

  // Beast (9) — +8 vs Elemental | Weak: Warrior
  { id: 'fenrir', name: 'Fenrir', godClass: 'beast', mythology: 'Norse', atk: 90, def: 54, int: 50, pwr: 81 },
  { id: 'jormungandr', name: 'Jormungandr', godClass: 'beast', mythology: 'Norse', atk: 72, def: 88, int: 42, pwr: 73 },
  { id: 'cerberus', name: 'Cerberus', godClass: 'beast', mythology: 'Greek', atk: 80, def: 78, int: 48, pwr: 69 },
  { id: 'hydra', name: 'Hydra', godClass: 'beast', mythology: 'Greek', atk: 78, def: 82, int: 46, pwr: 69 },
  { id: 'shenlong', name: 'Shenlong', godClass: 'beast', mythology: 'Chinese', atk: 78, def: 68, int: 56, pwr: 73 },
  { id: 'garuda', name: 'Garuda', godClass: 'beast', mythology: 'Hindu', atk: 80, def: 60, int: 64, pwr: 71 },
  { id: 'phoenix', name: 'Phoenix', godClass: 'beast', mythology: 'Greek', atk: 70, def: 58, int: 60, pwr: 87 },
  { id: 'sphinx', name: 'Sphinx', godClass: 'beast', mythology: 'Egyptian', atk: 52, def: 68, int: 92, pwr: 63 },
  { id: 'leviathan', name: 'Leviathan', godClass: 'beast', mythology: 'Mesopotamian', atk: 82, def: 84, int: 54, pwr: 76 },

  // Elemental (9) — +8 vs Cosmic | Weak: Beast
  { id: 'agni', name: 'Agni', godClass: 'elemental', mythology: 'Hindu', atk: 84, def: 58, int: 64, pwr: 84 },
  { id: 'ifrit', name: 'Ifrit', godClass: 'elemental', mythology: 'Arabian', atk: 88, def: 60, int: 62, pwr: 80 },
  { id: 'raijin', name: 'Raijin', godClass: 'elemental', mythology: 'Japanese', atk: 86, def: 62, int: 60, pwr: 82 },
  { id: 'indra', name: 'Indra', godClass: 'elemental', mythology: 'Hindu', atk: 80, def: 64, int: 64, pwr: 82 },
  { id: 'susanoo', name: 'Susanoo', godClass: 'elemental', mythology: 'Japanese', atk: 84, def: 66, int: 66, pwr: 74 },
  { id: 'atlas', name: 'Atlas', godClass: 'elemental', mythology: 'Greek', atk: 56, def: 98, int: 56, pwr: 80 },
  { id: 'hephaestus', name: 'Hephaestus', godClass: 'elemental', mythology: 'Greek', atk: 64, def: 82, int: 86, pwr: 58 },
  { id: 'quetzalcoatl', name: 'Quetzalcoatl', godClass: 'elemental', mythology: 'Aztec', atk: 74, def: 70, int: 76, pwr: 70 },
  { id: 'djinn', name: 'Djinn', godClass: 'elemental', mythology: 'Arabian', atk: 64, def: 62, int: 88, pwr: 76 },
];

/** File slug for a card illustration, e.g. `sun_wukong` -> `sun-wukong`. */
export function godSlug(id: string): string {
  return id.replace(/_/g, '-');
}

export const GOD_CARDS: GodCard[] = RAW_GODS.map((g) => ({
  ...g,
  imageUrl: `/cards/${godSlug(g.id)}.webp`,
}));
