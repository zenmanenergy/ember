// What the atlas tool expects to find in art-source/, taken from
// docs/sprite-generation-spec.md. Update both together.

/** Facing directions in the order the game numbers them (0 s ... 7 sw). */
export const DIRECTIONS = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'] as const;
export type DirectionName = (typeof DIRECTIONS)[number];

/** Frames per animation (spec section 4). Anything else found is sliced by its own size. */
export const ANIMATION_FRAMES: Record<string, number> = {
  idle: 4,
  walk: 8,
  attack: 6,
  death: 6,
  chop: 6,
  mine: 6,
  forage: 6,
  build: 6,
  'carry-walk': 8,
  cast: 8,
  carcass: 1,
};

/** Animations that play once instead of looping. */
export const ONE_SHOT = new Set(['death']);

/** Frames per second the client plays each animation at. */
export const ANIMATION_FPS: Record<string, number> = {
  idle: 5,
  walk: 12,
  'carry-walk': 11,
  attack: 10,
  death: 10,
  chop: 9,
  mine: 9,
  forage: 8,
  build: 9,
  cast: 12,
};

/** Units and animals, with their canvas size and the animations the spec asks for. */
export interface CharacterSpec {
  canvas: number;
  team: boolean;
  anims: string[];
}

const BASE = ['idle', 'walk', 'attack', 'death'];

