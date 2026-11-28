// Training units in buildings, and keeping each player's population numbers.

import { POPULATION_CAP, TICK_RATE } from '../../util/constants';
import { buildingType } from '../../data/buildings/index';
import { unitType } from '../../data/units/index';
import { issueMove } from './pathing-system';
import { startGather } from './task-system';
import { ERAS } from '../../data/eras';
import { playerById, spawnUnit } from '../world';
import type { Building, World } from '../world';

const DT = 1 / TICK_RATE;

/** Counts units and housing. Runs first in the tick so training sees current numbers. */
export function populationSystem(world: World): void {
  for (const player of world.players) {
    player.population = 0;
    player.populationCap = 0;
  }
  for (const unit of world.units.values()) {
    const player = playerById(world, unit.owner);
    if (player) player.population++;
  }
  for (const building of world.buildings.values()) {
    if (!building.complete) continue;
    const player = playerById(world, building.owner);
    if (player) player.populationCap += buildingType(building.kind).housing;
  }
  for (const player of world.players) player.populationCap = Math.min(POPULATION_CAP, player.populationCap);
}

export function productionSystem(world: World): void {
  for (const building of world.buildings.values()) {
    if (!building.complete) continue;
    if (building.advance >= 0) {
      advanceEra(world, building);
      continue; // Training waits while the era advances.
    }
    const kind = building.queue[0];
    if (kind === undefined) continue;
    const type = unitType(kind);
    building.trainProgress = Math.min(type.trainTime, building.trainProgress + DT);
    if (building.trainProgress < type.trainTime) continue;

    // Finished: wait here while the player has no room.
    const player = playerById(world, building.owner);
    if (!player || player.population >= player.populationCap) continue;
    const exit = exitPoint(world, building);
    if (!exit) continue;
    const unit = spawnUnit(world, building.owner, kind, exit[0], exit[1]);
    player.population++;
    building.queue.shift();
    building.trainProgress = 0;

    const rally = building.rally;
    if (rally) {
      if (!(rally.targetId && startGather(world, unit, rally.targetId))) issueMove(world, [unit], rally.x, rally.y);
    }
  }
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
  world.events.eras.push(player.id);
  world.events.effects.push({ kind: 'era', x: building.x + building.size / 2, y: building.y + building.size / 2 });
}

/** Open tile next to the building, on the side facing its rally point (or the map center). */
function exitPoint(world: World, building: Building): [number, number] | null {
  const grid = world.grid;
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
