// Where buildings may go. Used by the server to check orders and by the
// client to color the placement preview (the server always has the final say).

import { Terrain } from '../map/types';
import type { GameMap } from '../map/types';
import type { PassGrid } from '../path/grid';
import { buildingType } from '../data/buildings/index';
import { shoreTiles } from './naval';
import type { World } from './world';

export type PlacementProblem = 'offMap' | 'blocked' | 'water' | 'unexplored' | 'notCoast' | 'notNear' | null;

/**
 * Checks a square footprint with its top-left tile at (x, y).
 * `explored` may be null to skip the explored check.
 */
export function checkPlacement(
  map: GameMap,
  grid: PassGrid,
  explored: Uint8Array | null,
  x: number,
  y: number,
  size: number,
): PlacementProblem {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + size > map.size || y + size > map.size) {
    return 'offMap';
  }
  for (let ty = y; ty < y + size; ty++) {
    for (let tx = x; tx < x + size; tx++) {
      const index = ty * map.size + tx;
      const terrain = map.tiles[index];
      if (terrain === Terrain.ShallowWater || terrain === Terrain.DeepWater) return 'water';
      if (grid.isBlocked(tx, ty)) return 'blocked';
      if (explored && explored[index] !== 1) return 'unexplored';
    }
  }
  return null;
}

/**
 * checkPlacement plus the rules for one kind of building: a Dock must stand
 * on the shore of open water (water: the ships' grid).
 */
export function checkBuildingPlacement(
  map: GameMap,
  grid: PassGrid,
  water: PassGrid,
  explored: Uint8Array | null,
  kind: number,
  x: number,
  y: number,
): PlacementProblem {
  const type = buildingType(kind);
  const problem = checkPlacement(map, grid, explored, x, y, type.size);
  if (problem) return problem;
  if (type.dock && shoreTiles(map, water, x, y, type.size).length === 0) return 'notCoast';
  return null;
}

/** A building's footprint, for the near rule. */
export interface Footprint {
  x: number;
  y: number;
  size: number;
}

/**
 * A building that must be near another (a Farm near a Granary): is the
 * footprint at (x, y) within range tiles of one of these? Gaps are measured
 * between the footprints' edges. Null if fine (or the kind has no such rule).
 */
export function nearProblemAmong(anchors: Iterable<Footprint>, kind: number, x: number, y: number): PlacementProblem {
  const type = buildingType(kind);
  if (!type.near) return null;
  for (const anchor of anchors) {
    const gapX = Math.max(anchor.x - (x + type.size), x - (anchor.x + anchor.size), 0);
    const gapY = Math.max(anchor.y - (y + type.size), y - (anchor.y + anchor.size), 0);
    if (Math.max(gapX, gapY) <= type.near.range) return null;
  }
  return 'notNear';
}

/** The near rule against a player's finished buildings in the simulation. */
export function nearProblem(world: World, owner: number, kind: number, x: number, y: number): PlacementProblem {
  const near = buildingType(kind).near;
  if (!near) return null;
  const anchors: Footprint[] = [];
  for (const building of world.buildings.values()) {
    if (building.owner === owner && building.complete && buildingType(building.kind).id === near.id) anchors.push(building);
  }
  return nearProblemAmong(anchors, kind, x, y);
}
