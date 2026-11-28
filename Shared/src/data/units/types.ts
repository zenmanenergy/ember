import type { Cost, ResourceType } from '../resources';

export interface AttackType {
  damage: number;
  /** Reach in tiles, measured edge to edge (melee is a fraction of a tile). */
  range: number;
  /** Seconds between attacks. */
  cooldown: number;
  /** Ranged units throw a projectile at this speed (tiles per second); melee hits instantly. */
  projectileSpeed?: number;
  /** What ranged attacks throw (picks the projectile drawn). Default rock. */
  projectile?: 'rock' | 'arrow' | 'spear';
  /** Damage multiplier against buildings (clubs are good at it, thrown rocks are not). */
  vsBuildings: number;
  /** Extra damage multipliers against animals and hero units (spears). */
  bonus?: { animal?: number; hero?: number };
}

/** A special ability used on command, with its own cooldown. */
export interface AbilityType {
  id: 'lightning' | 'warcry';
  name: string;
  /** Seconds before it can be used again. */
  cooldown: number;
  /** How far away the target point may be (tiles); 0 = used where the unit stands. */
  range: number;
  /** Area affected around the target point (tiles). */
  radius: number;
  /** lightning: damage to enemy units (armor doesn't help) and to buildings. */
  damage?: number;
  buildingDamage?: number;
  /** warcry: extra damage (0.4 = +40%) for this many seconds. */
  damageBonus?: number;
  duration?: number;
}

/** Heals nearby friendly units on its own, one at a time. */
export interface HealType {
  amount: number;
  range: number;
  /** Seconds between heals. */
  cooldown: number;
}

export interface UnitType {
  /** Stable id, used in data, sprite names and save files. Never change it once used. */
  id: string;
  name: string;
  era: number;
  /** Tiles per second. */
  speed: number;
  /** Collision radius in tiles. */
  radius: number;
  /** Sight radius in tiles. */
  sight: number;
  cost: Cost;
  /** Seconds to train. */
  trainTime: number;
  /** Villagers only: resource gathered per second, and whether it can build. */
  gather?: Record<ResourceType, number>;
  builds?: boolean;
  hp: number;
  /** Subtracted from each hit (a hit always does at least 1). */
  armor: number;
  attack?: AttackType;
  /** Idle units with this set attack enemies that come within this many tiles. */
  aggroRange?: number;
  /** Wild animals: owned by nobody, and leave a carcass with this much food when killed. */
  animal?: { food: number };
  /** Hero unit: a player can only have one at a time (alive or in training). */
  hero?: boolean;
  ability?: AbilityType;
  heal?: HealType;
}
