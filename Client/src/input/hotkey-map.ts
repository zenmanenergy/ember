// Which letter does what, in the spirit of Empire Earth: letters stand for
// names (B for the Barracks, E for the House, T for the Tower) instead of a
// fixed grid of keys. Research buttons take the first free letter of their name.
//
// The same letter can mean different things for different selections (S is
// the Stockpile for villagers and the Spear Fighter at a Warrior Camp), but
// never two things on one panel. The panel shows each button's letter.

/** Letters that always do the same thing, whatever is selected. Panel buttons never use them. */
export const GLOBAL_LETTERS = new Set(['H', 'P']);

/** Villagers: build. Ctrl + the same letter selects (and cycles through) your buildings of that kind. */
export const BUILD_KEYS: Readonly<Record<string, string>> = {
  settlement: 'N',
  hearth: 'C', // EE: Capitol / Town Center
  hut: 'E', // EE: House
  stockpile: 'S',
  garden: 'G',
  farm: 'M',
  granary: 'R',
  warrior_camp: 'B', // EE: Barracks
  hunter_lodge: 'A', // EE: Archery Range
  shrine: 'Y', // EE: Temple (Ctrl + Y)
  watchtower: 'T', // EE: Tower
  palisade: 'W', // EE: Wall
  stone_wall: 'Q',
  gate: 'D', // a door
  stable: 'L',
  healing_house: 'O', // EE: Hospital
  university: 'U',
  fortress: 'F',
  siege_workshop: 'X', // EE: Siege Factory
  dock: 'K',
  tank_factory: 'V',
  airport: 'J',
  aa_gun: 'Z',
  tower_of_babylon: 'B',
  temple_of_zeus: 'Z',
  library_of_alexandria: 'L',
  pharos_lighthouse: 'R',
  coliseum: 'C',
  ishtar_gates: 'I',
};

/** Buildings: train. */
export const TRAIN_KEYS: Readonly<Record<string, string>> = {
  villager: 'C', // EE: Citizen
  war_dog: 'D',
  chieftain: 'W',
  king: 'W',
  general: 'S',
  marshal: 'S',
  club_fighter: 'C',
  mace_fighter: 'C',
  short_sword: 'C',
  long_sword: 'C',
  barbarian: 'B',
  raider: 'V',
  spear_fighter: 'S',
  phalanx: 'S',
  pikeman: 'S',
  brute: 'T',
  rock_thrower: 'R',
  slinger: 'L',
  bowman: 'L',
  composite_bow: 'L',
  long_bow: 'L',
  javelin_thrower: 'J',
  pilum_thrower: 'J',
  crossbowman: 'X',
  chariot_archer: 'A',
  cavalry_archer: 'A',
  elephant_archer: 'E',
  priest: 'R',
  prophet: 'O',
  horseman: 'M', // H and P are taken by global keys
  cataphract: 'M',
  persian_cavalry: 'Z',
  lancer: 'L',
  knight: 'L',
  war_elephant: 'E',
  ram: 'R',
  heavy_ram: 'R',
  stone_thrower: 'T',
  catapult: 'T',
  trebuchet: 'T',
  ballista: 'B',
  siege_tower: 'S',
  heavy_siege_tower: 'S',
  fishing_boat: 'F',
  fishing_boat_2: 'F',
  transport: 'T',
  transport_2: 'T',
  transport_3: 'T',
  war_raft: 'W',
  frigate: 'R',
  frigate_2: 'R',
  frigate_3: 'R',
  galley: 'G',
  galley_2: 'G',
  galley_3: 'G',
  battleship: 'B',
  battleship_2: 'B',
  battleship_3: 'B',
  // Renaissance to World War I
  conqueror: 'W',
  war_hero: 'W',
  grand_marshal: 'S',
  field_general: 'S',
  halberdier: 'S',
  arquebus: 'Q',
  musketeer: 'Q',
  grenadier: 'Q',
  doughboy: 'Q',
  partisan: 'A',
  hand_cannoneer: 'N',
  trench_mortar: 'N',
  elite_guard: 'G',
  sharpshooter: 'S',
  sniper: 'S',
  machine_gun: 'M',
  grenade_launcher: 'R',
  royal_cuirassier: 'M',
  imperial_cuirassier: 'M',
  carabineer: 'Z',
  dragoon: 'Z',
  basilisk: 'T',
  serpentine: 'T',
  howitzer: 'T',
  culverin: 'B',
  bronze_cannon: 'B',
  bombard: 'O',
  artillery: 'O',
  at_gun: 'A',
  light_tank: 'L',
  heavy_tank: 'V',
  flak_halftrack: 'F',
  fighter: 'F',
  fighter_bomber: 'G',
  bomber: 'B',
  frigate_4: 'R',
  frigate_5: 'R',
  frigate_6: 'R',
  frigate_7: 'R',
  galley_4: 'G',
  galley_5: 'G',
  galley_6: 'G',
  battleship_4: 'B',
  battleship_5: 'B',
  battleship_6: 'B',
  battleship_7: 'B',
  submarine: 'N',
  aa_cruiser: 'A',
};

/** Loaded transports: put everyone ashore. */
export const UNLOAD_KEY = 'U';

/** Hero abilities. */
export const ABILITY_KEYS: Readonly<Record<string, string>> = {
  lightning: 'L',
  warcry: 'R',
  convert: 'V',
  shield_wall: 'W',
  plague: 'L',
  rally: 'R',
  battle_cry: 'B',
};

/** Town buildings: upgrade (Settlement to Town Center, Town Center to Capitol). */
export const UPGRADE_KEY = 'U';
/** Panels with more buttons than fit: the next page. */
export const MORE_KEY = 'M';

/** Town Center and Capitol: advance to the next era. */
export const ADVANCE_KEY = 'N';

/**
 * Hands out letters for one panel: the preferred letter if it's free,
 * otherwise the first free letter of the name, otherwise any free letter.
 */
export class KeyAssigner {
  private readonly used = new Set(GLOBAL_LETTERS);

  take(preferred: string | undefined, name: string): string {
    const candidates = [preferred ?? '', ...name.toUpperCase().replace(/[^A-Z]/g, ''), ...'ABCDEFGIJKLMNOQRSTUVWXYZ'];
    for (const letter of candidates) {
      if (letter && !this.used.has(letter)) {
        this.used.add(letter);
        return letter;
      }
    }
    return '';
  }
}

/** The letter of a key event ('KeyB' is B), or '' for anything that isn't a letter key. */
export function letterOf(event: KeyboardEvent): string {
  return /^Key[A-Z]$/.test(event.code) ? event.code.slice(3) : '';
}
