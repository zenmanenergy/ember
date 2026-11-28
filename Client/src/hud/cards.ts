// Unit and building cards: portraits, one-line roles, and the stat lines
// shown in the selection panel and in button tooltips. Numbers come from the
// shared game data, so they always match what the server simulates.

import { RESOURCE_TYPES, UNIT_TYPES } from '@ember/shared';
import type { BuildingType, Cost, UnitType } from '@ember/shared';
import type { Art } from '../assets/art';
import { cssColor, el } from './dom';

/** What each unit and building is for, in a line. */
const ROLES: Record<string, string> = {
  villager: 'Gathers food, wood and stone, builds and repairs. Fights only in a pinch.',
  club_fighter: 'Sturdy melee fighter. Good against buildings.',
  rock_thrower: 'Throws rocks from a distance. Fragile up close.',
  runner: 'Very fast scout with a long view. Weak in a fight.',
  spear_fighter: 'Melee fighter. Strong against animals and the Chieftain.',
  axe_warrior: 'Heavy melee fighter with armor.',
  bow_hunter: 'Shoots arrows from a long range.',
  shaman: 'Heals nearby units. Calls a lightning strike.',
  chieftain: 'Hero: one at a time. War Cry makes nearby fighters hit harder.',
  deer: 'Wild animal. Villagers hunt it for food.',
  hearth: 'Your tribe\'s center. Trains villagers, takes any resource, advances the era.',
  hut: 'Houses more of your tribe.',
  stockpile: 'Drop-off point for every resource. Build it near the work.',
  garden: 'Villagers farm it for a steady trickle of food.',
  warrior_camp: 'Trains fighters.',
  hunter_lodge: 'Trains bow hunters.',
  shrine: 'Trains shamans and the Chieftain.',
  watchtower: 'Shoots arrows at enemies in range.',
  palisade: 'Log wall. Drag to build a line.',
};

export function roleOf(id: string): string {
  return ROLES[id] ?? '';
}

export function costText(cost: Cost): string {
  return RESOURCE_TYPES.filter((type) => (cost[type] ?? 0) > 0)
    .map((type) => `${cost[type]} ${type}`)
    .join('  ');
}

/** Stat lines for a unit type: [label, value]. */
export function unitStats(type: UnitType, damageBonus = 0): Array<[string, string]> {
  const lines: Array<[string, string]> = [];
  if (type.attack) {
    const damage = Math.round(type.attack.damage * (1 + damageBonus) * 10) / 10;
    const reach = type.attack.projectileSpeed ? `range ${type.attack.range}` : 'melee';
    lines.push(['Attack', `${damage} every ${type.attack.cooldown} s, ${reach}`]);
  }
  lines.push(['Armor', String(type.armor)]);
  lines.push(['Speed', `${type.speed} tiles/s`]);
  lines.push(['Sight', `${type.sight} tiles`]);
  if (type.gather) {
    lines.push(['Gathers', RESOURCE_TYPES.map((r) => `${r} ${type.gather?.[r] ?? 0}/s`).join(', ')]);
  }
  if (type.heal) lines.push(['Heals', `${type.heal.amount} every ${type.heal.cooldown} s`]);
  if (type.ability) lines.push(['Ability', `${type.ability.name} (every ${type.ability.cooldown} s)`]);
  return lines;
}

export function buildingStats(type: BuildingType): Array<[string, string]> {
  const lines: Array<[string, string]> = [['Health', String(type.hp)], ['Size', `${type.size} × ${type.size} tiles`]];
  if (type.housing > 0) lines.push(['Houses', String(type.housing)]);
  if (type.produces) lines.push(['Produces', `${type.produces.resource}, up to ${type.produces.maxGatherers} villagers`]);
  if (type.attack) lines.push(['Attack', `${type.attack.damage} every ${type.attack.cooldown} s, range ${type.attack.range}`]);
  if (type.trains.length > 0) {
    lines.push(['Trains', type.trains.map((id) => UNIT_TYPES.find((u) => u.id === id)?.name ?? id).join(', ')]);
  }
  lines.push(['Build time', `${type.buildTime} s`]);
  return lines;
}

/** Initials for a portrait with no art ("Club Fighter" gives "CF"). */
function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words.slice(0, 2).map((w) => w[0]) : [name.slice(0, 2)]).join('').toUpperCase();
}

/**
 * A portrait: the UI icon art when it exists, otherwise a dark tile with the
 * initials. A team color, when given, shows as the border.
 */
export function portrait(art: Art, id: string, name: string, color: number | null, size: 'big' | 'small' = 'big'): HTMLElement {
  const box = el('div', { class: `portrait ${size}` });
  if (color !== null) box.style.borderColor = cssColor(color);
  const url = art.icon(id);
  if (url) box.append(el('img', { src: url, alt: name, draggable: 'false' }));
  else box.append(el('span', { class: 'initials' }, initials(name)));
  return box;
}

/** A thin health bar element (fraction 0 to 1). */
export function healthBar(fraction: number): HTMLElement {
  const fill = el('div', { class: 'fill' });
  const clamped = Math.max(0, Math.min(1, fraction));
  fill.style.width = `${(clamped * 100).toFixed(1)}%`;
  fill.style.background = clamped > 0.6 ? '#5fd35f' : clamped > 0.3 ? '#e8c040' : '#e05040';
  return el('div', { class: 'hp-bar' }, fill);
}

/** A stat list as a small two-column grid. */
export function statList(lines: Array<[string, string]>): HTMLElement {
  const list = el('div', { class: 'stats' });
  for (const [label, value] of lines) list.append(el('span', { class: 'label' }, label), el('span', { class: 'value' }, value));
  return list;
}

/** Tooltip content for a train, build or ability button. */
export function tooltipCard(options: {
  title: string;
  hotkey: string;
  cost?: string;
  note?: string;
  role?: string;
  stats?: Array<[string, string]>;
}): HTMLElement {
  const card = el('div', { class: 'tip-card' });
  card.append(el('div', { class: 'tip-title' }, options.title, el('span', { class: 'tip-key' }, options.hotkey)));
  if (options.cost) card.append(el('div', { class: 'tip-cost' }, options.cost));
  if (options.note) card.append(el('div', { class: 'tip-note' }, options.note));
  if (options.role) card.append(el('div', { class: 'tip-role' }, options.role));
  if (options.stats && options.stats.length > 0) card.append(statList(options.stats));
  return card;
}
