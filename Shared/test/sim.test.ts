import { describe, expect, it } from 'vitest';
import {
  PassGrid,
  Pathfinder,
  STARTING_UNITS,
  TICK_MS,
  applyCommand,
  createMapSettings,
  createWorld,
  generateMap,
  spawnUnit,
  stepWorld,
  unitKind,
} from '../src/index';
import type { Unit, World } from '../src/index';

const STARTING_UNIT_COUNT = STARTING_UNITS.reduce((sum, [, count]) => sum + count, 0);

function twoPlayerWorld(seed = 7): World {
  const map = generateMap(createMapSettings(seed, 2));
  return createWorld(map, [
    { id: 1, slot: 0 },
    { id: 2, slot: 1 },
  ]);
}

function unitsOf(world: World, owner: number): Unit[] {
  return [...world.units.values()].filter((unit) => unit.owner === owner);
}

function run(world: World, ticks: number, check?: (world: World) => void): void {
  for (let i = 0; i < ticks; i++) {
    stepWorld(world);
    check?.(world);
  }
}

/** No unit center may ever be inside a blocked tile, and no position may be NaN. */
function assertValidPositions(world: World): void {
  for (const unit of world.units.values()) {
    expect(Number.isFinite(unit.x) && Number.isFinite(unit.y)).toBe(true);
    expect(world.grid.isBlockedAt(unit.x, unit.y)).toBe(false);
  }
}

/** Clears a 24 × 24 tile area of every obstacle and returns the tile at its center. */
function clearArea(world: World, x: number, y: number): [number, number] {
  for (let ty = y - 12; ty < y + 12; ty++) for (let tx = x - 12; tx < x + 12; tx++) world.grid.setBlocked(tx, ty, false);
  for (const unit of [...world.units.values()]) {
    if (Math.abs(unit.x - x) < 14 && Math.abs(unit.y - y) < 14) world.units.delete(unit.id);
  }
  return [x, y];
}

/** Center of the nearest tile to (x, y) with open ground all around it (5 × 5 tiles). */
function openTileNear(world: World, x: number, y: number): [number, number] {
  const grid = world.grid;
  for (let r = 0; r < 40; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        let open = true;
        for (let oy = -2; oy <= 2 && open; oy++) {
          for (let ox = -2; ox <= 2 && open; ox++) open = !grid.isBlocked(x + dx + ox, y + dy + oy);
        }
        if (open) return [x + dx + 0.5, y + dy + 0.5];
      }
    }
  }
  throw new Error('no open area');
}

describe('pathfinder', () => {
  it('goes around a wall with straight, clear segments', () => {
    const grid = new PassGrid(20);
    for (let y = 0; y < 15; y++) grid.setBlocked(10, y, true); // Wall with a gap at the bottom.
    const result = new Pathfinder(grid).find(2.5, 2.5, 17.5, 2.5, 0.3, 40_000);
    expect(result.complete).toBe(true);
    const points = [2.5, 2.5, ...result.waypoints];
    for (let i = 0; i + 3 < points.length; i += 2) {
      expect(
        grid.hasClearance(points[i] as number, points[i + 1] as number, points[i + 2] as number, points[i + 3] as number, 0.3),
      ).toBe(true);
    }
    // Smoothing should leave only a handful of corner points, not one per tile.
    expect(result.waypoints.length / 2).toBeLessThan(6);
    expect(result.waypoints.at(-2)).toBe(17.5);
  });

  it('sends an unreachable goal to the closest reachable tile without searching the whole map', () => {
    const grid = new PassGrid(20);
    for (let y = 0; y < 20; y++) grid.setBlocked(10, y, true);
    const result = new Pathfinder(grid).find(2.5, 5.5, 17.5, 5.5, 0.3, 40_000);
    expect(result.waypoints.at(-2)).toBe(9.5);
    expect(result.waypoints.at(-1)).toBe(5.5);
    expect(result.expanded).toBeLessThan(20);
  });
});

