// Fighting: picking targets, chasing, attacking, thrown rocks, damage and death.
//
// Each unit with an attack has at most one target (a unit or a building).
//   - A player's attack order sets it.
//   - Idle soldiers pick the nearest visible enemy within their aggro range,
//     and give up if the chase leads too far from where they were standing.
//   - A soldier that gets hit while idle hits back.
// In range: stop, face the target, attack whenever the cooldown allows.
// Out of range: walk toward it (re-pathing a few times a second, not every tick).
// Watchtowers shoot at the nearest enemy unit in range on their own.
// Damage, as in Empire Earth: the attack's damage, times its bonus against
// the target's class (spears +50% against infantry...), times any war cry
// bonus, minus the target's armor for that damage type (shock, pierce or
// arrow). A hit always does at least 1.

import { countBuildingDestroyed, countUnitDeath } from '../stats';
import { TICK_RATE } from '../../util/constants';
import { buildingType } from '../../data/buildings/index';
import { unitType } from '../../data/units/index';
import { directionFromVector } from '../direction';
import { issueMove, stopUnit } from './pathing-system';
import { approachPoint, distanceToArea } from './task-system';
import { NATURE, buildingHp, buildingStatsFor, removeBuilding, statsFor, statsOf } from '../world';
import type { Building, Projectile, Unit, World } from '../world';
import type { AttackType } from '../../data/units/types';
import { armorAgainst } from '../../data/units/types';
import { canSee, canSeeArea, canSeeUnit } from './visibility-system';
import { canReachUnit } from '../naval';
import { canHitUnit } from '../air';

/** Ticks between chase re-paths while the target keeps moving. */
const CHASE_REPATH_TICKS = 10;
/** An automatic chase gives up beyond this distance from where it started (tiles). */
const LEASH = 9;
/**
 * A chase that gets no closer over this many re-paths (6 seconds) gives up:
 * the target is somewhere the unit can't reach (an animal boxed in by trees,
 * an enemy across water).
 */
const CHASE_STALL_LIMIT = 12;
/** Idle soldiers look for targets every this many ticks (spread over units by id). */
const SCAN_TICKS = 5;
/** A projectile hits when this close to its target's center (tiles). */
const HIT_DISTANCE = 0.35;

export type Target = { unit: Unit; building: null } | { unit: null; building: Building };

/** Is `target` something this unit may attack? (an enemy's unit or building, or a live wild animal) */
function isHostile(attacker: Unit, owner: number): boolean {
  return owner !== attacker.owner;
}

function findTarget(world: World, unit: Unit): Target | null {
  const id = unit.attackTargetId;
  if (!id) return null;
  const target = world.units.get(id);
  if (target) {
    if (target.carcass || !isHostile(unit, target.owner) || !canReachUnit(unit, target)) return null;
    if (unitType(unit.kind).attack?.buildingsOnly) return null;
    // Only fight what your side can see (so units don't track enemies through the fog).
    if (!canSeeUnit(world, unit.owner, target)) return null;
    return { unit: target, building: null };
  }
  const building = world.buildings.get(id);
  if (building && isHostile(unit, building.owner)) return { unit: null, building };
  return null;
}

/** Distance between the edges of attacker and target, in tiles. */
function gap(unit: Unit, target: Target): number {
  if (target.unit) {
    const dx = target.unit.x - unit.x;
    const dy = target.unit.y - unit.y;
    return Math.sqrt(dx * dx + dy * dy) - unit.radius - target.unit.radius;
  }
  return distanceToArea(unit.x, unit.y, target.building) - unit.radius;
}

/** Sets an attack target (player order or automatic). */
export function setAttackTarget(unit: Unit, targetId: number, automatic: boolean): void {
  unit.attackTargetId = targetId;
  unit.autoTarget = automatic;
  unit.guardX = unit.x;
  unit.guardY = unit.y;
  unit.chaseTick = -1000;
  unit.chaseBest = Infinity;
  unit.chaseStalls = 0;
}

export function clearAttackTarget(unit: Unit): void {
  unit.attackTargetId = 0;
  unit.autoTarget = false;
}

