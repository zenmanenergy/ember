// Map symmetry. Every map is invariant under a group of transforms of the
// square, so every start location is identical to every other one.
//
//   c2: 2 transforms (identity, 180° rotation)          - up to 2 players
//   c4: 4 transforms (rotations by 90°)                  - up to 4 players
//   d4: 8 transforms (rotations by 90° and mirrors)      - up to 8 players

import type { MapLayout } from './types';
import { MAX_PLAYERS } from '../util/constants';

/** Maps tile (x, y) to its image. m is size - 1. */
export type TileTransform = (x: number, y: number, m: number) => [number, number];

const identity: TileTransform = (x, y) => [x, y];
const rotate90: TileTransform = (x, y, m) => [m - y, x];
const rotate180: TileTransform = (x, y, m) => [m - x, m - y];
const rotate270: TileTransform = (x, y, m) => [y, m - x];
const mirrorDiagonal: TileTransform = (x, y) => [y, x];
const mirrorHorizontal: TileTransform = (x, y, m) => [x, m - y];
const mirrorAntiDiagonal: TileTransform = (x, y, m) => [m - y, m - x];
const mirrorVertical: TileTransform = (x, y, m) => [m - x, y];

const GROUPS: Record<MapLayout, readonly TileTransform[]> = {
  c2: [identity, rotate180],
  c4: [identity, rotate90, rotate180, rotate270],
  d4: [
    identity,
    rotate90,
    rotate180,
    rotate270,
    mirrorDiagonal,
    mirrorHorizontal,
    mirrorAntiDiagonal,
    mirrorVertical,
  ],
};

/** Map size in tiles for each layout. */
export const MAP_SIZES: Record<MapLayout, number> = {
  c2: 96,
  c4: 128,
  d4: 176,
};

export function transformsFor(layout: MapLayout): readonly TileTransform[] {
  return GROUPS[layout];
}

export function slotCountFor(layout: MapLayout): number {
  return GROUPS[layout].length;
}

/** Smallest symmetric layout that fits the player count. */
export function layoutForPlayers(playerCount: number): MapLayout {
  if (playerCount < 1 || playerCount > MAX_PLAYERS) {
    throw new Error(`Player count must be 1-${MAX_PLAYERS}, got ${playerCount}`);
  }
  if (playerCount <= 2) return 'c2';
  if (playerCount <= 4) return 'c4';
  return 'd4';
}

/**
 * Which map slots the players use. With fewer players than slots, players
 * are spread around the map as evenly as possible (for example 3 players on
 * a 4-slot map use slots 0, 1 and 2; 5 players on 8 slots use 0, 1, 3, 4, 6).
 */
export function slotsForPlayers(playerCount: number, layout: MapLayout): number[] {
  const slotCount = slotCountFor(layout);
  const slots: number[] = [];
  for (let i = 0; i < playerCount; i++) {
    slots.push(Math.floor((i * slotCount) / playerCount));
  }
  return slots;
}

/** All distinct images of a tile under the layout's transforms. */
export function orbit(x: number, y: number, size: number, layout: MapLayout): Array<[number, number]> {
  const m = size - 1;
  const seen = new Set<number>();
  const result: Array<[number, number]> = [];
  for (const transform of GROUPS[layout]) {
    const [tx, ty] = transform(x, y, m);
    const key = ty * size + tx;
    if (!seen.has(key)) {
      seen.add(key);
      result.push([tx, ty]);
    }
  }
  return result;
}

/**
 * True if this tile is the representative of its orbit (the image with the
 * smallest tile index). Generating content only on representative tiles and
 * then copying it to the whole orbit keeps the map symmetric.
 */
export function isCanonical(x: number, y: number, size: number, layout: MapLayout): boolean {
  const index = y * size + x;
  const m = size - 1;
  for (const transform of GROUPS[layout]) {
    const [tx, ty] = transform(x, y, m);
    if (ty * size + tx < index) return false;
  }
  return true;
}
