// Pathfinding: A* over the grid (8 directions, no cutting corners), then
// string-pulling smoothing so units walk straight lines at any angle.
// This gives the same any-angle result as Theta* at a lower cost, because
// line-of-sight checks only run on the final path instead of during the search.
//
// Searches are limited by a node budget (not a clock), so results are
// identical every time the same match is replayed.

import type { PassGrid } from './grid';

const SQRT2 = Math.SQRT2;

/** 8 neighbor offsets: 4 straight, then 4 diagonal. */
const NEIGHBORS: ReadonlyArray<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, SQRT2],
  [-1, 1, SQRT2],
  [1, -1, SQRT2],
  [-1, -1, SQRT2],
];

export interface PathResult {
  /** Points to walk through, flattened [x0, y0, x1, y1, ...], not including the start. */
  waypoints: number[];
  /**
   * False if the search ran out of budget before reaching the goal; the path
   * then ends as close as it got. A goal that is simply unreachable is moved
   * to the nearest reachable tile and still counts as complete.
   */
  complete: boolean;
  /** Nodes expanded, for budgeting. */
  expanded: number;
}

export class Pathfinder {
  private readonly g: Float64Array;
  private readonly f: Float64Array;
  private readonly parent: Int32Array;
  private readonly openStamp: Uint32Array;
  private readonly closedStamp: Uint32Array;
  private heap: Int32Array;
  private heapSize = 0;
  private stamp = 0;

  constructor(private readonly grid: PassGrid) {
    const cells = grid.size * grid.size;
    this.g = new Float64Array(cells);
    this.f = new Float64Array(cells);
    this.parent = new Int32Array(cells);
    this.openStamp = new Uint32Array(cells);
    this.closedStamp = new Uint32Array(cells);
    this.heap = new Int32Array(1024);
  }

  /**
   * Path for a unit of the given radius from (sx, sy) to (gx, gy), in tiles.
   * If the goal is inside a blocked cell, the path ends at the nearest open cell.
   */
  find(sx: number, sy: number, gx: number, gy: number, radius: number, maxExpanded: number): PathResult {
    const grid = this.grid;
    const size = grid.size;

    const start = grid.nearestOpen(Math.floor(sx), Math.floor(sy), 4);
    let goal = grid.nearestOpen(Math.floor(gx), Math.floor(gy));
    if (!start || !goal) return { waypoints: [], complete: false, expanded: 0 };

    // A goal in an area this unit can't reach (an island, an enclosed grove)
    // is moved to the closest reachable tile, so the search never has to
    // explore the whole map to find out it can't get there.
    const startRegion = grid.region(start[0], start[1]);
    if (grid.region(goal[0], goal[1]) !== startRegion) {
      goal = grid.nearestInRegion(goal[0], goal[1], startRegion);
      if (!goal) return { waypoints: [], complete: false, expanded: 0 };
    }

    let goalX = gx;
    let goalY = gy;
    if (goal[0] !== Math.floor(gx) || goal[1] !== Math.floor(gy)) {
      goalX = goal[0] + 0.5;
      goalY = goal[1] + 0.5;
    }

    const startIndex = start[1] * size + start[0];
    let goalIndex = goal[1] * size + goal[0];
    if (startIndex === goalIndex) {
      return { waypoints: [goalX, goalY], complete: true, expanded: 0 };
    }

    // New search: bump the stamp instead of clearing the arrays.
    this.stamp++;
    if (this.stamp === 0xffffffff) {
      this.openStamp.fill(0);
      this.closedStamp.fill(0);
      this.stamp = 1;
    }
    const stamp = this.stamp;
    this.heapSize = 0;

    const heuristic = (index: number): number => {
      const dx = Math.abs((index % size) - goal![0]);
      const dy = Math.abs(Math.floor(index / size) - goal![1]);
      return dx + dy + (SQRT2 - 2) * Math.min(dx, dy);
    };

    this.g[startIndex] = 0;
    this.f[startIndex] = heuristic(startIndex);
    this.parent[startIndex] = -1;
    this.openStamp[startIndex] = stamp;
    this.push(startIndex);

    let bestIndex = startIndex;
    let bestH = this.f[startIndex] as number;
    let expanded = 0;
    let found = false;

    while (this.heapSize > 0) {
      const current = this.pop();
      if (this.closedStamp[current] === stamp) continue;
      this.closedStamp[current] = stamp;
      expanded++;

      if (current === goalIndex) {
        found = true;
        break;
      }
      const h = (this.f[current] as number) - (this.g[current] as number);
      if (h < bestH) {
        bestH = h;
        bestIndex = current;
      }
      if (expanded >= maxExpanded) break;

      const cx = current % size;
      const cy = Math.floor(current / size);
      const currentG = this.g[current] as number;

      for (const [dx, dy, cost] of NEIGHBORS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (grid.isBlocked(nx, ny)) continue;
        // No cutting corners: a diagonal step needs both straight neighbors open.
        if (dx !== 0 && dy !== 0 && (grid.isBlocked(cx + dx, cy) || grid.isBlocked(cx, cy + dy))) continue;
        const next = ny * size + nx;
        if (this.closedStamp[next] === stamp) continue;
        const nextG = currentG + cost;
        if (this.openStamp[next] === stamp && nextG >= (this.g[next] as number)) continue;
        this.openStamp[next] = stamp;
        this.g[next] = nextG;
        this.f[next] = nextG + heuristic(next);
        this.parent[next] = current;
        this.push(next);
      }
    }

    if (!found) {
      goalIndex = bestIndex;
      goal = [bestIndex % size, Math.floor(bestIndex / size)];
      goalX = goal[0] + 0.5;
      goalY = goal[1] + 0.5;
    }

    // Walk back from the goal to build the list of cell centers.
    const cells: number[] = [];
    for (let index = goalIndex; index !== -1 && index !== startIndex; index = this.parent[index] as number) {
      cells.push(index);
    }
    cells.reverse();

    const points: number[] = [sx, sy];
    for (let i = 0; i < cells.length - 1; i++) {
      const index = cells[i] as number;
      points.push((index % size) + 0.5, Math.floor(index / size) + 0.5);
    }
    points.push(goalX, goalY);

    return { waypoints: this.smooth(points, radius), complete: found, expanded };
  }

