// Keeps units from overlapping each other and from standing in blocked tiles.
//
// Moving units push idle units out of the way more than the other way round,
// so an army can walk through a crowd of villagers. A moving unit near its
// goal that bumps into a group member that already arrived also stops, so
// groups settle instead of shoving each other forever.
//
// A moving unit that bumps into someone ahead of it also steps to its own
// right ("keep right"). Two villagers meeting head-on in a gap then slide
// past each other instead of pushing nose to nose forever, and a unit
// walking into a crowd works its way around the edge of it.

import { GROUP_ARRIVAL_DISTANCE, POCKET_CELLS } from '../constants';
import { finishMove } from './movement-system';
import { gridOf, isNaval } from '../naval';
import { UNIT_TYPES } from '../../data/units/index';
import type { Unit, World } from '../world';

/** Largest unit radius, used for neighbor search range. */
const MAX_RADIUS = Math.max(...UNIT_TYPES.map((type) => type.radius));
/** Sidestep for a moving unit that bumps into someone ahead, as a fraction of the overlap. */
const KEEP_RIGHT = 0.6;
/** Someone counts as ahead when this close to straight in front (cosine of the angle). */
const AHEAD_COSINE = 0.25;
/**
 * A unit this close to its goal (tiles) that bumps into someone standing
 * there, or someone sent to the same spot, stops: the spot is taken, and
 * pushing for it would only make both circle it.
 */
const CROWDED_ARRIVAL_DISTANCE = 0.9; // Plain moves only (see checkCrowdedArrival).
/** Two goals this close together (tiles) count as the same spot. */
const SAME_SPOT = 0.5;

export function collisionSystem(world: World): void {
  // Carcasses lie on the ground: nothing bumps into them.
  const units = [...world.units.values()].filter((unit) => !unit.carcass);
  world.spatial.rebuild(units);
  // Which tile each unit stood on before being pushed around.
  const cells = units.map((unit) => [Math.floor(unit.x), Math.floor(unit.y)] as const);

  for (const a of units) {
    if (a.air) continue; // Planes fly over everything and park on their Airport.
    world.spatial.forEachNear(a.x, a.y, a.radius + MAX_RADIUS, (b) => {
      if (b.id <= a.id || b.air) return; // Each pair once, in id order.
      if (isNaval(a) !== isNaval(b)) return; // Ships and land units never touch, even in shallow water.
      separate(a, b);
    });
  }

  units.forEach((unit, i) => {
    if (unit.air) return;
    resolveWalls(world, unit);
    const cell = cells[i];
    if (cell) keepInArea(world, unit, cell[0], cell[1]);
    leavePocket(world, unit);
  });
}

/**
 * A unit standing in a pocket that no path leads into or out of (it spawned
 * there, or a building went up and sealed it in) hops to the open ground
 * next to it. Units walking somewhere that's inside the pocket stay put.
 */
function leavePocket(world: World, unit: Unit): void {
  const grid = gridOf(world, unit);
  const cellX = Math.floor(unit.x);
  const cellY = Math.floor(unit.y);
  const order = unit.order;
  if (order && grid.region(Math.floor(order.goalX), Math.floor(order.goalY)) === grid.region(cellX, cellY)) return;
  const exit = grid.pocketExit(cellX, cellY, POCKET_CELLS);
  if (!exit) return;
  unit.x = exit[0] + 0.5;
  unit.y = exit[1] + 0.5;
}

/**
 * Pushes from a crowd can squeeze a unit through the corner where two trees
 * touch diagonally, into a pocket no path can lead out of (paths never cut
 * corners). If a push moved a unit into a different connected area than the
 * tile it started on, put it back inside that tile.
 */
function keepInArea(world: World, unit: Unit, fromX: number, fromY: number): void {
  const grid = gridOf(world, unit);
  const x = Math.floor(unit.x);
  const y = Math.floor(unit.y);
  if (x === fromX && y === fromY) return;
  const from = grid.region(fromX, fromY);
  if (from < 0 || grid.region(x, y) === from) return;
  const margin = 0.01;
  unit.x = Math.min(fromX + 1 - margin, Math.max(fromX + margin, unit.x));
  unit.y = Math.min(fromY + 1 - margin, Math.max(fromY + margin, unit.y));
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
  checkCrowdedArrival(a, b);
  checkCrowdedArrival(b, a);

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

  if (aMoving) keepRight(a, nx, ny, overlap);
  if (bMoving) keepRight(b, -nx, -ny, overlap);
}

/**
 * If the unit it bumped into is ahead of `unit` (along its path), sidestep
 * to the right of its heading. (tx, ty) points from `unit` to the other one.
 */
function keepRight(unit: Unit, tx: number, ty: number, overlap: number): void {
  // Not on the last stretch into the goal: stepping aside there just circles it.
  const order = unit.order;
  if (!order) return;
  const gx = order.goalX - unit.x;
  const gy = order.goalY - unit.y;
  if (gx * gx + gy * gy < 1) return;
  const heading = headingOf(unit);
  if (!heading) return;
  const [hx, hy] = heading;
  if (hx * tx + hy * ty < AHEAD_COSINE) return;
  // Right of the heading, in a y-down world: (-hy, hx).
  unit.x += -hy * overlap * KEEP_RIGHT;
  unit.y += hx * overlap * KEEP_RIGHT;
}

/** Unit direction toward the current waypoint, or null if it isn't walking. */
function headingOf(unit: Unit): [number, number] | null {
  const path = unit.path;
  if (!path || unit.pathIndex * 2 >= path.length) return null;
  const dx = (path[unit.pathIndex * 2] as number) - unit.x;
  const dy = (path[unit.pathIndex * 2 + 1] as number) - unit.y;
  const length = Math.sqrt(dx * dx + dy * dy);
  if (length < 1e-6) return null;
  return [dx / length, dy / length];
}

/** Stops `mover` if it's close to its goal and touching a group member that already arrived. */
function checkGroupArrival(mover: Unit, other: Unit): void {
  const order = mover.order;
  if (!order || other.order !== null || other.arrivedGroup !== order.group) return;
  const gx = order.goalX - mover.x;
  const gy = order.goalY - mover.y;
  if (gx * gx + gy * gy < GROUP_ARRIVAL_DISTANCE * GROUP_ARRIVAL_DISTANCE) finishMove(mover);
}

/**
 * Stops `mover` if it's nearly there and its spot is taken by `other` (see
 * CROWDED_ARRIVAL_DISTANCE). Only for plain moves: a unit with a task (gather,
 * build) needs to get within reach of its target, and the task picks another
 * spot by itself if it can't.
 */
function checkCrowdedArrival(mover: Unit, other: Unit): void {
  const order = mover.order;
  if (!order || mover.task) return;
  const gx = order.goalX - mover.x;
  const gy = order.goalY - mover.y;
  if (gx * gx + gy * gy >= CROWDED_ARRIVAL_DISTANCE * CROWDED_ARRIVAL_DISTANCE) return;
  const theirs = other.order;
  if (theirs) {
    const sx = theirs.goalX - order.goalX;
    const sy = theirs.goalY - order.goalY;
    if (sx * sx + sy * sy > SAME_SPOT * SAME_SPOT) return;
  }
  finishMove(mover);
}

/** Pushes a unit out of any blocked tile it overlaps, and keeps it on the map. */
function resolveWalls(world: World, unit: Unit): void {
  const grid = gridOf(world, unit);
  grid.mover = unit.owner; // Units stand in their own gates.
  resolveWallsFor(world, unit);
  grid.mover = -1;
}

function resolveWallsFor(world: World, unit: Unit): void {
  const grid = gridOf(world, unit);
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
