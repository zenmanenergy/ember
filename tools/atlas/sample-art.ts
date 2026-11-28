// Generates a small set of simple test sprites, named and sized like the
// PixelLab exports in the sprite spec, so the atlas tool and the game's
// sprite drawing can be tried before real art exists. Not game art: plain
// shapes, with team color in magenta. Used by the tests and by
// npm run atlas -- --sample.

import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { ANIMATION_FRAMES, CHARACTERS, DIRECTIONS, EFFECTS } from './spec';
import { blank } from './lib';
import type { Image } from './lib';

type Color = [number, number, number, number?];

const MAGENTA: Color = [255, 0, 255];
const MAGENTA_DARK: Color = [204, 0, 204];
const MAGENTA_LIGHT: Color = [255, 102, 255];
const SKIN: Color = [201, 154, 110];
const HAIR: Color = [59, 39, 22];
const OUTLINE: Color = [40, 28, 20];
const SHADOW: Color = [0, 0, 0, 0.3];

function plot(image: Image, x: number, y: number, color: Color): void {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || py < 0 || px >= image.width || py >= image.height) return;
  const i = (py * image.width + px) * 4;
  const a = color[3] ?? 1;
  const d = image.data;
  const da = (d[i + 3] as number) / 255;
  const outA = a + da * (1 - a);
  if (outA <= 0) return;
  for (let c = 0; c < 3; c++) d[i + c] = Math.round(((color[c] as number) * a + (d[i + c] as number) * da * (1 - a)) / outA);
  d[i + 3] = Math.round(outA * 255);
}

function rect(image: Image, x: number, y: number, w: number, h: number, color: Color): void {
  for (let py = Math.round(y); py < Math.round(y + h); py++) for (let px = Math.round(x); px < Math.round(x + w); px++) plot(image, px, py, color);
}

function ellipse(image: Image, cx: number, cy: number, rx: number, ry: number, color: Color): void {
  for (let py = Math.floor(cy - ry); py <= Math.ceil(cy + ry); py++) {
    for (let px = Math.floor(cx - rx); px <= Math.ceil(cx + rx); px++) {
      const dx = (px - cx) / rx;
      const dy = (py - cy) / ry;
      if (dx * dx + dy * dy <= 1) plot(image, px, py, color);
    }
  }
}

function line(image: Image, x0: number, y0: number, x1: number, y1: number, width: number, color: Color): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    ellipse(image, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, width / 2, width / 2, color);
  }
}

