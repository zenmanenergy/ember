// Turns move orders into paths.
//
// A group move computes one full path for the unit nearest the group's
// center (the leader). Every other unit joins the leader's path at the best
// point for it: straight away if it can walk there in a line, otherwise with
// a short local search to that point. So a 150-unit order costs one long
// search plus many tiny ones. Queued searches run within a shared node budget
// per tick, so a big army order never causes a long tick.

import { PATH_BUDGET_PER_TICK, PATH_MAX_EXPANDED } from '../constants';
import { formationSlots } from '../formation';
import type { PathResult } from '../../path/pathfinder';
import type { Unit, World } from '../world';

export function issueMove(world: World, units: Unit[], goalX: number, goalY: number): void {
  if (units.length === 0) return;
  const group = world.nextGroupId++;
  const slots = formationSlots(units, goalX, goalY, world.grid);

  for (const unit of units) {
    const slot = slots.get(unit.id) ?? [goalX, goalY];
    unit.order = { goalX: slot[0], goalY: slot[1], group };
    unit.path = null;
    unit.pathTail = null;
    unit.pathPending = false;
    unit.repaths = 0;
    unit.stuckTicks = 0;
    unit.arrivedGroup = 0;
  }

  if (units.length === 1) {
    requestPath(world, units[0] as Unit);
    return;
  }

  // The leader is the unit closest to the group's center.
  let cx = 0;
  let cy = 0;
  let radius = 0;
  for (const unit of units) {
    cx += unit.x;
    cy += unit.y;
    radius = Math.max(radius, unit.radius);
  }
  cx /= units.length;
  cy /= units.length;
  let leader = units[0] as Unit;
  let leaderDistance = Infinity;
  for (const unit of units) {
    const distance = (unit.x - cx) ** 2 + (unit.y - cy) ** 2;
    if (distance < leaderDistance) {
      leaderDistance = distance;
      leader = unit;
    }
  }

  const leaderOrder = leader.order;
  if (!leaderOrder) return;
  const result = world.pathfinder.find(leader.x, leader.y, leaderOrder.goalX, leaderOrder.goalY, radius, PATH_MAX_EXPANDED);
  world.pathBudgetUsed += result.expanded;
  setPath(world, leader, result);

  for (const unit of units) {
    if (unit === leader || !unit.order) continue;
    const tail = result.complete ? joinLeaderPath(unit, result.waypoints, unit.order.goalX, unit.order.goalY) : null;
    if (!tail) {
      requestPath(world, unit);
    } else if (world.grid.hasClearance(unit.x, unit.y, tail[0] as number, tail[1] as number, unit.radius)) {
      setPath(world, unit, { waypoints: tail, complete: true, expanded: 0 });
    } else {
      unit.pathTail = tail;
      requestPath(world, unit, true);
    }
  }
}

export function stopUnit(unit: Unit): void {
  unit.order = null;
  unit.path = null;
  unit.pathTail = null;
  unit.pathPending = false;
  unit.pathVersion++;
}

/** Queues a path search for the unit's current order. keepTail keeps a group join set by issueMove. */
export function requestPath(world: World, unit: Unit, keepTail = false): void {
  if (!keepTail) unit.pathTail = null;
  if (unit.pathPending) return;
  unit.pathPending = true;
  unit.path = null;
  world.pathQueue.push(unit.id);
}

/** Runs queued path searches until this tick's budget is used up. */
export function pathingSystem(world: World): void {
  let processed = 0;
  while (processed < world.pathQueue.length && world.pathBudgetUsed < PATH_BUDGET_PER_TICK) {
    const id = world.pathQueue[processed++] as number;
    const unit = world.units.get(id);
    if (!unit || !unit.pathPending || !unit.order) continue;

    const tail = unit.pathTail;
    unit.pathTail = null;
    if (tail) {
      // Short search to where this unit joins the leader's path.
      const tx = tail[0] as number;
      const ty = tail[1] as number;
      const local = world.pathfinder.find(unit.x, unit.y, tx, ty, unit.radius, PATH_MAX_EXPANDED);
      world.pathBudgetUsed += local.expanded;
      if (local.complete && local.waypoints.at(-2) === tx && local.waypoints.at(-1) === ty) {
        setPath(world, unit, { waypoints: [...local.waypoints, ...tail.slice(2)], complete: true, expanded: 0 });
        continue;
      }
    }
    const result = world.pathfinder.find(unit.x, unit.y, unit.order.goalX, unit.order.goalY, unit.radius, PATH_MAX_EXPANDED);
    world.pathBudgetUsed += result.expanded;
    setPath(world, unit, result);
  }
  if (processed > 0) world.pathQueue.splice(0, processed);
}

function setPath(world: World, unit: Unit, result: PathResult): void {
  unit.pathPending = false;
  unit.pathVersion++;
  if (result.waypoints.length === 0) {
    stopUnit(unit);
    return;
  }
  unit.path = result.waypoints;
  unit.pathIndex = 0;
  unit.pathComplete = result.complete;
  void world;
}

/**
 * Where a unit should join the leader's path: the waypoint that minimizes
 * (distance from the unit to the waypoint) + (path length left after it).
 * Returns the path from that waypoint, ending at the unit's own slot.
 */
function joinLeaderPath(unit: Unit, leaderPath: number[], slotX: number, slotY: number): number[] | null {
  const points = leaderPath.length / 2;
  if (points < 2) return null;
  const lastShared = points - 2; // The leader's last point is its own slot, so stop one before.

  // remaining[j] = path length from waypoint j to the last shared waypoint.
  const remaining = new Float64Array(lastShared + 1);
  for (let j = lastShared - 1; j >= 0; j--) {
    const dx = (leaderPath[(j + 1) * 2] as number) - (leaderPath[j * 2] as number);
    const dy = (leaderPath[(j + 1) * 2 + 1] as number) - (leaderPath[j * 2 + 1] as number);
    remaining[j] = (remaining[j + 1] as number) + Math.sqrt(dx * dx + dy * dy);
  }

  let join = 0;
  let bestCost = Infinity;
  for (let j = 0; j <= lastShared; j++) {
    const dx = (leaderPath[j * 2] as number) - unit.x;
    const dy = (leaderPath[j * 2 + 1] as number) - unit.y;
    const cost = Math.sqrt(dx * dx + dy * dy) + (remaining[j] as number);
    if (cost < bestCost) {
      bestCost = cost;
      join = j;
    }
  }

  const path = leaderPath.slice(join * 2, (lastShared + 1) * 2);
  path.push(slotX, slotY);
  return path;
}
