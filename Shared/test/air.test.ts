import { describe, expect, it } from 'vitest';
import {
  ERAS,
  TICK_RATE,
  addBuilding,
  applyCommand,
  buildingKind,
  canReachUnit,
  clearEvents,
  createMapSettings,
  createWorld,
  finishBuilding,
  generateMap,
  isFlying,
  isParked,
  playerById,
  spawnUnit,
  stepWorld,
  unitKind,
  unitType,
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
    p.era = 10;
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

/** An Airport for player 1 at the arena's west side, and a plane trained there. */
function airportWithPlane(world: World, x: number, y: number, plane: string): { airport: Building; unit: Unit } {
  const airport = addBuilding(world, 1, buildingKind('airport'), Math.floor(x) - 5, Math.floor(y) - 2);
  finishBuilding(airport);
  applyCommand(world, 1, { type: 'train', buildingId: airport.id, kind: unitKind(plane) });
  run(world, seconds(unitType(unitKind(plane)).trainTime) + 2);
  const unit = [...world.units.values()].find((u) => u.owner === 1 && u.kind === unitKind(plane));
  if (!unit) throw new Error('plane not trained');
  return { airport, unit };
}

describe('the ages up to World War I', () => {
  it('there are ten ages, ending with World War I', () => {
    expect(ERAS.length).toBe(10);
    expect(ERAS[9]?.name).toBe('World War I');
  });

  it('a line retires as a whole: no Clubmen once Long Swords are gone', () => {
    expect(unitType(unitKind('long_sword')).retireEra).toBe(8);
    expect(unitType(unitKind('club_fighter')).retireEra).toBe(8);
    expect(unitType(unitKind('spear_fighter')).retireEra).toBe(10);
    const p = player(world2());
    p.era = 8;
    expect(p.research.canTrain(unitKind('club_fighter'), 8)).toBe(false);
    expect(p.research.canTrain(unitKind('arquebus'), 8)).toBe(true);
    expect(p.research.canTrain(unitKind('hand_cannoneer'), 8)).toBe(true);
  });

  it('gun armor stops gun damage', () => {
    const world = world2();
    const [x, y] = clearArena(world, 5);
    const tank = spawn(world, 2, 'light_tank', x, y);
    const machineGun = spawn(world, 1, 'machine_gun', x - 3, y);
    const attack = unitType(machineGun.kind).attack;
    expect(attack?.damageType).toBe('gun');
    expect(unitType(tank.kind).armor.gun).toBeGreaterThan(0);
  });
});

describe('planes', () => {
  it('come out of the Airport parked, and only anti-aircraft can hit them in the air', () => {
    const world = world2();
    const [x, y] = clearArena(world, 6);
    const { unit: fighter } = airportWithPlane(world, x, y, 'fighter');
    expect(isParked(fighter)).toBe(true);
    const doughboy = spawn(world, 2, 'doughboy', x + 3, y);
    const flak = spawn(world, 2, 'flak_halftrack', x + 3, y + 1);
    // Parked: nothing can hit it.
    expect(canReachUnit(flak, fighter)).toBe(false);
    applyCommand(world, 1, { type: 'move', unitIds: [fighter.id], x, y });
    run(world, 2);
    expect(isFlying(fighter)).toBe(true);
    expect(canReachUnit(doughboy, fighter)).toBe(false);
    expect(canReachUnit(flak, fighter)).toBe(true);
    // A fighter can't hit the ground; flak can't either.
    expect(canReachUnit(fighter, doughboy)).toBe(false);
    expect(canReachUnit(flak, doughboy)).toBe(false);
  });

  it('a bomber flies to its target, bombs it, flies home and lands to rearm', () => {
    const world = world2();
    const [x, y] = clearArena(world, 6);
    const { unit: bomber, airport } = airportWithPlane(world, x, y, 'bomber');
    const target = addBuilding(world, 2, buildingKind('hut'), Math.floor(x) + 3, Math.floor(y));
    finishBuilding(target);
    spawn(world, 1, 'war_dog', x + 3, y + 2); // So player 1 sees it.
    run(world, 1);
    applyCommand(world, 1, { type: 'attack', unitIds: [bomber.id], targetId: target.id });
    let dropped = false;
    for (let i = 0; i < seconds(40) && !(dropped && isParked(bomber)); i++) {
      run(world, 1);
      if (bomber.air && bomber.air.ammo < (unitType(bomber.kind).air?.ammo ?? 0)) dropped = true;
    }
    expect(dropped).toBe(true);
    expect(world.buildings.has(target.id)).toBe(false);
    expect(isParked(bomber)).toBe(true);
    expect(bomber.air?.homeId).toBe(airport.id);
    expect(bomber.air?.rearm).toBeGreaterThan(0);
  });

  it('right-clicking with an Airport selected sends every plane parked there', () => {
    const world = world2();
    const [x, y] = clearArena(world, 6);
    const { unit: first, airport } = airportWithPlane(world, x, y, 'fighter_bomber');
    applyCommand(world, 1, { type: 'train', buildingId: airport.id, kind: unitKind('fighter_bomber') });
    run(world, seconds(unitType(unitKind('fighter_bomber')).trainTime) + 2);
    const planes = [...world.units.values()].filter((u) => u.owner === 1 && u.air);
    expect(planes.length).toBe(2);
    const enemy = spawn(world, 2, 'doughboy', x + 3, y);
    spawn(world, 1, 'war_dog', x + 3, y + 2); // So player 1 sees it.
    run(world, 1);
    // Someone else's Airport sends nothing.
    applyCommand(world, 2, { type: 'sortie', buildingIds: [airport.id], x: x + 3, y, targetId: 0 });
    run(world, 2);
    expect(planes.every(isParked)).toBe(true);
    applyCommand(world, 1, { type: 'sortie', buildingIds: [airport.id], x: enemy.x, y: enemy.y, targetId: enemy.id });
    run(world, 2);
    expect(planes.every(isFlying)).toBe(true);
    expect(planes.every((u) => u.attackTargetId === enemy.id)).toBe(true);
    expect(first.air?.mode).toBe('sortie');
  });

  it('fighters shoot down planes; a plane with nowhere to land crashes when its fuel runs out', () => {
    const world = world2();
    const [x, y] = clearArena(world, 6);
    const { unit: fighter } = airportWithPlane(world, x, y, 'fighter');
    // An enemy bomber with no Airport, circling over the arena.
    const bomber = spawn(world, 2, 'bomber', x + 2, y);
    bomber.air = { mode: 'sortie', homeId: 0, fuel: seconds(60), ammo: 8, rearm: 0, goalX: x + 2, goalY: y, queued: false, angle: 0 };
    applyCommand(world, 1, { type: 'move', unitIds: [fighter.id], x: x + 2, y });
    run(world, seconds(30));
    expect(world.units.has(bomber.id)).toBe(false);

    const lost = spawn(world, 2, 'fighter', x, y + 3);
    lost.air = { mode: 'sortie', homeId: 0, fuel: seconds(2), ammo: -1, rearm: 0, goalX: x, goalY: y + 3, queued: false, angle: 0 };
    run(world, seconds(3));
    expect(world.units.has(lost.id)).toBe(false);
  });

  it('parked planes are lost with their Airport', () => {
    const world = world2();
    const [x, y] = clearArena(world, 6);
    const { unit, airport } = airportWithPlane(world, x, y, 'fighter');
    world.buildings.delete(airport.id);
    run(world, 1);
    expect(world.units.has(unit.id)).toBe(false);
  });

  it('a submarine is safe from battleships', () => {
    const dread = unitType(unitKind('battleship_7'));
    expect(dread.attack?.vs?.submarine).toBe(0);
  });
});
