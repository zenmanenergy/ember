// Bottom-center panel for the current selection.
//   One unit:       its card: portrait, health, what it carries, its stats
//   Several units:  a portrait per unit with a health bar (click one to select
//                   just it, Shift-click to drop it), counts by type
//   Your units:     the build menu when villagers are selected, ability
//                   buttons (Lightning, War Cry), Stop (S)
//   Your building:  its card, construction progress, or train buttons, the
//                   queue (click to cancel) and progress; the Hearth also has
//                   Advance to the next era
//   Enemy things:   card with owner and health
//   Wild animals:   card, or food left on a carcass
// Buttons sit in two rows laid out like the keyboard: Q W E R T, then A D F G H,
// each with its icon; hovering one shows a card with its cost, role and stats.
// Shift-click (or Shift + key) trains 5. Things from a later era show which era they need.
// The panel only rebuilds when something it shows changes.

import {
  BUILDING_TYPES,
  ERAS,
  NATURE,
  UNIT_TYPES,
  buildingType,
  canAfford,
  eraInfo,
  unitKind,
} from '@ember/shared';
import type { AbilityType, BuildingSnapshot, MatchPlayer, PlayerStats, Resources } from '@ember/shared';
import { buildingMaxHp } from '../render/building-layer';
import type { UnitView } from '../net/snapshot-store';
import type { Art } from '../assets/art';
import { cssColor, el } from './dom';
import { buildingStats, costText, healthBar, portrait, roleOf, statList, tooltipCard, unitStats } from './cards';

/** Most portraits shown for a group selection. */
const MAX_PORTRAITS = 24;

const SLOT_KEYS = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyA', 'KeyD', 'KeyF', 'KeyG', 'KeyH'];
const SLOT_LABELS = ['Q', 'W', 'E', 'R', 'T', 'A', 'D', 'F', 'G', 'H'];
const SLOTS_PER_ROW = 5;

export interface PanelHandlers {
  stop(): void;
  build(kind: number): void;
  train(buildingId: number, kind: number, count: number): void;
  cancel(buildingId: number, index: number): void;
  advance(buildingId: number): void;
  cancelAdvance(buildingId: number): void;
  /** Use an ability with the selected units that have it. */
  ability(id: AbilityType['id']): void;
  /** Replace the unit selection (clicking a portrait). */
  select(unitIds: number[]): void;
}

export interface PanelState {
  version: number;
  selected: ReadonlySet<number>;
  building: BuildingSnapshot | null;
  units: Map<number, UnitView>;
  stats: PlayerStats | null;
  /** Your current era. */
  era: number;
  /** True if you already have this hero unit (alive or in training). */
  hasHero(kind: number): boolean;
}

function resourcesOf(stats: PlayerStats | null): Resources {
  return { food: stats?.[0] ?? 0, wood: stats?.[1] ?? 0, stone: stats?.[2] ?? 0 };
}

function eraName(era: number): string {
  return `${eraInfo(era)?.name ?? `Era ${era}`} era`;
}

export class SelectionPanel {
  readonly root: HTMLDivElement;
  private shownKey = '';
  private slots: Array<((count: number) => void) | null> = [];
  private progressFill: HTMLDivElement | null = null;
  private progressOf: 'train' | 'advance' = 'train';
  private readonly abort = new AbortController();
  /** Tooltip over the panel, and what to show in it for each button slot. */
  private readonly tip: HTMLDivElement;
  private tips: Array<(() => HTMLElement) | null> = [];
  private tipButtons: Array<HTMLButtonElement | null> = [];
  private hoveredSlot = -1;

  constructor(
    private readonly players: MatchPlayer[],
    private readonly myId: number,
    private readonly handlers: PanelHandlers,
    private readonly canUseHotkeys: () => boolean,
    private readonly art: Art,
  ) {
    this.root = el('div', { class: 'selection-panel' });
    this.root.style.display = 'none';
    this.tip = el('div', { class: 'tooltip' });
    this.tip.style.display = 'none';
    window.addEventListener('keydown', (event) => this.onKey(event), { signal: this.abort.signal });
  }

  destroy(): void {
    this.abort.abort();
    this.root.remove();
  }

  update(state: PanelState): void {
    const key = this.keyFor(state);
    if (key !== this.shownKey) {
      this.shownKey = key;
      this.rebuild(state);
    }
    // Training and era progress move every frame without a rebuild.
    if (this.progressFill && state.building) {
      const value = this.progressOf === 'advance' ? state.building.advance : state.building.train;
      this.progressFill.style.width = `${((value ?? 0) / 10).toFixed(1)}%`;
    }
  }

