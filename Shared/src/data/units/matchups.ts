// Empire Earth's own unit-against-unit damage, Stone age to World War I.
//
// EE_HITS[attacker][target] is the damage one hit does in EE, from EE's
// unit relationship tables (empire-earth.readthedocs.io, "Damage Dealt per
// Hit"), keyed by Ember's unit ids. EE's bonuses are per unit, not per class
// (a Phalanx does double damage to an Elephant Archer but none extra to a
// War Elephant), so a class bonus can't reproduce them.
//
// applyMatchups() turns each hit into a multiplier on the attacker's damage
// (attack.vs[targetId]), worked back through Ember's armor:
//
//   m = (hit × 0.75 + target armor) / attacker damage
//
// so a base unit hits exactly EE's damage × 0.75, and research that adds
// damage or armor still counts. Pairs that EE never puts in the same table
// (units from ages apart, heroes, priests, ships) keep the class bonus.
//
// Renaissance to World War I come as EE's tables (columns, then one row per
// attacker) in LATER_TABLES, merged in. A 0 in EE's table means the attacker
// can't hit that target at all (a Dreadnought can't hit a Submarine); air
// and anti-air pairs are left to the hitsAir and airOnly rules.
//
// Left out: rows that only hit buildings (Sampson, rams).

import type { UnitType } from './types';
import { armorAgainst } from './types';

