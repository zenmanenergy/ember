// Ground overlays for the F1 debug view: the grid and the tile under the mouse.

import { Container, Graphics } from 'pixi.js';
import { diamond, worldToScene } from './iso';

export class OverlayLayer {
  readonly container = new Container();
  private readonly hover = new Graphics();
  private readonly grid = new Graphics();
  private hoverTile: { x: number; y: number } | null = null;

  constructor(private readonly mapSize: number) {
    this.drawGrid();
    this.grid.visible = false;
    this.container.addChild(this.grid, this.hover);
  }

  get gridVisible(): boolean {
    return this.grid.visible;
  }

  set gridVisible(visible: boolean) {
    this.grid.visible = visible;
  }

  /** Highlights a tile, or clears the highlight when the tile is null or off the map. */
  setHover(tile: { x: number; y: number } | null): void {
    const onMap =
      tile !== null && tile.x >= 0 && tile.y >= 0 && tile.x < this.mapSize && tile.y < this.mapSize;
    const next = onMap ? tile : null;
    if (next?.x === this.hoverTile?.x && next?.y === this.hoverTile?.y) return;
    this.hoverTile = next;
    this.hover.clear();
    if (next) {
      this.hover
        .poly(diamond(next.x, next.y))
        .fill({ color: 0xffffff, alpha: 0.12 })
        .stroke({ width: 1.5, color: 0xffffff, alpha: 0.7 });
    }
  }

  private drawGrid(): void {
    const n = this.mapSize;
    for (let i = 0; i <= n; i++) {
      const a = worldToScene(i, 0);
      const b = worldToScene(i, n);
      const c = worldToScene(0, i);
      const d = worldToScene(n, i);
      this.grid.moveTo(a.x, a.y).lineTo(b.x, b.y).moveTo(c.x, c.y).lineTo(d.x, d.y);
    }
    this.grid.stroke({ width: 1, color: 0x000000, alpha: 0.25 });
  }
}
