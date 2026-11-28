// Where buildings may go. Used by the server to check orders and by the
// client to color the placement preview (the server always has the final say).

import { Terrain } from '../map/types';
import type { GameMap } from '../map/types';
import type { PassGrid } from '../path/grid';

export type PlacementProblem = 'offMap' | 'blocked' | 'water' | 'unexplored' | null;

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
