// What makes each AI difficulty different. Every number the AI plays by is here.

import type { AiDifficulty } from '@ember/shared';

export interface AiSettings {
  /** Ticks between decisions (20 ticks = 1 second). Slower thinking is a big part of Easy. */
  thinkEvery: number;
  /** Villagers it aims for. */
  villagers: number;
  /** Villagers before it starts saving for the Stone era. */
  advanceAtVillagers: number;
  /** Warrior Camps it builds (Stone era military buildings come on top). */
  warriorCamps: number;
  /** Towers near its Town Center from the Stone era. */
  towers: number;
  /** Temple, priests and heroes, and using their abilities. */
  usesHeroesAndPriests: boolean;
  /** Soonest first attack, in seconds from the start. */
  firstAttackSeconds: number;
  /** Units in the first attack wave, how many more each wave after, and the most in one wave. */
  firstWave: number;
  waveGrowth: number;
  maxWave: number;
  /** Fraction of a wave left alive at which it turns back home. */
  retreatAt: number;
  /** Most military units it keeps at once. */
  armyCap: number;
  /** The last era it advances to. */
  maxEra: number;
  /** Fishing boats once it has a Dock. */
  fishingBoats: number;
  /** Most warships it keeps (it builds them when it sees enemy ships). */
  fleet: number;
  /** Siege engines it keeps once it has a Siege Factory. */
  siege: number;
  /** Planes it keeps once it has an Airport (World War I). */
  planes: number;
  /**
   * What it researches: 'upgrades' only its soldiers' line upgrades; 'economy'
   * adds gathering and town techs; 'all' adds unit improvements and tower techs.
   */
  research: 'upgrades' | 'economy' | 'all';
  /** Farms it keeps around each Granary from the Copper era. */
  farms: number;
}

export const AI_SETTINGS: Record<AiDifficulty, AiSettings> = {
  easy: {
    thinkEvery: 30,
    villagers: 14,
    advanceAtVillagers: 12,
    warriorCamps: 1,
    towers: 0,
    usesHeroesAndPriests: false,
    firstAttackSeconds: 720,
    firstWave: 6,
    waveGrowth: 2,
    maxWave: 12,
    retreatAt: 0,
    armyCap: 14,
    maxEra: 3,
    fishingBoats: 2,
    fleet: 0,
    siege: 0,
    planes: 0,
    research: 'upgrades',
    farms: 6,
  },
  normal: {
    thinkEvery: 10,
    villagers: 28,
    advanceAtVillagers: 16,
    warriorCamps: 1,
    towers: 1,
    usesHeroesAndPriests: true,
    firstAttackSeconds: 540,
    firstWave: 10,
    waveGrowth: 3,
    maxWave: 30,
    retreatAt: 0.25,
    armyCap: 45,
    maxEra: 10,
    fishingBoats: 3,
    fleet: 4,
    siege: 2,
    planes: 2,
    research: 'economy',
    farms: 10,
  },
  hard: {
    thinkEvery: 10,
    villagers: 34,
    advanceAtVillagers: 16,
    warriorCamps: 2,
    towers: 2,
    usesHeroesAndPriests: true,
    firstAttackSeconds: 420,
    firstWave: 12,
    waveGrowth: 4,
    maxWave: 50,
    retreatAt: 0.3,
    armyCap: 80,
    maxEra: 10,
    fishingBoats: 5,
    fleet: 8,
    siege: 3,
    planes: 4,
    research: 'all',
    farms: 14,
  },
};

/** Names for computer players, used in order. */
export const AI_NAMES = ['Flint', 'Ochre', 'Birch', 'Antler', 'Cinder', 'Reed', 'Moss', 'Tusk'];