export const CHARACTERS: Record<string, CharacterSpec> = {
  villager: { canvas: 64, team: true, anims: [...BASE, 'chop', 'mine', 'forage', 'build', 'carry-walk'] },
  club_fighter: { canvas: 64, team: true, anims: BASE },
  rock_thrower: { canvas: 64, team: true, anims: BASE },
  spear_fighter: { canvas: 64, team: true, anims: BASE },
  chieftain: { canvas: 72, team: true, anims: [...BASE, 'cast'] },
  slinger: { canvas: 64, team: true, anims: BASE },
  brute: { canvas: 72, team: true, anims: BASE },
  war_dog: { canvas: 64, team: true, anims: BASE },
  // Copper era
  mace_fighter: { canvas: 64, team: true, anims: BASE },
  bowman: { canvas: 64, team: true, anims: BASE },
  horseman: { canvas: 96, team: true, anims: BASE },
  priest: { canvas: 64, team: true, anims: [...BASE, 'cast'] },
  // Bronze era
  phalanx: { canvas: 64, team: true, anims: BASE },
  short_sword: { canvas: 64, team: true, anims: BASE },
  javelin_thrower: { canvas: 64, team: true, anims: BASE },
  lancer: { canvas: 96, team: true, anims: BASE },
  chariot_archer: { canvas: 96, team: true, anims: BASE },
  war_elephant: { canvas: 128, team: true, anims: BASE },
  ram: { canvas: 96, team: true, anims: BASE },
  catapult: { canvas: 96, team: true, anims: BASE },
  stone_thrower: { canvas: 96, team: true, anims: BASE },
  siege_tower: { canvas: 128, team: true, anims: ['idle', 'walk', 'death'] },
  elephant_archer: { canvas: 128, team: true, anims: BASE },
  general: { canvas: 72, team: true, anims: [...BASE, 'cast'] },
  // Dark era
  raider: { canvas: 64, team: true, anims: BASE },
  pilum_thrower: { canvas: 64, team: true, anims: BASE },
  composite_bow: { canvas: 64, team: true, anims: BASE },
  crossbowman: { canvas: 64, team: true, anims: BASE },
  cataphract: { canvas: 96, team: true, anims: BASE },
  prophet: { canvas: 64, team: true, anims: [...BASE, 'cast'] },
  barbarian: { canvas: 64, team: true, anims: BASE },
  persian_cavalry: { canvas: 96, team: true, anims: BASE },
  marshal: { canvas: 72, team: true, anims: [...BASE, 'cast'] },
  // Middle era
  pikeman: { canvas: 64, team: true, anims: BASE },
  long_sword: { canvas: 64, team: true, anims: BASE },
  long_bow: { canvas: 64, team: true, anims: BASE },
  knight: { canvas: 96, team: true, anims: BASE },
  cavalry_archer: { canvas: 96, team: true, anims: BASE },
  heavy_ram: { canvas: 96, team: true, anims: BASE },
  trebuchet: { canvas: 128, team: true, anims: BASE },
  ballista: { canvas: 96, team: true, anims: BASE },
  heavy_siege_tower: { canvas: 128, team: true, anims: ['idle', 'walk', 'death'] },
  king: { canvas: 72, team: true, anims: [...BASE, 'cast'] },
  // Renaissance
  arquebus: { canvas: 64, team: true, anims: BASE },
  royal_cuirassier: { canvas: 96, team: true, anims: BASE },
  carabineer: { canvas: 96, team: true, anims: BASE },
  basilisk: { canvas: 128, team: true, anims: BASE },
  culverin: { canvas: 96, team: true, anims: BASE },
  // Imperial
  halberdier: { canvas: 64, team: true, anims: BASE },
  musketeer: { canvas: 64, team: true, anims: BASE },
  hand_cannoneer: { canvas: 64, team: true, anims: BASE },
  elite_guard: { canvas: 64, team: true, anims: BASE },
  sharpshooter: { canvas: 64, team: true, anims: BASE },
  bombard: { canvas: 128, team: true, anims: BASE },
  conqueror: { canvas: 96, team: true, anims: [...BASE, 'cast'] },
  grand_marshal: { canvas: 96, team: true, anims: [...BASE, 'cast'] },
  // Industrial
  grenadier: { canvas: 64, team: true, anims: BASE },
  partisan: { canvas: 64, team: true, anims: BASE },
  imperial_cuirassier: { canvas: 96, team: true, anims: BASE },
  dragoon: { canvas: 96, team: true, anims: BASE },
  serpentine: { canvas: 128, team: true, anims: BASE },
  bronze_cannon: { canvas: 96, team: true, anims: BASE },
  // World War I
  doughboy: { canvas: 64, team: true, anims: BASE },
  trench_mortar: { canvas: 64, team: true, anims: BASE },
  machine_gun: { canvas: 64, team: true, anims: BASE },
  grenade_launcher: { canvas: 64, team: true, anims: BASE },
  sniper: { canvas: 64, team: true, anims: BASE },
  light_tank: { canvas: 128, team: true, anims: BASE },
  heavy_tank: { canvas: 128, team: true, anims: BASE },
  at_gun: { canvas: 96, team: true, anims: BASE },
  howitzer: { canvas: 128, team: true, anims: BASE },
  artillery: { canvas: 128, team: true, anims: BASE },
  flak_halftrack: { canvas: 96, team: true, anims: BASE },
  war_hero: { canvas: 96, team: true, anims: [...BASE, 'cast'] },
  field_general: { canvas: 96, team: true, anims: [...BASE, 'cast'] },
  // Planes: idle is parked on the Airport, walk is flying.
  fighter: { canvas: 96, team: true, anims: BASE },
  fighter_bomber: { canvas: 96, team: true, anims: BASE },
  bomber: { canvas: 128, team: true, anims: BASE },
  // Ships
  fishing_boat: { canvas: 64, team: true, anims: ['idle', 'walk', 'death', 'forage'] },
  fishing_boat_2: { canvas: 64, team: true, anims: ['idle', 'walk', 'death', 'forage'] },
  transport: { canvas: 96, team: true, anims: ['idle', 'walk', 'death'] },
  transport_2: { canvas: 96, team: true, anims: ['idle', 'walk', 'death'] },
  transport_3: { canvas: 96, team: true, anims: ['idle', 'walk', 'death'] },
  war_raft: { canvas: 96, team: true, anims: BASE },
  galley: { canvas: 96, team: true, anims: BASE },
  galley_2: { canvas: 96, team: true, anims: BASE },
  galley_3: { canvas: 96, team: true, anims: BASE },
  frigate: { canvas: 96, team: true, anims: BASE },
  frigate_2: { canvas: 96, team: true, anims: BASE },
  frigate_3: { canvas: 96, team: true, anims: BASE },
  battleship: { canvas: 96, team: true, anims: BASE },
  battleship_2: { canvas: 96, team: true, anims: BASE },
  battleship_3: { canvas: 96, team: true, anims: BASE },
  frigate_4: { canvas: 96, team: true, anims: BASE },
  frigate_5: { canvas: 96, team: true, anims: BASE },
  frigate_6: { canvas: 96, team: true, anims: BASE },
  frigate_7: { canvas: 128, team: true, anims: BASE },
  galley_4: { canvas: 96, team: true, anims: BASE },
  galley_5: { canvas: 96, team: true, anims: BASE },
  galley_6: { canvas: 96, team: true, anims: BASE },
  battleship_4: { canvas: 128, team: true, anims: BASE },
  battleship_5: { canvas: 128, team: true, anims: BASE },
  battleship_6: { canvas: 128, team: true, anims: BASE },
  battleship_7: { canvas: 128, team: true, anims: BASE },
  submarine: { canvas: 96, team: true, anims: BASE },
  aa_cruiser: { canvas: 128, team: true, anims: BASE },
  deer: { canvas: 64, team: false, anims: ['idle', 'walk', 'death', 'carcass'] },
  boar: { canvas: 64, team: false, anims: [...BASE, 'carcass'] },
  mammoth: { canvas: 128, team: false, anims: [...BASE, 'carcass'] },
  wolf: { canvas: 64, team: false, anims: [...BASE, 'carcass'] },
};

/** Single-direction animations (no _<dir> part in the file name). */
export const UNDIRECTED = new Set(['carcass']);

export const BUILDING_STATES = ['found', 'half', 'done', 'dmg', 'rubble'] as const;

