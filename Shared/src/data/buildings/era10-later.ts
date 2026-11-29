// World War I buildings: the Tank Factory, the Airport and the AA Gun. EE
// has these; their stats here are estimates in line with Ember's other
// buildings. Times in seconds, sizes in tiles.

import type { BuildingType } from './types';

export const WW1_BUILDINGS: readonly BuildingType[] = [
  {
    // EE Tank Factory: tanks and the Flak Halftrack.
    id: 'tank_factory',
    name: 'Tank Factory',
    era: 10,
    size: 3,
    sight: 6,
    hp: 900,
    housing: 0,
    cost: { wood: 250, stone: 150, iron: 100 },
    buildTime: 50,
    dropOff: false,
    trains: ['light_tank', 'heavy_tank', 'flak_halftrack'],
    buildSlot: 20,
  },
  {
    // EE Airport: builds planes, which wait here between sorties, land here
    // to refuel and rearm, and are lost if it falls.
    id: 'airport',
    name: 'Airport',
    era: 10,
    size: 4,
    sight: 8,
    hp: 1400,
    housing: 0,
    cost: { wood: 300, stone: 200, gold: 100 },
    buildTime: 60,
    dropOff: false,
    trains: ['fighter', 'fighter_bomber', 'bomber'],
    buildSlot: 21,
    airport: true,
  },
  {
    // EE AA Gun: a fixed gun that shoots only at planes. EE's: hp 600,
    // attack 25, range 7, 1 s, gun armor 7, 80 wood 80 gold.
    id: 'aa_gun',
    name: 'AA Gun',
    era: 10,
    size: 1,
    sight: 11,
    hp: 300,
    housing: 0,
    cost: { wood: 80, gold: 80 },
    buildTime: 25,
    dropOff: false,
    trains: [],
    buildSlot: 22,
    attack: { damage: 18.75, damageType: 'gun', range: 10, cooldown: 1, projectileSpeed: 30, projectile: 'bullet', vsBuildings: 0, hitsAir: true, airOnly: true },
  },
];
