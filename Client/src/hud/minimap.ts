// Minimap in the bottom-left corner: the whole map as a small diamond, the
// way the main view sees it.
//   terrain, trees, stone, gold, iron, berries and fish, under the fog (black where never
//   seen, dimmed where seen before)
//   buildings and units in their owner's color, wild animals in tan
//   the camera's view as a white outline
// Left-click or drag moves the camera there. Right-click orders the
// selected units to move there (or sets the selected building's rally point).
// Alerts (a unit or building of yours under attack) flash as rings.

import { NATURE, buildingType, unitType } from '@ember/shared';
import type { BuildingSnapshot, GameMap, MatchPlayer, Terrain } from '@ember/shared';
import type { UnitView } from '../net/snapshot-store';
import { TERRAIN_COLORS, shade } from '../assets/placeholder-colors';
import { el } from './dom';

/** CSS width of the minimap; the height is half (it's a diamond). */
const WIDTH = 224;
const HEIGHT = WIDTH / 2;
const REFRESH_MS = 250;
const OBJECT_COLORS: Record<string, number> = { tree: 0x2c4a22, stone: 0xa8a8ae, berries: 0xb8404c, gold: 0xe8c040, iron: 0x6a7080, fish: 0x9ad0e8 };
const ALERT_MS = 2500;

export interface MinimapHandlers {
  /** Center the camera on a world point. */
  look(x: number, y: number): void;
  /** Right-click: order the selection to a world point. */
  order(x: number, y: number): void;
}

export interface MinimapState {
  units: Map<number, UnitView>;
  buildings: Map<number, BuildingSnapshot>;
  visible: Uint8Array;
  explored: Uint8Array;
  fogOn: boolean;
  /** The camera's view as four world points (screen corners: top-left, top-right, bottom-right, bottom-left). */
  view: Array<{ x: number; y: number }>;
}

export class Minimap {
  readonly root: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  /** Terrain and map objects per tile, as RGB, before fog. */
  private readonly ground: Uint8ClampedArray;
  /** The diamond's pixels: which tile each canvas pixel shows (-1 outside the map). */
  private readonly pixelTile: Int32Array;
  private readonly image: ImageData;
  private readonly scale: number;
  private sinceRefresh = REFRESH_MS;
  private readonly colors = new Map<number, string>();
  private readonly gone = new Set<number>();
  private dragging = false;
  private readonly abort = new AbortController();
  private readonly alerts: Array<{ x: number; y: number; age: number }> = [];
  /** Where the most recent alert was (tiles), for Space. */
  lastAlert: { x: number; y: number } | null = null;
  private lastHp = new Map<number, number>();

