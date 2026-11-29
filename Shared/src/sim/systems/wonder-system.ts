// Wonders, as in Empire Earth. Each finished wonder gives its owner a power
// while it stands (see BuildingType.wonder):
//   Tower of Babylon: a priest's conversion takes everyone in the circle.
//   Temple of Zeus: all the owner's units heal slowly, wherever they are.
//   Library of Alexandria: the owner sees every enemy building.
//   Pharos Lighthouse: the owner sees all water and everything on it.
//   Coliseum: the owner's population cap goes up, everyone else's down.
//   Ishtar Gates: the owner's walls, gates, towers and fortresses have double health.
// Wonder victory: a player who keeps a wonder standing for
// WONDER_VICTORY_SECONDS wins the match.

import { TICK_RATE } from '../../util/constants';
import { buildingType } from '../../data/buildings/index';
import { refreshBuilding, statsOf } from '../world';
import type { World } from '../world';

/** How long a wonder must stand for its owner to win. */
export const WONDER_VICTORY_SECONDS = 600;
/** Temple of Zeus: fraction of full health every unit gets back each second. */
export const REGENERATE_FRACTION = 0.01;

export function wonderSystem(world: World): void {
  if (world.winners || world.tick % TICK_RATE !== 0) return;

  // Which powers each player has, and since when they have held a wonder.
  const powers = new Map<number, Set<string>>();
  const oldest = new Map<number, number>();
  for (const building of world.buildings.values()) {
    const power = buildingType(building.kind).wonder;
    if (!power || !building.complete) continue;
    let set = powers.get(building.owner);
    if (!set) {
      set = new Set();
      powers.set(building.owner, set);
    }
    set.add(power);
    const since = oldest.get(building.owner);
    if (since === undefined || building.completedTick < since) oldest.set(building.owner, building.completedTick);
  }

  if (!samePowers(world.wonderPowers, powers)) {
    world.wonderPowers = powers;
    world.events.wonders = true;
    // Ishtar Gates may have come or gone.
    for (const building of world.buildings.values()) {
      const before = building.maxHp;
      refreshBuilding(world, building);
      if (building.maxHp < before) building.damage = Math.max(0, building.damage - (before - building.maxHp));
    }
  }

  const victory = new Map<number, number>();
  for (const [owner, since] of oldest) victory.set(owner, since + WONDER_VICTORY_SECONDS * TICK_RATE);
  if (!sameTimers(world.wonderVictory, victory)) {
    world.wonderVictory = victory;
    world.events.wonders = true;
  }
  for (const [owner, tick] of victory) {
    if (world.tick < tick) continue;
    const player = world.players.find((p) => p.id === owner);
    if (player && !player.defeated) {
      world.winners = [owner];
      return;
    }
  }

  // Temple of Zeus.
  for (const unit of world.units.values()) {
    if (unit.carcass || !powers.get(unit.owner)?.has('regenerate')) continue;
    const max = statsOf(world, unit).hp;
    if (unit.hp < max) unit.hp = Math.min(max, unit.hp + max * REGENERATE_FRACTION);
  }
}

function samePowers(a: Map<number, Set<string>>, b: Map<number, Set<string>>): boolean {
  if (a.size !== b.size) return false;
  for (const [owner, set] of a) {
    const other = b.get(owner);
    if (!other || other.size !== set.size) return false;
    for (const power of set) if (!other.has(power)) return false;
  }
  return true;
}

function sameTimers(a: Map<number, number>, b: Map<number, number>): boolean {
  if (a.size !== b.size) return false;
  for (const [owner, tick] of a) if (b.get(owner) !== tick) return false;
  return true;
}
