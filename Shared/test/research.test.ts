import { describe, expect, it } from 'vitest';
import {
  COLISEUM_BONUS,
  POPULATION_CAP,
  RESEARCH_QUEUE_BASE,
  TECHS,
  TICK_RATE,
  WONDER_VICTORY_SECONDS,
  addBuilding,
  applyCommand,
  buildingKind,
  buildingType,
  canSeeUnit,
  clearEvents,
  completeResearch,
  createMapSettings,
  createWorld,
  finishBuilding,
  generateMap,
  hasWonder,
  playerById,
  populationLimit,
  spawnUnit,
  statsOf,
  stepWorld,
  techIndex,
  unitKind,
  unitType,
  validateResearchData,
} from '../src/index';
import { clearArena } from './arena';
import type { Building, SimPlayer, Unit, World } from '../src/index';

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

function spawn(world: World, owner: number, id: string, x: number, y: number): Unit {
  return spawnUnit(world, owner, unitKind(id), x, y);
}

function built(world: World, owner: number, id: string, x: number, y: number): Building {
  const building = addBuilding(world, owner, buildingKind(id), x, y);
  finishBuilding(building, world.tick);
  return building;
}

function hearthOf(world: World, owner = 1): Building {
  return [...world.buildings.values()].find((b) => b.owner === owner && b.kind === buildingKind('hearth'))!;
}

describe('research data', () => {
  it('is valid: every requirement exists, every tech has a building that can research it', () => {
    validateResearchData(); // Throws if anything is wrong.
    for (const tech of TECHS) {
      expect(tech.buildings.length).toBeGreaterThan(0);
      if (tech.requires) expect(techIndex(tech.requires)).toBeGreaterThanOrEqual(0);
    }
  });

  it('research costs what it says, waits its time, and cancelling refunds it', () => {
    const world = world2();
    const p = player(world);
    p.era = 3;
    const hearth = hearthOf(world);
    const tech = techIndex('hand_axe');
    const before = { ...p.resources };
    applyCommand(world, 1, { type: 'research', buildingId: hearth.id, tech });
    expect(hearth.queue).toEqual([RESEARCH_QUEUE_BASE + tech]);
    expect(p.resources.food).toBe(before.food - (TECHS[tech]!.cost.food ?? 0));
    // Not twice.
    applyCommand(world, 1, { type: 'research', buildingId: hearth.id, tech });
    expect(hearth.queue.length).toBe(1);
    applyCommand(world, 1, { type: 'cancel', buildingId: hearth.id, index: 0 });
    expect(p.resources).toEqual(before);
    applyCommand(world, 1, { type: 'research', buildingId: hearth.id, tech });
    run(world, seconds(TECHS[tech]!.time + 1));
    expect(p.research.has(tech)).toBe(true);
    expect(world.players.find((q) => q.id === 2)!.research.has(tech)).toBe(false);
  });

  it('cancelling research also cancels later research that needs it', () => {
    const world = world2();
    const p = player(world);
    p.era = 5;
    const hearth = hearthOf(world);
    applyCommand(world, 1, { type: 'research', buildingId: hearth.id, tech: techIndex('hand_axe') });
    applyCommand(world, 1, { type: 'research', buildingId: hearth.id, tech: techIndex('iron_saw') });
    expect(hearth.queue.length).toBe(2);
    applyCommand(world, 1, { type: 'cancel', buildingId: hearth.id, index: 0 });
    expect(hearth.queue).toEqual([]);
    expect(p.resources.food).toBe(9000);
  });

  it('gathering research makes villagers bring in more', () => {
    const gathered = (researched: boolean) => {
      const world = world2();
      const p = player(world);
      if (researched) completeResearch(world, p, techIndex('hand_axe'));
      const hearth = hearthOf(world);
      const tree = [...world.nodes.values()]
        .filter((n) => n.resource === 'wood')
        .sort((a, b) => (a.x - hearth.x) ** 2 + (a.y - hearth.y) ** 2 - ((b.x - hearth.x) ** 2 + (b.y - hearth.y) ** 2))[0]!;
      const workers = [...world.units.values()].filter((u) => u.owner === 1 && u.kind === unitKind('villager'));
      applyCommand(world, 1, { type: 'gather', unitIds: workers.map((u) => u.id), targetId: tree.id });
      const wood = p.resources.wood;
      run(world, seconds(90));
      // Dropped off plus what they are carrying (trips are whole, so count both).
      return p.resources.wood - wood + workers.reduce((sum, u) => sum + (u.carryType === 'wood' ? u.carry : 0), 0);
    };
    expect(gathered(true)).toBeGreaterThan(gathered(false) * 1.08);
  });
});

