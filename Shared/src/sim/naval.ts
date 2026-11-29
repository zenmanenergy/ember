// Ships: which grid a unit moves on, where a Dock may go, and what can hit what
// across the shoreline.
//
// Ships move on world.water (open on deep and shallow water), everything else
// on world.grid. Shallow water is open on both, so a ship and a soldier can be
// in the same spot; they don't push each other, since they're on different
// levels. Melee only reaches units on the same side of the shore (a club can't
// reach a boat, a ram-ship can't reach a villager); ranged attacks reach both.

import { Terrain, isSailable } from '../map/types';
import type { GameMap } from '../map/types';
import { unitType } from '../data/units/index';
import type { PassGrid } from '../path/grid';
import type { Pathfinder } from '../path/pathfinder';
import type { Unit, World } from './world';
import { canHitUnit } from './air';

/** A Dock must touch a body of water at least this big (tiles), so ships have somewhere to go. */
export const MIN_SEA_TILES = 40;
/** Attacks longer than this reach count as ranged (they cross the shoreline). */
const MELEE_REACH = 1.5;

export function isNavalKind(kind: number): boolean {
  return unitType(kind).naval === true;
}

export function isNaval(unit: Unit): boolean {
  return isNavalKind(unit.kind);
}

/** The grid this unit moves on: water for ships, land with open forests for Barbarians, land for the rest. */
export function gridOf(world: World, unit: Unit): PassGrid {
  const type = unitType(unit.kind);
  if (type.naval) return world.water;
  return type.forestWalk ? world.forest : world.grid;
}

export function pathfinderOf(world: World, unit: Unit): Pathfinder {
  const type = unitType(unit.kind);
  if (type.naval) return world.waterPathfinder;
  return type.forestWalk ? world.forestPathfinder : world.pathfinder;
}

/**
 * Can this attacker hit that unit at all? Melee stays on its own side of the
 * shore, and planes in the air are only hit by anti-aircraft (see air.ts).
 */
export function canReachUnit(attacker: Unit, target: Unit): boolean {
  const attack = unitType(attacker.kind).attack;
  // Range research only lengthens ranged attacks, so the plain stats decide melee or not.
  if (!attack || !canHitUnit(attack, target)) return false;
  if (attacker.air || target.air) return true; // From the air, the shoreline doesn't matter.
  return attack.range > MELEE_REACH || isNaval(attacker) === isNaval(target);
}

/**
 * Open water tiles touching the footprint at (x, y) that are part of a body of
 * water big enough for ships. Empty if the spot isn't on the coast.
 */
export function shoreTiles(map: GameMap, water: PassGrid, x: number, y: number, size: number): Array<[number, number]> {
  const tiles: Array<[number, number]> = [];
  const check = (tx: number, ty: number) => {
    if (tx < 0 || ty < 0 || tx >= map.size || ty >= map.size) return;
    if (!isSailable(map.tiles[ty * map.size + tx] as Terrain)) return;
    if (water.regionSize(water.region(tx, ty)) < MIN_SEA_TILES) return;
    tiles.push([tx, ty]);
  };
  for (let i = 0; i < size; i++) {
    check(x + i, y - 1);
    check(x + i, y + size);
    check(x - 1, y + i);
    check(x + size, y + i);
  }
  return tiles;
}

/** Is (x, y) dry land (not deep or shallow water)? */
export function isLand(map: GameMap, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= map.size || y >= map.size) return false;
  const terrain = map.tiles[y * map.size + x] as Terrain;
  return terrain !== Terrain.DeepWater && terrain !== Terrain.ShallowWater;
}
