// Bottom-center panel for the current selection.
//   One unit:       its card: portrait, health, what it carries, its stats
//   Several units:  a portrait per unit with a health bar (click one to select
//                   just it, Shift-click to drop it), counts by type
//   Your units:     the build menu when villagers are selected, ability
//                   buttons (Lightning, War Cry), Stop (P)
//   Your building:  its card, construction progress, or train and research
//                   buttons, the queue (click to cancel) and progress; town
//                   buildings also have their upgrade (Settlement to Town
//                   Center to Capitol) and Advance to the next era
//   Enemy things:   card with owner and health
//   Wild animals:   card, or food left on a carcass
// Buttons sit in rows of five (three rows a page; More shows the next page),
// each with its icon and its hotkey letter
// (a letter from its name, as in Empire Earth: see input/hotkey-map.ts);
// hovering one shows a card with its cost, role and stats.
// Shift-click (or Shift + key) trains 5. Things from a later era show which era they need.
// The panel only rebuilds when something it shows changes.

import {
  STATS_POPULATION,
  STATS_POPULATION_CAP,
  BUILDING_TYPES,
  ERAS,
  MAX_IMPROVEMENTS,
  NATURE,
  RESEARCH_QUEUE_BASE,
  TECHS,
  UNIT_TYPES,
  buildingType,
  canAfford,
  eraInfo,
  improveCost,
  improvementCount,
  queueItem,
  queueItemTime,
  techIndex,
  unitKind,
} from '@ember/shared';
import type { AbilityType, BuildingSnapshot, Cost, MatchPlayer, PlayerResearch, PlayerStats, Resources, Tech } from '@ember/shared';
import { buildingMaxHp } from '../render/building-layer';
import type { UnitView } from '../net/snapshot-store';
import type { Art } from '../assets/art';
import { cssColor, el } from './dom';
import { buildingStats, costText, healthBar, portrait, roleOf, statList, tooltipCard, unitStats } from './cards';
import { ABILITY_KEYS, ADVANCE_KEY, MORE_KEY, UNLOAD_KEY, UPGRADE_KEY, BUILD_KEYS, KeyAssigner, TRAIN_KEYS, letterOf } from '../input/hotkey-map';

/** Most portraits shown for a group selection. */
const MAX_PORTRAITS = 24;

const SLOTS_PER_ROW = 5;
/** Button slots on one page (the last one is More when there are more pages). */
const SLOTS_PER_PAGE = 15;

/** One button before it is laid out on a page. */
interface Entry {
  name: string;
  note: string;
  enabled: boolean;
  action: (count: number) => void;
  extraClass: string;
  iconId: string;
  /** Hotkey it would like (else a letter of its name). */
  key: string | undefined;
  tip: ((key: string) => HTMLElement) | null;
}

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
  /** Loaded transports put everyone ashore at the nearest coast. */
  unload(): void;
  research(buildingId: number, tech: number): void;
  /** Settlement to Town Center, Town Center to Capitol. */
  upgrade(buildingId: number): void;
}

export interface PanelState {
  version: number;
  selected: ReadonlySet<number>;
  building: BuildingSnapshot | null;
  units: Map<number, UnitView>;
  stats: PlayerStats | null;
  /** Your current era. */
  era: number;
  /** True if you already have this hero (or one of its line), alive or in training. */
  hasHero(kind: number): boolean;
  /** Your research. */
  research: PlayerResearch;
  /** Anyone's research (it is public), for enemy unit cards. */
  researchOf(playerId: number): PlayerResearch;
  eraOf(playerId: number): number;
}

function resourcesOf(stats: PlayerStats | null): Resources {
  return { food: stats?.[0] ?? 0, wood: stats?.[1] ?? 0, stone: stats?.[2] ?? 0, gold: stats?.[3] ?? 0, iron: stats?.[4] ?? 0 };
}

