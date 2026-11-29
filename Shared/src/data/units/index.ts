// All unit types, in a fixed order. A unit's kind is its index in UNIT_TYPES,
// which keeps network messages small. Only ever add new types at the end.

import { ERA1_UNITS } from './era1-prehistoric';
import { ERA2_UNITS } from './era2-stone';
import { ERA3_UNITS } from './era3-copper';
import { ERA4_UNITS } from './era4-bronze';
import { ERA5_UNITS } from './era5-dark';
import { ERA6_UNITS } from './era6-middle';
import { NAVAL_UNITS } from './naval';
import { ERA7_UNITS } from './era7-renaissance';
import { ERA8_UNITS } from './era8-imperial';
import { ERA9_UNITS } from './era9-industrial';
import { ERA10_UNITS } from './era10-ww1';
import { LATER_NAVAL_UNITS } from './naval-later';
import { BUILDING_TYPES } from '../buildings/index';
import { RESOURCE_TYPES } from '../resources';
import { ERAS } from '../eras';
import type { UnitType } from './types';
import { DAMAGE_TYPES, armorAgainst } from './types';
import { applyMatchups } from './matchups';

export type { AbilityType, Armor, AttackType, DamageType, HealType, UnitClass, UnitType } from './types';
export { DAMAGE_TYPES, armorAgainst } from './types';

export const UNIT_TYPES: readonly UnitType[] = [...ERA1_UNITS, ...ERA2_UNITS, ...ERA3_UNITS, ...ERA4_UNITS, ...ERA5_UNITS, ...ERA6_UNITS, ...NAVAL_UNITS,
  ...ERA7_UNITS, ...ERA8_UNITS, ...ERA9_UNITS, ...ERA10_UNITS, ...LATER_NAVAL_UNITS,
];

retireWholeLines(UNIT_TYPES);

applyMatchups(UNIT_TYPES);

/**
 * EE drops a whole line when its last unit retires: an earlier unit in a
 * line retires no later than any unit after it (no Clubmen once Long
 * Swords are gone, upgraded or not).
 */
function retireWholeLines(types: readonly UnitType[]): void {
  const byId = new Map(types.map((type) => [type.id, type]));
  for (const type of types) {
    if (type.retireEra === undefined || type.hero) continue;
    let previous = type.upgradeOf ? byId.get(type.upgradeOf) : undefined;
    while (previous) {
      if (previous.retireEra === undefined || previous.retireEra > type.retireEra) {
        (previous as { retireEra?: number }).retireEra = type.retireEra;
      }
      previous = previous.upgradeOf ? byId.get(previous.upgradeOf) : undefined;
    }
  }
}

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

/** Room a unit of this kind takes in the population (EE's pop count). */
export function popOf(kind: number): number {
  return unitType(kind).pop ?? 1;
}

/** Units each player starts with, placed around their Hearth. */
export const STARTING_UNITS: ReadonlyArray<[id: string, count: number]> = [
  ['villager', 4],
  ['club_fighter', 3],
  ['rock_thrower', 2],
  ['war_dog', 1],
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
    for (const damage of DAMAGE_TYPES) {
      if (!(armorAgainst(type.armor, damage) >= 0)) throw new Error(`${type.id}: ${damage} armor must be 0 or more`);
    }
    if (type.attack && !DAMAGE_TYPES.includes(type.attack.damageType)) throw new Error(`${type.id}: unknown damage type`);
    for (const value of Object.values(type.attack?.bonus ?? {})) {
      if (!(value >= 0)) throw new Error(`${type.id}: attack bonuses must be 0 or more`);
    }
    if (!ERAS.some((era) => era.number === type.era)) throw new Error(`${type.id}: unknown era ${type.era}`);
    if (type.retireEra !== undefined && !(type.retireEra > type.era)) throw new Error(`${type.id}: retires before it arrives`);
    if (type.upgradeOf) {
      const old = UNIT_TYPES.find((other) => other.id === type.upgradeOf);
      if (!old) throw new Error(`${type.id}: upgrades unknown unit ${type.upgradeOf}`);
      if (old.era >= type.era) throw new Error(`${type.id}: must come in a later era than ${old.id}`);
      if (!type.eraUpgrade && !type.upgradeCost) throw new Error(`${type.id}: an upgrade needs an upgradeCost`);
      if (UNIT_TYPES.filter((other) => other.upgradeOf === type.upgradeOf).length > 1) throw new Error(`${type.upgradeOf}: upgraded twice`);
    }
    if (type.naval && type.builds) throw new Error(`${type.id}: ships can't build`);
    if (type.transport && !type.naval && !type.siegeTower) throw new Error(`${type.id}: only ships and siege towers carry units`);
    if (!((type.pop ?? 1) >= 1)) throw new Error(`${type.id}: pop count must be 1 or more`);
    if (type.attack?.buildingsOnly && type.aggroRange) throw new Error(`${type.id}: building-only attackers can't aggro on units`);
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
    for (const unit of type.trains) {
      if (Boolean(unitType(unitKind(unit)).naval) !== Boolean(type.dock)) throw new Error(`${type.id}: ships train at docks, everything else on land`);
    }
    if (type.buildSlot >= 0) {
      if (slots.has(type.buildSlot)) throw new Error(`${type.id}: build slot ${type.buildSlot} used twice`);
      slots.add(type.buildSlot);
    }
    if (type.upgradeOf && !BUILDING_TYPES.some((other) => other.id === type.upgradeOf)) throw new Error(`${type.id}: upgrades unknown building ${type.upgradeOf}`);
    if (type.near && !BUILDING_TYPES.some((other) => other.id === type.near?.id)) throw new Error(`${type.id}: must be near unknown building ${type.near.id}`);
  }
}
