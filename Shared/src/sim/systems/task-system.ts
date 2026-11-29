// Villager work: gathering resources and constructing buildings.
//
// A task is a small state machine on the unit:
//   gather: approach the node, work until carrying a full load, return to
//           the nearest drop-off, repeat. A used-up node is swapped for the
//           nearest similar node close by.
//   build:  approach the construction site, work until it's finished.
// Walking uses the normal move system; the task just watches for the unit
// to get within reach of its target, then stops it and starts working.

import { TICK_RATE } from '../../util/constants';
import { CARRY_CAPACITY } from '../../data/resources';
import type { ResourceType } from '../../data/resources';
import { buildingType } from '../../data/buildings/index';
import { unitType } from '../../data/units/index';
import { directionFromVector } from '../direction';
import { issueMove, stopUnit } from './pathing-system';
import { finishBuilding, playerById, removeNode, statsOf } from '../world';
import type { GatherCategory } from '../../data/research';
import { setAttackTarget } from './combat-system';
import type { Building, ResourceNode, Task, Unit, World } from '../world';
import { gridOf, isNaval } from '../naval';

const DT = 1 / TICK_RATE;
/** How close (beyond its own radius) a unit must be to a target's edge to work on it. */
export const WORK_REACH = 0.45;
/** After this many walks that end without reaching the target, a gatherer tries another node, a builder gives up. */
const MAX_TASK_FAILS = 3;
/** Approach tiles with someone already standing there count as this much farther away (squared tiles). */
const OCCUPIED_PENALTY = 6;
/** How far from a used-up node to look for a replacement, in tiles. */
const REPLACEMENT_RANGE = 10;

/** A rectangle of tiles: a node (size 1) or a building footprint. */
interface Area {
  x: number;
  y: number;
  size: number;
}

/** Distance from a point to the nearest edge of an area (0 if inside). */
export function distanceToArea(px: number, py: number, area: Area): number {
  const dx = Math.max(area.x - px, 0, px - (area.x + area.size));
  const dy = Math.max(area.y - py, 0, py - (area.y + area.size));
  return Math.sqrt(dx * dx + dy * dy);
}

/** Extra slack once working, so a small nudge from a passing unit doesn't interrupt the work. */
const WORK_SLACK = 0.3;

function inReach(unit: Unit, area: Area, slack = 0): boolean {
  return distanceToArea(unit.x, unit.y, area) <= unit.radius + WORK_REACH + slack;
}

function nodeArea(node: ResourceNode): Area {
  return { x: node.x, y: node.y, size: 1 };
}

/**
 * Center of the open tile next to an area that is best for this unit: one it
 * can reach, nearest to it. Null if the area is completely walled in.
 */
export function approachPoint(world: World, unit: Unit, area: Area): [number, number] | null {
  const grid = gridOf(world, unit);
  const region = grid.region(Math.floor(unit.x), Math.floor(unit.y));
  let best: [number, number] | null = null;
  let bestDistance = Infinity;
  for (let ring = 1; ring <= 2 && !best; ring++) {
    for (let ty = area.y - ring; ty < area.y + area.size + ring; ty++) {
      for (let tx = area.x - ring; tx < area.x + area.size + ring; tx++) {
        const inside = tx >= area.x - ring + 1 && tx < area.x + area.size + ring - 1 &&
          ty >= area.y - ring + 1 && ty < area.y + area.size + ring - 1;
        if (inside || grid.isBlocked(tx, ty)) continue;
        if (region >= 0 && grid.region(tx, ty) !== region) continue;
        let distance = (tx + 0.5 - unit.x) ** 2 + (ty + 0.5 - unit.y) ** 2;
        // Spread workers over the free sides instead of everyone queueing for the same tile.
        world.spatial.forEachNear(tx + 0.5, ty + 0.5, 0.5, (other) => {
          if (other !== unit && !other.order && (other.x - tx - 0.5) ** 2 + (other.y - ty - 0.5) ** 2 < 0.25) {
            distance += OCCUPIED_PENALTY;
          }
        });
        if (distance < bestDistance) {
          bestDistance = distance;
          best = [tx + 0.5, ty + 0.5];
        }
      }
    }
  }
  return best;
}

/** Number of villagers whose gather task points at each target id. */
export function gathererCounts(world: World): Map<number, number> {
  const counts = new Map<number, number>();
  for (const unit of world.units.values()) {
    if (unit.task?.type === 'gather') counts.set(unit.task.targetId, (counts.get(unit.task.targetId) ?? 0) + 1);
  }
  return counts;
}

