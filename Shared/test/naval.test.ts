import { describe, expect, it } from 'vitest';
import {
  costTotal,
  TICK_RATE,
  addBuilding,
  applyCommand,
  buildingKind,
  canReachUnit,
  checkBuildingPlacement,
  clearEvents,
  createMapSettings,
  createWorld,
  damageAgainst,
  finishBuilding,
  generateMap,
  isLand,
  isSailable,
  killUnit,
  playerById,
  shoreTiles,
  spawnUnit,
  stepWorld,
  unitKind,
  unitType,
} from '../src/index';
import type { Building, ResourceNode, SimPlayer, Unit, World } from '../src/index';

const seconds = (s: number) => Math.round(s * TICK_RATE);

function world2(seed = 21): World {
  const map = generateMap(createMapSettings(seed, 2));
  const world = createWorld(map, [
    { id: 1, slot: 0 },
    { id: 2, slot: 1 },
  ]);
  for (const p of world.players) {
    p.resources = { food: 9000, wood: 9000, stone: 9000, gold: 9000, iron: 9000 };
    p.explored.fill(1);
    p.era = 6;
  }
  return world;
}

function run(world: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    clearEvents(world);
    stepWorld(world);
  }
}

function player(world: World, id = 1): SimPlayer {
  return playerById(world, id) as SimPlayer;
}

function spawn(world: World, owner: number, id: string, x: number, y: number): Unit {
  return spawnUnit(world, owner, unitKind(id), x, y);
}

/** Every tile the lake in the middle of the map covers, and the open land tiles next to it. */
function lake(world: World): { water: Array<[number, number]>; shore: Array<[number, number]> } {
  const map = world.map;
  const c = Math.floor(map.size / 2);
  const region = world.water.region(c, c);
  const water: Array<[number, number]> = [];
  const shore: Array<[number, number]> = [];
  for (let y = 0; y < map.size; y++) {
    for (let x = 0; x < map.size; x++) {
      if (!world.water.isBlocked(x, y) && world.water.region(x, y) === region) {
        water.push([x, y]);
        continue;
      }
      if (!isLand(map, x, y) || world.grid.isBlocked(x, y)) continue;
      const touches = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx, dy]) => !world.water.isBlocked(x + dx!, y + dy!) && world.water.region(x + dx!, y + dy!) === region);
      if (touches) shore.push([x, y]);
    }
  }
  return { water, shore };
}

/** A finished Dock for player 1 on the lake shore nearest its start. */
function dock(world: World): Building {
  const kind = buildingKind('dock');
  const start = world.map.starts[0]!;
  const p = player(world);
  let best: [number, number] | null = null;
  let bestDistance = Infinity;
  for (let y = 0; y < world.map.size - 3; y++) {
    for (let x = 0; x < world.map.size - 3; x++) {
      const distance = (x - start.x) ** 2 + (y - start.y) ** 2;
      if (distance >= bestDistance) continue;
      if (checkBuildingPlacement(world.map, world.grid, world.water, p.explored, kind, x, y)) continue;
      if (shoreTiles(world.map, world.water, x, y, 3).length < 2) continue;
      best = [x, y];
      bestDistance = distance;
    }
  }
  if (!best) throw new Error('no dock spot');
  const building = addBuilding(world, 1, kind, best[0], best[1]);
  finishBuilding(building);
  return building;
}

/** Open water next to a building (or a point), as a tile center. */
function waterBeside(world: World, x: number, y: number, size = 1): [number, number] {
  const [tile] = shoreTiles(world.map, world.water, x, y, size);
  if (!tile) throw new Error('no water beside');
  return [tile[0] + 0.5, tile[1] + 0.5];
}

function nearestNode(world: World, kind: string, x: number, y: number): ResourceNode {
  let best: ResourceNode | null = null;
  let bestDistance = Infinity;
  for (const node of world.nodes.values()) {
    if (node.kind !== kind) continue;
    const distance = (node.x - x) ** 2 + (node.y - y) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = node;
    }
  }
  if (!best) throw new Error(`no ${kind}`);
  return best;
}