  /** Everything the panel shows except smooth progress, so it only rebuilds on real changes. */
  private keyFor(state: PanelState): string {
    const resources = state.stats ? state.stats.join(',') : '';
    if (state.building) {
      const b = state.building;
      const heroes = UNIT_TYPES.map((type, kind) => (type.hero && state.hasHero(kind) ? kind : -1)).join('.');
      return `b${b.id}|${b.built}|${b.hp}|${(b.queue ?? []).join('.')}|${b.advance !== undefined}|${resources}|${state.era}|${heroes}`;
    }
    const parts = [`u${state.version}`, resources, `${state.era}`];
    if (state.selected.size === 1) {
      const unit = state.units.get([...state.selected][0] as number);
      if (unit) parts.push(`${unit.carryType}:${unit.carry}:${unit.hp}:${unit.carcass}:${unit.buffed}`);
    } else {
      // Portrait health bars, in steps of a tenth so a battle doesn't rebuild every frame.
      let count = 0;
      for (const id of state.selected) {
        if (count++ >= MAX_PORTRAITS) break;
        const unit = state.units.get(id);
        if (unit) parts.push(`${id}:${Math.ceil((unit.hp / (UNIT_TYPES[unit.kind]?.hp ?? 1)) * 10)}`);
      }
    }
    for (const id of state.selected) {
      const unit = state.units.get(id);
      if (unit && UNIT_TYPES[unit.kind]?.ability) parts.push(`c${unit.abilityCooldown}`);
    }
    return parts.join('|');
  }

  private rebuild(state: PanelState): void {
    this.root.replaceChildren();
    this.slots = [];
    this.tips = [];
    this.tipButtons = [];
    this.progressFill = null;
    this.build(state);
    this.root.append(this.tip);
    this.showTip(this.hoveredSlot);
  }

  private build(state: PanelState): void {
    if (state.building) {
      this.showBuilding(state.building, state);
      this.root.style.display = '';
      return;
    }

    const chosen = [...state.selected].map((id) => state.units.get(id)).filter((u): u is UnitView => !!u);
    if (chosen.length === 0) {
      this.root.style.display = 'none';
      return;
    }
    this.root.style.display = '';
    const first = chosen[0] as UnitView;
    const type = UNIT_TYPES[first.kind];
    if (first.owner === NATURE) {
      const name = type?.name ?? 'Animal';
      const info = el('div', { class: 'info' }, el('div', { class: 'title' }, first.carcass ? `${name} (dead)` : name));
      if (!first.carcass) info.append(healthBar(first.hp / (type?.hp ?? 1)));
      info.append(
        el(
          'div',
          { class: 'detail' },
          first.carcass ? `${first.carry} food left: right-click with villagers` : 'Right-click with villagers to hunt',
        ),
      );
      this.root.append(el('div', { class: 'card' }, portrait(this.art, type?.id ?? 'deer', name, null), info));
      return;
    }
    if (first.owner !== this.myId) {
      this.showOwner(type?.id ?? '', type?.name ?? 'Unit', first.owner, first.hp, type?.hp ?? 0, type ? unitStats(type) : []);
      return;
    }
    this.showUnits(chosen, state);
  }

  /** Card for an enemy unit or building: owner, health and what it can do. */
  private showOwner(id: string, name: string, owner: number, hp: number, maxHp: number, stats: Array<[string, string]>): void {
    const player = this.players.find((p) => p.id === owner);
    const color = player?.color ?? 0xffffff;
    this.root.append(
      el(
        'div',
        { class: 'card' },
        portrait(this.art, id, name, color),
        el(
          'div',
          { class: 'info' },
          el('div', { class: 'title' }, name),
          el('div', { class: 'owner', style: `color: ${cssColor(color)}` }, player?.name ?? 'Enemy'),
          healthBar(maxHp > 0 ? hp / maxHp : 1),
          el('div', { class: 'detail health' }, healthText(hp, maxHp)),
        ),
        statList(stats.slice(0, 3)),
      ),
    );
  }

