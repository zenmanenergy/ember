import { describe, expect, it } from 'vitest';
import {
  ERAS,
  NATURE,
  TICK_RATE,
  applyCommand,
  buildingKind,
  clearEvents,
  createMapSettings,
  createWorld,
  generateMap,
  playerById,
  spawnUnit,
  stepWorld,
  unitKind,
  unitType,
  wallLine,
  isLand,
} from '../src/index';
import { clearArena } from './arena';
import type { Building, SimPlayer, Unit, World } from '../src/index';

const seconds = (s: number) => Math.round(s * TICK_RATE);

function world2(seed = 21): World {
  const map = generateMap(createMapSettings(seed, 2));
  return createWorld(map, [
    { id: 1, slot: 0 },
    { id: 2, slot: 1 },
  ]);
}

function run(world: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) stepWorld(world);
}

function player(world: World, id = 1): SimPlayer {
  return playerById(world, id) as SimPlayer;
}

function hearthOf(world: World, owner = 1): Building {
  return [...world.buildings.values()].find((b) => b.owner === owner && b.kind === buildingKind('hearth')) as Building;
}

function rich(world: World, id = 1): void {
  player(world, id).resources = { food: 5000, wood: 5000, stone: 5000, gold: 5000, iron: 5000 };
}

function stoneEra(world: World, id = 1): void {
  player(world, id).era = 2;
}

/** Center of an open 9 × 9 area near the middle of the map. */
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

describe('eras', () => {
  it('advancing at the Hearth costs resources, takes time, and unlocks Stone era units', () => {
    const world = world2();
    const p = player(world);
    rich(world);
    const hearth = hearthOf(world);
    const spear = unitKind('spear_fighter');
    applyCommand(world, 1, { type: 'train', buildingId: hearth.id, kind: unitKind('chieftain') });
    expect(hearth.queue.length).toBe(0); // Not in the Prehistoric era.

    const before = { ...p.resources };
    applyCommand(world, 1, { type: 'advance', buildingId: hearth.id });
    const cost = ERAS[1]!.advanceCost;
    expect(p.resources.food).toBe(before.food - (cost.food ?? 0));
    expect(hearth.advance).toBe(0);

    let advancedAt = -1;
    for (let i = 0; i < seconds(ERAS[1]!.advanceTime + 1); i++) {
      clearEvents(world);
      stepWorld(world);
      if (world.events.eras.includes(1)) advancedAt = i;
    }
    expect(p.era).toBe(2);
    expect(advancedAt).toBeGreaterThan(seconds(ERAS[1]!.advanceTime) - 3);
    expect(hearth.advance).toBe(-1);

    const camp = spawnCamp(world);
    applyCommand(world, 1, { type: 'train', buildingId: camp.id, kind: spear });
    expect(camp.queue).toEqual([spear]);
  });

  it('cancelling an advance refunds it, and training waits while advancing', () => {
    const world = world2();
    const p = player(world);
    rich(world);
    const hearth = hearthOf(world);
    applyCommand(world, 1, { type: 'train', buildingId: hearth.id, kind: unitKind('villager') });
    applyCommand(world, 1, { type: 'advance', buildingId: hearth.id });
    run(world, seconds(20));
    expect(hearth.trainProgress).toBe(0);
    const before = { ...p.resources };
    applyCommand(world, 1, { type: 'cancelAdvance', buildingId: hearth.id });
    expect(p.resources.stone).toBe(before.stone + (ERAS[1]!.advanceCost.stone ?? 0));
    run(world, 2);
    expect(hearth.trainProgress).toBeGreaterThan(0);
  });

  it('Stone era buildings can only be placed in the Stone era', () => {
    const world = world2();
    rich(world);
    player(world).explored.fill(1);
    const villager = [...world.units.values()].find((u) => u.owner === 1 && u.kind === unitKind('villager'))!;
    const [x, y] = arena(world);
    const range = buildingKind('hunter_lodge');
    applyCommand(world, 1, { type: 'place', unitIds: [villager.id], kind: range, x: Math.floor(x), y: Math.floor(y) });
    expect([...world.buildings.values()].some((b) => b.kind === range)).toBe(false);
    stoneEra(world);
    applyCommand(world, 1, { type: 'place', unitIds: [villager.id], kind: range, x: Math.floor(x), y: Math.floor(y) });
    expect([...world.buildings.values()].some((b) => b.kind === range)).toBe(true);
  });

  it('a player can only have one Warrior (heroes come in the Copper era)', () => {
    const world = world2();
    rich(world);
    player(world).era = 3;
    const hearth = hearthOf(world);
    const chief = unitKind('chieftain');
    applyCommand(world, 1, { type: 'train', buildingId: hearth.id, kind: chief });
    applyCommand(world, 1, { type: 'train', buildingId: hearth.id, kind: chief });
    expect(hearth.queue).toEqual([chief]);
    run(world, seconds(unitType(chief).trainTime + 1));
    expect([...world.units.values()].filter((u) => u.kind === chief).length).toBe(1);
    applyCommand(world, 1, { type: 'train', buildingId: hearth.id, kind: chief });
    expect(hearth.queue).toEqual([]);
  });
});

