// Unit and building cards: portraits, one-line roles, and the stat lines
// shown in the selection panel and in button tooltips. Numbers come from the
// shared game data, so they always match what the server simulates.

import { BUILDING_TYPES, DAMAGE_TYPES, ERAS, RESOURCE_TYPES, UNIT_TYPES } from '@ember/shared';
import type { BuildingType, Cost, UnitClass, UnitType } from '@ember/shared';
import type { Art } from '../assets/art';
import { cssColor, el } from './dom';

/** What each unit and building is for, in a line. */
const ROLES: Record<string, string> = {
  villager: 'Gathers food, wood, stone, gold and iron, builds and repairs. Fights only in a pinch.',
  war_dog: 'Fast scout with a long view. Spots stealthy units such as Vikings. Cannot attack.',
  club_fighter: 'Cheap club swinger, the first shock infantry.',
  rock_thrower: 'Throws rocks from a distance, the first ranged unit.',
  priest: 'Convert: wins an enemy unit over to your side. Heroes can\'t be converted.',
  prophet: 'Plague: enemies in a circle sicken and lose health for a while. Takes 5 population.',
  spear_fighter: 'Spear infantry, the answer to riders.',
  brute: 'Huge club made for walls and buildings, and nothing else.',
  slinger: 'Cheap stones at range.',
  mace_fighter: 'Copper mace. Upgrade of the Clubman.',
  bowman: 'Bow at long range. Upgrade of the Slinger.',
  javelin_thrower: 'Throws javelins at short range. Hard on shock infantry.',
  horseman: 'Fast rider with a sword. Takes 2 population.',
  chieftain: 'Warrior hero: one at a time. War Cry makes nearby fighters hit harder. Becomes the Warlord in the Dark age.',
  general: 'Strategist hero: one at a time. Heals nearby units; Battle Cry weakens enemies nearby. Becomes the Marshal in the Dark age.',
  barbarian: 'Axe fighter who walks through forests.',
  raider: 'Viking: unseen until enemies are close, unless a Canine Scout is near.',
  pilum_thrower: 'Heavier javelins. Upgrade of the Javelin Thrower.',
  composite_bow: 'Stronger bow, longer range.',
  crossbowman: 'Bolts that punch through anyone on foot.',
  cataphract: 'Armored rider. Upgrade of the Horseman.',
  persian_cavalry: 'Heavy rider with a big punch.',
  king: 'Warlord hero: one at a time. War Cry makes nearby fighters hit harder.',
  marshal: 'Marshal hero: one at a time. Heals nearby units; Battle Cry weakens enemies nearby.',
  phalanx: 'Spear and shield.',
  short_sword: 'Sword and shield.',
  chariot_archer: 'Shoots from a chariot.',
  elephant_archer: 'Archers on an elephant: tough and far-reaching.',
  lancer: 'Bronze cavalry with lances.',
  war_elephant: 'Very tough, crushes buildings and siege.',
  stone_thrower: 'Light siege thrower that hits everything where it lands.',
  siege_tower: 'Carries 8 soldiers over enemy walls.',
  catapult: 'Throws boulders a long way. Hurts everything where it lands; helpless up close.',
  ram: 'Batters buildings and walls, and nothing else.',
  pikeman: 'Long pike. The best answer to riders.',
  long_sword: 'Long blade and shield.',
  long_bow: 'Longest-range bow on foot.',
  knight: 'Armored rider. Upgrade of the Bronze Cavalry.',
  cavalry_archer: 'Fast mounted archer.',
  ballista: 'Bolt thrower: long range, hard on infantry.',
  heavy_siege_tower: 'Carries more soldiers over enemy walls.',
  trebuchet: 'Out-ranges every tower and flattens buildings. Needs guarding.',
  heavy_ram: 'Bigger ram. Buildings and walls only.',
  deer: 'Wild animal. Villagers hunt it for food.',
  // Renaissance to World War I
  arquebus: 'The first gunman: slow to reload, but each shot hurts. Gun damage.',
  musketeer: 'Musket infantry. Upgrade of the Arquebus.',
  grenadier: 'Faster-firing gunman. Upgrade of the Musketeer.',
  doughboy: 'World War I rifleman. Upgrade of the Grenadier.',
  halberdier: 'Halberd: the last and best answer to riders. Upgrade of the Pikeman.',
  partisan: 'Cheap gunman with weak shots.',
  hand_cannoneer: 'A small cannon carried on foot: slow, heavy shots that hurt everything.',
  trench_mortar: 'Lobs shells over the lines. Upgrade of the Hand Cannoneer.',
  elite_guard: 'Fast-firing guard that cuts down other gunmen.',
  sharpshooter: 'Long-range shot that kills a foot soldier in one hit. Weak against riders and guns.',
  sniper: 'Kills a foot soldier in one shot from far away. Upgrade of the Sharpshooter.',
  machine_gun: 'A stream of bullets that mows down infantry. Useless against tanks.',
  grenade_launcher: 'Weak against men, but cracks tanks.',
  royal_cuirassier: 'Armored rider, hard to stop with guns. Upgrade of the Cataphract.',
  imperial_cuirassier: 'Heavier cuirassier. Upgrade of the Royal Cuirassier.',
  carabineer: 'Rider with a carbine. Upgrade of the Persian Cavalry.',
  dragoon: 'Mounted gunman. Upgrade of the Carabineer.',
  basilisk: 'Great siege cannon: flattens buildings and anything where its ball lands. Upgrade of the Trebuchet.',
  serpentine: 'Heavier siege cannon. Upgrade of the Basilisk.',
  howitzer: 'Heavy gun that out-ranges towers. Upgrade of the Serpentine.',
  culverin: 'Field cannon, hard on men and riders. Upgrade of the Ballista.',
  bronze_cannon: 'Heavier field cannon. Upgrade of the Culverin.',
  bombard: 'The longest-range gun yet, for walls and armies alike.',
  artillery: 'Long-range guns that pound anything. Upgrade of the Bombard.',
  at_gun: 'Anti-tank gun: the answer to heavy tanks.',
  light_tank: 'Tank that shrugs off rifles and crushes infantry.',
  heavy_tank: 'Tank built to kill other tanks.',
  flak_halftrack: 'Anti-aircraft halftrack: shoots only at planes.',
  fighter: 'Plane: hunts other planes, can\'t hit the ground. Built at the Airport, flies sorties, lands to refuel.',
  fighter_bomber: 'Plane that strafes units on the ground and fights planes, weakly. Lands to refuel.',
  bomber: 'Plane with a load of bombs for buildings and armies. Flies home when the bombs are gone.',
  conqueror: 'Imperial warrior hero: one at a time. War Cry makes nearby fighters hit harder.',
  war_hero: 'World War I warrior hero: one at a time. War Cry makes nearby fighters hit harder.',
  grand_marshal: 'Imperial strategist hero: one at a time. Heals nearby units; Battle Cry weakens enemies nearby.',
  field_general: 'World War I strategist hero: one at a time. Heals nearby units; Battle Cry weakens enemies nearby.',
  frigate_4: 'Gun frigate: beats galleons. Battleships beat it.',
  frigate_5: 'Stronger gun frigate: beats galleons. Battleships beat it.',
  frigate_6: 'Steam frigate: beats galleons. Battleships beat it.',
  frigate_7: 'Armored cruiser: beats submarines. Battleships beat it.',
  galley_4: 'Galleon: beats battleships and units on the shore. Frigates beat it.',
  galley_5: 'Stronger galleon: beats battleships. Frigates beat it.',
  galley_6: 'Strongest galleon: beats battleships. Frigates beat it. Gone in World War I: use submarines.',
  battleship_4: 'Ship of the line: beats frigates and buildings. Galleons beat it.',
  battleship_5: 'Stronger ship of the line: beats frigates and buildings.',
  battleship_6: 'Ironclad: beats frigates and buildings.',
  battleship_7: 'Dreadnought: beats cruisers and buildings, but can\'t hit submarines.',
  submarine: 'Torpedoes sink battleships, which can\'t hit back. Cruisers hunt it.',
  aa_cruiser: 'Warship that shoots only at planes.',
  fishing_boat: 'Fishes the shoals and brings the catch back to a Dock.',
  fishing_boat_2: 'Bigger fishing boat.',
  transport: 'Carries land units across water. Right-click it with units to board; right-click land to unload.',
  transport_2: 'Bigger transport.',
  transport_3: 'Biggest transport.',
  war_raft: 'The first warship: a raft with archers.',
  frigate: 'Frigate: beats galleys. Battleships beat it.',
  frigate_2: 'Stronger frigate: beats galleys. Battleships beat it.',
  frigate_3: 'Strongest frigate: beats galleys. Battleships beat it.',
  galley: 'Galley: beats battleships and units on the shore. Frigates beat it.',
  galley_2: 'Stronger galley: beats battleships and units on the shore. Frigates beat it.',
  galley_3: 'Strongest galley: beats battleships and units on the shore. Frigates beat it.',
  battleship: 'Battleship: beats frigates and buildings. Aims at the ground, so moving targets dodge it. Galleys beat it.',
  battleship_2: 'Stronger battleship: beats frigates and buildings. Galleys beat it.',
  battleship_3: 'Strongest battleship: beats frigates and buildings. Galleys beat it.',
  settlement: 'A small town center: trains citizens and takes any resource. Upgrade it to a Town Center.',
  hearth: 'Town Center: trains citizens, scouts and heroes, takes any resource (stone, gold and iron dropped here count 20% more), researches, advances the era.',
  capitol: 'Capitol: everything a Town Center does, houses more, and stone, gold and iron dropped here count 40% more.',
  hut: 'Houses more of your people.',
  stockpile: 'Drop-off point for every resource. Build it near the work.',
  garden: 'Villagers farm it for a steady trickle of food. Can\'t be built after the Stone age: use Farms.',
  farm: 'Villagers farm it for food. Must be built near a Granary.',
  granary: 'Food drop-off. Farms must be near one. Researches farming.',
  warrior_camp: 'Barracks: trains foot soldiers.',
  hunter_lodge: 'Archery Range: trains bows, slings, javelins and mounted archers.',
  shrine: 'Temple: trains priests and prophets, researches their powers. Priests near it recharge twice as fast.',
  watchtower: 'Shoots arrows at enemies in range. Tower research makes it stronger.',
  palisade: 'Log wall. Drag to build a line.',
  stone_wall: 'Stone wall, far tougher than logs. Drag to build a line.',
  gate: 'Put it in a gap in a wall, or on one of your wall segments. Your units walk through; enemies can\'t.',
  stable: 'Trains riders and elephants.',
  healing_house: 'Hospital: heals your hurt units nearby.',
  university: 'Your units near it can\'t be converted. Researches.',
  fortress: 'Big stronghold that shoots arrows.',
  siege_workshop: 'Siege Factory: builds rams, throwers, siege towers and, later, cannons and guns.',
  dock: 'Built on the coast. Builds boats and warships, and takes in the fishing catch.',
  tank_factory: 'Tank Factory: builds tanks and flak halftracks.',
  airport: 'Airport: builds planes. They park here, fly sorties when sent (select the Airport and right-click a target to send all its parked planes), and land here to refuel and rearm. Lose it and the planes on it go too.',
  aa_gun: 'Fixed anti-aircraft gun: shoots only at planes.',
  tower_of_babylon: 'Wonder: your priests convert every enemy in the circle at once.',
  temple_of_zeus: 'Wonder: all your units slowly heal, wherever they are.',
  library_of_alexandria: 'Wonder: you see every enemy building.',
  pharos_lighthouse: 'Wonder: you see all water and everything on it.',
  coliseum: 'Wonder: your population cap goes up 25%, everyone else\'s down 10%.',
  ishtar_gates: 'Wonder: your walls, gates, towers and fortresses have double health.',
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
    const target = type.attack.buildingsOnly
      ? ', buildings only'
      : type.attack.airOnly
        ? ', planes only'
        : type.attack.splash
          ? `, splash ${type.attack.splash} tiles`
          : '';
    lines.push(['Attack', `${damage} ${type.attack.damageType} every ${type.attack.cooldown} s, ${reach}${target}`]);
    if (type.attack.vsBuildings >= 2) lines.push(['Vs buildings', `×${type.attack.vsBuildings}`]);
  }
  lines.push(['Armor', armorText(type)]);
  const strong = strongAgainst(type);
  if (strong) lines.push(['Strong vs', strong]);
  const weak = weakAgainst(type);
  if (weak) lines.push(['Weak vs', weak]);
  lines.push(['Speed', `${type.speed} tiles/s`]);
  lines.push(['Sight', `${type.sight} tiles`]);
  if (type.gather) {
    lines.push(['Gathers', RESOURCE_TYPES.filter((r) => (type.gather?.[r] ?? 0) > 0).map((r) => `${r} ${type.gather?.[r] ?? 0}/s`).join(', ')]);
  }
  if (type.transport) lines.push(['Carries', `${type.transport} land units`]);
  if (type.attack?.hitsAir && !type.attack.airOnly) lines.push(['Planes', 'Can hit planes in the air']);
  if (type.air) {
    const bombs = type.air.ammo ? `, ${type.air.ammo} attacks a sortie` : '';
    lines.push(['Flies', `${type.air.fuel} s of fuel${bombs}; lands at an Airport to rearm in ${type.air.rearm} s. Only fighters and anti-aircraft can hit it in the air.`]);
  }
  if ((type.pop ?? 1) > 1) lines.push(['Population', String(type.pop)]);
  if (type.stealth) lines.push(['Stealth', 'Unseen until enemies are close']);
  if (type.forestWalk) lines.push(['Forests', 'Walks through trees']);
  if (type.heal) lines.push(['Heals', `${type.heal.amount} every ${type.heal.cooldown} s`]);
  if (type.ability) lines.push(['Ability', `${type.ability.name} (every ${type.ability.cooldown} s)`]);
  if (type.upgradeOf) {
    const old = UNIT_TYPES.find((other) => other.id === type.upgradeOf);
    if (old) lines.push(['Upgrades', type.eraUpgrade ? `${old.name} (yours become this when you reach the era)` : `${old.name} (research it; yours become this)`]);
  }
  if (type.retireEra) lines.push(['Retires', `can't be trained from the ${ERAS.find((e) => e.number === type.retireEra)?.name ?? ''} age`]);
  return lines;
}