const EARLY_HITS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  spear_fighter: { spear_fighter: 15, club_fighter: 22, rock_thrower: 20, brute: 15, slinger: 13, mace_fighter: 22, horseman: 31, bowman: 12 },
  club_fighter: { spear_fighter: 6, club_fighter: 12, rock_thrower: 8, brute: 8, slinger: 12 },
  rock_thrower: { spear_fighter: 3, club_fighter: 5, rock_thrower: 5, brute: 5, slinger: 7 },
  slinger: { spear_fighter: 13, club_fighter: 8, rock_thrower: 7, brute: 9, slinger: 9 },
  mace_fighter: { spear_fighter: 11, mace_fighter: 19, brute: 13, horseman: 19, bowman: 19 },
  horseman: { spear_fighter: 15, mace_fighter: 25, brute: 21, horseman: 25, bowman: 25, phalanx: 14, short_sword: 25, lancer: 12, war_elephant: 13, javelin_thrower: 13, chariot_archer: 44, elephant_archer: 51, ram: 17, catapult: 21, stone_thrower: 17 },
  bowman: { spear_fighter: 13, mace_fighter: 5, brute: 9, horseman: 3, bowman: 8, phalanx: 13, short_sword: 3, lancer: 13, war_elephant: 27, javelin_thrower: 13, chariot_archer: 8, elephant_archer: 6, ram: 1, catapult: 1, stone_thrower: 1 },
  phalanx: { phalanx: 24, short_sword: 36, horseman: 50, lancer: 22, war_elephant: 24, bowman: 21, javelin_thrower: 14, chariot_archer: 20, elephant_archer: 43, ram: 36, catapult: 18, stone_thrower: 20, barbarian: 34, raider: 24, persian_cavalry: 24, cataphract: 50, composite_bow: 17, pilum_thrower: 14, crossbowman: 24 },
  short_sword: { phalanx: 12, short_sword: 22, horseman: 22, lancer: 10, war_elephant: 15, bowman: 22, javelin_thrower: 8, chariot_archer: 22, elephant_archer: 45, ram: 15, catapult: 15, stone_thrower: 15, barbarian: 20, raider: 15, persian_cavalry: 11, cataphract: 20, composite_bow: 22, pilum_thrower: 7, crossbowman: 22 },
  lancer: { phalanx: 23, short_sword: 69, horseman: 34, lancer: 32, war_elephant: 18, bowman: 20, javelin_thrower: 39, chariot_archer: 19, elephant_archer: 18, ram: 34, catapult: 17, stone_thrower: 19, barbarian: 67, raider: 46, persian_cavalry: 34, cataphract: 34, composite_bow: 16, pilum_thrower: 39, crossbowman: 23 },
  war_elephant: { phalanx: 23, short_sword: 23, horseman: 23, lancer: 23, war_elephant: 23, bowman: 23, javelin_thrower: 16, chariot_archer: 23, elephant_archer: 23, ram: 23, catapult: 19, stone_thrower: 31, barbarian: 23, raider: 23, persian_cavalry: 23, cataphract: 23, composite_bow: 23, pilum_thrower: 16, crossbowman: 23 },
  javelin_thrower: { phalanx: 11, short_sword: 16, horseman: 16, lancer: 9, war_elephant: 33, bowman: 8, javelin_thrower: 11, chariot_archer: 7, elephant_archer: 6, ram: 1, catapult: 5, stone_thrower: 1 },
  chariot_archer: { phalanx: 35, short_sword: 11, horseman: 11, lancer: 25, war_elephant: 51, bowman: 16, javelin_thrower: 34, chariot_archer: 16, elephant_archer: 14, ram: 1, catapult: 9, stone_thrower: 1, barbarian: 13, raider: 2, persian_cavalry: 28, cataphract: 11, composite_bow: 15, pilum_thrower: 34, crossbowman: 17 },
  elephant_archer: { phalanx: 37, short_sword: 19, horseman: 19, lancer: 37, war_elephant: 75, bowman: 24, javelin_thrower: 37, chariot_archer: 24, elephant_archer: 22, ram: 2, catapult: 17, stone_thrower: 1, barbarian: 21, raider: 3, persian_cavalry: 37, cataphract: 19, composite_bow: 23, pilum_thrower: 37, crossbowman: 25 },
  catapult: { phalanx: 85, short_sword: 85, horseman: 85, lancer: 85, war_elephant: 85, bowman: 85, javelin_thrower: 61, chariot_archer: 85, elephant_archer: 85, ram: 85, catapult: 85, stone_thrower: 114, barbarian: 85, raider: 85, persian_cavalry: 85, cataphract: 65, composite_bow: 85, pilum_thrower: 61, crossbowman: 85 },
  stone_thrower: { phalanx: 65, short_sword: 65, horseman: 32, lancer: 48, war_elephant: 65, bowman: 65, javelin_thrower: 65, chariot_archer: 65, elephant_archer: 65, ram: 65, catapult: 41, stone_thrower: 65, barbarian: 65, raider: 65, persian_cavalry: 48, cataphract: 32, composite_bow: 65, pilum_thrower: 65, crossbowman: 65 },
  barbarian: { phalanx: 17, short_sword: 28, barbarian: 26, raider: 16, persian_cavalry: 9, cataphract: 14, lancer: 11, war_elephant: 16, composite_bow: 60, pilum_thrower: 11, chariot_archer: 60, elephant_archer: 48, crossbowman: 60, ram: 16, catapult: 16, stone_thrower: 16, pikeman: 14, long_sword: 28, knight: 6, long_bow: 60, cavalry_archer: 54, heavy_ram: 16, trebuchet: 16, ballista: 16 },
  raider: { phalanx: 10, short_sword: 10, barbarian: 10, raider: 10, persian_cavalry: 30, cataphract: 10, lancer: 10, war_elephant: 10, composite_bow: 40, pilum_thrower: 30, chariot_archer: 40, elephant_archer: 30, crossbowman: 40, ram: 10, catapult: 6, stone_thrower: 10, pikeman: 10, long_sword: 10, knight: 10, long_bow: 40, cavalry_archer: 40, heavy_ram: 10, trebuchet: 6, ballista: 10 },
  persian_cavalry: { phalanx: 23, short_sword: 47, barbarian: 45, raider: 9, persian_cavalry: 18, cataphract: 47, lancer: 16, war_elephant: 45, composite_bow: 11, pilum_thrower: 16, chariot_archer: 14, elephant_archer: 13, crossbowman: 18, ram: 27, catapult: 12, stone_thrower: 14, pikeman: 19, long_sword: 47, knight: 10, long_bow: 11, cavalry_archer: 14, heavy_ram: 27, trebuchet: 14, ballista: 14 },
  cataphract: { phalanx: 21, short_sword: 36, barbarian: 34, raider: 48, persian_cavalry: 23, cataphract: 34, lancer: 19, war_elephant: 19, composite_bow: 36, pilum_thrower: 19, chariot_archer: 63, elephant_archer: 72, crossbowman: 36, ram: 24, catapult: 30, stone_thrower: 24, pikeman: 18, long_sword: 36, knight: 14, long_bow: 36, cavalry_archer: 57, heavy_ram: 24, trebuchet: 30, ballista: 24 },
  composite_bow: { phalanx: 19, short_sword: 7, barbarian: 9, raider: 1, persian_cavalry: 19, cataphract: 7, lancer: 19, war_elephant: 39, composite_bow: 11, pilum_thrower: 19, chariot_archer: 12, elephant_archer: 10, crossbowman: 13, ram: 1, catapult: 5, stone_thrower: 1 },
  pilum_thrower: { phalanx: 13, short_sword: 19, barbarian: 17, raider: 1, persian_cavalry: 13, cataphract: 19, lancer: 11, war_elephant: 39, composite_bow: 6, pilum_thrower: 13, chariot_archer: 9, elephant_archer: 8, crossbowman: 13, ram: 1, catapult: 7, stone_thrower: 1, pikeman: 9, long_sword: 19, knight: 5, long_bow: 6, cavalry_archer: 9, heavy_ram: 1, trebuchet: 9, ballista: 1 },
  pikeman: { pikeman: 36, long_sword: 60, barbarian: 58, raider: 40, persian_cavalry: 40, cataphract: 83, knight: 32, long_bow: 33, pilum_thrower: 24, cavalry_archer: 36, crossbowman: 40, heavy_ram: 60, trebuchet: 36, ballista: 36 },
  long_sword: { pikeman: 23, long_sword: 43, barbarian: 41, raider: 29, persian_cavalry: 29, cataphract: 41, knight: 19, long_bow: 43, pilum_thrower: 18, cavalry_archer: 37, crossbowman: 43, heavy_ram: 29, trebuchet: 29, ballista: 29 },
  knight: { pikeman: 34, long_sword: 114, barbarian: 112, raider: 76, persian_cavalry: 57, cataphract: 57, knight: 49, long_bow: 31, pilum_thrower: 64, cavalry_archer: 34, crossbowman: 38, heavy_ram: 57, trebuchet: 34, ballista: 34 },
  long_bow: { pikeman: 25, long_sword: 11, barbarian: 13, raider: 2, persian_cavalry: 25, cataphract: 11, knight: 25, long_bow: 14, pilum_thrower: 25, cavalry_archer: 17, crossbowman: 17, heavy_ram: 1, trebuchet: 4, ballista: 1 },
  cavalry_archer: { pikeman: 48, long_sword: 17, barbarian: 19, raider: 3, persian_cavalry: 37, cataphract: 17, knight: 34, long_bow: 20, pilum_thrower: 46, cavalry_archer: 23, crossbowman: 23, heavy_ram: 2, trebuchet: 10, ballista: 1 },
  trebuchet: { pikeman: 150, long_sword: 150, barbarian: 150, raider: 150, persian_cavalry: 150, cataphract: 130, knight: 150, long_bow: 150, pilum_thrower: 108, cavalry_archer: 150, crossbowman: 150, heavy_ram: 150, trebuchet: 133, ballista: 190 },
  ballista: { pikeman: 75, long_sword: 75, barbarian: 75, raider: 75, persian_cavalry: 56, cataphract: 37, knight: 56, long_bow: 75, pilum_thrower: 75, cavalry_archer: 75, crossbowman: 75, heavy_ram: 75, trebuchet: 48, ballista: 75 },
};


