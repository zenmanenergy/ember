// Feedback for orders: the marker where you right-clicked, and (F2) the
// paths your selected units are following.

import { Container, Graphics } from 'pixi.js';
import { worldToScene } from './iso';

const MARKER_MS = 600;

export class OrderLayer {
  readonly container = new Container();
  private readonly marker = new Graphics();
  private readonly paths = new Graphics();
  /** Ability targeting circle. */
  private readonly target = new Graphics();
  private markerAge = MARKER_MS;
  private markerColor = 0x7dff7d;
  pathsVisible = false;

  constructor() {
    this.container.addChild(this.paths, this.marker, this.target);
    this.target.visible = false;
  }

  /** Circle showing where an ability will land (radius in tiles). */
  showTarget(x: number, y: number, radius: number): void {
    const scene = worldToScene(x, y);
    this.target.clear();
    // A tile is 64 × 32 on screen, so a circle of r tiles is an ellipse of r × 45 by r × 22.6.
    this.target
      .ellipse(0, 0, radius * 45.25, radius * 22.6)
      .fill({ color: 0x8ab8ff, alpha: 0.18 })
      .stroke({ width: 2, color: 0xbfe0ff, alpha: 0.9 });
    this.target.position.set(scene.x, scene.y);
    this.target.visible = true;
  }

  hideTarget(): void {
    this.target.visible = false;
  }

  showMoveMarker(x: number, y: number): void {
    this.showMarker(x, y, 0x7dff7d);
  }

  /** Red marker on whatever you ordered an attack on. */
  showAttackMarker(x: number, y: number): void {
    this.showMarker(x, y, 0xff4a3a);
  }

  private showMarker(x: number, y: number, color: number): void {
    this.markerColor = color;
    const scene = worldToScene(x, y);
    this.marker.position.set(scene.x, scene.y);
    this.markerAge = 0;
  }

  update(deltaMs: number, paths: Array<{ x: number; y: number; points: number[] }>): void {
    this.markerAge += deltaMs;
    this.marker.clear();
    if (this.markerAge < MARKER_MS) {
      const t = this.markerAge / MARKER_MS;
      const r = 16 * (1 - t) + 4;
      this.marker.ellipse(0, 0, r, r / 2).stroke({ width: 2, color: this.markerColor, alpha: 1 - t });
    }

    this.paths.clear();
    if (!this.pathsVisible) return;
    for (const path of paths) {
      if (path.points.length < 2) continue;
      const start = worldToScene(path.x, path.y);
      this.paths.moveTo(start.x, start.y);
      for (let i = 0; i + 1 < path.points.length; i += 2) {
        const point = worldToScene(path.points[i] as number, path.points[i + 1] as number);
        this.paths.lineTo(point.x, point.y);
      }
      this.paths.stroke({ width: 1.5, color: 0xffe066, alpha: 0.8 });
    }
  }
}
