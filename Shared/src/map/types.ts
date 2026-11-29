// Map data types shared by the server (generation, simulation) and the
// client (rendering).

/** Terrain type per tile. Values are stored in a Uint8Array, so keep them small. */
export enum Terrain {
  Grass = 0,
  Dirt = 1,
  Sand = 2,
  ShallowWater = 3,
  DeepWater = 4,
  Rocky = 5,
  ForestFloor = 6,
}

/** Symmetry layout. c2 = 2 starts (180° rotation), c4 = 4 starts (90° rotation), d4 = 8 starts (rotation + mirror). */
export type MapLayout = 'c2' | 'c4' | 'd4';

export type MapObjectKind = 'tree' | 'berries' | 'stone' | 'deer' | 'gold' | 'iron' | 'fish';

/** Map objects that don't block movement: deer are animals, fish are in the water. */
export function objectBlocks(kind: MapObjectKind): boolean {
  return kind !== 'deer' && kind !== 'fish';
}

export interface MapSettings {
  seed: number;
  layout: MapLayout;
  /** Map width and height in tiles. */
  size: number;
}

export interface StartLocation {
  slot: number;
  /** Tile at the center of the starting Hearth. */
  x: number;
  y: number;
}

export interface MapObject {
  kind: MapObjectKind;
  x: number;
  y: number;
}

export interface GameMap {
  settings: MapSettings;
  size: number;
  /** size × size terrain values, row by row (index = y * size + x). */
  tiles: Uint8Array;
  /** One per slot, in slot order (slots go around the map center). */
  starts: StartLocation[];
  /** Resources and animal spawns, sorted by tile index. */
  objects: MapObject[];
}

/** Terrain that units can walk on. */
export function isWalkable(terrain: Terrain): boolean {
  return terrain !== Terrain.DeepWater;
}

/** Terrain that ships can sail on. */
export function isSailable(terrain: Terrain): boolean {
  return terrain === Terrain.DeepWater || terrain === Terrain.ShallowWater;
}
