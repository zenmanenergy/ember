// Player commands. Everything a player (or later, an AI) does to the game
// is one of these. The server checks their shape before they reach the
// simulation, and applyCommand only ever acts on the player's own units and
// buildings, so a bad or malicious command can never affect anyone else.

import { MAX_TRAIN_QUEUE, MAX_UNITS_PER_COMMAND } from './constants';
import { BUILDING_TYPES, buildingType } from '../data/buildings/index';
import { UNIT_TYPES, unitType } from '../data/units/index';
import type { Cost } from '../data/resources';
import { RESEARCH_QUEUE_BASE, UPGRADE_QUEUE_BASE, lineCount, queueItem, researchProblem, techCost, upgradeProblem, upgradeTarget } from './research';
import { canAfford, pay, refund } from '../data/resources';
import { issueMove, stopUnit } from './systems/pathing-system';
import { findNode, gathererCounts, startBuild, startGather, startReturn, takesLoadFrom } from './systems/task-system';
import { orderBoard, orderUnload } from './systems/transport-system';
import { isNaval } from './naval';
import { isPlane, launchSortie, recallPlanes } from './air';
import { checkBuildingPlacement, checkPlacement, nearProblem } from './placement';
import { addBuilding, playerById, removeBuilding } from './world';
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
  /** Queue research at a building: an upgrade, an improvement or a building tech (index into TECHS). */
  | { type: 'research'; buildingId: number; tech: number }
  /** Queue the building's own upgrade (Settlement to Town Center, Town Center to Capitol). */
  | { type: 'upgradeBuilding'; buildingId: number }
  /** Cancel a queued unit or research (refunded in full). */
  | { type: 'cancel'; buildingId: number; index: number }
  /** Where new units go. targetId: a resource node villagers should gather from (0 for none). */
  | { type: 'rally'; buildingIds: number[]; x: number; y: number; targetId: number }
  /** Airports: every plane parked there flies a sortie at the spot, or at the enemy unit or building targetId. */
  | { type: 'sortie'; buildingIds: number[]; x: number; y: number; targetId: number }
  /** Attack an enemy unit or building, or (villagers) hunt an animal. */
  | { type: 'attack'; unitIds: number[]; targetId: number }
  /** Give up: everything you own is removed and you're out of the match. */
  | { type: 'resign' }
  /** Start advancing to the next era at your Hearth (paid now), or cancel it (refunded in full). */
  | { type: 'advance'; buildingId: number }
  | { type: 'cancelAdvance'; buildingId: number }
  /** Use the selected units' ability: at a point (Lightning) or where they stand (War Cry). */
  | { type: 'ability'; unitIds: number[]; x: number; y: number }
  /** Land units go aboard one of your transports. */
  | { type: 'board'; unitIds: number[]; transportId: number }
  /** Transports put everyone aboard ashore near (x, y). */
  | { type: 'unload'; unitIds: number[]; x: number; y: number }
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
  unit.boardingId = 0;
  unit.unloadAt = null;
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
      const all = ownedUnits(world, playerId, command.unitIds);
      // Planes sent somewhere fly a sortie there.
      launchSortie(all.filter(isPlane), clampToMap(world, command.x), clampToMap(world, command.y), 0);
      const units = all.filter((unit) => !isPlane(unit));
      for (const unit of units) {
        unit.task = null;
        unit.cast = null;
        unit.boardingId = 0;
        unit.unloadAt = null;
        clearAttackTarget(unit);
      }
      issueMove(world, units, clampToMap(world, command.x), clampToMap(world, command.y));
      return;
    }
    case 'board': {
      const transport = world.units.get(command.transportId);
      if (!transport || transport.owner !== playerId) return;
      orderBoard(world, ownedUnits(world, playerId, command.unitIds).filter((unit) => !isPlane(unit)), transport);
      return;
    }
    case 'unload':
      orderUnload(world, ownedUnits(world, playerId, command.unitIds), clampToMap(world, command.x), clampToMap(world, command.y));
      return;
    case 'stop': {
      const units = ownedUnits(world, playerId, command.unitIds);
      recallPlanes(units.filter(isPlane)); // Stop calls planes home.
      for (const unit of units) if (!isPlane(unit)) resetUnit(unit);
      return;
    }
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
      if (!Number.isInteger(command.kind) || !UNIT_TYPES[command.kind]) return;
      const unit = unitType(command.kind);
      if (!buildingType(building.kind).trains.includes(unit.id)) return;
      // Not yet researched, or its upgrade is trained instead.
      if (!player.research.canTrain(command.kind, player.era)) return;
      if (unit.hero && lineCount(world, playerId, command.kind) > 0) return;
      enqueue(player.resources, building, command.kind, unit.cost);
      return;
    }
    case 'research': {
      const building = ownedBuilding(world, playerId, command.buildingId);
      if (!building || building.queue.length >= MAX_TRAIN_QUEUE || !Number.isInteger(command.tech)) return;
      if (researchProblem(world, player, building, command.tech) !== null) return;
      enqueue(player.resources, building, RESEARCH_QUEUE_BASE + command.tech, techCost(world, player, command.tech));
      return;
    }
    case 'upgradeBuilding': {
      const building = ownedBuilding(world, playerId, command.buildingId);
      if (!building || building.queue.length >= MAX_TRAIN_QUEUE) return;
      if (upgradeProblem(world, player, building) !== null) return;
      const target = upgradeTarget(building);
      enqueue(player.resources, building, UPGRADE_QUEUE_BASE + target, buildingType(target).upgradeCost ?? {});
      return;
    }
    case 'cancel': {
      const building = ownedBuilding(world, playerId, command.buildingId);
      const entry = building?.queue[command.index];
      if (!building || entry === undefined) return;
      // Research that later queued steps need goes with them.
      const indexes = [command.index];
      const item = queueItem(entry);
      if (item.type === 'tech') {
        building.queue.forEach((other, index) => {
          const next = queueItem(other);
          if (index > command.index && next.type === 'tech' && next.tech.requires === item.tech.id && !player.research.has(item.index)) indexes.push(index);
        });
      }
      for (const index of indexes.sort((a, b) => b - a)) {
        building.queue.splice(index, 1);
        const paid = building.queuePaid.splice(index, 1)[0];
        if (paid) refund(player.resources, paid);
        if (index === 0) building.trainProgress = 0;
      }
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
    case 'sortie':
      airportSortie(world, playerId, command);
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
  const tx = victim ? victim.x : (building as Building).x + (building as Building).size / 2;
  const ty = victim ? victim.y : (building as Building).y + (building as Building).size / 2;
  launchSortie(units.filter(isPlane), tx, ty, targetId);
  for (const unit of units) {
    if (isPlane(unit)) continue;
    const type = unitType(unit.kind);
    resetUnit(unit);
    // Villagers hunt animals: kill, then gather the carcass.
    if (animal && type.gather) startGather(world, unit, targetId);
    else if (type.attack && !(type.attack.buildingsOnly && victim)) setAttackTarget(unit, targetId, false);
  }
}

