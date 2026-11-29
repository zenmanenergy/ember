// Fog of war: which tiles each player can see this tick. The server only
// sends a player the enemy units on tiles they can see.

import { buildingType } from '../../data/buildings/index';
import { unitType } from '../../data/units/index';
import { Terrain, isSailable } from '../../map/types';
import { buildingStatsFor } from '../world';
import type { Unit, World } from '../world';

/** Enemies see a stealthy unit (EE Viking) only this close (tiles), unless a Canine Scout is about. */
export const STEALTH_RANGE = 2.5;

const circleCache = new Map<number, Int16Array>();

/** Tile offsets [dx0, dy0, dx1, dy1, ...] inside a circle of the given radius. */
export function circleOffsets(radius: number): Int16Array {
  const r = Math.round(radius * 2) / 2;
  let offsets = circleCache.get(r);
  if (!offsets) {
    const list: number[] = [];
    const reach = Math.ceil(r);
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        if (dx * dx + dy * dy <= r * r + r) list.push(dx, dy);
      }
    }
    offsets = Int16Array.from(list);
    circleCache.set(r, offsets);
  }
  return offsets;
}

/** Marks every tile within `radius` of tile (x, y) as visible. */
export function stampVisibility(visible: Uint8Array, size: number, x: number, y: number, radius: number): void {
  const offsets = circleOffsets(radius);
  for (let i = 0; i < offsets.length; i += 2) {
    const tx = x + (offsets[i] as number);
    const ty = y + (offsets[i + 1] as number);
    if (tx >= 0 && ty >= 0 && tx < size && ty < size) visible[ty * size + tx] = 1;
  }
}

/** Where one unit or building last marked its sight circle. */
interface Stamp {
  owner: number;
  x: number;
  y: number;
  radius: number;
}

/**
 * Per world: how many sight circles of each player cover each tile, and what
 * each unit and building last marked. Kept out of World so it stays plain data.
 */
interface Vision {
  counts: Map<number, Uint16Array>;
  stamps: Map<number, Stamp>;
  seen: Set<number>;
}

const visions = new WeakMap<World, Vision>();
const waterTiles = new WeakMap<World, Int32Array>();

/** Indexes of every water tile on the map (for the Pharos Lighthouse). */
function waterOf(world: World): Int32Array {
  let tiles = waterTiles.get(world);
  if (!tiles) {
    const list: number[] = [];
    world.map.tiles.forEach((terrain, index) => {
      if (isSailable(terrain as Terrain)) list.push(index);
    });
    tiles = Int32Array.from(list);
    waterTiles.set(world, tiles);
  }
  return tiles;
}

function visionOf(world: World): Vision {
  let vision = visions.get(world);
  if (!vision) {
    const counts = new Map<number, Uint16Array>();
    for (const id of world.visibility.keys()) counts.set(id, new Uint16Array(world.map.size * world.map.size));
    vision = { counts, stamps: new Map(), seen: new Set() };
    visions.set(world, vision);
  }
  return vision;
}

/**
 * Adds (+1) or removes (-1) one sight circle. A tile is visible while at
 * least one circle covers it; the first circle to cover it also explores it.
 */
function mark(world: World, vision: Vision, stamp: Stamp, change: 1 | -1): void {
  const counts = vision.counts.get(stamp.owner);
  const visible = world.visibility.get(stamp.owner);
  const player = world.players.find((p) => p.id === stamp.owner);
  if (!counts || !visible) return;
  const size = world.map.size;
  const offsets = circleOffsets(stamp.radius);
  for (let i = 0; i < offsets.length; i += 2) {
    const tx = stamp.x + (offsets[i] as number);
    const ty = stamp.y + (offsets[i + 1] as number);
    if (tx < 0 || ty < 0 || tx >= size || ty >= size) continue;
    const index = ty * size + tx;
    const count = (counts[index] as number) + change;
    counts[index] = count;
    if (change === 1 && count === 1) {
      visible[index] = 1;
      if (player) player.explored[index] = 1;
    } else if (count === 0) {
      visible[index] = 0;
    }
  }
}

function update(world: World, vision: Vision, id: number, owner: number, x: number, y: number, radius: number): void {
  vision.seen.add(id);
  const old = vision.stamps.get(id);
  if (old && old.x === x && old.y === y && old.radius === radius && old.owner === owner) return;
  if (old) mark(world, vision, old, -1);
  const stamp = { owner, x, y, radius };
  vision.stamps.set(id, stamp);
  mark(world, vision, stamp, 1);
}

