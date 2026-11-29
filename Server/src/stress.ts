// Stress setup: tops every player up to a full population (150 units, about
// a third of them villagers on resources, the rest an army marching on the
// middle of the map). Used by npm run stress, and by the server when it's
// started with EMBER_STRESS=1 to try the client with 1,200 units (never set
// it on the live server).

import { POPULATION_CAP, findNode, gathererCounts, spawnUnit, unitKind } from '@ember/shared';
import type { PlayerCommand, ResourceType, World } from '@ember/shared';

const VILLAGERS = 50;
const ARMY_KINDS = [
  'club_fighter', 'spear_fighter', 'mace_fighter', 'rock_thrower', 'javelin_thrower', 'slinger',
  'short_sword', 'phalanx', 'bowman', 'horseman', 'chariot_archer', 'catapult', 'crossbowman', 'knight',
];

/** Tops every player up to a full population: villagers on resources, an army for the rest. */
export function fillPopulations(world: World, queue: (playerId: number, command: PlayerCommand) => void): void {
  const resources: ResourceType[] = ['food', 'wood', 'stone'];
  for (const player of world.players) {
    const owned = [...world.units.values()].filter((u) => u.owner === player.id);
    let index = 0;
    const spot = (radius: number): [number, number] => {
      const angle = index * 2.399963;
      const r = radius + (index % 7) * 0.8;
      index++;
      return [player.startX + 0.5 + Math.cos(angle) * r, player.startY + 0.5 + Math.sin(angle) * r];
    };
    const villagers = owned.filter((u) => u.kind === unitKind('villager'));
    while (villagers.length < VILLAGERS) {
      const [x, y] = spot(4);
      villagers.push(spawnUnit(world, player.id, unitKind('villager'), x, y));
    }
    let count = owned.length + (villagers.length - owned.filter((u) => u.kind === unitKind('villager')).length);
    const army: number[] = [];
    while (count < POPULATION_CAP) {
      const kind = ARMY_KINDS[army.length % ARMY_KINDS.length] as string;
      const [x, y] = spot(8);
      army.push(spawnUnit(world, player.id, unitKind(kind), x, y).id);
      count++;
    }

    const counts = gathererCounts(world);
    villagers.forEach((villager, i) => {
      const resource = resources[i % resources.length] as ResourceType;
      const node = findNode(world, resource, player.startX, player.startY, 30, counts);
      if (!node) return;
      counts.set(node.id, (counts.get(node.id) ?? 0) + 1);
      queue(player.id, { type: 'gather', unitIds: [villager.id], targetId: node.id });
    });
    // Armies march in groups of 30 to the middle, where they meet everyone else.
    const middle = world.map.size / 2;
    for (let i = 0; i < army.length; i += 30) {
      queue(player.id, { type: 'move', unitIds: army.slice(i, i + 30), x: middle, y: middle });
    }
  }
}