/** Fish are for boats, everything else for villagers. */
export function canGatherNode(naval: boolean, node: ResourceNode): boolean {
  return (node.kind === 'fish') === naval;
}

/** How much a gatherer carries per trip. */
export function carryCapacity(unit: Unit): number {
  return unitType(unit.kind).carry ?? CARRY_CAPACITY;
}

/** Can this building take in this unit's load? Boats unload at Docks, villagers at drop-offs (a Granary: food only). */
export function takesLoadFrom(building: Building, unit: Unit): boolean {
  const type = buildingType(building.kind);
  if (isNaval(unit)) return type.dock === true;
  if (!type.dropOff) return false;
  return !type.dropOffOnly || (unit.carryType !== null && type.dropOffOnly.includes(unit.carryType));
}

/** What gathering from this source counts as, for research that speeds it up. */
function gatherCategory(source: Source, resource: ResourceType): GatherCategory {
  if (source.building) return 'farm';
  if (source.carcass) return 'hunt';
  if (source.node?.kind === 'fish') return 'fish';
  if (resource === 'food') return 'hunt';
  return resource;
}

/** Nearest node of a resource near a point that still has room for a gatherer (fish for boats, the rest for villagers). */
export function findNode(
  world: World,
  resource: ResourceType,
  x: number,
  y: number,
  range: number,
  counts: Map<number, number>,
  exclude = 0,
  naval = false,
): ResourceNode | null {
  let best: ResourceNode | null = null;
  let bestDistance = range * range;
  for (const node of world.nodes.values()) {
    if (node.resource !== resource || node.id === exclude || !canGatherNode(naval, node)) continue;
    if ((counts.get(node.id) ?? 0) >= node.maxGatherers) continue;
    const distance = (node.x + 0.5 - x) ** 2 + (node.y + 0.5 - y) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = node;
    }
  }
  return best;
}

/** Nearest finished drop-off of the player, measured to the footprint edge. */
function nearestDropOff(world: World, unit: Unit): Building | null {
  let best: Building | null = null;
  let bestDistance = Infinity;
  for (const building of world.buildings.values()) {
    if (building.owner !== unit.owner || !building.complete || !takesLoadFrom(building, unit)) continue;
    const distance = distanceToArea(unit.x, unit.y, building);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = building;
    }
  }
  return best;
}

function newTask(type: Task['type'], targetId: number, resource: ResourceType | null, x: number, y: number): Task {
  return { type, targetId, phase: 'approach', resource, homeX: x, homeY: y, dropId: 0, fails: 0 };
}

/** Starts gathering from a node or a Garden. Returns false if this unit can't. */
export function startGather(world: World, unit: Unit, targetId: number): boolean {
  if (!unitType(unit.kind).gather) return false;
  const node = world.nodes.get(targetId);
  if (node) {
    if (!canGatherNode(isNaval(unit), node)) return false;
    unit.task = newTask('gather', node.id, node.resource, node.x + 0.5, node.y + 0.5);
    unit.lastGatherId = node.id;
    return true;
  }
  if (isNaval(unit)) return false; // Boats only fish.
  const animal = world.units.get(targetId);
  if (animal && unitType(animal.kind).animal) {
    // Hunting: kill it first (the combat system does that), then gather the carcass.
    unit.task = newTask('gather', animal.id, 'food', animal.x, animal.y);
    unit.lastGatherId = animal.id;
    return true;
  }
  const building = world.buildings.get(targetId);
  const produces = building ? buildingType(building.kind).produces : undefined;
  if (building && produces && building.owner === unit.owner && building.complete) {
    const size = building.size / 2;
    unit.task = newTask('gather', building.id, produces.resource, building.x + size, building.y + size);
    unit.lastGatherId = building.id;
    return true;
  }
  return false;
}

/** Starts working on one of the player's construction sites. */
export function startBuild(unit: Unit, building: Building): boolean {
  if (!unitType(unit.kind).builds || building.owner !== unit.owner || building.complete) return false;
  const size = building.size / 2;
  unit.task = newTask('build', building.id, null, building.x + size, building.y + size);
  return true;
}

/** Carries the current load to a drop-off (a chosen one, or the nearest), then goes back to gathering. */
export function startReturn(unit: Unit, dropId: number): boolean {
  if (unit.carry <= 0 || !unit.carryType) return false;
  const task = newTask('gather', unit.lastGatherId, unit.carryType, unit.x, unit.y);
  task.phase = 'return';
  task.dropId = dropId;
  unit.task = task;
  return true;
}

