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
  runner: { canvas: 64, team: true, anims: BASE },
  spear_fighter: { canvas: 64, team: true, anims: BASE },
  axe_warrior: { canvas: 64, team: true, anims: BASE },
  bow_hunter: { canvas: 64, team: true, anims: BASE },
  shaman: { canvas: 64, team: true, anims: [...BASE, 'cast'] },
  chieftain: { canvas: 72, team: true, anims: [...BASE, 'cast'] },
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
  stone_circle: 4,
  palisade_post: 1,
  palisade_ne: 1,
  palisade_nw: 1,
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
  fish_shoal: ['full'],
};

/** Effects: canvas width per frame, frame count and whether they loop. */
export const EFFECTS: Record<string, { width: number; frames: number; loop: boolean; fps: number }> = {
  dust_puff: { width: 32, frames: 6, loop: false, fps: 14 },
  hit_spark: { width: 32, frames: 4, loop: false, fps: 16 },
  blood_hit: { width: 32, frames: 4, loop: false, fps: 14 },
  building_fire: { width: 64, frames: 8, loop: true, fps: 12 },
  smoke: { width: 64, frames: 8, loop: true, fps: 8 },
  lightning: { width: 64, frames: 6, loop: false, fps: 14 },
  heal_glow: { width: 48, frames: 8, loop: false, fps: 12 },
  era_up_burst: { width: 128, frames: 10, loop: false, fps: 10 },
  construct_dust: { width: 64, frames: 6, loop: true, fps: 10 },
};

export const PROJECTILES = ['rock', 'arrow', 'spear'];

/** UI icons the HUD looks for (unit and building portraits use their ids). */
export const UI_ICONS = [
  'food', 'wood', 'stone', 'population',
  'move', 'attack', 'stop', 'gather', 'build', 'repair', 'rally', 'advance', 'delete',
  'era_1', 'era_2',
  ...Object.keys(CHARACTERS).filter((id) => CHARACTERS[id]?.team),
  'deer', 'boar', 'mammoth', 'wolf',
  'hearth', 'hut', 'stockpile', 'warrior_camp', 'garden', 'hunter_lodge', 'shrine', 'watchtower', 'stone_circle', 'palisade',
];
