// Running totals for the end-of-match stats screen (like Empire Earth's):
// what each player trained and built, what they killed and lost, what they
// gathered, and when they reached each era.
//
// Counted inside the simulation, where everything happens, so the totals are
// exact and the same in a replay. Nothing in the game reads them back, so
// they can never change how a match plays out.

import { UNIT_TYPES } from '../data/units/index';
import { BUILDING_TYPES } from '../data/buildings/index';
import { emptyResources } from '../data/resources';
import type { Resources } from '../data/resources';
import type { Building, SimPlayer, Unit, World } from './world';
import { NATURE } from './world';

export interface PlayerTally {
  /** Units trained, by unit kind (starting units don't count). */
  trained: number[];
  /** Buildings finished, by building kind (the starting Hearth doesn't count). */
  built: number[];
  /** Enemy units killed. */
  kills: number;
  /** Wild animals killed (for food). */
  hunted: number;
  /** Own units killed or converted by an enemy priest. */
  lost: number;
  /** Enemy units won over by your priests. */
  converted: number;
  /** Enemy buildings destroyed (construction sites included). */
  razed: number;
  /** Own buildings destroyed. */
  buildingsLost: number;
  /** Resources brought back to a drop-off. */
  gathered: Resources;
  /** Tick each era was reached, by era number (era 1 at tick 0). */
  eraTicks: number[];
}

export function emptyTally(): PlayerTally {
  return {
    trained: UNIT_TYPES.map(() => 0),
    built: BUILDING_TYPES.map(() => 0),
    kills: 0,
    hunted: 0,
    lost: 0,
    converted: 0,
    razed: 0,
    buildingsLost: 0,
    gathered: emptyResources(),
    eraTicks: [0, 0],
  };
}

function tallyOf(world: World, playerId: number): PlayerTally | undefined {
  return world.players.find((player: SimPlayer) => player.id === playerId)?.tally;
}

/** A unit died. killerOwner is the player who did it (0 when unknown). */
export function countUnitDeath(world: World, unit: Unit, killerOwner: number, animal: boolean): void {
  const killer = killerOwner !== unit.owner ? tallyOf(world, killerOwner) : undefined;
  if (animal) {
    if (killer) killer.hunted++;
    return;
  }
  if (unit.owner !== NATURE) {
    const victim = tallyOf(world, unit.owner);
    if (victim) victim.lost++;
  }
  if (killer) killer.kills++;
}

/** A priest won a unit over: it counts as lost for its old owner. */
export function countConversion(world: World, unit: Unit, priestOwner: number): void {
  const victim = tallyOf(world, unit.owner);
  if (victim) victim.lost++;
  const priest = tallyOf(world, priestOwner);
  if (priest) priest.converted++;
}

/** A building was destroyed by an attack. */
export function countBuildingDestroyed(world: World, building: Building, attackerOwner: number): void {
  const owner = tallyOf(world, building.owner);
  if (owner) owner.buildingsLost++;
  if (attackerOwner !== building.owner) {
    const attacker = tallyOf(world, attackerOwner);
    if (attacker) attacker.razed++;
  }
}