  private showUnits(chosen: UnitView[], state: PanelState): void {
    const first = chosen[0] as UnitView;
    const counts = new Map<number, number>();
    for (const unit of chosen) counts.set(unit.kind, (counts.get(unit.kind) ?? 0) + 1);
    const color = this.players.find((p) => p.id === this.myId)?.color ?? 0xffffff;
    if (chosen.length === 1) {
      const type = UNIT_TYPES[first.kind];
      const info = el('div', { class: 'info' }, el('div', { class: 'title' }, type?.name ?? 'Unit'));
      info.append(healthBar(first.hp / (type?.hp ?? 1)), el('div', { class: 'detail health' }, healthText(first.hp, type?.hp ?? 0)));
      if (first.carryType && first.carry > 0) info.append(el('div', { class: 'detail' }, `Carrying ${first.carry} ${first.carryType}`));
      if (first.buffed) info.append(el('div', { class: 'detail buffed' }, 'War cry: +40% damage'));
      const bonus = first.buffed ? 0.4 : 0;
      this.root.append(
        el('div', { class: 'card' }, portrait(this.art, type?.id ?? '', type?.name ?? 'Unit', color), info, statList(type ? unitStats(type, bonus).slice(0, 4) : [])),
      );
    } else {
      // A portrait per unit, grouped by type: click selects just that unit,
      // Shift-click drops it, Ctrl-click selects all of that type.
      const sorted = [...chosen].sort((a, b) => a.kind - b.kind || a.id - b.id);
      const group = el('div', { class: 'group' });
      for (const unit of sorted.slice(0, MAX_PORTRAITS)) {
        const type = UNIT_TYPES[unit.kind];
        const tile = el('button', { type: 'button', class: 'unit-tile', title: `${type?.name ?? 'Unit'} - click to select, Shift-click to drop` });
        tile.append(portrait(this.art, type?.id ?? '', type?.name ?? 'Unit', null, 'small'), healthBar(unit.hp / (type?.hp ?? 1)));
        tile.addEventListener('click', (event) => {
          const ids = chosen.map((u) => u.id);
          if (event.shiftKey) this.handlers.select(ids.filter((id) => id !== unit.id));
          else if (event.ctrlKey) this.handlers.select(chosen.filter((u) => u.kind === unit.kind).map((u) => u.id));
          else this.handlers.select([unit.id]);
        });
        group.append(tile);
      }
      if (sorted.length > MAX_PORTRAITS) group.append(el('div', { class: 'more' }, `+${sorted.length - MAX_PORTRAITS}`));
      const list = el('div', { class: 'counts' });
      for (const [kind, count] of [...counts].sort((a, b) => a[0] - b[0])) {
        list.append(el('span', { class: 'count' }, `${count} ${UNIT_TYPES[kind]?.name ?? 'Unit'}`));
      }
      this.root.append(el('div', { class: 'info' }, el('div', { class: 'title' }, `${chosen.length} units`), list), group);
    }

    const grid = el('div', { class: 'buttons' });
    let nextSlot = 0;
    if (counts.has(unitKind('villager'))) {
      const have = resourcesOf(state.stats);
      const buildable = BUILDING_TYPES.map((type, kind) => ({ type, kind }))
        .filter(({ type }) => type.buildSlot >= 0)
        .sort((a, b) => a.type.buildSlot - b.type.buildSlot);
      for (const { type, kind } of buildable) {
        const locked = type.era > state.era;
        const note = locked ? `Needs the ${eraName(type.era)}` : '';
        grid.append(
          this.button(
            type.buildSlot,
            type.name,
            locked ? eraName(type.era) : costText(type.cost),
            !locked && canAfford(have, type.cost),
            () => this.handlers.build(kind),
            '',
            type.id,
            () => tooltipCard({ title: `Build ${type.name}`, hotkey: SLOT_LABELS[type.buildSlot] ?? '', cost: costText(type.cost), note, role: roleOf(type.id), stats: buildingStats(type) }),
          ),
        );
        nextSlot = Math.max(nextSlot, type.buildSlot + 1);
      }
    }

    // Abilities of the selected units, each once, showing the soonest any of them is ready.
    const abilities = new Map<AbilityType['id'], { ability: AbilityType; cooldown: number }>();
    for (const unit of chosen) {
      const ability = UNIT_TYPES[unit.kind]?.ability;
      if (!ability) continue;
      const known = abilities.get(ability.id);
      if (!known || unit.abilityCooldown < known.cooldown) abilities.set(ability.id, { ability, cooldown: unit.abilityCooldown });
    }
    for (const { ability, cooldown } of abilities.values()) {
      const note = cooldown > 0 ? `Ready in ${cooldown} s` : ability.range > 0 ? 'Click a spot' : 'Ready';
      const slot = nextSlot++;
      const what =
        ability.id === 'lightning'
          ? `Strikes a spot ${ability.range} tiles away: ${ability.damage ?? 0} damage to everything within ${ability.radius} tiles.`
          : `Nearby fighters (within ${ability.radius} tiles) do ${Math.round((ability.damageBonus ?? 0) * 100)}% more damage for ${ability.duration ?? 0} s.`;
      grid.append(
        this.button(slot, ability.name, note, cooldown === 0, () => this.handlers.ability(ability.id), 'ability', ability.id, () =>
          tooltipCard({ title: ability.name, hotkey: SLOT_LABELS[slot] ?? '', note, role: what, stats: [['Cooldown', `${ability.cooldown} s`]] }),
        ),
      );
    }
    if (grid.childElementCount > 0) this.root.append(grid);

    const stop = el('button', { type: 'button', class: 'stop', title: 'Stop (S)' }, 'Stop');
    stop.addEventListener('click', () => this.handlers.stop());
    this.root.append(stop);
  }

