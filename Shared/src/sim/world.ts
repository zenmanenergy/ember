// The simulation state for one match, and how a new match is set up.

import { objectBlocks } from '../map/types';
import type { GameMap, MapObjectKind } from '../map/types';
import { PassGrid } from '../path/grid';
import { Pathfinder } from '../path/pathfinder';
import { HEARTH, buildingKind, buildingType } from '../data/buildings/index';
import { STARTING_UNITS, unitKind, unitType } from '../data/units/index';
import type { UnitType } from '../data/units/index';
import type { ProjectileKind } from '../data/units/types';
import type { BuildingType } from '../data/buildings/index';
import { PlayerResearch } from '../data/effective';
import type { Cost } from '../data/resources';
import { RESOURCE_NODES, STARTING_RESOURCES } from '../data/resources';
import type { ResourceType, Resources } from '../data/resources';
import { SpatialHash } from './spatial-hash';
import { emptyTally } from './stats';
import type { PlayerTally } from './stats';

/** Facing, in screen directions: 0 s, 1 se, 2 e, 3 ne, 4 n, 5 nw, 6 w, 7 sw. */
export type Direction = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface MoveOrder {
  /** This unit's own destination (its slot in the group formation). */
  goalX: number;
  goalY: number;
  /** Units ordered together share a group id. */
  group: number;
}

/**
 * What a villager is working on. Move and stop orders clear it; finishing a
 * walk does not, so a task can send its unit walking and pick up again when
 * it arrives.
 */
export interface Task {
  type: 'gather' | 'build';
  /** Resource node id, or building id (a Garden to farm, or a building to construct). */
  targetId: number;
  /** approach: walking to the target. work: gathering or building. return: carrying resources to a drop-off. */
  phase: 'approach' | 'work' | 'return';
  /** gather: what is being gathered, so a depleted node can be swapped for a similar one nearby. */
  resource: ResourceType | null;
  /** Where the last target was, to look for a replacement near it. */
  homeX: number;
  homeY: number;
  /** return: a drop-off the player picked, or 0 for the nearest. */
  dropId: number;
  /** Walks that ended without reaching the target; the task is dropped after a few. */
  fails: number;
}

export interface Unit {
  id: number;
  /** Player id of the owner. */
  owner: number;
  /** Index into UNIT_TYPES. */
  kind: number;
  x: number;
  y: number;
  radius: number;
  speed: number;
  sight: number;
  dir: Direction;

  order: MoveOrder | null;
  /** Waypoints [x0, y0, x1, y1, ...]; null while waiting for a path or when idle. */
  path: number[] | null;
  /** Index of the next waypoint (in points, not array slots). */
  pathIndex: number;
  pathComplete: boolean;
  /** Increases every time the path changes, so the server knows when to resend it. */
  pathVersion: number;
  pathPending: boolean;
  /**
   * Group moves: the part of the leader's path this unit will follow. While
   * set, the unit's own search only goes as far as the first point of the
   * tail, which is short and cheap.
   */
  pathTail: number[] | null;
  repaths: number;
  /** Ticks since the unit last made real progress along its path. */
  stuckTicks: number;
  /** Path index and distance to that waypoint when stuckTicks last reset (-1: reset on the next tick). */
  stuckIndex: number;
  stuckDistance: number;
  /** Group id of the last move this unit finished, used for group arrival. */
  arrivedGroup: number;
  /** Position at the start of the tick, to measure actual movement. */
  prevX: number;
  prevY: number;

  task: Task | null;
  carryType: ResourceType | null;
  carry: number;
  /** The node this villager last gathered from, to go back after a manual drop-off. */
  lastGatherId: number;

  hp: number;
  /** Unit or building being attacked (0 = none). */
  attackTargetId: number;
  /** True when the unit picked the target itself (it gives up if the target leads it too far). */
  autoTarget: boolean;
  /** Where an automatic chase started, so units don't follow an enemy across the map. */
  guardX: number;
  guardY: number;
  /** Ticks until the next attack. */
  attackCooldown: number;
  /** Tick of the last chase path, so chasing doesn't search every tick. */
  chaseTick: number;
  /** Closest the current chase has got to its target, and chase paths since that got any closer. */
  chaseBest: number;
  chaseStalls: number;
  /** A killed animal: lies still and holds food until gathered. */
  carcass: boolean;
  food: number;

