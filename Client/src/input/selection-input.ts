// Selecting and ordering units.
//   Left click            select a unit (your own units win over enemies)
//   Left drag             box select your units
//   Shift + click / drag  add to (or remove from) the selection
//   Double click          select all your units of that type on screen
//   Right click           order the selected units (move, gather, build) or set a building's rally point
//   Esc                   clear the selection
//   Ctrl + 1-9            save the selection as a control group
//   1-9                   select a control group (press twice to jump to it)

import type { Camera } from '../render/camera';
import { UNIT_HIT_OFFSET_Y, UNIT_HIT_RADIUS } from '../render/unit-layer';
import type { UnitView } from '../net/snapshot-store';
import { el } from '../hud/dom';

/** Mouse movement (pixels) before a click becomes a box drag. */
const DRAG_THRESHOLD = 6;
const DOUBLE_TAP_MS = 400;

export interface SelectionHandlers {
  /** Right click: the game decides what it means from what's selected and what's under the cursor. */
  command(point: { x: number; y: number }): void;
  /** The building under a screen point, if any. */
  buildingAt(point: { x: number; y: number }): number | null;
  /** A control group was selected twice quickly: center the camera on it. */
  focus(unitIds: number[]): void;
}

export class SelectionInput {
  readonly selected = new Set<number>();
  /** A selected building (only ever one, and never together with units). */
  selectedBuilding: number | null = null;
  /** Changes every time the selection does, so the HUD knows to redraw. */
  version = 0;