  private showBuilding(building: BuildingSnapshot, state: PanelState): void {
    const type = buildingType(building.kind);
    const maxHp = buildingMaxHp(building);
    if (building.owner !== this.myId) {
      this.showOwner(type.id, type.name, building.owner, building.hp, maxHp, buildingStats(type).filter(([label]) => label === 'Attack' || label === 'Trains'));
      return;
    }
    const color = this.players.find((p) => p.id === this.myId)?.color ?? 0xffffff;
    const info = el(
      'div',
      { class: 'info' },
      el('div', { class: 'title' }, type.name),
      healthBar(maxHp > 0 ? building.hp / maxHp : 1),
      el('div', { class: 'detail health' }, healthText(building.hp, maxHp)),
    );
    this.root.append(el('div', { class: 'card' }, portrait(this.art, type.id, type.name, color), info));

    if (building.built < 1000) {
      info.append(el('div', { class: 'detail' }, `Under construction: ${Math.floor(building.built / 10)}%`));
      return;
    }
    if (type.housing > 0) info.append(el('div', { class: 'detail' }, `Houses ${type.housing}`));
    if (type.dropOff) info.append(el('div', { class: 'detail' }, 'Drop-off for all resources'));
    if (type.produces) info.append(el('div', { class: 'detail' }, 'Right-click with a villager to farm it'));
    if (type.attack) info.append(el('div', { class: 'detail' }, `Shoots enemies within ${type.attack.range} tiles`));
    if (type.wall) info.append(el('div', { class: 'detail' }, 'Blocks the way'));

    const nextEra = type.advancesEra ? ERAS.find((era) => era.number === state.era + 1) : undefined;
    if (type.trains.length === 0 && !nextEra) return;

    const have = resourcesOf(state.stats);
    const grid = el('div', { class: 'buttons' });
    const advancing = building.advance !== undefined;
    type.trains.forEach((id, slot) => {
      const kind = unitKind(id);
      const unit = UNIT_TYPES[kind];
      if (!unit) return;
      let note = costText(unit.cost);
      let enabled = canAfford(have, unit.cost);
      if (unit.era > state.era) {
        note = eraName(unit.era);
        enabled = false;
      } else if (unit.hero && state.hasHero(kind)) {
        note = 'Only one at a time';
        enabled = false;
      }
      const locked = unit.era > state.era;
      grid.append(
        this.button(slot, unit.name, note, enabled, (count) => this.handlers.train(building.id, kind, unit.hero ? 1 : count), '', unit.id, () =>
          tooltipCard({
            title: `Train ${unit.name}`,
            hotkey: SLOT_LABELS[slot] ?? '',
            cost: `${costText(unit.cost)}  (${unit.trainTime} s)`,
            note: locked ? `Needs the ${eraName(unit.era)}` : unit.hero ? 'Only one at a time' : 'Shift-click to train 5',
            role: roleOf(unit.id),
            stats: [['Health', String(unit.hp)], ...unitStats(unit)],
          }),
        ),
      );
    });
    if (nextEra && !advancing) {
      grid.append(
        this.button(
          type.trains.length,
          `Advance to ${nextEra.name}`,
          costText(nextEra.advanceCost),
          canAfford(have, nextEra.advanceCost),
          () => this.handlers.advance(building.id),
          'advance',
          `era_${nextEra.number}`,
          () =>
            tooltipCard({
              title: `Advance to the ${nextEra.name} era`,
              hotkey: SLOT_LABELS[type.trains.length] ?? '',
              cost: `${costText(nextEra.advanceCost)}  (${nextEra.advanceTime} s)`,
              role: 'Unlocks new units and buildings, and gives your buildings their new look.',
            }),
        ),
      );
    }
    this.root.append(grid);

    const queue = building.queue ?? [];
    const queueBox = el('div', { class: 'queue' });
    if (advancing && nextEra) {
      const cancel = el('button', { type: 'button', class: 'chip secondary', title: 'Cancel (refunded in full)' }, 'Cancel');
      cancel.addEventListener('click', () => this.handlers.cancelAdvance(building.id));
      const fill = el('div', { class: 'fill advance' });
      this.progressFill = fill;
      this.progressOf = 'advance';
      queueBox.append(
        el('div', { class: 'detail' }, `Advancing to the ${nextEra.name} era`),
        el('div', { class: 'progress' }, fill),
        el('div', { class: 'chips' }, cancel),
      );
      if (queue.length > 0) queueBox.append(el('div', { class: 'detail' }, 'Training waits until then'));
    } else if (queue.length === 0) {
      queueBox.append(el('div', { class: 'detail' }, 'Right-click the map to set a rally point'));
    } else {
      const chips = el('div', { class: 'chips' });
      queue.forEach((kind, index) => {
        const chip = el('button', { type: 'button', class: 'chip secondary', title: 'Click to cancel' }, UNIT_TYPES[kind]?.name ?? '?');
        chip.addEventListener('click', () => this.handlers.cancel(building.id, index));
        chips.append(chip);
      });
      const fill = el('div', { class: 'fill' });
      this.progressFill = fill;
      this.progressOf = 'train';
      queueBox.append(chips, el('div', { class: 'progress' }, fill));
      const stats = state.stats;
      if (stats && stats[3] >= stats[4] && (building.train ?? 0) >= 1000) {
        queueBox.append(el('div', { class: 'detail warning' }, 'Population full: build a Hut'));
      }
    }
    this.root.append(queueBox);
  }

