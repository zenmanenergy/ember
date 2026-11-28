// Isometric projection. This file is the only place that converts between
// world coordinates (tiles, used by the simulation) and scene coordinates
// (pixels in the isometric world, used by the renderer).

/** Width of one ground diamond in pixels. */
export const TILE_WIDTH = 64;
/** Height of one ground diamond in pixels (2:1 isometric). */
export const TILE_HEIGHT = 32;

const HALF_WIDTH = TILE_WIDTH / 2;
const HALF_HEIGHT = TILE_HEIGHT / 2;

export interface Point {
  x: number;
  y: number;
}

/** World (tile units) to scene (pixels). Tile (i, j) has its top corner at worldToScene(i, j). */
export function worldToScene(x: number, y: number): Point {
  return { x: (x - y) * HALF_WIDTH, y: (x + y) * HALF_HEIGHT };
}

/** Scene (pixels) to world (tile units). */
export function sceneToWorld(sx: number, sy: number): Point {
  return { x: sy / TILE_HEIGHT + sx / TILE_WIDTH, y: sy / TILE_HEIGHT - sx / TILE_WIDTH };
}

/** Scene position of the center of a tile. */
export function tileCenter(tileX: number, tileY: number): Point {
  return worldToScene(tileX + 0.5, tileY + 0.5);
}

/** The four corners of a ground diamond covering w × h tiles starting at (x, y): top, right, bottom, left. */
export function diamond(x: number, y: number, w = 1, h = 1): number[] {
  const top = worldToScene(x, y);
  const right = worldToScene(x + w, y);
  const bottom = worldToScene(x + w, y + h);
  const left = worldToScene(x, y + h);
  return [top.x, top.y, right.x, right.y, bottom.x, bottom.y, left.x, left.y];
}
