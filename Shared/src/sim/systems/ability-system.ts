// Abilities and healing.
//
// Lightning: ordered at a point (no unit has it now; kept for later eras).
// The caster walks until the point is in range, then strikes it: every
// enemy unit in the circle takes the damage (armor doesn't help), buildings
// take building damage. Your own units are never hurt.
// War Cry (Warrior, Warlord): used at once. Your units nearby, the hero
// too, do extra damage for a while.
// Convert (Priest): ordered at a point. The enemy unit nearest the point
// (not a hero) joins your side, as with EE's priests.
// Shield Wall: used at once (no unit has it now). Your units nearby take
// less damage (armor against everything) for a while.
// Plague (Prophet): ordered at a point. Enemy units in the circle lose
// health every second for a while, whatever their armor.
// Rally: used at once. Your units nearby get back half their health.
// Battle Cry (Strategist, Marshal): used at once. Enemy units nearby do less
// damage for a while.
// Healing (Strategist, Marshal, Hospital): on its own, every second, heals
// the most hurt of your units in range.
// A University keeps your units near it from being converted. A Temple
// recharges your priests and prophets near it twice as fast. The Tower of
// Babylon makes a conversion take every enemy in the circle.

import { TICK_RATE } from '../../util/constants';
import { unitType } from '../../data/units/index';
import type { AbilityType } from '../../data/units/types';
import { issueMove, stopUnit } from './pathing-system';
import { distanceToArea } from './task-system';
import { clearAttackTarget, damageBuilding, killUnit } from './combat-system';
import { countConversion } from '../stats';
import { buildingType } from '../../data/buildings/index';
import { NATURE, buildingStatsFor, hasWonder, statsOf } from '../world';
import { directionFromVector } from '../direction';
import type { Building, Unit, World } from '../world';

/** Ticks between re-issuing the walk toward a cast point. */
const CAST_REPATH_TICKS = 20;

export function abilitySystem(world: World): void {
  for (const building of world.buildings.values()) {
    if (building.complete && buildingType(building.kind).heal) healFromBuilding(world, building);
  }
  for (const unit of [...world.units.values()]) {
    if (!world.units.has(unit.id)) continue;
    const type = statsOf(world, unit);
    if (unit.abilityCooldown > 0) unit.abilityCooldown--;
    if (unit.abilityCooldown > 0 && type.class === 'priest' && nearOwn(world, unit, 'recharges')) unit.abilityCooldown--;
    if (type.heal) heal(world, unit);
    const ability = type.ability;
    if (!ability || !unit.cast) continue;

    const dx = unit.cast.x - unit.x;
    const dy = unit.cast.y - unit.y;
    if (dx * dx + dy * dy > ability.range * ability.range) {
      // Walk closer. If a walk ended short of range, try again now and then (not every tick).
      if (!unit.order && (unit.chaseTick < 0 || world.tick - unit.chaseTick >= CAST_REPATH_TICKS)) {
        unit.chaseTick = world.tick;
        issueMove(world, [unit], unit.cast.x, unit.cast.y);
      }
      continue;
    }
    if (unit.order) stopUnit(unit);
    if (dx * dx + dy * dy > 1e-6) unit.dir = directionFromVector(dx, dy);
    if (unit.abilityCooldown > 0) continue; // Waits in place until it's ready.
    useAbility(world, unit, ability, unit.cast.x, unit.cast.y);
    unit.cast = null;
  }
}

/** Orders an ability. Point abilities walk into range first; others happen right away. */
export function orderAbility(world: World, unit: Unit, x: number, y: number): boolean {
  const ability = statsOf(world, unit).ability;
  if (!ability || unit.abilityCooldown > 0) return false;
  if (ability.range > 0) {
    unit.cast = { x, y };
    unit.chaseTick = -1000;
    return true;
  }
  useAbility(world, unit, ability, unit.x, unit.y);
  return true;
}

