// Fog of war, drawn over everything else on the map.
//   never seen   black
//   seen before  dimmed (terrain stays visible, units there are not)
//   in sight     clear
//
// The fog is one pixel per tile in a small canvas, stretched over the map as
// a single sprite. Rotating it 45 degrees and squashing it to half height
// turns the square grid into the isometric diamond, and smoothing between
// pixels gives soft edges for free.
//
// This is only the picture. The server decides which enemy units you are
// sent, so turning the fog off (F3) shows terrain but never hidden units.

import { Container, Sprite, Texture } from 'pixi.js';
import { buildingType, stampVisibility, unitType } from '@ember/shared';
import type { BuildingSnapshot } from '@ember/shared';
import type { UnitView } from '../net/snapshot-store';
import { TILE_WIDTH } from './iso';

const REFRESH_MS = 100;
const EXPLORED_ALPHA = 0.45;

export class FogLayer {
  readonly container = new Container();
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly image: ImageData;
  private readonly texture: Texture;
  /** 1 where a tile is in sight right now. */
  readonly visible: Uint8Array;
  /** 1 where you've ever seen the tile (buildings may only be placed there). */
  readonly explored: Uint8Array;
  private sinceRefresh = REFRESH_MS;

  constructor(
    private readonly mapSize: number,
    private readonly myId: number,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = mapSize;
    this.canvas.height = mapSize;
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is not available.');
    this.context = context;
    this.image = context.createImageData(mapSize, mapSize);
    this.visible = new Uint8Array(mapSize * mapSize);
    this.explored = new Uint8Array(mapSize * mapSize);

    this.texture = Texture.from(this.canvas);
    const sprite = new Sprite(this.texture);
    sprite.rotation = Math.PI / 4;
    // One texture pixel per tile: the tile's diagonal is TILE_WIDTH before squashing.
    sprite.scale.set(TILE_WIDTH / Math.SQRT2);
    this.container.addChild(sprite);
    this.container.scale.set(1, 0.5);
  }

  get enabled(): boolean {
    return this.container.visible;
  }

  set enabled(enabled: boolean) {
    this.container.visible = enabled;
  }

  /** Recomputes the fog a few times per second from your units and buildings. */
  update(units: Map<number, UnitView>, buildings: Map<number, BuildingSnapshot>, deltaMs: number): void {
    this.sinceRefresh += deltaMs;
    if (this.sinceRefresh < REFRESH_MS) return;
    this.sinceRefresh = 0;

    const size = this.mapSize;
    const visible = this.visible;
    visible.fill(0);
    for (const building of buildings.values()) {
      if (building.owner !== this.myId) continue;
      const type = buildingType(building.kind);
      const half = Math.floor(type.size / 2);
      stampVisibility(visible, size, building.x + half, building.y + half, type.sight);
    }
    for (const unit of units.values()) {
      if (unit.owner !== this.myId) continue;
      stampVisibility(visible, size, Math.floor(unit.x), Math.floor(unit.y), unitType(unit.kind).sight);
    }

    const data = this.image.data;
    const explored = this.explored;
    for (let i = 0; i < visible.length; i++) {
      let alpha = 255;
      if (visible[i]) {
        explored[i] = 1;
        alpha = 0;
      } else if (explored[i]) {
        alpha = Math.round(EXPLORED_ALPHA * 255);
      }
      // Black with the fog's alpha (RGB stays 0).
      data[i * 4 + 3] = alpha;
    }
    this.context.putImageData(this.image, 0, 0);
    this.texture.source.update();
  }

  destroy(): void {
    this.texture.destroy(true);
  }
}
