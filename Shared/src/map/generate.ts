// Seeded, symmetric map generation.
//
// The server picks a seed and sends only the settings to clients. Every
// client runs this same function and gets an identical map. The server also
// sends a hash of its map so a client can detect a mismatch.
//
// Fairness: terrain values are averaged over every symmetry transform, and
// objects are only ever placed as complete orbits, so the finished map is
// identical from every start location.

import { Rng } from '../util/rng';
import { fractalNoise } from './noise';
import { MAP_SIZES, isCanonical, layoutForPlayers, orbit, transformsFor } from './symmetry';
import type { TileTransform } from './symmetry';
import { Terrain, isWalkable, objectBlocks } from './types';
import type { GameMap, MapLayout, MapObject, MapObjectKind, MapSettings, StartLocation } from './types';

/** Tiles around each Hearth that are always open grass. */
const START_CLEAR_RADIUS = 8;
/** Random resources never spawn this close to a start, so start areas only contain the fixed kit. */
const NEUTRAL_EXCLUSION_RADIUS = 15;

/** Start position of slot 0 as a fraction of the map size, per layout. */
const START_FRACTIONS: Record<MapLayout, [number, number]> = {
  c2: [0.2, 0.2],
  c4: [0.2, 0.2],
  // 22.5° around a circle from the center, so all 8 starts are evenly spaced.
  d4: [0.195, 0.374],
};

/** Terrain mix, as fractions of all tiles. */
const TERRAIN_MIX = {
  deepWater: 0.03,
  shallowWater: 0.03,
  sand: 0.03,
  rocky: 0.05,
  forest: 0.25,
  dirt: 0.12,
};

const OBJECT_KIND_CODES: Record<MapObjectKind, number> = {
  tree: 1,
  berries: 2,
  stone: 3,
  deer: 4,
  gold: 5,
  iron: 6,
  fish: 7,
};

/** Radius of the lake in the middle of every map, as a fraction of the map size. */
const LAKE_RADIUS = 0.13;
/** Chance of a fish shoal on each deep water tile. */
const FISH_CHANCE = 0.07;

export function createMapSettings(seed: number, playerCount: number): MapSettings {
  const layout = layoutForPlayers(playerCount);
  return { seed: seed >>> 0, layout, size: MAP_SIZES[layout] };
}

export function generateMap(settings: MapSettings): GameMap {
  const { seed, layout, size } = settings;
  const transforms = transformsFor(layout);
  const rng = new Rng(seed);

  const starts = computeStarts(size, layout);
  const tiles = generateTerrain(size, layout, transforms, seed);
  clearStartAreas(tiles, size, starts);

  const objects = new ObjectGrid(size, layout, tiles);
  placeStartKit(objects, starts, size);
  placeNeutralObjects(objects, rng, tiles, size, layout, starts);
  ensureStartsConnected(objects, tiles, size, starts);

  return {
    settings,
    size,
    tiles,
    starts,
    objects: objects.toList(),
  };
}

// ---------------------------------------------------------------------------
// Starts
// ---------------------------------------------------------------------------

/** Angle-like value in [0, 4) that sorts points around a center using only arithmetic. */
function pseudoAngle(dx: number, dy: number): number {
  const p = dx / (Math.abs(dx) + Math.abs(dy));
  return dy < 0 ? 3 + p : 1 - p;
}

function computeStarts(size: number, layout: MapLayout): StartLocation[] {
  const m = size - 1;
  const [fx, fy] = START_FRACTIONS[layout];
  const x0 = Math.round(fx * m);
  const y0 = Math.round(fy * m);
  const center = m / 2;

  const points = orbit(x0, y0, size, layout);
  points.sort(
    (a, b) => pseudoAngle(a[0] - center, a[1] - center) - pseudoAngle(b[0] - center, b[1] - center),
  );
  // Rotate the list so slot 0 is always the original start point.
  const firstIndex = points.findIndex(([x, y]) => x === x0 && y === y0);
  const ordered = [...points.slice(firstIndex), ...points.slice(0, firstIndex)];
  return ordered.map(([x, y], slot) => ({ slot, x, y }));
}

// ---------------------------------------------------------------------------
// Terrain
// ---------------------------------------------------------------------------

/**
 * Noise averaged over every symmetry transform, so the field itself is
 * symmetric and seamless. The average is computed once per orbit and copied
 * to every tile in it, because summing floats in a different order can give
 * a slightly different result and break exact symmetry.
 */