/** Nearest visible enemy unit within the unit's aggro range (animals are left alone). */
function scanForEnemy(world: World, unit: Unit, range: number): Unit | null {
  const found: { unit: Unit | null; distance: number } = { unit: null, distance: range * range };
  world.spatial.forEachNear(unit.x, unit.y, range, (other) => {
    if (other.owner === unit.owner || other.owner === NATURE || other.carcass || !canReachUnit(unit, other)) return;
    const distance = (other.x - unit.x) ** 2 + (other.y - unit.y) ** 2;
    if (distance >= found.distance) return;
    if (!canSeeUnit(world, unit.owner, other)) return;
    found.distance = distance;
    found.unit = other;
  });
  return found.unit;
}

/** Idle rams go for enemy buildings this close (tiles from the building's edge). */
const RAM_SCAN_RANGE = 5;

/** Nearest visible enemy building within range of an idle ram. */
function scanForBuilding(world: World, unit: Unit, range: number): Building | null {
  let best: Building | null = null;
  let bestDistance = range;
  for (const building of world.buildings.values()) {
    if (building.owner === unit.owner) continue;
    const distance = distanceToArea(unit.x, unit.y, building);
    if (distance >= bestDistance || !canSeeArea(world, unit.owner, building.x, building.y, building.size)) continue;
    bestDistance = distance;
    best = building;
  }
  return best;
}

export function combatSystem(world: World): void {
  for (const unit of world.units.values()) {
    const type = statsOf(world, unit);
    const attack = type.attack;
    if (!attack || unit.carcass || unit.air) continue; // Planes fight in the air system.
    if (unit.attackCooldown > 0) unit.attackCooldown--;

    let target = findTarget(world, unit);
    if (!target && unit.attackTargetId) {
      // Target died, left sight or isn't hostile any more: stop chasing it.
      clearAttackTarget(unit);
      if (unit.order) stopUnit(unit);
    }

    // Idle soldiers look around for enemies.
    if (!target && type.aggroRange && !unit.order && !unit.task && !unit.cast && (world.tick + unit.id) % SCAN_TICKS === 0) {
      const enemy = scanForEnemy(world, unit, type.aggroRange);
      if (enemy) {
        setAttackTarget(unit, enemy.id, true);
        target = { unit: enemy, building: null };
      }
    }
    if (!target && attack.buildingsOnly && !unit.order && !unit.task && (world.tick + unit.id) % SCAN_TICKS === 0) {
      const building = scanForBuilding(world, unit, RAM_SCAN_RANGE);
      if (building) {
        setAttackTarget(unit, building.id, true);
        target = { unit: null, building };
      }
    }
    if (!target) continue;

    const distance = gap(unit, target);
    if (distance <= attack.range) {
      unit.chaseBest = Infinity;
      unit.chaseStalls = 0;
      if (unit.order) stopUnit(unit);
      const tx = target.unit ? target.unit.x : target.building.x + target.building.size / 2;
      const ty = target.unit ? target.unit.y : target.building.y + target.building.size / 2;
      if ((tx - unit.x) ** 2 + (ty - unit.y) ** 2 > 1e-6) unit.dir = directionFromVector(tx - unit.x, ty - unit.y);
      if (unit.attackCooldown === 0) {
        strikeTarget(world, unit, target);
        unit.attackCooldown = Math.round(attack.cooldown * TICK_RATE);
      }
      continue;
    }

    // Out of range: chase, unless an automatic chase has gone too far.
    if (unit.autoTarget && (unit.x - unit.guardX) ** 2 + (unit.y - unit.guardY) ** 2 > LEASH * LEASH) {
      clearAttackTarget(unit);
      issueMove(world, [unit], unit.guardX, unit.guardY);
      continue;
    }
    if (!unit.order || world.tick - unit.chaseTick >= CHASE_REPATH_TICKS) {
      unit.chaseTick = world.tick;
      if (distance < unit.chaseBest - 0.25) {
        unit.chaseBest = distance;
        unit.chaseStalls = 0;
      } else if (++unit.chaseStalls >= CHASE_STALL_LIMIT) {
        // Can't get there. Hunters drop the hunt too, or the task would pick it right back up.
        if (unit.task?.type === 'gather' && unit.task.targetId === unit.attackTargetId) unit.task = null;
        clearAttackTarget(unit);
        if (unit.order) stopUnit(unit);
        continue;
      }
      if (target.unit) {
        issueMove(world, [unit], target.unit.x, target.unit.y);
      } else {
        const point = approachPoint(world, unit, target.building);
        if (point) issueMove(world, [unit], point[0], point[1]);
        else clearAttackTarget(unit);
      }
    }
  }
}