export function taskSystem(world: World): void {
  for (const unit of world.units.values()) {
    const task = unit.task;
    if (!task) continue;
    if (task.type === 'gather') updateGather(world, unit, task);
    else updateBuild(world, unit, task);
  }
}

/** The thing being gathered from: a node, a Garden building, or an animal's carcass. */
interface Source {
  area: Area;
  node: ResourceNode | null;
  building: Building | null;
  carcass: Unit | null;
}


function findSource(world: World, unit: Unit, task: Task): Source | null {
  const node = world.nodes.get(task.targetId);
  if (node) return { area: nodeArea(node), node, building: null, carcass: null };
  const animal = world.units.get(task.targetId);
  if (animal?.carcass) {
    // The tile it lies on, so approach points line up with the grid like a node's.
    const area = { x: Math.floor(animal.x), y: Math.floor(animal.y), size: 1 };
    return { area, node: null, building: null, carcass: animal };
  }
  const building = world.buildings.get(task.targetId);
  if (building && building.owner === unit.owner && building.complete && buildingType(building.kind).produces) {
    return { area: building, node: null, building, carcass: null };
  }
  return null;
}

function updateGather(world: World, unit: Unit, task: Task): void {
  if (task.phase === 'return') {
    updateReturn(world, unit, task);
    return;
  }

  // Still alive: hunt it.
  const prey = world.units.get(task.targetId);
  if (prey && !prey.carcass && unitType(prey.kind).animal) {
    if (unit.attackTargetId !== prey.id) setAttackTarget(unit, prey.id, false);
    task.homeX = prey.x;
    task.homeY = prey.y;
    return;
  }

  let source = findSource(world, unit, task);
  if (!source) {
    // Used up (or destroyed): find a similar node near the old one.
    const replacement = task.resource
      ? findNode(world, task.resource, task.homeX, task.homeY, REPLACEMENT_RANGE, gathererCounts(world), 0, isNaval(unit))
      : null;
    if (!replacement) {
      if (unit.carry > 0) task.phase = 'return';
      else unit.task = null;
      return;
    }
    task.targetId = replacement.id;
    task.homeX = replacement.x + 0.5;
    task.homeY = replacement.y + 0.5;
    task.phase = 'approach';
    task.fails = 0;
    unit.lastGatherId = replacement.id;
    source = { area: nodeArea(replacement), node: replacement, building: null, carcass: null };
  }

  if (task.phase === 'approach') {
    if (approach(world, unit, task, source.area)) task.phase = 'work';
    return;
  }

  // Working.
  if (!inReach(unit, source.area, WORK_SLACK)) {
    task.phase = 'approach'; // Pushed away by another unit.
    return;
  }
  const resource = task.resource as ResourceType;
  if (unit.carryType !== resource) {
    unit.carryType = resource;
    unit.carry = 0;
  }
  face(unit, source.area);

  const player = playerById(world, unit.owner);
  const boost = player ? player.research.gather(gatherCategory(source, resource)) : 1;
  const gatherRate = (statsOf(world, unit).gather?.[resource] ?? 0) * boost;
  let amount = gatherRate * DT;
  if (source.building) {
    const produces = buildingType(source.building.kind).produces;
    amount = Math.min(amount, (produces?.rate ?? 0) * boost * DT);
    if (!gardenTurn(world, unit, source.building)) return;
  }
  if (source.node) amount = Math.min(amount, source.node.amount);
  if (source.carcass) amount = Math.min(amount, source.carcass.food);
  const capacity = carryCapacity(unit);
  amount = Math.min(amount, capacity - unit.carry);
  unit.carry += amount;
  if (source.node) {
    source.node.amount -= amount;
    world.nodeAmounts[source.node.id - 1] = source.node.amount;
    if (source.node.amount <= 1e-6) removeNode(world, source.node);
  }
  if (source.carcass) {
    source.carcass.food -= amount;
    if (source.carcass.food <= 1e-6) world.units.delete(source.carcass.id);
  }
  if (unit.carry >= capacity - 1e-6) {
    task.phase = 'return';
    task.dropId = 0;
    task.fails = 0;
  }
}

/** Only the first few villagers (by id) working a Garden actually farm it; the rest wait. */
function gardenTurn(world: World, unit: Unit, garden: Building): boolean {
  const limit = buildingType(garden.kind).produces?.maxGatherers ?? 1;
  let ahead = 0;
  for (const other of world.units.values()) {
    if (other === unit) break;
    if (other.task?.type === 'gather' && other.task.targetId === garden.id && other.task.phase === 'work') ahead++;
  }
  return ahead < limit;
}