function airportSortie(world: World, playerId: number, command: Extract<PlayerCommand, { type: 'sortie' }>): void {
  const airports = new Set<number>();
  for (const id of command.buildingIds.slice(0, MAX_UNITS_PER_COMMAND)) {
    const building = ownedBuilding(world, playerId, id);
    if (building?.complete && buildingType(building.kind).airport) airports.add(building.id);
  }
  if (airports.size === 0) return;
  const planes = [...world.units.values()].filter(
    (unit) => unit.owner === playerId && unit.air?.mode === 'parked' && airports.has(unit.air.homeId),
  );
  if (planes.length === 0) return;
  // An enemy in sight: attack it. Anything else: fly to the spot and attack what is there.
  const victim = world.units.get(command.targetId);
  const building = world.buildings.get(command.targetId);
  const owner = victim?.owner ?? building?.owner;
  if (command.targetId !== 0 && owner !== undefined && owner !== playerId && !victim?.carcass && canSeeTarget(world, playerId, command.targetId)) {
    attack(world, playerId, planes.map((unit) => unit.id), command.targetId);
    return;
  }
  launchSortie(planes, clampToMap(world, command.x), clampToMap(world, command.y), 0);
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
        target = findNode(world, node.resource, node.x + 0.5, node.y + 0.5, 8, counts, 0, isNaval(unit)) ?? node;
      }
      if (!startGather(world, unit, target.id)) {
        others.push(unit); // A villager can't fish, and a boat only fishes: walk (or sail) there instead.
        continue;
      }
      counts.set(target.id, (counts.get(target.id) ?? 0) + 1);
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
      else if (takesLoadFrom(building, unit) && unit.carry > 0) startReturn(unit, building.id);
      else if (!type.produces || !startGather(world, unit, building.id)) others.push(unit);
    }
  } else {
    return;
  }

  for (const unit of others) unit.task = null;
  issueMove(world, others, clampToMap(world, walkTo[0]), clampToMap(world, walkTo[1]));
}

/** Pays and queues an entry, remembering what was paid for a refund. */
function enqueue(resources: Parameters<typeof pay>[0], building: Building, entry: number, cost: Cost): void {
  if (!canAfford(resources, cost)) return;
  pay(resources, cost);
  building.queue.push(entry);
  building.queuePaid.push({ ...cost });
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

/** The player's own wall segment on tile (x, y), if there is one. */
export function ownWallAt(world: World, playerId: number, x: number, y: number): Building | null {
  for (const building of world.buildings.values()) {
    if (building.owner === playerId && building.x === x && building.y === y && buildingType(building.kind).wall) return building;
  }
  return null;
}

function place(world: World, playerId: number, unitIds: number[], kind: number, x: number, y: number): void {
  const player = playerById(world, playerId);
  const type = BUILDING_TYPES[kind];
  if (!player || !type || type.buildSlot < 0 || type.era > player.era) return;
  if (type.retireEra !== undefined && player.era >= type.retireEra) return;
  const builders = ownedUnits(world, playerId, unitIds).filter((unit) => unitType(unit.kind).builds);
  if (builders.length === 0) return;
  if (nearProblem(world, playerId, kind, x, y) !== null) return;
  // A gate can go on one of your own wall segments, taking its place (as in EE, where walls become gates).
  const wall = type.gate ? ownWallAt(world, playerId, x, y) : null;
  if (!wall && checkBuildingPlacement(world.map, world.grid, world.water, player.explored, kind, x, y) !== null) return;
  if (!canAfford(player.resources, type.cost)) return;
  if (wall) removeBuilding(world, wall);

  pay(player.resources, type.cost);
  const building = addBuilding(world, playerId, kind, x, y);
  sendBuilders(world, builders, building);
}
