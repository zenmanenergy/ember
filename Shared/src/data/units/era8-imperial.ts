// Imperial era units (EE epoch 8). See era1-prehistoric.ts for how EE's
// numbers become Ember's. Training times marked "est." are estimates.

import type { UnitType } from './types';

export const ERA8_UNITS: readonly UnitType[] = [
  {
    // EE Halberdier: hp 350, attack 40 pierce, speed 12, 2 s, shock 4, 30
    // food 30 iron. Upgrade of the Pikeman: still the answer to horsemen.
    id: 'halberdier',
    name: 'Halberdier',
    era: 8,
    upgradeOf: 'pikeman',
    upgradeCost: { food: 80, iron: 80 },
    upgradeTime: 20,
    retireEra: 10,
    speed: 1.44,
    radius: 0.32,
    sight: 6,
    cost: { food: 30, iron: 30 },
    trainTime: 20,
    hp: 175,
    class: 'spear',
    armor: { shock: 3, pierce: 0, arrow: 0 },
    attack: { damage: 30, damageType: 'pierce', range: 0.8, cooldown: 2, vsBuildings: 0.6, bonus: { cavalry: 2, horse_archer: 1.5, hero: 2.5 } },
  },
  {
    // EE Musketeer: hp 325, attack 44 gun, range 5, speed 12, 4 s, pierce 10,
    // 40 food 40 iron. Upgrade of the Arquebus.
    id: 'musketeer',
    name: 'Musketeer',
    era: 8,
    upgradeOf: 'arquebus',
    upgradeCost: { food: 80, iron: 80 },
    upgradeTime: 20,
    speed: 1.44,
    radius: 0.28,
    sight: 9,
    cost: { food: 40, iron: 40 },
    trainTime: 20, // est.
    hp: 162.5,
    class: 'gunner',
    armor: { shock: 0, pierce: 7.5, arrow: 0 },
    attack: { damage: 33, damageType: 'gun', range: 8, cooldown: 4, projectileSpeed: 30, projectile: 'bullet', vsBuildings: 0.3 },
    aggroRange: 8,
  },
  {
    // EE Hand Cannoneer: hp 350, attack 65 gun, range 8, speed 12, 8 s, 50
    // food 40 gold. A slow, heavy shot that hurts everything.
    id: 'hand_cannoneer',
    name: 'Hand Cannoneer',
    era: 8,
    speed: 1.44,
    radius: 0.3,
    sight: 12,
    cost: { food: 50, gold: 40 },
    trainTime: 22, // est.
    hp: 175,
    class: 'gunner',
    armor: { shock: 0, pierce: 0, arrow: 0 },
    attack: { damage: 48.75, damageType: 'gun', range: 11, cooldown: 8, projectileSpeed: 16, projectile: 'shell', vsBuildings: 0.6 },
    aggroRange: 11,
  },
  {
    // EE Elite Guard: hp 350, attack 35 gun, range 5, speed 12, 1.5 s, gun 10,
    // 85 food 80 iron. Fires fast; mows down gunmen.
    id: 'elite_guard',
    name: 'Elite Guard',
    era: 8,
    retireEra: 10,
    speed: 1.44,
    radius: 0.3,
    sight: 9,
    cost: { food: 85, iron: 80 },
    trainTime: 25, // est.
    hp: 175,
    class: 'gunner',
    armor: { shock: 0, pierce: 0, arrow: 0, gun: 7.5 },
    attack: { damage: 26.25, damageType: 'gun', range: 8, cooldown: 1.5, projectileSpeed: 30, projectile: 'bullet', vsBuildings: 0.3 },
    aggroRange: 8,
  },
  {
    // EE Sharpshooter: hp 315, attack 50 gun, range 8, speed 9, 12 s, 150
    // food 150 gold. One shot kills a foot soldier; little use against the rest.
    id: 'sharpshooter',
    name: 'Sharpshooter',
    era: 8,
    speed: 1.08,
    radius: 0.28,
    sight: 13,
    cost: { food: 150, gold: 150 },
    trainTime: 30, // est.
    hp: 157.5,
    class: 'gunner',
    armor: { shock: 0, pierce: 0, arrow: 0 },
    attack: { damage: 37.5, damageType: 'gun', range: 11, cooldown: 12, projectileSpeed: 40, projectile: 'bullet', vsBuildings: 0.2 },
    aggroRange: 11,
  },
  {
    // EE Bombard: hp 175, attack 140 siege, range 10, speed 10, 12 s, gun 20,
    // missile 8, 200 wood 200 iron, pop 2. The longest gun yet.
    id: 'bombard',
    name: 'Bombard',
    era: 8,
    speed: 1.2,
    radius: 0.55,
    sight: 14,
    cost: { wood: 200, iron: 200 },
    trainTime: 28, // est.
    pop: 2,
    hp: 87.5,
    class: 'siege',
    armor: { shock: 0, pierce: 6, arrow: 0, gun: 15 },
    attack: { damage: 105, damageType: 'shock', range: 13, cooldown: 12, projectileSpeed: 11, projectile: 'shell', vsBuildings: 2.5, splash: 1, bonus: { galley: 2, frigate: 2, battleship: 2 } },
    aggroRange: 13,
  },
  {
    // EE's Conqueror hero step for this era (est.: EE's later heroes are named
    // people; Ember keeps one generic line per kind, grown with the era).
    id: 'conqueror',
    name: 'Conqueror',
    era: 8,
    upgradeOf: 'king',
    eraUpgrade: true,
    speed: 1.68,
    radius: 0.4,
    sight: 10,
    cost: { food: 300, gold: 250, iron: 200 },
    trainTime: 50,
    hp: 720,
    class: 'hero',
    armor: { shock: 5, pierce: 4, arrow: 5, gun: 8 },
    attack: { damage: 34, damageType: 'shock', range: 0.45, cooldown: 1.4, vsBuildings: 1 },
    aggroRange: 7,
    hero: true,
    ability: { id: 'warcry', name: 'War Cry', cooldown: 60, range: 0, radius: 8, damageBonus: 0.55, duration: 12 },
  },
  {
    // EE's Grand Marshal hero step for this era (est.: EE's later heroes are named
    // people; Ember keeps one generic line per kind, grown with the era).
    id: 'grand_marshal',
    name: 'Grand Marshal',
    era: 8,
    upgradeOf: 'marshal',
    eraUpgrade: true,
    speed: 1.68,
    radius: 0.4,
    sight: 11,
    cost: { food: 300, gold: 250, iron: 200 },
    trainTime: 50,
    hp: 600,
    class: 'hero',
    armor: { shock: 4, pierce: 4, arrow: 4, gun: 6 },
    attack: { damage: 21, damageType: 'shock', range: 0.45, cooldown: 1.5, vsBuildings: 1 },
    aggroRange: 7,
    hero: true,
    heal: { amount: 5, range: 7, cooldown: 1 },
    ability: { id: 'battle_cry', name: 'Battle Cry', cooldown: 60, range: 0, radius: 9, damagePenalty: 0.55, duration: 15 },
  },
];
