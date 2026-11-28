// Moves units along their paths, and handles arriving and getting stuck.

import { TICK_RATE } from '../../util/constants';
import { MAX_REPATHS, STUCK_TICKS } from '../constants';
import { directionFromVector } from '../direction';
import { requestPath, stopUnit } from './pathing-system';
import type { Unit, World } from '../world';

const DT = 1 / TICK_RATE;
/** Below this fraction of its normal speed, a unit with an order counts as not moving. */
const STUCK_SPEED_FRACTION = 0.15;
/** A stuck unit this close to its goal just stops instead of finding a new path. */
const CLOSE_ENOUGH = 2;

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

/** After collisions: update facing and catch units that are stuck. */
export function movementCleanupSystem(world: World): void {
  for (const unit of world.units.values()) {
    const dx = unit.x - unit.prevX;
    const dy = unit.y - unit.prevY;
    const moved = Math.sqrt(dx * dx + dy * dy);
    if (moved > 0.01) unit.dir = directionFromVector(dx, dy);

    if (!unit.order || !unit.path) {
      unit.stuckTicks = 0;
      continue;
    }
    if (moved < unit.speed * DT * STUCK_SPEED_FRACTION) unit.stuckTicks++;
    else unit.stuckTicks = 0;

    if (unit.stuckTicks >= STUCK_TICKS) {
      unit.stuckTicks = 0;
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