interface Table {
  cols: readonly string[];
  rows: Readonly<Record<string, readonly number[]>>;
}

/** EE's tables for epochs 7 to 10 (Renaissance, Imperial, Industrial, World War I), land and sea. */
const LATER_TABLES: readonly Table[] = [
  {
    cols: ['pikeman', 'long_sword', 'arquebus', 'royal_cuirassier', 'knight', 'carabineer', 'long_bow', 'cavalry_archer', 'crossbowman', 'heavy_ram', 'trebuchet', 'ballista', 'basilisk', 'culverin'],
    rows: {
      pikeman: [36, 60, 18, 83, 32, 40, 33, 36, 40, 60, 36, 36, 40, 40],
      long_sword: [23, 43, 24, 42, 19, 9, 43, 37, 43, 29, 29, 29, 29, 29],
      arquebus: [74, 132, 39, 24, 66, 66, 44, 44, 44, 8, 27, 2, 31, 3],
      royal_cuirassier: [34, 60, 60, 59, 30, 20, 60, 99, 60, 40, 50, 40, 50, 50],
      knight: [34, 114, 28, 57, 49, 38, 31, 34, 38, 57, 34, 34, 38, 38],
      carabineer: [82, 137, 35, 117, 110, 55, 55, 55, 55, 11, 38, 70, 42, 12],
      long_bow: [25, 11, 17, 9, 25, 17, 14, 17, 17, 1, 4, 1, 4, 1],
      cavalry_archer: [48, 17, 19, 15, 34, 14, 20, 23, 23, 2, 10, 1, 10, 1],
      crossbowman: [720, 474, 480, 32, 60, 40, 477, 40, 480, 40, 27, 3, 27, 1],
      trebuchet: [150, 150, 150, 130, 150, 150, 150, 150, 150, 150, 133, 190, 137, 159],
      ballista: [75, 75, 75, 37, 56, 75, 75, 75, 75, 75, 48, 75, 42, 75],
      basilisk: [145, 145, 145, 125, 145, 145, 145, 145, 145, 145, 128, 183, 132, 152],
      culverin: [80, 80, 80, 20, 60, 80, 80, 80, 80, 80, 39, 68, 43, 37],
    },
  },
  {
    cols: ['halberdier', 'musketeer', 'hand_cannoneer', 'elite_guard', 'sharpshooter', 'royal_cuirassier', 'carabineer', 'basilisk', 'culverin', 'bombard'],
    rows: {
      halberdier: [40, 30, 40, 40, 40, 132, 70, 40, 40, 40],
      musketeer: [74, 39, 44, 25, 44, 24, 66, 31, 3, 24],
      hand_cannoneer: [65, 65, 65, 55, 65, 45, 65, 52, 44, 45],
      elite_guard: [61, 61, 61, 51, 61, 15, 24, 22, 1, 15],
      sharpshooter: [600, 600, 600, 590, 600, 30, 50, 37, 1, 30],
      royal_cuirassier: [36, 60, 80, 80, 80, 59, 20, 50, 50, 50],
      carabineer: [82, 35, 55, 45, 55, 117, 55, 42, 12, 35],
      basilisk: [145, 145, 145, 135, 145, 125, 145, 132, 152, 125],
      culverin: [80, 80, 80, 70, 80, 20, 80, 43, 37, 60],
      bombard: [140, 140, 140, 130, 140, 120, 140, 127, 146, 120],
    },
  },
  {
    cols: ['halberdier', 'grenadier', 'partisan', 'hand_cannoneer', 'elite_guard', 'sharpshooter', 'imperial_cuirassier', 'dragoon', 'serpentine', 'bronze_cannon', 'bombard'],
    rows: {
      halberdier: [40, 30, 30, 40, 40, 40, 132, 70, 40, 40, 40],
      grenadier: [74, 39, 44, 44, 25, 44, 13, 66, 31, 3, 24],
      partisan: [20, 20, 20, 20, 10, 20, 1, 20, 7, 1, 1],
      hand_cannoneer: [65, 65, 65, 65, 55, 65, 34, 65, 52, 44, 45],
      elite_guard: [61, 61, 61, 61, 51, 61, 4, 24, 22, 1, 15],
      sharpshooter: [600, 600, 600, 600, 590, 600, 19, 50, 37, 1, 30],
      imperial_cuirassier: [56, 90, 120, 120, 120, 120, 90, 35, 75, 75, 75],
      dragoon: [97, 42, 65, 65, 55, 65, 131, 65, 52, 22, 45],
      serpentine: [205, 205, 205, 205, 195, 205, 174, 205, 192, 233, 185],
      bronze_cannon: [90, 90, 90, 90, 80, 90, 14, 90, 49, 47, 70],
      bombard: [140, 140, 140, 140, 130, 140, 109, 140, 127, 146, 120],
    },
  },
  {
    cols: ['doughboy', 'trench_mortar', 'partisan', 'grenade_launcher', 'machine_gun', 'sniper', 'light_tank', 'heavy_tank', 'at_gun', 'howitzer', 'artillery'],
    rows: {
      doughboy: [39, 44, 44, 44, 13, 44, 1, 1, 47, 31, 24],
      trench_mortar: [90, 90, 90, 90, 126, 90, 30, 7, 127, 77, 70],
      partisan: [20, 20, 20, 20, 11, 20, 1, 1, 12, 7, 1],
      grenade_launcher: [16, 16, 16, 16, 8, 16, 32, 32, 12, 1, 8],
      machine_gun: [48, 48, 48, 48, 24, 48, 1, 1, 12, 11, 4],
      sniper: [720, 720, 720, 720, 711, 720, 1, 1, 43, 47, 40],
      light_tank: [170, 170, 170, 170, 161, 170, 50, 21, 38, 15, 65],
      heavy_tank: [170, 170, 170, 170, 161, 170, 101, 88, 34, 15, 65],
      at_gun: [35, 35, 35, 35, 29, 35, 32, 97, 53, 39, 32],
      howitzer: [250, 250, 250, 250, 241, 250, 1, 1, 117, 237, 230],
      artillery: [175, 175, 175, 175, 166, 175, 88, 88, 79, 162, 155],
    },
  },
  {
    // Anti-aircraft against planes (the planes' own rows against ground units aren't in EE's air table).
    cols: ['fighter', 'fighter_bomber', 'bomber'],
    rows: {
      flak_halftrack: [50, 50, 75],
      aa_cruiser: [87, 87, 98],
      fighter: [21, 21, 23],
      fighter_bomber: [8, 8, 25],
    },
  },
  {
    cols: ['flak_halftrack', 'aa_cruiser'],
    rows: {
      fighter_bomber: [1, 13],
      bomber: [100, 100],
    },
  },
  { cols: ['frigate_4', 'galley_4', 'battleship_4'], rows: { frigate_4: [33, 33, 33], galley_4: [15, 15, 57], battleship_4: [150, 37, 150] } },
  { cols: ['frigate_5', 'galley_5', 'battleship_5'], rows: { frigate_5: [38, 38, 38], galley_5: [18, 18, 68], battleship_5: [175, 43, 175] } },
  { cols: ['frigate_6', 'galley_6', 'battleship_6'], rows: { frigate_6: [51, 51, 51], galley_6: [24, 24, 91], battleship_6: [200, 50, 200] } },
  { cols: ['frigate_7', 'battleship_7', 'submarine'], rows: { frigate_7: [55, 55, 55], battleship_7: [230, 230, 0], submarine: [130, 455, 130] } },
];

