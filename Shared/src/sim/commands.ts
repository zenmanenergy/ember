// Player commands. Everything a player (or later, an AI) does to the game
// is one of these. The server checks their shape before they reach the
// simulation, and applyCommand only ever acts on the player's own units and
// buildings, so a bad or malicious command can never affect anyone else.

import { MAX_TRAIN_QUEUE, MAX_UNITS_PER_COMMAND } from './constants';
import { BUILDING_TYPES, buildingType } from '../data/buildings/index';
import { UNIT_TYPES, unitType } from '../data/units/index';
import { canAfford, pay, refund } from '../data/resources';
import { issueMove, stopUnit } from './systems/pathing-system';
import { findNode, gathererCounts, startBuild, startGather, startReturn } from './systems/task-system';
import { checkPlacement } from './placement';
import { addBuilding, playerById } from './world';
import { ERAS } from '../data/eras';
import { orderAbility } from './systems/ability-system';
import { canSeeTarget, clearAttackTarget, setAttackTarget } from './systems/combat-system';
import { defeatPlayer } from './systems/defeat-system';
import type { Building, Unit, World } from './world';

export type PlayerCommand =
  | { type: 'move'; unitIds: number[]; x: number; y: number }
  | { type: 'stop'; unitIds: number[] }
  /** Gather from a node or Garden; or, with a drop-off as target, deliver what you carry. Non-villagers just walk there. */
  | { type: 'gather'; unitIds: number[]; targetId: number }
  /** Help construct one of your buildings. */
  | { type: 'build'; unitIds: number[]; buildingId: number }
  /** Place a new building (top-left tile x, y) and send villagers to build it. */
  | { type: 'place'; unitIds: number[]; kind: number; x: number; y: number }
  | { type: 'train'; buildingId: number; kind: number }
  /** Cancel a queued unit (refunded in full). */
  | { type: 'cancel'; buildingId: number; index: number }
  /** Where new units go. targetId: a resource node villagers should gather from (0 for none). */
  | { type: 'rally'; buildingIds: number[]; x: number; y: number; targetId: number }
  /** Attack an enemy unit or building, or (villagers) hunt an animal. */
  | { type: 'attack'; unitIds: number[]; targetId: number }
  /** Give up: everything you own is removed and you're out of the match. */
  | { type: 'resign' }
  /** Start advancing to the next era at your Hearth (paid now), or cancel it (refunded in full). */
  | { type: 'advance'; buildingId: number }
  | { type: 'cancelAdvance'; buildingId: number }
  /** Use the selected units' ability: at a point (Lightning) or where they stand (War Cry). */
  | { type: 'ability'; unitIds: number[]; x: number; y: number }
  /** Place a line of wall from tile (x1, y1) to tile (x2, y2) and send villagers to build it. */
  | { type: 'wall'; unitIds: number[]; kind: number; x1: number; y1: number; x2: number; y2: number };

/** Longest wall line one command can place, in tiles. */
export const MAX_WALL_LENGTH = 40;

/** The player's own, existing units from a list of ids, without duplicates. */
function ownedUnits(world: World, playerId: number, unitIds: number[]): Unit[] {
  const result: Unit[] = [];
  const seen = new Set<number>();
  for (const id of unitIds.slice(0, MAX_UNITS_PER_COMMAND)) {
    if (seen.has(id)) continue;
    seen.add(id);
    const unit = world.units.get(id);
    if (unit && unit.owner === playerId) result.push(unit);
  }
  return result;
}

function ownedBuilding(world: World, playerId: number, id: number): Building | null {
  const building = world.buildings.get(id);
  return building && building.owner === playerId ? building : null;
}

function clampToMap(world: World, value: number): number {
  return Math.min(world.map.size - 0.01, Math.max(0.01, value));
}

/** Clears what a unit was doing before it gets a new order. Keeps what it carries. */
function resetUnit(unit: Unit): void {
  stopUnit(unit);
  unit.task = null;
  unit.cast = null;
  clearAttackTarget(unit);
}