export function useAbility(world: World, unit: Unit, ability: AbilityType, x: number, y: number): void {
  unit.abilityCooldown = Math.round(ability.cooldown * TICK_RATE);
  if (ability.id === 'lightning') {
    world.events.effects.push({ kind: 'lightning', x, y });
    const radius = ability.radius;
    const victims: Unit[] = [];
    world.spatial.forEachNear(x, y, radius + 0.5, (other) => {
      if (other.owner === unit.owner || other.carcass) return;
      if ((other.x - x) ** 2 + (other.y - y) ** 2 <= (radius + other.radius) ** 2) victims.push(other);
    });
    // The spatial hash may visit in any order; sort so results are deterministic.
    victims.sort((a, b) => a.id - b.id);
    for (const victim of victims) {
      if (!world.units.has(victim.id)) continue;
      victim.hp -= ability.damage ?? 0;
      if (victim.hp <= 0) killUnit(world, victim, unit.owner);
    }
    for (const building of [...world.buildings.values()]) {
      if (building.owner === unit.owner) continue;
      if (distanceToArea(x, y, building) <= radius) damageBuilding(world, building, ability.buildingDamage ?? 0, unit.owner);
    }
    return;
  }
  if (ability.id === 'warcry') {
    world.events.effects.push({ kind: 'warcry', x, y });
    const until = world.tick + Math.round((ability.duration ?? 0) * TICK_RATE);
    const bonus = ability.damageBonus ?? 0;
    world.spatial.forEachNear(x, y, ability.radius, (other) => {
      if (other.owner !== unit.owner) return;
      if ((other.x - x) ** 2 + (other.y - y) ** 2 > ability.radius * ability.radius) return;
      other.buffUntil = until;
      other.buffBonus = bonus;
    });
    unit.buffUntil = until;
    unit.buffBonus = bonus;
    return;
  }
  if (ability.id === 'shield_wall') {
    world.events.effects.push({ kind: 'shield', x, y });
    const until = world.tick + Math.round((ability.duration ?? 0) * TICK_RATE);
    for (const other of friendsNear(world, unit, x, y, ability.radius)) {
      other.armorUntil = until;
      other.armorBonus = ability.armorBonus ?? 0;
    }
    return;
  }
  if (ability.id === 'battle_cry') {
    world.events.effects.push({ kind: 'battle_cry', x, y });
    const until = world.tick + Math.round((ability.duration ?? 0) * TICK_RATE);
    const penalty = -(ability.damagePenalty ?? 0);
    world.spatial.forEachNear(x, y, ability.radius, (other) => {
      if (other.owner === unit.owner || other.owner === NATURE || other.carcass) return;
      if ((other.x - x) ** 2 + (other.y - y) ** 2 > ability.radius * ability.radius) return;
      other.buffUntil = until;
      other.buffBonus = penalty;
    });
    return;
  }
  if (ability.id === 'rally') {
    world.events.effects.push({ kind: 'rally', x, y });
    for (const other of friendsNear(world, unit, x, y, ability.radius)) {
      const max = statsOf(world, other).hp;
      other.hp = Math.min(max, other.hp + max * (ability.healFraction ?? 0));
    }
    return;
  }
  if (ability.id === 'plague') {
    world.events.effects.push({ kind: 'plague', x, y });
    const until = world.tick + Math.round((ability.duration ?? 0) * TICK_RATE);
    world.spatial.forEachNear(x, y, ability.radius + 0.5, (other) => {
      if (other.owner === unit.owner || other.owner === NATURE || other.carcass) return;
      if ((other.x - x) ** 2 + (other.y - y) ** 2 > (ability.radius + other.radius) ** 2) return;
      other.plagueUntil = until;
      other.plagueDps = ability.damagePerSecond ?? 0;
      other.plagueOwner = unit.owner;
    });
    return;
  }
  if (ability.id === 'convert') {
    let best: Unit | null = null;
    let bestDistance = Infinity;
    const everyone: Unit[] = [];
    world.spatial.forEachNear(x, y, ability.radius + 0.5, (other) => {
      if (other.owner === unit.owner || other.owner === NATURE || other.carcass || unitType(other.kind).hero) return;
      const distance = (other.x - x) ** 2 + (other.y - y) ** 2;
      if (distance > (ability.radius + other.radius) ** 2) return;
      if (nearOwn(world, other, 'protects')) return; // A University keeps its people.
      everyone.push(other);
      // Ties go to the lower id so the choice is deterministic.
      if (distance < bestDistance || (distance === bestDistance && best && other.id < best.id)) {
        bestDistance = distance;
        best = other;
      }
    });
    const convert = best as Unit | null;
    if (!convert) {
      unit.abilityCooldown = 0; // Nobody there: no cooldown spent.
      return;
    }
    // Tower of Babylon: everyone in the circle, not just the nearest.
    const converted = hasWonder(world, unit.owner, 'mass_convert') ? everyone.sort((a, b) => a.id - b.id) : [convert];
    for (const other of converted) {
      world.events.effects.push({ kind: 'convert', x: other.x, y: other.y });
      countConversion(world, other, unit.owner);
      convertUnit(other, unit.owner);
    }
  }
}