/** Screen-space facing vector for a direction index (0 s, 1 se, 2 e ...). */
function facing(dir: number): { x: number; y: number } {
  const angle = Math.PI / 2 - (dir * Math.PI) / 4;
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

interface Look {
  body: Color;
  weapon: 'club' | 'rock' | 'bow' | 'axe' | 'spear' | 'staff' | 'none';
  big?: boolean;
}

const LOOKS: Record<string, Look> = {
  villager: { body: [139, 106, 69], weapon: 'none' },
  club_fighter: { body: [110, 80, 52], weapon: 'club' },
  rock_thrower: { body: [150, 120, 80], weapon: 'rock' },
  runner: { body: [170, 130, 90], weapon: 'none' },
  spear_fighter: { body: [120, 90, 60], weapon: 'spear' },
  axe_warrior: { body: [100, 75, 50], weapon: 'axe' },
  bow_hunter: { body: [122, 90, 58], weapon: 'bow' },
  shaman: { body: [94, 74, 58], weapon: 'staff' },
  chieftain: { body: [74, 50, 32], weapon: 'club', big: true },
};

/** One frame of a person: anim, direction index and frame number. */
function person(size: number, look: Look, anim: string, dir: number, frame: number, frames: number): Image {
  const image = blank(size, size);
  const gx = size / 2;
  const gy = size * 0.875;
  const f = facing(dir);
  const t = frames > 1 ? frame / frames : 0;
  ellipse(image, gx, gy, size * 0.19, size * 0.08, SHADOW);

  if (anim === 'death') {
    // Falls over: the figure gets lower and wider.
    const k = Math.min(1, (frame + 1) / frames);
    const h = 26 * (1 - k * 0.75);
    rect(image, gx - 5 - k * 8, gy - h, 10 + k * 16, h * 0.7, look.body);
    ellipse(image, gx + (k * 14 * (f.x >= 0 ? 1 : -1)), gy - h - 2 + k * 6, 4, 4, SKIN);
    rect(image, gx - 5 - k * 8, gy - h * 0.55, 10 + k * 16, 2, MAGENTA);
    return image;
  }

  const walking = anim === 'walk' || anim === 'carry-walk';
  const swing = walking ? Math.sin(t * Math.PI * 2) * 4 : 0;
  const bob = walking ? Math.abs(Math.sin(t * Math.PI * 2)) * 1.5 : anim === 'idle' ? Math.sin(t * Math.PI * 2) * 0.6 : 0;
  const scale = look.big ? 1.15 : 1;
  const top = gy - 34 * scale - bob;
  // Legs.
  line(image, gx - 2, gy - 12 * scale - bob, gx - 3 + swing * f.x - swing * 0.3, gy - 1, 2.5, SKIN);
  line(image, gx + 2, gy - 12 * scale - bob, gx + 3 - swing * f.x + swing * 0.3, gy - 1, 2.5, SKIN);
  // Body with a magenta sash.
  rect(image, gx - 6 * scale, top + 9, 12 * scale, 14 * scale, look.body);
  rect(image, gx - 6 * scale, top + 16, 12 * scale, 2, MAGENTA);
  rect(image, gx - 6 * scale, top + 18, 12 * scale, 1, MAGENTA_DARK);
  // Head, turned toward the facing; seen from behind when facing away.
  const hx = gx + f.x * 1.5;
  ellipse(image, hx, top + 5, 4.5 * scale, 4.5 * scale, f.y < -0.3 ? HAIR : SKIN);
  if (f.y >= -0.3) ellipse(image, hx - f.x, top + 2, 4 * scale, 2.5, HAIR);
  rect(image, hx - 4.5 * scale, top + 3, 9 * scale, 1.5, MAGENTA_LIGHT);
  rect(image, hx - 4.5 * scale, top + 4.5, 9 * scale, 1, MAGENTA);
  if (f.y > -0.3 && Math.abs(f.x) > 0.2) plot(image, hx + f.x * 4, top + 5, OUTLINE);

  // Arm and what it holds.
  const working = anim === 'attack' || anim === 'chop' || anim === 'mine' || anim === 'build' || anim === 'cast';
  const raise = working ? Math.sin(t * Math.PI * 2) * 0.9 : 0;
  const side = f.x >= 0 ? 1 : -1;
  const sx = gx + side * 6 * scale;
  const sy = top + 11;
  const ax = sx + side * Math.cos(-0.6 + raise) * 7;
  const ay = sy + Math.sin(0.9 - raise) * 7;
  line(image, sx, sy, ax, ay, 2, SKIN);
  const wood: Color = [107, 69, 38];
  switch (look.weapon) {
    case 'club':
      line(image, ax, ay, ax + side * 5, ay - 12 + raise * 4, 3, wood);
      ellipse(image, ax + side * 5, ay - 13 + raise * 4, 3, 3, wood);
      break;
    case 'axe':
      line(image, ax, ay, ax + side * 4, ay - 13 + raise * 4, 2, wood);
      rect(image, ax + side * 4 - 2, ay - 16 + raise * 4, 6, 5, [122, 122, 130]);
      break;
    case 'spear':
    case 'staff':
      line(image, ax, ay + 8, ax + side * 3, ay - 20, 1.5, wood);
      ellipse(image, ax + side * 3, ay - 21, 2, 2, look.weapon === 'spear' ? [90, 90, 98] : [190, 230, 255]);
      break;
    case 'bow':
      for (let i = -8; i <= 8; i++) plot(image, ax + side * (3 - Math.abs(i) * 0.25), ay - 6 + i, wood);
      break;
    case 'rock':
      ellipse(image, ax, ay - (working ? 4 : 0), 2.5, 2.5, [154, 154, 158]);
      break;
    default:
      break;
  }
  if (anim === 'chop' || anim === 'mine') line(image, ax, ay, ax + side * 4, ay - 8, 2, anim === 'chop' ? [140, 140, 150] : [110, 110, 118]);
  if (anim === 'carry-walk') rect(image, gx - side * 8, top + 6, 8, 6, [138, 90, 46]);
  if (anim === 'forage') ellipse(image, ax, ay + 2, 3, 2, [200, 40, 60]);
  return image;
}

function deer(anim: string, dir: number, frame: number, frames: number): Image {
  const image = blank(64, 64);
  const f = facing(dir);
  const t = frames > 1 ? frame / frames : 0;
  const brown: Color = [155, 99, 50];
  const dark: Color = [107, 66, 34];
  ellipse(image, 32, 56, 13, 5, SHADOW);
  if (anim === 'death' || anim === 'carcass') {
    const k = anim === 'carcass' ? 1 : (frame + 1) / frames;
    ellipse(image, 32, 52 - (1 - k) * 8, 12, 5 + (1 - k) * 2, brown);
    ellipse(image, 32 + 13, 52 - (1 - k) * 12, 3.5, 3.5, brown);
    return image;
  }
  const swing = anim === 'walk' ? Math.sin(t * Math.PI * 2) * 3 : 0;
  const len = 10 * Math.max(0.45, Math.abs(f.x));
  for (const [ox, s] of [[-len * 0.6, 1], [len * 0.6, -1]] as const) line(image, 32 + ox, 46, 32 + ox + swing * s * f.x, 56, 2, dark);
  ellipse(image, 32, 44, len + 2, 5, brown);
  const hx = 32 + f.x * (len + 3);
  const hy = 38 + f.y * 3;
  ellipse(image, hx, hy, 3.5, 3.5, brown);
  line(image, hx, hy - 3, hx - 2, hy - 9, 1, [77, 48, 24]);
  line(image, hx, hy - 3, hx + 2, hy - 9, 1, [77, 48, 24]);
  return image;
}

function building(id: string, state: string, tiles: number): Image {
  const w = tiles * 64;
  const h = tiles === 3 ? 192 : 128;
  const image = blank(w, h);
  const bottom = h - 1;
  const cx = w / 2;
  const cy = bottom - tiles * 16;
  // Footprint diamond as cleared ground.
  for (let y = 0; y <= tiles * 32; y++) {
    const half = (tiles * 32 - Math.abs(y - tiles * 16) * 2);
    rect(image, cx - half, cy - tiles * 16 + y, half * 2, 1, state === 'found' ? [120, 95, 60, 0.7] : [94, 65, 39, 0.8]);
  }
  if (state === 'rubble') {
    for (let i = 0; i < 9; i++) ellipse(image, cx - 30 + (i % 3) * 25, cy - 4 + Math.floor(i / 3) * 6, 8, 4, [90, 70, 50]);
    return image;
  }
  if (state === 'found') {
    for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) line(image, cx + x * tiles * 26, cy + y * tiles * 13, cx + x * tiles * 26, cy + y * tiles * 13 - 10, 2, [107, 69, 38]);
    rect(image, cx - 4, cy - 14, 8, 3, MAGENTA);
    return image;
  }
  const height = (state === 'half' ? 0.5 : 1) * tiles * 26;
  const hide: Color = state === 'dmg' ? [110, 85, 60] : [138, 106, 72];
  const dark: Color = state === 'dmg' ? [80, 60, 42] : [110, 82, 56];
  if (id.startsWith('hearth')) {
    for (const [ox, oy] of [[0, -18], [-34, 4], [34, 4]] as const) {
      for (let y = 0; y < height * 0.8; y++) {
        const half = (y / (height * 0.8)) * 18;
        rect(image, cx + ox - half, cy + oy - height * 0.8 + y, half, 1, hide);
        rect(image, cx + ox, cy + oy - height * 0.8 + y, half, 1, dark);
      }
      rect(image, cx + ox - 5, cy + oy - 10, 10, 4, MAGENTA);
    }
    ellipse(image, cx, cy + 14, 12, 6, [74, 74, 74]);
    ellipse(image, cx, cy + 10, 5, 7, [232, 104, 42]);
  } else {
    ellipse(image, cx, cy, tiles * 20, height * 0.9, hide);
    ellipse(image, cx + tiles * 6, cy - 2, tiles * 12, height * 0.8, dark);
    rect(image, cx - tiles * 16, cy - height * 0.35, tiles * 32, 4, MAGENTA);
    rect(image, cx - tiles * 16, cy - height * 0.35 + 4, tiles * 32, 1, MAGENTA_DARK);
    rect(image, cx - 5, cy - 10, 10, 14, [42, 30, 20]);
  }
  if (state === 'dmg') for (let i = 0; i < 5; i++) rect(image, cx - 20 + i * 9, cy - height * 0.5 + (i % 2) * 6, 4, 3, [30, 22, 16]);
  return image;
}