describe('Stone era combat', () => {
  it('spears do bonus damage to animals and to the Chieftain', () => {
    const world = world2();
    const [x, y] = arena(world);
    watch(world, x, y);
    const spear = spawn(world, 1, 'spear_fighter', x, y);
    const chief = spawn(world, 2, 'chieftain', x + 0.9, y);
    const villager = spawn(world, 2, 'villager', x, y + 0.9);
    run(world, 1);
    applyCommand(world, 1, { type: 'attack', unitIds: [spear.id], targetId: villager.id });
    run(world, 2);
    const plain = unitType(villager.kind).hp - villager.hp; // 11.25 pierce, villagers have no armor
    applyCommand(world, 1, { type: 'attack', unitIds: [spear.id], targetId: chief.id });
    const before = chief.hp;
    run(world, seconds(2.1));
    const vsHero = before - chief.hp;
    expect(plain).toBe(11.25);
    // × 2.5 against heroes, then the Warrior's 2 pierce armor.
    expect(vsHero).toBeCloseTo(11.25 * 2.5 - 2, 5);
  });

  it('war cry makes nearby units hit harder for a while', () => {
    const world = world2();
    const [x, y] = arena(world);
    watch(world, x, y);
    const chief = spawn(world, 1, 'chieftain', x - 3, y);
    const fighter = spawn(world, 1, 'club_fighter', x, y);
    const target = spawn(world, 2, 'villager', x + 0.7, y);
    target.hp = 100; // Villagers don't pick fights, so only our hit counts.
    run(world, 1);
    clearEvents(world);
    applyCommand(world, 1, { type: 'ability', unitIds: [chief.id], x: 0, y: 0 });
    expect(world.events.effects.some((e) => e.kind === 'warcry')).toBe(true);
    expect(fighter.buffUntil).toBeGreaterThan(world.tick);
    applyCommand(world, 1, { type: 'attack', unitIds: [fighter.id], targetId: target.id });
    fighter.attackCooldown = 0;
    const before = target.hp;
    run(world, 1);
    expect(before - target.hp).toBeCloseTo(6 * 1.4, 5); // Club fighter: 6 shock, + 40%.
    // Used: on cooldown now.
    expect(chief.abilityCooldown).toBeGreaterThan(seconds(50));
  });

  it('battle cry: enemies near the Strategist do less damage for a while', () => {
    const world = world2();
    const [x, y] = arena(world);
    watch(world, x, y);
    const strategist = spawn(world, 1, 'general', x - 2, y);
    const target = spawn(world, 1, 'villager', x + 0.7, y);
    target.hp = 100;
    const enemy = spawn(world, 2, 'club_fighter', x, y);
    run(world, 1);
    clearEvents(world);
    applyCommand(world, 1, { type: 'ability', unitIds: [strategist.id], x: 0, y: 0 });
    expect(world.events.effects.some((e) => e.kind === 'battle_cry')).toBe(true);
    expect(enemy.buffUntil).toBeGreaterThan(world.tick);
    expect(enemy.buffBonus).toBeLessThan(0);
    // Its own side is not weakened.
    expect(target.buffUntil).toBeLessThanOrEqual(world.tick);
    applyCommand(world, 2, { type: 'attack', unitIds: [enemy.id], targetId: target.id });
    enemy.attackCooldown = 0;
    const before = target.hp;
    run(world, 1);
    expect(before - target.hp).toBeCloseTo(6 * 0.6, 5); // Club: 6 shock, 40% less.
  });

  it('the Strategist heals hurt friendly units nearby', () => {
    const world = world2();
    const [x, y] = arena(world);
    const strategist = spawn(world, 1, 'general', x, y);
    const hurt = spawn(world, 1, 'mace_fighter', x + 2, y);
    hurt.hp = 30;
    run(world, seconds(5.1));
    expect(hurt.hp).toBeGreaterThanOrEqual(30 + 3 * 5);
    void strategist;
  });

  it('a watchtower shoots enemies in range but leaves animals alone', () => {
    const world = world2();
    const [x, y] = arena(world);
    const p1 = player(world);
    p1.explored.fill(1);
    rich(world);
    stoneEra(world);
    const villager = spawn(world, 1, 'villager', x - 2, y);
    run(world, 1);
    applyCommand(world, 1, { type: 'place', unitIds: [villager.id], kind: buildingKind('watchtower'), x: Math.floor(x), y: Math.floor(y) });
    const tower = [...world.buildings.values()].find((b) => b.kind === buildingKind('watchtower'))!;
    tower.progress = 39.9;
    run(world, seconds(2));
    expect(tower.complete).toBe(true);
    const deer = spawn(world, NATURE, 'deer', x + 4, y);
    const enemy = spawn(world, 2, 'club_fighter', x + 5, y + 1);
    enemy.task = { type: 'build', targetId: -1, phase: 'work', resource: null, homeX: 0, homeY: 0, dropId: 0, fails: 0 };
    let shots = 0;
    for (let i = 0; i < seconds(6); i++) {
      clearEvents(world);
      stepWorld(world);
      shots += world.events.shots.filter((s) => s.targetId === enemy.id).length;
    }
    expect(shots).toBeGreaterThanOrEqual(2);
    expect(enemy.hp).toBeLessThan(60);
    expect(deer.hp).toBe(10);
  });
});

