// Bucket grid for "which units are near this point" queries. Rebuilt every
// tick (cheap) with one-tile buckets stored as linked lists in typed arrays.

import type { Unit } from './world';

export class SpatialHash {
  private readonly head: Int32Array;
  private next = new Int32Array(256);
  private units: Unit[] = [];

  constructor(private readonly size: number) {
    this.head = new Int32Array(size * size).fill(-1);
  }

  rebuild(units: Unit[]): void {
    this.head.fill(-1);
    if (this.next.length < units.length) this.next = new Int32Array(units.length * 2);
    this.units = units;
    for (let i = 0; i < units.length; i++) {
      const unit = units[i] as Unit;
      const cell = this.cellOf(unit.x, unit.y);
      this.next[i] = this.head[cell] as number;
      this.head[cell] = i;
    }
  }

  /** Calls visit for every unit in the buckets within `range` tiles of (x, y). */
  forEachNear(x: number, y: number, range: number, visit: (unit: Unit) => void): void {
    const minX = Math.max(0, Math.floor(x - range));
    const maxX = Math.min(this.size - 1, Math.floor(x + range));
    const minY = Math.max(0, Math.floor(y - range));
    const maxY = Math.min(this.size - 1, Math.floor(y + range));
    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        for (let i = this.head[cy * this.size + cx] as number; i !== -1; i = this.next[i] as number) {
          visit(this.units[i] as Unit);
        }
      }
    }
  }

  private cellOf(x: number, y: number): number {
    const cx = Math.min(this.size - 1, Math.max(0, Math.floor(x)));
    const cy = Math.min(this.size - 1, Math.max(0, Math.floor(y)));
    return cy * this.size + cx;
  }
}
