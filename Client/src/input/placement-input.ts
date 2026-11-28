// Placing a new building: a preview follows the mouse, snapped to tiles.
//   Left click         place it (hold Shift to place several)
//   Right click / Esc  cancel
// Walls: press on the first tile and drag to the last, then let go; the
// line in between is previewed tile by tile.
// While placing, clicks don't reach the selection input.

import { wallLine } from '@ember/shared';
import { sceneToWorld } from '../render/iso';
import type { Camera } from '../render/camera';

export interface PlacementHandlers {
  /** Can the building go here? (preview color only; the server decides) */
  check(kind: number, x: number, y: number): boolean;
  place(kind: number, x: number, y: number): void;
  placeWall(kind: number, x1: number, y1: number, x2: number, y2: number): void;
  preview(kind: number, x: number, y: number, valid: boolean): void;
  previewWall(tiles: Array<{ x: number; y: number; valid: boolean }>): void;
  hide(): void;
}

export class PlacementInput {
  private kind: number | null = null;
  private size = 1;
  private wall = false;
  /** Walls: the tile where the drag started. */
  private wallStart: { x: number; y: number } | null = null;
  private mouse: { x: number; y: number } | null = null;
  private readonly abort = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: Camera,
    private readonly handlers: PlacementHandlers,
  ) {
    const options = { signal: this.abort.signal };
    // Registered before the selection input, so these run first and can swallow the event.
    canvas.addEventListener(
      'mousedown',
      (event) => {
        if (this.kind === null) return;
        event.stopImmediatePropagation();
        if (event.button === 2) {
          this.cancel();
          return;
        }
        if (event.button !== 0) return;
        const spot = this.spotAt(this.local(event));
        if (this.wall) {
          this.wallStart = spot;
          return;
        }
        if (this.handlers.check(this.kind, spot.x, spot.y)) {
          this.handlers.place(this.kind, spot.x, spot.y);
          if (!event.shiftKey) this.cancel();
        }
      },
      options,
    );
    window.addEventListener(
      'mouseup',
      (event) => {
        if (this.kind === null || !this.wall || !this.wallStart || event.button !== 0) return;
        const end = this.spotAt(this.local(event));
        this.handlers.placeWall(this.kind, this.wallStart.x, this.wallStart.y, end.x, end.y);
        this.wallStart = null;
        if (!event.shiftKey) this.cancel();
      },
      options,
    );
    window.addEventListener(
      'keydown',
      (event) => {
        if (this.kind !== null && event.code === 'Escape') {
          event.stopImmediatePropagation();
          this.cancel();
        }
      },
      options,
    );
    window.addEventListener('mousemove', (event) => (this.mouse = this.local(event)), options);
  }

  get active(): boolean {
    return this.kind !== null;
  }

  start(kind: number, size: number, wall = false): void {
    this.kind = kind;
    this.size = size;
    this.wall = wall;
    this.wallStart = null;
  }

  cancel(): void {
    this.kind = null;
    this.wallStart = null;
    this.handlers.hide();
  }

  /** Moves the preview with the mouse; call once per frame. */
  update(): void {
    if (this.kind === null || !this.mouse) return;
    const spot = this.spotAt(this.mouse);
    if (this.wall) {
      const start = this.wallStart ?? spot;
      const kind = this.kind;
      this.handlers.previewWall(
        wallLine(start.x, start.y, spot.x, spot.y).map(([x, y]) => ({ x, y, valid: this.handlers.check(kind, x, y) })),
      );
      return;
    }
    this.handlers.preview(this.kind, spot.x, spot.y, this.handlers.check(this.kind, spot.x, spot.y));
  }

  destroy(): void {
    this.abort.abort();
  }

  /** Top-left tile for a footprint centered on the mouse. */
  private spotAt(point: { x: number; y: number }): { x: number; y: number } {
    const scene = this.camera.screenToScene(point.x, point.y);
    const world = sceneToWorld(scene.x, scene.y);
    return { x: Math.floor(world.x - this.size / 2 + 0.5), y: Math.floor(world.y - this.size / 2 + 0.5) };
  }

  private local(event: MouseEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
}
