import { describe, expect, it } from 'vitest';
import {
  PassGrid,
  Pathfinder,
  TICK_RATE,
  addBuilding,
  applyCommand,
  buildingHp,
  buildingKind,
  clearEvents,
  createMapSettings,
  createWorld,
  damageAgainst,
  finishBuilding,
  generateMap,
  buildingStatsFor,
  completeResearch,
  playerById,
  statsOf,
  techIndex,
  spawnUnit,
  stepWorld,
  unitKind,
  unitType,
  isLand,
} from '../src/index';
import { clearArena } from './arena';
import type { SimPlayer, Unit, World } from '../src/index';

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

/** Center of an open 11 × 11 area near the middle of the map. */
function arena(world: World): [number, number] {
  return clearArena(world, 5);
}

function spawn(world: World, owner: number, id: string, x: number, y: number): Unit {
  return spawnUnit(world, owner, unitKind(id), x, y);
}

/** Both players see the arena. */
function watch(world: World, x: number, y: number): void {
  spawn(world, 1, 'war_dog', x - 4.5, y - 4.5);
  spawn(world, 2, 'war_dog', x + 4.5, y + 4.5);
  run(world, 1);
}

describe('upgrades', () => {
  it('researching an upgrade turns old units into it, keeping their share of health', () => {
    const world = world2();
    const [x, y] = arena(world);
    const club = spawn(world, 1, 'club_fighter', x, y);
    club.hp = unitType(club.kind).hp / 2;
    const camp = addBuilding(world, 1, buildingKind('warrior_camp'), Math.floor(x) + 2, Math.floor(y) + 2);
    finishBuilding(camp);
    // Not before its era.
    player(world).era = 2;
    const tech = techIndex('upgrade_mace_fighter');
    applyCommand(world, 1, { type: 'research', buildingId: camp.id, tech });
    expect(camp.queue).toEqual([]);
    player(world).era = 3;
    applyCommand(world, 1, { type: 'research', buildingId: camp.id, tech });
    expect(camp.queue.length).toBe(1);
    run(world, seconds(unitType(unitKind('mace_fighter')).upgradeTime ?? 20) + 2);
    expect(player(world).research.has(tech)).toBe(true);
    expect(club.kind).toBe(unitKind('mace_fighter'));
    expect(club.hp).toBeCloseTo(statsOf(world, club).hp / 2, 5);
  });

  it('heroes upgrade by themselves with the era', () => {
    const world = world2();
    const [x, y] = arena(world);
    const warrior = spawn(world, 1, 'chieftain', x, y);
    const hearth = [...world.buildings.values()].find((b) => b.owner === 1 && b.kind === buildingKind('hearth'))!;
    player(world).era = 4;
    applyCommand(world, 1, { type: 'advance', buildingId: hearth.id });
    run(world, seconds(120));
    expect(player(world).era).toBe(5);
    expect(warrior.kind).toBe(unitKind('king'));
  });

  it('an upgrade can only be trained once researched, and then the old unit no longer can', () => {
    const world = world2();
    const [x, y] = arena(world);
    const camp = addBuilding(world, 1, buildingKind('warrior_camp'), Math.floor(x) - 1, Math.floor(y) - 1);
    finishBuilding(camp);
    const research = player(world).research;
    player(world).era = 4;
    applyCommand(world, 1, { type: 'train', buildingId: camp.id, kind: unitKind('short_sword') });
    expect(camp.queue).toEqual([]);
    applyCommand(world, 1, { type: 'train', buildingId: camp.id, kind: unitKind('club_fighter') });
    expect(camp.queue).toEqual([unitKind('club_fighter')]);
    // The Short Sword needs the Maceman first.
    applyCommand(world, 1, { type: 'research', buildingId: camp.id, tech: techIndex('upgrade_short_sword') });
    expect(camp.queue.length).toBe(1);
    completeResearch(world, player(world), techIndex('upgrade_mace_fighter'));
    completeResearch(world, player(world), techIndex('upgrade_short_sword'));
    expect(research.upgradedKind(unitKind('club_fighter'), 4)).toBe(unitKind('short_sword'));
    expect(research.isOutdated(unitKind('mace_fighter'), 4)).toBe(true);
    applyCommand(world, 1, { type: 'train', buildingId: camp.id, kind: unitKind('club_fighter') });
    applyCommand(world, 1, { type: 'train', buildingId: camp.id, kind: unitKind('short_sword') });
    expect(camp.queue).toEqual([unitKind('club_fighter'), unitKind('short_sword')]);
  });

  it('units EE retires in a later age (Sampson, Rock Thrower, elephants) stop being trainable, but ones in the field stay', () => {
    const world = world2();
    const [x, y] = arena(world);
    const camp = addBuilding(world, 1, buildingKind('warrior_camp'), Math.floor(x) - 1, Math.floor(y) - 1);
    finishBuilding(camp);
    const research = player(world).research;
    const sampson = spawn(world, 1, 'brute', x + 2, y + 2);
    player(world).era = 3;
    expect(research.canTrain(unitKind('brute'), 3)).toBe(true);
    expect(research.canTrain(unitKind('rock_thrower'), 2)).toBe(true);
    expect(research.canTrain(unitKind('rock_thrower'), 3)).toBe(false);
    player(world).era = 4;
    applyCommand(world, 1, { type: 'train', buildingId: camp.id, kind: unitKind('brute') });
    expect(camp.queue).toEqual([]);
    expect(world.units.has(sampson.id)).toBe(true);
    expect(research.canTrain(unitKind('war_elephant'), 5)).toBe(true);
    expect(research.canTrain(unitKind('war_elephant'), 6)).toBe(false);
    expect(research.canTrain(unitKind('elephant_archer'), 6)).toBe(false);
  });

  it('improvements raise a whole line, cost more each time, and stop at five', () => {
    const world = world2();
    const [x, y] = arena(world);
    const camp = addBuilding(world, 1, buildingKind('warrior_camp'), Math.floor(x) - 1, Math.floor(y) - 1);
    finishBuilding(camp);
    const club = spawn(world, 1, 'club_fighter', x + 3, y);
    const before = statsOf(world, club).hp;
    const p = player(world);
    const food = p.resources.food;
    applyCommand(world, 1, { type: 'research', buildingId: camp.id, tech: techIndex('improve_club_fighter_hp_1') });
    expect(food - p.resources.food).toBe(unitType(club.kind).cost.food);
    applyCommand(world, 1, { type: 'research', buildingId: camp.id, tech: techIndex('improve_club_fighter_hp_2') });
    expect(food - p.resources.food).toBe(unitType(club.kind).cost.food! * 3); // 1× then 2×
    run(world, seconds(45));
    expect(statsOf(world, club).hp).toBeCloseTo(before * 1.3, 5);
    expect(club.hp).toBeCloseTo(before * 1.3, 5); // Grows with the maximum.
    for (const id of ['improve_club_fighter_hp_3', 'improve_club_fighter_attack_1', 'improve_club_fighter_attack_2']) {
      completeResearch(world, p, techIndex(id));
    }
    applyCommand(world, 1, { type: 'research', buildingId: camp.id, tech: techIndex('improve_club_fighter_speed_1') });
    expect(camp.queue).toEqual([]);
  });
});

