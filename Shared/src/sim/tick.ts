// One simulation tick. The order is fixed (see docs/style-guide.md, section 4).
// Commands are applied by the caller before this runs.

import { collisionSystem } from './systems/collision-system';
import { movementCleanupSystem, movementSystem } from './systems/movement-system';
import { pathingSystem } from './systems/pathing-system';
import { populationSystem, productionSystem } from './systems/production-system';
import { taskSystem } from './systems/task-system';
import { transportSystem } from './systems/transport-system';
import { combatSystem, plagueSystem, projectileSystem, towerSystem } from './systems/combat-system';
import { defeatSystem } from './systems/defeat-system';
import { airSystem } from './systems/air-system';
import { abilitySystem } from './systems/ability-system';
import { visibilitySystem } from './systems/visibility-system';
import { wonderSystem } from './systems/wonder-system';
import { emptyEvents } from './world';
import type { World } from './world';

/**
 * Events (shots, deaths, defeats) collect until the caller clears them, so
 * those caused by commands applied before this tick are kept too. The server
 * clears them before applying each tick's commands.
 */
export function clearEvents(world: World): void {
  world.events = emptyEvents();
}

export function stepWorld(world: World): void {
  populationSystem(world);
  taskSystem(world);
  transportSystem(world);
  pathingSystem(world);
  movementSystem(world);
  collisionSystem(world);
  movementCleanupSystem(world);
  abilitySystem(world);
  plagueSystem(world);
  combatSystem(world);
  airSystem(world);
  towerSystem(world);
  projectileSystem(world);
  productionSystem(world);
  wonderSystem(world);
  visibilitySystem(world);
  defeatSystem(world);
  world.pathBudgetUsed = 0;
  world.tick++;
}
