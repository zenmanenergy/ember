// Bronze era units. See era1-prehistoric.ts for how EE's numbers become
// Ember's. This is where EE's full rock-paper-scissors starts: spears beat
// swords and horsemen, swords beat archers, javelins beat swords and
// elephants, archers beat spears and lancers, horsemen beat archers, pierce
// cavalry beats horsemen and swords, mounted archers beat spears and
// elephants. Siege takes down buildings.

import type { UnitType } from './types';

export const ERA4_UNITS: readonly UnitType[] = [
  {
    // EE Phalanx: hp 155, pierce, speed 12, shock 3, 30 food 30 iron, 40 s.
    // Upgrade of the Spearman (55 food 55 iron, 40 s). Attack estimated
    // between the Spearman's 15 and the Pikeman's 40.
    id: 'phalanx',
    name: 'Phalanx',
    era: 4,
    upgradeOf: 'spear_fighter',
    upgradeCost: { food: 55, iron: 55 },
    upgradeTime: 20,
    speed: 1.44,
    radius: 0.32,
    sight: 6,
    cost: { food: 30, iron: 30 },
    trainTime: 20,
    hp: 78,
    class: 'spear',
    armor: { shock: 2.25, pierce: 0, arrow: 0 },
    attack: {
      damage: 18,
      damageType: 'pierce',
      range: 0.7,
      cooldown: 2,
      vsBuildings: 0.6,
      bonus: { infantry: 1.5, thrower: 1.5, scout: 1.5, cavalry: 2, horse_archer: 1.5, animal: 2, hero: 2.5 },
    },
    aggroRange: 5,
  },
  {
    // EE Short Sword: hp 215, shock, speed 12, arrow 6, 30 food 30 iron.
    // Upgrade of the Maceman. Attack estimated between the Maceman's 13 and
    // the Long Sword's 29.
    id: 'short_sword',
    name: 'Short Sword',
    era: 4,
    upgradeOf: 'mace_fighter',
    upgradeCost: { food: 55, iron: 55 },
    upgradeTime: 20,
    speed: 1.44,
    radius: 0.32,
    sight: 6,
    cost: { food: 30, iron: 30 },
    trainTime: 16,
    hp: 108,
    class: 'infantry',
    armor: { shock: 0, pierce: 0, arrow: 4.5 },
    attack: { damage: 11.25, damageType: 'shock', range: 0.3, cooldown: 2, vsBuildings: 1, bonus: { infantry: 1.5, archer: 2, horse_archer: 2, siege: 1.5 } },
    aggroRange: 5,
  },
  {
    // EE Chariot Archer: hp 180, attack 17 arrow, range 4, speed 16, 60 wood
    // 45 gold, 38 s, arrow 1, pierce 4, pop 2. Trained at the Archery Range.
    id: 'chariot_archer',
    name: 'Chariot Archer',
    era: 4,
    speed: 1.92,
    radius: 0.46,
    sight: 8,
    cost: { wood: 60, gold: 45 },
    trainTime: 19,
    pop: 2,
    hp: 90,
    class: 'horse_archer',
    armor: { shock: 0, pierce: 3, arrow: 0.75 },
    attack: { damage: 12.75, damageType: 'arrow', range: 7, cooldown: 2, projectileSpeed: 12, projectile: 'arrow', vsBuildings: 0.3, bonus: { spear: 1.5, elephant: 2, lancer: 1.5 } },
    aggroRange: 8,
  },
  {
    // EE Elephant Archer: hp 600, attack 25 arrow, range 4, speed 10, 120 food
    // 80 gold, 40 s, arrow 3, pierce 5, pop 2. Slow, but very tough.
    id: 'elephant_archer',
    name: 'Elephant Archer',
    era: 4,
    retireEra: 6,
    speed: 1.2,
    radius: 0.6,
    sight: 8,
    cost: { food: 120, gold: 80 },
    trainTime: 20,
    pop: 2,
    hp: 300,
    class: 'elephant',
    armor: { shock: 0, pierce: 3.75, arrow: 2.25 },
    attack: { damage: 18.75, damageType: 'arrow', range: 7, cooldown: 2.5, projectileSpeed: 12, projectile: 'arrow', vsBuildings: 0.3, bonus: { spear: 1.25, battleship: 1.5 } },
    aggroRange: 8,
  },
  {
    // EE Bronze Cavalry: hp 290, attack 23 pierce, food and gold, pop 2.
    // Pierce cavalry: rides over swords, javelins and horsemen; archers and
    // mounted archers beat it.
    id: 'lancer',
    name: 'Bronze Cavalry',
    era: 4,
    speed: 1.92,
    radius: 0.42,
    sight: 7,
    cost: { food: 60, gold: 60 },
    trainTime: 21,
    pop: 2,
    hp: 145,
    class: 'lancer',
    armor: { shock: 3.75, pierce: 1.5, arrow: 0 },
    attack: { damage: 17.25, damageType: 'pierce', range: 0.45, cooldown: 2, vsBuildings: 0.5, bonus: { infantry: 1.75, thrower: 1.5, cavalry: 1.5, elephant: 1.5, siege: 1.5 } },
    aggroRange: 6,
  },
  {
    // EE War Elephant: hp 600, attack 23 shock, food and gold. Very tough,
    // crushes buildings and siege, beats mounted archers. Javelins, archers
    // and pierce cavalry wear it down.
    id: 'war_elephant',
    name: 'War Elephant',
    era: 4,
    retireEra: 6,
    speed: 1.2,
    radius: 0.6,
    sight: 7,
    cost: { food: 120, gold: 80 },
    trainTime: 22,
    hp: 300,
    class: 'elephant',
    armor: { shock: 0, pierce: 0, arrow: 0 },
    attack: { damage: 17.25, damageType: 'shock', range: 0.4, cooldown: 2.5, vsBuildings: 3, bonus: { siege: 1.5, horse_archer: 1.5 } },
    aggroRange: 5,
  },
  {
    // EE Stone Thrower: hp 180, attack 65 field weapon, range 5, speed 8, 160
    // wood 160 gold, 50 s, arrow 5, pierce 4. Splash: good against massed
    // units, weak against buildings.
    id: 'stone_thrower',
    name: 'Stone Thrower',
    era: 4,
    speed: 0.96,
    radius: 0.5,
    sight: 9,
    cost: { wood: 160, gold: 160 },
    trainTime: 25,
    hp: 90,
    class: 'siege',
    armor: { shock: 0, pierce: 3, arrow: 3.75 },
    attack: { damage: 48.75, damageType: 'shock', range: 8, cooldown: 5, projectileSpeed: 8, projectile: 'rock', vsBuildings: 0.5, splash: 1.2 },
    aggroRange: 8,
  },
  {
    // EE Siege Tower: hp 675, no attack. Carries units and puts them down on
    // the far side of a wall.
    id: 'siege_tower',
    name: 'Siege Tower',
    era: 4,
    speed: 0.96,
    radius: 0.55,
    sight: 7,
    cost: { wood: 80, gold: 25 },
    trainTime: 15,
    transport: 8,
    siegeTower: true,
    hp: 338,
    class: 'siege',
    armor: { shock: 0, pierce: 6, arrow: 9 },
  },
  {
    // EE Catapult: hp 160, attack 85 siege, pop 2, gold and wood. Against
    // walls, towers, buildings and ships.
    id: 'catapult',
    name: 'Catapult',
    era: 4,
    speed: 0.96,
    radius: 0.55,
    sight: 9,
    cost: { wood: 150, gold: 150 },
    trainTime: 25,
    pop: 2,
    hp: 80,
    class: 'siege',
    armor: { shock: 0, pierce: 4.5, arrow: 6 },
    attack: { damage: 32, damageType: 'shock', range: 9, cooldown: 5, projectileSpeed: 7, projectile: 'rock', vsBuildings: 2, splash: 0.8, bonus: { galley: 2, frigate: 2, battleship: 2 } },
    aggroRange: 9,
  },
  {
    // EE Ram: hp 275, attack 125 siege, gold and wood. Only attacks
    // buildings; swords and cavalry make short work of it.
    id: 'ram',
    name: 'Ram',
    era: 4,
    speed: 1.08,
    radius: 0.55,
    sight: 5,
    cost: { wood: 80, gold: 80 },
    trainTime: 25,
    hp: 138,
    class: 'siege',
    armor: { shock: 0, pierce: 8, arrow: 12 },
    attack: { damage: 47, damageType: 'shock', range: 0.3, cooldown: 3, vsBuildings: 2, buildingsOnly: true },
  },
];
