// A player's research, and the unit and building stats it gives them. The
// simulation keeps one per player; the client keeps one per player too
// (research is public, as EE shows an enemy unit's improved stats), so both
// sides show the same numbers.

import { UNIT_TYPES, unitType } from './units/index';
import type { UnitType } from './units/index';
import { buildingType } from './buildings/index';
import type { BuildingType } from './buildings/index';
import { IMPROVE_STEPS, LINE_ROOT, TECHS, UPGRADE_TECH_OF_UNIT, improvementCount } from './research';
import type { GatherCategory } from './research';

/** Next unit in each unit's line (see UnitType.upgradeOf), or -1. */
const NEXT_KIND: readonly number[] = UNIT_TYPES.map((type) => UNIT_TYPES.findIndex((other) => other.upgradeOf === type.id));

export class PlayerResearch {
  /** 1 for each TECHS entry researched. */
  readonly done: Uint8Array = new Uint8Array(TECHS.length);
  private unitCache: Array<UnitType | undefined> = [];
  private buildingCache: Array<BuildingType | undefined> = [];
  private gatherCache: Partial<Record<GatherCategory, number>> = {};

  has(index: number): boolean {
    return this.done[index] === 1;
  }

  /** Marks research done, and forgets the stats worked out so far. */
  add(index: number): void {
    this.done[index] = 1;
    this.unitCache = [];
    this.buildingCache = [];
    this.gatherCache = {};
  }

  /** Replaces everything (the client, from the server's list). */
  set(indexes: readonly number[]): void {
    this.done.fill(0);
    for (const index of indexes) if (index >= 0 && index < this.done.length) this.done[index] = 1;
    this.unitCache = [];
    this.buildingCache = [];
    this.gatherCache = {};
  }

  list(): number[] {
    const result: number[] = [];
    for (let i = 0; i < this.done.length; i++) if (this.done[i] === 1) result.push(i);
    return result;
  }

  /**
   * What a unit of this kind is for this player: itself, or the newest
   * upgrade of its line the player has (by research, or for heroes by era).
   */
  upgradedKind(kind: number, era: number): number {
    let current = kind;
    for (;;) {
      const next = NEXT_KIND[current] ?? -1;
      if (next < 0) return current;
      const type = unitType(next);
      const tech = UPGRADE_TECH_OF_UNIT[next] ?? -1;
      const have = type.eraUpgrade ? era >= type.era : tech >= 0 && this.has(tech);
      if (!have) return current;
      current = next;
    }
  }

  /** True if this unit can't be trained any more because its upgrade has taken its place. */
  isOutdated(kind: number, era: number): boolean {
    return this.upgradedKind(kind, era) !== kind;
  }

  /**
   * Can this player train this kind now? Its era is reached, its upgrade
   * research (if it is an upgrade) is done, no newer upgrade replaced it, and
   * EE hasn't retired it in this era (retireEra).
   */
  canTrain(kind: number, era: number): boolean {
    const type = unitType(kind);
    if (type.era > era || this.isOutdated(kind, era)) return false;
    if (type.retireEra !== undefined && era >= type.retireEra) return false;
    const tech = UPGRADE_TECH_OF_UNIT[kind] ?? -1;
    return tech < 0 || this.has(tech);
  }

  /** Unit stats with this player's research applied. */
  unit(kind: number): UnitType {
    const cached = this.unitCache[kind];
    if (cached) return cached;
    const stats = this.computeUnit(kind);
    this.unitCache[kind] = stats;
    return stats;
  }

  /** Building stats with this player's research applied. */
  building(kind: number): BuildingType {
    const cached = this.buildingCache[kind];
    if (cached) return cached;
    const stats = this.computeBuilding(kind);
    this.buildingCache[kind] = stats;
    return stats;
  }

  /** Gathering speed multiplier for this kind of resource (1 = no research). */
  gather(category: GatherCategory): number {
    const cached = this.gatherCache[category];
    if (cached !== undefined) return cached;
    let bonus = 0;
    this.forEachEffect((effect) => {
      if (effect.type === 'gather' && effect.category === category) bonus += effect.bonus;
    });
    this.gatherCache[category] = 1 + bonus;
    return 1 + bonus;
  }

  /** Tower upgrades researched. */
  towerLevel(): number {
    let level = 0;
    this.forEachEffect((effect) => {
      if (effect.type === 'towerLevel') level++;
    });
    return level;
  }

  /** Extra population room from research. */
  population(): number {
    let add = 0;
    this.forEachEffect((effect) => {
      if (effect.type === 'population') add += effect.add;
    });
    return add;
  }

