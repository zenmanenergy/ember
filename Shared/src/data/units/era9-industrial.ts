// Industrial era units (EE epoch 9). See era1-prehistoric.ts for how EE's
// numbers become Ember's. Training times marked "est." are estimates.

import type { UnitType } from './types';

export const ERA9_UNITS: readonly UnitType[] = [
  {
    // EE Grenadier: hp 390, attack 44 gun, range 6, 3 s, pierce 10, 40 food
    // 40 iron. Upgrade of the Musketeer.
    id: 'grenadier',
    name: 'Grenadier',
    era: 9,
    upgradeOf: 'musketeer',
    upgradeCost: { food: 80, iron: 80 },
    upgradeTime: 20,
    speed: 1.44,
    radius: 0.28,
    sight: 10,
    cost: { food: 40, iron: 40 },
    trainTime: 20, // est.
    hp: 195,
    class: 'gunner',
    armor: { shock: 0, pierce: 7.5, arrow: 0 },
    attack: { damage: 33, damageType: 'gun', range: 9, cooldown: 3, projectileSpeed: 30, projectile: 'bullet', vsBuildings: 0.4 },
    aggroRange: 9,
  },
  {
    // EE Partisan: hp 325, attack 20 gun, range 6, 3 s, pierce 10, 40 food 40
    // iron. Cheap, weak shots, but cheap.
    id: 'partisan',
    name: 'Partisan',
    era: 9,
    speed: 1.44,
    radius: 0.28,
    sight: 10,
    cost: { food: 40, iron: 40 },
    trainTime: 18, // est.
    hp: 162.5,
    class: 'gunner',
    armor: { shock: 0, pierce: 7.5, arrow: 0 },
    attack: { damage: 15, damageType: 'gun', range: 9, cooldown: 3, projectileSpeed: 30, projectile: 'bullet', vsBuildings: 0.3 },
    aggroRange: 9,
  },
  {
    // EE Imperial Cuirassier: hp 655, attack 60 shock, arrow 9, gun 31, 60
    // food 60 gold, pop 2. Upgrade of the Royal Cuirassier.
    id: 'imperial_cuirassier',
    name: 'Imperial Cuirassier',
    era: 9,
    upgradeOf: 'royal_cuirassier',
    upgradeCost: { food: 90, gold: 90 },
    upgradeTime: 25,
    retireEra: 10,
    speed: 1.92,
    radius: 0.44,
    sight: 7,
    cost: { food: 60, gold: 60 },
    trainTime: 22, // est.
    pop: 2,
    hp: 327.5,
    class: 'cavalry',
    armor: { shock: 0, pierce: 0, arrow: 6.75, gun: 23.25 },
    attack: { damage: 45, damageType: 'shock', range: 0.45, cooldown: 2, vsBuildings: 0.5, bonus: { gunner: 1.5, siege: 2 } },
    aggroRange: 7,
  },
  {
    // EE Dragoon: hp 480, attack 65 gun, range 5, 3 s, shock 25, 70 food 65
    // gold, pop 2. Upgrade of the Carabineer.
    id: 'dragoon',
    name: 'Dragoon',
    era: 9,
    upgradeOf: 'carabineer',
    upgradeCost: { food: 90, gold: 90 },
    upgradeTime: 25,
    retireEra: 10,
    speed: 1.92,
    radius: 0.44,
    sight: 9,
    cost: { food: 70, gold: 65 },
    trainTime: 22, // est.
    pop: 2,
    hp: 240,
    class: 'horse_archer',
    armor: { shock: 18.75, pierce: 0, arrow: 0 },
    attack: { damage: 48.75, damageType: 'gun', range: 8, cooldown: 3, projectileSpeed: 30, projectile: 'bullet', vsBuildings: 0.3 },
    aggroRange: 8,
  },
  {
    // EE Serpentine: hp 405, attack 205 siege, range 9, 8 s, gun 13, missile
    // 10, 170 stone 170 iron, pop 2. Upgrade of the Basilisk.
    id: 'serpentine',
    name: 'Serpentine',
    era: 9,
    upgradeOf: 'basilisk',
    upgradeCost: { stone: 90, iron: 90 },
    upgradeTime: 25,
    speed: 1.2,
    radius: 0.6,
    sight: 13,
    cost: { stone: 170, iron: 170 },
    trainTime: 25, // est.
    pop: 2,
    hp: 202.5,
    class: 'siege',
    armor: { shock: 0, pierce: 7.5, arrow: 0, gun: 9.75 },
    attack: { damage: 153.75, damageType: 'shock', range: 12, cooldown: 8, projectileSpeed: 11, projectile: 'shell', vsBuildings: 2, splash: 0.9, bonus: { galley: 2, frigate: 2, battleship: 2 } },
    aggroRange: 12,
  },
  {
    // EE Bronze Cannon: hp 280, attack 90 field weapon, range 8, 10 s, arrow
    // 10, gun 43, 200 stone 175 iron, pop 2. Upgrade of the Culverin.
    id: 'bronze_cannon',
    name: 'Bronze Cannon',
    era: 9,
    upgradeOf: 'culverin',
    upgradeCost: { stone: 90, iron: 90 },
    upgradeTime: 25,
    retireEra: 10,
    speed: 1.2,
    radius: 0.5,
    sight: 12,
    cost: { stone: 200, iron: 175 },
    trainTime: 25, // est.
    pop: 2,
    hp: 140,
    class: 'siege',
    armor: { shock: 0, pierce: 0, arrow: 7.5, gun: 32.25 },
    attack: { damage: 67.5, damageType: 'shock', range: 11, cooldown: 10, projectileSpeed: 12, projectile: 'shell', vsBuildings: 0.5, splash: 1.3 },
    aggroRange: 11,
  },
];