/** EE_HITS[attacker][target]: damage of one hit in EE, every age. */
export const EE_HITS: Readonly<Record<string, Readonly<Record<string, number>>>> = mergeHits(EARLY_HITS, LATER_TABLES);

function mergeHits(early: Readonly<Record<string, Readonly<Record<string, number>>>>, tables: readonly Table[]): Record<string, Record<string, number>> {
  const hits: Record<string, Record<string, number>> = {};
  for (const [attacker, row] of Object.entries(early)) hits[attacker] = { ...row };
  for (const table of tables) {
    for (const [attacker, row] of Object.entries(table.rows)) {
      const into = (hits[attacker] ??= {});
      table.cols.forEach((target, i) => {
        const hit = row[i];
        if (hit === undefined) throw new Error(`Matchup table row ${attacker} is short`);
        into[target] = hit;
      });
    }
  }
  return hits;
}

/** Fill attack.vs on every attacker in EE_HITS (see the top of this file). */
export function applyMatchups(types: readonly UnitType[]): void {
  const byId = new Map(types.map((type) => [type.id, type]));
  for (const [attackerId, hits] of Object.entries(EE_HITS)) {
    const attack = byId.get(attackerId)?.attack;
    if (!attack) throw new Error(`Matchup for unknown attacker ${attackerId}`);
    const vs: Record<string, number> = {};
    for (const [targetId, hit] of Object.entries(hits)) {
      const target = byId.get(targetId);
      if (!target) throw new Error(`Matchup for unknown target ${targetId}`);
      // 0: EE's attacker can't hit this target at all.
      vs[targetId] = hit === 0 ? 0 : Math.round(((hit * 0.75 + armorAgainst(target.armor, attack.damageType)) / attack.damage) * 1000) / 1000;
    }
    (attack as { vs?: Record<string, number> }).vs = vs;
  }
}