/** Seconds for one full-health unit to sink another, attacking without a break. */
function timeToKill(attacker: string, target: string): number {
  const attack = unitType(unitKind(attacker)).attack!;
  const victim = { kind: unitKind(target), hp: unitType(unitKind(target)).hp, armorUntil: 0, armorBonus: 0 } as Unit;
  const perHit = damageAgainst(attack, victim, 1);
  return Math.ceil(victim.hp / perHit) * attack.cooldown;
}

describe('gold and iron', () => {
  it('every start has gold and iron near it, and villagers mine both', () => {
    const world = world2();
    const start = world.map.starts[0]!;
    for (const resource of ['gold', 'iron'] as const) {
      const node = nearestNode(world, resource, start.x, start.y);
      expect(Math.hypot(node.x - start.x, node.y - start.y)).toBeLessThan(16);
      const villager = spawn(world, 1, 'villager', start.x + 0.5, start.y + 3.5);
      const before = player(world).resources[resource];
      applyCommand(world, 1, { type: 'gather', unitIds: [villager.id], targetId: node.id });
      run(world, seconds(90));
      expect(player(world).resources[resource]).toBeGreaterThan(before);
    }
  });
});

describe('docks and fishing', () => {
  it('a Dock only goes on the coast of open water', () => {
    const world = world2();
    const kind = buildingKind('dock');
    const start = world.map.starts[0]!;
    // Next to the Hearth, nowhere near water.
    let inland = 'none';
    for (let d = 4; d < 12 && inland === 'none'; d++) {
      for (const [x, y] of [
        [start.x + d, start.y],
        [start.x, start.y + d],
        [start.x - d, start.y],
      ] as const) {
        const problem = checkBuildingPlacement(world.map, world.grid, world.water, player(world).explored, kind, x, y);
        if (problem === 'notCoast') {
          inland = problem;
          break;
        }
      }
    }
    expect(inland).toBe('notCoast');
    expect(dock(world).complete).toBe(true);
  });

  it('fishing boats catch fish and bring it to a Dock; villagers can\'t fish', () => {
    const world = world2();
    const building = dock(world);
    const [bx, by] = waterBeside(world, building.x, building.y, 3);
    const boat = spawn(world, 1, 'fishing_boat', bx, by);
    const fish = nearestNode(world, 'fish', bx, by);
    expect(isSailable(world.map.tiles[fish.y * world.map.size + fish.x]!)).toBe(true);
    const villager = spawn(world, 1, 'villager', building.x - 1.5, building.y + 1.5);
    run(world, 1);
    const before = player(world).resources.food;
    applyCommand(world, 1, { type: 'gather', unitIds: [boat.id], targetId: fish.id });
    applyCommand(world, 1, { type: 'gather', unitIds: [villager.id], targetId: fish.id });
    expect(villager.task?.targetId === fish.id).toBe(false);
    run(world, seconds(120));
    expect(player(world).resources.food).toBeGreaterThan(before);
    expect(world.nodeAmounts[fish.id - 1]).toBeLessThan(225);
  });

  it('a Dock trains ships out onto the water', () => {
    const world = world2();
    const building = dock(world);
    applyCommand(world, 1, { type: 'train', buildingId: building.id, kind: unitKind('war_raft') });
    run(world, seconds(60));
    const galley = [...world.units.values()].find((u) => u.owner === 1 && u.kind === unitKind('war_raft'));
    expect(galley).toBeDefined();
    expect(world.water.isBlocked(Math.floor(galley!.x), Math.floor(galley!.y))).toBe(false);
  });
});

