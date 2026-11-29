// Who's still in the game. A player is out when they have no buildings and
// no villagers left (nothing to rebuild with), or when they resign. Their
// remaining units and buildings are removed. When one player (or team,
// later) is left, the match is over.

import { unitType } from '../../data/units/index';
import { removeBuilding } from '../world';
import type { SimPlayer, World } from '../world';

/** Checked a few times a second, not every tick. */
const CHECK_TICKS = 10;

export function defeatSystem(world: World): void {
  if (world.winners || world.tick % CHECK_TICKS !== 0) return;

  for (const player of world.players) {
    if (player.defeated) continue;
    let alive = false;
    for (const building of world.buildings.values()) {
      if (building.owner === player.id) {
        alive = true;
        break;
      }
    }
    if (!alive) {
      for (const unit of world.units.values()) {
        if (unit.owner === player.id && (unitType(unit.kind).builds || unit.cargo.some((passenger) => unitType(passenger.kind).builds))) {
          alive = true;
          break;
        }
      }
    }
    if (!alive) defeatPlayer(world, player);
  }
}

export function defeatPlayer(world: World, player: SimPlayer): void {
  if (player.defeated) return;
  player.defeated = true;
  world.events.defeated.push(player.id);
  for (const unit of world.units.values()) {
    if (unit.owner === player.id) {
      world.units.delete(unit.id);
      world.events.deaths.push(unit.id);
    }
  }
  for (const building of world.buildings.values()) {
    if (building.owner === player.id) removeBuilding(world, building);
  }
  checkForWinner(world);
}

function checkForWinner(world: World): void {
  const standing = world.players.filter((player) => !player.defeated);
  // A match started alone (testing) only ends when that player is out.
  if (world.players.length === 1 ? standing.length === 0 : standing.length <= 1) {
    world.winners = standing.map((player) => player.id);
  }
}
