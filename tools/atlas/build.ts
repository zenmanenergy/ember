// Reads PixelLab exports from art-source/, slices them into frames, splits
// out the magenta team color into masks, and packs everything into atlas
// pages plus a manifest the game loads. See README.md in this folder.

import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { TEAM_SUFFIX, emptyManifest, frameNames } from '../../Client/src/assets/art-manifest';
import type { Anchor, ArtManifest } from '../../Client/src/assets/art-manifest';
import {
  ANIMATION_FPS,
  ANIMATION_FRAMES,
  BUILDINGS,
  BUILDING_STATES,
  CHARACTERS,
  DIRECTIONS,
  EFFECTS,
  ONE_SHOT,
  PROJECTILES,
  RESOURCES,
  TERRAIN,
  TERRAIN_VARIATIONS,
  UI_ICONS,
  UNDIRECTED,
  WALL_STATES,
} from './spec';
import { blit, blank, countTeamColor, crop, frameSize, gridFrames, groundAnchor, opaqueBounds, pack, splitTeamColor } from './lib';
import type { Image, Rect } from './lib';

export interface BuildOptions {
  /** Folder with the raw exports (art-source). */
  src: string;
  /** Output folder (Client/public/assets). */
  out: string;
  /** Largest atlas page, in pixels. Default 2048. */
  pageSize?: number;
}

export interface BuildResult {
  manifest: ArtManifest;
  warnings: string[];
  /** Human-readable lines: what the spec asks for and how much of it exists. */
  coverage: string[];
  frames: number;
  pages: number;
}

/** Files the tool writes into the output folder (everything else there is left alone). */
const OUTPUT_PATTERN = /^(atlas-\d+\.(png|json)|manifest\.json)$/;
const STAGES = ['full', 'half', 'low', 'empty', 'stump'];

async function readImage(file: string): Promise<Image> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.length) };
}

async function pngFiles(dir: string): Promise<string[]> {
  try {
    const names = await readdir(dir);
    return names.filter((name) => name.toLowerCase().endsWith('.png')).sort();
  } catch {
    return [];
  }
}

async function subdirs(dir: string): Promise<string[]> {
  try {
    const names = await readdir(dir);
    const result: string[] = [];
    for (const name of names) if ((await stat(path.join(dir, name))).isDirectory()) result.push(name);
    return result.sort();
  } catch {
    return [];
  }
}

async function readAnchors(src: string, warnings: string[]): Promise<Record<string, Anchor>> {
  try {
    const parsed: unknown = JSON.parse(await readFile(path.join(src, 'anchors.json'), 'utf8'));
    if (typeof parsed !== 'object' || parsed === null) throw new Error('not an object');
    const anchors: Record<string, Anchor> = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (Array.isArray(value) && value.length === 2 && value.every((n) => typeof n === 'number')) anchors[id] = [value[0] as number, value[1] as number];
      else warnings.push(`anchors.json: ${id} should be [x, y] fractions`);
    }
    return anchors;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') warnings.push(`anchors.json could not be read: ${(error as Error).message}`);
    return {};
  }
}

const round = (n: number) => Math.round(n * 1000) / 1000;

