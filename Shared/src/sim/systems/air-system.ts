// Flies planes: sorties, attacks from the air, flying home, landing and
// rearming. See sim/air.ts for the rules. Runs after the combat system,
// which leaves planes to this one.

import { TICK_RATE } from '../../util/constants';
import { directionFromVector } from '../direction';
import { NATURE, statsOf } from '../world';
import type { Building, Unit, World } from '../world';
import { canReachUnit } from '../naval';
import { fullAmmo, fullFuel, homeAirport, nearestAirport, placeParked } from '../air';
import { canSeeArea, canSeeUnit } from './visibility-system';
import { killUnit, strikeTarget } from './combat-system';
import type { Target } from './combat-system';
import { distanceToArea } from './task-system';

/** A plane turns for home with this many seconds of fuel to spare. */
const RESERVE_SECONDS = 4;
/** Close enough to the Airport to land (tiles). */
const LANDING_DISTANCE = 0.6;
/** Circles over its goal at this radius (tiles), and over a target at ORBIT_TARGET. */
const ORBIT_GOAL = 2.5;
const ORBIT_TARGET = 1.2;
/** Planes look for something to attack this far around their goal (tiles). */
const GOAL_SEARCH = 5;
/** Looks around every this many ticks (spread over planes by id). */
const SCAN_TICKS = 5;

export function airSystem(world: World): void {
  for (const unit of [...world.units.values()]) {
    const air = unit.air;
    if (!air || !world.units.has(unit.id)) continue;
    const type = statsOf(world, unit);
    if (unit.attackCooldown > 0) unit.attackCooldown--;

    if (air.mode === 'parked') {
      const home = homeAirport(world, unit);
      if (!home) {
        // The Airport fell with the plane on it.
        killUnit(world, unit, 0);
        continue;
      }
      if (air.rearm > 0) air.rearm--;
      placeParked(world, unit, home);
      if (air.queued && air.rearm === 0) {
        air.queued = false;
        air.mode = 'sortie';
      }
      continue;
    }

    air.fuel--;
    if (air.fuel <= 0) {
      killUnit(world, unit, 0); // Out of fuel: it crashes.
      continue;
    }
    let home = homeAirport(world, unit);
    if (!home) {
      home = nearestAirport(world, unit);
      air.homeId = home?.id ?? 0;
    }

    if (air.mode === 'sortie') {
      const homeTicks = home ? (distanceTo(unit, home) / Math.max(0.1, type.speed)) * TICK_RATE + RESERVE_SECONDS * TICK_RATE : 0;
      if (air.ammo === 0 || (home && air.fuel <= homeTicks)) {
        air.mode = 'returning';
        unit.attackTargetId = 0;
      }
    }

    if (air.mode === 'returning') {
      if (!home) {
        // Nowhere to land: circle until the fuel runs out (or an Airport goes up).
        orbit(unit, air.goalX, air.goalY, ORBIT_GOAL, type.speed, world.map.size);
        continue;
      }
      const half = home.size / 2;
      const cx = home.x + half;
      const cy = home.y + half;
      if (flyTo(unit, cx, cy, type.speed, world.map.size)) {
        air.mode = 'parked';
        air.fuel = fullFuel(unit.kind);
        air.ammo = fullAmmo(unit.kind);
        air.rearm = Math.round((type.air?.rearm ?? 0) * TICK_RATE);
        air.goalX = cx;
        air.goalY = cy;
        unit.attackTargetId = 0;
        placeParked(world, unit, home);
      }
      continue;
    }

    // Out on a sortie.
    const attack = type.attack;
    let target = attack ? currentTarget(world, unit) : null;
    if (!target && attack && (world.tick + unit.id) % SCAN_TICKS === 0) {
      target = findTarget(world, unit, attack.buildingsOnly !== true);
      if (target) {
        unit.attackTargetId = target.unit ? target.unit.id : target.building.id;
        unit.autoTarget = true;
      }
    }
    if (!target || !attack) {
      unit.attackTargetId = 0;
      // Bombers don't loiter: with nothing left to bomb where they were sent, they fly home.
      const overGoal = Math.hypot(unit.x - air.goalX, unit.y - air.goalY) <= ORBIT_GOAL * 1.5;
      if (air.ammo >= 0 && overGoal && (world.tick + unit.id) % SCAN_TICKS === 0) {
        air.mode = 'returning';
        continue;
      }
      orbit(unit, air.goalX, air.goalY, ORBIT_GOAL, type.speed, world.map.size);
      continue;
    }
    const tx = target.unit ? target.unit.x : target.building.x + target.building.size / 2;
    const ty = target.unit ? target.unit.y : target.building.y + target.building.size / 2;
    const gap = target.unit
      ? Math.hypot(tx - unit.x, ty - unit.y) - unit.radius - target.unit.radius
      : distanceToArea(unit.x, unit.y, target.building) - unit.radius;
    if (gap > attack.range) {
      flyTo(unit, tx, ty, type.speed, world.map.size);
      continue;
    }
    // In range: keep flying, circling the target, and fire when ready.
    orbit(unit, tx, ty, Math.min(ORBIT_TARGET + unit.radius, Math.max(0.3, attack.range * 0.6)), type.speed, world.map.size);
    if (unit.attackCooldown === 0) {
      strikeTarget(world, unit, target);
      unit.attackCooldown = Math.max(1, Math.round(attack.cooldown * TICK_RATE));
      if (air.ammo > 0) air.ammo--;
    }
  }
}

