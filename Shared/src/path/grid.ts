// Passability grid: one cell per tile. A cell is blocked by deep water,
// trees, stone, berry bushes and buildings.

import type { GameMap } from '../map/types';
import { Terrain } from '../map/types';
import { HEARTH } from '../data/buildings/index';

/** How far apart the clearance check samples a straight line, in tiles. */
const CLEARANCE_STEP = 0.2;

export class PassGrid {
  readonly blocked: Uint8Array;
  /** Connected-area label per cell (-1 for blocked). Two cells with the same label can reach each other. */
  private readonly regionLabels: Int32Array;
  private regionsDirty = true;

  constructor(readonly size: number) {
    this.blocked = new Uint8Array(size * size);
    this.regionLabels = new Int32Array(size * size);
  }

  static fromMap(map: GameMap): PassGrid {
    const grid = new PassGrid(map.size);
    for (let i = 0; i < map.tiles.length; i++) {
      if (map.tiles[i] === Terrain.DeepWater) grid.blocked[i] = 1;
    }
    for (const object of map.objects) {
      if (object.kind !== 'deer') grid.setBlocked(object.x, object.y, true);
    }
    const half = Math.floor(HEARTH.size / 2);
    for (const start of map.starts) {
      for (let y = start.y - half; y <= start.y + half; y++) {
        for (let x = start.x - half; x <= start.x + half; x++) grid.setBlocked(x, y, true);
      }
    }
    return grid;
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.size && y < this.size;
  }

  setBlocked(x: number, y: number, blocked: boolean): void {
    if (!this.inBounds(x, y)) return;
    const index = y * this.size + x;
    const value = blocked ? 1 : 0;
    if (this.blocked[index] !== value) {
      this.blocked[index] = value;
      this.regionsDirty = true;
    }
  }

  /** Connected-area label of a cell, or -1 if blocked or off the map. */
  region(x: number, y: number): number {
    if (!this.inBounds(x, y)) return -1;
    if (this.regionsDirty) this.computeRegions();
    return this.regionLabels[y * this.size + x] as number;
  }

  /** Open cell closest to (x, y) that is in the given region. */
  nearestInRegion(x: number, y: number, region: number): [number, number] | null {
    if (this.regionsDirty) this.computeRegions();
    let best: [number, number] | null = null;
    let bestDistance = Infinity;
    const size = this.size;
    for (let cy = 0; cy < size; cy++) {
      for (let cx = 0; cx < size; cx++) {
        if (this.regionLabels[cy * size + cx] !== region) continue;
        const distance = (cx - x) * (cx - x) + (cy - y) * (cy - y);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = [cx, cy];
        }
      }
    }
    return best;
  }

  /** Flood fill: labels every group of connected open cells (straight steps, matching the no-corner-cutting rule). */
  private computeRegions(): void {
    const size = this.size;
    const labels = this.regionLabels;
    const blocked = this.blocked;
    labels.fill(-1);
    const queue = new Int32Array(size * size);
    let nextLabel = 0;
    for (let start = 0; start < labels.length; start++) {
      if (blocked[start] === 1 || labels[start] !== -1) continue;
      const label = nextLabel++;
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      labels[start] = label;
      while (head < tail) {
        const index = queue[head++] as number;
        const x = index % size;
        const y = (index - x) / size;
        const neighbors = [
          x > 0 ? index - 1 : -1,
          x < size - 1 ? index + 1 : -1,
          y > 0 ? index - size : -1,
          y < size - 1 ? index + size : -1,
        ];
        for (const neighbor of neighbors) {
          if (neighbor === -1 || blocked[neighbor] === 1 || labels[neighbor] !== -1) continue;
          labels[neighbor] = label;
          queue[tail++] = neighbor;
        }
      }
    }
    this.regionsDirty = false;
  }

  /** Cell (x, y) is blocked. Everything outside the map counts as blocked. */
  isBlocked(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return true;
    return this.blocked[y * this.size + x] === 1;
  }

  /** The cell containing world point (x, y) is blocked. */
  isBlockedAt(x: number, y: number): boolean {
    return this.isBlocked(Math.floor(x), Math.floor(y));
  }

  /**
   * Nearest open cell to (x, y), searching rings outward up to maxRadius.
   * Ties are broken by scan order, so the result is deterministic.
   */
  nearestOpen(x: number, y: number, maxRadius = 16): [number, number] | null {
    if (!this.isBlocked(x, y)) return [x, y];
    for (let r = 1; r <= maxRadius; r++) {
      let best: [number, number] | null = null;
      let bestDistance = Infinity;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const cx = x + dx;
          const cy = y + dy;
          if (this.isBlocked(cx, cy)) continue;
          const distance = dx * dx + dy * dy;
          if (distance < bestDistance) {
            bestDistance = distance;
            best = [cx, cy];
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /**
   * True if a circle of the given radius can slide in a straight line from
   * (x0, y0) to (x1, y1) without touching a blocked cell.
   */
  hasClearance(x0: number, y0: number, x1: number, y1: number, radius: number): boolean {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const length = Math.sqrt(dx * dx + dy * dy);
    const steps = Math.max(1, Math.ceil(length / CLEARANCE_STEP));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x0 + dx * t;
      const y = y0 + dy * t;
      if (
        this.isBlockedAt(x - radius, y - radius) ||
        this.isBlockedAt(x + radius, y - radius) ||
        this.isBlockedAt(x - radius, y + radius) ||
        this.isBlockedAt(x + radius, y + radius)
      ) {
        return false;
      }
    }
    return true;
  }
}
