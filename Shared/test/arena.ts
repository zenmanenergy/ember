// A clear patch of grass for combat tests, halfway between the two starts of
// a 2 player map (the middle of every map is a lake, so it sits off to the
// side of it). Anything in the way is cleared off, so the same spot works on
// any seed.

import { Terrain } from '../src/index';
import type { World } from '../src/index';

/** Center of a cleared (2 × half + 1)-tile square, as a point in the middle of a tile. */
export function clearArena(world: World, half = 5): [number, number] {
  const size = world.map.size;
  const c = Math.floor(size / 2);
  // On the line between the corners the starts are not on: as far from one start as the other.
  const offset = Math.floor(size * 0.28);
  const cx = c + offset;
  const cy = c - offset;
  for (let y = cy - half - 1; y <= cy + half + 1; y++) {
    for (let x = cx - half - 1; x <= cx + half + 1; x++) {
      world.map.tiles[y * size + x] = Terrain.Grass;
      world.grid.setBlocked(x, y, false);
      world.water.setBlocked(x, y, true);
    }
  }
  for (const node of [...world.nodes.values()]) {
    if (Math.abs(node.x - cx) <= half + 1 && Math.abs(node.y - cy) <= half + 1) {
      world.nodes.delete(node.id);
      world.nodeAmounts[node.id - 1] = 0;
    }
  }
  for (const unit of [...world.units.values()]) {
    if (Math.abs(unit.x - cx) <= half + 1 && Math.abs(unit.y - cy) <= half + 1) world.units.delete(unit.id);
  }
  return [cx + 0.5, cy + 0.5];
}