describe('farms and granaries', () => {
  it('a farm must be near a finished granary, and gardens are gone from the Copper age', () => {
    const world = world2();
    const p = player(world);
    const [x, y] = clearArena(world, 6);
    const villager = spawn(world, 1, 'villager', x - 5, y - 5);
    run(world, 1);
    const farm = buildingKind('farm');
    p.era = 3;
    applyCommand(world, 1, { type: 'place', unitIds: [villager.id], kind: farm, x: Math.floor(x) + 2, y: Math.floor(y) });
    expect([...world.buildings.values()].some((b) => b.kind === farm)).toBe(false);
    built(world, 1, 'granary', Math.floor(x) - 2, Math.floor(y) - 1);
    applyCommand(world, 1, { type: 'place', unitIds: [villager.id], kind: farm, x: Math.floor(x) + 2, y: Math.floor(y) });
    expect([...world.buildings.values()].some((b) => b.kind === farm)).toBe(true);
    // Gardens retire.
    const garden = buildingKind('garden');
    applyCommand(world, 1, { type: 'place', unitIds: [villager.id], kind: garden, x: Math.floor(x) - 5, y: Math.floor(y) + 3 });
    expect([...world.buildings.values()].some((b) => b.kind === garden)).toBe(false);
  });

  it('farmers bring food to a granary, which takes nothing else', () => {
    const world = world2();
    const p = player(world);
    p.era = 3;
    const [x, y] = clearArena(world, 6);
    const granary = built(world, 1, 'granary', Math.floor(x) - 3, Math.floor(y) - 1);
    const farm = built(world, 1, 'farm', Math.floor(x) + 1, Math.floor(y) - 1);
    const farmer = spawn(world, 1, 'villager', x, y + 3);
    run(world, 1);
    applyCommand(world, 1, { type: 'gather', unitIds: [farmer.id], targetId: farm.id });
    const food = p.resources.food;
    run(world, seconds(90));
    expect(p.resources.food).toBeGreaterThan(food + 15);
    expect(buildingType(granary.kind).dropOffOnly).toEqual(['food']);
  });
});

describe('town centers', () => {
  it('a Settlement upgrades to a Town Center and a Town Center to a Capitol, keeping their share of health', () => {
    const world = world2();
    const p = player(world);
    const [x, y] = clearArena(world, 6);
    const settlement = built(world, 1, 'settlement', Math.floor(x) - 1, Math.floor(y) - 1);
    settlement.damage = settlement.maxHp / 2;
    applyCommand(world, 1, { type: 'upgradeBuilding', buildingId: settlement.id });
    const time = buildingType(buildingKind('hearth')).upgradeTime ?? 30;
    run(world, seconds(time + 1));
    expect(settlement.kind).toBe(buildingKind('hearth'));
    expect(settlement.damage / settlement.maxHp).toBeCloseTo(0.5, 2);

    // The Capitol needs its era.
    const hearth = hearthOf(world);
    const capitol = buildingKind('capitol');
    p.era = buildingType(capitol).era - 1;
    applyCommand(world, 1, { type: 'upgradeBuilding', buildingId: hearth.id });
    expect(hearth.queue).toEqual([]);
    p.era = buildingType(capitol).era;
    applyCommand(world, 1, { type: 'upgradeBuilding', buildingId: hearth.id });
    run(world, seconds((buildingType(capitol).upgradeTime ?? 60) + 1));
    expect(hearth.kind).toBe(capitol);
    expect(buildingType(capitol).advancesEra).toBe(true);
  });

  it('a player can have several town centers, each a drop-off that trains citizens', () => {
    const world = world2();
    const [x, y] = clearArena(world, 6);
    const villager = spawn(world, 1, 'villager', x - 5, y - 5);
    run(world, 1);
    applyCommand(world, 1, { type: 'place', unitIds: [villager.id], kind: buildingKind('settlement'), x: Math.floor(x), y: Math.floor(y) });
    const site = [...world.buildings.values()].find((b) => b.kind === buildingKind('settlement'))!;
    run(world, seconds(buildingType(site.kind).buildTime * 1.3 + 10));
    expect(site.complete).toBe(true);
    applyCommand(world, 1, { type: 'train', buildingId: site.id, kind: unitKind('villager') });
    expect(site.queue).toEqual([unitKind('villager')]);
    expect(buildingType(site.kind).dropOff).toBe(true);
  });
});