/** What an ability does, for its tooltip. */
function abilityText(ability: AbilityType): string {
  switch (ability.id) {
    case 'lightning':
      return `Strikes a spot ${ability.range} tiles away: ${ability.damage ?? 0} damage to everything within ${ability.radius} tiles.`;
    case 'warcry':
      return `Nearby fighters (within ${ability.radius} tiles) do ${Math.round((ability.damageBonus ?? 0) * 100)}% more damage for ${ability.duration ?? 0} s.`;
    case 'shield_wall':
      return `Your units within ${ability.radius} tiles get +${ability.armorBonus ?? 0} armor against everything for ${ability.duration ?? 0} s.`;
    case 'rally':
      return `Your units within ${ability.radius} tiles get back ${Math.round((ability.healFraction ?? 0) * 100)}% of their health at once.`;
    case 'plague':
      return `Enemies within ${ability.radius} tiles of a spot up to ${ability.range} tiles away lose ${ability.damagePerSecond ?? 0} health a second for ${ability.duration ?? 0} s.`;
    case 'convert':
      return `Click an enemy unit up to ${ability.range} tiles away: it joins your side. Heroes can't be converted, nor units near their University.`;
    case 'battle_cry':
      return `Enemies within ${ability.radius} tiles do ${Math.round((ability.damagePenalty ?? 0) * 100)}% less damage for ${ability.duration ?? 0} s.`;
  }
}

/** What a queue entry is called on its chip. */
function queueName(entry: number): string {
  const item = queueItem(entry);
  if (item.type === 'unit') return UNIT_TYPES[item.kind]?.name ?? '?';
  if (item.type === 'tech') return item.tech.name;
  return `To ${buildingType(item.kind).name}`;
}

/** The building kind this one upgrades into, or -1. */
function upgradeOf(kind: number): number {
  const id = buildingType(kind).id;
  return BUILDING_TYPES.findIndex((type) => type.upgradeOf === id);
}

function eraName(era: number): string {
  return `${eraInfo(era)?.name ?? `Era ${era}`} era`;
}