function distanceTo(unit: Unit, building: Building): number {
  const half = building.size / 2;
  return Math.hypot(building.x + half - unit.x, building.y + half - unit.y);
}

/** The plane's current target, if it can still hit it and its side can see it. */
function currentTarget(world: World, unit: Unit): Target | null {
  const id = unit.attackTargetId;
  if (!id) return null;
  const target = world.units.get(id);
  if (target) {
    if (target.carcass || target.owner === unit.owner || target.owner === NATURE || !canReachUnit(unit, target)) return null;
    if (!canSeeUnit(world, unit.owner, target)) return null;
    if (statsOf(world, unit).attack?.buildingsOnly) return null;
    return { unit: target, building: null };
  }
  const building = world.buildings.get(id);
  if (building && building.owner !== unit.owner && (statsOf(world, unit).attack?.vsBuildings ?? 0) > 0) return { unit: null, building };
  return null;
}

/**
 * Something to attack around the sortie's goal (or around the plane, if it is
 * nearer): the nearest enemy unit it can hit, else (planes that hurt
 * buildings, as bombers do) the nearest enemy building.
 */
function findTarget(world: World, unit: Unit, units: boolean): Target | null {
  const air = unit.air;
  if (!air) return null;
  const type = statsOf(world, unit);
  const range = Math.max(GOAL_SEARCH, type.aggroRange ?? 0);
  const centers: Array<[number, number]> = [[air.goalX, air.goalY], [unit.x, unit.y]];
  let best: Unit | null = null;
  let bestDistance = Infinity;
  if (units) {
    for (const [cx, cy] of centers) {
      world.spatial.forEachNear(cx, cy, range, (other) => {
        if (other.owner === unit.owner || other.owner === NATURE || other.carcass || !canReachUnit(unit, other)) return;
        if ((other.x - cx) ** 2 + (other.y - cy) ** 2 > range * range) return;
        const distance = (other.x - unit.x) ** 2 + (other.y - unit.y) ** 2;
        if (distance > bestDistance || (distance === bestDistance && best && other.id > best.id)) return;
        if (!canSeeUnit(world, unit.owner, other)) return;
        bestDistance = distance;
        best = other;
      });
    }
  }
  if (best) return { unit: best, building: null };
  if ((type.attack?.vsBuildings ?? 0) <= 0) return null;
  let bestBuilding: Building | null = null;
  let bestBuildingDistance = GOAL_SEARCH;
  for (const building of world.buildings.values()) {
    if (building.owner === unit.owner) continue;
    const distance = distanceToArea(air.goalX, air.goalY, building);
    if (distance >= bestBuildingDistance || !canSeeArea(world, unit.owner, building.x, building.y, building.size)) continue;
    bestBuildingDistance = distance;
    bestBuilding = building;
  }
  return bestBuilding ? { unit: null, building: bestBuilding } : null;
}

/** Flies straight toward (x, y). True once there. */
function flyTo(unit: Unit, x: number, y: number, speed: number, mapSize: number): boolean {
  const dx = x - unit.x;
  const dy = y - unit.y;
  const distance = Math.hypot(dx, dy);
  const step = speed / TICK_RATE;
  unit.prevX = unit.x;
  unit.prevY = unit.y;
  if (distance <= Math.max(step, LANDING_DISTANCE)) {
    unit.x = x;
    unit.y = y;
    return true;
  }
  unit.x = clamp(unit.x + (dx / distance) * step, mapSize);
  unit.y = clamp(unit.y + (dy / distance) * step, mapSize);
  unit.dir = directionFromVector(dx, dy);
  return false;
}

/** Circles (x, y) at this radius, flying at its usual speed. */
function orbit(unit: Unit, x: number, y: number, radius: number, speed: number, mapSize: number): void {
  const air = unit.air;
  if (!air) return;
  const away = Math.hypot(unit.x - x, unit.y - y);
  if (away > radius * 1.5) {
    flyTo(unit, x, y, speed, mapSize);
    return;
  }
  air.angle = Math.atan2(unit.y - y, unit.x - x) + (speed / TICK_RATE) / Math.max(0.3, radius);
  const px = x + Math.cos(air.angle) * radius;
  const py = y + Math.sin(air.angle) * radius;
  const dx = px - unit.x;
  const dy = py - unit.y;
  const distance = Math.hypot(dx, dy);
  const step = speed / TICK_RATE;
  unit.prevX = unit.x;
  unit.prevY = unit.y;
  if (distance > 1e-6) {
    const move = Math.min(step, distance);
    unit.x = clamp(unit.x + (dx / distance) * move, mapSize);
    unit.y = clamp(unit.y + (dy / distance) * move, mapSize);
    unit.dir = directionFromVector(dx, dy);
  }
}

function clamp(value: number, mapSize: number): number {
  return Math.min(mapSize - 0.01, Math.max(0.01, value));
}