describe('wonders', () => {
  function wonder(world: World, owner: number, id: string): Building {
    const [x, y] = clearArena(world, 6);
    return built(world, owner, id, Math.floor(x) - 2 + (owner - 1) * 6, Math.floor(y) - 2);
  }

  it('a finished wonder gives its power while it stands', () => {
    const world = world2();
    const zeus = wonder(world, 1, 'temple_of_zeus');
    run(world, seconds(1.1));
    expect(hasWonder(world, 1, 'regenerate')).toBe(true);
    expect(hasWonder(world, 2, 'regenerate')).toBe(false);
    const hurt = spawn(world, 1, 'club_fighter', 5.5, 5.5);
    hurt.hp = 10;
    run(world, seconds(10));
    expect(hurt.hp).toBeGreaterThan(10 + statsOf(world, hurt).hp * 0.05);
    world.buildings.delete(zeus.id);
    run(world, seconds(1.1));
    expect(hasWonder(world, 1, 'regenerate')).toBe(false);
  });

  it('the Coliseum raises its owner\'s population cap and lowers everyone else\'s', () => {
    const world = world2();
    wonder(world, 1, 'coliseum');
    run(world, seconds(1.1));
    expect(populationLimit(world, 1)).toBe(Math.floor(POPULATION_CAP * (1 + COLISEUM_BONUS)));
    expect(populationLimit(world, 2)).toBeLessThan(POPULATION_CAP);
  });

  it('the Ishtar Gates double the health of walls and towers', () => {
    const world = world2();
    player(world).era = 3;
    const tower = built(world, 1, 'watchtower', 10, 10);
    const hut = built(world, 1, 'hut', 14, 10);
    const towerHp = tower.maxHp;
    const hutHp = hut.maxHp;
    wonder(world, 1, 'ishtar_gates');
    run(world, seconds(1.1));
    expect(tower.maxHp).toBe(towerHp * 2);
    expect(hut.maxHp).toBe(hutHp);
  });

  it('holding a wonder long enough wins the match', () => {
    const world = world2();
    wonder(world, 2, 'pharos_lighthouse');
    run(world, seconds(1.1));
    expect(world.wonderVictory.get(2)).toBeGreaterThan(world.tick);
    expect(world.events.wonders || world.wonderVictory.size === 1).toBe(true);
    run(world, seconds(WONDER_VICTORY_SECONDS));
    expect(world.winners).toEqual([2]);
  });

  it('the Tower of Babylon converts everyone in the circle at once', () => {
    const world = world2();
    const [x, y] = clearArena(world, 6);
    built(world, 1, 'tower_of_babylon', Math.floor(x) - 6, Math.floor(y) - 6);
    spawn(world, 1, 'war_dog', x, y - 4);
    const priest = spawn(world, 1, 'priest', x - 3, y);
    const targets = [spawn(world, 2, 'villager', x + 1, y), spawn(world, 2, 'villager', x + 1.5, y + 0.5), spawn(world, 2, 'villager', x + 1, y + 1)];
    run(world, seconds(1.1));
    applyCommand(world, 1, { type: 'ability', unitIds: [priest.id], x: x + 1.2, y: y + 0.5 });
    run(world, seconds(3));
    for (const target of targets) expect(target.owner).toBe(1);
  });
});

describe('special units and buildings', () => {
  it('a University keeps nearby units from being converted', () => {
    const world = world2();
    const [x, y] = clearArena(world, 6);
    player(world, 2).era = 3;
    built(world, 2, 'university', Math.floor(x) + 2, Math.floor(y) - 1);
    spawn(world, 1, 'war_dog', x, y - 4);
    const priest = spawn(world, 1, 'priest', x - 4, y);
    const target = spawn(world, 2, 'villager', x, y);
    run(world, 1);
    applyCommand(world, 1, { type: 'ability', unitIds: [priest.id], x: target.x, y: target.y });
    run(world, seconds(3));
    expect(target.owner).toBe(2);
  });

  it('a Viking is unseen until enemies are close, unless a Canine Scout is near', () => {
    const world = world2();
    const [x, y] = clearArena(world, 6);
    const watcher = spawn(world, 1, 'club_fighter', x - 5, y);
    const viking = spawn(world, 2, 'raider', x + 1, y);
    run(world, 2);
    expect(canSeeUnit(world, 1, viking)).toBe(false);
    watcher.x = x - 1.5;
    run(world, 2);
    expect(canSeeUnit(world, 1, viking)).toBe(true);
    watcher.x = x - 5;
    spawn(world, 1, 'war_dog', x - 5, y + 2);
    run(world, 2);
    expect(canSeeUnit(world, 1, viking)).toBe(true);
  });

  it('a hero line counts as one: no second Warrior while a Warlord lives', () => {
    const world = world2();
    player(world).era = 5;
    spawn(world, 1, 'king', 5.5, 5.5);
    const hearth = hearthOf(world);
    applyCommand(world, 1, { type: 'train', buildingId: hearth.id, kind: unitKind('king') });
    applyCommand(world, 1, { type: 'train', buildingId: hearth.id, kind: unitKind('chieftain') });
    expect(hearth.queue).toEqual([]);
    expect(unitType(unitKind('king')).eraUpgrade).toBe(true);
  });
});