function tree(stage: string, variation: number): Image {
  const image = blank(64, 128);
  ellipse(image, 32, 118, 14, 6, SHADOW);
  rect(image, 29, stage === 'stump' ? 110 : 90, 6, stage === 'stump' ? 8 : 28, [91, 58, 30]);
  if (stage === 'stump') return image;
  const tall = 70 + variation * 8;
  for (let y = 0; y < tall; y++) {
    const half = (y / tall) * (16 + variation * 2);
    rect(image, 32 - half, 100 - tall + y, half, 1, [35, 77, 38]);
    rect(image, 32, 100 - tall + y, half, 1, [27, 61, 30]);
  }
  return image;
}

function bush(stage: string): Image {
  const image = blank(64, 64);
  ellipse(image, 32, 54, 14, 6, SHADOW);
  ellipse(image, 32, 46, 14, 9, [63, 122, 47]);
  const berries = stage === 'full' ? 7 : stage === 'half' ? 3 : 0;
  for (let i = 0; i < berries; i++) ellipse(image, 22 + ((i * 7) % 20), 41 + ((i * 5) % 9), 2.2, 2.2, [200, 40, 60]);
  return image;
}

function tile(color: Color, variation: number): Image {
  const image = blank(64, 32);
  for (let y = 0; y < 32; y++) {
    const half = 32 - Math.abs(y - 15.5) * 2;
    for (let x = Math.ceil(32 - half); x < 32 + half; x++) {
      const noise = ((x * 31 + y * 17 + variation * 13) % 7) / 60;
      plot(image, x, y, [color[0] * (0.95 + noise), color[1] * (0.95 + noise), color[2] * (0.95 + noise)]);
    }
  }
  return image;
}