export class SelectionPanel {
  readonly root: HTMLDivElement;
  private shownKey = '';
  private slots: Array<((count: number) => void) | null> = [];
  /** Hotkey letter of each button slot. */
  private keys: string[] = [];
  private keyAssigner = new KeyAssigner();
  private progressFill: HTMLDivElement | null = null;
  private progressOf: 'train' | 'advance' = 'train';
  /** Page of buttons shown, and the selection it belongs to. */
  private page = 0;
  private pageOwner = '';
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
      return `b${b.id}|${b.kind}|${b.built}|${b.hp}|${b.maxHp}|${(b.queue ?? []).join('.')}|${b.advance !== undefined}|${resources}|${state.era}|${heroes}|${state.research.list().length}|p${this.page}`;
    }
    const parts = [`u${state.version}`, resources, `${state.era}`, `${state.research.list().length}`, `p${this.page}`];
    if (state.selected.size === 1) {
      const unit = state.units.get([...state.selected][0] as number);
      if (unit) parts.push(`${unit.carryType}:${unit.carry}:${unit.hp}:${unit.carcass}:${unit.buffed}:${unit.flying}:${unit.parked}:${unit.parked ? unit.abilityCooldown : 0}`);
    } else {
      // Portrait health bars, in steps of a tenth so a battle doesn't rebuild every frame.
      let count = 0;
      for (const id of state.selected) {
        if (count++ >= MAX_PORTRAITS) break;
        const unit = state.units.get(id);
        if (unit) parts.push(`${id}:${Math.ceil((unit.hp / state.researchOf(unit.owner).unit(unit.kind).hp) * 10)}`);
      }
    }
    for (const id of state.selected) {
      const unit = state.units.get(id);
      if (unit && UNIT_TYPES[unit.kind]?.ability) parts.push(`c${unit.abilityCooldown}`);
    }
    return parts.join('|');
  }

  private rebuild(state: PanelState): void {
    const owner = state.building ? `b${state.building.id}:${state.building.kind}` : `u${[...state.selected].join(',')}`;
    if (owner !== this.pageOwner) {
      this.pageOwner = owner;
      this.page = 0;
    }
    this.root.replaceChildren();
    this.slots = [];
    this.keys = [];
    this.keyAssigner = new KeyAssigner();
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
      const theirs = type ? state.researchOf(first.owner).unit(first.kind) : undefined;
      this.showOwner(type?.id ?? '', type?.name ?? 'Unit', first.owner, first.hp, theirs?.hp ?? 0, theirs ? unitStats(theirs) : []);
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
      const type = UNIT_TYPES[first.kind] ? state.research.unit(first.kind) : undefined;
      const info = el('div', { class: 'info' }, el('div', { class: 'title' }, type?.name ?? 'Unit'));
      const improved = improvementCount(state.research.done, type ? (lineRootOf(type.id)) : '');
      if (improved > 0) info.append(el('div', { class: 'detail' }, `Improvements: ${improved} of ${MAX_IMPROVEMENTS}`));
      info.append(healthBar(first.hp / (type?.hp ?? 1)), el('div', { class: 'detail health' }, healthText(first.hp, type?.hp ?? 0)));
      if (first.carryType && first.carry > 0 && !type?.air) info.append(el('div', { class: 'detail' }, `Carrying ${first.carry} ${first.carryType}`));
      if (type?.transport) info.append(el('div', { class: 'detail' }, `${first.carry} of ${type.transport} aboard`));
      if (type?.air) {
        const where = !first.parked ? `In the air - fuel ${first.carry}%` : first.abilityCooldown > 0 ? `Rearming at the Airport: ${first.abilityCooldown} s` : 'Ready at the Airport: right-click to send it out';
        info.append(el('div', { class: 'detail' }, where));
      }
      if (first.buffed) info.append(el('div', { class: 'detail buffed' }, 'War cry: +40% damage'));
      if (first.shielded) info.append(el('div', { class: 'detail buffed' }, 'Shield wall: +3 armor'));
      if (first.plagued) info.append(el('div', { class: 'detail' }, 'Sick with plague'));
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
        tile.append(portrait(this.art, type?.id ?? '', type?.name ?? 'Unit', null, 'small'), healthBar(unit.hp / state.research.unit(unit.kind).hp));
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

    const entries: Entry[] = [];
    if (counts.has(unitKind('villager'))) {
      const have = resourcesOf(state.stats);
      const buildable = BUILDING_TYPES.map((type, kind) => ({ type, kind }))
        .filter(({ type }) => type.buildSlot >= 0 && !(type.retireEra !== undefined && state.era >= type.retireEra))
        .sort((a, b) => a.type.buildSlot - b.type.buildSlot);
      for (const { type, kind } of buildable) {
        const locked = type.era > state.era;
        const nearName = type.near ? (BUILDING_TYPES.find((b) => b.id === type.near?.id)?.name ?? type.near.id) : '';
        const note = locked ? `Needs the ${eraName(type.era)}` : type.near ? `Within ${type.near.range} tiles of a ${nearName}` : '';
        entries.push({
          name: type.name,
          note: locked ? eraName(type.era) : costText(type.cost),
          enabled: !locked && canAfford(have, type.cost),
          action: () => this.handlers.build(kind),
          extraClass: type.wonder ? 'wonder' : '',
          iconId: type.id,
          key: BUILD_KEYS[type.id],
          tip: (key) =>
            tooltipCard({ title: `Build ${type.name}`, hotkey: key, cost: costText(type.cost), note, role: roleOf(type.id), stats: buildingStats(type) }),
        });
      }
    }

    // Abilities of the selected units, each once, showing the soonest any of them is ready.
    const abilities = new Map<AbilityType['id'], { ability: AbilityType; cooldown: number }>();
    for (const unit of chosen) {
      const ability = UNIT_TYPES[unit.kind]?.ability ? state.research.unit(unit.kind).ability : undefined;
      if (!ability) continue;
      const known = abilities.get(ability.id);
      if (!known || unit.abilityCooldown < known.cooldown) abilities.set(ability.id, { ability, cooldown: unit.abilityCooldown });
    }
    for (const { ability, cooldown } of abilities.values()) {
      const note = cooldown > 0 ? `Ready in ${cooldown} s` : ability.range > 0 ? 'Click a spot' : 'Ready';
      const what = abilityText(ability);
      entries.push({
        name: ability.name,
        note,
        enabled: cooldown === 0,
        action: () => this.handlers.ability(ability.id),
        extraClass: 'ability',
        iconId: `ability_${ability.id}`,
        key: ABILITY_KEYS[ability.id],
        tip: (key) => tooltipCard({ title: ability.name, hotkey: key, note, role: what, stats: [['Cooldown', `${ability.cooldown} s`]] }),
      });
    }
    // Loaded transports: put everyone ashore.
    if (chosen.some((unit) => UNIT_TYPES[unit.kind]?.transport && unit.carry > 0)) {
      const note = 'At the nearest shore';
      entries.push({
        name: 'Unload',
        note,
        enabled: true,
        action: () => this.handlers.unload(),
        extraClass: 'ability',
        iconId: 'unload',
        key: UNLOAD_KEY,
        tip: (key) =>
          tooltipCard({ title: 'Unload', hotkey: key, note, role: 'Everyone aboard goes ashore. Or right-click a spot on land to unload there.', stats: [] }),
      });
    }
    this.layout(entries);

    const stop = el('button', { type: 'button', class: 'stop', title: 'Stop (P)' }, 'Stop');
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
    const stats = state.research.building(building.kind);
    if (type.housing > 0) info.append(el('div', { class: 'detail' }, `Houses ${type.housing}`));
    if (type.dropOff) info.append(el('div', { class: 'detail' }, type.dropOffOnly ? `Drop-off for ${type.dropOffOnly.join(' and ')}` : 'Drop-off for all resources'));
    if (type.dropBonus) info.append(el('div', { class: 'detail' }, `Stone, gold and iron dropped here count ${Math.round(type.dropBonus * 100)}% more`));
    if (type.produces) info.append(el('div', { class: 'detail' }, 'Right-click with a villager to farm it'));
    if (stats.attack) info.append(el('div', { class: 'detail' }, `Shoots enemies within ${stats.attack.range} tiles (${Math.round(stats.attack.damage * 10) / 10} damage)`));
    if (type.wall) info.append(el('div', { class: 'detail' }, 'Blocks the way'));
    if (type.gate) info.append(el('div', { class: 'detail' }, 'Lets your units through, blocks everyone else'));
    if (stats.heal) info.append(el('div', { class: 'detail' }, `Heals your units within ${stats.heal.range} tiles`));
    if (stats.protects) info.append(el('div', { class: 'detail' }, `Your units within ${stats.protects} tiles can't be converted`));
    if (stats.recharges) info.append(el('div', { class: 'detail' }, `Priests within ${stats.recharges} tiles recharge twice as fast`));
    if (type.wonder) info.append(el('div', { class: 'detail' }, roleOf(type.id)));

    const have = resourcesOf(state.stats);
    const advancing = building.advance !== undefined;
    const queue = building.queue ?? [];
    const entries: Entry[] = [];

    // Units it trains now; the next era's base units show locked. Upgrades not yet researched show as research instead.
    for (const id of type.trains) {
      const kind = unitKind(id);
      const base = UNIT_TYPES[kind];
      if (!base) continue;
      const trainable = state.research.canTrain(kind, state.era);
      const nextEra = base.era === state.era + 1 && !base.upgradeOf;
      if (!trainable && !nextEra) continue;
      const unit = state.research.unit(kind);
      let note = costText(unit.cost);
      let enabled = canAfford(have, unit.cost);
      if (!trainable) {
        note = eraName(unit.era);
        enabled = false;
      } else if (unit.hero && state.hasHero(kind)) {
        note = 'Only one at a time';
        enabled = false;
      }
      entries.push({
        name: unit.name,
        note,
        enabled,
        action: (count) => this.handlers.train(building.id, kind, unit.hero ? 1 : count),
        extraClass: '',
        iconId: unit.id,
        key: TRAIN_KEYS[unit.id],
        tip: (key) =>
          tooltipCard({
            title: `Train ${unit.name}`,
            hotkey: key,
            cost: `${costText(unit.cost)}  (${unit.trainTime} s)`,
            note: !trainable ? `Needs the ${eraName(unit.era)}` : unit.hero ? 'Only one at a time' : 'Shift-click to train 5',
            role: roleOf(unit.id),
            stats: [['Health', String(Math.round(unit.hp))], ...(unit.pop && unit.pop > 1 ? [['Population', String(unit.pop)] as [string, string]] : []), ...unitStats(unit)],
          }),
      });
    }

    // Research here: what isn't done or queued and whose requirement is met (or queued here first).
    const queuedTechs = new Set(queue.filter((entry) => entry >= RESEARCH_QUEUE_BASE && entry < RESEARCH_QUEUE_BASE + TECHS.length).map((e) => e - RESEARCH_QUEUE_BASE));
    TECHS.forEach((tech, index) => {
      if (!tech.buildings.includes(type.id) || state.research.has(index) || queuedTechs.has(index)) return;
      if (tech.era > state.era + 1) return;
      if (tech.requires) {
        const need = techIndex(tech.requires);
        if (!state.research.has(need) && !queuedTechs.has(need)) return;
      }
      let cost: Cost = tech.cost;
      if (tech.kind === 'improve') {
        const root = tech.unit ?? '';
        const queuedHere = [...queuedTechs].filter((i) => TECHS[i]?.kind === 'improve' && TECHS[i]?.unit === root).length;
        const had = improvementCount(state.research.done, root) + queuedHere;
        if (had >= MAX_IMPROVEMENTS) return;
        cost = improveCost(tech, had);
        // Improvements of a line nobody here can train yet are left out.
        if (!type.trains.some((id) => lineRootOf(id) === root && state.research.canTrain(unitKind(id), state.era) || lineRootOf(id) === root && UNIT_TYPES[unitKind(id)]?.era === state.era)) return;
      }
      const locked = tech.era > state.era;
      entries.push({
        name: tech.name,
        note: locked ? eraName(tech.era) : costText(cost),
        enabled: !locked && canAfford(have, cost),
        action: () => this.handlers.research(building.id, index),
        extraClass: 'research',
        iconId: `tech_${tech.kind === 'improve' ? `improve_${tech.stat}` : tech.id}`,
        key: undefined,
        tip: (key) => techCard(tech, key, cost, locked),
      });
    });

    // Settlement to Town Center, Town Center to Capitol.
    const upgrade = upgradeOf(building.kind);
    const queuedUpgrade = queue.some((entry) => queueItem(entry).type === 'upgrade');
    if (upgrade >= 0 && !queuedUpgrade) {
      const target = buildingType(upgrade);
      const cost = target.upgradeCost ?? target.cost;
      const locked = target.era > state.era;
      if (target.era <= state.era + 1) {
        entries.push({
          name: `Upgrade to ${target.name}`,
          note: locked ? eraName(target.era) : costText(cost),
          enabled: !locked && canAfford(have, cost),
          action: () => this.handlers.upgrade(building.id),
          extraClass: 'advance',
          iconId: target.id,
          key: UPGRADE_KEY,
          tip: (key) =>
            tooltipCard({
              title: `Upgrade to ${target.name}`,
              hotkey: key,
              cost: `${costText(cost)}  (${target.upgradeTime ?? 30} s)`,
              note: locked ? `Needs the ${eraName(target.era)}` : 'Keeps working while it upgrades',
              role: roleOf(target.id),
              stats: buildingStats(target),
            }),
        });
      }
    }

    const nextEra = type.advancesEra ? ERAS.find((era) => era.number === state.era + 1) : undefined;
    if (nextEra && !advancing) {
      entries.push({
        name: `Advance to ${nextEra.name}`,
        note: costText(nextEra.advanceCost),
        enabled: canAfford(have, nextEra.advanceCost),
        action: () => this.handlers.advance(building.id),
        extraClass: 'advance',
        iconId: `era_${nextEra.number}`,
        key: ADVANCE_KEY,
        tip: (key) =>
          tooltipCard({
            title: `Advance to the ${nextEra.name} era`,
            hotkey: key,
            cost: `${costText(nextEra.advanceCost)}  (${nextEra.advanceTime} s)`,
            role: 'Unlocks new units, buildings and research, and gives your buildings their new look.',
          }),
      });
    }
    if (entries.length === 0 && queue.length === 0 && !advancing) return;
    this.layout(entries);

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
        const chip = el('button', { type: 'button', class: 'chip secondary', title: 'Click to cancel (refunded in full)' }, queueName(kind));
        chip.addEventListener('click', () => this.handlers.cancel(building.id, index));
        chips.append(chip);
      });
      const fill = el('div', { class: 'fill' });
      this.progressFill = fill;
      this.progressOf = 'train';
      queueBox.append(chips, el('div', { class: 'progress' }, fill));
      const player = state.stats;
      const first = queue[0] as number;
      if (player && queueItem(first).type === 'unit' && player[STATS_POPULATION] >= player[STATS_POPULATION_CAP] && (building.train ?? 0) >= 1000) {
        queueBox.append(el('div', { class: 'detail warning' }, 'Population full: build a House'));
      }
    }
    this.root.append(queueBox);
  }

  /** Lays out this page of buttons (with More when there are more pages). */
  private layout(entries: Entry[]): void {
    if (entries.length === 0) return;
    const pages = entries.length <= SLOTS_PER_PAGE ? 1 : Math.ceil(entries.length / (SLOTS_PER_PAGE - 1));
    if (this.page >= pages) this.page = 0;
    const perPage = pages === 1 ? SLOTS_PER_PAGE : SLOTS_PER_PAGE - 1;
    const shown = entries.slice(this.page * perPage, (this.page + 1) * perPage);
    const grid = el('div', { class: 'buttons' });
    // More first, so it keeps its letter on every page.
    const moreKey = pages > 1 ? this.keyAssigner.take(MORE_KEY, 'More') : '';
    shown.forEach((entry, slot) => {
      const key = this.keyAssigner.take(entry.key, entry.name);
      this.keys[slot] = key;
      const tip = entry.tip;
      grid.append(this.button(slot, entry.name, entry.note, entry.enabled, entry.action, entry.extraClass, entry.iconId, tip ? () => tip(key) : null));
    });
    if (pages > 1) {
      const slot = SLOTS_PER_PAGE - 1;
      this.keys[slot] = moreKey;
      grid.append(
        this.button(slot, 'More', `Page ${this.page + 1} of ${pages}`, true, () => {
          this.page = (this.page + 1) % pages;
          this.shownKey = '';
        }, 'more', ''),
      );
    }
    this.root.append(grid);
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
      el('span', { class: 'key' }, this.keys[slot] ?? ''),
      el('span', { class: 'name' }, name),
      el('span', { class: 'cost' }, note),
    );
    if (icon) button.prepend(el('img', { class: 'icon', src: icon, alt: '', draggable: 'false' }));
    if (!tip) button.title = `${name} (${this.keys[slot] ?? ''})`;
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
    const letter = letterOf(event);
    if (!letter) return;
    if (letter === 'P') {
      this.handlers.stop();
      event.preventDefault();
      return;
    }
    const slot = letter ? this.keys.indexOf(letter) : -1;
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

/** Root unit id of a unit's line ("club_fighter" for the Maceman). */
function lineRootOf(id: string): string {
  let current = UNIT_TYPES.find((type) => type.id === id);
  while (current?.upgradeOf) {
    const previous = UNIT_TYPES.find((type) => type.id === current?.upgradeOf);
    if (!previous) break;
    current = previous;
  }
  return current?.id ?? id;
}

/** Hover card for a research button. */
function techCard(tech: Tech, key: string, cost: Cost, locked: boolean): HTMLElement {
  const kind = tech.kind === 'upgrade' ? 'Upgrade' : tech.kind === 'improve' ? 'Improve' : 'Research';
  return tooltipCard({
    title: `${kind}: ${tech.name}`,
    hotkey: key,
    cost: `${costText(cost)}  (${tech.time} s)`,
    note: locked ? `Needs the ${eraName(tech.era)}` : tech.requires ? `After ${TECHS.find((t) => t.id === tech.requires)?.name ?? tech.requires}` : '',
    role: tech.description,
  });
}