  /** Ticks until the unit's ability can be used again. */
  abilityCooldown: number;
  /** An ability ordered at a point: the unit walks into range, then uses it. */
  cast: { x: number; y: number } | null;
  /** War cry: extra damage (0.4 = +40%) until this tick. */
  buffUntil: number;
  buffBonus: number;
  /** Shield wall: armor added against every damage type until this tick. */
  armorUntil: number;
  armorBonus: number;
  /** Plague: loses plagueDps health a second until this tick, counted as damage by plagueOwner. */
  plagueUntil: number;
  plagueDps: number;
  plagueOwner: number;
  /** Healers: ticks until the next heal. */
  healCooldown: number;
  /** Transports: the land units on board (taken out of world.units while aboard). */
  cargo: Unit[];
  /** Land units: the transport this unit is walking to board (0 = none). */
  boardingId: number;
  /** Transports: where to put the cargo ashore (null = not unloading). */
  unloadAt: { x: number; y: number } | null;
  /** Planes: where the plane is in its sortie (see sim/air.ts). Null for everything else. */
  air: AirState | null;
}

/** A plane's sortie: parked at its Airport, out on a sortie, or flying home. */
export interface AirState {
  mode: 'parked' | 'sortie' | 'returning';
  /** The Airport it belongs to and lands at (0 = none left). */
  homeId: number;
  /** Ticks of fuel left. */
  fuel: number;
  /** Attacks left this sortie (-1 = unlimited). */
  ammo: number;
  /** Ticks until it is refuelled and rearmed after landing. */
  rearm: number;
  /** Where the sortie is headed: it circles here when it has nothing to attack. */
  goalX: number;
  goalY: number;
  /** A sortie ordered while it was still rearming: it takes off as soon as it is ready. */
  queued: boolean;
  /** Where it is on its circle over the goal (radians). */
  angle: number;
}

export type EffectKind = 'lightning' | 'warcry' | 'heal' | 'era' | 'convert' | 'shield' | 'plague' | 'rally' | 'splash' | 'battle_cry';

/** Owner id of wild animals. Never a player id. */
export const NATURE = 0;

export interface Projectile {
  owner: number;
  /** The unit (or tower) that threw it; it may be gone since. */
  attackerId: number;
  x: number;
  y: number;
  targetId: number;
  /** Damage to a unit (before armor) and to a building. */
  damage: number;
  buildingDamage: number;
  speed: number;
  /** Siege: other enemies within this many tiles of the target take half damage too (0 = none). */
  splash: number;
  /** Unit kind that threw it, for working out splash damage (-1 for towers). */
  kind: number;
  /** Battleships: where the shot lands. A target that has moved away from here is missed. */
  aimX?: number;
  aimY?: number;
}

/** Things that happened this tick that clients get told about (if they can see them). */
export interface TickEvents {
  /** Projectiles thrown: from, target id, flight time in ticks. */
  shots: Array<{ x: number; y: number; targetId: number; ticks: number; projectile: ProjectileKind }>;
  /** Units killed (not animals that became carcasses). */
  deaths: number[];
  /** Players defeated this tick. */
  defeated: number[];
  /** Players that reached a new era this tick. */
  eras: number[];
  /** Players that finished research this tick (everyone is told: research is public). */
  research: number[];
  /** Something about wonders changed this tick (one finished or fell): the server resends the wonder timers. */
  wonders: boolean;
  /** Things to show: lightning strikes, war cries, heals, era celebrations. */
  effects: Array<{ kind: EffectKind; x: number; y: number }>;
}

export function emptyEvents(): TickEvents {
  return { shots: [], deaths: [], defeated: [], eras: [], research: [], wonders: false, effects: [] };
}

/** A gatherable map object. Its id is its index in map.objects plus 1. */
export interface ResourceNode {
  id: number;
  kind: MapObjectKind;
  resource: ResourceType;
  x: number;
  y: number;
  amount: number;
  maxGatherers: number;
}

