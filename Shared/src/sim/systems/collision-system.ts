// Keeps units from overlapping each other and from standing in blocked tiles.
//
// Moving units push idle units out of the way more than the other way round,
// so an army can walk through a crowd of villagers. A moving unit near its
// goal that bumps into a group member that already arrived also stops, so
// groups settle instead of shoving each other forever.

import { GROUP_ARRIVAL_DISTANCE } from '../constants';
import { finishMove } from './movement-system';
import type { Unit, World } from '../world';

/** Largest unit radius, used for neighbor search range. */
const MAX_RADIUS = 0.5;

export function collisionSystem(world: World): void {
  // Carcasses lie on the ground: nothing bumps into them.
  const units = [...world.units.values()].filter((unit) => !unit.carcass);
  world.spatial.rebuild(units);

  for (const a of units) {
    world.spatial.forEachNear(a.x, a.y, a.radius + MAX_RADIUS, (b) => {
      if (b.id <= a.id) return; // Each pair once, in id order.
      separate(a, b);
    });
  }

  for (const unit of units) resolveWalls(world, unit);
}

function isMoving(unit: Unit): boolean {
  return unit.order !== null;
}

function separate(a: Unit, b: Unit): void {
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  const minDistance = a.radius + b.radius;
  let distanceSq = dx * dx + dy * dy;
  if (distanceSq >= minDistance * minDistance) return;

  checkGroupArrival(a, b);
  checkGroupArrival(b, a);

  if (distanceSq < 1e-8) {
    // Exactly on top of each other: push apart in a fixed direction based on ids.
    dx = (a.id + b.id) % 2 === 0 ? 0.01 : -0.01;
    dy = 0.005;
    distanceSq = dx * dx + dy * dy;
  }
  const distance = Math.sqrt(distanceSq);
  const overlap = minDistance - distance;
  const nx = dx / distance;
  const ny = dy / distance;

  const aMoving = isMoving(a);
  const bMoving = isMoving(b);
  let aShare = 0.5;
  if (aMoving && !bMoving) aShare = 0.2;
  else if (!aMoving && bMoving) aShare = 0.8;

  a.x -= nx * overlap * aShare;
  a.y -= ny * overlap * aShare;
  b.x += nx * overlap * (1 - aShare);
  b.y += ny * overlap * (1 - aShare);
}

/** Stops `mover` if it's close to its goal and touching a group member that already arrived. */
function checkGroupArrival(mover: Unit, other: Unit): void {
  const order = mover.order;
  if (!order || other.order !== null || other.arrivedGroup !== order.group) return;
  const gx = order.goalX - mover.x;
  const gy = order.goalY - mover.y;
  if (gx * gx + gy * gy < GROUP_ARRIVAL_DISTANCE * GROUP_ARRIVAL_DISTANCE) finishMove(mover);
}

/** Pushes a unit out of any blocked tile it overlaps, and keeps it on the map. */
function resolveWalls(world: World, unit: Unit): void {
  const grid = world.grid;
  const r = unit.radius;
  const cellX = Math.floor(unit.x);
  const cellY = Math.floor(unit.y);

  for (let y = cellY - 1; y <= cellY + 1; y++) {
    for (let x = cellX - 1; x <= cellX + 1; x++) {
      if (!grid.isBlocked(x, y)) continue;
      // Closest point on the blocked tile's square to the unit's center.
      const px = Math.min(Math.max(unit.x, x), x + 1);
      const py = Math.min(Math.max(unit.y, y), y + 1);
      const dx = unit.x - px;
      const dy = unit.y - py;
      const distanceSq = dx * dx + dy * dy;

      if (distanceSq === 0) {
        // Center is inside the tile: push out through the nearest edge that has an open tile behind it.
        const exits: Array<[number, number, number]> = [
          [unit.x - x, -1, 0],
          [x + 1 - unit.x, 1, 0],
          [unit.y - y, 0, -1],
          [y + 1 - unit.y, 0, 1],
        ];
        exits.sort((a, b) => a[0] - b[0]);
        const exit = exits.find(([, ex, ey]) => !grid.isBlocked(x + ex, y + ey)) ?? exits[0];
        if (exit) {
          const [, ex, ey] = exit;
          if (ex === -1) unit.x = x - r;
          else if (ex === 1) unit.x = x + 1 + r;
          else if (ey === -1) unit.y = y - r;
          else unit.y = y + 1 + r;
        }
      } else if (distanceSq < r * r) {
        const distance = Math.sqrt(distanceSq);
        const push = r - distance;
        unit.x += (dx / distance) * push;
        unit.y += (dy / distance) * push;
      }
    }
  }

  const size = grid.size;
  unit.x = Math.min(size - r, Math.max(r, unit.x));
  unit.y = Math.min(size - r, Math.max(r, unit.y));

  // Last resort, if pushes from several sides cancelled out: move to the nearest open tile.
  if (grid.isBlockedAt(unit.x, unit.y)) {
    const open = grid.nearestOpen(Math.floor(unit.x), Math.floor(unit.y), 6);
    if (open) {
      unit.x = open[0] + 0.5;
      unit.y = open[1] + 0.5;
    }
  }
}