/**
 * Damage one attack does to a unit: bonuses first (EE's per-unit matchup if
 * there is one, else the class bonus), then armor, at least 1.
 * Pass the current tick to count a Shield Wall the target is under.
 */
export function damageAgainst(attack: AttackType, target: Unit, multiplier: number, tick = -1): number {
  const type = unitType(target.kind);
  const bonus = attack.vs?.[type.id] ?? attack.bonus?.[type.class] ?? 1;
  const extra = tick >= 0 && tick < target.armorUntil ? target.armorBonus : 0;
  return Math.max(1, attack.damage * multiplier * bonus - armorAgainst(type.armor, attack.damageType) - extra);
}

/** War cry bonus (or Battle Cry penalty) as a multiplier (1 when none). */
export function damageMultiplier(world: World, unit: Unit): number {
  return world.tick < unit.buffUntil ? 1 + unit.buffBonus : 1;
}

/** One attack by a unit on its target (planes use it too, from the air system). */
export function strikeTarget(world: World, unit: Unit, target: Target): void {
  const attack = statsOf(world, unit).attack;
  if (!attack) return;
  const multiplier = damageMultiplier(world, unit);
  const unitDamage = target.unit ? damageAgainst(attack, target.unit, multiplier, world.tick) : 0;
  const buildingDamage = attack.damage * attack.vsBuildings * multiplier;
  if (attack.projectileSpeed) {
    const tx = target.unit ? target.unit.x : target.building.x + target.building.size / 2;
    const ty = target.unit ? target.unit.y : target.building.y + target.building.size / 2;
    throwAt(world, unit.owner, unit.id, unit.kind, unit.x, unit.y, target.unit ? target.unit.id : target.building.id, tx, ty, attack, unitDamage, buildingDamage);
    return;
  }
  if (target.unit) damageUnit(world, target.unit, unitDamage, unit);
  else damageBuilding(world, target.building, buildingDamage, unit.owner);
}

function throwAt(
  world: World,
  owner: number,
  attackerId: number,
  kind: number,
  x: number,
  y: number,
  targetId: number,
  tx: number,
  ty: number,
  attack: AttackType,
  damage: number,
  buildingDamage: number,
): void {
  const speed = attack.projectileSpeed ?? 10;
  const distance = Math.sqrt((tx - x) ** 2 + (ty - y) ** 2);
  const projectile: Projectile = { owner, attackerId, x, y, targetId, damage, buildingDamage, speed, splash: attack.splash ?? 0, kind };
  if (attack.groundAim) {
    projectile.aimX = tx;
    projectile.aimY = ty;
  }
  world.projectiles.push(projectile);
  world.events.shots.push({
    x,
    y,
    targetId,
    ticks: Math.max(1, Math.ceil((distance / speed) * TICK_RATE)),
    projectile: attack.projectile ?? 'rock',
  });
}

