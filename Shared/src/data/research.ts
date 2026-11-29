// Research, as in Empire Earth. Three kinds, all queued at a building like a
// unit and paid for when queued:
//
//   upgrade:  turns a unit line into its next unit (Clubman into Maceman),
//             at the building that trains the line. Made from the unit data
//             (UnitType.upgradeOf, upgradeCost, upgradeTime).
//   improve:  EE's unit improvements: more health, attack, speed or range for
//             one unit line, carried over when the line upgrades. A line can
//             have at most MAX_IMPROVEMENTS of them, and each costs more than
//             the last (EE: starting at the unit's own price).
//   tech:     EE's building research (Hafted Tools, Irrigation, Mysticism ...).
//
// A player's research is one flag per entry of TECHS, by index. Only ever
// add new entries at the end of a group's list; the order is set when the
// module loads, so reordering the data changes the indexes (fine between
// protocol versions, as with unit kinds).

import { UNIT_TYPES, unitKind, unitType } from './units/index';
import { BUILDING_TYPES } from './buildings/index';
import type { Cost } from './resources';

/** What a piece of gathered food counts as, for research that speeds it up. */
export type GatherCategory = 'farm' | 'hunt' | 'fish' | 'wood' | 'stone' | 'gold' | 'iron';

export type ImproveStat = 'hp' | 'attack' | 'speed' | 'range';

export type TechEffect =
  /** Gathering of this kind goes faster (0.15 = +15%). */
  | { type: 'gather'; category: GatherCategory; bonus: number }
  /**
   * Unit stats. units: unit ids. hp and attack are fractions (0.6 = +60%),
   * or flat with flat set; speed is tiles a second; range is tiles (for
   * priests and prophets, their ability's reach).
   */
  | { type: 'unit'; units: readonly string[]; stat: ImproveStat; add: number; flat?: boolean }
  /**
   * Building stats. hp is a fraction; sight, protects, recharges and
   * healRange are tiles; healAmount is a fraction of the heal.
   */
  | { type: 'building'; buildings: readonly string[] | 'all'; stat: 'hp' | 'sight' | 'protects' | 'recharges' | 'healRange' | 'healAmount'; add: number }
  /** More population room. */
  | { type: 'population'; add: number }
  /** One more tower upgrade: towers and fortresses hit harder (see AttackType.upgradeGrowth). */
  | { type: 'towerLevel' };

export interface Tech {
  id: string;
  name: string;
  kind: 'upgrade' | 'improve' | 'tech';
  /** Era it can be researched from. */
  era: number;
  /** Building ids it is researched at (any of them). */
  buildings: readonly string[];
  /** Base cost (improvements cost more the more a line already has: see improveCost). */
  cost: Cost;
  /** Seconds. */
  time: number;
  /** Tech id that must be researched first. */
  requires?: string;
  /** upgrade: the unit id the line becomes. improve: the root unit id of the line. */
  unit?: string;
  /** improve: what it raises. */
  stat?: ImproveStat;
  effects: readonly TechEffect[];
  /** One line for the button's card. */
  description: string;
}

/** Most improvements one unit line can have (EE: 10 points, 2 per improvement). */
export const MAX_IMPROVEMENTS = 5;

/** Levels per stat, and what each level gives (EE-like: about +15% health or attack, +2 EE speed, +1 range). */
export const IMPROVE_STEPS: Readonly<Record<ImproveStat, { levels: number; add: number; label: string }>> = {
  hp: { levels: 3, add: 0.15, label: 'Health' },
  attack: { levels: 2, add: 0.15, label: 'Attack' },
  speed: { levels: 2, add: 0.24, label: 'Speed' },
  range: { levels: 3, add: 1, label: 'Range' },
};

/** Seconds per improvement. */
const IMPROVE_TIME = 20;