function symmetricNoise(
  size: number,
  layout: MapLayout,
  transforms: readonly TileTransform[],
  seed: number,
  scale: number,
  octaves: number,
): Float64Array {
  const m = size - 1;
  const values = new Float64Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!isCanonical(x, y, size, layout)) continue;
      let sum = 0;
      for (const transform of transforms) {
        const [tx, ty] = transform(x, y, m);
        sum += fractalNoise(tx * scale + 17.3, ty * scale + 41.9, seed, octaves);
      }
      const value = sum / transforms.length;
      for (const [ox, oy] of orbit(x, y, size, layout)) values[oy * size + ox] = value;
    }
  }
  return values;
}

/** Value below which the given fraction of all values falls. */
function percentile(values: Float64Array, fraction: number): number {
  const sorted = Float64Array.from(values).sort();
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor(fraction * (sorted.length - 1))));
  return sorted[index] ?? 0;
}

function generateTerrain(
  size: number,
  layout: MapLayout,
  transforms: readonly TileTransform[],
  seed: number,
): Uint8Array {
  const elevation = symmetricNoise(size, layout, transforms, seed, 1 / 16, 4);
  const moisture = symmetricNoise(size, layout, transforms, (seed ^ 0x9e3779b9) >>> 0, 1 / 11, 3);

  const deep = percentile(elevation, TERRAIN_MIX.deepWater);
  const shallow = percentile(elevation, TERRAIN_MIX.deepWater + TERRAIN_MIX.shallowWater);
  const sand = percentile(elevation, TERRAIN_MIX.deepWater + TERRAIN_MIX.shallowWater + TERRAIN_MIX.sand);
  const rocky = percentile(elevation, 1 - TERRAIN_MIX.rocky);
  const forest = percentile(moisture, 1 - TERRAIN_MIX.forest);
  const dirt = percentile(moisture, TERRAIN_MIX.dirt);

  const tiles = new Uint8Array(size * size);
  for (let i = 0; i < tiles.length; i++) {
    const e = elevation[i] ?? 0;
    const w = moisture[i] ?? 0;
    let terrain: Terrain;
    if (e < deep) terrain = Terrain.DeepWater;
    else if (e < shallow) terrain = Terrain.ShallowWater;
    else if (e < sand) terrain = Terrain.Sand;
    else if (e > rocky) terrain = Terrain.Rocky;
    else if (w > forest) terrain = Terrain.ForestFloor;
    else if (w < dirt) terrain = Terrain.Dirt;
    else terrain = Terrain.Grass;
    tiles[i] = terrain;
  }
  carveLake(tiles, size, elevation);
  return tiles;
}

/**
 * A lake in the middle of the map, so every match has open water for docks
 * and ships. Distance from the center is the same under every symmetry
 * transform and the elevation field is symmetric, so the lake is too; the
 * elevation roughens its shore.
 */
function carveLake(tiles: Uint8Array, size: number, elevation: Float64Array): void {
  let low = Infinity;
  let high = -Infinity;
  for (const e of elevation) {
    low = Math.min(low, e);
    high = Math.max(high, e);
  }
  const span = high - low || 1;
  const center = (size - 1) / 2;
  const radius = size * LAKE_RADIUS;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const e = ((elevation[i] ?? 0) - low) / span;
      const r = Math.sqrt((x - center) ** 2 + (y - center) ** 2) / radius + (e - 0.5) * 0.35;
      if (r < 0.8) tiles[i] = Terrain.DeepWater;
      else if (r < 0.95) tiles[i] = Terrain.ShallowWater;
      else if (r < 1.1 && tiles[i] !== Terrain.DeepWater && tiles[i] !== Terrain.ShallowWater) tiles[i] = Terrain.Sand;
    }
  }
}