/** "shock 1.5, arrow 2" (only the types it has armor against), or "none". */
export function armorText(type: UnitType): string {
  const parts = DAMAGE_TYPES.filter((d) => (type.armor[d] ?? 0) > 0).map((d) => `${d} ${type.armor[d]}`);
  return parts.length > 0 ? parts.join(', ') : 'none';
}

/** How the cards name each class of unit. */
const CLASS_NAMES: Record<UnitClass, string> = {
  villager: 'villagers',
  infantry: 'swordsmen and clubmen',
  spear: 'spears and pikes',
  thrower: 'throwers',
  archer: 'archers',
  scout: 'scouts',
  cavalry: 'horsemen',
  lancer: 'lancers',
  horse_archer: 'mounted archers',
  elephant: 'elephants',
  siege: 'siege',
  ship: 'ships',
  galley: 'galleys',
  frigate: 'frigates',
  battleship: 'battleships',
  priest: 'priests',
  hero: 'heroes',
  animal: 'animals',
  gunner: 'gunmen',
  tank: 'tanks',
  aircraft: 'planes',
  submarine: 'submarines',
};

/**
 * EE matchup multipliers: how much harder (or softer) one unit hits another
 * than its plain damage. Units with EE matchups list units; the rest fall
 * back to their class bonuses.
 */
