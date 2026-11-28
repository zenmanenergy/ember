// Picking a spot for an ability (Lightning): a circle the size of the area
// follows the mouse.
//   Left click         use it there
//   Right click / Esc  cancel
// While targeting, clicks don't reach the selection input.

import { sceneToWorld } from '../render/iso';
import type { Camera } from '../render/camera';

export interface TargetHandlers {
  preview(x: number, y: number, radius: number): void;
  hide(): void;
}

export class TargetInput {
  private radius = 0;
  private onPick: ((x: number, y: number) => void) | null = null;
  private mouse: { x: number; y: number } | null = null;
  private readonly abort = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: Camera,
    private readonly handlers: TargetHandlers,
  ) {
    const options = { signal: this.abort.signal };
    canvas.addEventListener(
      'mousedown',
      (event) => {
        if (!this.onPick) return;
        event.stopImmediatePropagation();
        if (event.button === 0) {
          const point = this.worldAt(this.local(event));
          const pick = this.onPick;
          this.cancel();
          pick(point.x, point.y);
        } else if (event.button === 2) {
          this.cancel();
        }
      },
      options,
    );
    window.addEventListener(
      'keydown',
      (event) => {
        if (this.onPick && event.code === 'Escape') {
          event.stopImmediatePropagation();
          this.cancel();
        }
      },
      options,
    );
    window.addEventListener('mousemove', (event) => (this.mouse = this.local(event)), options);
  }

  get active(): boolean {
    return this.onPick !== null;
  }

  start(radius: number, onPick: (x: number, y: number) => void): void {
    this.radius = radius;
    this.onPick = onPick;
  }

  cancel(): void {
    this.onPick = null;
    this.handlers.hide();
  }

  update(): void {
    if (!this.onPick || !this.mouse) return;
    const point = this.worldAt(this.mouse);
    this.handlers.preview(point.x, point.y, this.radius);
  }

  destroy(): void {
    this.abort.abort();
  }

  private worldAt(point: { x: number; y: number }): { x: number; y: number } {
    const scene = this.camera.screenToScene(point.x, point.y);
    return sceneToWorld(scene.x, scene.y);
  }

  private local(event: MouseEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
}
