import type { Cost, ResourceType } from '../resources';

/**
 * Kinds of damage, as in Empire Earth: shock for swung weapons (clubs, axes,
 * fists, thrown rocks), pierce for thrusting spears, arrow for arrows and
 * other light missiles, gun for firearms (from the Renaissance). Each unit
 * has a separate armor value against each.
 */
export type DamageType = 'shock' | 'pierce' | 'arrow' | 'gun';
export const DAMAGE_TYPES: readonly DamageType[] = ['shock', 'pierce', 'arrow', 'gun'];

/** What a ranged attack throws or fires (picks the projectile drawn). */
export type ProjectileKind = 'rock' | 'arrow' | 'spear' | 'bullet' | 'shell' | 'bomb';

/** Armor against each damage type: subtracted from every hit of that type. Gun armor is 0 unless given. */
export type Armor = Record<'shock' | 'pierce' | 'arrow', number> & { gun?: number };

/** Armor against one damage type (0 when the unit has none listed). */
export function armorAgainst(armor: Armor, type: DamageType): number {
  return armor[type] ?? 0;
}

/**
 * What kind of unit this is, for attack bonuses (spears do extra damage to
 * infantry, slings and bows to spears, and so on).
 */
export type UnitClass =
  | 'villager'
  /** Foot soldiers with swung weapons: clubs, maces, axes, swords. */
  | 'infantry'
  /** Foot soldiers with thrusting spears and pikes. */
  | 'spear'
  /** Foot soldiers who throw: rocks, javelins. */
  | 'thrower'
  /** Bows, slings and crossbows on foot. */
  | 'archer'
  | 'scout'
  /** Mounted, swung weapons (horsemen, knights). */
  | 'cavalry'
  /** Mounted, thrusting lances. */
  | 'lancer'
  /** Mounted archers (chariots, horse archers). */
  | 'horse_archer'
  | 'elephant'
  | 'siege'
  /** Fishing boats and transports. */
  | 'ship'
  /** EE galleys: beat battleships, land units and buildings. */
  | 'galley'
  /** EE frigates: beat galleys. */
  | 'frigate'
  /** EE battleships: beat frigates and buildings, can't hit what moves. */
  | 'battleship'
  | 'priest'
  | 'hero'
  | 'animal'
  /** Firearm infantry (Arquebus to Doughboy, Hand Cannoneer, Machine Gun ...). */
  | 'gunner'
  /** Tanks and halftracks. */
  | 'tank'
  /** Planes. */
  | 'aircraft'
  /** Submarines: hunt battleships from under the water. */
  | 'submarine';

export interface AttackType {
  /** Damage per hit before bonuses and armor. */
  damage: number;
  /** Which armor stops it. */
  damageType: DamageType;
  /** Reach in tiles, measured edge to edge (melee is a fraction of a tile). */
  range: number;
  /** Seconds between attacks. */
  cooldown: number;
  /** Ranged units throw a projectile at this speed (tiles per second); melee hits instantly. */
  projectileSpeed?: number;
  /** What ranged attacks throw (picks the projectile drawn). Default rock. */
  projectile?: ProjectileKind;
  /** Damage multiplier against buildings (clubs are good at it, thrown rocks are not). */
  vsBuildings: number;
  /** Damage multipliers against kinds of unit (1.5 = +50%). Applied before armor. */
  bonus?: Partial<Record<UnitClass, number>>;
  /**
   * Damage multipliers against particular units, by unit id, from EE's own
   * tables (filled in by matchups.ts). Used in place of the class bonus.
   */
  vs?: Readonly<Record<string, number>>;
  /** Siege: also hits other enemies within this many tiles of the target, for half damage. */
  splash?: number;
  /**
   * Aimed at the spot the target stood on when fired (EE battleships): a
   * target that has moved on by the time the shot lands is missed.
   */
  groundAim?: boolean;
  /** Anti-aircraft and fighters: can hit planes in the air. */
  hitsAir?: boolean;
  /** Anti-aircraft and fighters: can't hit anything on the ground or water. */
  airOnly?: boolean;
  /** Rams: only attacks buildings. */
  buildingsOnly?: boolean;
  /** Towers: damage grows by this fraction for each tower upgrade the owner has researched (see data/research). */
  upgradeGrowth?: number;
}

/** A special ability used on command, with its own cooldown. */
export interface AbilityType {
  id: 'lightning' | 'warcry' | 'convert' | 'shield_wall' | 'plague' | 'rally' | 'battle_cry';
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
  /** shield_wall: armor added against every damage type, for duration seconds. */
  armorBonus?: number;
  /** plague: damage per second to each enemy unit caught in it, for duration seconds (armor doesn't help). */
  damagePerSecond?: number;
  /** rally: fraction of full health given back to your units in the circle. */
  healFraction?: number;
  /** battle_cry: enemy damage taken off (0.4 = -40%) for duration seconds. */
  damagePenalty?: number;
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
  /** What kind of unit it is (for attack bonuses against it). */
  class: UnitClass;
  /** Taken off each hit of that damage type (a hit always does at least 1). */
  armor: Armor;
  attack?: AttackType;
  /** Idle units with this set attack enemies that come within this many tiles. */
  aggroRange?: number;
  /** Wild animals: owned by nobody, and leave a carcass with this much food when killed. */
  animal?: { food: number };
  /** Hero unit: a player can only have one at a time (alive or in training). */
  hero?: boolean;
  ability?: AbilityType;
  heal?: HealType;
  /**
   * The unit this one replaces, as in Empire Earth's upgrades (the Maceman
   * replaces the Clubman). The upgrade is researched at the building that
   * trains the line (see data/research); then the old one can't be trained
   * and the player's old ones become this one.
   */
  upgradeOf?: string;
  /** What researching the upgrade into this unit costs, and how long it takes (seconds). */
  upgradeCost?: Cost;
  upgradeTime?: number;
  /**
   * Empire Earth retires some units with no newer version when a later age
   * comes (Sampson after the Copper age): from this era on they can't be
   * trained. Ones already in the field stay.
   */
  retireEra?: number;
  /** Heroes: the upgrade happens by itself on reaching this unit's era, with no research. */
  eraUpgrade?: boolean;
  /** Room this unit takes up in the population (EE's pop count, default 1). */
  pop?: number;
  /** Enemies only see it within STEALTH_RANGE tiles, or near a Canine Scout (EE Viking). */
  stealth?: boolean;
  /** Sees stealthy units in its sight (EE Canine Scout). */
  detects?: boolean;
  /** Walks through forests (EE Barbarian). */
  forestWalk?: boolean;
  /** A land transport that unloads its cargo over a wall (EE Siege Tower). */
  siegeTower?: boolean;
  /** A ship: moves on water (deep and shallow), never on land. Built at a Dock. */
  naval?: boolean;
  /** Gatherers: how much one trip carries (default CARRY_CAPACITY). */
  carry?: number;
  /** Transport ships: how many land units it carries. */
  transport?: number;
  /**
   * A plane (EE's air units). Planes wait at an Airport, fly a sortie when
   * ordered, and come back to land when their fuel or bombs run out (see
   * sim/systems/air-system.ts). fuel: seconds in the air. ammo: attacks per
   * sortie (unlimited if not set). rearm: seconds on the ground to refuel.
   */
  air?: { fuel: number; ammo?: number; rearm: number };
}
