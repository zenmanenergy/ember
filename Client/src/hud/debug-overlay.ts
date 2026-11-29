// F4 performance and debug readout (bottom left) and the controls hint (bottom right).
// Both start hidden; F4 shows and hides them together.

import { el } from './dom';

export interface DebugInfo {
  fps: number;
  tick: number;
  units: number;
  selected: number;
  pingMs: number | null;
  /** Total bytes received from the server so far. */
  bytesReceived: number;
  layout: string;
  mapSize: number;
  seed: number;
  mapHashOk: boolean;
  zoom: number;
  hoverTile: { x: number; y: number; terrain: string; object: string } | null;
}

const UPDATE_INTERVAL_MS = 250;

export class DebugOverlay {
  readonly root: HTMLDivElement;
  readonly help: HTMLDivElement;
  private lastUpdate = 0;
  /** Received data rate, averaged over a few seconds. */
  private rateBytes = 0;
  private rateTime = 0;
  private rate = 0;

  constructor() {
    this.root = el('div', { class: 'debug' });
    this.help = el(
      'div',
      { class: 'help' },
      'Left click / drag: select    Shift or Ctrl + click: add or remove one    Double click: all of a type in view    Right click: order',
      el('br'),
      'Letters on the panel buttons: build, train, abilities (Shift: 5)    P: stop    H: Town Center    Tab: idle villager    ,: idle soldier    .: follow',
      el('br'),
      'Ctrl + 1-9: save group    Shift + 1-9: add to group    1-9: select (twice or Alt: jump)    Ctrl + letter: your buildings    Esc: cancel',
      el('br'),
      'Screen edge / arrows / middle drag: scroll    Wheel or [ ]: zoom    Space: last alert    Enter: chat    Alt + Enter: full screen',
      el('br'),
      'F1: grid    F2: paths    F3: fog (view only)    F4: debug info and this list',
    );
    this.visible = false;
  }

  get visible(): boolean {
    return this.root.style.display !== 'none';
  }

  set visible(visible: boolean) {
    this.root.style.display = visible ? '' : 'none';
    this.help.style.display = visible ? '' : 'none';
  }

  /** Updates the text a few times per second (updating every frame wastes time on layout). */
  update(now: number, info: DebugInfo): void {
    if (!this.visible || now - this.lastUpdate < UPDATE_INTERVAL_MS) return;
    this.lastUpdate = now;
    if (now - this.rateTime >= 2000) {
      if (this.rateTime > 0) this.rate = (info.bytesReceived - this.rateBytes) / ((now - this.rateTime) / 1000);
      this.rateBytes = info.bytesReceived;
      this.rateTime = now;
    }
    const hover = info.hoverTile
      ? `${info.hoverTile.x}, ${info.hoverTile.y}  ${info.hoverTile.terrain}${info.hoverTile.object ? ` + ${info.hoverTile.object}` : ''}`
      : '-';
    this.root.textContent = [
      `FPS        ${info.fps.toFixed(0)}`,
      `Tick       ${info.tick}`,
      `Units      ${info.units} in view, ${info.selected} selected`,
      `Ping       ${info.pingMs === null ? '-' : `${info.pingMs.toFixed(0)} ms`}`,
      `Data       ${(this.rate / 1024).toFixed(1)} KB/s`,
      `Map        ${info.layout}  ${info.mapSize}x${info.mapSize}  seed ${info.seed}`,
      `Map check  ${info.mapHashOk ? 'OK' : 'MISMATCH'}`,
      `Zoom       ${info.zoom.toFixed(2)}`,
      `Tile       ${hover}`,
    ].join('\n');
  }
}