export function applyCommand(world: World, playerId: number, command: PlayerCommand): void {
  const player = playerById(world, playerId);
  if (!player || player.defeated || world.winners) return;
  switch (command.type) {
    case 'resign':
      defeatPlayer(world, player);
      return;
    case 'attack':
      attack(world, playerId, command.unitIds, command.targetId);
      return;
    case 'move': {
      const units = ownedUnits(world, playerId, command.unitIds);
      for (const unit of units) {
        unit.task = null;
        unit.cast = null;
        clearAttackTarget(unit);
      }
      issueMove(world, units, clampToMap(world, command.x), clampToMap(world, command.y));
      return;
    }
    case 'stop':
      for (const unit of ownedUnits(world, playerId, command.unitIds)) resetUnit(unit);
      return;
    case 'gather':
      gather(world, playerId, command.unitIds, command.targetId);
      return;
    case 'build': {
      const building = ownedBuilding(world, playerId, command.buildingId);
      if (!building || building.complete) return;
      sendBuilders(world, ownedUnits(world, playerId, command.unitIds), building);
      return;
    }
    case 'place':
      place(world, playerId, command.unitIds, command.kind, command.x, command.y);
      return;
    case 'train': {
      const building = ownedBuilding(world, playerId, command.buildingId);
      if (!building || !building.complete || building.queue.length >= MAX_TRAIN_QUEUE) return;
      if (!UNIT_TYPES[command.kind]) return;
      const unit = unitType(command.kind);
      if (!buildingType(building.kind).trains.includes(unit.id) || unit.era > player.era) return;
      if (unit.hero && heroCount(world, playerId, command.kind) > 0) return;
      const cost = unit.cost;
      if (!canAfford(player.resources, cost)) return;
      pay(player.resources, cost);
      building.queue.push(command.kind);
      return;
    }
    case 'cancel': {
      const building = ownedBuilding(world, playerId, command.buildingId);
      const kind = building?.queue[command.index];
      if (!building || kind === undefined) return;
      building.queue.splice(command.index, 1);
      if (command.index === 0) building.trainProgress = 0;
      refund(player.resources, unitType(kind).cost);
      return;
    }
    case 'advance': {
      const building = ownedBuilding(world, playerId, command.buildingId);
      const next = ERAS.find((era) => era.number === player.era + 1);
      if (!building || !building.complete || !buildingType(building.kind).advancesEra || !next) return;
      // One advance at a time.
      for (const other of world.buildings.values()) if (other.owner === playerId && other.advance >= 0) return;
      if (!canAfford(player.resources, next.advanceCost)) return;
      pay(player.resources, next.advanceCost);
      building.advance = 0;
      return;
    }
    case 'cancelAdvance': {
      const building = ownedBuilding(world, playerId, command.buildingId);
      const next = ERAS.find((era) => era.number === player.era + 1);
      if (!building || building.advance < 0 || !next) return;
      building.advance = -1;
      refund(player.resources, next.advanceCost);
      return;
    }
    case 'ability': {
      const units = ownedUnits(world, playerId, command.unitIds).filter((unit) => unitType(unit.kind).ability);
      const x = clampToMap(world, command.x);
      const y = clampToMap(world, command.y);
      // Point abilities: only the nearest ready caster goes (one lightning per click). Others: all of them.
      const pointCasters = units.filter((unit) => (unitType(unit.kind).ability?.range ?? 0) > 0 && unit.abilityCooldown === 0);
      pointCasters.sort((a, b) => (a.x - x) ** 2 + (a.y - y) ** 2 - ((b.x - x) ** 2 + (b.y - y) ** 2) || a.id - b.id);
      const caster = pointCasters[0];
      if (caster) {
        resetUnit(caster);
        orderAbility(world, caster, x, y);
      }
      for (const unit of units) {
        if ((unitType(unit.kind).ability?.range ?? 0) === 0) orderAbility(world, unit, x, y);
      }
      return;
    }
    case 'wall':
      placeWall(world, playerId, command);
      return;
    case 'rally':
      for (const id of command.buildingIds.slice(0, MAX_UNITS_PER_COMMAND)) {
        const building = ownedBuilding(world, playerId, id);
        if (!building) continue;
        building.rally = {
          x: clampToMap(world, command.x),
          y: clampToMap(world, command.y),
          targetId: world.nodes.has(command.targetId) ? command.targetId : 0,
        };
      }
      return;
  }
}

function attack(world: World, playerId: number, unitIds: number[], targetId: number): void {
  const units = ownedUnits(world, playerId, unitIds);
  const victim = world.units.get(targetId);
  const building = world.buildings.get(targetId);
  const owner = victim?.owner ?? building?.owner;
  if (owner === undefined || owner === playerId || victim?.carcass) return;
  if (!canSeeTarget(world, playerId, targetId)) return;
  const animal = victim !== undefined && unitType(victim.kind).animal !== undefined;
  for (const unit of units) {
    const type = unitType(unit.kind);
    resetUnit(unit);
    // Villagers hunt animals: kill, then gather the carcass.
    if (animal && type.gather) startGather(world, unit, targetId);
    else if (type.attack) setAttackTarget(unit, targetId, false);
  }
}

function sendBuilders(world: World, units: Unit[], building: Building): Unit[] {
  const builders: Unit[] = [];
  for (const unit of units) {
    if (!unitType(unit.kind).builds) continue;
    resetUnit(unit);
    if (startBuild(unit, building)) builders.push(unit);
  }
  return builders;
}