  /** String pulling: skips every point that can be reached in a straight line. Drops the start point. */
  private smooth(points: number[], radius: number): number[] {
    const count = points.length / 2;
    const result: number[] = [];
    let anchor = 0;
    while (anchor < count - 1) {
      let next = anchor + 1;
      const ax = points[anchor * 2] as number;
      const ay = points[anchor * 2 + 1] as number;
      while (
        next + 1 < count &&
        this.grid.hasClearance(ax, ay, points[(next + 1) * 2] as number, points[(next + 1) * 2 + 1] as number, radius)
      ) {
        next++;
      }
      result.push(points[next * 2] as number, points[next * 2 + 1] as number);
      anchor = next;
    }
    return result;
  }

  // Binary min-heap on f, ties broken toward larger g (nearer the goal) for straighter searches.

  private less(a: number, b: number): boolean {
    const fa = this.f[a] as number;
    const fb = this.f[b] as number;
    if (fa !== fb) return fa < fb;
    return (this.g[a] as number) > (this.g[b] as number);
  }

  private push(index: number): void {
    if (this.heapSize === this.heap.length) {
      const bigger = new Int32Array(this.heap.length * 2);
      bigger.set(this.heap);
      this.heap = bigger;
    }
    const heap = this.heap;
    let i = this.heapSize++;
    heap[i] = index;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(heap[i] as number, heap[parent] as number)) break;
      const swap = heap[i] as number;
      heap[i] = heap[parent] as number;
      heap[parent] = swap;
      i = parent;
    }
  }

  private pop(): number {
    const heap = this.heap;
    const top = heap[0] as number;
    const last = heap[--this.heapSize] as number;
    if (this.heapSize > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < this.heapSize && this.less(heap[left] as number, heap[smallest] as number)) smallest = left;
        if (right < this.heapSize && this.less(heap[right] as number, heap[smallest] as number)) smallest = right;
        if (smallest === i) break;
        const swap = heap[i] as number;
        heap[i] = heap[smallest] as number;
        heap[smallest] = swap;
        i = smallest;
      }
    }
    return top;
  }
}
