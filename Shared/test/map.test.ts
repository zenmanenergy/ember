import { describe, expect, it } from 'vitest';
import {
  Terrain,
  createMapSettings,
  generateMap,
  hashMap,
  orbit,
  slotsForPlayers,
  transformsFor,
} from '../src/index';
import type { GameMap, MapObjectKind } from '../src/index';

const SEEDS = [1, 42, 1234567, 0xdeadbeef, 99999];
const PLAYER_COUNTS = [2, 4, 8];

function objectAt(map: GameMap): Map<number, MapObjectKind> {
  const cells = new Map<number, MapObjectKind>();
  for (const object of map.objects) cells.set(object.y * map.size + object.x, object.kind);
  return cells;
}

describe('map generation', () => {
  it('is deterministic for the same seed', () => {
    for (const players of PLAYER_COUNTS) {
      const a = generateMap(createMapSettings(42, players));
      const b = generateMap(createMapSettings(42, players));
      expect(hashMap(a)).toBe(hashMap(b));
    }
  });

  it('gives different maps for different seeds', () => {
    const a = generateMap(createMapSettings(1, 2));
    const b = generateMap(createMapSettings(2, 2));
    expect(hashMap(a)).not.toBe(hashMap(b));
  });

  it('has one start per slot', () => {
    expect(generateMap(createMapSettings(1, 2)).starts.length).toBe(2);
    expect(generateMap(createMapSettings(1, 3)).starts.length).toBe(4);
    expect(generateMap(createMapSettings(1, 8)).starts.length).toBe(8);
  });

  it('terrain and objects are identical under every symmetry transform', () => {
    // Millions of cells are compared, so mismatches are collected and checked
    // once: an expect() per cell made this test take seconds on a small server.
    for (const seed of SEEDS) {
      for (const players of PLAYER_COUNTS) {
        const map = generateMap(createMapSettings(seed, players));
        const { size } = map;
        const m = size - 1;
        const cells = objectAt(map);
        const mismatches: string[] = [];
        for (const transform of transformsFor(map.settings.layout)) {
          for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
              const [tx, ty] = transform(x, y, m);
              const terrainDiffers = map.tiles[ty * size + tx] !== map.tiles[y * size + x];
              const objectDiffers = cells.get(ty * size + tx) !== cells.get(y * size + x);
              if ((terrainDiffers || objectDiffers) && mismatches.length < 5) {
                mismatches.push(`seed ${seed}, ${players} players: (${x}, ${y}) vs (${tx}, ${ty})`);
              }
            }
          }
        }
        expect(mismatches).toEqual([]);
      }
    }
  });

  it('starts are an orbit of slot 0 and sit on open ground', () => {
    for (const seed of SEEDS) {
      for (const players of PLAYER_COUNTS) {
        const map = generateMap(createMapSettings(seed, players));
        const first = map.starts[0];
        if (!first) throw new Error('no starts');
        const expected = orbit(first.x, first.y, map.size, map.settings.layout)
          .map(([x, y]) => `${x},${y}`)
          .sort();
        const actual = map.starts.map((s) => `${s.x},${s.y}`).sort();
        expect(actual).toEqual(expected);

        const cells = objectAt(map);
        for (const start of map.starts) {
          for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              const index = (start.y + dy) * map.size + (start.x + dx);
              expect(map.tiles[index] === Terrain.Grass || map.tiles[index] === Terrain.Dirt).toBe(true);
              expect(cells.has(index)).toBe(false);
            }
          }
        }
      }
    }
  });

  it('every start has the same resources within 16 tiles', () => {
    for (const seed of SEEDS) {
      for (const players of PLAYER_COUNTS) {
        const map = generateMap(createMapSettings(seed, players));
        const counts = map.starts.map((start) => {
          const tally: Record<string, number> = {};
          for (const object of map.objects) {
            const dx = object.x - start.x;
            const dy = object.y - start.y;
            if (dx * dx + dy * dy <= 16 * 16) tally[object.kind] = (tally[object.kind] ?? 0) + 1;
          }
          return JSON.stringify(Object.entries(tally).sort());
        });
        expect(new Set(counts).size).toBe(1);
        const kit = JSON.parse(counts[0] ?? '[]') as Array<[string, number]>;
        const kinds = kit.map(([kind]) => kind);
        expect(kinds).toContain('tree');
        expect(kinds).toContain('berries');
        expect(kinds).toContain('stone');
        expect(kinds).toContain('deer');
      }
    }
  });

  it('spreads players across slots', () => {
    expect(slotsForPlayers(2, 'c2')).toEqual([0, 1]);
    expect(slotsForPlayers(3, 'c4')).toEqual([0, 1, 2]);
    expect(slotsForPlayers(5, 'd4')).toEqual([0, 1, 3, 4, 6]);
    expect(slotsForPlayers(8, 'd4')).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
});