describe('walls and gates', () => {
  it('a gate is a wall for everyone but its owner', () => {
    // A wall across a small map with one gate in it.
    const grid = new PassGrid(21);
    for (let y = 0; y < 21; y++) if (y !== 10) grid.setBlocked(10, y, true);
    grid.setGate(10, 10, 1);
    const pathfinder = new Pathfinder(grid);

    grid.mover = 1;
    const own = pathfinder.find(2.5, 10.5, 18.5, 10.5, 0.3, 10000);
    grid.mover = 2;
    const enemy = pathfinder.find(2.5, 10.5, 18.5, 10.5, 0.3, 10000);
    grid.mover = -1;

    expect(own.complete).toBe(true);
    expect(enemy.complete).toBe(false);
    // Nobody can build on a gate, and the two sides still count as one area (the owner can get through).
    expect(grid.isBlocked(10, 10)).toBe(true);
    expect(grid.region(2, 10)).toBe(grid.region(18, 10));
  });

  it('a gate can be placed on one of your own wall segments, taking its place', () => {
    const world = world2();
    const [x, y] = arena(world);
    player(world).era = 2;
    const builder = spawn(world, 1, 'villager', x - 3, y);
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    applyCommand(world, 1, { type: 'wall', unitIds: [builder.id], kind: buildingKind('stone_wall'), x1: tx, y1: ty - 2, x2: tx, y2: ty + 2 });
    const walls = [...world.buildings.values()].filter((b) => b.kind === buildingKind('stone_wall'));
    expect(walls.length).toBe(5);
    applyCommand(world, 1, { type: 'place', unitIds: [builder.id], kind: buildingKind('gate'), x: tx, y: ty });
    const at = [...world.buildings.values()].filter((b) => b.x === tx && b.y === ty);
    expect(at.map((b) => b.kind)).toEqual([buildingKind('gate')]);
    // Not on someone else's wall.
    const enemyBuilder = spawn(world, 2, 'villager', x + 3, y);
    player(world, 2).era = 2;
    applyCommand(world, 2, { type: 'place', unitIds: [enemyBuilder.id], kind: buildingKind('gate'), x: tx, y: ty - 1 });
    expect([...world.buildings.values()].filter((b) => b.owner === 2).length).toBe(1); // just their Hearth
  });
});