function multiplier(attacker: UnitType, target: UnitType): number {
  return attacker.attack?.vs?.[target.id] ?? attacker.attack?.bonus?.[target.class] ?? 1;
}

/** What this unit's attack does extra damage to, strongest first ("Horseman ×2.1, Phalanx ×1.5"). */
function strongAgainst(type: UnitType): string {
  const vs = type.attack?.vs;
  if (vs) {
    return Object.entries(vs)
      .filter(([, value]) => value >= 1.4)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, value]) => `${UNIT_TYPES.find((u) => u.id === id)?.name ?? id} ×${Math.round(value * 10) / 10}`)
      .join(', ');
  }
  const bonus = type.attack?.bonus;
  if (!bonus) return '';
  return (Object.entries(bonus) as Array<[UnitClass, number]>)
    .filter(([, value]) => value > 1)
    .sort((a, b) => b[1] - a[1])
    .map(([cls, value]) => `${CLASS_NAMES[cls]} ×${value}`)
    .join(', ');
}

/** Units with a strong attack bonus against this one (EE matchups, else class bonuses). */
function weakAgainst(type: UnitType): string {
  const names = new Set<string>();
  for (const other of UNIT_TYPES) {
    if (other.class === 'animal' || !other.attack || other.attack.buildingsOnly) continue;
    if (multiplier(other, type) >= 1.4) names.add(other.attack.vs ? other.name : CLASS_NAMES[other.class]);
  }
  return [...names].slice(0, 6).join(', ');
}