/** Watchtowers: shoot the nearest visible enemy unit in range. */
export function towerSystem(world: World): void {
  for (const building of world.buildings.values()) {
    if (!buildingType(building.kind).attack || !building.complete) continue;
    // Tower upgrades researched make it hit harder.
    const attack = buildingStatsFor(world, building.owner, building.kind).attack;
    if (!attack) continue;
    if (building.attackCooldown > 0) building.attackCooldown--;
    const half = building.size / 2;
    const cx = building.x + half;
    const cy = building.y + half;
    const reach = attack.range + half;

    let target = building.targetId ? world.units.get(building.targetId) : undefined;
    if (target && (target.carcass || !canHitUnit(attack, target) || !inTowerRange(target, cx, cy, reach) || !canSeeUnit(world, building.owner, target))) {
      target = undefined;
    }
    if (!target) {
      building.targetId = 0;
      if ((world.tick + building.id) % SCAN_TICKS !== 0) continue;
      const found: { unit: Unit | null; distance: number } = { unit: null, distance: Infinity };
      world.spatial.forEachNear(cx, cy, reach + 1, (other) => {
        if (other.owner === building.owner || other.owner === NATURE || other.carcass) return;
        if (!canHitUnit(attack, other) || !inTowerRange(other, cx, cy, reach)) return;
        const distance = (other.x - cx) ** 2 + (other.y - cy) ** 2;
        if (distance >= found.distance || !canSeeUnit(world, building.owner, other)) return;
        found.distance = distance;
        found.unit = other;
      });
      if (!found.unit) continue;
      target = found.unit;
      building.targetId = target.id;
    }
    if (building.attackCooldown > 0) continue;
    // Shoots from the top of the tower.
    throwAt(world, building.owner, building.id, -1, cx, cy, target.id, target.x, target.y, attack, damageAgainst(attack, target, 1, world.tick), 0);
    building.attackCooldown = Math.round(attack.cooldown * TICK_RATE);
  }
}

function inTowerRange(unit: Unit, cx: number, cy: number, reach: number): boolean {
  const limit = reach + unit.radius;
  return (unit.x - cx) ** 2 + (unit.y - cy) ** 2 <= limit * limit;
}

/** Flies projectiles toward their targets. A projectile whose target is gone just disappears. */
export function projectileSystem(world: World): void {
  const flying = world.projectiles;
  world.projectiles = [];
  for (const projectile of flying) {
    if (projectile.aimX !== undefined && projectile.aimY !== undefined) {
      if (flyToGround(world, projectile, projectile.aimX, projectile.aimY)) world.projectiles.push(projectile);
      continue;
    }
    const unit = world.units.get(projectile.targetId);
    const building = unit ? undefined : world.buildings.get(projectile.targetId);
    if ((!unit || unit.carcass) && !building) continue;
    const tx = unit ? unit.x : (building as Building).x + (building as Building).size / 2;
    const ty = unit ? unit.y : (building as Building).y + (building as Building).size / 2;
    const dx = tx - projectile.x;
    const dy = ty - projectile.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const step = projectile.speed / TICK_RATE;
    const reach = building ? building.size / 2 : HIT_DISTANCE;
    if (distance - step <= reach) {
      if (projectile.splash > 0) splash(world, projectile, tx, ty);
      if (unit) {
        damageUnit(world, unit, projectile.damage, world.units.get(projectile.attackerId) ?? null, projectile.owner);
        // Shot by a tower: idle soldiers go after the tower.
        const tower = world.buildings.get(projectile.attackerId);
        if (tower && world.units.has(unit.id)) provoke(unit, tower.id, tower.owner);
      } else {
        damageBuilding(world, building as Building, projectile.buildingDamage, projectile.owner);
      }
      continue;
    }
    projectile.x += (dx / distance) * step;
    projectile.y += (dy / distance) * step;
    world.projectiles.push(projectile);
  }
}

/** A battleship's shot: lands where the target stood. Returns true while still flying. */
function flyToGround(world: World, projectile: Projectile, tx: number, ty: number): boolean {
  const dx = tx - projectile.x;
  const dy = ty - projectile.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  const step = projectile.speed / TICK_RATE;
  if (distance - step > HIT_DISTANCE) {
    projectile.x += (dx / distance) * step;
    projectile.y += (dy / distance) * step;
    return true;
  }
  if (projectile.splash > 0) splash(world, projectile, tx, ty);
  const unit = world.units.get(projectile.targetId);
  const building = unit ? undefined : world.buildings.get(projectile.targetId);
  if (unit && !unit.carcass) {
    // Hit only if it is still about where it was aimed at.
    if ((unit.x - tx) ** 2 + (unit.y - ty) ** 2 <= (GROUND_HIT + unit.radius) ** 2) {
      damageUnit(world, unit, projectile.damage, world.units.get(projectile.attackerId) ?? null, projectile.owner);
    }
  } else if (building) {
    damageBuilding(world, building, projectile.buildingDamage, projectile.owner);
  }
  return false;
}

/** A ground-aimed shot still hits a target this close to the aim point (tiles, plus its radius). */
const GROUND_HIT = 0.4;

