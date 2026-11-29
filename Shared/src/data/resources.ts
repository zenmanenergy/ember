// Resources, what each map object holds, and what players start with.

import type { MapObjectKind } from '../map/types';

export type ResourceType = 'food' | 'wood' | 'stone' | 'gold' | 'iron';

/** Fixed order, used as the resource's index in network messages. Only add at the end. */
export const RESOURCE_TYPES: readonly ResourceType[] = ['food', 'wood', 'stone', 'gold', 'iron'];

export type Resources = Record<ResourceType, number>;
export type Cost = Partial<Resources>;

/** EE costs iron for Clubmen and gold for priests from the start, so some of each comes with the start. */
export const STARTING_RESOURCES: Resources = { food: 200, wood: 250, stone: 100, gold: 50, iron: 50 };

/** How much a villager carries before walking back to a drop-off. */
export const CARRY_CAPACITY = 10;

export interface ResourceNodeType {
  resource: ResourceType;
  amount: number;
  /** Villagers that can work it at once; extra villagers are sent to a neighbor. */
  maxGatherers: number;
}

/** Map objects that can be gathered. Deer are hunted (stage 4), so they aren't here yet. */
export const RESOURCE_NODES: Partial<Record<MapObjectKind, ResourceNodeType>> = {
  tree: { resource: 'wood', amount: 100, maxGatherers: 3 },
  berries: { resource: 'food', amount: 125, maxGatherers: 3 },
  stone: { resource: 'stone', amount: 250, maxGatherers: 4 },
  // Enough for all ten eras: the advances alone cost 5,400 gold and 4,200 iron.
  gold: { resource: 'gold', amount: 800, maxGatherers: 4 },
  iron: { resource: 'iron', amount: 800, maxGatherers: 4 },
  // Fished by boats from a Dock.
  fish: { resource: 'food', amount: 225, maxGatherers: 2 },
};

/** All resources at 0. */
export function emptyResources(): Resources {
  return { food: 0, wood: 0, stone: 0, gold: 0, iron: 0 };
}

/** Total of a cost in all resources, for comparing values. */
export function costTotal(cost: Cost): number {
  let total = 0;
  for (const type of RESOURCE_TYPES) total += cost[type] ?? 0;
  return total;
}

export function canAfford(have: Resources, cost: Cost): boolean {
  return RESOURCE_TYPES.every((type) => have[type] >= (cost[type] ?? 0));
}

export function pay(have: Resources, cost: Cost): void {
  for (const type of RESOURCE_TYPES) have[type] -= cost[type] ?? 0;
}

export function refund(have: Resources, cost: Cost): void {
  for (const type of RESOURCE_TYPES) have[type] += cost[type] ?? 0;
}

/** "40 wood, 25 stone" */
export function formatCost(cost: Cost): string {
  return RESOURCE_TYPES.filter((type) => (cost[type] ?? 0) > 0)
    .map((type) => `${cost[type]} ${type}`)
    .join(', ');
}
