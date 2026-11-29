// Prehistoric era buildings. Times in seconds, sizes in tiles.

import type { BuildingType } from './types';

/** What a Town Center or Capitol trains (heroes come from the Copper era). */
const TOWN_CENTER_UNITS = [
  'villager', 'war_dog', 'chieftain', 'king', 'conqueror', 'war_hero',
  'general', 'marshal', 'grand_marshal', 'field_general',
];

export const ERA1_BUILDINGS: readonly BuildingType[] = [
  {
    // EE Town Center. Every player starts with one; more can be built, or a
    // Settlement upgraded into one. Stone, gold and iron brought here count
    // for 20% more, as at EE's populated Town Centers.
    id: 'hearth',
    name: 'Town Center',
    era: 1,
    size: 3,
    sight: 8,
    hp: 800,
    housing: 20,
    cost: { wood: 300, stone: 150 },
    buildTime: 90,
    dropOff: true,
    dropBonus: 0.2,
    trains: TOWN_CENTER_UNITS,
    buildSlot: 1,
    advancesEra: true,
    upgradeOf: 'settlement',
    upgradeCost: { wood: 175, stone: 125 },
    upgradeTime: 40,
  },
  {
    // EE Settlement: a cheap drop-off that trains Citizens. Upgrades into a
    // Town Center.
    id: 'settlement',
    name: 'Settlement',
    era: 1,
    size: 3,
    sight: 6,
    hp: 450,
    housing: 5,
    cost: { wood: 125, stone: 25 },
    buildTime: 40,
    dropOff: true,
    trains: ['villager'],
    buildSlot: 0,
  },
  {
    id: 'hut',
    hp: 150,
    name: 'House',
    era: 1,
    size: 2,
    sight: 4,
    housing: 10,
    cost: { wood: 40 },
    buildTime: 15,
    dropOff: false,
    trains: [],
    buildSlot: 2,
  },
  {
    id: 'stockpile',
    hp: 200,
    name: 'Stockpile',
    era: 1,
    size: 2,
    sight: 5,
    housing: 0,
    cost: { wood: 60 },
    buildTime: 20,
    dropOff: true,
    trains: [],
    buildSlot: 3,
  },
  {
    // Early food: one villager tends it. From the Copper era on, Farms around
    // a Granary take over (Gardens already built keep working).
    id: 'garden',
    hp: 120,
    name: 'Garden',
    era: 1,
    size: 2,
    sight: 3,
    housing: 0,
    cost: { wood: 60 },
    buildTime: 15,
    dropOff: false,
    trains: [],
    produces: { resource: 'food', rate: 0.45, maxGatherers: 1 },
    buildSlot: 4,
    retireEra: 3,
  },
  {
    id: 'warrior_camp',
    hp: 350,
    name: 'Barracks',
    era: 1,
    size: 3,
    sight: 6,
    housing: 0,
    cost: { wood: 150 },
    buildTime: 35,
    dropOff: false,
    trains: [
      'club_fighter', 'mace_fighter', 'short_sword', 'long_sword',
      'spear_fighter', 'phalanx', 'pikeman',
      'rock_thrower', 'brute', 'barbarian', 'raider',
      'halberdier', 'arquebus', 'musketeer', 'grenadier', 'doughboy', 'partisan',
    ],
    buildSlot: 7,
  },
  {
    // EE Temple: priests and prophets, and the temple research. Your priests
    // and prophets nearby recharge twice as fast.
    id: 'shrine',
    name: 'Temple',
    era: 1,
    size: 2,
    sight: 5,
    hp: 350,
    housing: 0,
    cost: { wood: 100, stone: 100 },
    buildTime: 30,
    dropOff: false,
    trains: ['priest', 'prophet'],
    buildSlot: 9,
    recharges: 5,
  },
];
