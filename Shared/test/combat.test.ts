import { describe, expect, it } from 'vitest';
import {
  NATURE,
  clearEvents,
  TICK_RATE,
  applyCommand,
  buildingHealth,
  damageAgainst,
  buildingKind,
  createMapSettings,
  createWorld,
  generateMap,
  playerById,
  spawnUnit,
  stepWorld,
  unitKind,
  unitType,
  isLand,
} from '../src/index';
import { clearArena } from './arena';
import type { Building, Unit, World } from '../src/index';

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

/** Center of an open 7 × 7 area near the middle of the map. */
function arena(world: World): [number, number] {
  return clearArena(world, 4);
}

function spawn(world: World, owner: number, id: string, x: number, y: number): Unit {
  return spawnUnit(world, owner, unitKind(id), x, y);
}

/** Gives both players sight of the arena (as if scouts were standing there). */
function watch(world: World, x: number, y: number): void {
  spawn(world, 1, 'war_dog', x, y - 3.5);
  spawn(world, 2, 'war_dog', x, y + 3.5);
  run(world, 1);
}

describe('combat', () => {
  it('an attack order makes a club fighter walk over and beat an enemy villager to death', () => {
    const world = world2();
    const [x, y] = arena(world);
    watch(world, x, y);
    const fighter = spawn(world, 1, 'club_fighter', x - 2, y);
    const victim = spawn(world, 2, 'villager', x + 2, y);
    run(world, 1);
    applyCommand(world, 1, { type: 'attack', unitIds: [fighter.id], targetId: victim.id });
    const attack = unitType(fighter.kind).attack!;
    const hits = Math.ceil(unitType(victim.kind).hp / attack.damage);
    run(world, seconds(hits * attack.cooldown + 4));
    expect(world.units.has(victim.id)).toBe(false);
    // It lets go of the dead villager (it may pick a new fight with player 2's scout).
    expect(fighter.attackTargetId === victim.id).toBe(false);
    // The end-of-match stats count it.
    expect(playerById(world, 1)!.tally.kills).toBeGreaterThanOrEqual(1);
    expect(playerById(world, 1)!.tally.kills).toBe(playerById(world, 2)!.tally.lost);
    expect(playerById(world, 1)!.tally.lost).toBe(0);
  });

  it('armor takes a flat amount off every hit, but a hit always does at least 1', () => {
    const world = world2();
    const [x, y] = arena(world);
    watch(world, x, y);
    const villager = spawn(world, 1, 'villager', x, y);
    const spear = spawn(world, 2, 'spear_fighter', x + 0.55, y);
    spear.attackCooldown = 1000; // Let the villager land the only hit.
    run(world, 1);
    const before = spear.hp;
    applyCommand(world, 1, { type: 'attack', unitIds: [villager.id], targetId: spear.id });
    run(world, 2);
    // Villager does 3.75 shock, the spear fighter has 1.5 shock armor.
    expect(before - spear.hp).toBe(2.25);
    // Against much more armor than the hit, it still does 1.
    const chief = spawn(world, 2, 'chieftain', x, y + 3);
    expect(damageAgainst({ damage: 1.5, damageType: 'shock', range: 0.3, cooldown: 1, vsBuildings: 1 }, chief, 1)).toBe(1);
  });

  it("damage per hit is EE's own (Stone-age table) × 0.75", () => {
    const world = world2();
    const [x, y] = arena(world);
    const kinds = ['club_fighter', 'mace_fighter', 'spear_fighter', 'rock_thrower', 'slinger', 'war_dog'] as const;
    type Kind = (typeof kinds)[number];
    const unit = Object.fromEntries(kinds.map((id, i) => [id, spawn(world, 2, id, x + i, y)])) as Record<Kind, Unit>;
    const hit = (attacker: Kind, target: Kind) => damageAgainst(unitType(unitKind(attacker)).attack!, unit[target], 1);
    // EE: Spearman hits a Clubman for 22 and a Rock Thrower for 20.
    expect(hit('spear_fighter', 'club_fighter')).toBeCloseTo(16.5, 1);
    expect(hit('spear_fighter', 'rock_thrower')).toBeCloseTo(15, 1);
    // EE: Slinger hits a Spearman for 13 and a Rock Thrower for 7.
    expect(hit('slinger', 'spear_fighter')).toBeCloseTo(9.75, 1);
    expect(hit('slinger', 'rock_thrower')).toBeCloseTo(5.25, 1);
    // EE: Clubman hits a Slinger for 12 and a Spearman for 6.
    expect(hit('club_fighter', 'slinger')).toBeCloseTo(9, 1);
    expect(hit('club_fighter', 'spear_fighter')).toBeCloseTo(4.5, 1);
    // A pair EE never tables (a Copper-age Maceman against the Prehistoric
    // Rock Thrower) uses the class bonus and armor.
    const mace = unitType(unitKind('mace_fighter')).attack!;
    expect(mace.vs?.rock_thrower).toBeUndefined();
    expect(hit('mace_fighter', 'rock_thrower')).toBeCloseTo(Math.max(1, mace.damage * (mace.bonus?.thrower ?? 1) - (unitType(unitKind('rock_thrower')).armor[mace.damageType] ?? 0)), 5);
    // The counters: each beats the next by a wide margin per hit, relative to health.
    const share = (a: Kind, b: Kind) => hit(a, b) / unitType(unitKind(b)).hp;
    expect(share('spear_fighter', 'club_fighter')).toBeGreaterThan(2 * share('club_fighter', 'spear_fighter'));
    expect(share('club_fighter', 'slinger')).toBeGreaterThan(2 * share('slinger', 'club_fighter'));
    expect(share('spear_fighter', 'mace_fighter')).toBeGreaterThan(share('mace_fighter', 'spear_fighter'));
  });

  it('rock throwers attack from range with a projectile and do not walk up to the target', () => {
    const world = world2();
    const [x, y] = arena(world);
    watch(world, x, y);
    const thrower = spawn(world, 1, 'rock_thrower', x - 2.5, y);
    const target = spawn(world, 2, 'villager', x + 1.5, y);
    target.task = { type: 'build', targetId: -1, phase: 'work', resource: null, homeX: 0, homeY: 0, dropId: 0, fails: 0 };
    run(world, 1);
    applyCommand(world, 1, { type: 'attack', unitIds: [thrower.id], targetId: target.id });
    let sawProjectile = false;
    let shots = 0;
    for (let i = 0; i < seconds(3); i++) {
      clearEvents(world);
      stepWorld(world);
      if (world.projectiles.length > 0) sawProjectile = true;
      shots += world.events.shots.length;
    }
    expect(sawProjectile).toBe(true);
    expect(shots).toBeGreaterThan(0);
    expect(target.hp).toBeLessThan(unitType(target.kind).hp);
    expect(Math.hypot(thrower.x - (x - 2.5), thrower.y - y)).toBeLessThan(0.3);
  });

  it('idle soldiers attack enemies that come close, and a hit soldier fights back', () => {
    const world = world2();
    const [x, y] = arena(world);
    watch(world, x, y);
    const guard = spawn(world, 1, 'club_fighter', x, y);
    const intruder = spawn(world, 2, 'club_fighter', x + 3, y);
    run(world, seconds(1));
    expect(guard.attackTargetId).toBe(intruder.id);
    run(world, seconds(3));
    expect(intruder.attackTargetId).toBe(guard.id);
    run(world, seconds(30));
    expect(world.units.has(guard.id) && world.units.has(intruder.id)).toBe(false);
  });

  it("units don't chase or attack what their side can't see", () => {
    const world = world2();
    const [x, y] = arena(world);
    const fighter = spawn(world, 1, 'club_fighter', x, y);
    const far = spawn(world, 2, 'villager', x + 12, y);
    run(world, 1);
    applyCommand(world, 1, { type: 'attack', unitIds: [fighter.id], targetId: far.id });
    expect(fighter.attackTargetId).toBe(0);
  });

  it('a group of club fighters destroys a hut, freeing its ground and its housing', () => {
    const world = world2();
    const [x, y] = arena(world);
    watch(world, x, y);
    const p2 = playerById(world, 2)!;
    p2.explored.fill(1);
    const hutKind = buildingKind('hut');
    const villager = spawn(world, 2, 'villager', x + 2.5, y + 2.5);
    run(world, 1);
    applyCommand(world, 2, { type: 'place', unitIds: [villager.id], kind: hutKind, x: Math.floor(x), y: Math.floor(y) });
    run(world, seconds(25));
    const hut = [...world.buildings.values()].find((b) => b.kind === hutKind) as Building;
    expect(hut.complete).toBe(true);
    run(world, 1);
    const capWithHut = p2.populationCap;
    const fighters = [0, 1, 2, 3].map((i) => spawn(world, 1, 'club_fighter', x - 3, y - 1.5 + i));
    world.units.delete(villager.id); // Keep the fight about the hut.
    run(world, 1);
    applyCommand(world, 1, { type: 'attack', unitIds: fighters.map((f) => f.id), targetId: hut.id });
    const hp = buildingHealth(hut);
    run(world, seconds(10));
    expect(buildingHealth(hut)).toBeLessThan(hp);
    run(world, seconds(40));
    expect(world.buildings.has(hut.id)).toBe(false);
    expect(world.grid.isBlocked(hut.x, hut.y)).toBe(false);
    expect(p2.tally.built[hutKind]).toBe(1);
    expect(p2.tally.buildingsLost).toBe(1);
    expect(playerById(world, 1)!.tally.razed).toBe(1);
    run(world, 1);
    expect(p2.populationCap).toBeLessThan(capWithHut);
  });

  it('villagers hunt a deer, then gather food from the carcass until it is gone', () => {
    const world = world2();
    const p1 = playerById(world, 1)!;
    const deer = [...world.units.values()]
      .filter((u) => u.owner === NATURE)
      .sort((a, b) => Math.hypot(a.x - p1.startX, a.y - p1.startY) - Math.hypot(b.x - p1.startX, b.y - p1.startY))[0]!;
    const hunters = [...world.units.values()].filter((u) => u.owner === 1 && u.kind === unitKind('villager')).slice(0, 2);
    const food = p1.resources.food;
    run(world, 1);
    applyCommand(world, 1, { type: 'attack', unitIds: hunters.map((u) => u.id), targetId: deer.id });
    expect(hunters.every((u) => u.task?.type === 'gather')).toBe(true);
    run(world, seconds(20));
    expect(deer.carcass).toBe(true);
    run(world, seconds(150));
    expect(world.units.has(deer.id)).toBe(false);
    expect(p1.resources.food - food).toBeGreaterThan(70);
    // A hunted deer is not a kill, and everything brought back counts as gathered.
    expect(p1.tally.hunted).toBe(1);
    expect(p1.tally.kills).toBe(0);
    expect(p1.tally.gathered.food).toBeCloseTo(p1.resources.food - food, 6);
  });

  it("a player with no buildings and no villagers is out; the last one standing wins", () => {
    const world = world2();
    const p2 = playerById(world, 2)!;
    for (const b of [...world.buildings.values()]) if (b.owner === 2) world.buildings.delete(b.id);
    for (const u of [...world.units.values()]) if (u.owner === 2 && u.kind === unitKind('villager')) world.units.delete(u.id);
    const soldiers = [...world.units.values()].filter((u) => u.owner === 2).length;
    expect(soldiers).toBeGreaterThan(0);
    run(world, seconds(1));
    expect(p2.defeated).toBe(true);
    expect([...world.units.values()].some((u) => u.owner === 2)).toBe(false);
    expect(world.winners).toEqual([1]);
    // Nobody can give orders after the match is decided.
    const unit = [...world.units.values()].find((u) => u.owner === 1)!;
    applyCommand(world, 1, { type: 'move', unitIds: [unit.id], x: 5, y: 5 });
    expect(unit.order).toBe(null);
  });

  it('resigning ends the match for that player at once', () => {
    const world = world2();
    applyCommand(world, 1, { type: 'resign' });
    expect(playerById(world, 1)!.defeated).toBe(true);
    expect([...world.buildings.values()].some((b) => b.owner === 1)).toBe(false);
    expect(world.winners).toEqual([2]);
  });

  it('two armies of 150 fight within the tick budget, and the fight is deterministic', () => {
    const results: string[] = [];
    let worst = 0;
    let total = 0;
    let ticks = 0;
    for (let round = 0; round < 2; round++) {
      const map = generateMap(createMapSettings(9, 2));
      const world = createWorld(map, [
        { id: 1, slot: 0 },
        { id: 2, slot: 1 },
      ]);
      const [x, y] = arena(world);
      const kinds = ['club_fighter', 'rock_thrower', 'spear_fighter'];
      for (const owner of [1, 2]) {
        const side = owner === 1 ? -1 : 1;
        let placed = 0;
        for (let r = 4; placed < 140 && r < 30; r++) {
          for (let dy = -r; dy <= r && placed < 140; dy++) {
            for (let dx = 0; dx <= r && placed < 140; dx++) {
              if (Math.max(dx, Math.abs(dy)) !== r) continue;
              const tx = Math.floor(x) + side * (dx + 3);
              const ty = Math.floor(y) + dy;
              if (world.grid.isBlocked(tx, ty)) continue;
              spawn(world, owner, kinds[placed % 3]!, tx + 0.5, ty + 0.5);
              placed++;
            }
          }
        }
      }
      run(world, 1);
      for (const owner of [1, 2]) {
        const ids = [...world.units.values()].filter((u) => u.owner === owner).map((u) => u.id);
        for (let i = 0; i < ids.length; i += 200) {
          applyCommand(world, owner, { type: 'move', unitIds: ids.slice(i, i + 200), x, y });
        }
      }
      for (let i = 0; i < seconds(40); i++) {
        const start = performance.now();
        stepWorld(world);
        const ms = performance.now() - start;
        if (round === 0) {
          worst = Math.max(worst, ms);
          total += ms;
          ticks++;
        }
      }
      const alive = [1, 2].map((owner) => [...world.units.values()].filter((u) => u.owner === owner).length);
      results.push(`${alive.join('/')}:${[...world.units.values()].reduce((s, u) => s + u.hp + u.x, 0).toFixed(4)}`);
    }
    console.log(`    battle: average ${(total / ticks).toFixed(2)} ms, worst ${worst.toFixed(1)} ms per tick, survivors ${results[0]}`);
    expect(results[0]).toBe(results[1]);
    expect(total / ticks).toBeLessThan(20);
  });
  it('villagers sent to a carcass gather what is left on it, even after the hunters left', () => {
    const world = world2();
    const [x, y] = arena(world);
    watch(world, x, y);
    const p1 = playerById(world, 1)!;
    const deer = spawn(world, NATURE, 'deer', x + 2, y);
    const hunter = spawn(world, 1, 'villager', x - 2, y);
    run(world, 1);
    applyCommand(world, 1, { type: 'attack', unitIds: [hunter.id], targetId: deer.id });
    for (let i = 0; i < seconds(30) && !deer.carcass; i++) stepWorld(world);
    expect(deer.carcass).toBe(true);
    applyCommand(world, 1, { type: 'stop', unitIds: [hunter.id] });
    expect(hunter.task).toBe(null);
    const before = deer.food;
    const food = p1.resources.food;

    const gatherer = spawn(world, 1, 'villager', x, y - 2);
    run(world, 1);
    applyCommand(world, 1, { type: 'gather', unitIds: [gatherer.id], targetId: deer.id });
    expect(gatherer.task?.type).toBe('gather');
    run(world, seconds(40));
    expect(deer.food).toBeLessThan(before);
    expect(p1.resources.food + gatherer.carry).toBeGreaterThan(food);
  });

  it('a unit gives up chasing a target it cannot reach, and a hunter drops the hunt', () => {
    const world = world2();
    const [x, y] = arena(world);
    watch(world, x, y);
    // A deer boxed in by blocked tiles (as if surrounded by trees).
    const tx = Math.floor(x + 3);
    const ty = Math.floor(y);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) world.grid.setBlocked(tx + dx, ty + dy, true);
    const deer = spawn(world, NATURE, 'deer', tx + 0.5, ty + 0.5);
    const hunter = spawn(world, 1, 'villager', x - 3, y);
    run(world, 1);
    applyCommand(world, 1, { type: 'attack', unitIds: [hunter.id], targetId: deer.id });
    expect(hunter.attackTargetId === deer.id || hunter.task?.targetId === deer.id).toBe(true);
    run(world, seconds(20));
    expect(world.units.has(deer.id)).toBe(true);
    expect(deer.carcass).toBe(false);
    expect(hunter.attackTargetId).toBe(0);
    expect(hunter.task).toBe(null);
  });
});
