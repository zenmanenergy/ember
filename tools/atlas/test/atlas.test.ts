import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildAtlas } from '../build';
import { CHARACTERS } from '../spec';
import { blank, frameSize, isTeamColor, pack, splitTeamColor, teamShade } from '../lib';
import { writeSampleArt } from '../sample-art';
import { TEAM_SUFFIX, frameNames } from '../../../Client/src/assets/art-manifest';

describe('atlas helpers', () => {
  it('recognises the three magenta shades and nothing else', () => {
    expect(isTeamColor(255, 0, 255)).toBe(true);
    expect(isTeamColor(204, 0, 204)).toBe(true);
    expect(isTeamColor(255, 102, 255)).toBe(true);
    expect(isTeamColor(200, 40, 60)).toBe(false); // berries
    expect(isTeamColor(139, 106, 69)).toBe(false); // hide
    expect(isTeamColor(255, 255, 255)).toBe(false);
    expect(teamShade(255, 102, 255)).toBeGreaterThan(teamShade(255, 0, 255));
    expect(teamShade(255, 0, 255)).toBeGreaterThan(teamShade(204, 0, 204));
  });

  it('splits team color into a mask', () => {
    const image = blank(2, 1);
    image.data.set([255, 0, 255, 255, 100, 80, 60, 255]);
    const split = splitTeamColor(image);
    expect(split.count).toBe(1);
    expect(split.mask.data[3]).toBe(255);
    expect(split.mask.data[7]).toBe(0);
    expect(split.base.data[0]).toBeLessThan(128); // no pink left in the base
    expect([...split.base.data.subarray(4, 8)]).toEqual([100, 80, 60, 255]);
  });

  it('works out frame sizes of strips and sheets', () => {
    expect(frameSize(512, 64, 8, 64)).toEqual({ w: 64, h: 64 });
    expect(frameSize(432, 72, 6, 72)).toEqual({ w: 72, h: 72 });
    expect(frameSize(256, 128, 8, 64)).toEqual({ w: 64, h: 64 }); // 4 × 2 grid
    expect(frameSize(192, 32, 6)).toEqual({ w: 32, h: 32 });
  });

  it('packs without overlaps and spills onto new pages', () => {
    const items = Array.from({ length: 60 }, (_, i) => ({ key: `k${i}`, w: 20 + (i % 7) * 9, h: 15 + (i % 5) * 11 }));
    const { placements, pages } = pack(items, 256, 2);
    expect(pages.length).toBeGreaterThan(1);
    const placed = items.map((item) => ({ ...item, ...(placements.get(item.key) as { page: number; x: number; y: number }) }));
    for (const a of placed) {
      expect(a.x + a.w).toBeLessThanOrEqual(256);
      expect(a.y + a.h).toBeLessThanOrEqual(256);
      for (const b of placed) {
        if (a === b || a.page !== b.page) continue;
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart).toBe(true);
      }
    }
  });
});

describe('atlas build', () => {
  it('packs the sample art into pages and a manifest', async () => {
    const src = await mkdtemp(path.join(os.tmpdir(), 'ember-art-'));
    const out = await mkdtemp(path.join(os.tmpdir(), 'ember-assets-'));
    try {
      await writeSampleArt(src);
      const result = await buildAtlas({ src, out, pageSize: 2048 });
      expect(result.warnings).toEqual([]);
      const manifest = JSON.parse(await readFile(path.join(out, 'manifest.json'), 'utf8'));
      expect(manifest.pages.length).toBeGreaterThan(0);
      // The villager walk came as one sheet with a row per direction.
      expect(manifest.units.villager.anims.walk).toMatchObject({ frames: 8, loop: true });
      expect(manifest.units.villager.anims.walk.dirs).toHaveLength(8);
      expect(manifest.units.villager.anims.death.loop).toBe(false);
      expect(manifest.units.deer.team).toBe(false);
      expect(manifest.units.deer.anims.carcass.dirs).toEqual(['any']);
      expect(manifest.buildings.hut_e1.anchor).toEqual([0.5, 0.75]);
      expect(manifest.resources.tree_pine.stages).toEqual({ full: 2, stump: 1 });
      expect(manifest.terrain.grass).toBe(4);
      expect(manifest.effects.hit_spark.frames).toBe(4);
      expect(manifest.icons.villager).toBe('ui/villager.png');
      const frames: Record<string, unknown> = {};
      for (const page of manifest.pages) Object.assign(frames, JSON.parse(await readFile(path.join(out, page), 'utf8')).frames);
      const walk = frameNames.unit('villager', 'walk', 'ne', 7);
      expect(frames[walk]).toBeDefined();
      expect(frames[walk + TEAM_SUFFIX]).toBeDefined(); // team-color mask
      expect(frames[frameNames.unit('deer', 'walk', 'ne', 0) + TEAM_SUFFIX]).toBeUndefined();
      expect(frames[frameNames.building('hut_e1', 'rubble') + TEAM_SUFFIX]).toBeUndefined();
      expect(result.coverage[0]).toBe(`Units and animals: 5 of ${Object.keys(CHARACTERS).length} complete`);
    } finally {
      await rm(src, { recursive: true, force: true });
      await rm(out, { recursive: true, force: true });
    }
  }, 60_000);

  it('writes an empty manifest when there is no art', async () => {
    const src = await mkdtemp(path.join(os.tmpdir(), 'ember-art-'));
    const out = await mkdtemp(path.join(os.tmpdir(), 'ember-assets-'));
    try {
      const result = await buildAtlas({ src, out });
      expect(result.frames).toBe(0);
      const manifest = JSON.parse(await readFile(path.join(out, 'manifest.json'), 'utf8'));
      expect(manifest.pages).toEqual([]);
      expect(manifest.units).toEqual({});
    } finally {
      await rm(src, { recursive: true, force: true });
      await rm(out, { recursive: true, force: true });
    }
  });
});