  /** Improvements researched for a unit line, by stat. */
  improvements(kind: number): Record<'hp' | 'attack' | 'speed' | 'range', number> {
    const root = LINE_ROOT[kind] ?? '';
    const levels = { hp: 0, attack: 0, speed: 0, range: 0 };
    for (let i = 0; i < TECHS.length; i++) {
      const tech = TECHS[i];
      if (tech?.kind === 'improve' && tech.unit === root && tech.stat && this.done[i] === 1) levels[tech.stat]++;
    }
    return levels;
  }

  /** How many improvements a line has. */
  improvementCount(kind: number): number {
    return improvementCount(this.done, LINE_ROOT[kind] ?? '');
  }

  private forEachEffect(visit: (effect: (typeof TECHS)[number]['effects'][number]) => void): void {
    for (let i = 0; i < TECHS.length; i++) {
      if (this.done[i] !== 1) continue;
      for (const effect of (TECHS[i] as (typeof TECHS)[number]).effects) visit(effect);
    }
  }

  private computeUnit(kind: number): UnitType {
    const base = unitType(kind);
    let hpBonus = 0;
    let hpFlat = 0;
    let attackBonus = 0;
    let attackFlat = 0;
    let speed = 0;
    let range = 0;
    this.forEachEffect((effect) => {
      if (effect.type !== 'unit' || !effect.units.includes(base.id)) return;
      if (effect.stat === 'hp') {
        if (effect.flat) hpFlat += effect.add;
        else hpBonus += effect.add;
      } else if (effect.stat === 'attack') {
        if (effect.flat) attackFlat += effect.add;
        else attackBonus += effect.add;
      } else if (effect.stat === 'speed') speed += effect.add;
      else range += effect.add;
    });
    const levels = this.improvements(kind);
    hpBonus += levels.hp * IMPROVE_STEPS.hp.add;
    attackBonus += levels.attack * IMPROVE_STEPS.attack.add;
    speed += levels.speed * IMPROVE_STEPS.speed.add;
    range += levels.range * IMPROVE_STEPS.range.add;
    if (hpBonus === 0 && hpFlat === 0 && attackBonus === 0 && attackFlat === 0 && speed === 0 && range === 0) return base;

    const stats: UnitType = { ...base, hp: base.hp * (1 + hpBonus) + hpFlat, speed: base.speed + speed };
    if (base.attack) {
      const ranged = base.attack.range > 1.5;
      stats.attack = {
        ...base.attack,
        damage: base.attack.damage * (1 + attackBonus) + attackFlat,
        range: ranged ? base.attack.range + range : base.attack.range,
      };
      if (ranged) {
        stats.sight = Math.min(16, base.sight + range);
        if (base.aggroRange) stats.aggroRange = base.aggroRange + range;
      }
    }
    if (base.ability && base.ability.range > 0 && range > 0) stats.ability = { ...base.ability, range: base.ability.range + range };
    return stats;
  }

  private computeBuilding(kind: number): BuildingType {
    const base = buildingType(kind);
    let hp = 0;
    let sight = 0;
    let protects = 0;
    let recharges = 0;
    let healRange = 0;
    let healAmount = 0;
    this.forEachEffect((effect) => {
      if (effect.type !== 'building') return;
      if (effect.buildings !== 'all' && !effect.buildings.includes(base.id)) return;
      if (effect.stat === 'hp') hp += effect.add;
      else if (effect.stat === 'sight') sight += effect.add;
      else if (effect.stat === 'protects') protects += effect.add;
      else if (effect.stat === 'recharges') recharges += effect.add;
      else if (effect.stat === 'healRange') healRange += effect.add;
      else healAmount += effect.add;
    });
    const level = base.attack?.upgradeGrowth ? this.towerLevel() : 0;
    if (hp === 0 && sight === 0 && protects === 0 && recharges === 0 && healRange === 0 && healAmount === 0 && level === 0) return base;
    const stats: BuildingType = { ...base, hp: base.hp * (1 + hp), sight: Math.min(16, base.sight + sight) };
    if (base.protects) stats.protects = base.protects + protects;
    if (base.recharges) stats.recharges = base.recharges + recharges;
    if (base.heal) stats.heal = { ...base.heal, range: base.heal.range + healRange, amount: base.heal.amount * (1 + healAmount) };
    if (base.attack && level > 0) stats.attack = { ...base.attack, damage: base.attack.damage * (1 + level * (base.attack.upgradeGrowth ?? 0)) };
    return stats;
  }
}