describe('simulation', () => {
  it('spawns the starting units on open tiles', () => {
    const world = twoPlayerWorld();
    expect(unitsOf(world, 1).length).toBe(STARTING_UNIT_COUNT);
    expect(unitsOf(world, 2).length).toBe(STARTING_UNIT_COUNT);
    assertValidPositions(world);
  });

  it('moves a single unit to the clicked point', () => {
    const world = twoPlayerWorld();
    const unit = unitsOf(world, 1)[0] as Unit;
    const [tx, ty] = openTileNear(world, Math.floor(unit.x) + 8, Math.floor(unit.y) + 6);
    applyCommand(world, 1, { type: 'move', unitIds: [unit.id], x: tx, y: ty });
    run(world, 200, assertValidPositions);
    expect(unit.order).toBe(null);
    expect(Math.hypot(unit.x - tx, unit.y - ty)).toBeLessThan(0.3);
  });

  it('moves a whole army across the map and they all arrive in formation', () => {
    const world = twoPlayerWorld(11);
    const army = unitsOf(world, 1);
    const center = (world.map.size - 1) / 2;
    const [tx, ty] = openTileNear(world, Math.floor(center), Math.floor(center));
    applyCommand(world, 1, { type: 'move', unitIds: army.map((u) => u.id), x: tx, y: ty });
    run(world, 20 * 60, assertValidPositions);
    for (const unit of army) {
      expect(unit.order).toBe(null);
      expect(Math.hypot(unit.x - tx, unit.y - ty)).toBeLessThan(3.5);
    }
  });

  it('units sent into a forest maze all come to a stop', () => {
    const world = twoPlayerWorld(11);
    const army = unitsOf(world, 1);
    // A tile surrounded by trees (any blocked-in open tile works).
    let target: [number, number] | null = null;
    const size = world.map.size;
    for (let y = 2; y < size - 2 && !target; y++) {
      for (let x = 2; x < size - 2 && !target; x++) {
        if (world.grid.isBlocked(x, y)) continue;
        let blocked = 0;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if (world.grid.isBlocked(x + ox, y + oy)) blocked++;
        if (blocked >= 6) target = [x + 0.5, y + 0.5];
      }
    }
    if (!target) throw new Error('no maze tile on this map');
    applyCommand(world, 1, { type: 'move', unitIds: army.map((u) => u.id), x: target[0], y: target[1] });
    run(world, 20 * 120, assertValidPositions);
    for (const unit of army) expect(unit.order).toBe(null);
  });

  it('a unit standing in a pocket that only opens through a diagonal gap walks out of it', () => {
    const world = twoPlayerWorld();
    const [cx, cy] = clearArea(world, 40, 40);
    // Open tile (cx, cy) with its four straight neighbors blocked: only the diagonal corners lead out.
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) world.grid.setBlocked(cx + dx, cy + dy, true);
    const villager = spawnUnit(world, 1, unitKind('villager'), cx + 0.5, cy + 0.5);
    applyCommand(world, 1, { type: 'move', unitIds: [villager.id], x: cx + 6.5, y: cy + 0.5 });
    run(world, 20 * 10, assertValidPositions);
    expect(villager.order).toBe(null);
    expect(Math.hypot(villager.x - (cx + 6.5), villager.y - (cy + 0.5))).toBeLessThan(0.5);
  });

  it("a crowd can't shove units through a diagonal gap into a pocket", () => {
    const world = twoPlayerWorld();
    const [cx, cy] = clearArea(world, 40, 40);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) world.grid.setBlocked(cx + dx, cy + dy, true);
    const outside = world.grid.region(cx + 3, cy + 3);
    // A dozen villagers bunched on one spot right at the pocket's corner, pushing each other apart as they leave.
    const crowd: Unit[] = [];
    for (let i = 0; i < 12; i++) crowd.push(spawnUnit(world, 1, unitKind('villager'), cx + 1.1, cy + 1.1));
    applyCommand(world, 1, { type: 'move', unitIds: crowd.map((u) => u.id), x: cx + 8, y: cy + 8 });
    run(world, 20 * 15, (w) => {
      for (const unit of crowd) expect(w.grid.region(Math.floor(unit.x), Math.floor(unit.y))).toBe(outside);
    });
  });

  it('two units meeting head-on in a narrow passage get past each other', () => {
    const world = twoPlayerWorld();
    const [cx, cy] = clearArea(world, 40, 40);
    // A passage two tiles wide and fourteen long.
    for (let x = cx - 7; x <= cx + 7; x++) {
      world.grid.setBlocked(x, cy - 2, true);
      world.grid.setBlocked(x, cy + 1, true);
    }
    // Both walk the exact same line, in opposite directions.
    const a = spawnUnit(world, 1, unitKind('villager'), cx - 6, cy);
    const b = spawnUnit(world, 1, unitKind('villager'), cx + 6, cy);
    applyCommand(world, 1, { type: 'move', unitIds: [a.id], x: cx + 6, y: cy });
    applyCommand(world, 1, { type: 'move', unitIds: [b.id], x: cx - 6, y: cy });
    run(world, 20 * 15, assertValidPositions);
    expect(Math.hypot(a.x - (cx + 6), a.y - cy)).toBeLessThan(0.6);
    expect(Math.hypot(b.x - (cx - 6), b.y - cy)).toBeLessThan(0.6);
  });

  it('villagers bunched up and sent along the same path all get there', () => {
    const world = twoPlayerWorld();
    const [cx, cy] = clearArea(world, 40, 40);
    // A wall with a gap, so every path bends around the same corner.
    for (let y = cy - 8; y <= cy + 3; y++) world.grid.setBlocked(cx, y, true);
    const group: Unit[] = [];
    for (let i = 0; i < 10; i++) group.push(spawnUnit(world, 1, unitKind('villager'), cx - 4 + (i % 3) * 0.3, cy - 2 + Math.floor(i / 3) * 0.3));
    // Sent one at a time (as tasks do), so each has its own path through the same corner.
    for (const unit of group) applyCommand(world, 1, { type: 'move', unitIds: [unit.id], x: cx + 4, y: cy - 2 });
    run(world, 20 * 20, assertValidPositions);
    for (const unit of group) {
      expect(unit.order).toBe(null);
      expect(Math.hypot(unit.x - (cx + 4), unit.y - (cy - 2))).toBeLessThan(2);
    }
  });

  it('stop halts units', () => {
    const world = twoPlayerWorld();
    const unit = unitsOf(world, 1)[0] as Unit;
    const [tx, ty] = openTileNear(world, Math.floor(unit.x) + 15, Math.floor(unit.y) + 15);
    applyCommand(world, 1, { type: 'move', unitIds: [unit.id], x: tx, y: ty });
    run(world, 20);
    applyCommand(world, 1, { type: 'stop', unitIds: [unit.id] });
    const x = unit.x;
    run(world, 20);
    expect(unit.order).toBe(null);
    expect(Math.abs(unit.x - x)).toBeLessThan(0.05);
  });

  it("ignores commands for another player's units", () => {
    const world = twoPlayerWorld();
    const enemy = unitsOf(world, 2)[0] as Unit;
    applyCommand(world, 1, { type: 'move', unitIds: [enemy.id], x: 10, y: 10 });
    expect(enemy.order).toBe(null);
  });

  it('is deterministic: same commands give the same result', () => {
    const results: string[] = [];
    for (let attempt = 0; attempt < 2; attempt++) {
      const world = twoPlayerWorld(3);
      const ids = unitsOf(world, 1).map((u) => u.id);
      applyCommand(world, 1, { type: 'move', unitIds: ids, x: 48, y: 48 });
      run(world, 100);
      applyCommand(world, 1, { type: 'move', unitIds: ids.slice(0, 4), x: 30, y: 60 });
      run(world, 100);
      results.push([...world.units.values()].map((u) => `${u.x.toFixed(6)},${u.y.toFixed(6)}`).join(';'));
    }
    expect(results[0]).toBe(results[1]);
  });

  it('player vision covers their own units and Hearth but not the enemy base', () => {
    const world = twoPlayerWorld();
    run(world, 1);
    const visible = world.visibility.get(1) as Uint8Array;
    const size = world.map.size;
    const me = world.players[0]!;
    const enemy = world.players[1]!;
    expect(visible[me.startY * size + me.startX]).toBe(1);
    expect(visible[enemy.startY * size + enemy.startX]).toBe(0);
  });

  it('runs 8 players with 150 units each within the tick budget', () => {
    const map = generateMap(createMapSettings(5, 8));
    const world = createWorld(
      map,
      map.starts.map((start, i) => ({ id: i + 1, slot: start.slot })),
    );
    // Fill every player up to 150 units near their Hearth.
    const villager = unitKind('villager');
    for (const player of world.players) {
      let added = unitsOf(world, player.id).length;
      for (let r = 3; added < 150 && r < 14; r++) {
        for (let dy = -r; dy <= r && added < 150; dy++) {
          for (let dx = -r; dx <= r && added < 150; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const x = player.startX + dx;
            const y = player.startY + dy;
            if (world.grid.isBlocked(x, y)) continue;
            spawnUnit(world, player.id, villager, x + 0.5, y + 0.5);
            added++;
          }
        }
      }
    }
    expect([...world.units.values()].filter((u) => u.owner !== 0).length).toBe(8 * 150);

    // Everyone sends their whole army to the middle at once (worst case for pathing).
    const center = Math.floor((map.size - 1) / 2);
    for (const player of world.players) {
      applyCommand(world, player.id, {
        type: 'move',
        unitIds: unitsOf(world, player.id).map((u) => u.id),
        x: center + 0.5,
        y: center + 0.5,
      });
    }

    const times: number[] = [];
    for (let i = 0; i < 300; i++) {
      const start = performance.now();
      stepWorld(world);
      times.push(performance.now() - start);
    }
    assertValidPositions(world);
    times.sort((a, b) => a - b);
    const average = times.reduce((a, b) => a + b, 0) / times.length;
    const p99 = times[Math.floor(times.length * 0.99)] as number;
    console.log(`    1200 units: average ${average.toFixed(2)} ms, 99th percentile ${p99.toFixed(2)} ms per tick (budget ${TICK_MS} ms)`);
    expect(average).toBeLessThan(10);
  });
});
