// Training units in buildings, and keeping each player's population numbers.

import { POPULATION_CAP, TICK_RATE } from '../../util/constants';
import { buildingType } from '../../data/buildings/index';
import { popOf, unitType } from '../../data/units/index';
import { issueMove } from './pathing-system';
import { startGather } from './task-system';
import { ERAS } from '../../data/eras';
import { playerById, spawnUnit } from '../world';
import type { Building, World } from '../world';
import { applyUpgrades, completeBuildingUpgrade, completeResearch, queueItem, queueItemTime } from '../research';
import { MIN_SEA_TILES, isNavalKind } from '../naval';
import { parkNewPlane } from '../air';

const DT = 1 / TICK_RATE;

/**
 * Counts units and housing. Runs first in the tick so training sees current
 * numbers. Units count by their pop count (EE: cavalry 2, prophets 5).
 */
export function populationSystem(world: World): void {
  for (const player of world.players) {
    player.population = 0;
    player.populationCap = 0;
  }
  for (const unit of world.units.values()) {
    const player = playerById(world, unit.owner);
    if (!player) continue;
    // Units on board a transport still count.
    player.population += popOf(unit.kind);
    for (const passenger of unit.cargo) player.population += popOf(passenger.kind);
  }
  for (const building of world.buildings.values()) {
    if (!building.complete) continue;
    const player = playerById(world, building.owner);
    if (player) player.populationCap += buildingType(building.kind).housing;
  }
  for (const player of world.players) {
    player.populationCap += player.research.population();
    player.populationCap = Math.min(populationLimit(world, player.id), player.populationCap);
  }
}

/**
 * Most population a player can have: POPULATION_CAP, raised for a Coliseum
 * owner and lowered for everyone else while someone has one.
 */
export function populationLimit(world: World, playerId: number): number {
  let limit = POPULATION_CAP;
  for (const [owner, powers] of world.wonderPowers) {
    if (!powers.has('population')) continue;
    limit *= owner === playerId ? 1 + COLISEUM_BONUS : 1 - COLISEUM_PENALTY;
  }
  return Math.floor(limit);
}

/** Coliseum: its owner's cap goes up this much, everyone else's down this much. */
export const COLISEUM_BONUS = 0.25;
export const COLISEUM_PENALTY = 0.1;

export function productionSystem(world: World): void {
  for (const building of world.buildings.values()) {
    if (!building.complete) continue;
    if (building.advance >= 0) {
      advanceEra(world, building);
      continue; // Training waits while the era advances.
    }
    const entry = building.queue[0];
    if (entry === undefined) continue;
    const time = queueItemTime(entry);
    building.trainProgress = Math.min(time, building.trainProgress + DT);
    if (building.trainProgress < time) continue;
    const player = playerById(world, building.owner);
    if (!player) continue;

    const item = queueItem(entry);
    if (item.type === 'tech') {
      finishEntry(building);
      completeResearch(world, player, item.index);
      continue;
    }
    if (item.type === 'upgrade') {
      finishEntry(building);
      completeBuildingUpgrade(world, building, item.kind);
      continue;
    }

    // A unit: wait here while the player has no room.
    // Queued before an upgrade: comes out as the upgrade, at no extra cost.
    const spawned = player.research.upgradedKind(item.kind, player.era);
    if (player.population + popOf(spawned) > player.populationCap) continue;
    if (unitType(spawned).air) {
      // Planes come out parked on the Airport's apron (see sim/air.ts).
      const plane = spawnUnit(world, building.owner, spawned, building.x + building.size / 2, building.y + building.size / 2);
      parkNewPlane(world, plane, building);
      player.population += popOf(spawned);
      player.tally.trained[spawned] = (player.tally.trained[spawned] ?? 0) + 1;
      finishEntry(building);
      continue;
    }
    const exit = exitPoint(world, building, isNavalKind(spawned));
    if (!exit) continue;
    const unit = spawnUnit(world, building.owner, spawned, exit[0], exit[1]);
    player.population += popOf(spawned);
    player.tally.trained[spawned] = (player.tally.trained[spawned] ?? 0) + 1;
    finishEntry(building);

    const rally = building.rally;
    if (rally) {
      if (!(rally.targetId && startGather(world, unit, rally.targetId))) issueMove(world, [unit], rally.x, rally.y);
    }
  }
}

function finishEntry(building: Building): void {
  building.queue.shift();
  building.queuePaid.shift();
  building.trainProgress = 0;
}

function advanceEra(world: World, building: Building): void {
  const player = playerById(world, building.owner);
  const next = player ? ERAS.find((era) => era.number === player.era + 1) : undefined;
  if (!player || !next) {
    building.advance = -1;
    return;
  }
  building.advance += DT;
  if (building.advance < next.advanceTime) return;
  building.advance = -1;
  player.era = next.number;
  player.tally.eraTicks[next.number] = world.tick;
  world.events.eras.push(player.id);
  world.events.effects.push({ kind: 'era', x: building.x + building.size / 2, y: building.y + building.size / 2 });
  // Heroes move on with the era; other lines wait for their upgrade research.
  applyUpgrades(world, player);
}

/** Open tile next to the building, on the side facing its rally point (or the map center). Ships come out on open water. */
function exitPoint(world: World, building: Building, naval: boolean): [number, number] | null {
  const grid = naval ? world.water : world.grid;
  const half = building.size / 2;
  const cx = building.x + half;
  const cy = building.y + half;
  const target = building.rally ?? { x: (grid.size - 1) / 2, y: (grid.size - 1) / 2 };
  let best: [number, number] | null = null;
  let bestDistance = Infinity;
  for (let ring = 1; ring <= 3 && !best; ring++) {
    for (let ty = building.y - ring; ty < building.y + building.size + ring; ty++) {
      for (let tx = building.x - ring; tx < building.x + building.size + ring; tx++) {
        if (grid.isBlocked(tx, ty)) continue;
        if (naval && grid.regionSize(grid.region(tx, ty)) < MIN_SEA_TILES) continue;
        const onRing =
          tx === building.x - ring || ty === building.y - ring ||
          tx === building.x + building.size + ring - 1 || ty === building.y + building.size + ring - 1;
        if (!onRing) continue;
        const px = tx + 0.5;
        const py = ty + 0.5;
        // Prefer the side toward the target; ties broken by tile order for determinism.
        const distance = (px - target.x) ** 2 + (py - target.y) ** 2 + ((px - cx) ** 2 + (py - cy) ** 2) * 0.01;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = [px, py];
        }
      }
    }
  }
  return best;
}
