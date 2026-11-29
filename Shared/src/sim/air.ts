// Planes, as in Empire Earth: built at an Airport, they wait there until sent
// on a sortie. Out on a sortie a plane flies straight to where it was sent
// (planes need no paths and bump into nothing), attacks what it was sent at
// or what it finds there, and circles while it has nothing to do. When its
// fuel is down to what it needs to get home, or its bombs are gone, it flies
// back to its Airport (or the nearest one left) and lands to refuel and
// rearm. A plane with no Airport to go back to crashes when its fuel runs
// out, and planes parked at an Airport are lost with it.
//
// Only attacks marked hitsAir reach a plane in the air (fighters and
// anti-aircraft), and airOnly attacks reach nothing else. Parked planes
// can't be attacked (they're in the hangar): destroy the Airport instead.

import { TICK_RATE } from '../util/constants';
import { buildingType } from '../data/buildings/index';
import { unitType } from '../data/units/index';
import type { AttackType } from '../data/units/types';
import type { Building, Unit, World } from './world';

/** Is this a plane (it has a sortie state)? */
export function isPlane(unit: Unit): boolean {
  return unit.air !== null;
}

/** A plane in the air (out on a sortie or flying home). */
export function isFlying(unit: Unit): boolean {
  return unit.air !== null && unit.air.mode !== 'parked';
}

/** A plane waiting at its Airport. */
export function isParked(unit: Unit): boolean {
  return unit.air !== null && unit.air.mode === 'parked';
}

/** Can this attack hit that unit at all, as far as the air goes (and EE's 0-damage pairs)? */
export function canHitUnit(attack: AttackType, target: Unit): boolean {
  if (target.air) return target.air.mode !== 'parked' && attack.hitsAir === true;
  if (attack.airOnly) return false;
  return attack.vs?.[unitType(target.kind).id] !== 0;
}

/** Full tanks, in ticks. */
export function fullFuel(kind: number): number {
  return Math.round((unitType(kind).air?.fuel ?? 0) * TICK_RATE);
}

/** A full load (-1 = unlimited). */
export function fullAmmo(kind: number): number {
  return unitType(kind).air?.ammo ?? -1;
}

/** Fuel left as a whole percentage (for snapshots). */
export function fuelPercent(unit: Unit): number {
  if (!unit.air) return 0;
  return Math.max(0, Math.min(100, Math.round((unit.air.fuel / Math.max(1, fullFuel(unit.kind))) * 100)));
}

/** Where the n-th parked plane sits on an Airport (spread over its apron). */
export function parkingSpot(building: Building, index: number): [number, number] {
  const size = building.size;
  const slot = index % (size * size);
  return [building.x + 0.5 + (slot % size), building.y + 0.5 + Math.floor(slot / size)];
}

/** A new plane: parked at the Airport that built it, fuelled and armed. */
export function parkNewPlane(world: World, unit: Unit, airport: Building): void {
  unit.air = {
    mode: 'parked',
    homeId: airport.id,
    fuel: fullFuel(unit.kind),
    ammo: fullAmmo(unit.kind),
    rearm: 0,
    goalX: unit.x,
    goalY: unit.y,
    queued: false,
    angle: 0,
  };
  placeParked(world, unit, airport);
}

/** Puts a parked plane on its spot on the Airport's apron. */
export function placeParked(world: World, unit: Unit, airport: Building): void {
  let index = 0;
  for (const other of world.units.values()) {
    if (other === unit) break;
    if (other.air?.mode === 'parked' && other.air.homeId === airport.id) index++;
  }
  const [x, y] = parkingSpot(airport, index);
  unit.x = x;
  unit.y = y;
  unit.prevX = x;
  unit.prevY = y;
}

/** The nearest finished Airport of the plane's owner, or null. */
export function nearestAirport(world: World, unit: Unit): Building | null {
  let best: Building | null = null;
  let bestDistance = Infinity;
  for (const building of world.buildings.values()) {
    if (building.owner !== unit.owner || !building.complete || !buildingType(building.kind).airport) continue;
    const half = building.size / 2;
    const distance = (building.x + half - unit.x) ** 2 + (building.y + half - unit.y) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = building;
    }
  }
  return best;
}

/** The plane's own Airport if it still stands and is still its owner's. */
export function homeAirport(world: World, unit: Unit): Building | null {
  const home = unit.air ? world.buildings.get(unit.air.homeId) : undefined;
  return home && home.owner === unit.owner && home.complete ? home : null;
}

/**
 * Sends planes on a sortie to (x, y), at a target if one is given. A plane
 * still rearming takes off as soon as it's ready; one already flying turns
 * to the new goal (a plane flying home keeps going if it is out of bombs).
 */
export function launchSortie(planes: Unit[], x: number, y: number, targetId: number): void {
  for (const unit of planes) {
    const air = unit.air;
    if (!air) continue;
    air.goalX = x;
    air.goalY = y;
    unit.attackTargetId = targetId;
    unit.autoTarget = false;
    if (air.mode === 'parked') {
      if (air.rearm > 0) air.queued = true;
      else air.mode = 'sortie';
    } else if (air.mode === 'returning' && air.ammo !== 0 && air.fuel > fullFuel(unit.kind) / 3) {
      air.mode = 'sortie';
    }
  }
}

/** Calls planes home (the Stop order). A parked plane cancels a sortie waiting for it. */
export function recallPlanes(planes: Unit[]): void {
  for (const unit of planes) {
    const air = unit.air;
    if (!air) continue;
    unit.attackTargetId = 0;
    unit.autoTarget = false;
    if (air.mode === 'parked') air.queued = false;
    else air.mode = 'returning';
  }
}