const CITIZENS = ['villager'];
const PRIESTS = ['priest'];
const PROPHETS = ['prophet'];
const TOWN = ['hearth', 'capitol'];
const WALLS_AND_TOWERS = ['palisade', 'stone_wall', 'gate', 'watchtower', 'fortress'];

/** EE's building research up to the Middle Ages. Speed +1 in EE is +0.12 tiles a second here. */
const BUILDING_TECHS: readonly Omit<Tech, 'kind'>[] = [
  // Town Center and Capitol: gathering.
  { id: 'hafted_tools', name: 'Hafted Tools', era: 2, buildings: TOWN, cost: { food: 100, wood: 75 }, time: 25, effects: [{ type: 'gather', category: 'stone', bonus: 0.15 }], description: 'Stone mining +15%.' },
  { id: 'fine_edged_tools', name: 'Fine-Edged Tools', era: 3, buildings: TOWN, cost: { food: 125, wood: 100 }, time: 25, effects: [{ type: 'gather', category: 'hunt', bonus: 0.15 }], description: 'Hunting and foraging +15%.' },
  { id: 'hand_axe', name: 'Hand Axe', era: 3, buildings: TOWN, cost: { food: 125, wood: 75 }, time: 25, effects: [{ type: 'gather', category: 'wood', bonus: 0.15 }], description: 'Woodcutting +15%.' },
  { id: 'metal_casting', name: 'Metal Casting', era: 4, buildings: TOWN, cost: { food: 150, wood: 100 }, time: 30, effects: [{ type: 'gather', category: 'gold', bonus: 0.15 }], description: 'Gold mining +15%.' },
  { id: 'hardened_chisel', name: 'Hardened Chisel', era: 4, buildings: TOWN, cost: { food: 150, wood: 100 }, time: 30, effects: [{ type: 'gather', category: 'iron', bonus: 0.15 }], description: 'Iron mining +15%.' },
  { id: 'falconry', name: 'Falconry', era: 5, buildings: TOWN, cost: { food: 200, wood: 150 }, time: 30, requires: 'fine_edged_tools', effects: [{ type: 'gather', category: 'hunt', bonus: 0.15 }], description: 'Hunting and foraging +15% more.' },
  { id: 'iron_saw', name: 'Iron Saw', era: 5, buildings: TOWN, cost: { food: 200, wood: 100, iron: 50 }, time: 30, requires: 'hand_axe', effects: [{ type: 'gather', category: 'wood', bonus: 0.15 }], description: 'Woodcutting +15% more.' },
  { id: 'amalgamation', name: 'Amalgamation', era: 6, buildings: TOWN, cost: { food: 250, wood: 150 }, time: 35, requires: 'metal_casting', effects: [{ type: 'gather', category: 'gold', bonus: 0.15 }], description: 'Gold mining +15% more.' },
  { id: 'shaft_mining', name: 'Shaft Mining', era: 6, buildings: TOWN, cost: { food: 250, wood: 150 }, time: 35, requires: 'hardened_chisel', effects: [{ type: 'gather', category: 'iron', bonus: 0.15 }], description: 'Iron mining +15% more.' },
  // Town Center and Capitol: the town itself.
  { id: 'oil_lamp', name: 'Oil Lamp', era: 3, buildings: TOWN, cost: { food: 75, gold: 50 }, time: 20, effects: [{ type: 'building', buildings: 'all', stat: 'sight', add: 1 }], description: 'Buildings see 1 tile farther.' },
  { id: 'pulley', name: 'Pulley', era: 4, buildings: TOWN, cost: { wood: 200, stone: 150 }, time: 35, effects: [{ type: 'building', buildings: 'all', stat: 'hp', add: 0.5 }], description: 'Buildings +50% health.' },
  { id: 'sanitation', name: 'Sanitation', era: 5, buildings: TOWN, cost: { food: 200, gold: 100 }, time: 30, effects: [{ type: 'population', add: 5 }], description: 'Room for 5 more units.' },
  { id: 'bulls_eye_lantern', name: "Bull's-Eye Lantern", era: 5, buildings: TOWN, cost: { food: 100, gold: 75 }, time: 20, requires: 'oil_lamp', effects: [{ type: 'building', buildings: 'all', stat: 'sight', add: 1 }], description: 'Buildings see 1 tile farther again.' },
  // Town Center and Capitol: walls and towers (EE's Tower - Copper, - Bronze, - Middle).
  { id: 'copper_towers', name: 'Copper Walls and Towers', era: 3, buildings: TOWN, cost: { stone: 150, gold: 75 }, time: 30, effects: [{ type: 'towerLevel' }, { type: 'building', buildings: WALLS_AND_TOWERS, stat: 'hp', add: 0.25 }], description: 'Towers and fortresses +35% damage; walls, gates and towers +25% health.' },
  { id: 'bronze_towers', name: 'Bronze Walls and Towers', era: 4, buildings: TOWN, cost: { stone: 200, gold: 100, iron: 50 }, time: 35, requires: 'copper_towers', effects: [{ type: 'towerLevel' }, { type: 'building', buildings: WALLS_AND_TOWERS, stat: 'hp', add: 0.25 }], description: 'Towers and fortresses +35% damage again; walls, gates and towers +25% health.' },
  { id: 'middle_towers', name: 'Middle Walls and Towers', era: 6, buildings: TOWN, cost: { stone: 300, gold: 150, iron: 100 }, time: 40, requires: 'bronze_towers', effects: [{ type: 'towerLevel' }, { type: 'building', buildings: WALLS_AND_TOWERS, stat: 'hp', add: 0.25 }], description: 'Towers and fortresses +35% damage again; walls, gates and towers +25% health.' },
  { id: 'imperial_towers', name: 'Imperial Walls and Towers', era: 8, buildings: TOWN, cost: { stone: 400, gold: 200, iron: 150 }, time: 45, requires: 'middle_towers', effects: [{ type: 'towerLevel' }, { type: 'building', buildings: WALLS_AND_TOWERS, stat: 'hp', add: 0.25 }], description: 'Towers and fortresses +35% damage again; walls, gates and towers +25% health.' },
  { id: 'industrial_towers', name: 'Industrial Walls and Towers', era: 9, buildings: TOWN, cost: { stone: 500, gold: 250, iron: 200 }, time: 50, requires: 'imperial_towers', effects: [{ type: 'towerLevel' }, { type: 'building', buildings: WALLS_AND_TOWERS, stat: 'hp', add: 0.25 }], description: 'Towers and fortresses +35% damage again; walls, gates and towers +25% health.' },
  // Granary.
  { id: 'irrigation', name: 'Irrigation', era: 3, buildings: ['granary'], cost: { food: 75, wood: 75 }, time: 25, effects: [{ type: 'gather', category: 'farm', bonus: 0.15 }], description: 'Farms and Gardens +15%.' },
  { id: 'wheeled_plow', name: 'Wheeled Plow', era: 6, buildings: ['granary'], cost: { food: 100, wood: 100 }, time: 30, requires: 'irrigation', effects: [{ type: 'gather', category: 'farm', bonus: 0.15 }], description: 'Farms and Gardens +15% more.' },
  // Hospital.
  { id: 'herbal_medicines', name: 'Herbal Medicines', era: 3, buildings: ['healing_house'], cost: { food: 150, gold: 50 }, time: 30, effects: [{ type: 'unit', units: [...CITIZENS, 'war_dog'], stat: 'hp', add: 0.7 }, { type: 'unit', units: CITIZENS, stat: 'attack', add: 2.25, flat: true }], description: 'Citizens and Canine Scouts +70% health; Citizens hit harder.' },
  { id: 'hippocratic_oath', name: 'Hippocratic Oath', era: 4, buildings: ['healing_house'], cost: { food: 150, gold: 100 }, time: 30, effects: [{ type: 'building', buildings: ['healing_house'], stat: 'healRange', add: 2 }, { type: 'building', buildings: ['healing_house'], stat: 'healAmount', add: 0.5 }], description: 'Hospitals heal faster and farther.' },
  { id: 'comparative_anatomy', name: 'Comparative Anatomy', era: 5, buildings: ['healing_house'], cost: { food: 150, wood: 50, gold: 50 }, time: 30, requires: 'herbal_medicines', effects: [{ type: 'unit', units: [...CITIZENS, 'war_dog'], stat: 'hp', add: 0.42 }, { type: 'unit', units: CITIZENS, stat: 'attack', add: 1.5, flat: true }], description: 'Citizens and Canine Scouts +42% health; Citizens hit harder.' },
  { id: 'pharmacy', name: 'Pharmacy', era: 5, buildings: ['healing_house'], cost: { food: 200, gold: 100 }, time: 30, effects: [{ type: 'unit', units: CITIZENS, stat: 'speed', add: 0.12 }], description: 'Citizens walk faster.' },
  // University.
  { id: 'philosophy', name: 'Philosophy', era: 4, buildings: ['university'], cost: { food: 100, gold: 100 }, time: 25, effects: [{ type: 'building', buildings: ['university'], stat: 'protects', add: 1 }], description: 'Universities protect 1 tile farther from conversion.' },
  { id: 'law_school', name: 'Law School', era: 5, buildings: ['university'], cost: { food: 150, gold: 150 }, time: 30, requires: 'philosophy', effects: [{ type: 'building', buildings: ['university'], stat: 'protects', add: 1 }], description: 'Universities protect 1 tile farther again.' },
  // Temple.
  { id: 'mysticism', name: 'Mysticism', era: 1, buildings: ['shrine'], cost: { food: 100, gold: 50 }, time: 25, effects: [{ type: 'unit', units: PROPHETS, stat: 'hp', add: 0.6 }], description: 'Prophets +60% health.' },
  { id: 'sandals', name: 'Sandals', era: 1, buildings: ['shrine'], cost: { food: 100, gold: 50 }, time: 25, effects: [{ type: 'unit', units: PROPHETS, stat: 'speed', add: 0.12 }], description: 'Prophets walk faster.' },
  { id: 'shamanism', name: 'Shamanism', era: 1, buildings: ['shrine'], cost: { food: 100, gold: 75 }, time: 25, effects: [{ type: 'unit', units: PROPHETS, stat: 'range', add: 1 }], description: 'Prophets reach 1 tile farther.' },
  { id: 'ancestor_worship', name: 'Ancestor Worship', era: 1, buildings: ['shrine'], cost: { food: 75, gold: 50 }, time: 20, effects: [{ type: 'building', buildings: ['shrine'], stat: 'recharges', add: 1 }], description: 'Temples recharge priests and prophets 1 tile farther.' },
  { id: 'ceremonial_burial', name: 'Ceremonial Burial', era: 2, buildings: ['shrine'], cost: { food: 100, gold: 75 }, time: 25, effects: [{ type: 'unit', units: PRIESTS, stat: 'hp', add: 1 }], description: 'Priests +100% health.' },
  { id: 'mythology', name: 'Mythology', era: 3, buildings: ['shrine'], cost: { food: 100 }, time: 25, effects: [{ type: 'unit', units: PRIESTS, stat: 'speed', add: 0.12 }], description: 'Priests walk faster.' },
  { id: 'polytheism', name: 'Polytheism', era: 3, buildings: ['shrine'], cost: { food: 100, gold: 50 }, time: 25, effects: [{ type: 'unit', units: PRIESTS, stat: 'range', add: 1 }], description: 'Priests convert from 1 tile farther.' },
  { id: 'oracle', name: 'Oracle', era: 4, buildings: ['shrine'], cost: { food: 100, gold: 75 }, time: 25, requires: 'sandals', effects: [{ type: 'unit', units: PROPHETS, stat: 'speed', add: 0.12 }], description: 'Prophets walk faster again.' },
  { id: 'monotheism', name: 'Monotheism', era: 4, buildings: ['shrine'], cost: { food: 100, gold: 75 }, time: 25, requires: 'ancestor_worship', effects: [{ type: 'building', buildings: ['shrine'], stat: 'recharges', add: 1 }], description: 'Temples recharge 1 tile farther again.' },
  { id: 'sainthood', name: 'Sainthood', era: 5, buildings: ['shrine'], cost: { gold: 125 }, time: 25, requires: 'shamanism', effects: [{ type: 'unit', units: PROPHETS, stat: 'range', add: 1 }], description: 'Prophets reach 1 tile farther again.' },
  { id: 'prophecy', name: 'Prophecy', era: 5, buildings: ['shrine'], cost: { gold: 75 }, time: 25, requires: 'mysticism', effects: [{ type: 'unit', units: PROPHETS, stat: 'hp', add: 0.4 }], description: 'Prophets +40% health more.' },
  { id: 'excommunication', name: 'Excommunication', era: 5, buildings: ['shrine'], cost: { food: 125, gold: 75 }, time: 25, requires: 'polytheism', effects: [{ type: 'unit', units: PRIESTS, stat: 'range', add: 1 }], description: 'Priests convert from 1 tile farther again.' },
  { id: 'crusades', name: 'Crusades', era: 6, buildings: ['shrine'], cost: { food: 150, gold: 100 }, time: 30, requires: 'monotheism', effects: [{ type: 'building', buildings: ['shrine'], stat: 'recharges', add: 1 }], description: 'Temples recharge 1 tile farther again.' },
  { id: 'indulgences', name: 'Indulgences', era: 6, buildings: ['shrine'], cost: { food: 150, gold: 100 }, time: 30, requires: 'mythology', effects: [{ type: 'unit', units: PRIESTS, stat: 'speed', add: 0.12 }], description: 'Priests walk faster again.' },
  { id: 'inquisition', name: 'Inquisition', era: 6, buildings: ['shrine'], cost: { food: 150, gold: 100 }, time: 30, requires: 'ceremonial_burial', effects: [{ type: 'unit', units: PRIESTS, stat: 'hp', add: 0.5 }], description: 'Priests +50% health more.' },
  // Dock.
  { id: 'cofferdam', name: 'Cofferdam', era: 5, buildings: ['dock'], cost: { wood: 150, gold: 50 }, time: 25, effects: [{ type: 'building', buildings: ['dock'], stat: 'hp', add: 0.5 }], description: 'Docks +50% health.' },
];

