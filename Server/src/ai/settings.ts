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
  /** Watchtowers near its Hearth in the Stone era. */
  towers: number;
  /** Shrine, Shamans and the Chieftain, and using their abilities. */
  usesHeroesAndShamans: boolean;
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
}

export const AI_SETTINGS: Record<AiDifficulty, AiSettings> = {
  easy: {
    thinkEvery: 30,
    villagers: 14,
    advanceAtVillagers: 12,
    warriorCamps: 1,
    towers: 0,
    usesHeroesAndShamans: false,
    firstAttackSeconds: 720,
    firstWave: 6,
    waveGrowth: 2,
    maxWave: 12,
    retreatAt: 0,
    armyCap: 14,
  },
  normal: {
    thinkEvery: 10,
    villagers: 28,
    advanceAtVillagers: 16,
    warriorCamps: 1,
    towers: 1,
    usesHeroesAndShamans: true,
    firstAttackSeconds: 540,
    firstWave: 10,
    waveGrowth: 3,
    maxWave: 30,
    retreatAt: 0.25,
    armyCap: 45,
  },
  hard: {
    thinkEvery: 10,
    villagers: 28,
    advanceAtVillagers: 16,
    warriorCamps: 1,
    towers: 1,
    usesHeroesAndShamans: true,
    firstAttackSeconds: 420,
    firstWave: 12,
    waveGrowth: 4,
    maxWave: 50,
    retreatAt: 0.3,
    armyCap: 80,
  },
};

/** Names for computer players, used in order. */
export const AI_NAMES = ['Flint', 'Ochre', 'Birch', 'Antler', 'Cinder', 'Reed', 'Moss', 'Tusk'];