/**
 * Updates what each player can see. Sight only changes when a unit crosses
 * into another tile, or a unit or building appears or goes, so only those
 * circles are redrawn (a full redraw every tick was the costliest part of a
 * big 8 player match).
 */
export function visibilitySystem(world: World): void {
  const vision = visionOf(world);
  vision.seen.clear();
  for (const building of world.buildings.values()) {
    if (!world.visibility.has(building.owner)) continue;
    const half = Math.floor(building.size / 2);
    update(world, vision, building.id, building.owner, building.x + half, building.y + half, buildingStatsFor(world, building.owner, building.kind).sight);
  }
  for (const unit of world.units.values()) {
    if (!world.visibility.has(unit.owner)) continue;
    update(world, vision, unit.id, unit.owner, Math.floor(unit.x), Math.floor(unit.y), unit.sight);
  }
  // Wonders that show things: one-tile marks with ids below zero, so they come and go like any other.
  const size = world.map.size;
  const tiles = size * size;
  for (const [owner, powers] of world.wonderPowers) {
    if (!world.visibility.has(owner)) continue;
    if (powers.has('reveal_water')) {
      for (const index of waterOf(world)) update(world, vision, -(1 + owner * 2 * tiles + index), owner, index % size, Math.floor(index / size), 0);
    }
    if (powers.has('reveal_buildings')) {
      for (const building of world.buildings.values()) {
        if (building.owner === owner) continue;
        for (let ty = building.y; ty < building.y + building.size; ty++) {
          for (let tx = building.x; tx < building.x + building.size; tx++) {
            update(world, vision, -(1 + (owner * 2 + 1) * tiles + ty * size + tx), owner, tx, ty, 0);
          }
        }
      }
    }
  }
  for (const [id, stamp] of vision.stamps) {
    if (vision.seen.has(id)) continue;
    mark(world, vision, stamp, -1);
    vision.stamps.delete(id);
  }
}

/** True if the player can see any tile of a rectangle (a building's footprint). */
export function canSeeArea(world: World, playerId: number, x: number, y: number, size: number): boolean {
  const visible = world.visibility.get(playerId);
  if (!visible) return false;
  const mapSize = world.map.size;
  for (let ty = Math.max(0, y); ty < Math.min(mapSize, y + size); ty++) {
    for (let tx = Math.max(0, x); tx < Math.min(mapSize, x + size); tx++) {
      if (visible[ty * mapSize + tx] === 1) return true;
    }
  }
  return false;
}

export function canSee(world: World, playerId: number, x: number, y: number): boolean {
  const visible = world.visibility.get(playerId);
  if (!visible) return false;
  const size = world.map.size;
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= size || ty >= size) return false;
  return visible[ty * size + tx] === 1;
}

/**
 * Can the player see this unit? Its tile must be in sight; a stealthy enemy
 * (EE Viking) also has to be within STEALTH_RANGE of one of the player's
 * units or buildings, or in sight of one of their Canine Scouts.
 */
export function canSeeUnit(world: World, playerId: number, unit: Unit): boolean {
  if (unit.owner === playerId) return true;
  if (!canSee(world, playerId, unit.x, unit.y)) return false;
  if (!unitType(unit.kind).stealth) return true;
  let spotted = false;
  world.spatial.forEachNear(unit.x, unit.y, 12, (other) => {
    if (spotted || other.owner !== playerId) return;
    const distance = Math.sqrt((other.x - unit.x) ** 2 + (other.y - unit.y) ** 2);
    if (distance <= STEALTH_RANGE + other.radius + unit.radius) spotted = true;
    else if (unitType(other.kind).detects && distance <= other.sight) spotted = true;
  });
  if (spotted) return true;
  for (const building of world.buildings.values()) {
    if (building.owner !== playerId) continue;
    const dx = Math.max(building.x - unit.x, 0, unit.x - (building.x + building.size));
    const dy = Math.max(building.y - unit.y, 0, unit.y - (building.y + building.size));
    if (dx * dx + dy * dy <= STEALTH_RANGE * STEALTH_RANGE) return true;
  }
  return false;
}