describe('transports', () => {
  it('carry land units across the lake and put them ashore on the far side', () => {
    const world = world2();
    const building = dock(world);
    const [bx, by] = waterBeside(world, building.x, building.y, 3);
    const transport = spawn(world, 1, 'transport', bx, by);
    const [sx, sy] = lake(world).shore.reduce((best, tile) =>
      (tile[0] - bx) ** 2 + (tile[1] - by) ** 2 < (best[0] - bx) ** 2 + (best[1] - by) ** 2 ? tile : best,
    );
    const soldiers = [0, 1, 2].map((i) => spawn(world, 1, 'club_fighter', sx + 0.5, sy + 0.5 + i * 0.1));
    run(world, 1);
    const popBefore = player(world).population;
    applyCommand(world, 1, { type: 'board', unitIds: soldiers.map((u) => u.id), transportId: transport.id });
    run(world, seconds(40));
    expect(transport.cargo.length).toBe(3);
    for (const unit of soldiers) expect(world.units.has(unit.id)).toBe(false);
    run(world, 2);
    expect(player(world).population).toBe(popBefore);

    // The shore tile furthest away across the water.
    const far = lake(world).shore.reduce((best, tile) =>
      (tile[0] - bx) ** 2 + (tile[1] - by) ** 2 > (best[0] - bx) ** 2 + (best[1] - by) ** 2 ? tile : best,
    );
    applyCommand(world, 1, { type: 'unload', unitIds: [transport.id], x: far[0] + 0.5, y: far[1] + 0.5 });
    run(world, seconds(120));
    expect(transport.cargo.length).toBe(0);
    for (const unit of soldiers) {
      expect(world.units.has(unit.id)).toBe(true);
      expect(isLand(world.map, Math.floor(unit.x), Math.floor(unit.y))).toBe(true);
      expect(Math.hypot(unit.x - far[0], unit.y - far[1])).toBeLessThan(8);
    }
  });

  it('a sunk transport takes everyone aboard down with it', () => {
    const world = world2();
    const building = dock(world);
    const [bx, by] = waterBeside(world, building.x, building.y, 3);
    const transport = spawn(world, 1, 'transport', bx, by);
    const rider = spawn(world, 1, 'villager', bx, by);
    // Board straight away, as the transport system does.
    world.units.delete(rider.id);
    transport.cargo.push(rider);
    const lostBefore = player(world).tally.lost;
    killUnit(world, transport, 2);
    run(world, 2);
    expect(world.units.has(rider.id)).toBe(false);
    expect(player(world).tally.lost - lostBefore).toBe(2);
  });
});

describe('fighting on the water', () => {
  it('frigates beat galleys, galleys beat battleships, battleships beat frigates (for the same resources)', () => {
    // Time for as much of the attacker as one target costs to sink the target.
    const forCost = (a: string, b: string) => (timeToKill(a, b) * costTotal(unitType(unitKind(a)).cost)) / costTotal(unitType(unitKind(b)).cost);
    for (const step of ['', '_2', '_3']) {
      for (const [winner, loser] of [
        ['frigate', 'galley'],
        ['galley', 'battleship'],
        ['battleship', 'frigate'],
      ] as const) {
        expect(forCost(winner + step, loser + step)).toBeLessThan(forCost(loser + step, winner + step));
      }
    }
  });

  it('a battleship aims at the ground: a ship that moves away is missed', () => {
    const world = world2();
    const building = dock(world);
    const [bx, by] = waterBeside(world, building.x, building.y, 3);
    const ship = spawn(world, 1, 'battleship', bx, by);
    const target = spawn(world, 2, 'fishing_boat', bx, by);
    target.hp = 1000;
    // Fire, then move the target far from where it was aimed at before the shot lands.
    applyCommand(world, 1, { type: 'attack', unitIds: [ship.id], targetId: target.id });
    ship.attackCooldown = 0;
    let fired = false;
    for (let i = 0; i < seconds(3) && !fired; i++) {
      stepWorld(world);
      fired = world.projectiles.some((p) => p.attackerId === ship.id);
    }
    expect(fired).toBe(true);
    const shot = world.projectiles.find((p) => p.attackerId === ship.id)!;
    expect(shot.aimX).toBeDefined();
    target.x = shot.aimX! + 4;
    target.hp = 1000;
    run(world, seconds(3));
    expect(target.hp).toBe(1000);
  });

  it('melee soldiers can\'t hit ships, but arrows reach across the shore', () => {
    const world = world2();
    const galley = spawn(world, 2, 'galley', 0.5, 0.5);
    const club = spawn(world, 1, 'club_fighter', 1.5, 0.5);
    const bow = spawn(world, 1, 'bowman', 1.5, 1.5);
    expect(canReachUnit(club, galley)).toBe(false);
    expect(canReachUnit(galley, club)).toBe(true);
    expect(canReachUnit(bow, galley)).toBe(true);
    const frigate = spawn(world, 2, 'frigate', 2.5, 0.5);
    expect(canReachUnit(frigate, galley)).toBe(true);
  });
});
