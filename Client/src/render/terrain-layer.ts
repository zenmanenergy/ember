// Ground tiles, drawn once in 16 × 16 tile chunks. Chunks outside the
// camera view are hidden so the GPU only draws what's on screen.
// Terrain with packed art (tools/atlas) uses its tile sprites, picking one
// of the variations per tile so large areas don't look tiled; terrain
// without art is drawn as flat colored diamonds.

import { Container, Graphics, Sprite } from 'pixi.js';
import { Terrain, hash2 } from '@ember/shared';
import type { GameMap } from '@ember/shared';
import { TERRAIN_COLORS, shade } from '../assets/placeholder-colors';
import { diamond, tileCenter, worldToScene } from './iso';
import type { ViewRect } from './camera';
import type { Art } from '../assets/art';

/** Art ids for each terrain (as named in the sprite spec). */
export const TERRAIN_ART: Record<Terrain, string> = {
  [Terrain.Grass]: 'grass',
  [Terrain.Dirt]: 'dirt',
  [Terrain.Sand]: 'sand',
  [Terrain.ShallowWater]: 'shallow_water',
  [Terrain.DeepWater]: 'deep_water',
  [Terrain.Rocky]: 'rocky',
  [Terrain.ForestFloor]: 'forest_floor',
};

const CHUNK_SIZE = 16;

interface Chunk {
  graphics: Container;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export class TerrainLayer {
  readonly container = new Container();
  private readonly chunks: Chunk[] = [];

  constructor(map: GameMap, art: Art) {
    const { size, tiles, settings } = map;
    for (let cy = 0; cy < size; cy += CHUNK_SIZE) {
      for (let cx = 0; cx < size; cx += CHUNK_SIZE) {
        const x1 = Math.min(size, cx + CHUNK_SIZE);
        const y1 = Math.min(size, cy + CHUNK_SIZE);
        const graphics = new Container();
        const flat = new Graphics();
        graphics.addChild(flat);

        for (let y = cy; y < y1; y++) {
          for (let x = cx; x < x1; x++) {
            const terrain = tiles[y * size + x] as Terrain;
            const roll = hash2(x, y, settings.seed);
            const texture = art.terrain(TERRAIN_ART[terrain], Math.floor(roll * 1000));
            if (texture) {
              const sprite = new Sprite(texture);
              sprite.anchor.set(0.5, 0.5);
              const center = tileCenter(x, y);
              sprite.position.set(center.x, center.y);
              graphics.addChild(sprite);
            } else {
              // Slight per-tile brightness variation so large areas don't look flat.
              flat.poly(diamond(x, y)).fill(shade(TERRAIN_COLORS[terrain], 0.94 + roll * 0.12));
            }
          }
        }

        this.container.addChild(graphics);
        this.chunks.push({
          graphics,
          left: worldToScene(cx, y1).x,
          right: worldToScene(x1, cy).x,
          top: worldToScene(cx, cy).y,
          bottom: worldToScene(x1, y1).y,
        });
      }
    }
  }

  cull(view: ViewRect): void {
    for (const chunk of this.chunks) {
      chunk.graphics.visible =
        chunk.right >= view.left &&
        chunk.left <= view.right &&
        chunk.bottom >= view.top &&
        chunk.top <= view.bottom;
    }
  }
}