describe('new abilities', () => {
  it('a priest converts the enemy nearest the spot, but never a hero', () => {
    const world = world2();
    const [x, y] = arena(world);
    watch(world, x, y);
    player(world).era = 3;
    const priest = spawn(world, 1, 'priest', x - 3, y);
    const target = spawn(world, 2, 'horseman', x + 1, y);
    const hero = spawn(world, 2, 'chieftain', x + 1, y + 3);
    applyCommand(world, 1, { type: 'ability', unitIds: [priest.id], x: target.x, y: target.y });
    run(world, 2);
    expect(target.owner).toBe(1);
    expect(player(world).tally.converted).toBe(1);
    expect(player(world, 2).tally.lost).toBe(1);

    priest.abilityCooldown = 0;
    applyCommand(world, 1, { type: 'ability', unitIds: [priest.id], x: hero.x, y: hero.y });
    run(world, seconds(2));
    expect(hero.owner).toBe(2);
  });

  it('plague hurts over time, whatever the armor', () => {
    const world = world2();
    const [x, y] = arena(world);
    watch(world, x, y);
    const general = spawn(world, 1, 'general', x, y);
    general.healCooldown = 100000; // No healing itself.
    const prophet = spawn(world, 2, 'prophet', x + 4, y);
    const before = general.hp;
    applyCommand(world, 2, { type: 'ability', unitIds: [prophet.id], x: general.x, y: general.y });
    run(world, seconds(5));
    expect(general.hp).toBeLessThan(before - 9); // 3 a second, armor doesn't help
  });

  it('catapult stones hurt everything near where they land; rams only hit buildings', () => {
    const world = world2();
    const [x, y] = arena(world);
    watch(world, x, y);
    const catapult = spawn(world, 1, 'catapult', x - 4, y);
    const target = spawn(world, 2, 'short_sword', x + 3, y);
    const neighbor = spawn(world, 2, 'short_sword', x + 3, y + 0.8);
    applyCommand(world, 1, { type: 'attack', unitIds: [catapult.id], targetId: target.id });
    run(world, seconds(3));
    expect(target.hp).toBeLessThan(unitType(target.kind).hp);
    expect(neighbor.hp).toBeLessThan(unitType(neighbor.kind).hp);

    const ram = spawn(world, 1, 'ram', x - 3, y - 3);
    applyCommand(world, 1, { type: 'attack', unitIds: [ram.id], targetId: target.id });
    expect(ram.attackTargetId).toBe(0);
    const hut = addBuilding(world, 2, buildingKind('hut'), Math.floor(x) - 3, Math.floor(y) + 3);
    finishBuilding(hut);
    const hp = buildingHp(hut);
    applyCommand(world, 1, { type: 'attack', unitIds: [ram.id], targetId: hut.id });
    run(world, seconds(8));
    expect(buildingHp(hut)).toBeLessThan(hp);
  });

  it('a hospital heals hurt units nearby, and tower research makes towers stronger', () => {
    const world = world2();
    const [x, y] = arena(world);
    const house = addBuilding(world, 1, buildingKind('healing_house'), Math.floor(x) - 1, Math.floor(y) - 1);
    finishBuilding(house);
    const hurt = spawn(world, 1, 'mace_fighter', x + 2, y + 2);
    hurt.hp = 20;
    run(world, seconds(5));
    expect(hurt.hp).toBeGreaterThan(30);

    const tower = buildingKind('watchtower');
    const base = buildingStatsFor(world, 1, tower).attack!.damage;
    completeResearch(world, player(world), techIndex('copper_towers'));
    completeResearch(world, player(world), techIndex('bronze_towers'));
    expect(buildingStatsFor(world, 1, tower).attack!.damage).toBeCloseTo(base * 1.7, 5);
    // Only for that player.
    expect(buildingStatsFor(world, 2, tower).attack!.damage).toBe(base);
  });
});