export interface Building {
  id: number;
  owner: number;
  /** Index into BUILDING_TYPES. */
  kind: number;
  /** Top-left tile of the footprint. */
  x: number;
  y: number;
  size: number;
  /** Seconds of building work done; complete once it reaches the type's buildTime. */
  progress: number;
  complete: boolean;
  /** Damage taken. Health is the type's hp (scaled by construction progress) minus this. */
  damage: number;
  /**
   * What is waiting here, the first in progress: unit kinds, research
   * (RESEARCH_QUEUE_BASE + tech index) and this building's own upgrade
   * (UPGRADE_QUEUE_BASE + building kind). See sim/research.ts.
   */
  queue: number[];
  /** What was paid for each queue entry, refunded in full on cancel. */
  queuePaid: Cost[];
  /** Seconds of work done on queue[0]. */
  trainProgress: number;
  /** Full health, with the owner's research and wonders (see refreshBuilding). */
  maxHp: number;
  /** Tick the building was finished (-1 while under construction). Wonders count from here. */
  completedTick: number;
  /** Where new units go: a point, plus a resource node id to gather from (0 = none). */
  rally: { x: number; y: number; targetId: number } | null;
  /** Seconds of work on advancing to the next era, or -1 when not advancing. Training waits meanwhile. */
  advance: number;
  /** Towers: ticks until the next shot, and the unit being shot at (0 = none). */
  attackCooldown: number;
  targetId: number;
}

export interface SimPlayer {
  id: number;
  slot: number;
  /** Center tile of this player's starting Hearth. */
  startX: number;
  startY: number;
  resources: Resources;
  /** Units alive, and room for units (from finished buildings, capped at POPULATION_CAP). */
  population: number;
  populationCap: number;
  /** 1 where this player has ever seen the tile. Buildings can only be placed on explored ground. */
  explored: Uint8Array;
  /** Out of the game: lost all buildings and villagers, or resigned. */
  defeated: boolean;
  /** Current era number (1 = Prehistoric). */
  era: number;
  /** Research done, and the unit and building stats it gives. */
  research: PlayerResearch;
  /** Totals for the end-of-match stats (see stats.ts). */
  tally: PlayerTally;
}

export interface World {
  tick: number;
  map: GameMap;
  grid: PassGrid;
  pathfinder: Pathfinder;
  /** Ships move on this grid instead: open on deep and shallow water. */
  water: PassGrid;
  waterPathfinder: Pathfinder;
  /** Barbarians move on this one: the land grid, but with forests open. */
  forest: PassGrid;
  forestPathfinder: Pathfinder;
  /** Units by id. Map iteration is insertion order, which is id order, so systems are deterministic. */
  units: Map<number, Unit>;
  /** Resource nodes still on the map, by id. */
  nodes: Map<number, ResourceNode>;
  /** Amount left in every map object by index (0 once used up). Snapshots read this. */
  nodeAmounts: Float32Array;
  buildings: Map<number, Building>;
  players: SimPlayer[];
  /** Units, buildings and nodes share one id space. Node ids come first (1 to map.objects.length). */
  nextEntityId: number;
  projectiles: Projectile[];
  events: TickEvents;
  /** Set when the match is decided: the players still standing. */
  winners: number[] | null;
  nextGroupId: number;
  pathQueue: number[];
  /** Path search nodes used so far this tick (see PATH_BUDGET_PER_TICK). */
  pathBudgetUsed: number;
  spatial: SpatialHash;
  /** Per player id: 1 where that player can currently see the tile. */
  visibility: Map<number, Uint8Array>;
  /** Per player id: the powers of the finished wonders they have standing (see wonder-system.ts). */
  wonderPowers: Map<number, Set<string>>;
  /** Player id and tick their wonder victory comes, for each player holding a wonder (oldest wonder counts). */
  wonderVictory: Map<number, number>;
}

export interface WorldPlayerSetup {
  id: number;
  slot: number;
}