function distanceSquared(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function clearStartAreas(tiles: Uint8Array, size: number, starts: StartLocation[]): void {
  const r = START_CLEAR_RADIUS;
  for (const start of starts) {
    for (let y = start.y - r; y <= start.y + r; y++) {
      for (let x = start.x - r; x <= start.x + r; x++) {
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        if (distanceSquared(x, y, start.x, start.y) > r * r) continue;
        const index = y * size + x;
        if (tiles[index] !== Terrain.Dirt) tiles[index] = Terrain.Grass;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------

/** Tracks which tile holds which object. Objects are only ever added or removed as complete orbits. */
class ObjectGrid {
  private readonly cells = new Map<number, MapObjectKind>();

  constructor(
    private readonly size: number,
    private readonly layout: MapLayout,
    private readonly tiles: Uint8Array,
  ) {}

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.size && y < this.size;
  }

  get(x: number, y: number): MapObjectKind | undefined {
    return this.cells.get(y * this.size + x);
  }

  /**
   * Places an object on a tile and on every symmetric copy of it.
   * Without force, nothing is placed if any copy is already occupied.
   * With force, existing objects are replaced and the terrain under each copy is set.
   */
  placeOrbit(x: number, y: number, kind: MapObjectKind, force: boolean, terrain?: Terrain): boolean {
    if (!this.inBounds(x, y)) return false;
    const images = orbit(x, y, this.size, this.layout);
    if (!force && images.some(([ix, iy]) => this.cells.has(iy * this.size + ix))) return false;
    for (const [ix, iy] of images) {
      const index = iy * this.size + ix;
      this.cells.set(index, kind);
      if (terrain !== undefined) this.tiles[index] = terrain;
    }
    return true;
  }

  /** Removes the object on a tile and every symmetric copy, and sets their terrain. */
  clearOrbit(x: number, y: number, terrain: Terrain): void {
    if (!this.inBounds(x, y)) return;
    for (const [ix, iy] of orbit(x, y, this.size, this.layout)) {
      const index = iy * this.size + ix;
      this.cells.delete(index);
      if (!isWalkable(this.tiles[index] as Terrain)) this.tiles[index] = terrain;
    }
  }

  /** Units can't pass through trees, stone, mines or berry bushes. Deer spawns and fish don't block. */
  blocks(index: number): boolean {
    const kind = this.cells.get(index);
    return kind !== undefined && objectBlocks(kind);
  }

  toList(): MapObject[] {
    const indices = [...this.cells.keys()].sort((a, b) => a - b);
    return indices.map((index) => ({
      kind: this.cells.get(index) as MapObjectKind,
      x: index % this.size,
      y: Math.floor(index / this.size),
    }));
  }
}

/** Fixed resources around slot 0's start, copied to every other start by symmetry. */
function placeStartKit(objects: ObjectGrid, starts: StartLocation[], size: number): void {
  const start = starts[0];
  if (!start) return;
  const center = (size - 1) / 2;

  // u points from the start toward the map center; v points sideways.
  const dx = center - start.x;
  const dy = center - start.y;
  const length = Math.sqrt(dx * dx + dy * dy);
  const ux = dx / length;
  const uy = dy / length;
  const vx = -uy;
  const vy = ux;
  const at = (u: number, v: number): [number, number] => [
    Math.round(start.x + u * ux + v * vx),
    Math.round(start.y + u * uy + v * vy),
  ];

  const cluster = (u: number, v: number, offsets: Array<[number, number]>, kind: MapObjectKind) => {
    const [cx, cy] = at(u, v);
    for (const [ox, oy] of offsets) {
      objects.placeOrbit(cx + ox, cy + oy, kind, true, Terrain.Grass);
    }
  };

  // Tree line behind the start (away from the map center).
  for (let v = -7; v <= 7; v++) {
    for (let u = -9; u >= -11; u--) {
      const [x, y] = at(u, v);
      objects.placeOrbit(x, y, 'tree', true, Terrain.ForestFloor);
    }
  }
  cluster(1, 5, [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 1], [2, 0]], 'berries');
  cluster(2, -5, [[0, 0], [1, 0], [0, 1]], 'stone');
  cluster(-3, 7, [[0, 0], [1, 0], [0, 1]], 'gold');
  cluster(10, -7, [[0, 0], [1, 0], [0, 1]], 'iron');
  cluster(8, 3, [[0, 0], [2, 1], [-1, 2], [1, -2]], 'deer');
}

const SMALL_CLUSTER: Array<[number, number]> = [[0, 0], [1, 0], [0, 1], [-1, 1], [1, -1]];

function placeNeutralObjects(
  objects: ObjectGrid,
  rng: Rng,
  tiles: Uint8Array,
  size: number,
  layout: MapLayout,
  starts: StartLocation[],
): void {
  const exclusion = NEUTRAL_EXCLUSION_RADIUS * NEUTRAL_EXCLUSION_RADIUS;
  const isOpenGround = (x: number, y: number): boolean => {
    if (!objects.inBounds(x, y)) return false;
    const terrain = tiles[y * size + x];
    return terrain === Terrain.Grass || terrain === Terrain.Dirt;
  };
  const placeCluster = (x: number, y: number, count: number, kind: MapObjectKind) => {
    for (const [ox, oy] of SMALL_CLUSTER.slice(0, count)) {
      if (isOpenGround(x + ox, y + oy)) objects.placeOrbit(x + ox, y + oy, kind, false);
    }
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!isCanonical(x, y, size, layout)) continue;
      if (starts.some((s) => distanceSquared(x, y, s.x, s.y) < exclusion)) continue;

      const terrain = tiles[y * size + x];
      if (terrain === Terrain.ForestFloor) {
        if (rng.chance(0.55)) objects.placeOrbit(x, y, 'tree', false);
      } else if (terrain === Terrain.Rocky) {
        const roll = rng.next();
        if (roll < 0.2) objects.placeOrbit(x, y, 'stone', false);
        else if (roll < 0.26) objects.placeOrbit(x, y, 'gold', false);
        else if (roll < 0.32) objects.placeOrbit(x, y, 'iron', false);
      } else if (terrain === Terrain.Grass || terrain === Terrain.Dirt) {
        const roll = rng.next();
        if (roll < 0.0025) placeCluster(x, y, rng.int(3, 5), 'berries');
        else if (roll < 0.0045) placeCluster(x, y, 3, 'deer');
        else if (roll < 0.006) placeCluster(x, y, 3, 'stone');
        else if (roll < 0.007) placeCluster(x, y, 3, 'gold');
        else if (roll < 0.008) placeCluster(x, y, 3, 'iron');
      } else if (terrain === Terrain.DeepWater) {
        if (rng.chance(FISH_CHANCE)) objects.placeOrbit(x, y, 'fish', false);
      }
    }
  }
}

/** If forests or water cut any start off, carve symmetric paths from every start to the map center. */
function ensureStartsConnected(
  objects: ObjectGrid,
  tiles: Uint8Array,
  size: number,
  starts: StartLocation[],
): void {
  if (allStartsReachable(objects, tiles, size, starts)) return;

  const start = starts[0];
  if (!start) return;
  const center = Math.floor((size - 1) / 2);
  const steps = Math.max(Math.abs(center - start.x), Math.abs(center - start.y)) * 2;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = Math.round(start.x + (center - start.x) * t);
    const y = Math.round(start.y + (center - start.y) * t);
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        objects.clearOrbit(x + ox, y + oy, Terrain.Grass);
      }
    }
  }
}