  private button(
    slot: number,
    name: string,
    note: string,
    enabled: boolean,
    action: (count: number) => void,
    extraClass = '',
    iconId = '',
    tip: (() => HTMLElement) | null = null,
  ): HTMLButtonElement {
    const icon = iconId ? this.art.icon(iconId) : null;
    const button = el(
      'button',
      { type: 'button', class: `action ${extraClass} ${icon ? 'with-icon' : ''}`.trim() },
      el('span', { class: 'key' }, SLOT_LABELS[slot] ?? ''),
      el('span', { class: 'name' }, name),
      el('span', { class: 'cost' }, note),
    );
    if (icon) button.prepend(el('img', { class: 'icon', src: icon, alt: '', draggable: 'false' }));
    if (!tip) button.title = `${name} (${SLOT_LABELS[slot] ?? ''})`;
    this.tips[slot] = tip;
    this.tipButtons[slot] = button;
    button.addEventListener('mouseenter', () => {
      this.hoveredSlot = slot;
      this.showTip(slot);
    });
    button.addEventListener('mouseleave', () => {
      if (this.hoveredSlot === slot) this.hoveredSlot = -1;
      this.showTip(-1);
    });
    button.style.gridColumn = String((slot % SLOTS_PER_ROW) + 1);
    button.style.gridRow = String(Math.floor(slot / SLOTS_PER_ROW) + 1);
    button.disabled = !enabled;
    const run = (count: number) => {
      if (!button.disabled) action(count);
    };
    button.addEventListener('click', (event) => run(event.shiftKey ? 5 : 1));
    this.slots[slot] = run;
    return button;
  }

  /** Shows the hover card for a button slot above that button (-1 hides it). */
  private showTip(slot: number): void {
    const make = slot >= 0 ? this.tips[slot] : null;
    const button = slot >= 0 ? this.tipButtons[slot] : null;
    if (!make || !button) {
      this.tip.style.display = 'none';
      return;
    }
    this.tip.replaceChildren(make());
    this.tip.style.display = '';
    const panel = this.root.getBoundingClientRect();
    const rect = button.getBoundingClientRect();
    this.tip.style.left = `${Math.max(0, rect.left - panel.left)}px`;
  }

  private onKey(event: KeyboardEvent): void {
    if (!this.canUseHotkeys() || event.ctrlKey || event.altKey || event.metaKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;
    if (event.code === 'KeyS') {
      this.handlers.stop();
      event.preventDefault();
      return;
    }
    const slot = SLOT_KEYS.indexOf(event.code);
    const run = slot >= 0 ? this.slots[slot] : null;
    if (run) {
      run(event.shiftKey ? 5 : 1);
      event.preventDefault();
    }
  }
}

function healthText(hp: number, max: number): string {
  return `Health ${Math.max(0, hp)} / ${Math.round(max)}`;
}
