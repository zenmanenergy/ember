// Selecting and ordering units.
//   Left click                   select a unit (your own units win over enemies)
//   Left drag                    box select your units
//   Shift or Ctrl + click / drag add to (or remove from) the selection, one unit at a time
//   Double click                 select all your units of that type in view
//   Right click                  order the selected units (move, gather, build) or set a building's rally point
//   Esc                          clear the selection
//   Ctrl + 1-9                   save the selection as a control group
//   Shift + 1-9                  add the selection to a control group
//   1-9                          select a control group (press twice to jump to it)
//   Alt + 1-9                    select a control group and jump to it
// (The same keys as Empire Earth.)

import type { Camera } from '../render/camera';
import type { UnitHitBox } from '../render/unit-layer';
import type { UnitView } from '../net/snapshot-store';
import { el } from '../hud/dom';

/** Mouse movement (pixels) before a click becomes a box drag. */
const DRAG_THRESHOLD = 8;
/** Zoomed out, a unit's clickable box never gets smaller than this on screen (pixels). */
const MIN_HIT_HALF_WIDTH = 8;
const MIN_HIT_HEIGHT = 18;
/** A click this close to a unit's box (pixels) still picks it, if nothing was hit directly. */
const NEAR_MISS = 10;
/** Right-click orders are stricter, so a move next to an enemy doesn't turn into an attack. */
export const ORDER_NEAR_MISS = 3;

/** A unit's clickable box on screen. */
interface ScreenBox {
  id: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Body center, for choosing between overlapping units. */
  cx: number;
  cy: number;
}
const DOUBLE_TAP_MS = 400;
/**
 * Two clicks this close in time count as a double click, if they hit the same
 * unit or land this close together (pixels). Detected here rather than with
 * the browser's dblclick event, which Windows drops if the mouse moves more
 * than about 4 pixels between the clicks.
 */