function gather(world: World, playerId: number, unitIds: number[], targetId: number): void {
  const units = ownedUnits(world, playerId, unitIds);
  if (units.length === 0) return;

  const node = world.nodes.get(targetId);
  const building = world.buildings.get(targetId);
  const carcass = world.units.get(targetId);
  const others: Unit[] = [];
  let walkTo: [number, number] | null = null;

  if (carcass?.carcass && carcass.food > 0) {
    // Food left on a killed animal.
    walkTo = [carcass.x, carcass.y];
    for (const unit of units) {
      if (!unitType(unit.kind).gather) {
        others.push(unit);
        continue;
      }
      resetUnit(unit);
      startGather(world, unit, carcass.id);
    }
  } else if (node) {
    walkTo = [node.x + 0.5, node.y + 0.5];
    // Spread villagers over nearby nodes of the same kind once the clicked one is full.
    const counts = gathererCounts(world);
    for (const unit of units) {
      if (!unitType(unit.kind).gather) {
        others.push(unit);
        continue;
      }
      resetUnit(unit);
      let target = node;
      if ((counts.get(node.id) ?? 0) >= node.maxGatherers) {
        target = findNode(world, node.resource, node.x + 0.5, node.y + 0.5, 8, counts) ?? node;
      }
      counts.set(target.id, (counts.get(target.id) ?? 0) + 1);
      startGather(world, unit, target.id);
    }
  } else if (building && building.owner === playerId) {
    const half = building.size / 2;
    walkTo = [building.x + half, building.y + half];
    const type = buildingType(building.kind);
    for (const unit of units) {
      if (!unitType(unit.kind).gather) {
        others.push(unit);
        continue;
      }
      resetUnit(unit);
      if (!building.complete) startBuild(unit, building);
      else if (type.dropOff && unit.carry > 0) startReturn(unit, building.id);
      else if (!type.produces || !startGather(world, unit, building.id)) others.push(unit);
    }
  } else {
    return;
  }

  for (const unit of others) unit.task = null;
  issueMove(world, others, clampToMap(world, walkTo[0]), clampToMap(world, walkTo[1]));
}

/** Hero units the player has alive or in training. */
function heroCount(world: World, playerId: number, kind: number): number {
  let count = 0;
  for (const unit of world.units.values()) if (unit.owner === playerId && unit.kind === kind) count++;
  for (const building of world.buildings.values()) {
    if (building.owner === playerId) count += building.queue.filter((queued) => queued === kind).length;
  }
  return count;
}

/** Tiles from (x1, y1) to (x2, y2), each sharing a side with the next, so a wall line has no diagonal gaps. */
export function wallLine(x1: number, y1: number, x2: number, y2: number): Array<[number, number]> {
  const tiles: Array<[number, number]> = [[x1, y1]];
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
  let px = x1;
  let py = y1;
  for (let i = 1; i <= steps && tiles.length < MAX_WALL_LENGTH; i++) {
    const x = Math.round(x1 + ((x2 - x1) * i) / steps);
    const y = Math.round(y1 + ((y2 - y1) * i) / steps);
    if (x !== px && y !== py) tiles.push([x, py]);
    tiles.push([x, y]);
    px = x;
    py = y;
  }
  return tiles.slice(0, MAX_WALL_LENGTH);
}

function placeWall(world: World, playerId: number, command: Extract<PlayerCommand, { type: 'wall' }>): void {
  const player = playerById(world, playerId);
  const type = BUILDING_TYPES[command.kind];
  if (!player || !type || !type.wall || type.era > player.era) return;
  const builders = ownedUnits(world, playerId, command.unitIds).filter((unit) => unitType(unit.kind).builds);
  if (builders.length === 0) return;
  let first: Building | null = null;
  for (const [x, y] of wallLine(command.x1, command.y1, command.x2, command.y2)) {
    if (checkPlacement(world.map, world.grid, player.explored, x, y, 1) !== null) continue;
    if (!canAfford(player.resources, type.cost)) break;
    pay(player.resources, type.cost);
    const segment = addBuilding(world, playerId, command.kind, x, y);
    first ??= segment;
  }
  // Builders start on the first segment and move along the line by themselves.
  if (first) sendBuilders(world, builders, first);
}

function place(world: World, playerId: number, unitIds: number[], kind: number, x: number, y: number): void {
  const player = playerById(world, playerId);
  const type = BUILDING_TYPES[kind];
  if (!player || !type || type.buildSlot < 0 || type.era > player.era) return;
  const builders = ownedUnits(world, playerId, unitIds).filter((unit) => unitType(unit.kind).builds);
  if (builders.length === 0) return;
  if (checkPlacement(world.map, world.grid, player.explored, x, y, type.size) !== null) return;
  if (!canAfford(player.resources, type.cost)) return;

  pay(player.resources, type.cost);
  const building = addBuilding(world, playerId, kind, x, y);
  sendBuilders(world, builders, building);
}
