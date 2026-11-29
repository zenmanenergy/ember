// Stone era units. See era1-prehistoric.ts for how EE's numbers become Ember's.

import type { UnitType } from './types';

export const ERA2_UNITS: readonly UnitType[] = [
  {
    // EE Spearman: hp 85, attack 15 pierce, speed 12, 30 food 30 iron, 32 s,
    // shock armor 2. Beats clubs and maces and anything on a horse.
    id: 'spear_fighter',
    name: 'Spearman',
    era: 2,
    speed: 1.44,
    radius: 0.3,
    sight: 6,
    cost: { food: 30, iron: 30 },
    trainTime: 16,
    hp: 43,
    class: 'spear',
    armor: { shock: 1.5, pierce: 0, arrow: 0 },
    attack: {
      damage: 11.25,
      damageType: 'pierce',
      range: 0.6,
      cooldown: 2,
      vsBuildings: 0.6,
      bonus: { infantry: 1.5, thrower: 1.5, scout: 1.5, cavalry: 2, horse_archer: 1.5, animal: 2, hero: 2.5 },
    },
    aggroRange: 5,
  },
  {
    // EE Sampson: hp 105, attack 10, 65 wood 65 gold. Swings a tree trunk at
    // buildings and walls, and only at them.
    id: 'brute',
    name: 'Sampson',
    era: 2,
    retireEra: 4,
    speed: 1.32,
    radius: 0.34,
    sight: 6,
    cost: { wood: 65, gold: 65 },
    trainTime: 20,
    hp: 53,
    class: 'infantry',
    armor: { shock: 1.5, pierce: 1.5, arrow: 2.5 },
    attack: { damage: 7.5, damageType: 'shock', range: 0.35, cooldown: 2, vsBuildings: 4, buildingsOnly: true },
  },
  {
    // EE Slinger: hp 70, attack 9 arrow, range 3, 30 wood 30 gold.
    id: 'slinger',
    name: 'Slinger',
    era: 2,
    speed: 1.32,
    radius: 0.28,
    sight: 7,
    cost: { wood: 30, gold: 30 },
    trainTime: 19,
    hp: 35,
    class: 'archer',
    armor: { shock: 0, pierce: 1.5, arrow: 0 },
    attack: { damage: 6.75, damageType: 'arrow', range: 6, cooldown: 2, projectileSpeed: 9, projectile: 'rock', vsBuildings: 0.3, bonus: { spear: 1.5, thrower: 1.5 } },
    aggroRange: 7,
  },
];