export async function buildAtlas(options: BuildOptions): Promise<BuildResult> {
  const { src, out } = options;
  const pageSize = options.pageSize ?? 2048;
  const warnings: string[] = [];
  const manifest = emptyManifest();
  /** Every picture to pack, by frame name. */
  const sprites = new Map<string, Image>();
  const anchors = await readAnchors(src, warnings);

  const add = (name: string, image: Image, team: boolean, where: string) => {
    if (team) {
      const split = splitTeamColor(image);
      sprites.set(name, split.base);
      if (split.count > 0) sprites.set(name + TEAM_SUFFIX, split.mask);
      return split.count;
    }
    const magenta = countTeamColor(image);
    if (magenta > 4) warnings.push(`${where}: ${magenta} magenta pixels in art that has no team color`);
    sprites.set(name, image);
    return 0;
  };

  // Units and animals.
  for (const group of ['units', 'animals']) {
    for (const id of await subdirs(path.join(src, group))) {
      const spec = CHARACTERS[id];
      if (!spec) warnings.push(`${group}/${id}: not in the sprite spec (still packed)`);
      const team = spec?.team ?? group === 'units';
      const entry: ArtManifest['units'][string] = { anchor: [0.5, 0.85], team, anims: {} };
      let anchorFrom: { image: Image; score: number } | null = null;
      let teamPixels = 0;
      for (const file of await pngFiles(path.join(src, group, id))) {
        const where = `${group}/${id}/${file}`;
        const stem = file.slice(0, -4);
        if (!stem.startsWith(`${id}_`)) {
          warnings.push(`${where}: name should start with ${id}_`);
          continue;
        }
        const parts = stem.slice(id.length + 1).split('_');
        const last = parts[parts.length - 1] as string;
        const dir = (DIRECTIONS as readonly string[]).includes(last) && parts.length > 1 ? last : null;
        const anim = (dir ? parts.slice(0, -1) : parts).join('_');
        const expected = ANIMATION_FRAMES[anim] ?? 0;
        if (!ANIMATION_FRAMES[anim]) warnings.push(`${where}: unknown animation "${anim}" (still packed)`);
        const image = await readImage(path.join(src, group, id, file));

        // Which directions this file holds, and the frames for each.
        const rows: Array<{ dir: string; rects: Rect[] }> = [];
        if (dir) {
          const size = frameSize(image.width, image.height, expected, spec?.canvas);
          rows.push({ dir, rects: gridFrames(image.width, image.height, size.w, size.h, expected || undefined) });
        } else if (!UNDIRECTED.has(anim) && image.height >= 8 && image.height % 8 === 0 && image.width % (image.height / 8) === 0) {
          // A sheet with one row per direction (s, se, e, ne, n, nw, w, sw).
          const h = image.height / 8;
          const w = spec?.canvas && image.width % spec.canvas === 0 && spec.canvas === h ? spec.canvas : h;
          DIRECTIONS.forEach((name, row) => {
            const rects = gridFrames(image.width, h, w, h, expected || undefined).map((r) => ({ ...r, y: row * h }));
            rows.push({ dir: name, rects });
          });
        } else {
          const size = frameSize(image.width, image.height, expected || 1, spec?.canvas);
          rows.push({ dir: 'any', rects: gridFrames(image.width, image.height, size.w, size.h, expected || undefined) });
        }

        for (const { dir: dirName, rects } of rows) {
          // Drop empty frames at the end of a padded sheet.
          const frames = rects.map((rect) => crop(image, rect));
          while (frames.length > 1 && !opaqueBounds(frames[frames.length - 1] as Image)) frames.pop();
          if (expected && frames.length !== expected) warnings.push(`${where}${dirName === 'any' || dir ? '' : ` (${dirName})`}: ${frames.length} frames, the spec says ${expected}`);
          if (spec && frames[0] && (frames[0].width !== spec.canvas || frames[0].height !== spec.canvas)) {
            warnings.push(`${where}: frames are ${frames[0].width} × ${frames[0].height}, the spec says ${spec.canvas} × ${spec.canvas}`);
          }
          frames.forEach((frame, index) => {
            teamPixels += add(frameNames.unit(id, anim, dirName, index), frame, team, where);
          });
          const info = entry.anims[anim] ?? {
            frames: frames.length,
            fps: ANIMATION_FPS[anim] ?? 10,
            loop: !ONE_SHOT.has(anim) && frames.length > 1,
            dirs: [],
          };
          info.frames = Math.min(info.frames, frames.length);
          if (!info.dirs.includes(dirName)) info.dirs.push(dirName);
          entry.anims[anim] = info;
          // Ground point from the best standing frame: idle facing s, else anything.
          const score = (anim === 'idle' ? 2 : anim === 'walk' ? 1 : 0) + (dirName === 's' ? 1 : 0);
          if (frames[0] && anim !== 'carcass' && anim !== 'death' && (!anchorFrom || score > anchorFrom.score)) anchorFrom = { image: frames[0], score };
        }
      }
      if (Object.keys(entry.anims).length === 0) continue;
      if (team && teamPixels === 0) warnings.push(`${group}/${id}: no magenta team color found`);
      const anchor = anchors[id] ?? (anchorFrom ? [0.5, round(groundAnchor(anchorFrom.image))] : entry.anchor);
      entry.anchor = anchor as Anchor;
      for (const info of Object.values(entry.anims)) info.dirs.sort((a, b) => DIRECTIONS.indexOf(a as never) - DIRECTIONS.indexOf(b as never));
      manifest.units[id] = entry;
    }
  }

  // Buildings: one picture per state.
  for (const id of await subdirs(path.join(src, 'buildings'))) {
    const footprint = BUILDINGS[id];
    if (footprint === undefined) warnings.push(`buildings/${id}: not in the sprite spec (still packed)`);
    const states: string[] = [];
    let size = { w: 0, h: 0 };
    let teamPixels = 0;
    for (const file of await pngFiles(path.join(src, 'buildings', id))) {
      const where = `buildings/${id}/${file}`;
      const stem = file.slice(0, -4);
      const state = stem.startsWith(`${id}_`) ? stem.slice(id.length + 1) : '';
      if (!(BUILDING_STATES as readonly string[]).includes(state)) {
        warnings.push(`${where}: expected ${id}_<state>.png with state ${BUILDING_STATES.join(', ')}`);
        continue;
      }
      const image = await readImage(path.join(src, 'buildings', id, file));
      if (footprint !== undefined && image.width !== footprint * 64) {
        warnings.push(`${where}: ${image.width} px wide, a ${footprint} × ${footprint} building should be ${footprint * 64}`);
      }
      size = { w: image.width, h: image.height };
      // Rubble has no team color.
      teamPixels += add(frameNames.building(id, state), image, state !== 'rubble', where);
      states.push(state);
    }
    if (states.length === 0) continue;
    if (teamPixels === 0) warnings.push(`buildings/${id}: no magenta team color found`);
    const tiles = footprint ?? Math.max(1, Math.round(size.w / 64));
    // The footprint diamond's bottom corner sits at the bottom of the canvas;
    // the game places buildings by the center of their footprint.
    const anchor: Anchor = anchors[id] ?? [0.5, round(1 - (tiles * 16) / size.h)];
    manifest.buildings[id] = { anchor, team: true, states };
  }

  // Resources: <id>_<stage>.png or <id>_<stage>_<n>.png for variations.
  {
    const found = new Map<string, Map<string, Array<{ n: number; file: string }>>>();
    for (const file of await pngFiles(path.join(src, 'resources'))) {
      const match = /^(.+?)_(full|half|low|empty|stump)(?:_(\d+))?\.png$/i.exec(file);
      if (!match) {
        warnings.push(`resources/${file}: expected <id>_<stage>.png (stages ${STAGES.join(', ')})`);
        continue;
      }
      const [, id, stage, n] = match as unknown as [string, string, string, string | undefined];
      if (!RESOURCES[id]) warnings.push(`resources/${file}: ${id} is not in the sprite spec (still packed)`);
      const stages = found.get(id) ?? new Map();
      const list = stages.get(stage) ?? [];
      list.push({ n: Number(n ?? 0), file });
      stages.set(stage, list);
      found.set(id, stages);
    }
    for (const [id, stages] of found) {
      const entry: ArtManifest['resources'][string] = { anchor: [0.5, 0.85], stages: {} };
      let anchorImage: Image | null = null;
      for (const [stage, list] of stages) {
        list.sort((a, b) => a.n - b.n);
        for (const [index, { file }] of list.entries()) {
          const image = await readImage(path.join(src, 'resources', file));
          add(frameNames.resource(id, stage, index), image, false, `resources/${file}`);
          if (stage === 'full' && !anchorImage) anchorImage = image;
        }
        entry.stages[stage] = list.length;
      }
      entry.anchor = anchors[id] ?? (anchorImage ? [0.5, round(groundAnchor(anchorImage))] : entry.anchor);
      manifest.resources[id] = entry;
    }
  }

  // Terrain: <id>_<n>.png tiles, or one <id>.png sheet of 64 × 32 tiles.
  {
    const found = new Map<string, Image[]>();
    for (const file of await pngFiles(path.join(src, 'terrain'))) {
      const stem = file.slice(0, -4);
      const match = /^(.+)_(\d+)$/.exec(stem);
      const id = match ? (match[1] as string) : stem;
      if (!TERRAIN.includes(id)) warnings.push(`terrain/${file}: ${id} is not a terrain in the spec (still packed)`);
      const image = await readImage(path.join(src, 'terrain', file));
      const list = found.get(id) ?? [];
      if (image.width === 64 && image.height === 32) list.push(image);
      else if (image.width % 64 === 0 && image.height % 32 === 0) {
        for (const rect of gridFrames(image.width, image.height, 64, 32)) {
          const tile = crop(image, rect);
          if (opaqueBounds(tile)) list.push(tile);
        }
      } else {
        warnings.push(`terrain/${file}: ${image.width} × ${image.height}, tiles should be 64 × 32`);
        list.push(image);
      }
      found.set(id, list);
    }
    for (const [id, tiles] of found) {
      tiles.forEach((tile, index) => add(frameNames.terrain(id, index), tile, false, `terrain/${id}`));
      manifest.terrain[id] = tiles.length;
    }
  }

  // Effects: strips, frames left to right.
  for (const file of await pngFiles(path.join(src, 'fx'))) {
    const id = file.slice(0, -4);
    const spec = EFFECTS[id];
    if (!spec) warnings.push(`fx/${file}: not in the sprite spec (still packed)`);
    const image = await readImage(path.join(src, 'fx', file));
    const width = spec && image.width % spec.width === 0 ? spec.width : image.height;
    const frames = gridFrames(image.width, image.height, width, image.height).map((rect) => crop(image, rect));
    if (spec && frames.length !== spec.frames) warnings.push(`fx/${file}: ${frames.length} frames, the spec says ${spec.frames}`);
    frames.forEach((frame, index) => add(frameNames.effect(id, index), frame, false, `fx/${file}`));
    const grounded = ['lightning', 'smoke', 'building_fire', 'construct_dust', 'heal_glow'].includes(id);
    manifest.effects[id] = {
      frames: frames.length,
      fps: spec?.fps ?? 12,
      loop: spec?.loop ?? false,
      anchor: anchors[id] ?? [0.5, grounded ? 0.95 : 0.5],
    };
  }

  // Projectiles: one picture each, pointing east.
  for (const file of await pngFiles(path.join(src, 'projectiles'))) {
    const id = file.slice(0, -4);
    if (!PROJECTILES.includes(id)) warnings.push(`projectiles/${file}: not in the sprite spec (still packed)`);
    add(frameNames.projectile(id), await readImage(path.join(src, 'projectiles', file)), false, `projectiles/${file}`);
    manifest.projectiles.push(id);
  }

  // Clear old output, then write the pages.
  await mkdir(out, { recursive: true });
  for (const name of await readdir(out)) if (OUTPUT_PATTERN.test(name)) await rm(path.join(out, name));
  await rm(path.join(out, 'ui'), { recursive: true, force: true });

  const trimmed = new Map<string, { image: Image; bounds: Rect; source: Image }>();
  for (const [name, image] of sprites) {
    const bounds = opaqueBounds(image) ?? { x: 0, y: 0, w: 1, h: 1 };
    trimmed.set(name, { image: crop(image, bounds), bounds, source: image });
  }
  const { placements, pages } = sprites.size > 0
    ? pack([...trimmed].map(([key, t]) => ({ key, w: t.bounds.w, h: t.bounds.h })), pageSize)
    : { placements: new Map(), pages: [] };

  for (let page = 0; page < pages.length; page++) {
    const size = pages[page] as { w: number; h: number };
    const canvas = blank(size.w, size.h);
    const frames: Record<string, unknown> = {};
    for (const [name, t] of trimmed) {
      const place = placements.get(name);
      if (!place || place.page !== page) continue;
      blit(canvas, t.image, place.x, place.y);
      frames[name] = {
        frame: { x: place.x, y: place.y, w: t.bounds.w, h: t.bounds.h },
        rotated: false,
        trimmed: t.bounds.w !== t.source.width || t.bounds.h !== t.source.height,
        spriteSourceSize: { x: t.bounds.x, y: t.bounds.y, w: t.bounds.w, h: t.bounds.h },
        sourceSize: { w: t.source.width, h: t.source.height },
      };
    }
    const image = `atlas-${page}.png`;
    await sharp(Buffer.from(canvas.data.buffer, canvas.data.byteOffset, canvas.data.length), {
      raw: { width: size.w, height: size.h, channels: 4 },
    })
      .png({ compressionLevel: 9 })
      .toFile(path.join(out, image));
    const json = { frames, meta: { app: 'ember tools/atlas', image, format: 'RGBA8888', size: { w: size.w, h: size.h }, scale: 1 } };
    await writeFile(path.join(out, `atlas-${page}.json`), JSON.stringify(json));
    manifest.pages.push(`atlas-${page}.json`);
  }

  // UI icons are plain images for the HTML interface, 64 × 64.
  const icons = await pngFiles(path.join(src, 'ui'));
  if (icons.length > 0) await mkdir(path.join(out, 'ui'), { recursive: true });
  for (const file of icons) {
    const id = file.slice(0, -4);
    const meta = await sharp(path.join(src, 'ui', file)).metadata();
    if (meta.width !== 64 || meta.height !== 64) warnings.push(`ui/${file}: ${meta.width} × ${meta.height}, resized to 64 × 64`);
    await sharp(path.join(src, 'ui', file)).resize(64, 64, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(path.join(out, 'ui', file));
    manifest.icons[id] = `ui/${file}`;
  }

  await writeFile(path.join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`);
  return { manifest, warnings, coverage: coverage(manifest), frames: sprites.size, pages: pages.length };
}

/** What the spec asks for against what was packed, one line per group. */
export function coverage(manifest: ArtManifest): string[] {
  const lines: string[] = [];
  const characters = Object.entries(CHARACTERS).map(([id, spec]) => {
    const have = manifest.units[id];
    const sets = spec.anims.map((anim) => {
      const dirs = have?.anims[anim]?.dirs ?? [];
      return UNDIRECTED.has(anim) ? (dirs.length > 0 ? 1 : 0) : dirs.includes('any') ? 1 : dirs.length / 8;
    });
    const done = sets.reduce((a, b) => a + b, 0);
    return { id, done, total: spec.anims.length };
  });
  const complete = characters.filter((c) => c.done >= c.total).length;
  lines.push(`Units and animals: ${complete} of ${characters.length} complete`);
  for (const c of characters) if (c.done > 0 && c.done < c.total) lines.push(`  ${c.id}: ${Math.round((c.done / c.total) * 100)}% of its animations`);
  const missingUnits = characters.filter((c) => c.done === 0).map((c) => c.id);
  if (missingUnits.length > 0) lines.push(`  not started: ${missingUnits.join(', ')}`);

  const buildingIds = Object.keys(BUILDINGS);
  const buildingsDone = buildingIds.filter((id) => {
    const states = manifest.buildings[id]?.states ?? [];
    const wanted: readonly string[] = id.startsWith('palisade') ? WALL_STATES : BUILDING_STATES;
    return wanted.every((s) => states.includes(s));
  });
  lines.push(`Buildings: ${buildingsDone.length} of ${buildingIds.length} with every state`);
  const missingBuildings = buildingIds.filter((id) => !manifest.buildings[id]);
  if (missingBuildings.length > 0) lines.push(`  not started: ${missingBuildings.join(', ')}`);

  const terrainDone = TERRAIN.filter((id) => (manifest.terrain[id] ?? 0) >= TERRAIN_VARIATIONS);
  lines.push(`Terrain: ${terrainDone.length} of ${TERRAIN.length} with ${TERRAIN_VARIATIONS} variations`);
  const resourceIds = Object.keys(RESOURCES);
  lines.push(`Resources: ${resourceIds.filter((id) => manifest.resources[id]).length} of ${resourceIds.length}`);
  lines.push(`Effects: ${Object.keys(EFFECTS).filter((id) => manifest.effects[id]).length} of ${Object.keys(EFFECTS).length}`);
  lines.push(`Projectiles: ${PROJECTILES.filter((id) => manifest.projectiles.includes(id)).length} of ${PROJECTILES.length}`);
  lines.push(`UI icons: ${UI_ICONS.filter((id) => manifest.icons[id]).length} of ${UI_ICONS.length}`);
  return lines;
}
