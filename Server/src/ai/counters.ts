// Counter-picking: which of the units the AI can train do best against the
// army it has seen. Uses the same damage rules as the game (damageAgainst),
// so it follows the data: change a bonus and the AI adapts.
//
// For a pair of units, the edge is how fast A kills B compared to how fast
// B kills A, per resource spent:
//
//   edge(A, B) = (A's damage per second to B / B's health) / (B's damage per second to A / A's health)
//                × cost(B) / cost(A)
//
// Ranged units get extra hits in before melee closes in, so their damage
// counts a little more against melee. A unit's score against an army is the
// average of log(edge) over that army, weighted by how many of each it has;
// the mix trains in proportion to e^(SHARPNESS × score).

import { canHitUnit, costTotal, damageAgainst, unitType } from '@ember/shared';
import type { Unit, UnitType } from '@ember/shared';

/** How strongly the mix leans toward the best counters (0 = even mix). */
const SHARPNESS = 1.6;
/** Extra effective damage for ranged attackers against melee ones. */
const RANGED_EDGE = 1.35;
/** Attacks longer than this reach (tiles) count as ranged. */
const RANGED = 2;

/** A stand-in unit of a kind at full health, for damageAgainst. */
function dummy(kind: number): Unit {
  const type = unitType(kind);
  // Planes count as in the air: only anti-aircraft hits them.
  return { kind, hp: type.hp, armorUntil: 0, armorBonus: 0, air: type.air ? { mode: 'sortie' } : null } as Unit;
}

function costOf(type: UnitType): number {
  const cost = type.cost;
  return Math.max(1, costTotal(cost));
}

/** Damage per second A does to B, with the ranged bonus. */
function dps(a: number, b: number): number {
  const attacker = unitType(a);
  const attack = attacker.attack;
  const target = dummy(b);
  if (!attack || attack.buildingsOnly || !canHitUnit(attack, target)) return 0;
  let damage = damageAgainst(attack, target, 1) / attack.cooldown;
  const targetAttack = unitType(b).attack;
  if (attack.range > RANGED && (!targetAttack || targetAttack.range <= RANGED)) damage *= RANGED_EDGE;
  return damage;
}

const edgeCache = new Map<number, number>();

/** log of how much better A is than B, per resource (positive: A wins). */
export function logEdge(a: number, b: number): number {
  const key = a * 4096 + b;
  const cached = edgeCache.get(key);
  if (cached !== undefined) return cached;
  const typeA = unitType(a);
  const typeB = unitType(b);
  const aKillsB = dps(a, b) / typeB.hp;
  const bKillsA = dps(b, a) / typeA.hp;
  let edge: number;
  if (aKillsB === 0 && bKillsA === 0) edge = 0;
  else if (bKillsA === 0) edge = 2;
  else if (aKillsB === 0) edge = -2;
  else edge = Math.max(-2, Math.min(2, Math.log((aKillsB / bKillsA) * (costOf(typeB) / costOf(typeA)))));
  edgeCache.set(key, edge);
  return edge;
}

/**
 * Training weights for the candidates against an enemy army (unit kind →
 * how many). With no army seen, the candidates are scored against each
 * other, which favours all-rounders.
 */
export function counterWeights(candidates: readonly number[], enemy: ReadonlyMap<number, number>): Map<number, number> {
  const army = enemy.size > 0 ? enemy : new Map(candidates.map((kind) => [kind, 1]));
  let total = 0;
  for (const count of army.values()) total += count;
  const weights = new Map<number, number>();
  for (const kind of candidates) {
    let score = 0;
    for (const [other, count] of army) score += logEdge(kind, other) * count;
    weights.set(kind, Math.exp((SHARPNESS * score) / Math.max(1, total)));
  }
  return weights;
}
