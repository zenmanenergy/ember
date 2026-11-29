import { describe, expect, it } from 'vitest';
import { SnapshotDecoder, SnapshotEncoder } from '../src/index';
import type { ServerMessage, UnitSnapshot } from '../src/index';

type Snapshot = Extract<ServerMessage, { t: 'snapshot' }>;

function empty(tick: number): Snapshot {
  return { t: 'snapshot', tick, units: [], removed: [], paths: [], buildings: [], removedBuildings: [], nodes: [], shots: [], deaths: [], effects: [] };
}

function sorted(s: Snapshot): Snapshot {
  const byId = <T extends number[]>(list: T[]) => [...list].sort((a, b) => (a[0] as number) - (b[0] as number));
  const ids = (list: number[]) => [...list].sort((a, b) => a - b);
  const { me, ...rest } = s;
  const result: Snapshot = { ...rest, units: byId(s.units), nodes: byId(s.nodes), removed: ids(s.removed), removedBuildings: ids(s.removedBuildings), deaths: ids(s.deaths) };
  if (me) result.me = me;
  return result;
}

describe('snapshot codec', () => {
  it('round-trips every field', () => {
    const snapshot: Snapshot = {
      t: 'snapshot',
      tick: 123456,
      units: [
        [70001, 3, 2, 5000, 7000, 7, 0b1010111, 12, 85, 40],
        [5, 0, 9, 64, 11264, 0, 16, 300, 1, 0],
      ],
      removed: [9, 2, 400000],
      paths: [[70001, 5000, 7000, 5100, 6900, 4000, 8000], [5]],
      buildings: [
        { id: 900, owner: 3, kind: 1, x: 20, y: 30, built: 1000, hp: 1200, maxHp: 1400, queue: [1, 1005, 5001], train: 333, rally: [21.25, -0.5], advance: 999 },
        { id: 901, owner: 4, kind: 2, x: 0, y: 175, built: 12, hp: 3, maxHp: 400 },
      ],
      removedBuildings: [77],
      nodes: [[1, 0], [3000, 750]],
      me: [1200, 0, 55, 30, 0, 150, 150],
      shots: [[640, 1280, 70001, 14, 2]],
      deaths: [8, 3],
      effects: [[3, -64, 11264]],
    };
    const decoded = new SnapshotDecoder().decode(new SnapshotEncoder().encode(snapshot));
    expect(decoded).toEqual(sorted(snapshot));
  });

  it('sends only what changed, and decodes a long stream exactly', () => {
    const encoder = new SnapshotEncoder();
    const decoder = new SnapshotDecoder();
    const units = new Map<number, UnitSnapshot>();
    let seed = 7;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    let movingBytes = 0;
    for (let tick = 1; tick <= 300; tick++) {
      const s = empty(tick);
      for (let i = 0; i < 5; i++) {
        const id = 1000 + random(400);
        const old = units.get(id);
        const unit: UnitSnapshot = old
          ? [id, old[1], old[2], old[3] + random(9) - 4, old[4] + random(9) - 4, random(8), old[6], old[7], old[8] - random(2), old[9]]
          : [id, 1 + random(8), random(10), random(11000), random(11000), random(8), random(128), random(20), 50, 0];
        units.set(id, unit);
        s.units.push(unit);
      }
      if (tick % 10 === 0) {
        const gone = [...units.keys()][0];
        if (gone !== undefined) {
          units.delete(gone);
          s.removed.push(gone);
          s.units = s.units.filter((u) => u[0] !== gone);
        }
      }
      const bytes = encoder.encode(s);
      if (tick > 250) movingBytes += bytes.length;
      expect(decoder.decode(bytes)).toEqual(sorted(s));
    }
    // 50 snapshots of 5 mostly-moving units: a few bytes per unit, not ~45 as JSON.
    expect(movingBytes / (50 * 5)).toBeLessThan(12);
  });
});
