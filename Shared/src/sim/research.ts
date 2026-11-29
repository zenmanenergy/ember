// Research and building upgrades in the simulation. Both wait in a building's
// queue like units (see Building.queue), are paid when queued and refunded
// in full when cancelled.

import { LINE_ROOT, MAX_IMPROVEMENTS, TECHS, improveCost } from '../data/research';
import type { Tech } from '../data/research';
import { BUILDING_TYPES, buildingType } from '../data/buildings/index';
import { unitKind, unitType } from '../data/units/index';
import type { Cost } from '../data/resources';
import { playerById, refreshBuilding, refreshUnit, statsOf } from './world';
import type { Building, SimPlayer, World } from './world';

/** Queue entries at or above this are research: the tech index is the entry minus this. */
export const RESEARCH_QUEUE_BASE = 1000;
/** Queue entries at or above this are the building's own upgrade: the new building kind is the entry minus this. */
export const UPGRADE_QUEUE_BASE = 5000;

export type QueueItem =
  | { type: 'unit'; kind: number }
  | { type: 'tech'; index: number; tech: Tech }
  | { type: 'upgrade'; kind: number };

export function queueItem(entry: number): QueueItem {
  if (entry >= UPGRADE_QUEUE_BASE) return { type: 'upgrade', kind: entry - UPGRADE_QUEUE_BASE };
  if (entry >= RESEARCH_QUEUE_BASE) {
    const index = entry - RESEARCH_QUEUE_BASE;
    return { type: 'tech', index, tech: TECHS[index] as Tech };
  }
  return { type: 'unit', kind: entry };
}

/** Seconds a queue entry takes. */
export function queueItemTime(entry: number): number {
  const item = queueItem(entry);
  if (item.type === 'unit') return unitType(item.kind).trainTime;
  if (item.type === 'tech') return item.tech.time;
  return buildingType(item.kind).upgradeTime ?? 30;
}

/** Is this research queued at any of the player's buildings? */
export function isTechQueued(world: World, playerId: number, index: number): boolean {
  const entry = RESEARCH_QUEUE_BASE + index;
  for (const building of world.buildings.values()) {
    if (building.owner === playerId && building.queue.includes(entry)) return true;
  }
  return false;
}

/** Improvements queued anywhere for a line. */
function queuedImprovements(world: World, playerId: number, root: string): number {
  let count = 0;
  for (const building of world.buildings.values()) {
    if (building.owner !== playerId) continue;
    for (const entry of building.queue) {
      const item = queueItem(entry);
      if (item.type === 'tech' && item.tech.kind === 'improve' && item.tech.unit === root) count++;
    }
  }
  return count;
}

/** What researching this costs the player now (improvements cost more the more the line has). */
export function techCost(world: World, player: SimPlayer, index: number): Cost {
  const tech = TECHS[index] as Tech;
  if (tech.kind !== 'improve' || !tech.unit) return tech.cost;
  const root = tech.unit;
  const had = player.research.improvementCount(unitKind(root)) + queuedImprovements(world, player.id, root);
  return improveCost(tech, had);
}

/**
 * Why this building can't start this research now, or null if it can.
 * (Cost is checked separately, by the caller.)
 */
export function researchProblem(world: World, player: SimPlayer, building: Building, index: number): string | null {
  const tech = TECHS[index];
  if (!tech) return 'unknown';
  if (!building.complete) return 'unfinished';
  if (!tech.buildings.includes(buildingType(building.kind).id)) return 'wrong building';
  if (tech.era > player.era) return 'era';
  if (player.research.has(index)) return 'done';
  if (isTechQueued(world, player.id, index)) return 'queued';
  if (tech.requires) {
    const required = TECHS.findIndex((other) => other.id === tech.requires);
    // Needs the previous step researched, or queued ahead of it here.
    if (required >= 0 && !player.research.has(required) && !building.queue.includes(RESEARCH_QUEUE_BASE + required)) return 'requires';
  }
  if (tech.kind === 'improve' && tech.unit) {
    const root = tech.unit;
    if (player.research.improvementCount(unitKind(root)) + queuedImprovements(world, player.id, root) >= MAX_IMPROVEMENTS) return 'maxed';
  }
  return null;
}

/** The building kind this building can be upgraded into (Settlement to Town Center, Town Center to Capitol), or -1. */
export function upgradeTarget(building: Building): number {
  const id = buildingType(building.kind).id;
  return BUILDING_TYPES.findIndex((type) => type.upgradeOf === id);
}

/** Why this building can't start its upgrade now, or null. */
export function upgradeProblem(world: World, player: SimPlayer, building: Building): string | null {
  const target = upgradeTarget(building);
  if (target < 0) return 'none';
  if (!building.complete) return 'unfinished';
  if (buildingType(target).era > player.era) return 'era';
  if (building.queue.includes(UPGRADE_QUEUE_BASE + target)) return 'queued';
  return null;
}

/** Research finished: record it, and bring the player's units and buildings up to date. */
export function completeResearch(world: World, player: SimPlayer, index: number): void {
  const tech = TECHS[index];
  if (!tech || player.research.has(index)) return;
  const before = new Map<number, ReturnType<typeof statsOf>>();
  for (const unit of world.units.values()) {
    if (unit.owner === player.id) before.set(unit.id, statsOf(world, unit));
  }
  player.research.add(index);
  world.events.research.push(player.id);
  // Stats of the same kind first (improvements), then line upgrades: each scales health once.
  for (const unit of world.units.values()) {
    const old = before.get(unit.id);
    if (old) refreshUnit(world, unit, old);
  }
  applyUpgrades(world, player);
  for (const building of world.buildings.values()) {
    if (building.owner === player.id) refreshBuilding(world, building);
  }
}

/**
 * Turns the player's units into the newest of their line that research (or,
 * for heroes, the era) allows, keeping their share of health. Units on board
 * a transport upgrade too.
 */
export function applyUpgrades(world: World, player: SimPlayer): void {
  const upgradeOne = (unit: Parameters<typeof statsOf>[1]) => {
    const kind = player.research.upgradedKind(unit.kind, player.era);
    if (kind === unit.kind) return;
    const before = statsOf(world, unit);
    unit.kind = kind;
    refreshUnit(world, unit, before);
  };
  for (const unit of world.units.values()) {
    if (unit.owner !== player.id) continue;
    upgradeOne(unit);
    for (const passenger of unit.cargo) upgradeOne(passenger);
  }
}

/** A building upgrade finished: it becomes the new kind in place, keeping its share of health. */
export function completeBuildingUpgrade(world: World, building: Building, kind: number): void {
  const fraction = Math.max(0, (building.maxHp - building.damage) / building.maxHp);
  building.kind = kind;
  refreshBuilding(world, building);
  building.damage = building.maxHp * (1 - fraction);
  world.events.effects.push({ kind: 'era', x: building.x + building.size / 2, y: building.y + building.size / 2 });
}

/** Units of a line (by root id) the player has alive or queued. */
export function lineCount(world: World, playerId: number, kind: number): number {
  const root = LINE_ROOT[kind];
  let count = 0;
  for (const unit of world.units.values()) if (unit.owner === playerId && LINE_ROOT[unit.kind] === root) count++;
  for (const building of world.buildings.values()) {
    if (building.owner !== playerId) continue;
    for (const entry of building.queue) if (entry < RESEARCH_QUEUE_BASE && LINE_ROOT[entry] === root) count++;
  }
  return count;
}

/** Player's research list, for messages. */
export function researchList(world: World, playerId: number): number[] {
  return playerById(world, playerId)?.research.list() ?? [];
}