function effectStrip(id: string): Image {
  const spec = EFFECTS[id] as { width: number; frames: number };
  const h = id === 'lightning' ? 192 : spec.width;
  const image = blank(spec.width * spec.frames, h);
  for (let f = 0; f < spec.frames; f++) {
    const t = (f + 1) / spec.frames;
    const cx = f * spec.width + spec.width / 2;
    const cy = h / 2;
    switch (id) {
      case 'hit_spark':
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          line(image, cx, cy, cx + Math.cos(a) * 12 * t, cy + Math.sin(a) * 12 * t, 2, [255, 240, 160, 1 - t * 0.6]);
        }
        break;
      case 'dust_puff':
        ellipse(image, cx, cy + 4, 5 + t * 9, 3 + t * 5, [180, 160, 130, 0.8 - t * 0.6]);
        break;
      case 'building_fire':
        for (let i = 0; i < 3; i++) ellipse(image, cx - 10 + i * 10, h - 14 - ((f + i * 3) % 8), 6, 12 + ((f + i) % 3) * 3, [255, 120 + i * 40, 30, 0.85]);
        break;
      case 'smoke':
        for (let i = 0; i < 3; i++) ellipse(image, cx + Math.sin(f + i) * 6, h - 10 - i * 18 - (f % 4) * 3, 8 + i * 3, 7 + i * 2, [110, 110, 110, 0.5 - i * 0.12]);
        break;
      default:
        ellipse(image, cx, cy, spec.width * 0.3 * t, spec.width * 0.3 * t, [255, 255, 200, 0.6]);
    }
  }
  return image;
}

function icon(color: Color, mark: Color): Image {
  const image = blank(64, 64);
  rect(image, 0, 0, 64, 64, [34, 30, 26]);
  ellipse(image, 32, 34, 20, 20, color);
  ellipse(image, 32, 26, 9, 9, mark);
  return image;
}

async function save(image: Image, file: string): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await sharp(Buffer.from(image.data.buffer, image.data.byteOffset, image.data.length), {
    raw: { width: image.width, height: image.height, channels: 4 },
  })
    .png()
    .toFile(file);
}