function allStartsReachable(
  objects: ObjectGrid,
  tiles: Uint8Array,
  size: number,
  starts: StartLocation[],
): boolean {
  const first = starts[0];
  if (!first) return true;
  const visited = new Uint8Array(size * size);
  const queue: number[] = [first.y * size + first.x];
  visited[first.y * size + first.x] = 1;
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head] as number;
    const x = index % size;
    const y = Math.floor(index / size);
    const neighbors: Array<[number, number]> = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (const [nx, ny] of neighbors) {
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const next = ny * size + nx;
      if (visited[next]) continue;
      if (!isWalkable(tiles[next] as Terrain) || objects.blocks(next)) continue;
      visited[next] = 1;
      queue.push(next);
    }
  }
  return starts.every((s) => visited[s.y * size + s.x] === 1);
}

// ---------------------------------------------------------------------------
// Hash
// ---------------------------------------------------------------------------

/** FNV-1a hash of the whole map, used to confirm the client built the same map as the server. */
export function hashMap(map: GameMap): number {
  let h = 0x811c9dc5;
  const add = (value: number) => {
    h ^= value & 0xff;
    h = Math.imul(h, 0x01000193);
    h ^= (value >>> 8) & 0xff;
    h = Math.imul(h, 0x01000193);
    h ^= (value >>> 16) & 0xff;
    h = Math.imul(h, 0x01000193);
  };
  add(map.size);
  for (const tile of map.tiles) add(tile);
  for (const start of map.starts) {
    add(start.slot);
    add(start.x);
    add(start.y);
  }
  for (const object of map.objects) {
    add(OBJECT_KIND_CODES[object.kind]);
    add(object.x);
    add(object.y);
  }
  return h >>> 0;
}
