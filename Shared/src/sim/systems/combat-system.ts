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
// Damage: the attack's damage, times its bonus against animals or heroes,
// times any war cry bonus.

import { TICK_RATE } from '../../util/constants';
import { buildingType } from '../../data/buildings/index';
import { unitType } from '../../data/units/index';
import { directionFromVector } from '../direction';
import { issueMove, stopUnit } from './pathing-system';
import { approachPoint, distanceToArea } from './task-system';
import { NATURE, buildingHp, removeBuilding } from '../world';
import type { Building, Unit, World } from '../world';
import type { AttackType } from '../../data/units/types';
import { canSee, canSeeArea } from './visibility-system';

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

type Target = { unit: Unit; building: null } | { unit: null; building: Building };

/** Is `target` something this unit may attack? (an enemy's unit or building, or a live wild animal) */
function isHostile(attacker: Unit, owner: number): boolean {
  return owner !== attacker.owner;
}

function findTarget(world: World, unit: Unit): Target | null {
  const id = unit.attackTargetId;
  if (!id) return null;
  const target = world.units.get(id);
  if (target) {
    if (target.carcass || !isHostile(unit, target.owner)) return null;
    // Only fight what your side can see (so units don't track enemies through the fog).
    if (!canSee(world, unit.owner, target.x, target.y)) return null;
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
    if (other.owner === unit.owner || other.owner === NATURE || other.carcass) return;
    const distance = (other.x - unit.x) ** 2 + (other.y - unit.y) ** 2;
    if (distance >= found.distance) return;
    if (!canSee(world, unit.owner, other.x, other.y)) return;
    found.distance = distance;
    found.unit = other;
  });
  return found.unit;
}

export function combatSystem(world: World): void {
  for (const unit of world.units.values()) {
    const type = unitType(unit.kind);
    const attack = type.attack;
    if (!attack || unit.carcass) continue;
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
        strike(world, unit, target);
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

/** Damage one attack does to a unit (before armor), with bonuses. */
export function damageAgainst(attack: AttackType, target: Unit, multiplier: number): number {
  const type = unitType(target.kind);
  let damage = attack.damage * multiplier;
  if (type.animal && attack.bonus?.animal) damage *= attack.bonus.animal;
  if (type.hero && attack.bonus?.hero) damage *= attack.bonus.hero;
  return damage;
}

/** War cry bonus as a multiplier (1 when none). */
export function damageMultiplier(world: World, unit: Unit): number {
  return world.tick < unit.buffUntil ? 1 + unit.buffBonus : 1;
}

function strike(world: World, unit: Unit, target: Target): void {
  const attack = unitType(unit.kind).attack;
  if (!attack) return;
  const multiplier = damageMultiplier(world, unit);
  const unitDamage = target.unit ? damageAgainst(attack, target.unit, multiplier) : 0;
  const buildingDamage = attack.damage * attack.vsBuildings * multiplier;
  if (attack.projectileSpeed) {
    const tx = target.unit ? target.unit.x : target.building.x + target.building.size / 2;
    const ty = target.unit ? target.unit.y : target.building.y + target.building.size / 2;
    throwAt(world, unit.owner, unit.id, unit.x, unit.y, target.unit ? target.unit.id : target.building.id, tx, ty, attack, unitDamage, buildingDamage);
    return;
  }
  if (target.unit) damageUnit(world, target.unit, unitDamage, unit);
  else damageBuilding(world, target.building, buildingDamage);
}

function throwAt(
  world: World,
  owner: number,
  attackerId: number,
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
  world.projectiles.push({ owner, attackerId, x, y, targetId, damage, buildingDamage, speed });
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
    const attack = buildingType(building.kind).attack;
    if (!attack || !building.complete) continue;
    if (building.attackCooldown > 0) building.attackCooldown--;
    const half = building.size / 2;
    const cx = building.x + half;
    const cy = building.y + half;
    const reach = attack.range + half;

    let target = building.targetId ? world.units.get(building.targetId) : undefined;
    if (target && (target.carcass || !inTowerRange(target, cx, cy, reach) || !canSee(world, building.owner, target.x, target.y))) {
      target = undefined;
    }
    if (!target) {
      building.targetId = 0;
      if ((world.tick + building.id) % SCAN_TICKS !== 0) continue;
      const found: { unit: Unit | null; distance: number } = { unit: null, distance: Infinity };
      world.spatial.forEachNear(cx, cy, reach + 1, (other) => {
        if (other.owner === building.owner || other.owner === NATURE || other.carcass) return;
        if (!inTowerRange(other, cx, cy, reach)) return;
        const distance = (other.x - cx) ** 2 + (other.y - cy) ** 2;
        if (distance >= found.distance || !canSee(world, building.owner, other.x, other.y)) return;
        found.distance = distance;
        found.unit = other;
      });
      if (!found.unit) continue;
      target = found.unit;
      building.targetId = target.id;
    }
    if (building.attackCooldown > 0) continue;
    // Shoots from the top of the tower.
    throwAt(world, building.owner, building.id, cx, cy, target.id, target.x, target.y, attack, damageAgainst(attack, target, 1), 0);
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
      if (unit) {
        damageUnit(world, unit, projectile.damage, world.units.get(projectile.attackerId) ?? null);
        // Shot by a tower: idle soldiers go after the tower.
        const tower = world.buildings.get(projectile.attackerId);
        if (tower && world.units.has(unit.id)) provoke(unit, tower.id, tower.owner);
      } else {
        damageBuilding(world, building as Building, projectile.buildingDamage);
      }
      continue;
    }
    projectile.x += (dx / distance) * step;
    projectile.y += (dy / distance) * step;
    world.projectiles.push(projectile);
  }
}

/**
 * Hurts a unit. Armor takes off a flat amount, but every hit does at least 1.
 * An idle soldier that gets hit fights back.
 */
export function damageUnit(world: World, unit: Unit, damage: number, attacker: Unit | null): void {
  if (unit.carcass) return;
  const type = unitType(unit.kind);
  unit.hp -= Math.max(1, damage - type.armor);
  if (unit.hp <= 0) {
    killUnit(world, unit);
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

export function damageBuilding(world: World, building: Building, damage: number): void {
  building.damage += damage;
  if (buildingHp(building) <= 0) removeBuilding(world, building);
}

/** Animals become carcasses (food to gather); everyone else is removed. */
export function killUnit(world: World, unit: Unit): void {
  const type = unitType(unit.kind);
  if (type.animal) {
    stopUnit(unit);
    unit.hp = 0;
    unit.carcass = true;
    unit.food = type.animal.food;
    return;
  }
  world.units.delete(unit.id);
  world.events.deaths.push(unit.id);
}

/** True if the player can see any part of the target (used for attack orders). */
export function canSeeTarget(world: World, playerId: number, targetId: number): boolean {
  const unit = world.units.get(targetId);
  if (unit) return canSee(world, playerId, unit.x, unit.y);
  const building = world.buildings.get(targetId);
  return building ? canSeeArea(world, playerId, building.x, building.y, building.size) : false;
}

/** Building health as a whole number, for snapshots and tests. */
export function buildingHealth(building: Building): number {
  return Math.max(0, Math.ceil(buildingHp(building)));
}

/** Max health of a building type (finished). */
export function buildingMaxHp(building: Building): number {
  return buildingType(building.kind).hp;
}