export function buildingStats(type: BuildingType): Array<[string, string]> {
  const lines: Array<[string, string]> = [['Health', String(type.hp)], ['Size', `${type.size} × ${type.size} tiles`]];
  if (type.housing > 0) lines.push(['Houses', String(type.housing)]);
  if (type.produces) lines.push(['Produces', `${type.produces.resource}, up to ${type.produces.maxGatherers} villagers`]);
  if (type.attack) lines.push(['Attack', `${type.attack.damage} ${type.attack.damageType} every ${type.attack.cooldown} s, range ${type.attack.range}${type.attack.airOnly ? ', planes only' : ''}`]);
  if (type.airport) lines.push(['Planes', 'Park here between sorties, land here to refuel and rearm; lost if it falls. Right-click a target to send them all']);
  if (type.attack?.upgradeGrowth) lines.push(['Grows', `+${Math.round(type.attack.upgradeGrowth * 100)}% damage with each tower research`]);
  if (type.near) lines.push(['Placement', `Within ${type.near.range} tiles of a ${BUILDING_TYPES.find((b) => b.id === type.near?.id)?.name ?? type.near.id}`]);
  if (type.dropOffOnly) lines.push(['Drop-off', type.dropOffOnly.join(', ')]);
  if (type.retireEra) lines.push(['Until', `the ${ERAS.find((e) => e.number === type.retireEra)?.name ?? ''} age`]);
  if (type.dock) lines.push(['Placement', 'On the coast of open water']);
  if (type.heal) lines.push(['Heals', `${type.heal.amount} every ${type.heal.cooldown} s, within ${type.heal.range} tiles`]);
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
