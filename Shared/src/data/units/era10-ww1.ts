// World War I era units (EE epoch 10): the last gunmen, tanks, field guns,
// anti-aircraft and the first planes. See era1-prehistoric.ts for how EE's
// numbers become Ember's. Training times marked "est." are estimates.
//
// Planes (air) fly sorties from an Airport: see sim/systems/air-system.ts.
// Only attacks marked hitsAir can hit a plane in the air; airOnly attacks
// can't hit anything else.

import type { UnitType } from './types';

const NO_ARMOR = { shock: 0, pierce: 0, arrow: 0 } as const;
/** EE's WW1 tanks: shock 60, arrow 50, pierce 60, gun 60. */
const TANK_ARMOR = { shock: 45, pierce: 45, arrow: 37.5, gun: 45 } as const;

export const ERA10_UNITS: readonly UnitType[] = [
  {
    // EE Doughboy: hp 370, attack 44 gun, range 6, 2 s, 40 food 40 iron.
    // Upgrade of the Grenadier.
    id: 'doughboy',
    name: 'Doughboy',
    era: 10,
    upgradeOf: 'grenadier',
    upgradeCost: { food: 90, iron: 90 },
    upgradeTime: 20,
    speed: 1.44,
    radius: 0.28,
    sight: 10,
    cost: { food: 40, iron: 40 },
    trainTime: 20, // est.
    hp: 185,
    class: 'gunner',
    armor: NO_ARMOR,
    attack: { damage: 33, damageType: 'gun', range: 9, cooldown: 2, projectileSpeed: 32, projectile: 'bullet', vsBuildings: 0.4 },
    aggroRange: 9,
  },
  {
    // EE Trench Mortar: hp 375, attack 90, range 10, 8 s, 45 food 35 gold.
    // Upgrade of the Hand Cannoneer.
    id: 'trench_mortar',
    name: 'Trench Mortar',
    era: 10,
    upgradeOf: 'hand_cannoneer',
    upgradeCost: { food: 90, gold: 90 },
    upgradeTime: 25,
    speed: 1.44,
    radius: 0.3,
    sight: 14,
    cost: { food: 45, gold: 35 },
    trainTime: 22, // est.
    hp: 187.5,
    class: 'gunner',
    armor: NO_ARMOR,
    attack: { damage: 67.5, damageType: 'shock', range: 13, cooldown: 8, projectileSpeed: 10, projectile: 'shell', vsBuildings: 1, splash: 0.8 },
    aggroRange: 13,
  },
  {
    // EE Machine Gun: hp 400, attack 16 gun, range 6, 1 s, gun 9, 95 food 85
    // gold. A stream of bullets that cuts down foot soldiers.
    id: 'machine_gun',
    name: 'Machine Gun',
    era: 10,
    speed: 1.2,
    radius: 0.32,
    sight: 10,
    cost: { food: 95, gold: 85 },
    trainTime: 25, // est.
    hp: 200,
    class: 'gunner',
    armor: { shock: 0, pierce: 0, arrow: 0, gun: 6.75 },
    attack: { damage: 12, damageType: 'gun', range: 9, cooldown: 1, projectileSpeed: 34, projectile: 'bullet', vsBuildings: 0.2 },
    aggroRange: 9,
  },
  {
    // EE Grenade Launcher: hp 525, attack 16, range 6, 4 s, 55 food 40 gold.
    // Weak against men, but cracks tanks.
    id: 'grenade_launcher',
    name: 'Grenade Launcher',
    era: 10,
    speed: 1.44,
    radius: 0.3,
    sight: 10,
    cost: { food: 55, gold: 40 },
    trainTime: 22, // est.
    hp: 262.5,
    class: 'gunner',
    armor: NO_ARMOR,
    attack: { damage: 12, damageType: 'shock', range: 9, cooldown: 4, projectileSpeed: 14, projectile: 'shell', vsBuildings: 0.5 },
    aggroRange: 9,
  },
  {
    // EE Sniper: hp 405, attack 60 gun, range 9, speed 9, 12 s, 150 food 150
    // gold. Upgrade of the Sharpshooter.
    id: 'sniper',
    name: 'Sniper',
    era: 10,
    upgradeOf: 'sharpshooter',
    upgradeCost: { food: 120, gold: 120 },
    upgradeTime: 30,
    speed: 1.08,
    radius: 0.28,
    sight: 14,
    cost: { food: 150, gold: 150 },
    trainTime: 30, // est.
    hp: 202.5,
    class: 'gunner',
    armor: NO_ARMOR,
    attack: { damage: 45, damageType: 'gun', range: 12, cooldown: 12, projectileSpeed: 44, projectile: 'bullet', vsBuildings: 0.2 },
    aggroRange: 12,
  },
  {
    // EE's anti-infantry tank (high explosive): hp 315, attack 85, range 6,
    // speed 14, 4 s, 100 food 100 iron. Shrugs off rifles.
    id: 'light_tank',
    name: 'Light Tank',
    era: 10,
    speed: 1.68,
    radius: 0.6,
    sight: 10,
    cost: { food: 100, iron: 100 },
    trainTime: 30, // est.
    pop: 2,
    hp: 157.5,
    class: 'tank',
    armor: TANK_ARMOR,
    attack: { damage: 63.75, damageType: 'gun', range: 9, cooldown: 4, projectileSpeed: 18, projectile: 'shell', vsBuildings: 1 },
    aggroRange: 9,
  },
  {
    // EE's anti-tank tank (armor piercing): hp 405, attack 85, range 6, speed
    // 12, 4 s, 130 food 130 iron.
    id: 'heavy_tank',
    name: 'Heavy Tank',
    era: 10,
    speed: 1.44,
    radius: 0.65,
    sight: 10,
    cost: { food: 130, iron: 130 },
    trainTime: 34, // est.
    pop: 2,
    hp: 202.5,
    class: 'tank',
    armor: TANK_ARMOR,
    attack: { damage: 63.75, damageType: 'gun', range: 9, cooldown: 4, projectileSpeed: 20, projectile: 'shell', vsBuildings: 1.2 },
    aggroRange: 9,
  },
  {
    // EE's anti-tank gun: hp 440, attack 35, range 6, 4 s, gun 8, 70 wood 55
    // gold, pop 2.
    id: 'at_gun',
    name: 'AT Gun',
    era: 10,
    speed: 1.2,
    radius: 0.5,
    sight: 10,
    cost: { wood: 70, gold: 55 },
    trainTime: 25, // est.
    pop: 2,
    hp: 220,
    class: 'siege',
    armor: { shock: 0, pierce: 0, arrow: 0, gun: 6 },
    attack: { damage: 26.25, damageType: 'gun', range: 9, cooldown: 4, projectileSpeed: 24, projectile: 'shell', vsBuildings: 0.5 },
    aggroRange: 9,
  },
  {
    // EE Howitzer: hp 500, attack 250 siege, range 9, 8 s, gun 13, missile
    // 15, 170 wood 170 iron, pop 2. Upgrade of the Serpentine.
    id: 'howitzer',
    name: 'Howitzer',
    era: 10,
    upgradeOf: 'serpentine',
    upgradeCost: { wood: 100, iron: 100 },
    upgradeTime: 30,
    speed: 1.2,
    radius: 0.62,
    sight: 13,
    cost: { wood: 170, iron: 170 },
    trainTime: 28, // est.
    pop: 2,
    hp: 250,
    class: 'siege',
    armor: { shock: 0, pierce: 11.25, arrow: 0, gun: 9.75 },
    attack: { damage: 187.5, damageType: 'shock', range: 12, cooldown: 8, projectileSpeed: 12, projectile: 'shell', vsBuildings: 2, splash: 1, bonus: { galley: 2, frigate: 2, battleship: 2 } },
    aggroRange: 12,
  },
  {
    // EE Artillery: hp 225, attack 175 siege, range 12, 12 s, gun 20,
    // missile 8, 200 wood 200 iron, pop 2. Upgrade of the Bombard.
    id: 'artillery',
    name: 'Artillery',
    era: 10,
    upgradeOf: 'bombard',
    upgradeCost: { wood: 100, iron: 100 },
    upgradeTime: 30,
    speed: 1.2,
    radius: 0.58,
    sight: 16,
    cost: { wood: 200, iron: 200 },
    trainTime: 30, // est.
    pop: 2,
    hp: 112.5,
    class: 'siege',
    armor: { shock: 0, pierce: 6, arrow: 0, gun: 15 },
    attack: { damage: 131.25, damageType: 'shock', range: 15, cooldown: 12, projectileSpeed: 12, projectile: 'shell', vsBuildings: 2.5, splash: 1.1, bonus: { galley: 2, frigate: 2, battleship: 2 } },
    aggroRange: 15,
  },
  {
    // EE Flak Halftrack: hp 450, attack 50, range 7, speed 12, 2 s, arrow 30,
    // pierce 30, gun 8, 100 food 100 iron, pop 2. Shoots only at planes.
    id: 'flak_halftrack',
    name: 'Flak Halftrack',
    era: 10,
    speed: 1.44,
    radius: 0.55,
    sight: 12,
    cost: { food: 100, iron: 100 },
    trainTime: 28, // est.
    pop: 2,
    hp: 225,
    class: 'tank',
    armor: { shock: 0, pierce: 22.5, arrow: 22.5, gun: 6 },
    attack: { damage: 37.5, damageType: 'gun', range: 10, cooldown: 2, projectileSpeed: 30, projectile: 'bullet', vsBuildings: 0, hitsAir: true, airOnly: true },
    aggroRange: 10,
  },
  {
    // EE's WW1 fighter: hp 425, attack 17, range 6, speed 20, 0.5 s, 100 iron
    // 100 gold. Hunts other planes; can't hit the ground.
    id: 'fighter',
    name: 'Fighter',
    era: 10,
    speed: 2.4,
    radius: 0.5,
    sight: 12,
    cost: { iron: 100, gold: 100 },
    trainTime: 30, // est.
    pop: 2,
    hp: 212.5,
    class: 'aircraft',
    armor: NO_ARMOR,
    attack: { damage: 12.75, damageType: 'gun', range: 9, cooldown: 0.5, projectileSpeed: 36, projectile: 'bullet', vsBuildings: 0, hitsAir: true, airOnly: true },
    aggroRange: 10,
    air: { fuel: 50, rearm: 10 },
  },
  {
    // EE's WW1 fighter-bomber: hp 350, attack 18, 0.5 s, 100 iron 100 gold.
    // Strafes the ground and fights planes, but weakly.
    id: 'fighter_bomber',
    name: 'Fighter-Bomber',
    era: 10,
    speed: 2.4,
    radius: 0.5,
    sight: 12,
    cost: { iron: 100, gold: 100 },
    trainTime: 30, // est.
    pop: 2,
    hp: 175,
    class: 'aircraft',
    armor: NO_ARMOR,
    attack: { damage: 13.5, damageType: 'gun', range: 9, cooldown: 0.5, projectileSpeed: 36, projectile: 'bullet', vsBuildings: 0.5, hitsAir: true, bonus: { gunner: 2, siege: 2, villager: 2 } },
    aggroRange: 10,
    air: { fuel: 45, rearm: 10 },
  },
  {
    // EE's WW1 bomber: hp 850, attack 100, range 5, speed 18, 200 iron 200
    // gold, pop 3. Drops a load of bombs, then flies home for more.
    id: 'bomber',
    name: 'Bomber',
    era: 10,
    speed: 2.16,
    radius: 0.65,
    sight: 10,
    cost: { iron: 200, gold: 200 },
    trainTime: 40, // est.
    pop: 3,
    hp: 425,
    class: 'aircraft',
    armor: NO_ARMOR,
    attack: { damage: 75, damageType: 'shock', range: 1.5, cooldown: 0.5, projectileSpeed: 6, projectile: 'bomb', vsBuildings: 2, splash: 1.2 },
    air: { fuel: 60, ammo: 8, rearm: 15 },
  },
  {
    // EE's War Hero hero step for this era (est.: EE's later heroes are named
    // people; Ember keeps one generic line per kind, grown with the era).
    id: 'war_hero',
    name: 'War Hero',
    era: 10,
    upgradeOf: 'conqueror',
    eraUpgrade: true,
    speed: 1.68,
    radius: 0.4,
    sight: 10,
    cost: { food: 350, gold: 300, iron: 250 },
    trainTime: 55,
    hp: 900,
    class: 'hero',
    armor: { shock: 6, pierce: 5, arrow: 6, gun: 12 },
    attack: { damage: 42, damageType: 'shock', range: 0.45, cooldown: 1.3, vsBuildings: 1 },
    aggroRange: 7,
    hero: true,
    ability: { id: 'warcry', name: 'War Cry', cooldown: 60, range: 0, radius: 9, damageBonus: 0.6, duration: 12 },
  },
  {
    // EE's Field General hero step for this era (est.: EE's later heroes are named
    // people; Ember keeps one generic line per kind, grown with the era).
    id: 'field_general',
    name: 'Field General',
    era: 10,
    upgradeOf: 'grand_marshal',
    eraUpgrade: true,
    speed: 1.68,
    radius: 0.4,
    sight: 12,
    cost: { food: 350, gold: 300, iron: 250 },
    trainTime: 55,
    hp: 750,
    class: 'hero',
    armor: { shock: 5, pierce: 5, arrow: 5, gun: 9 },
    attack: { damage: 26, damageType: 'shock', range: 0.45, cooldown: 1.5, vsBuildings: 1 },
    aggroRange: 7,
    hero: true,
    heal: { amount: 6, range: 8, cooldown: 1 },
    ability: { id: 'battle_cry', name: 'Battle Cry', cooldown: 60, range: 0, radius: 10, damagePenalty: 0.6, duration: 15 },
  },
];
