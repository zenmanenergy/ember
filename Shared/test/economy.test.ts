import { describe, expect, it } from 'vitest';
import {
  CARRY_CAPACITY,
  HEARTH,
  STARTING_RESOURCES,
  TICK_RATE,
  applyCommand,
  buildingKind,
  buildingType,
  checkPlacement,
  createMapSettings,
  createWorld,
  generateMap,
  playerById,
  spawnUnit,
  stepWorld,
  unitKind,
  unitType,
} from '../src/index';
import type { Building, ResourceNode, SimPlayer, Unit, World } from '../src/index';

function world2(seed = 11): World {
  const map = generateMap(createMapSettings(seed, 2));
  return createWorld(map, [
    { id: 1, slot: 0 },
    { id: 2, slot: 1 },
  ]);
}

const seconds = (s: number) => Math.round(s * TICK_RATE);

function run(world: World, ticks: number, check?: () => void): void {
  for (let i = 0; i < ticks; i++) {
    stepWorld(world);
    check?.();
  }
}

function player(world: World, id = 1): SimPlayer {
  const found = playerById(world, id);
  if (!found) throw new Error('no player');
  return found;
}

function villagers(world: World, owner = 1): Unit[] {
  const kind = unitKind('villager');
  return [...world.units.values()].filter((u) => u.owner === owner && u.kind === kind);
}

function hearthOf(world: World, owner = 1): Building {
  const hearth = [...world.buildings.values()].find((b) => b.owner === owner && b.kind === buildingKind('hearth'));
  if (!hearth) throw new Error('no hearth');
  return hearth;
}

function nearestNode(world: World, kind: string, x: number, y: number): ResourceNode {
  let best: ResourceNode | null = null;
  let bestDistance = Infinity;
  for (const node of world.nodes.values()) {
    if (node.kind !== kind) continue;
    const d = (node.x - x) ** 2 + (node.y - y) ** 2;
    if (d < bestDistance) {
      bestDistance = d;
      best = node;
    }
  }
  if (!best) throw new Error(`no ${kind}`);
  return best;
}

/** Top-left of a free, explored square of the given size near the player's Hearth. */
function freeSpot(world: World, size: number, owner = 1): [number, number] {
  const p = player(world, owner);
  // Run one tick so the explored map is filled in.
  for (let r = 3; r < 12; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = p.startX + dx;
        const y = p.startY + dy;
        if (checkPlacement(world.map, world.grid, p.explored, x - 1, y - 1, size + 2) === null) return [x, y];
      }
    }
  }
  throw new Error('no free spot');
}