function updateReturn(world: World, unit: Unit, task: Task): void {
  let drop = task.dropId ? world.buildings.get(task.dropId) : undefined;
  if (!drop || drop.owner !== unit.owner || !drop.complete || !takesLoadFrom(drop, unit)) {
    drop = nearestDropOff(world, unit) ?? undefined;
    task.dropId = 0;
  }
  if (!drop) {
    stopUnit(unit);
    unit.task = null; // Nowhere to take it: wait with the load.
    return;
  }
  if (!approach(world, unit, task, drop)) return;

  const player = playerById(world, unit.owner);
  if (player && unit.carryType) {
    // Town Centers and Capitols count stone, gold and iron for more (EE's populated town bonus).
    const mined = unit.carryType === 'stone' || unit.carryType === 'gold' || unit.carryType === 'iron';
    const amount = unit.carry * (mined ? 1 + (buildingType(drop.kind).dropBonus ?? 0) : 1);
    player.resources[unit.carryType] += amount;
    player.tally.gathered[unit.carryType] += amount;
  }
  unit.carry = 0;
  task.phase = 'approach';
  task.dropId = 0;
  task.fails = 0;
}

function updateBuild(world: World, unit: Unit, task: Task): void {
  const building = world.buildings.get(task.targetId);
  if (!building || building.complete || building.owner !== unit.owner) {
    finishBuildTask(world, unit, building);
    return;
  }
  if (task.phase === 'approach') {
    if (approach(world, unit, task, building)) task.phase = 'work';
    return;
  }
  if (!inReach(unit, building, WORK_SLACK)) {
    task.phase = 'approach';
    return;
  }
  face(unit, building);
  building.progress += DT;
  if (building.progress >= buildingType(building.kind).buildTime) {
    finishBuilding(building, world.tick);
    if (buildingType(building.kind).wonder) world.events.wonders = true;
    const owner = playerById(world, building.owner);
    if (owner) owner.tally.built[building.kind] = (owner.tally.built[building.kind] ?? 0) + 1;
    finishBuildTask(world, unit, building);
  }
}

/** Builders look this far for another of their own unfinished buildings to help with (wall lines, groups of huts). */
const NEXT_BUILD_RANGE = 6;

/** After building: farm a new Garden, else help with the nearest unfinished building nearby, else stand by. */
function finishBuildTask(world: World, unit: Unit, building: Building | undefined): void {
  unit.task = null;
  if (building?.complete && building.owner === unit.owner && buildingType(building.kind).produces) {
    startGather(world, unit, building.id);
    return;
  }
  let next: Building | null = null;
  let best = NEXT_BUILD_RANGE;
  for (const other of world.buildings.values()) {
    if (other.owner !== unit.owner || other.complete || other === building) continue;
    const distance = distanceToArea(unit.x, unit.y, other);
    if (distance < best) {
      best = distance;
      next = other;
    }
  }
  if (next) startBuild(unit, next);
}

/**
 * Walks toward an area until within reach. Returns true once the unit is in
 * reach (and stopped). Drops the task after too many failed walks.
 */
function approach(world: World, unit: Unit, task: Task, area: Area): boolean {
  if (inReach(unit, area)) {
    if (unit.order) stopUnit(unit);
    task.fails = 0;
    return true;
  }
  if (unit.order) return false; // Still walking.

  const point = task.fails < MAX_TASK_FAILS ? approachPoint(world, unit, area) : null;
  if (!point) {
    giveUp(world, unit, task);
    return false;
  }
  task.fails++;
  issueMove(world, [unit], point[0], point[1]);
  return false;
}

/** Can't get to the target: a gatherer looks for another node of the same kind, anyone else stops. */
function giveUp(world: World, unit: Unit, task: Task): void {
  if (task.type === 'gather' && task.phase === 'approach' && task.resource) {
    const other = findNode(world, task.resource, unit.x, unit.y, REPLACEMENT_RANGE, gathererCounts(world), task.targetId, isNaval(unit));
    if (other) {
      task.targetId = other.id;
      task.homeX = other.x + 0.5;
      task.homeY = other.y + 0.5;
      task.fails = 0;
      unit.lastGatherId = other.id;
      return;
    }
  }
  unit.task = null;
}

function face(unit: Unit, area: Area): void {
  const half = area.size / 2;
  const dx = area.x + half - unit.x;
  const dy = area.y + half - unit.y;
  if (dx * dx + dy * dy > 1e-6) unit.dir = directionFromVector(dx, dy);
}
