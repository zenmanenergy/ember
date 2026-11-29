// All building types, in a fixed order. A building's kind is its index in
// BUILDING_TYPES. Only ever add new types at the end.

import { ERA1_BUILDINGS } from './era1-prehistoric';
import { ERA2_BUILDINGS } from './era2-stone';
import { LATER_BUILDINGS } from './era3-later';
import { WW1_BUILDINGS } from './era10-later';
import type { BuildingType } from './types';

export type { BuildingType } from './types';

export const BUILDING_TYPES: readonly BuildingType[] = [...ERA1_BUILDINGS, ...ERA2_BUILDINGS, ...LATER_BUILDINGS, ...WW1_BUILDINGS];

const indexById = new Map<string, number>(BUILDING_TYPES.map((type, index) => [type.id, index]));

export function buildingKind(id: string): number {
  const index = indexById.get(id);
  if (index === undefined) throw new Error(`Unknown building type: ${id}`);
  return index;
}

export function buildingType(kind: number): BuildingType {
  const type = BUILDING_TYPES[kind];
  if (!type) throw new Error(`Unknown building kind: ${kind}`);
  return type;
}

/** The Hearth: every player starts with one. */
export const HEARTH: BuildingType = buildingType(buildingKind('hearth'));