describe('economy', () => {
  it('starts each player with a finished Hearth, resources and room for more units', () => {
    const world = world2();
    run(world, 1);
    expect(world.buildings.size).toBe(2);
    const hearth = hearthOf(world);
    expect(hearth.complete).toBe(true);
    expect(world.grid.isBlocked(hearth.x + 1, hearth.y + 1)).toBe(true);
    const p = player(world);
    expect(p.resources).toEqual(STARTING_RESOURCES);
    expect(p.population).toBe(10);
    expect(p.populationCap).toBe(HEARTH.housing);
  });

  it('villagers gather wood and bring it to the Hearth, again and again', () => {
    const world = world2();
    const hearth = hearthOf(world);
    const tree = nearestNode(world, 'tree', hearth.x + 1, hearth.y + 1);
    const workers = villagers(world).slice(0, 3);
    const woodBefore = player(world).resources.wood;
    applyCommand(world, 1, { type: 'gather', unitIds: workers.map((u) => u.id), targetId: tree.id });
    run(world, seconds(90));
    const gained = player(world).resources.wood - woodBefore;
    // Several full loads each: proves the gather, walk back, deliver, walk out loop keeps running.
    expect(gained).toBeGreaterThan(CARRY_CAPACITY * 6);
    expect(workers.every((u) => u.task?.type === 'gather')).toBe(true);
  });

  it('a used-up node frees its tile and the villager moves on to the next one', () => {
    const world = world2();
    const hearth = hearthOf(world);
    const tree = nearestNode(world, 'tree', hearth.x + 1, hearth.y + 1);
    tree.amount = 3;
    const [worker] = villagers(world);
    applyCommand(world, 1, { type: 'gather', unitIds: [worker!.id], targetId: tree.id });
    run(world, seconds(30));
    expect(world.nodes.has(tree.id)).toBe(false);
    expect(world.nodeAmounts[tree.id - 1]).toBe(0);
    expect(world.grid.isBlocked(tree.x, tree.y)).toBe(false);
    expect(worker!.task?.type).toBe('gather');
    expect(worker!.task?.targetId).not.toBe(tree.id);
  });

  it('extra villagers sent to one berry bush spread over its neighbors', () => {
    const world = world2();
    const hearth = hearthOf(world);
    const bush = nearestNode(world, 'berries', hearth.x + 1, hearth.y + 1);
    const workers = villagers(world);
    const fighters = [...world.units.values()].filter((u) => u.owner === 1 && !unitType(u.kind).gather);
    applyCommand(world, 1, { type: 'gather', unitIds: [...workers, ...fighters].map((u) => u.id), targetId: bush.id });
    const targets = new Map<number, number>();
    for (const u of workers) targets.set(u.task!.targetId, (targets.get(u.task!.targetId) ?? 0) + 1);
    expect(Math.max(...targets.values())).toBeLessThan(4);
    // Non-villagers just walk there.
    expect(fighters.every((u) => u.task === null && u.order !== null)).toBe(true);
    const foodBefore = player(world).resources.food;
    run(world, seconds(60));
    expect(player(world).resources.food).toBeGreaterThan(foodBefore + 20);
  });

  it('placing a building pays for it, blocks the ground, and villagers build it in about its build time', () => {
    const world = world2();
    run(world, 1);
    const kind = buildingKind('hut');
    const type = buildingType(kind);
    const [x, y] = freeSpot(world, type.size);
    const workers = villagers(world).slice(0, 1);
    const woodBefore = player(world).resources.wood;
    applyCommand(world, 1, { type: 'place', unitIds: workers.map((u) => u.id), kind, x, y });
    expect(player(world).resources.wood).toBe(woodBefore - (type.cost.wood ?? 0));
    const site = [...world.buildings.values()].find((b) => b.kind === kind);
    expect(site?.complete).toBe(false);
    expect(world.grid.isBlocked(x, y)).toBe(true);
    let doneAt = -1;
    run(world, seconds(type.buildTime + 20), () => {
      if (doneAt < 0 && site!.complete) doneAt = world.tick;
    });
    expect(doneAt).toBeGreaterThan(seconds(type.buildTime));
    expect(doneAt).toBeLessThan(seconds(type.buildTime + 12));
    run(world, 1);
    expect(player(world).populationCap).toBe(HEARTH.housing + type.housing);
    expect(workers[0]!.task).toBe(null);
  });

  it('two builders finish faster than one', () => {
    const times: number[] = [];
    for (const count of [1, 2]) {
      const world = world2(3);
      run(world, 1);
      const kind = buildingKind('stockpile');
      const [x, y] = freeSpot(world, 2);
      applyCommand(world, 1, { type: 'place', unitIds: villagers(world).slice(0, count).map((u) => u.id), kind, x, y });
      const site = [...world.buildings.values()].find((b) => b.kind === kind)!;
      let ticks = 0;
      while (!site.complete && ticks < seconds(120)) {
        stepWorld(world);
        ticks++;
      }
      times.push(ticks);
    }
    expect(times[1]!).toBeLessThan(times[0]! * 0.75);
  });

  it('rejects bad placements: on water, on a tree, unexplored, unaffordable, non-villagers, not buildable', () => {
    const world = world2();
    run(world, 1);
    const p = player(world);
    const hut = buildingKind('hut');
    const [worker] = villagers(world);
    const fighter = [...world.units.values()].find((u) => u.owner === 1 && u.kind === unitKind('club_fighter'))!;
    const tree = nearestNode(world, 'tree', p.startX, p.startY);
    const [x, y] = freeSpot(world, 2);
    const count = () => world.buildings.size;
    const before = count();

    applyCommand(world, 1, { type: 'place', unitIds: [worker!.id], kind: hut, x: tree.x, y: tree.y });
    applyCommand(world, 1, { type: 'place', unitIds: [worker!.id], kind: hut, x: world.map.size - 2, y: 0 });
    applyCommand(world, 1, { type: 'place', unitIds: [fighter.id], kind: hut, x, y });
    applyCommand(world, 1, { type: 'place', unitIds: [worker!.id], kind: buildingKind('hearth'), x, y });
    applyCommand(world, 1, { type: 'place', unitIds: [worker!.id], kind: 99, x, y });
    applyCommand(world, 1, { type: 'place', unitIds: [worker!.id], kind: hut, x: x + 0.5, y });
    // Player 2's villager can't build with player 1's money or units.
    applyCommand(world, 2, { type: 'place', unitIds: [worker!.id], kind: hut, x, y });
    expect(count()).toBe(before);

    let water = -1;
    world.map.tiles.forEach((t, i) => {
      if (water < 0 && t === 3 && p.explored[i]) water = i;
    });
    if (water >= 0) {
      applyCommand(world, 1, { type: 'place', unitIds: [worker!.id], kind: hut, x: water % world.map.size, y: Math.floor(water / world.map.size) });
      expect(count()).toBe(before);
    }

    p.resources.wood = 10;
    applyCommand(world, 1, { type: 'place', unitIds: [worker!.id], kind: hut, x, y });
    expect(count()).toBe(before);
    p.resources.wood = 100;
    applyCommand(world, 1, { type: 'place', unitIds: [worker!.id], kind: hut, x, y });
    expect(count()).toBe(before + 1);
  });

  it('trains units: pays, waits the train time, spawns next to the building and walks to the rally point', () => {
    const world = world2();
    const hearth = hearthOf(world);
    const villager = unitKind('villager');
    const cost = unitType(villager).cost.food ?? 0;
    const foodBefore = player(world).resources.food;
    const rallyX = hearth.x + 1.5 + 6;
    const rallyY = hearth.y + 1.5;
    applyCommand(world, 1, { type: 'rally', buildingIds: [hearth.id], x: rallyX, y: rallyY, targetId: 0 });
    applyCommand(world, 1, { type: 'train', buildingId: hearth.id, kind: villager });
    applyCommand(world, 1, { type: 'train', buildingId: hearth.id, kind: villager });
    expect(player(world).resources.food).toBe(foodBefore - 2 * cost);
    expect(hearth.queue.length).toBe(2);

    const before = world.units.size;
    run(world, seconds(unitType(villager).trainTime) - 2);
    expect(world.units.size).toBe(before);
    run(world, 4);
    expect(world.units.size).toBe(before + 1);
    const trained = [...world.units.values()].at(-1)!;
    expect(trained.owner).toBe(1);
    run(world, seconds(10));
    expect(Math.hypot(trained.x - rallyX, trained.y - rallyY)).toBeLessThan(1.5);
  });

  it('cancelling refunds in full, and the Warrior Camp only trains its own units', () => {
    const world = world2();
    const hearth = hearthOf(world);
    const food = player(world).resources.food;
    applyCommand(world, 1, { type: 'train', buildingId: hearth.id, kind: unitKind('villager') });
    applyCommand(world, 1, { type: 'train', buildingId: hearth.id, kind: unitKind('club_fighter') });
    applyCommand(world, 2, { type: 'cancel', buildingId: hearth.id, index: 0 });
    expect(hearth.queue.length).toBe(1);
    applyCommand(world, 1, { type: 'cancel', buildingId: hearth.id, index: 0 });
    expect(hearth.queue.length).toBe(0);
    expect(player(world).resources.food).toBe(food);
  });

  it('training waits while the population is full, and resumes when a Hut is finished', () => {
    const world = world2();
    const hearth = hearthOf(world);
    const p = player(world);
    // Fill the population right up.
    for (let i = 0; i < HEARTH.housing - 10; i++) spawnUnit(world, 1, unitKind('club_fighter'), p.startX + 3.5, p.startY + 3.5);
    p.resources.food = 1000;
    applyCommand(world, 1, { type: 'train', buildingId: hearth.id, kind: unitKind('villager') });
    const before = world.units.size;
    run(world, seconds(20));
    expect(world.units.size).toBe(before);
    expect(hearth.queue.length).toBe(1);

    const [x, y] = freeSpot(world, 2);
    applyCommand(world, 1, { type: 'place', unitIds: villagers(world).map((u) => u.id), kind: buildingKind('hut'), x, y });
    run(world, seconds(25));
    expect(world.units.size).toBe(before + 1);
  });

  it('a rally point on a tree sends new villagers straight to work', () => {
    const world = world2();
    const hearth = hearthOf(world);
    const tree = nearestNode(world, 'tree', hearth.x + 1, hearth.y + 1);
    applyCommand(world, 1, { type: 'rally', buildingIds: [hearth.id], x: tree.x + 0.5, y: tree.y + 0.5, targetId: tree.id });
    applyCommand(world, 1, { type: 'train', buildingId: hearth.id, kind: unitKind('villager') });
    run(world, seconds(13));
    const trained = [...world.units.values()].at(-1)!;
    expect(trained.task?.type).toBe('gather');
  });

  it('a finished Garden gets farmed by its builder, and gives food forever', () => {
    const world = world2();
    run(world, 1);
    const kind = buildingKind('garden');
    const [x, y] = freeSpot(world, 2);
    const [worker] = villagers(world);
    applyCommand(world, 1, { type: 'place', unitIds: [worker!.id], kind, x, y });
    run(world, seconds(25));
    const garden = [...world.buildings.values()].find((b) => b.kind === kind)!;
    expect(garden.complete).toBe(true);
    expect(worker!.task?.targetId).toBe(garden.id);
    const food = player(world).resources.food;
    run(world, seconds(90));
    expect(player(world).resources.food).toBeGreaterThan(food + 20);
  });

  it('a carrying villager can be sent to drop off at a chosen building, then goes back to work', () => {
    const world = world2();
    const hearth = hearthOf(world);
    const tree = nearestNode(world, 'tree', hearth.x + 1, hearth.y + 1);
    const [worker] = villagers(world);
    applyCommand(world, 1, { type: 'gather', unitIds: [worker!.id], targetId: tree.id });
    run(world, 1, () => undefined);
    let guard = 0;
    while (worker!.carry < 4 && guard++ < seconds(60)) stepWorld(world);
    const wood = player(world).resources.wood;
    applyCommand(world, 1, { type: 'gather', unitIds: [worker!.id], targetId: hearth.id });
    run(world, seconds(20));
    expect(player(world).resources.wood).toBeGreaterThan(wood);
    expect(worker!.task?.type).toBe('gather');
  });

  it('a gathering economy of 8 players stays fast', () => {
    const map = generateMap(createMapSettings(5, 8));
    const world = createWorld(map, map.starts.map((start, i) => ({ id: i + 1, slot: start.slot })));
    const villager = unitKind('villager');
    for (const p of world.players) {
      p.resources.food = 10_000;
      for (let i = 0; i < 60; i++) spawnUnit(world, p.id, villager, p.startX + 2.5 + (i % 3), p.startY + 2.5);
    }
    run(world, 5); // Spread them out.
    for (const p of world.players) {
      const mine = villagers(world, p.id);
      const kinds = ['tree', 'berries', 'stone'];
      kinds.forEach((kind, k) => {
        const node = nearestNode(world, kind, p.startX, p.startY);
        const group = mine.filter((_, i) => i % 3 === k).map((u) => u.id);
        applyCommand(world, p.id, { type: 'gather', unitIds: group, targetId: node.id });
      });
    }
    const times: number[] = [];
    for (let i = 0; i < seconds(30); i++) {
      const start = performance.now();
      stepWorld(world);
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    const average = times.reduce((a, b) => a + b, 0) / times.length;
    const p99 = times[Math.floor(times.length * 0.99)]!;
    console.log(`    ${world.units.size} units gathering: average ${average.toFixed(2)} ms, 99th percentile ${p99.toFixed(2)} ms`);
    expect(average).toBeLessThan(15);
    const gathered = world.players.reduce((sum, p) => sum + p.resources.wood + p.resources.stone, 0);
    expect(gathered).toBeGreaterThan(8 * (STARTING_RESOURCES.wood + STARTING_RESOURCES.stone));
  });
});
