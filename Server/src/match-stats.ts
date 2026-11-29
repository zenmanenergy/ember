// Records the timeline for the end-of-match stats screen: every 10 seconds,
// each player's villagers, army and total resources gathered. The rest of
// the stats (trained, built, kills...) are counted by the simulation itself
// (Shared/src/sim/stats.ts); this adds the samples over time and packs it
// all up for the matchOver message.

import { RESOURCE_TYPES, TICK_RATE, costTotal, unitType } from '@ember/shared';
import type { MatchStats, PlayerMatchStats, Resources, World } from '@ember/shared';

/** One timeline sample every 10 s: a one-hour match is 360 samples per line. */
export const SAMPLE_TICKS = 10 * TICK_RATE;

interface Sample {
  villagers: number;
  army: number;
  gathered: number;
}

interface Series {
  villagers: number[];
  army: number[];
  gatheredTotal: number[];
  outTick: number;
}

export class MatchStatsRecorder {
  private readonly series = new Map<number, Series>();

  constructor(world: World) {
    for (const player of world.players) this.series.set(player.id, { villagers: [], army: [], gatheredTotal: [], outTick: -1 });
    this.sample(world);
  }

  /** Call after every tick. */
  update(world: World): void {
    for (const playerId of world.events.defeated) {
      const series = this.series.get(playerId);
      if (series && series.outTick < 0) series.outTick = world.tick;
    }
    if (world.tick % SAMPLE_TICKS === 0) this.sample(world);
  }

  /**
   * Everything the stats screen needs, as it stands now. The regular samples
   * plus one for right now at the end (not kept, so a "stats so far" sent
   * mid-match doesn't put an extra sample between the regular ones).
   */
  build(world: World): MatchStats {
    const now = this.counts(world);
    const players: PlayerMatchStats[] = world.players.map((player) => {
      const series = this.series.get(player.id) as Series;
      const tally = player.tally;
      const end = now.get(player.id) as Sample;
      return {
        id: player.id,
        trained: [...tally.trained],
        built: [...tally.built],
        kills: tally.kills,
        hunted: tally.hunted,
        lost: tally.lost,
        converted: tally.converted,
        razed: tally.razed,
        buildingsLost: tally.buildingsLost,
        gathered: Object.fromEntries(RESOURCE_TYPES.map((r) => [r, Math.round(tally.gathered[r])])) as Resources,
        eraTicks: [...tally.eraTicks],
        outTick: series.outTick,
        villagers: [...series.villagers, end.villagers],
        army: [...series.army, end.army],
        gatheredTotal: [...series.gatheredTotal, end.gathered],
      };
    });
    // Sample i is at tick i × sampleTicks; the last one is at ticks (the end).
    return { ticks: world.tick, sampleTicks: SAMPLE_TICKS, players };
  }

  private sample(world: World): void {
    for (const [playerId, count] of this.counts(world)) {
      const series = this.series.get(playerId);
      if (!series) continue;
      series.villagers.push(count.villagers);
      series.army.push(count.army);
      series.gatheredTotal.push(count.gathered);
    }
  }

  /** Each player's villagers, army and resources gathered right now. */
  private counts(world: World): Map<number, Sample> {
    const counts = new Map<number, Sample>();
    for (const player of world.players) {
      const gathered = player.tally.gathered;
      counts.set(player.id, { villagers: 0, army: 0, gathered: Math.round(costTotal(gathered)) });
    }
    for (const unit of world.units.values()) {
      const count = counts.get(unit.owner);
      if (!count) continue; // Wild animals.
      if (unitType(unit.kind).id === 'villager') count.villagers++;
      else count.army++;
    }
    return counts;
  }
}
