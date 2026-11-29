// Camera controls:
//   mouse at screen edge pan (best in full screen, where the mouse can't slide off the window)
//   arrow keys           pan
//   middle mouse drag    pan
//   mouse wheel          zoom toward the cursor
//   [ and ]              zoom out and in (as in Empire Earth)
// Jumping around (Space, H, Tab...) is in game-keys.ts.

import { isFullScreen } from './full-screen';
import type { Camera } from '../render/camera';

const KEY_PAN_SPEED = 900; // screen pixels per second
const EDGE_PAN_SPEED = 900;
/**
 * How close to the window edge (pixels) the mouse starts panning. In full
 * screen the mouse stops at the very edge, so a thin strip is enough and
 * keeps buttons near the edge clickable; in a window it slides off easily,
 * so the strip is wider.
 */
const EDGE_MARGIN_WINDOW = 12;
const EDGE_MARGIN_FULL_SCREEN = 4;
/** Zoom per press of [ or ]. */
const KEY_ZOOM_STEP = 1.25;
const WHEEL_ZOOM_STEP = 0.0015;

const PAN_KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

export class CameraInput {
  /** Mouse position in canvas pixels, or null when outside the window. */
  mouse: { x: number; y: number } | null = null;
  /** Whether the mouse is over the game itself, not a HUD panel on top of it. */
  mouseOnMap = false;

  /** Set whenever the player moves the camera by hand (so following a unit stops). */
  movedByHand = false;

  private readonly keysDown = new Set<string>();
  private dragging = false;
  private readonly abort = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: Camera,
  ) {
    const options = { signal: this.abort.signal };

    window.addEventListener(
      'keydown',
      (event) => {
        if (isTyping(event)) return;
        if (event.code in PAN_KEYS) {
          this.keysDown.add(event.code);
          event.preventDefault();
        }
        if ((event.code === 'BracketLeft' || event.code === 'BracketRight') && !event.ctrlKey && !event.altKey) {
          const factor = event.code === 'BracketRight' ? KEY_ZOOM_STEP : 1 / KEY_ZOOM_STEP;
          this.camera.zoomAt(factor, this.canvas.clientWidth / 2, this.canvas.clientHeight / 2);
          event.preventDefault();
        }
      },
      options,
    );
    window.addEventListener('keyup', (event) => this.keysDown.delete(event.code), options);
    window.addEventListener('blur', () => {
      this.keysDown.clear();
      this.dragging = false;
      this.mouse = null;
    }, options);

    canvas.addEventListener(
      'mousedown',
      (event) => {
        if (event.button === 1) {
          this.dragging = true;
          event.preventDefault(); // Stops the browser's middle-click autoscroll.
        }
      },
      options,
    );
    window.addEventListener(
      'mouseup',
      (event) => {
        if (event.button === 1) this.dragging = false;
      },
      options,
    );
    window.addEventListener(
      'mousemove',
      (event) => {
        const rect = canvas.getBoundingClientRect();
        this.mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top };
        this.mouseOnMap = event.target === canvas;
        if (this.dragging) {
          this.camera.pan(-event.movementX, -event.movementY);
          this.movedByHand = true;
        }
      },
      options,
    );
    document.addEventListener('mouseleave', () => (this.mouse = null), options);
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const factor = Math.exp(-event.deltaY * WHEEL_ZOOM_STEP);
        this.camera.zoomAt(factor, event.clientX - rect.left, event.clientY - rect.top);
      },
      { passive: false, signal: this.abort.signal },
    );
    canvas.addEventListener('contextmenu', (event) => event.preventDefault(), options);
  }

  /** Called every frame with the frame time in seconds. */
  update(dt: number): void {
    let dx = 0;
    let dy = 0;
    for (const code of this.keysDown) {
      const direction = PAN_KEYS[code];
      if (direction) {
        dx += direction[0];
        dy += direction[1];
      }
    }
    if (dx !== 0 || dy !== 0) {
      this.camera.pan(dx * KEY_PAN_SPEED * dt, dy * KEY_PAN_SPEED * dt);
      this.movedByHand = true;
    }

    if (this.mouse && !this.dragging && document.hasFocus()) {
      const { x, y } = this.mouse;
      const width = this.canvas.clientWidth;
      const height = this.canvas.clientHeight;
      const margin = isFullScreen() ? EDGE_MARGIN_FULL_SCREEN : EDGE_MARGIN_WINDOW;
      let ex = 0;
      let ey = 0;
      if (x < margin) ex = -1;
      else if (x >= width - margin) ex = 1;
      if (y < margin) ey = -1;
      else if (y >= height - margin) ey = 1;
      if (ex !== 0 || ey !== 0) {
        this.camera.pan(ex * EDGE_PAN_SPEED * dt, ey * EDGE_PAN_SPEED * dt);
        this.movedByHand = true;
      }
    }
  }

  destroy(): void {
    this.abort.abort();
  }
}

function isTyping(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  return target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
}