describe('walls', () => {
  it('wall lines have no diagonal gaps', () => {
    const line = wallLine(0, 0, 5, 3);
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1]!;
      const [bx, by] = line[i]!;
      expect(Math.abs(ax - bx) + Math.abs(ay - by)).toBe(1);
    }
    expect(line[0]).toEqual([0, 0]);
    expect(line[line.length - 1]).toEqual([5, 3]);
    expect(wallLine(0, 0, 1000, 0).length).toBe(40);
  });

  it('villagers build a whole wall line, and the wall blocks the way', () => {
    const world = world2();
    const [x, y] = arena(world);
    const p1 = player(world);
    p1.explored.fill(1);
    rich(world);
    stoneEra(world);
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    const builders = [spawn(world, 1, 'villager', x - 2, y - 4), spawn(world, 1, 'villager', x - 1, y - 4)];
    run(world, 1);
    const palisade = buildingKind('palisade');
    const wood = p1.resources.wood;
    applyCommand(world, 1, { type: 'wall', unitIds: builders.map((b) => b.id), kind: palisade, x1: tx, y1: ty - 4, x2: tx, y2: ty + 4 });
    const segments = [...world.buildings.values()].filter((b) => b.kind === palisade);
    expect(segments.length).toBe(9);
    expect(p1.resources.wood).toBe(wood - 9 * 6);
    run(world, seconds(60));
    expect(segments.every((s) => world.buildings.get(s.id)?.complete)).toBe(true);
    for (let t = ty - 4; t <= ty + 4; t++) expect(world.grid.isBlocked(tx, t)).toBe(true);
  });
});

function spawnCamp(world: World): Building {
  const camp = [...world.buildings.values()].find((b) => b.owner === 1 && b.kind === buildingKind('warrior_camp'));
  if (camp) return camp;
  const p = player(world);
  p.explored.fill(1);
  const [x, y] = arena(world);
  const villager = spawn(world, 1, 'villager', x - 3, y);
  applyCommand(world, 1, { type: 'place', unitIds: [villager.id], kind: buildingKind('warrior_camp'), x: Math.floor(x), y: Math.floor(y) });
  const built = [...world.buildings.values()].find((b) => b.owner === 1 && b.kind === buildingKind('warrior_camp'))!;
  built.progress = 1000;
  built.complete = true;
  return built;
}
