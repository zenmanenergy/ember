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
} from '../src/index';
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
  player(world, id).resources = { food: 5000, wood: 5000, stone: 5000 };
}

function stoneEra(world: World, id = 1): void {
  player(world, id).era = 2;
}

/** Center of an open 9 × 9 area near the middle of the map. */
function arena(world: World): [number, number] {
  const grid = world.grid;
  const c = Math.floor(world.map.size / 2);
  for (let r = 0; r < 40; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        let open = true;
        for (let oy = -5; oy <= 5 && open; oy++) for (let ox = -5; ox <= 5 && open; ox++) open = !grid.isBlocked(c + dx + ox, c + dy + oy);
        if (open) return [c + dx + 0.5, c + dy + 0.5];
      }
    }
  }
  throw new Error('no arena');
}

function spawn(world: World, owner: number, id: string, x: number, y: number): Unit {
  return spawnUnit(world, owner, unitKind(id), x, y);
}

/** Both players see the arena. */
function watch(world: World, x: number, y: number): void {
  spawn(world, 1, 'runner', x - 4.5, y - 4.5);
  spawn(world, 2, 'runner', x + 4.5, y + 4.5);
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
    const shrine = buildingKind('shrine');
    applyCommand(world, 1, { type: 'place', unitIds: [villager.id], kind: shrine, x: Math.floor(x), y: Math.floor(y) });
    expect([...world.buildings.values()].some((b) => b.kind === shrine)).toBe(false);
    stoneEra(world);
    applyCommand(world, 1, { type: 'place', unitIds: [villager.id], kind: shrine, x: Math.floor(x), y: Math.floor(y) });
    expect([...world.buildings.values()].some((b) => b.kind === shrine)).toBe(true);
  });

  it('a player can only have one Chieftain', () => {
    const world = world2();
    rich(world);
    stoneEra(world);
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
    const plain = unitType(villager.kind).hp - villager.hp; // 7 - 0 armor
    applyCommand(world, 1, { type: 'attack', unitIds: [spear.id], targetId: chief.id });
    const before = chief.hp;
    run(world, seconds(1.6));
    const vsHero = before - chief.hp;
    expect(plain).toBe(7);
    expect(vsHero).toBeCloseTo(7 * 2.5 - 3, 5);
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
    expect(before - target.hp).toBeCloseTo(7 * 1.4, 5);
    // Used: on cooldown now.
    expect(chief.abilityCooldown).toBeGreaterThan(seconds(50));
  });

  it('lightning: the shaman walks into range and strikes enemies there, never friends', () => {
    const world = world2();
    const [x, y] = arena(world);
    watch(world, x, y);
    // Villagers only, so nobody starts a fight on their own.
    const shaman = spawn(world, 1, 'shaman', x - 4.5, y - 3);
    const friend = spawn(world, 1, 'villager', x + 3.2, y);
    const enemies = [spawn(world, 2, 'villager', x + 3, y + 0.6), spawn(world, 2, 'villager', x + 3.6, y + 0.4)];
    enemies[1]!.hp = 100;
    run(world, 1);
    applyCommand(world, 1, { type: 'ability', unitIds: [shaman.id], x: x + 3.3, y: y + 0.4 });
    let struck = -1;
    for (let i = 0; i < seconds(8) && struck < 0; i++) {
      clearEvents(world);
      stepWorld(world);
      if (world.events.effects.some((e) => e.kind === 'lightning')) struck = i;
    }
    expect(struck).toBeGreaterThan(0);
    expect(Math.hypot(shaman.x - (x + 3.3), shaman.y - (y + 0.4))).toBeLessThanOrEqual(7.05);
    expect(world.units.has(enemies[0]!.id)).toBe(false);
    expect(enemies[1]!.hp).toBe(60);
    expect(friend.hp).toBe(unitType(friend.kind).hp);
    expect(shaman.cast).toBe(null);
    expect(shaman.abilityCooldown).toBeGreaterThan(seconds(35));
  });

  it("lightning ignores armor", () => {
    const world = world2();
    const [x, y] = arena(world);
    watch(world, x, y);
    const shaman = spawn(world, 1, 'shaman', x - 3, y);
    const axe = spawn(world, 2, 'axe_warrior', x + 2, y);
    run(world, 1);
    applyCommand(world, 1, { type: 'ability', unitIds: [shaman.id], x: x + 2, y });
    run(world, 1);
    expect(axe.hp).toBe(110 - 40);
  });

  it('shamans heal hurt friendly units nearby', () => {
    const world = world2();
    const [x, y] = arena(world);
    const shaman = spawn(world, 1, 'shaman', x, y);
    const hurt = spawn(world, 1, 'axe_warrior', x + 2, y);
    hurt.hp = 30;
    run(world, seconds(5.1));
    expect(hurt.hp).toBeGreaterThanOrEqual(30 + 4 * 5);
    void shaman;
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
