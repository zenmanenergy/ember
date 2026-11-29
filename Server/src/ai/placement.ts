// Where the AI puts new buildings: the nearest open spot to a point, with a
// one-tile gap to other buildings so nothing gets boxed in.

import { checkPlacement, nearProblem, shoreTiles } from '@ember/shared';
import type { SimPlayer, World } from '@ember/shared';

/** Tiles covered by buildings (any owner), so the gap check can ignore trees and rocks. */
function buildingTiles(world: World): Uint8Array {
  const size = world.map.size;
  const tiles = new Uint8Array(size * size);
  for (const building of world.buildings.values()) {
    for (let y = building.y; y < building.y + building.size; y++) {
      for (let x = building.x; x < building.x + building.size; x++) tiles[y * size + x] = 1;
    }
  }
  return tiles;
}

export interface SpotOptions {
  /** Search rings from this distance (in tiles from the center point) ... */
  minDistance: number;
  /** ... out to this one. */
  maxDistance: number;
  /** Keep a gap to other buildings (walls of houses block paths). Default true. */
  gap?: boolean;
  /** Prefer spots on the side facing this point (for towers facing the enemy). */
  facing?: { x: number; y: number };
  /** Docks: only spots on the shore of open water. */
  coast?: boolean;
  /** Building kind, for buildings that must be near another (Farms by a Granary). */
  kind?: number;
}

/**
 * Top-left tile for a square building of `size` near (cx, cy), or null if
 * there is no room. Checked with the same rules the simulation uses, so a
 * place command for it is accepted (unless something moves in first).
 */
export function findSpot(
  world: World,
  player: SimPlayer,
  size: number,
  cx: number,
  cy: number,
  options: SpotOptions,
): { x: number; y: number } | null {
  const mapSize = world.map.size;
  const taken = options.gap === false ? null : buildingTiles(world);
  const half = size / 2;
  let best: { x: number; y: number } | null = null;
  let bestScore = Infinity;

  for (let ring = Math.max(0, Math.floor(options.minDistance)); ring <= options.maxDistance; ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const x = Math.floor(cx - half) + dx;
        const y = Math.floor(cy - half) + dy;
        if (checkPlacement(world.map, world.grid, player.explored, x, y, size) !== null) continue;
        if (options.coast && shoreTiles(world.map, world.water, x, y, size).length === 0) continue;
        if (options.kind !== undefined && nearProblem(world, player.id, options.kind, x, y) !== null) continue;
        if (taken && touches(taken, mapSize, x, y, size)) continue;
        let score = ring;
        if (options.facing) {
          const fx = options.facing.x - cx;
          const fy = options.facing.y - cy;
          const length = Math.hypot(fx, fy) || 1;
          // Up to 3 rings' worth of preference for the facing side.
          score -= ((dx * fx + dy * fy) / (length * Math.max(1, ring))) * 3;
        }
        if (score < bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
    }
    // Rings further out can't beat what we have by more than the facing bonus.
    if (best && bestScore <= ring - (options.facing ? 3 : 0)) return best;
  }
  return best;
}

/** True if any tile in the ring around the footprint is a building. */
function touches(taken: Uint8Array, mapSize: number, x: number, y: number, size: number): boolean {
  for (let ty = y - 1; ty <= y + size; ty++) {
    for (let tx = x - 1; tx <= x + size; tx++) {
      if (tx < 0 || ty < 0 || tx >= mapSize || ty >= mapSize) continue;
      if (taken[ty * mapSize + tx] === 1) return true;
    }
  }
  return false;
}
