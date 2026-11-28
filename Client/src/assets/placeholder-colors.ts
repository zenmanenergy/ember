// Placeholder art colors: terrain without packed art, and the minimap.

import { Terrain } from '@ember/shared';

export const TERRAIN_COLORS: Record<Terrain, number> = {
  [Terrain.Grass]: 0x6a9a47,
  [Terrain.Dirt]: 0x8f6f47,
  [Terrain.Sand]: 0xd8c592,
  [Terrain.ShallowWater]: 0x5d9ac4,
  [Terrain.DeepWater]: 0x2c5a8f,
  [Terrain.Rocky]: 0x8a8a84,
  [Terrain.ForestFloor]: 0x4a6b35,
};

/** Multiplies each color channel by a factor (below 1 darkens, above 1 lightens). */
export function shade(color: number, factor: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * factor));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * factor));
  const b = Math.min(255, Math.round((color & 0xff) * factor));
  return (r << 16) | (g << 8) | b;
}