/** The first unit of the line this unit belongs to (the Clubman for a Long Sword). */
export function lineRoot(id: string): string {
  let current = UNIT_TYPES[unitKind(id)];
  while (current?.upgradeOf) current = UNIT_TYPES[unitKind(current.upgradeOf)];
  return current?.id ?? id;
}

/** The building ids that train this unit. */
function trainedAt(id: string): string[] {
  return BUILDING_TYPES.filter((type) => type.trains.includes(id) && type.buildSlot >= 0).map((type) => type.id);
}

function buildTechs(): Tech[] {
  const techs: Tech[] = [];
  // Line upgrades (heroes upgrade by themselves with the era).
  for (const unit of UNIT_TYPES) {
    if (!unit.upgradeOf || unit.eraUpgrade) continue;
    const previous = unitType(unitKind(unit.upgradeOf));
    techs.push({
      id: `upgrade_${unit.id}`,
      name: `${unit.name}`,
      kind: 'upgrade',
      era: unit.era,
      buildings: trainedAt(unit.id),
      cost: unit.upgradeCost ?? {},
      time: unit.upgradeTime ?? 20,
      requires: previous.upgradeOf && !previous.eraUpgrade ? `upgrade_${previous.id}` : undefined,
      unit: unit.id,
      effects: [],
      description: `Your ${previous.name}s become ${unit.name}s.`,
    });
  }
  // Improvements, per line.
  for (const unit of UNIT_TYPES) {
    if (unit.upgradeOf || unit.hero || unit.animal) continue;
    const buildings = trainedAt(unit.id);
    if (buildings.length === 0) continue;
    const ranged = (unit.attack?.range ?? 0) > 1.5 || (unit.ability?.range ?? 0) > 0;
    for (const stat of ['hp', 'attack', 'speed', 'range'] as const) {
      if (stat === 'attack' && !unit.attack) continue;
      if (stat === 'range' && !ranged) continue;
      const step = IMPROVE_STEPS[stat];
      for (let level = 1; level <= step.levels; level++) {
        techs.push({
          id: `improve_${unit.id}_${stat}_${level}`,
          name: `${step.label} ${level}`,
          kind: 'improve',
          era: unit.era,
          buildings,
          cost: unit.cost,
          time: IMPROVE_TIME,
          requires: level > 1 ? `improve_${unit.id}_${stat}_${level - 1}` : undefined,
          unit: unit.id,
          stat,
          effects: [],
          description: stat === 'range' ? `+1 range for the ${unit.name} line.` : stat === 'speed' ? `Faster ${unit.name} line.` : `+15% ${step.label.toLowerCase()} for the ${unit.name} line.`,
        });
      }
    }
  }
  for (const tech of BUILDING_TECHS) techs.push({ ...tech, kind: 'tech' });
  return techs;
}

