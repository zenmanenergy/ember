// Facing direction from a movement vector. Directions are screen directions
// (what the sprite shows), so the world vector is projected to the
// isometric screen first: screen x = dx - dy, screen y = (dx + dy) / 2.

import type { Direction } from './world';

/** tan(22.5°): the boundary between a straight and a diagonal direction. */
const TAN_22_5 = 0.41421356;

export function directionFromVector(dx: number, dy: number): Direction {
  const sx = dx - dy;
  const sy = (dx + dy) / 2;
  const ax = Math.abs(sx);
  const ay = Math.abs(sy);
  if (ay < ax * TAN_22_5) return sx > 0 ? 2 : 6; // e or w
  if (ax < ay * TAN_22_5) return sy > 0 ? 0 : 4; // s or n
  if (sx > 0) return sy > 0 ? 1 : 3; // se or ne
  return sy > 0 ? 7 : 5; // sw or nw
}
