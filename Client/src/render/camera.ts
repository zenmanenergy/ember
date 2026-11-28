// Camera: which part of the scene is on screen, and how zoomed in.

import type { Container } from 'pixi.js';
import { TILE_HEIGHT, TILE_WIDTH } from './iso';
import type { Point } from './iso';

export const MIN_ZOOM = 0.35;
export const MAX_ZOOM = 2.5;

export interface ViewRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export class Camera {
  /** Scene point at the center of the screen. */
  x = 0;
  y = 0;
  zoom = 1;
  viewWidth = 1;
  viewHeight = 1;

  constructor(private readonly mapSize: number) {}

  setViewSize(width: number, height: number): void {
    this.viewWidth = Math.max(1, width);
    this.viewHeight = Math.max(1, height);
  }

  centerOn(scene: Point): void {
    this.x = scene.x;
    this.y = scene.y;
    this.clamp();
  }

  /** Moves the view by a distance in screen pixels. */
  pan(dx: number, dy: number): void {
    this.x += dx / this.zoom;
    this.y += dy / this.zoom;
    this.clamp();
  }

  /** Zooms while keeping the scene point under the cursor in place. */
  zoomAt(factor: number, screenX: number, screenY: number): void {
    const before = this.screenToScene(screenX, screenY);
    this.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.zoom * factor));
    const after = this.screenToScene(screenX, screenY);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.clamp();
  }

  screenToScene(screenX: number, screenY: number): Point {
    return {
      x: this.x + (screenX - this.viewWidth / 2) / this.zoom,
      y: this.y + (screenY - this.viewHeight / 2) / this.zoom,
    };
  }

  sceneToScreen(sceneX: number, sceneY: number): Point {
    return {
      x: (sceneX - this.x) * this.zoom + this.viewWidth / 2,
      y: (sceneY - this.y) * this.zoom + this.viewHeight / 2,
    };
  }

  /** Visible part of the scene, with a margin so things don't pop in at the edges. */
  visibleRect(margin = 128): ViewRect {
    const halfW = this.viewWidth / 2 / this.zoom;
    const halfH = this.viewHeight / 2 / this.zoom;
    return {
      left: this.x - halfW - margin,
      right: this.x + halfW + margin,
      top: this.y - halfH - margin,
      bottom: this.y + halfH + margin,
    };
  }

  /** Positions the world container so the camera's view is on screen. */
  apply(world: Container): void {
    world.scale.set(this.zoom);
    world.position.set(
      Math.round(this.viewWidth / 2 - this.x * this.zoom),
      Math.round(this.viewHeight / 2 - this.y * this.zoom),
    );
  }

  /** Keeps the camera center inside the map's diamond-shaped bounding box. */
  private clamp(): void {
    const halfWidth = (this.mapSize * TILE_WIDTH) / 2;
    const height = this.mapSize * TILE_HEIGHT;
    this.x = Math.min(halfWidth, Math.max(-halfWidth, this.x));
    this.y = Math.min(height, Math.max(0, this.y));
  }
}
