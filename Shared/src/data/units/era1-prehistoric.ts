// Prehistoric era units and animals. Stats are in tiles and seconds.
//
// Every unit here and in the other era files is an Empire Earth unit, with
// EE's numbers turned into Ember's (see docs/style-guide.md, "Unit stats
// from Empire Earth"):
//   health = EE hit points x 0.5
//   damage and armor = EE x 0.75
//   speed (tiles a second) = EE speed x 0.12
//   range (ranged units) = EE range + 3 tiles
//   training time = EE build time x 0.5
//   cost and pop count = EE's, unchanged
// Fighting follows EE: each hit does damage x bonus against the target's
// class, minus the target's armor for that damage type (at least 1).

import type { UnitType } from './types';

export const ERA1_UNITS: readonly UnitType[] = [
  {
    // EE Citizen: hp 65, attack 5, speed 10, 50 food, 28 s.
    id: 'villager',
    name: 'Citizen',
    era: 1,
    speed: 1.2,
    radius: 0.28,
    sight: 6,
    cost: { food: 50 },
    trainTime: 14,
    gather: { food: 0.8, wood: 0.6, stone: 0.5, gold: 0.5, iron: 0.45 },
    builds: true,
    hp: 33,
    class: 'villager',
    armor: { shock: 0, pierce: 0, arrow: 0 },
    attack: { damage: 3.75, damageType: 'shock', range: 0.25, cooldown: 1.5, vsBuildings: 0.5 },
  },
  {
    // EE Canine Scout: hp 60, no attack, speed 16, 50 food, 28 s. Fast, sees
    // far, and spots stealthy units (Vikings) and priests.
    id: 'war_dog',
    name: 'Canine Scout',
    era: 1,
    speed: 1.92,
    radius: 0.26,
    sight: 10,
    cost: { food: 50 },
    trainTime: 14,
    hp: 30,
    class: 'scout',
    armor: { shock: 0, pierce: 0, arrow: 0 },
    detects: true,
  },
  {
    // EE Clubman: hp 135, attack 8 shock, speed 12, 30 food 30 iron, 32 s.
    id: 'club_fighter',
    name: 'Clubman',
    era: 1,
    speed: 1.44,
    radius: 0.32,
    sight: 6,
    cost: { food: 30, iron: 30 },
    trainTime: 16,
    hp: 68,
    class: 'infantry',
    armor: { shock: 0, pierce: 0, arrow: 0.75 },
    attack: { damage: 6, damageType: 'shock', range: 0.3, cooldown: 2, vsBuildings: 1, bonus: { infantry: 1.5, archer: 1.5 } },
    aggroRange: 5,
  },
  {
    // EE Rock Thrower: hp 75, attack 5 shock, range 2, speed 11, 30 food 30
    // iron, 37 s, arrow 2, pierce 2. Never upgrades.
    id: 'rock_thrower',
    name: 'Rock Thrower',
    era: 1,
    retireEra: 3,
    speed: 1.32,
    radius: 0.28,
    sight: 7,
    cost: { food: 30, iron: 30 },
    trainTime: 18,
    hp: 38,
    class: 'thrower',
    armor: { shock: 0, pierce: 1.5, arrow: 1.5 },
    attack: { damage: 3.75, damageType: 'shock', range: 5, cooldown: 2, projectileSpeed: 8, projectile: 'rock', vsBuildings: 0.3, bonus: { archer: 1.5 } },
    aggroRange: 6,
  },
  {
    // EE Priest (Prehistoric): hp 100, range 4, speed 9, 100 food 100 gold,
    // 45 s. Converts enemy units. Temple research makes priests tougher,
    // faster and longer-reaching.
    id: 'priest',
    name: 'Priest',
    era: 1,
    speed: 1.08,
    radius: 0.28,
    sight: 8,
    cost: { food: 100, gold: 100 },
    trainTime: 22,
    hp: 50,
    class: 'priest',
    armor: { shock: 0, pierce: 0, arrow: 0 },
    ability: { id: 'convert', name: 'Convert', cooldown: 30, range: 7, radius: 1.2 },
  },
  {
    // EE Prophet (Prehistoric): hp 150, range 6, speed 9, 200 food 200 gold,
    // 50 s, pop count 5. Calls down calamities: here, Plague.
    id: 'prophet',
    name: 'Prophet',
    era: 1,
    speed: 1.08,
    radius: 0.28,
    sight: 8,
    cost: { food: 200, gold: 200 },
    trainTime: 25,
    pop: 5,
    hp: 75,
    class: 'priest',
    armor: { shock: 0, pierce: 0, arrow: 0 },
    ability: { id: 'plague', name: 'Plague', cooldown: 60, range: 9, radius: 2.5, damagePerSecond: 3, duration: 15 },
  },
  {
    id: 'deer',
    name: 'Deer',
    era: 1,
    speed: 2.2,
    radius: 0.3,
    sight: 4,
    cost: {},
    trainTime: 1,
    hp: 10,
    class: 'animal',
    armor: { shock: 0, pierce: 0, arrow: 0 },
    animal: { food: 100 },
  },
];
