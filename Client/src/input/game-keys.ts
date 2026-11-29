// Keys that work whatever is selected, as in Empire Earth:
//   H                 select your Town Center and jump to it
//   Space             jump to the latest attack alert (or your Town Center if there's none)
//   Tab               next idle villager (Shift + Tab adds it to the selection)
//   , (comma)         next idle soldier (Shift + , adds it)
//   . (period)        follow the selected unit with the camera (any camera move stops it)
//   Ctrl + letter     select your next building of that kind (Ctrl + B: Barracks, ...)
//   Alt + Enter       full screen on or off
// The panel's own letters (build, train, abilities, P for Stop) are in
// hud/selection-panel.ts; selecting and control groups in selection-input.ts.

import { buildingType, unitType } from '@ember/shared';
import type { BuildingSnapshot } from '@ember/shared';
import type { UnitView } from '../net/snapshot-store';
import { BUILD_KEYS, letterOf } from './hotkey-map';
import { toggleFullScreen } from './full-screen';

export interface GameKeysHost {
  myId: number;
  units(): ReadonlyMap<number, UnitView>;
  buildings(): ReadonlyMap<number, BuildingSnapshot>;
  /** Units currently selected (yours or not). */
  selectedUnits(): number[];
  selectUnits(unitIds: number[], additive: boolean): void;
  selectBuilding(buildingId: number): void;
  /** Centers the camera on a world point (tiles). */
  lookAt(x: number, y: number): void;
  /** The latest attack alert (tiles), or null. */
  lastAlert(): { x: number; y: number } | null;
  goHome(): void;
  /** Keys are ignored while placing a building or picking a target. */
  ready(): boolean;
}

/**
 * Ctrl + letter selects these buildings. Ctrl + W (Palisade) and Ctrl + N
 * (Settlement) are left out: the browser keeps them. Wonders are left out
 * too (their letters repeat others').
 */
const NOT_CTRL = new Set(['palisade', 'settlement', 'hearth', 'tower_of_babylon', 'temple_of_zeus', 'library_of_alexandria', 'pharos_lighthouse', 'coliseum', 'ishtar_gates']);
const CTRL_BUILDINGS: ReadonlyMap<string, string> = new Map([
  ...Object.entries(BUILD_KEYS)
    .filter(([id]) => !NOT_CTRL.has(id))
    .map(([id, letter]): [string, string] => [letter, id]),
  ['H', 'hearth'],
]);

export class GameKeys {
  /** Unit the camera is following, or null. */
  following: number | null = null;
  private readonly abort = new AbortController();
  /** Where each cycle (Tab, comma, Ctrl + letter) got to, so the next press moves on. */
  private readonly cursor = new Map<string, number>();

  constructor(private readonly host: GameKeysHost) {
    window.addEventListener('keydown', (event) => this.onKeyDown(event), { signal: this.abort.signal });
  }

  destroy(): void {
    this.abort.abort();
  }

  /** Every frame: keeps a followed unit in the middle of the screen. */
  update(cameraMovedByHand: boolean): void {
    if (this.following === null) return;
    const unit = this.host.units().get(this.following);
    if (!unit || cameraMovedByHand) {
      this.following = null;
      return;
    }
    this.host.lookAt(unit.x, unit.y);
  }

  private onKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;

    if (event.code === 'Enter' && event.altKey) {
      void toggleFullScreen();
      event.preventDefault();
      return;
    }
    if (!this.host.ready()) return;

    const letter = letterOf(event);
    if (event.ctrlKey && !event.altKey && !event.metaKey) {
      const id = CTRL_BUILDINGS.get(letter);
      if (id) {
        this.nextBuilding(id);
        event.preventDefault();
      }
      return;
    }
    if (event.altKey || event.metaKey) return;

    switch (event.code) {
      case 'KeyH':
        this.nextBuilding('hearth');
        break;
      case 'Space': {
        const alert = this.host.lastAlert();
        if (alert) this.host.lookAt(alert.x, alert.y);
        else this.host.goHome();
        break;
      }
      case 'Tab':
        this.nextIdle('villager', (unit) => unitType(unit.kind).id === 'villager', event.shiftKey);
        break;
      case 'Comma':
        this.nextIdle(
          'soldier',
          (unit) => {
            const type = unitType(unit.kind);
            return type.id !== 'villager' && (type.attack !== undefined || type.ability !== undefined);
          },
          event.shiftKey,
        );
        break;
      case 'Period': {
        const own = this.host.selectedUnits().filter((id) => this.host.units().get(id)?.owner === this.host.myId);
        this.following = this.following === null && own.length > 0 ? (own[0] as number) : null;
        break;
      }
      default:
        return;
    }
    event.preventDefault();
  }

  /** Selects and jumps to the next idle unit of yours that matches. */
  private nextIdle(cycle: string, matches: (unit: UnitView) => boolean, additive: boolean): void {
    const idle = [...this.host.units().values()]
      .filter((unit) => unit.owner === this.host.myId && !unit.carcass && !unit.moving && !unit.working && !unit.fighting && matches(unit))
      .sort((a, b) => a.id - b.id);
    const unit = this.next(cycle, idle);
    if (!unit) return;
    this.host.selectUnits([unit.id], additive);
    this.host.lookAt(unit.x, unit.y);
  }

  /** Selects and jumps to your next finished building of this kind. */
  private nextBuilding(id: string): void {
    const own = [...this.host.buildings().values()]
      .filter((b) => b.owner === this.host.myId && buildingType(b.kind).id === id)
      .sort((a, b) => a.id - b.id);
    const building = this.next(`building:${id}`, own);
    if (!building) return;
    const half = buildingType(building.kind).size / 2;
    this.host.selectBuilding(building.id);
    this.host.lookAt(building.x + half, building.y + half);
  }

  /** The item after the one picked last time in this cycle (wrapping around). */
  private next<T extends { id: number }>(cycle: string, items: T[]): T | undefined {
    if (items.length === 0) return undefined;
    const last = this.cursor.get(cycle) ?? -1;
    const item = items.find((it) => it.id > last) ?? items[0];
    if (item) this.cursor.set(cycle, item.id);
    return item;
  }
}
