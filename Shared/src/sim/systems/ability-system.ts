// Abilities and healing.
//
// Lightning (Shaman): ordered at a point. The shaman walks until the point
// is in range, then strikes it: every enemy unit in the circle takes the
// damage (armor doesn't help), buildings take building damage. Your own
// units are never hurt.
// War Cry (Chieftain): used at once. Your units nearby, the chieftain too,
// do extra damage for a while.
// Healing (Shaman): on its own, every second, heals the most hurt of your
// units in range.

import { TICK_RATE } from '../../util/constants';
import { unitType } from '../../data/units/index';
import type { AbilityType } from '../../data/units/types';
import { issueMove, stopUnit } from './pathing-system';
import { distanceToArea } from './task-system';
import { damageBuilding, killUnit } from './combat-system';
import { directionFromVector } from '../direction';
import type { Unit, World } from '../world';

/** Ticks between re-issuing the walk toward a cast point. */
const CAST_REPATH_TICKS = 20;

export function abilitySystem(world: World): void {
  for (const unit of world.units.values()) {
    const type = unitType(unit.kind);
    if (unit.abilityCooldown > 0) unit.abilityCooldown--;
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
  const ability = unitType(unit.kind).ability;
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
      if (victim.hp <= 0) killUnit(world, victim);
    }
    for (const building of [...world.buildings.values()]) {
      if (building.owner === unit.owner) continue;
      if (distanceToArea(x, y, building) <= radius) damageBuilding(world, building, ability.buildingDamage ?? 0);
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
  }
}

function heal(world: World, healer: Unit): void {
  const heal = unitType(healer.kind).heal;
  if (!heal) return;
  if (healer.healCooldown > 0) {
    healer.healCooldown--;
    return;
  }
  const found: { unit: Unit | null; score: number } = { unit: null, score: 1 };
  world.spatial.forEachNear(healer.x, healer.y, heal.range, (other) => {
    if (other.owner !== healer.owner || other.carcass) return;
    const max = unitType(other.kind).hp;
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
  patient.hp = Math.min(unitType(patient.kind).hp, patient.hp + heal.amount);
  healer.healCooldown = Math.round(heal.cooldown * TICK_RATE);
  world.events.effects.push({ kind: 'heal', x: patient.x, y: patient.y });
}
