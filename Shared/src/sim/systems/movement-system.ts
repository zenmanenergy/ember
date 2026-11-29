// Moves units along their paths, and handles arriving and getting stuck.

import { gridOf } from '../naval';
import { TICK_RATE } from '../../util/constants';
import { MAX_REPATHS, STUCK_TICKS } from '../constants';
import { directionFromVector } from '../direction';
import { requestPath, stopUnit } from './pathing-system';
import type { Unit, World } from '../world';

const DT = 1 / TICK_RATE;
/**
 * A unit with an order that gets less than this fraction of the distance it
 * could have walked in STUCK_TICKS closer to its next waypoint (without
 * reaching it) counts as stuck. Measured as progress toward the waypoint, so
 * a unit jiggling sideways in a crowd or a narrow gap counts as stuck too.
 */
const STUCK_PROGRESS_FRACTION = 0.25;
/** A stuck unit this close to its goal just stops instead of finding a new path. */
const CLOSE_ENOUGH = 2;
/**
 * A corner of the path counts as reached this close (tiles), if the unit can
 * also walk straight to the next one. Several units heading for the same
 * corner would otherwise shove each other around it and never touch it.
 */
const WAYPOINT_SLACK = 0.6;

/** Advances every unit with a path. Runs before collisions. */
export function movementSystem(world: World): void {
  for (const unit of world.units.values()) {
    unit.prevX = unit.x;
    unit.prevY = unit.y;
    if (!unit.order || !unit.path) continue;

    const path = unit.path;
    let step = unit.speed * DT;
    while (step > 0 && unit.pathIndex * 2 < path.length) {
      const wx = path[unit.pathIndex * 2] as number;
      const wy = path[unit.pathIndex * 2 + 1] as number;
      const dx = wx - unit.x;
      const dy = wy - unit.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      if (distance > step && distance <= WAYPOINT_SLACK && cornerReached(world, unit, path)) {
        unit.pathIndex++;
        continue;
      }
      if (distance <= step) {
        unit.x = wx;
        unit.y = wy;
        step -= distance;
        unit.pathIndex++;
      } else {
        unit.x += (dx / distance) * step;
        unit.y += (dy / distance) * step;
        step = 0;
      }
    }

    if (unit.pathIndex * 2 >= path.length) reachedPathEnd(world, unit);
  }
}

/** Close to an intermediate waypoint with a clear line to the one after it. */
function cornerReached(world: World, unit: Unit, path: number[]): boolean {
  const next = (unit.pathIndex + 1) * 2;
  if (next >= path.length) return false; // The last point is the goal itself: walk all the way.
  const grid = gridOf(world, unit);
  grid.mover = unit.owner;
  const clear = grid.hasClearance(unit.x, unit.y, path[next] as number, path[next + 1] as number, unit.radius);
  grid.mover = -1;
  return clear;
}

/** After collisions: update facing and catch units that are stuck. */
export function movementCleanupSystem(world: World): void {
  for (const unit of world.units.values()) {
    const dx = unit.x - unit.prevX;
    const dy = unit.y - unit.prevY;
    const moved = Math.sqrt(dx * dx + dy * dy);
    if (moved > 0.01) unit.dir = directionFromVector(dx, dy);

    if (!unit.order || !unit.path) {
      resetStuck(unit, 0);
      continue;
    }
    const distance = waypointDistance(unit, unit.path);
    const reach = unit.speed * DT * STUCK_TICKS * STUCK_PROGRESS_FRACTION;
    if (unit.pathIndex !== unit.stuckIndex || distance <= unit.stuckDistance - reach) resetStuck(unit, distance);
    else unit.stuckTicks++;

    if (unit.stuckTicks >= STUCK_TICKS) {
      resetStuck(unit, distance);
      const gx = unit.order.goalX - unit.x;
      const gy = unit.order.goalY - unit.y;
      if (gx * gx + gy * gy < CLOSE_ENOUGH * CLOSE_ENOUGH || unit.repaths >= MAX_REPATHS) {
        finishMove(unit);
      } else {
        unit.repaths++;
        requestPath(world, unit);
      }
    }
  }
}

function resetStuck(unit: Unit, distance: number): void {
  unit.stuckTicks = 0;
  unit.stuckIndex = unit.pathIndex;
  unit.stuckDistance = distance;
}

/** Distance from the unit to its current waypoint (0 past the end of the path). */
function waypointDistance(unit: Unit, path: number[]): number {
  const i = unit.pathIndex * 2;
  if (i >= path.length) return 0;
  const dx = (path[i] as number) - unit.x;
  const dy = (path[i + 1] as number) - unit.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function finishMove(unit: Unit): void {
  unit.arrivedGroup = unit.order?.group ?? 0;
  stopUnit(unit);
}

function reachedPathEnd(world: World, unit: Unit): void {
  const order = unit.order;
  if (!order) return;
  if (!unit.pathComplete && unit.repaths < MAX_REPATHS) {
    // The goal wasn't reachable in one search (or is cut off): try again from here.
    const gx = order.goalX - unit.x;
    const gy = order.goalY - unit.y;
    if (gx * gx + gy * gy > 1) {
      unit.repaths++;
      requestPath(world, unit);
      return;
    }
  }
  finishMove(unit);
}