/**
 * Is the unit within reach of one of its owner's finished buildings with
 * this aura (protects: University; recharges: Temple)?
 */
function nearOwn(world: World, unit: Unit, aura: 'protects' | 'recharges'): boolean {
  for (const building of world.buildings.values()) {
    if (building.owner !== unit.owner || !building.complete) continue;
    if (!buildingType(building.kind)[aura]) continue;
    const reach = buildingStatsFor(world, building.owner, building.kind)[aura] ?? 0;
    if (distanceToArea(unit.x, unit.y, building) <= reach) return true;
  }
  return false;
}

/** A converted unit changes sides and forgets what it was doing. */
function convertUnit(unit: Unit, owner: number): void {
  stopUnit(unit);
  unit.task = null;
  unit.cast = null;
  clearAttackTarget(unit);
  unit.owner = owner;
  unit.carry = 0;
  unit.carryType = null;
  unit.plagueUntil = 0;
}

/** The caster's own units (it included) within the radius, in id order. */
function friendsNear(world: World, unit: Unit, x: number, y: number, radius: number): Unit[] {
  const found: Unit[] = [];
  world.spatial.forEachNear(x, y, radius, (other) => {
    if (other.owner !== unit.owner || other.carcass) return;
    if ((other.x - x) ** 2 + (other.y - y) ** 2 <= radius * radius) found.push(other);
  });
  if (!found.includes(unit)) found.push(unit);
  return found.sort((a, b) => a.id - b.id);
}

/** Hospital: heals the most hurt of its owner's units in range, on its own. */
function healFromBuilding(world: World, building: Building): void {
  const heal = buildingStatsFor(world, building.owner, building.kind).heal;
  if (!heal) return;
  if (building.attackCooldown > 0) {
    building.attackCooldown--;
    return;
  }
  const half = building.size / 2;
  const patient = mostHurt(world, building.owner, building.x + half, building.y + half, heal.range + half);
  if (!patient) return;
  patient.hp = Math.min(statsOf(world, patient).hp, patient.hp + heal.amount);
  building.attackCooldown = Math.round(heal.cooldown * TICK_RATE);
  world.events.effects.push({ kind: 'heal', x: patient.x, y: patient.y });
}

/** The most hurt (by fraction of health) of a player's units within range, or null if none is hurt. */
function mostHurt(world: World, owner: number, x: number, y: number, range: number): Unit | null {
  const found: { unit: Unit | null; score: number } = { unit: null, score: 1 };
  world.spatial.forEachNear(x, y, range, (other) => {
    if (other.owner !== owner || other.carcass) return;
    const fraction = other.hp / statsOf(world, other).hp;
    if (fraction >= found.score) return;
    if ((other.x - x) ** 2 + (other.y - y) ** 2 > range * range) return;
    // Ties go to the lower id so the choice is deterministic.
    if (fraction === found.score && found.unit && found.unit.id < other.id) return;
    found.score = fraction;
    found.unit = other;
  });
  return found.unit;
}

function heal(world: World, healer: Unit): void {
  const heal = statsOf(world, healer).heal;
  if (!heal) return;
  if (healer.healCooldown > 0) {
    healer.healCooldown--;
    return;
  }
  const found: { unit: Unit | null; score: number } = { unit: null, score: 1 };
  world.spatial.forEachNear(healer.x, healer.y, heal.range, (other) => {
    if (other.owner !== healer.owner || other.carcass) return;
    const max = statsOf(world, other).hp;
    const fraction = other.hp / max;
    if (fraction >= found.score) return;
    if ((other.x - healer.x) ** 2 + (other.y - healer.y) ** 2 > heal.range * heal.range) return;
    // Ties go to the lower id so the choice is deterministic.
    if (fraction === found.score && found.unit && found.unit.id < other.id) return;
    found.score = fraction;
    found.unit = other;
  });
  const patient = found.unit;
  if (!patient) return;
  patient.hp = Math.min(statsOf(world, patient).hp, patient.hp + heal.amount);
  healer.healCooldown = Math.round(heal.cooldown * TICK_RATE);
  world.events.effects.push({ kind: 'heal', x: patient.x, y: patient.y });
}