  private readonly box: HTMLDivElement;
  private dragStart: { x: number; y: number } | null = null;
  private dragging = false;
  private readonly groups = new Map<number, number[]>();
  private lastGroupKey = { group: 0, time: 0 };
  private readonly abort = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
    private readonly camera: Camera,
    private readonly myId: number,
    private readonly units: () => Map<number, UnitView>,
    private readonly screenPositions: () => Iterable<{ id: number; x: number; y: number }>,
    private readonly handlers: SelectionHandlers,
  ) {
    this.box = el('div', { class: 'select-box' });
    this.box.style.display = 'none';
    uiRoot.append(this.box);
    const options = { signal: this.abort.signal };

    canvas.addEventListener('mousedown', (event) => this.onMouseDown(event), options);
    window.addEventListener('mousemove', (event) => this.onMouseMove(event), options);
    window.addEventListener('mouseup', (event) => this.onMouseUp(event), options);
    canvas.addEventListener('dblclick', (event) => this.onDoubleClick(event), options);
    window.addEventListener('keydown', (event) => this.onKeyDown(event), options);
    window.addEventListener('blur', () => this.cancelDrag(), options);
  }

  /** Your selected units that still exist. */
  ownSelected(): number[] {
    const units = this.units();
    return [...this.selected].filter((id) => units.get(id)?.owner === this.myId);
  }

  /** Drops units that died or went out of sight. Call once per frame. */
  prune(): void {
    const units = this.units();
    for (const id of this.selected) {
      if (!units.has(id)) {
        this.selected.delete(id);
        this.version++;
      }
    }
  }

  /** Selects exactly these units (from the selection panel's portraits). */
  replace(unitIds: number[]): void {
    this.selected.clear();
    for (const id of unitIds) this.selected.add(id);
    this.selectedBuilding = null;
    this.version++;
  }

  clear(): void {
    if (this.selected.size === 0 && this.selectedBuilding === null) return;
    this.selected.clear();
    this.selectedBuilding = null;
    this.version++;
  }

  /** Drops a selected building that no longer exists. */
  pruneBuilding(exists: (id: number) => boolean): void {
    if (this.selectedBuilding !== null && !exists(this.selectedBuilding)) {
      this.selectedBuilding = null;
      this.version++;
    }
  }

  destroy(): void {
    this.abort.abort();
    this.box.remove();
  }

  private onMouseDown(event: MouseEvent): void {
    if (event.button === 0) {
      this.dragStart = this.local(event);
      this.dragging = false;
    } else if (event.button === 2) {
      this.cancelDrag();
      this.handlers.command(this.local(event));
    }
  }

  private onMouseMove(event: MouseEvent): void {
    if (!this.dragStart) return;
    const point = this.local(event);
    if (!this.dragging && Math.hypot(point.x - this.dragStart.x, point.y - this.dragStart.y) >= DRAG_THRESHOLD) {
      this.dragging = true;
    }
    if (this.dragging) {
      const rect = this.canvas.getBoundingClientRect();
      const left = Math.min(point.x, this.dragStart.x);
      const top = Math.min(point.y, this.dragStart.y);
      Object.assign(this.box.style, {
        display: 'block',
        left: `${left + rect.left}px`,
        top: `${top + rect.top}px`,
        width: `${Math.abs(point.x - this.dragStart.x)}px`,
        height: `${Math.abs(point.y - this.dragStart.y)}px`,
      });
    }
  }

  private onMouseUp(event: MouseEvent): void {
    if (event.button !== 0 || !this.dragStart) return;
    const start = this.dragStart;
    const end = this.local(event);
    const wasDrag = this.dragging;
    this.cancelDrag();

    if (wasDrag) {
      this.selectBox(start, end, event.shiftKey);
    } else {
      this.selectAt(end, event.shiftKey);
    }
  }

  private onDoubleClick(event: MouseEvent): void {
    const hit = this.unitAt(this.local(event));
    const units = this.units();
    const unit = hit === null ? undefined : units.get(hit);
    if (!unit || unit.owner !== this.myId) return;
    if (!event.shiftKey) this.selected.clear();
    this.selectedBuilding = null;
    const view = { left: 0, top: 0, right: this.canvas.clientWidth, bottom: this.canvas.clientHeight };
    for (const { id, x, y } of this.screenPositions()) {
      const other = units.get(id);
      if (!other || other.owner !== this.myId || other.kind !== unit.kind) continue;
      const screen = this.camera.sceneToScreen(x, y);
      if (screen.x >= view.left && screen.x <= view.right && screen.y >= view.top && screen.y <= view.bottom) {
        this.selected.add(id);
      }
    }
    this.version++;
  }

  private onKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;

    if (event.code === 'Escape') {
      this.clear();
      return;
    }

    const match = /^Digit([1-9])$/.exec(event.code);
    if (!match) return;
    const group = Number(match[1]);
    event.preventDefault();

    if (event.ctrlKey) {
      this.groups.set(group, this.ownSelected());
      return;
    }

    const units = this.units();
    const ids = (this.groups.get(group) ?? []).filter((id) => units.has(id));
    if (ids.length === 0) return;
    this.selectedBuilding = null;
    const now = performance.now();
    if (this.lastGroupKey.group === group && now - this.lastGroupKey.time < DOUBLE_TAP_MS) {
      this.handlers.focus(ids);
    }
    this.lastGroupKey = { group, time: now };
    if (event.shiftKey) for (const id of ids) this.selected.add(id);
    else {
      this.selected.clear();
      for (const id of ids) this.selected.add(id);
    }
    this.version++;
  }

  private selectAt(point: { x: number; y: number }, additive: boolean): void {
    const hit = this.unitAt(point);
    if (hit === null) {
      const building = this.handlers.buildingAt(point);
      if (building !== null) {
        this.selected.clear();
        this.selectedBuilding = building;
        this.version++;
      } else if (!additive) {
        this.clear();
      }
      return;
    }
    this.selectedBuilding = null;
    const units = this.units();
    const isOwn = units.get(hit)?.owner === this.myId;
    if (additive && isOwn && this.selected.size > 0 && this.ownSelected().length === this.selected.size) {
      // Shift-click toggles one of your units in or out.
      if (this.selected.has(hit)) this.selected.delete(hit);
      else this.selected.add(hit);
    } else {
      this.selected.clear();
      this.selected.add(hit);
    }
    this.version++;
  }

  private selectBox(a: { x: number; y: number }, b: { x: number; y: number }, additive: boolean): void {
    const left = Math.min(a.x, b.x);
    const right = Math.max(a.x, b.x);
    const top = Math.min(a.y, b.y);
    const bottom = Math.max(a.y, b.y);
    const units = this.units();
    const inside: number[] = [];
    for (const { id, x, y } of this.screenPositions()) {
      if (units.get(id)?.owner !== this.myId) continue;
      const screen = this.camera.sceneToScreen(x, y + UNIT_HIT_OFFSET_Y);
      if (screen.x >= left && screen.x <= right && screen.y >= top && screen.y <= bottom) inside.push(id);
    }
    this.selectedBuilding = null;
    if (!additive) this.selected.clear();
    else {
      // Never mix an enemy you clicked on with your own units.
      for (const id of this.selected) if (units.get(id)?.owner !== this.myId) this.selected.delete(id);
    }
    for (const id of inside) this.selected.add(id);
    this.version++;
  }

  /**
   * The unit under a screen point, or null. Clicking to select prefers your
   * own units; right-clicking an order prefers others (enemies, animals).
   */
  unitAt(point: { x: number; y: number }, preferOwn = true): number | null {
    const units = this.units();
    const radius = UNIT_HIT_RADIUS * Math.max(this.camera.zoom, 0.6);
    let best: number | null = null;
    let bestScore = Infinity;
    for (const { id, x, y } of this.screenPositions()) {
      const screen = this.camera.sceneToScreen(x, y + UNIT_HIT_OFFSET_Y);
      const distance = Math.hypot(screen.x - point.x, screen.y - point.y);
      if (distance > radius) continue;
      // Your own units win ties with enemies standing in the same spot.
      const own = units.get(id)?.owner === this.myId;
      const score = distance + (own === preferOwn ? 0 : radius);
      if (score < bestScore) {
        bestScore = score;
        best = id;
      }
    }
    return best;
  }

  private cancelDrag(): void {
    this.dragStart = null;
    this.dragging = false;
    this.box.style.display = 'none';
  }

  private local(event: MouseEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
}