  constructor(
    private readonly map: GameMap,
    players: MatchPlayer[],
    private readonly myId: number,
    private readonly handlers: MinimapHandlers,
  ) {
    for (const player of players) this.colors.set(player.id, `#${player.color.toString(16).padStart(6, '0')}`);
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.scale = ratio;
    this.canvas = el('canvas', { class: 'minimap-canvas' });
    this.canvas.width = Math.round(WIDTH * ratio);
    this.canvas.height = Math.round(HEIGHT * ratio);
    this.canvas.style.width = `${WIDTH}px`;
    this.canvas.style.height = `${HEIGHT}px`;
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is not available.');
    this.context = context;
    this.root = el('div', { class: 'minimap' }, this.canvas);

    const size = map.size;
    this.ground = new Uint8ClampedArray(size * size * 3);
    for (let i = 0; i < size * size; i++) {
      const color = shade(TERRAIN_COLORS[map.tiles[i] as Terrain], 0.85);
      this.ground[i * 3] = (color >> 16) & 255;
      this.ground[i * 3 + 1] = (color >> 8) & 255;
      this.ground[i * 3 + 2] = color & 255;
    }
    map.objects.forEach((object, index) => this.paintObject(index + 1, object.kind));

    const w = this.canvas.width;
    const h = this.canvas.height;
    this.image = context.createImageData(w, h);
    this.pixelTile = new Int32Array(w * h);
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const world = this.toWorld((px + 0.5) / ratio, (py + 0.5) / ratio);
        const tx = Math.floor(world.x);
        const ty = Math.floor(world.y);
        this.pixelTile[py * w + px] = tx >= 0 && ty >= 0 && tx < size && ty < size ? ty * size + tx : -1;
      }
    }

    const signal = this.abort.signal;
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
    this.canvas.addEventListener(
      'mousedown',
      (event) => {
        event.preventDefault();
        event.stopPropagation();
        const point = this.eventWorld(event);
        if (event.button === 2) {
          if (point) this.handlers.order(point.x, point.y);
          return;
        }
        if (event.button !== 0) return;
        this.dragging = true;
        if (point) this.handlers.look(point.x, point.y);
      },
      { signal },
    );
    window.addEventListener(
      'mousemove',
      (event) => {
        if (!this.dragging) return;
        const point = this.eventWorld(event, true);
        if (point) this.handlers.look(point.x, point.y);
      },
      { signal },
    );
    window.addEventListener('mouseup', () => (this.dragging = false), { signal });
  }

  destroy(): void {
    this.abort.abort();
    this.root.remove();
  }

  /** A resource was used up: clear it from the map picture. */
  removeNode(id: number): void {
    if (this.gone.has(id)) return;
    this.gone.add(id);
    const object = this.map.objects[id - 1];
    if (!object) return;
    const i = object.y * this.map.size + object.x;
    const color = shade(TERRAIN_COLORS[this.map.tiles[i] as Terrain], 0.85);
    this.ground[i * 3] = (color >> 16) & 255;
    this.ground[i * 3 + 1] = (color >> 8) & 255;
    this.ground[i * 3 + 2] = color & 255;
  }

  update(state: MinimapState, deltaMs: number): void {
    this.trackAlerts(state, deltaMs);
    this.sinceRefresh += deltaMs;
    if (this.sinceRefresh < REFRESH_MS) return;
    this.sinceRefresh = 0;
    this.draw(state);
  }

  /** Minimap pixel (CSS) for a world point. */
  private toMinimap(x: number, y: number): { x: number; y: number } {
    const s = WIDTH / (2 * this.map.size);
    return { x: WIDTH / 2 + (x - y) * s, y: (x + y) * (s / 2) };
  }

  private toWorld(mx: number, my: number): { x: number; y: number } {
    const s = WIDTH / (2 * this.map.size);
    const sum = (2 * my) / s;
    const diff = (mx - WIDTH / 2) / s;
    return { x: (sum + diff) / 2, y: (sum - diff) / 2 };
  }

  private eventWorld(event: MouseEvent, clamp = false): { x: number; y: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const world = this.toWorld(event.clientX - rect.left, event.clientY - rect.top);
    const size = this.map.size;
    if (clamp) return { x: Math.min(size, Math.max(0, world.x)), y: Math.min(size, Math.max(0, world.y)) };
    return world.x >= 0 && world.y >= 0 && world.x <= size && world.y <= size ? world : null;
  }

  private paintObject(id: number, kind: string): void {
    const color = OBJECT_COLORS[kind];
    const object = this.map.objects[id - 1];
    if (color === undefined || !object) return;
    const i = object.y * this.map.size + object.x;
    this.ground[i * 3] = (color >> 16) & 255;
    this.ground[i * 3 + 1] = (color >> 8) & 255;
    this.ground[i * 3 + 2] = color & 255;
  }

  /** Your units and buildings losing health show as alerts for a few seconds. */
  private trackAlerts(state: MinimapState, deltaMs: number): void {
    for (let i = this.alerts.length - 1; i >= 0; i--) {
      const alert = this.alerts[i] as { age: number };
      alert.age += deltaMs;
      if (alert.age > ALERT_MS) this.alerts.splice(i, 1);
    }
    const hp = new Map<number, number>();
    const hurt = (id: number, now: number, x: number, y: number) => {
      hp.set(id, now);
      const before = this.lastHp.get(id);
      if (before === undefined || now >= before) return;
      // One alert per area at a time.
      if (this.alerts.some((a) => Math.abs(a.x - x) + Math.abs(a.y - y) < 12 && a.age < ALERT_MS * 0.8)) return;
      this.alerts.push({ x, y, age: 0 });
      this.lastAlert = { x, y };
    };
    for (const unit of state.units.values()) if (unit.owner === this.myId && !unit.carcass) hurt(unit.id, unit.hp, unit.x, unit.y);
    for (const b of state.buildings.values()) {
      if (b.owner !== this.myId || b.built < 1000) continue;
      const half = buildingType(b.kind).size / 2;
      hurt(b.id, b.hp, b.x + half, b.y + half);
    }
    this.lastHp = hp;
  }

  private draw(state: MinimapState): void {
    const data = this.image.data;
    const ground = this.ground;
    const tiles = this.pixelTile;
    for (let p = 0; p < tiles.length; p++) {
      const tile = tiles[p] as number;
      const o = p * 4;
      if (tile < 0) {
        data[o + 3] = 0;
        continue;
      }
      let light = 1;
      if (state.fogOn) light = state.visible[tile] ? 1 : state.explored[tile] ? 0.5 : 0;
      data[o] = (ground[tile * 3] as number) * light;
      data[o + 1] = (ground[tile * 3 + 1] as number) * light;
      data[o + 2] = (ground[tile * 3 + 2] as number) * light;
      data[o + 3] = 255;
    }
    const c = this.context;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.putImageData(this.image, 0, 0);
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0);

    const size = this.map.size;
    const seen = (x: number, y: number) => {
      if (!state.fogOn) return true;
      const tx = Math.floor(x);
      const ty = Math.floor(y);
      return tx >= 0 && ty >= 0 && tx < size && ty < size && state.explored[ty * size + tx] === 1;
    };
    // Buildings: a small diamond over the footprint.
    for (const b of state.buildings.values()) {
      const type = buildingType(b.kind);
      if (b.owner !== this.myId && !seen(b.x, b.y)) continue;
      c.fillStyle = this.colors.get(b.owner) ?? '#fff';
      const n = type.size;
      const corners = [this.toMinimap(b.x, b.y), this.toMinimap(b.x + n, b.y), this.toMinimap(b.x + n, b.y + n), this.toMinimap(b.x, b.y + n)];
      c.beginPath();
      corners.forEach((p, i) => (i === 0 ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y)));
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.6)';
      c.lineWidth = 0.75;
      c.stroke();
    }
    // Units: dots (animals in tan, carcasses not shown).
    for (const unit of state.units.values()) {
      if (unit.carcass) continue;
      const p = this.toMinimap(unit.x, unit.y);
      const big = unitType(unit.kind).hero ? 1.6 : 1.1;
      c.fillStyle = unit.owner === NATURE ? '#d8c08a' : (this.colors.get(unit.owner) ?? '#fff');
      c.fillRect(p.x - big, p.y - big, big * 2, big * 2);
    }
    // Alerts: red rings that shrink.
    for (const alert of this.alerts) {
      const p = this.toMinimap(alert.x, alert.y);
      const t = alert.age / ALERT_MS;
      c.strokeStyle = `rgba(255, 70, 50, ${1 - t})`;
      c.lineWidth = 1.5;
      c.beginPath();
      c.ellipse(p.x, p.y, 4 + (1 - t) * 10, 2 + (1 - t) * 5, 0, 0, Math.PI * 2);
      c.stroke();
    }
    // The camera's view.
    c.strokeStyle = 'rgba(255,255,255,0.9)';
    c.lineWidth = 1;
    c.beginPath();
    state.view.forEach((corner, i) => {
      const p = this.toMinimap(corner.x, corner.y);
      if (i === 0) c.moveTo(p.x, p.y);
      else c.lineTo(p.x, p.y);
    });
    c.closePath();
    c.stroke();
  }
}