export function createWorld(map: GameMap, setups: WorldPlayerSetup[]): World {
  const grid = PassGrid.fromMap(map);
  const water = PassGrid.waterFromMap(map);
  const forest = PassGrid.fromMap(map, true);
  const world: World = {
    tick: 0,
    map,
    grid,
    pathfinder: new Pathfinder(grid),
    water,
    waterPathfinder: new Pathfinder(water),
    forest,
    forestPathfinder: new Pathfinder(forest),
    units: new Map(),
    nodes: new Map(),
    nodeAmounts: new Float32Array(map.objects.length),
    buildings: new Map(),
    players: [],
    nextEntityId: map.objects.length + 1,
    projectiles: [],
    events: emptyEvents(),
    winners: null,
    nextGroupId: 1,
    pathQueue: [],
    pathBudgetUsed: 0,
    spatial: new SpatialHash(map.size),
    visibility: new Map(),
    wonderPowers: new Map(),
    wonderVictory: new Map(),
  };

  map.objects.forEach((object, index) => {
    const type = RESOURCE_NODES[object.kind];
    if (!type) return;
    world.nodes.set(index + 1, {
      id: index + 1,
      kind: object.kind,
      resource: type.resource,
      x: object.x,
      y: object.y,
      amount: type.amount,
      maxGatherers: type.maxGatherers,
    });
    world.nodeAmounts[index] = type.amount;
  });

  const half = Math.floor(HEARTH.size / 2);
  for (const setup of setups) {
    const start = map.starts[setup.slot];
    if (!start) throw new Error(`No start location for slot ${setup.slot}`);
    world.players.push({
      id: setup.id,
      slot: setup.slot,
      startX: start.x,
      startY: start.y,
      resources: { ...STARTING_RESOURCES },
      population: 0,
      populationCap: 0,
      explored: new Uint8Array(map.size * map.size),
      defeated: false,
      era: 1,
      research: new PlayerResearch(),
      tally: emptyTally(),
    });
    world.visibility.set(setup.id, new Uint8Array(map.size * map.size));
    const hearth = addBuilding(world, setup.id, buildingKind('hearth'), start.x - half, start.y - half);
    finishBuilding(hearth);
    spawnStartingUnits(world, setup.id, start.x, start.y);
  }

  // Deer on the map become wild units.
  const deer = unitKind('deer');
  for (const object of map.objects) {
    if (object.kind === 'deer') spawnUnit(world, NATURE, deer, object.x + 0.5, object.y + 0.5);
  }
  return world;
}

export function playerById(world: World, id: number): SimPlayer | undefined {
  return world.players.find((player) => player.id === id);
}

/** A unit kind's stats for this owner, with their research (wild animals: the plain stats). */
export function statsFor(world: World, owner: number, kind: number): UnitType {
  const player = owner === NATURE ? undefined : playerById(world, owner);
  return player ? player.research.unit(kind) : unitType(kind);
}

/** A unit's stats, with its owner's research. */
export function statsOf(world: World, unit: Unit): UnitType {
  return statsFor(world, unit.owner, unit.kind);
}

/** A building kind's stats for this owner, with their research. */
export function buildingStatsFor(world: World, owner: number, kind: number): BuildingType {
  const player = playerById(world, owner);
  return player ? player.research.building(kind) : buildingType(kind);
}

/** Players with a finished wonder of this power standing. Set by the wonder system once a second. */
export function hasWonder(world: World, owner: number, power: string): boolean {
  return world.wonderPowers.get(owner)?.has(power) ?? false;
}

/** Works out a building's full health again, keeping its damage (research or a wonder changed it). */
export function refreshBuilding(world: World, building: Building): void {
  const type = buildingStatsFor(world, building.owner, building.kind);
  const walls = type.wall || type.gate || type.attack !== undefined;
  building.maxHp = type.hp * (walls && hasWonder(world, building.owner, 'strong_walls') ? 2 : 1);
}

/** Works out a unit's speed, sight and health again after its owner's research changed (keeping its share of health). */
export function refreshUnit(world: World, unit: Unit, before: UnitType): void {
  const after = statsOf(world, unit);
  if (after.hp !== before.hp) unit.hp = (unit.hp / before.hp) * after.hp;
  unit.radius = after.radius;
  unit.speed = after.speed;
  unit.sight = after.sight;
}

/** Adds a building (as a construction site) and blocks its footprint. Placement rules are checked by the caller. */
export function addBuilding(world: World, owner: number, kind: number, x: number, y: number): Building {
  const type = buildingType(kind);
  const building: Building = {
    id: world.nextEntityId++,
    owner,
    kind,
    x,
    y,
    size: type.size,
    progress: 0,
    complete: false,
    damage: 0,
    queue: [],
    queuePaid: [],
    trainProgress: 0,
    maxHp: type.hp,
    completedTick: -1,
    rally: null,
    advance: -1,
    attackCooldown: 0,
    targetId: 0,
  };
  for (let ty = y; ty < y + type.size; ty++) {
    for (let tx = x; tx < x + type.size; tx++) {
      if (type.gate) {
        world.grid.setGate(tx, ty, owner);
        world.forest.setGate(tx, ty, owner);
      } else {
        world.grid.setBlocked(tx, ty, true);
        world.forest.setBlocked(tx, ty, true);
      }
    }
  }
  world.buildings.set(building.id, building);
  refreshBuilding(world, building);
  return building;
}