/** Buildings with their footprint in tiles. Canvas is 64 px per footprint tile. */
export const BUILDINGS: Record<string, number> = {
  hearth_e1: 3,
  hut_e1: 2,
  stockpile_e1: 2,
  warrior_camp_e1: 3,
  garden_e1: 2,
  hearth_e2: 3,
  hut_e2: 2,
  stockpile_e2: 2,
  warrior_camp_e2: 3,
  garden_e2: 2,
  hunter_lodge: 3,
  shrine: 2,
  watchtower: 2,
  palisade_post: 1,
  palisade_ne: 1,
  palisade_nw: 1,
  stone_wall_post: 1,
  stone_wall_ne: 1,
  stone_wall_nw: 1,
  gate_ne: 1,
  gate_nw: 1,
  stable: 3,
  healing_house: 2,
  siege_workshop: 3,
  dock: 3,
  settlement: 3,
  capitol: 3,
  granary: 3,
  farm: 2,
  university: 3,
  fortress: 3,
  tower_of_babylon: 4,
  temple_of_zeus: 4,
  library_of_alexandria: 4,
  pharos_lighthouse: 4,
  coliseum: 4,
  ishtar_gates: 4,
  tank_factory: 3,
  airport: 4,
  aa_gun: 1,
};

/** Walls skip the half-built state. */
export const WALL_STATES = ['found', 'done', 'dmg', 'rubble'] as const;

export const TERRAIN = ['grass', 'dirt', 'sand', 'shallow_water', 'deep_water', 'rocky', 'forest_floor'];
export const TERRAIN_VARIATIONS = 4;

/** Resources and their depletion stages. Trees also come in variations (tree_pine_full_2.png). */
export const RESOURCES: Record<string, string[]> = {
  tree_pine: ['full', 'stump'],
  tree_oak: ['full', 'stump'],
  berry_bush: ['full', 'half', 'empty'],
  stone_outcrop: ['full', 'half', 'low'],
  gold_mine: ['full', 'half', 'low'],
  iron_mine: ['full', 'half', 'low'],
  fish_shoal: ['full'],
};

/** Effects: canvas width per frame, frame count and whether they loop. */
export const EFFECTS: Record<string, { width: number; frames: number; loop: boolean; fps: number }> = {
  dust_puff: { width: 32, frames: 6, loop: false, fps: 14 },
  hit_spark: { width: 32, frames: 4, loop: false, fps: 16 },
  blood_hit: { width: 32, frames: 4, loop: false, fps: 14 },
  building_fire: { width: 64, frames: 8, loop: true, fps: 12 },
  smoke: { width: 64, frames: 8, loop: true, fps: 8 },
  heal_glow: { width: 48, frames: 8, loop: false, fps: 12 },
  era_up_burst: { width: 128, frames: 10, loop: false, fps: 10 },
  construct_dust: { width: 64, frames: 6, loop: true, fps: 10 },
  convert_rays: { width: 64, frames: 8, loop: false, fps: 12 },
  shield_ring: { width: 96, frames: 8, loop: false, fps: 12 },
  plague_cloud: { width: 96, frames: 8, loop: true, fps: 8 },
  rally_burst: { width: 96, frames: 8, loop: false, fps: 12 },
  splash_impact: { width: 64, frames: 6, loop: false, fps: 14 },
};

export const PROJECTILES = ['rock', 'arrow', 'spear', 'bullet', 'shell', 'bomb'];

/** UI icons the HUD looks for (unit and building portraits use their ids). */
export const UI_ICONS = [
  'food', 'wood', 'stone', 'gold', 'iron', 'population', 'unload',
  'move', 'attack', 'stop', 'gather', 'build', 'repair', 'rally', 'advance', 'delete',
  'tech_improve_hp', 'tech_improve_attack', 'tech_improve_speed', 'tech_improve_range',
  'era_1', 'era_2', 'era_3', 'era_4', 'era_5', 'era_6', 'era_7', 'era_8', 'era_9', 'era_10',
  'ability_warcry', 'ability_battle_cry', 'ability_convert', 'ability_shield_wall', 'ability_plague', 'ability_rally',
  ...Object.keys(CHARACTERS).filter((id) => CHARACTERS[id]?.team),
  'deer', 'boar', 'mammoth', 'wolf',
  'hearth', 'hut', 'stockpile', 'warrior_camp', 'garden', 'hunter_lodge', 'shrine', 'watchtower', 'palisade',
  'stone_wall', 'gate', 'stable', 'healing_house', 'siege_workshop', 'dock',
  'settlement', 'capitol', 'granary', 'farm', 'university', 'fortress',
  'tower_of_babylon', 'temple_of_zeus', 'library_of_alexandria', 'pharos_lighthouse', 'coliseum', 'ishtar_gates',
  'tank_factory', 'airport', 'aa_gun',
];