const DOUBLE_CLICK_MS = 450;
const DOUBLE_CLICK_SLOP = 14;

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
  private lastClick = { time: -Infinity, unit: null as number | null, x: 0, y: 0 };
  private readonly abort = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
    private readonly camera: Camera,
    private readonly myId: number,
    private readonly units: () => Map<number, UnitView>,
    private readonly screenPositions: () => Iterable<UnitHitBox>,
    private readonly handlers: SelectionHandlers,
  ) {
    this.box = el('div', { class: 'select-box' });
    this.box.style.display = 'none';
    uiRoot.append(this.box);
    const options = { signal: this.abort.signal };

    canvas.addEventListener('mousedown', (event) => this.onMouseDown(event), options);
    window.addEventListener('mousemove', (event) => this.onMouseMove(event), options);
    window.addEventListener('mouseup', (event) => this.onMouseUp(event), options);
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

    const additive = event.shiftKey || event.ctrlKey;
    if (wasDrag) {
      this.selectBox(start, end, additive);
      return;
    }

    const hit = this.unitAt(end);
    const now = performance.now();
    const last = this.lastClick;
    const isDouble =
      hit !== null &&
      now - last.time < DOUBLE_CLICK_MS &&
      (last.unit === hit || Math.hypot(end.x - last.x, end.y - last.y) <= DOUBLE_CLICK_SLOP);
    // After a double click, a third click starts over instead of counting as another double.
    this.lastClick = isDouble ? { time: -Infinity, unit: null, x: 0, y: 0 } : { time: now, unit: hit, x: end.x, y: end.y };

    if (hit !== null && isDouble && this.units().get(hit)?.owner === this.myId) {
      this.selectSameKindInView(hit, additive);
    } else {
      this.selectAt(end, additive);
    }
  }

  /**
   * Selects every one of your units of the same kind as `unitId` that you can
   * see: on screen and not hidden under the top bar, minimap or panels.
   * additive (Shift or Ctrl) adds them to the current selection.
   */
  private selectSameKindInView(unitId: number, additive: boolean): void {
    const units = this.units();
    const unit = units.get(unitId);
    if (!unit) return;
    if (!additive) this.selected.clear();
    else {
      // Never mix an enemy you clicked on with your own units.
      for (const id of this.selected) if (units.get(id)?.owner !== this.myId) this.selected.delete(id);
    }
    this.selectedBuilding = null;
    this.selected.add(unitId);
    const rect = this.canvas.getBoundingClientRect();
    for (const { id, x, y } of this.screenPositions()) {
      const other = units.get(id);
      if (!other || other.owner !== this.myId || other.kind !== unit.kind) continue;
      const feet = this.camera.sceneToScreen(x, y);
      if (feet.x < 0 || feet.y < 0 || feet.x > rect.width || feet.y > rect.height) continue;
      // Hidden under part of the HUD.
      if (document.elementFromPoint(rect.left + feet.x, rect.top + feet.y) !== this.canvas) continue;
      this.selected.add(id);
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
    if (event.shiftKey) {
      // Add the selection to the group.
      const ids = new Set((this.groups.get(group) ?? []).filter((id) => units.has(id)));
      for (const id of this.ownSelected()) ids.add(id);
      this.groups.set(group, [...ids]);
      return;
    }

    const ids = (this.groups.get(group) ?? []).filter((id) => units.has(id));
    if (ids.length === 0) return;
    this.selectedBuilding = null;
    const now = performance.now();
    if (event.altKey || (this.lastGroupKey.group === group && now - this.lastGroupKey.time < DOUBLE_TAP_MS)) {
      this.handlers.focus(ids);
    }
    this.lastGroupKey = { group, time: now };
    this.selected.clear();
    for (const id of ids) this.selected.add(id);
    this.version++;
  }

  /** Selects these units (adding them to the selection if additive), dropping any building. */
  selectUnits(unitIds: number[], additive: boolean): void {
    const units = this.units();
    if (!additive) this.selected.clear();
    else for (const id of this.selected) if (units.get(id)?.owner !== this.myId) this.selected.delete(id);
    for (const id of unitIds) this.selected.add(id);
    this.selectedBuilding = null;
    this.version++;
  }

  /** Selects one building. */
  selectBuilding(buildingId: number): void {
    this.selected.clear();
    this.selectedBuilding = buildingId;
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
    // A unit counts if the drag box touches any part of its body.
    for (const box of this.screenBoxes()) {
      if (units.get(box.id)?.owner !== this.myId) continue;
      if (box.right >= left && box.left <= right && box.bottom >= top && box.top <= bottom) inside.push(box.id);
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
   * A click anywhere on a unit's body counts, and a near miss still picks the
   * closest unit if nothing was hit directly. nearMiss: how far off (pixels)
   * still counts.
   */
  unitAt(point: { x: number; y: number }, preferOwn = true, nearMiss = NEAR_MISS): number | null {
    const units = this.units();
    let best: number | null = null;
    let bestScore = Infinity;
    for (const box of this.screenBoxes()) {
      // How far outside the box the point is (0 when inside it).
      const outX = Math.max(box.left - point.x, 0, point.x - box.right);
      const outY = Math.max(box.top - point.y, 0, point.y - box.bottom);
      const miss = Math.hypot(outX, outY);
      if (miss > nearMiss) continue;
      // Direct hits beat near misses; among those, the body center closest to the
      // click wins, and your own units win ties with others in the same spot.
      const own = units.get(box.id)?.owner === this.myId;
      const center = Math.hypot((point.x - box.cx) * 1.5, point.y - box.cy);
      const score = miss * 1000 + center + (own === preferOwn ? 0 : 40);
      if (score < bestScore) {
        bestScore = score;
        best = box.id;
      }
    }
    return best;
  }

  /** Every drawn unit's clickable box, in screen pixels. */
  private screenBoxes(): ScreenBox[] {
    const zoom = this.camera.zoom;
    const boxes: ScreenBox[] = [];
    for (const unit of this.screenPositions()) {
      const feet = this.camera.sceneToScreen(unit.x, unit.y);
      const halfWidth = Math.max(MIN_HIT_HALF_WIDTH, unit.halfWidth * zoom);
      const height = Math.max(MIN_HIT_HEIGHT, unit.top * zoom);
      // A few pixels below the feet too, so a click on the shadow counts.
      const bottom = feet.y + Math.max(3, 4 * zoom);
      const top = feet.y - height;
      boxes.push({
        id: unit.id,
        left: feet.x - halfWidth,
        right: feet.x + halfWidth,
        top,
        bottom,
        cx: feet.x,
        cy: (top + bottom) / 2,
      });
    }
    return boxes;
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