/** Current health of a building. Construction sites start weak and get stronger as they're built. */
export function buildingHp(building: Building): number {
  const type = buildingType(building.kind);
  const built = building.complete ? 1 : Math.max(0.1, building.progress / type.buildTime);
  return building.maxHp * built - building.damage;
}

/** Removes a building and frees its footprint. Its training queue is lost. */
export function removeBuilding(world: World, building: Building): void {
  world.buildings.delete(building.id);
  for (let ty = building.y; ty < building.y + building.size; ty++) {
    for (let tx = building.x; tx < building.x + building.size; tx++) {
      world.grid.setBlocked(tx, ty, false);
      world.forest.setBlocked(tx, ty, false);
    }
  }
}

export function finishBuilding(building: Building, tick = 0): void {
  building.progress = buildingType(building.kind).buildTime;
  building.complete = true;
  building.completedTick = tick;
}

/** Removes a used-up node and frees its tile. */
export function removeNode(world: World, node: ResourceNode): void {
  world.nodes.delete(node.id);
  world.nodeAmounts[node.id - 1] = 0;
  if (objectBlocks(node.kind)) {
    world.grid.setBlocked(node.x, node.y, false);
    world.forest.setBlocked(node.x, node.y, false);
  }
}

export function spawnUnit(world: World, owner: number, kind: number, x: number, y: number): Unit {
  const type = statsFor(world, owner, kind);
  const unit: Unit = {
    id: world.nextEntityId++,
    owner,
    kind,
    x,
    y,
    radius: type.radius,
    speed: type.speed,
    sight: type.sight,
    dir: 0,
    order: null,
    path: null,
    pathIndex: 0,
    pathComplete: true,
    pathVersion: 0,
    pathPending: false,
    pathTail: null,
    repaths: 0,
    stuckTicks: 0,
    stuckIndex: -1,
    stuckDistance: 0,
    arrivedGroup: 0,
    prevX: x,
    prevY: y,
    task: null,
    carryType: null,
    carry: 0,
    lastGatherId: 0,
    hp: type.hp,
    attackTargetId: 0,
    autoTarget: false,
    guardX: x,
    guardY: y,
    attackCooldown: 0,
    chaseTick: -1000,
    chaseBest: Infinity,
    chaseStalls: 0,
    carcass: false,
    food: 0,
    abilityCooldown: 0,
    cast: null,
    buffUntil: 0,
    buffBonus: 0,
    armorUntil: 0,
    armorBonus: 0,
    plagueUntil: 0,
    plagueDps: 0,
    plagueOwner: 0,
    healCooldown: 0,
    cargo: [],
    boardingId: 0,
    unloadAt: null,
    air: null,
  };
  world.units.set(unit.id, unit);
  return unit;
}

/** Places the starting units on open tiles in front of the Hearth (the side facing the map center). */
function spawnStartingUnits(world: World, owner: number, hearthX: number, hearthY: number): void {
  const { grid } = world;
  const center = (grid.size - 1) / 2;
  const toCenterX = center - hearthX;
  const toCenterY = center - hearthY;
  const length = Math.sqrt(toCenterX * toCenterX + toCenterY * toCenterY) || 1;
  const frontX = hearthX + (toCenterX / length) * 3;
  const frontY = hearthY + (toCenterY / length) * 3;

  const half = Math.floor(HEARTH.size / 2);
  const candidates: Array<[number, number, number]> = [];
  for (let y = hearthY - 6; y <= hearthY + 6; y++) {
    for (let x = hearthX - 6; x <= hearthX + 6; x++) {
      if (grid.isBlocked(x, y)) continue;
      // Keep a one-tile gap around the Hearth so it isn't boxed in.
      if (Math.abs(x - hearthX) <= half + 1 && Math.abs(y - hearthY) <= half + 1) continue;
      const dx = x + 0.5 - frontX;
      const dy = y + 0.5 - frontY;
      candidates.push([x, y, dx * dx + dy * dy]);
    }
  }
  candidates.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);

  let next = 0;
  for (const [id, count] of STARTING_UNITS) {
    const kind = unitKind(id);
    for (let i = 0; i < count; i++) {
      const cell = candidates[next++];
      if (!cell) return;
      spawnUnit(world, owner, kind, cell[0] + 0.5, cell[1] + 0.5);
    }
  }
}
