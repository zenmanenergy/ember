// Transport ships: land units board them, ride across the water, and are put
// ashore again.
//
// Boarding: a land unit ordered onto a transport walks to the shore next to
// it. If the transport is idle and the unit can't reach it, the transport
// comes to the unit. Within reach, the unit goes aboard: it leaves
// world.units (so nothing can see, hit or push it) and rides in the
// transport's cargo, still counting toward its owner's population.
//
// Unloading: the transport sails to the water tile next to the shore that is
// closest to where its owner clicked, then puts everyone ashore on the open
// land around it and sends them on to that point. A transport that sinks
// takes its cargo down with it.

import { unitType } from '../../data/units/index';
import { isLand, isNaval } from '../naval';
import { issueMove, stopUnit } from './pathing-system';
import { clearAttackTarget } from './combat-system';
import type { Unit, World } from '../world';

/** A land unit this close to a transport (edge to edge, tiles) can step aboard. */
const BOARD_REACH = 1.2;
/** How far from the clicked point to look for a place to land (tiles). */
const LANDING_SEARCH = 12;
/** How far from a waiting unit the transport looks for water to come to (tiles). */
const PICKUP_SEARCH = 6;

export function transportCapacity(unit: Unit): number {
  return unitType(unit.kind).transport ?? 0;
}

/** Orders land units onto one of their owner's transports. Returns the units that will board. */
export function orderBoard(world: World, units: Unit[], transport: Unit): Unit[] {
  if (transportCapacity(transport) === 0) return [];
  const boarders = units.filter((unit) => unit.owner === transport.owner && !isNaval(unit));
  for (const unit of boarders) {
    stopUnit(unit);
    unit.task = null;
    unit.cast = null;
    clearAttackTarget(unit);
    unit.boardingId = transport.id;
  }
  return boarders;
}

/** Orders transports carrying units to put them ashore near (x, y). */
export function orderUnload(world: World, transports: Unit[], x: number, y: number): void {
  for (const transport of transports) {
    if (transport.cargo.length === 0) continue;
    const landing = landingPoint(world, transport, x, y);
    if (!landing) continue;
    clearAttackTarget(transport);
    transport.unloadAt = { x, y };
    issueMove(world, [transport], landing[0], landing[1]);
  }
}

export function transportSystem(world: World): void {
  const boarders: Unit[] = [];
  const unloaders: Unit[] = [];
  for (const unit of world.units.values()) {
    if (unit.boardingId) boarders.push(unit);
    if (unit.unloadAt) unloaders.push(unit);
  }
  for (const unit of boarders) updateBoarder(world, unit);
  for (const transport of unloaders) updateUnload(world, transport);
}

function edgeDistance(a: Unit, b: Unit): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2) - a.radius - b.radius;
}

function updateBoarder(world: World, unit: Unit): void {
  const transport = world.units.get(unit.boardingId);
  if (!transport || transport.owner !== unit.owner || transport.cargo.length >= transportCapacity(transport)) {
    unit.boardingId = 0;
    return;
  }
  if (edgeDistance(unit, transport) <= BOARD_REACH) {
    // Step aboard.
    stopUnit(unit);
    unit.boardingId = 0;
    world.units.delete(unit.id); // Villagers keep what they carry.
    transport.cargo.push(unit);
    if (transport.order && !transport.unloadAt) stopUnit(transport);
    return;
  }
  if (unit.order) return; // Still walking.

  // Walk to the shore next to the transport.
  const shore = nearestLand(world, transport.x, transport.y, 3, unit);
  if (shore && (shore[0] - unit.x) ** 2 + (shore[1] - unit.y) ** 2 > 0.25) {
    issueMove(world, [unit], shore[0], shore[1]);
    return;
  }
  // Already at the shore (or the transport is out at sea): the transport comes over, if it's free.
  if (!transport.order && !transport.unloadAt) {
    const water = nearestWater(world, unit.x, unit.y, PICKUP_SEARCH);
    if (water) issueMove(world, [transport], water[0], water[1]);
  }
}

