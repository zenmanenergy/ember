// The eras, in order. A player starts in the first and advances at their
// Hearth, which unlocks the next era's units and buildings.

import type { Cost } from './resources';

export interface Era {
  /** 1, 2, ... Units and buildings name the era they unlock in by this number. */
  number: number;
  id: string;
  name: string;
  /** What it costs to advance into this era, and how long it takes (seconds). */
  advanceCost: Cost;
  advanceTime: number;
}

export const ERAS: readonly Era[] = [
  { number: 1, id: 'prehistoric', name: 'Prehistoric', advanceCost: {}, advanceTime: 0 },
  { number: 2, id: 'stone', name: 'Stone', advanceCost: { food: 400, wood: 300, stone: 200 }, advanceTime: 60 },
];

export const LAST_ERA = ERAS.length;

export function eraInfo(number: number): Era | undefined {
  return ERAS.find((era) => era.number === number);
}