/**
 * Siege stones: every other enemy unit within the splash radius of where it
 * lands takes half the damage the thrower would do to it.
 */
function splash(world: World, projectile: Projectile, x: number, y: number): void {
  const attack = projectile.kind >= 0 ? statsFor(world, projectile.owner, projectile.kind).attack : undefined;
  if (!attack) return;
  world.events.effects.push({ kind: 'splash', x, y });
  const radius = projectile.splash;
  const victims: Unit[] = [];
  world.spatial.forEachNear(x, y, radius + 1, (other) => {
    if (other.id === projectile.targetId || other.owner === projectile.owner || other.owner === NATURE || other.carcass) return;
    if (other.air) return; // Blasts on the ground don't reach planes.
    if ((other.x - x) ** 2 + (other.y - y) ** 2 <= (radius + other.radius) ** 2) victims.push(other);
  });
  victims.sort((a, b) => a.id - b.id); // The spatial hash visits in any order.
  for (const victim of victims) {
    if (world.units.has(victim.id)) damageUnit(world, victim, damageAgainst(attack, victim, 0.5, world.tick), null, projectile.owner);
  }
}

/** Plague: sick units lose health every second until it wears off. */
export function plagueSystem(world: World): void {
  if (world.tick % TICK_RATE !== 0) return;
  for (const unit of [...world.units.values()]) {
    if (unit.carcass || world.tick >= unit.plagueUntil) continue;
    unit.hp -= unit.plagueDps;
    if (unit.hp <= 0) killUnit(world, unit, unit.plagueOwner);
  }
}

/**
 * Hurts a unit. Armor takes off a flat amount, but every hit does at least 1.
 * An idle soldier that gets hit fights back.
 */
export function damageUnit(world: World, unit: Unit, damage: number, attacker: Unit | null, attackerOwner = attacker?.owner ?? 0): void {
  if (unit.carcass) return;
  unit.hp -= Math.max(1, damage);
  if (unit.hp <= 0) {
    killUnit(world, unit, attackerOwner);
    return;
  }
  if (attacker) provoke(unit, attacker.id, attacker.owner);
}

/** An idle soldier that gets hit goes after whoever hit it. */
function provoke(unit: Unit, attackerId: number, attackerOwner: number): void {
  const type = unitType(unit.kind);
  if (type.attack && type.aggroRange && !unit.attackTargetId && !unit.order && !unit.task && !unit.cast && attackerOwner !== unit.owner) {
    setAttackTarget(unit, attackerId, true);
  }
}

export function damageBuilding(world: World, building: Building, damage: number, attackerOwner: number): void {
  building.damage += damage;
  if (buildingHp(building) <= 0) {
    countBuildingDestroyed(world, building, attackerOwner);
    removeBuilding(world, building);
  }
}

/** Animals become carcasses (food to gather); everyone else is removed. */
export function killUnit(world: World, unit: Unit, killerOwner = 0): void {
  const type = unitType(unit.kind);
  countUnitDeath(world, unit, killerOwner, type.animal !== undefined);
  if (type.animal) {
    stopUnit(unit);
    unit.hp = 0;
    unit.carcass = true;
    unit.food = type.animal.food;
    return;
  }
  // A transport that sinks takes everyone aboard down with it.
  for (const passenger of unit.cargo) countUnitDeath(world, passenger, killerOwner, false);
  unit.cargo = [];
  world.units.delete(unit.id);
  world.events.deaths.push(unit.id);
}

/** True if the player can see any part of the target (used for attack orders). */
export function canSeeTarget(world: World, playerId: number, targetId: number): boolean {
  const unit = world.units.get(targetId);
  if (unit) return canSeeUnit(world, playerId, unit);
  const building = world.buildings.get(targetId);
  return building ? canSeeArea(world, playerId, building.x, building.y, building.size) : false;
}

/** Building health as a whole number, for snapshots and tests. */
export function buildingHealth(building: Building): number {
  return Math.max(0, Math.ceil(buildingHp(building)));
}

/** Full health of a building (with its owner's research and wonders). */
export function buildingMaxHp(building: Building): number {
  return building.maxHp;
}
