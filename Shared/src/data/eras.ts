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
  { number: 3, id: 'copper', name: 'Copper', advanceCost: { food: 700, wood: 500, stone: 300, gold: 150 }, advanceTime: 75 },
  { number: 4, id: 'bronze', name: 'Bronze', advanceCost: { food: 1000, wood: 600, stone: 400, gold: 300, iron: 150 }, advanceTime: 90 },
  { number: 5, id: 'dark', name: 'Dark', advanceCost: { food: 1300, wood: 800, stone: 500, gold: 450, iron: 300 }, advanceTime: 100 },
  { number: 6, id: 'middle', name: 'Middle', advanceCost: { food: 1600, wood: 1000, stone: 600, gold: 600, iron: 450 }, advanceTime: 110 },
  // Estimates: the same climb as the earlier ages.
  { number: 7, id: 'renaissance', name: 'Renaissance', advanceCost: { food: 1900, wood: 1200, stone: 700, gold: 750, iron: 600 }, advanceTime: 120 },
  { number: 8, id: 'imperial', name: 'Imperial', advanceCost: { food: 2200, wood: 1400, stone: 800, gold: 900, iron: 750 }, advanceTime: 130 },
  { number: 9, id: 'industrial', name: 'Industrial', advanceCost: { food: 2500, wood: 1600, stone: 900, gold: 1050, iron: 900 }, advanceTime: 140 },
  { number: 10, id: 'ww1', name: 'World War I', advanceCost: { food: 2800, wood: 1800, stone: 1000, gold: 1200, iron: 1050 }, advanceTime: 150 },
];

export const LAST_ERA = ERAS.length;

export function eraInfo(number: number): Era | undefined {
  return ERAS.find((era) => era.number === number);
}
