// All unit types, in a fixed order. A unit's kind is its index in UNIT_TYPES,
// which keeps network messages small. Only ever add new types at the end.

import { ERA1_UNITS } from './era1-prehistoric';
import { ERA2_UNITS } from './era2-stone';
import { BUILDING_TYPES } from '../buildings/index';
import { RESOURCE_TYPES } from '../resources';
import { ERAS } from '../eras';
import type { UnitType } from './types';

export type { AbilityType, AttackType, HealType, UnitType } from './types';

export const UNIT_TYPES: readonly UnitType[] = [...ERA1_UNITS, ...ERA2_UNITS];

const indexById = new Map<string, number>(UNIT_TYPES.map((type, index) => [type.id, index]));

export function unitKind(id: string): number {
  const index = indexById.get(id);
  if (index === undefined) throw new Error(`Unknown unit type: ${id}`);
  return index;
}

export function unitType(kind: number): UnitType {
  const type = UNIT_TYPES[kind];
  if (!type) throw new Error(`Unknown unit kind: ${kind}`);
  return type;
}

/** Units each player starts with, placed around their Hearth. */
export const STARTING_UNITS: ReadonlyArray<[id: string, count: number]> = [
  ['villager', 4],
  ['club_fighter', 3],
  ['rock_thrower', 2],
  ['runner', 1],
];

/** Checks all unit and building data at startup. Throws with a clear message if anything is wrong. */
export function validateUnitData(): void {
  const seen = new Set<string>();
  for (const type of UNIT_TYPES) {
    if (seen.has(type.id)) throw new Error(`Duplicate unit id: ${type.id}`);
    seen.add(type.id);
    if (!(type.speed > 0 && type.speed < 10)) throw new Error(`${type.id}: speed out of range`);
    if (!(type.radius > 0.05 && type.radius < 1)) throw new Error(`${type.id}: radius out of range`);
    if (!(type.sight > 0 && type.sight <= 16)) throw new Error(`${type.id}: sight out of range`);
    if (!(type.trainTime > 0)) throw new Error(`${type.id}: trainTime must be positive`);
    if (!(type.hp > 0)) throw new Error(`${type.id}: hp must be positive`);
    if (type.attack && !(type.attack.damage > 0 && type.attack.range > 0 && type.attack.cooldown > 0)) {
      throw new Error(`${type.id}: attack values must be positive`);
    }
    if (!ERAS.some((era) => era.number === type.era)) throw new Error(`${type.id}: unknown era ${type.era}`);
    if (type.ability && !(type.ability.cooldown > 0 && type.ability.radius > 0)) {
      throw new Error(`${type.id}: ability needs a cooldown and a radius`);
    }
    for (const resource of RESOURCE_TYPES) {
      if ((type.cost[resource] ?? 0) < 0) throw new Error(`${type.id}: negative cost`);
    }
  }
  for (const [id] of STARTING_UNITS) unitKind(id);

  const buildingIds = new Set<string>();
  const slots = new Set<number>();
  for (const type of BUILDING_TYPES) {
    if (buildingIds.has(type.id)) throw new Error(`Duplicate building id: ${type.id}`);
    buildingIds.add(type.id);
    if (!(type.size >= 1 && type.size <= 5)) throw new Error(`${type.id}: size out of range`);
    if (!(type.buildTime > 0)) throw new Error(`${type.id}: buildTime must be positive`);
    if (!(type.hp > 0)) throw new Error(`${type.id}: hp must be positive`);
    if (!ERAS.some((era) => era.number === type.era)) throw new Error(`${type.id}: unknown era ${type.era}`);
    for (const unit of type.trains) unitKind(unit);
    if (type.buildSlot >= 0) {
      if (slots.has(type.buildSlot)) throw new Error(`${type.id}: build slot ${type.buildSlot} used twice`);
      slots.add(type.buildSlot);
    }
  }
}