export const TECHS: readonly Tech[] = buildTechs();

const techIndexById = new Map<string, number>(TECHS.map((tech, index) => [tech.id, index]));

export function techIndex(id: string): number {
  const index = techIndexById.get(id);
  if (index === undefined) throw new Error(`Unknown tech: ${id}`);
  return index;
}

export function techById(id: string): Tech | undefined {
  const index = techIndexById.get(id);
  return index === undefined ? undefined : TECHS[index];
}

/** Index of the upgrade research that turns a line into this unit, or -1 (no research: not an upgrade, or a hero). */
export const UPGRADE_TECH_OF_UNIT: readonly number[] = UNIT_TYPES.map((unit) => techIndexById.get(`upgrade_${unit.id}`) ?? -1);

/** Root unit id of each unit kind's line. */
export const LINE_ROOT: readonly string[] = UNIT_TYPES.map((unit) => lineRoot(unit.id));

/** Improvements a line already has, from a player's research flags. */
export function improvementCount(researched: ArrayLike<number>, root: string): number {
  let count = 0;
  for (let i = 0; i < TECHS.length; i++) {
    const tech = TECHS[i] as Tech;
    if (tech.kind === 'improve' && tech.unit === root && researched[i] === 1) count++;
  }
  return count;
}

/**
 * What an improvement costs, given how many the line has (researched, plus
 * any already queued): the unit's price times one more than that.
 */
export function improveCost(tech: Tech, had: number): Cost {
  const cost: Cost = {};
  for (const [resource, amount] of Object.entries(tech.cost)) cost[resource as keyof Cost] = Math.round((amount ?? 0) * (had + 1));
  return cost;
}

/** Checks the research data at startup. */
export function validateResearchData(): void {
  const ids = new Set<string>();
  for (const tech of TECHS) {
    if (ids.has(tech.id)) throw new Error(`Duplicate tech id: ${tech.id}`);
    ids.add(tech.id);
    if (tech.buildings.length === 0) throw new Error(`${tech.id}: no building researches it`);
    for (const building of tech.buildings) {
      if (!BUILDING_TYPES.some((type) => type.id === building)) throw new Error(`${tech.id}: unknown building ${building}`);
    }
    if (tech.requires && !techIndexById.has(tech.requires)) throw new Error(`${tech.id}: requires unknown ${tech.requires}`);
    if (!(tech.time > 0)) throw new Error(`${tech.id}: time must be positive`);
  }
}