function updateUnload(world: World, transport: Unit): void {
  const target = transport.unloadAt;
  if (!target || transport.cargo.length === 0) {
    transport.unloadAt = null;
    return;
  }
  // Still sailing, and not yet beside the shore.
  const spots = landingSpots(world, transport, target.x, target.y, transport.cargo.length);
  if (transport.order && (spots.length === 0 || !nearShore(world, transport))) return;
  if (spots.length === 0) {
    transport.unloadAt = null; // Nowhere to land here.
    return;
  }
  stopUnit(transport);
  const landed: Unit[] = [];
  transport.cargo.forEach((unit, i) => {
    const spot = spots[i % spots.length] as [number, number];
    unit.x = spot[0];
    unit.y = spot[1];
    unit.prevX = unit.x;
    unit.prevY = unit.y;
    unit.guardX = unit.x;
    unit.guardY = unit.y;
    world.units.set(unit.id, unit);
    landed.push(unit);
  });
  transport.cargo = [];
  transport.unloadAt = null;
  issueMove(world, landed, target.x, target.y);
}

/** The transport is right beside open land (within reach to put people ashore). */
function nearShore(world: World, transport: Unit): boolean {
  return nearestLand(world, transport.x, transport.y, 1.6, null) !== null;
}

/**
 * Open land tiles next to the transport (within 2 tiles), nearest first to
 * the target, for putting cargo ashore.
 */
function landingSpots(world: World, transport: Unit, tx: number, ty: number, count: number): Array<[number, number]> {
  const spots: Array<[number, number, number]> = [];
  const cx = Math.floor(transport.x);
  const cy = Math.floor(transport.y);
  for (let y = cy - 2; y <= cy + 2; y++) {
    for (let x = cx - 2; x <= cx + 2; x++) {
      if (world.grid.isBlocked(x, y) || !isLand(world.map, x, y)) continue;
      const px = x + 0.5;
      const py = y + 0.5;
      if ((px - transport.x) ** 2 + (py - transport.y) ** 2 > 2.5 * 2.5) continue;
      spots.push([px, py, (px - tx) ** 2 + (py - ty) ** 2]);
    }
  }
  spots.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  return spots.slice(0, Math.max(1, count)).map(([x, y]) => [x, y]);
}

/**
 * Water tile, reachable by the transport and next to open land, closest to
 * (x, y): where to sail to put units ashore near that point.
 */
function landingPoint(world: World, transport: Unit, x: number, y: number): [number, number] | null {
  const water = world.water;
  const region = water.region(Math.floor(transport.x), Math.floor(transport.y));
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  let best: [number, number] | null = null;
  let bestDistance = Infinity;
  for (let ty = fy - LANDING_SEARCH; ty <= fy + LANDING_SEARCH; ty++) {
    for (let tx = fx - LANDING_SEARCH; tx <= fx + LANDING_SEARCH; tx++) {
      if (water.isBlocked(tx, ty) || water.region(tx, ty) !== region) continue;
      const distance = (tx - fx) ** 2 + (ty - fy) ** 2;
      if (distance >= bestDistance) continue;
      const besideLand =
        landAt(world, tx + 1, ty) || landAt(world, tx - 1, ty) || landAt(world, tx, ty + 1) || landAt(world, tx, ty - 1);
      if (!besideLand) continue;
      bestDistance = distance;
      best = [tx + 0.5, ty + 0.5];
    }
  }
  return best;
}

function landAt(world: World, x: number, y: number): boolean {
  return isLand(world.map, x, y) && !world.grid.isBlocked(x, y);
}

/** Nearest open land tile center within range of (x, y); in the unit's own area if a unit is given. */
function nearestLand(world: World, x: number, y: number, range: number, unit: Unit | null): [number, number] | null {
  const grid = world.grid;
  const region = unit ? grid.region(Math.floor(unit.x), Math.floor(unit.y)) : -1;
  const r = Math.ceil(range);
  let best: [number, number] | null = null;
  let bestDistance = range * range;
  for (let ty = Math.floor(y) - r; ty <= Math.floor(y) + r; ty++) {
    for (let tx = Math.floor(x) - r; tx <= Math.floor(x) + r; tx++) {
      if (!landAt(world, tx, ty)) continue;
      if (region >= 0 && grid.region(tx, ty) !== region) continue;
      const distance = (tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = [tx + 0.5, ty + 0.5];
      }
    }
  }
  return best;
}

/** Nearest open water tile center within range of (x, y). */
function nearestWater(world: World, x: number, y: number, range: number): [number, number] | null {
  const open = world.water.nearestOpen(Math.floor(x), Math.floor(y), range);
  return open ? [open[0] + 0.5, open[1] + 0.5] : null;
}