/** Places frames side by side in one strip. */
function strip(frames: Image[]): Image {
  const first = frames[0] as Image;
  const out = blank(first.width * frames.length, first.height);
  frames.forEach((frame, i) => {
    for (let y = 0; y < frame.height; y++) {
      out.data.set(frame.data.subarray(y * frame.width * 4, (y + 1) * frame.width * 4), (y * out.width + i * frame.width) * 4);
    }
  });
  return out;
}

/** Writes the sample set into dir (art-source layout). Returns the number of files. */
export async function writeSampleArt(dir: string): Promise<number> {
  let count = 0;
  const write = async (image: Image, file: string) => {
    await save(image, path.join(dir, file));
    count++;
  };
  for (const id of ['villager', 'club_fighter', 'rock_thrower', 'bow_hunter']) {
    const spec = CHARACTERS[id];
    const look = LOOKS[id];
    if (!spec || !look) continue;
    for (const anim of spec.anims) {
      const frames = ANIMATION_FRAMES[anim] ?? 1;
      // The villager's walk comes as one sheet with a row per direction, like a PixelLab export.
      if (id === 'villager' && anim === 'walk') {
        const rows = DIRECTIONS.map((_, dir) => strip(Array.from({ length: frames }, (_, f) => person(spec.canvas, look, anim, dir, f, frames))));
        const sheet = blank(rows[0]?.width ?? 0, spec.canvas * 8);
        rows.forEach((row, r) => sheet.data.set(row.data, r * row.data.length));
        await write(sheet, `units/${id}/${id}_${anim}.png`);
        continue;
      }
      for (const [dir, name] of DIRECTIONS.entries()) {
        const images = Array.from({ length: frames }, (_, f) => person(spec.canvas, look, anim, dir, f, frames));
        await write(strip(images), `units/${id}/${id}_${anim}_${name}.png`);
      }
    }
  }
  for (const anim of ['idle', 'walk', 'death']) {
    const frames = ANIMATION_FRAMES[anim] ?? 1;
    for (const [dir, name] of DIRECTIONS.entries()) {
      await write(strip(Array.from({ length: frames }, (_, f) => deer(anim, dir, f, frames))), `animals/deer/deer_${anim}_${name}.png`);
    }
  }
  await write(deer('carcass', 2, 0, 1), 'animals/deer/deer_carcass.png');
  for (const [id, tiles] of [['hearth_e1', 3], ['hut_e1', 2], ['stockpile_e1', 2]] as const) {
    for (const state of ['found', 'half', 'done', 'dmg', 'rubble']) await write(building(id, state, tiles), `buildings/${id}/${id}_${state}.png`);
  }
  for (let v = 0; v < 2; v++) await write(tree('full', v), `resources/tree_pine_full_${v + 1}.png`);
  await write(tree('stump', 0), 'resources/tree_pine_stump.png');
  for (const stage of ['full', 'half', 'empty']) await write(bush(stage), `resources/berry_bush_${stage}.png`);
  for (let v = 0; v < 4; v++) await write(tile([106, 154, 71], v), `terrain/grass_${v + 1}.png`);
  for (let v = 0; v < 2; v++) await write(tile([143, 111, 71], v), `terrain/dirt_${v + 1}.png`);
  for (const id of ['hit_spark', 'dust_puff', 'building_fire', 'smoke']) await write(effectStrip(id), `fx/${id}.png`);
  const rock = blank(16, 16);
  ellipse(rock, 8, 8, 3.5, 3, [154, 154, 158]);
  await write(rock, 'projectiles/rock.png');
  const arrow = blank(24, 8);
  line(arrow, 2, 4, 20, 4, 1, [140, 100, 60]);
  rect(arrow, 19, 2, 4, 4, [90, 90, 98]);
  await write(arrow, 'projectiles/arrow.png');
  const icons: Array<[string, Color, Color]> = [
    ['villager', [139, 106, 69], SKIN],
    ['club_fighter', [110, 80, 52], SKIN],
    ['hut', [138, 106, 72], [42, 30, 20]],
    ['hearth', [232, 104, 42], [255, 210, 90]],
    ['food', [200, 40, 60], [63, 122, 47]],
    ['wood', [138, 90, 46], [91, 58, 30]],
    ['stone', [160, 160, 166], [120, 120, 126]],
  ];
  for (const [id, color, mark] of icons) await write(icon(color, mark), `ui/${id}.png`);
  return count;
}
