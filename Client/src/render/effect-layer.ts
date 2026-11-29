// Effects drawn over the map:
//   from the server  lightning strikes, war cry, shield wall and rally rings,
//                    healing sparkles, conversion halos, plague clouds, siege
//                    impacts and the golden burst when a player reaches a new era
//   bursts           dust when units set off and buildings fall, sparks on
//                    melee blows, impacts where projectiles land
//   attached loops   smoke and fire on damaged buildings, dust over building work
// Each uses the packed effect art when it exists (tools/atlas), otherwise a
// small drawing redrawn every frame.

import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { Effect } from '../net/snapshot-store';
import { worldToScene } from './iso';
import type { Art } from '../assets/art';
import type { Anchor } from '../assets/art-manifest';

/** Lifetimes in milliseconds. */
const LIFE: Record<Effect['kind'], number> = {
  lightning: 600,
  warcry: 900,
  heal: 800,
  era: 2200,
  convert: 1100,
  shield: 900,
  plague: 1400,
  rally: 1000,
  splash: 500,
  battle_cry: 1000,
};
/** Battle Cry circle (matches the Strategist's ability). */
const BATTLE_CRY_RADIUS = 7;
/** Tile radius of the shield wall, plague and rally circles (matches the game data). */
const SHIELD_RADIUS = 6;
const PLAGUE_RADIUS = 2.5;
const RALLY_RADIUS = 7;
const SPLASH_RADIUS = 1.3;
/** Tile radius of the lightning and war cry circles (matches the game data). */
const LIGHTNING_RADIUS = 1.5;
const WARCRY_RADIUS = 6;
/** Tile size on screen: one tile is 64 wide and 32 tall. */
const TILE_W = 32;
const TILE_H = 16;

export type BurstId = 'dust_puff' | 'hit_spark' | 'blood_hit';
export type LoopId = 'smoke' | 'building_fire' | 'construct_dust';

/** Placeholder lifetimes for bursts drawn without art. */
const BURST_MS: Record<BurstId, number> = { dust_puff: 450, hit_spark: 220, blood_hit: 350 };
/** Effect art used for each server effect (war cry has none: always drawn). */
const SERVER_ART: Partial<Record<Effect['kind'], string>> = { lightning: 'lightning', heal: 'heal_glow', era: 'era_up_burst' };

interface Strip {
  textures: Texture[];
  fps: number;
  loop: boolean;
  anchor: Anchor;
}

interface Playing {
  kind: Effect['kind'] | BurstId;
  g: Graphics;
  /** Art version: a sprite stepping through the strip. */
  sprite: Sprite | null;
  strip: Strip | null;
  age: number;
  life: number;
  /** Lightning: a fixed jagged path, so it doesn't flicker shape every frame. */
  bolt: number[];
  seed: number;
}

interface Looping {
  id: LoopId;
  display: Graphics | Sprite;
  strip: Strip | null;
  age: number;
  seed: number;
}

/** Most bursts alive at once (more are skipped: big fights stay cheap). */
const MAX_BURSTS = 160;

export class EffectLayer {
  readonly container = new Container();
  private readonly playing: Playing[] = [];
  private readonly loops = new Map<string, Looping>();
  private readonly strips = new Map<string, Strip | null>();
  private bursts = 0;

  constructor(private readonly art: Art) {
    this.container.zIndex = 30_000_000;
  }

  /** Effects reported by the server. */
  add(effects: Effect[]): void {
    for (const effect of effects) {
      const scene = worldToScene(effect.x, effect.y);
      const artId = SERVER_ART[effect.kind];
      const strip = artId ? this.strip(artId) : null;
      // Lightning keeps its ground flash drawn even with art.
      this.start(effect.kind, scene.x, scene.y, strip, strip ? stripLife(strip) : LIFE[effect.kind], 1);
    }
  }

  /** A one-off local effect at a scene point. */
  burst(id: BurstId, x: number, y: number, scale = 1): void {
    if (this.bursts >= MAX_BURSTS) return;
    this.bursts++;
    const strip = this.strip(id);
    this.start(id, x, y, strip, strip ? stripLife(strip) : BURST_MS[id], scale);
  }

  /** Starts (or moves) a looping effect under a key, until detach(key). */
  attach(key: string, id: LoopId, x: number, y: number): void {
    let loop = this.loops.get(key);
    if (!loop) {
      const strip = this.strip(id);
      const display = strip ? new Sprite(strip.textures[0] ?? Texture.EMPTY) : new Graphics();
      if (strip && display instanceof Sprite) display.anchor.set(strip.anchor[0], strip.anchor[1]);
      this.container.addChild(display);
      loop = { id, display, strip, age: Math.random() * 1000, seed: Math.random() * 100 };
      this.loops.set(key, loop);
    }
    loop.display.position.set(x, y);
  }

  detach(key: string): void {
    const loop = this.loops.get(key);
    if (!loop) return;
    this.container.removeChild(loop.display);
    loop.display.destroy();
    this.loops.delete(key);
  }

  update(deltaMs: number): void {
    for (let i = this.playing.length - 1; i >= 0; i--) {
      const item = this.playing[i] as Playing;
      item.age += deltaMs;
      if (item.age >= item.life) {
        this.container.removeChild(item.g);
        item.g.destroy();
        if (item.sprite) {
          this.container.removeChild(item.sprite);
          item.sprite.destroy();
        }
        if (isBurst(item.kind)) this.bursts--;
        this.playing.splice(i, 1);
        continue;
      }
      const t = item.age / item.life;
      if (item.sprite && item.strip) {
        const index = Math.min(item.strip.textures.length - 1, Math.floor((item.age / 1000) * item.strip.fps));
        item.sprite.texture = item.strip.textures[index] ?? Texture.EMPTY;
      }
      item.g.clear();
      if (!item.sprite || item.kind === 'lightning' || item.kind === 'warcry') draw(item, t, item.sprite !== null);
    }
    for (const loop of this.loops.values()) {
      loop.age += deltaMs;
      if (loop.strip && loop.display instanceof Sprite) {
        const count = loop.strip.textures.length;
        loop.display.texture = loop.strip.textures[Math.floor((loop.age / 1000) * loop.strip.fps) % count] ?? Texture.EMPTY;
      } else if (loop.display instanceof Graphics) {
        drawLoop(loop.display, loop.id, loop.age / 1000, loop.seed);
      }
    }
  }

  destroy(): void {
    for (const item of this.playing) {
      item.g.destroy();
      item.sprite?.destroy();
    }
    for (const loop of this.loops.values()) loop.display.destroy();
    this.playing.length = 0;
    this.loops.clear();
  }

  private strip(id: string): Strip | null {
    if (!this.strips.has(id)) this.strips.set(id, this.art.effect(id));
    return this.strips.get(id) ?? null;
  }

  private start(kind: Playing['kind'], x: number, y: number, strip: Strip | null, life: number, scale: number): void {
    const g = new Graphics();
    g.position.set(x, y);
    g.scale.set(scale);
    this.container.addChild(g);
    let sprite: Sprite | null = null;
    if (strip) {
      sprite = new Sprite(strip.textures[0] ?? Texture.EMPTY);
      sprite.anchor.set(strip.anchor[0], strip.anchor[1]);
      sprite.position.set(x, y);
      sprite.scale.set(scale);
      this.container.addChild(sprite);
    }
    this.playing.push({
      kind,
      g,
      sprite,
      strip,
      age: 0,
      life: Math.max(life, kind === 'lightning' ? LIFE.lightning : 0),
      bolt: kind === 'lightning' && !strip ? makeBolt() : [],
      seed: Math.random() * 100,
    });
  }
}

function isBurst(kind: Playing['kind']): kind is BurstId {
  return kind === 'dust_puff' || kind === 'hit_spark' || kind === 'blood_hit';
}

function stripLife(strip: Strip): number {
  return (strip.textures.length / Math.max(1, strip.fps)) * 1000;
}

/** A jagged line from high above down to the ground (points relative to the strike spot). */
function makeBolt(): number[] {
  const points = [0, -260];
  let x = 0;
  for (let y = -230; y < 0; y += 26) {
    x += (Math.random() - 0.5) * 34;
    points.push(x, y);
  }
  points.push(0, 0);
  return points;
}

function draw(item: Playing, t: number, hasArt: boolean): void {
  const g = item.g;
  switch (item.kind) {
    case 'lightning': {
      const fade = 1 - t;
      // Ground flash over the whole area, then the bolt on top.
      g.ellipse(0, 0, LIGHTNING_RADIUS * TILE_W * 1.4, LIGHTNING_RADIUS * TILE_H * 1.4).fill({ color: 0xbfe0ff, alpha: 0.35 * fade });
      g.ellipse(0, 0, LIGHTNING_RADIUS * TILE_W * 1.4, LIGHTNING_RADIUS * TILE_H * 1.4).stroke({ width: 2, color: 0xffffff, alpha: 0.8 * fade });
      if (t < 0.45 && !hasArt) {
        const bolt = item.bolt;
        g.moveTo(bolt[0] as number, bolt[1] as number);
        for (let i = 2; i < bolt.length; i += 2) g.lineTo(bolt[i] as number, bolt[i + 1] as number);
        g.stroke({ width: 7, color: 0x6aa8ff, alpha: 0.5 });
        g.moveTo(bolt[0] as number, bolt[1] as number);
        for (let i = 2; i < bolt.length; i += 2) g.lineTo(bolt[i] as number, bolt[i + 1] as number);
        g.stroke({ width: 3, color: 0xffffff });
      }
      break;
    }
    case 'warcry': {
      const r = WARCRY_RADIUS * t;
      g.ellipse(0, 0, r * TILE_W * 1.4, r * TILE_H * 1.4).stroke({ width: 4, color: 0xffa030, alpha: 1 - t });
      g.ellipse(0, 0, r * TILE_W * 1.1, r * TILE_H * 1.1).stroke({ width: 2, color: 0xffe080, alpha: (1 - t) * 0.7 });
      break;
    }
    case 'battle_cry': {
      // Shrinks inward, dark red: enemies in it hit weaker.
      const r = BATTLE_CRY_RADIUS * (1 - t * 0.6);
      g.ellipse(0, 0, r * TILE_W * 1.4, r * TILE_H * 1.4).stroke({ width: 4, color: 0xc03030, alpha: 1 - t });
      g.ellipse(0, 0, r * TILE_W * 1.4, r * TILE_H * 1.4).fill({ color: 0x601010, alpha: (1 - t) * 0.18 });
      break;
    }
    case 'shield': {
      const r = SHIELD_RADIUS * t;
      g.ellipse(0, 0, r * TILE_W * 1.4, r * TILE_H * 1.4).stroke({ width: 4, color: 0x5aa8ff, alpha: 1 - t });
      g.ellipse(0, 0, r * TILE_W * 1.1, r * TILE_H * 1.1).stroke({ width: 2, color: 0xd8ecff, alpha: (1 - t) * 0.7 });
      break;
    }
    case 'rally': {
      const r = RALLY_RADIUS * t;
      g.ellipse(0, 0, r * TILE_W * 1.4, r * TILE_H * 1.4).stroke({ width: 4, color: 0x6aff7a, alpha: 1 - t });
      g.ellipse(0, 0, r * TILE_W, r * TILE_H).fill({ color: 0x6aff7a, alpha: (1 - t) * 0.15 });
      break;
    }
    case 'plague': {
      const alpha = (1 - t) * 0.5;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + t * 1.5;
        const x = Math.cos(a) * PLAGUE_RADIUS * TILE_W * 0.8;
        const y = Math.sin(a) * PLAGUE_RADIUS * TILE_H * 0.8 - t * 12;
        g.ellipse(x, y, 14 + t * 10, 8 + t * 5).fill({ color: 0x7ab83a, alpha });
      }
      break;
    }
    case 'convert': {
      const alpha = 1 - t;
      g.ellipse(0, -36 - t * 10, 12, 4).stroke({ width: 3, color: 0xfff2b0, alpha });
      g.moveTo(0, -30).lineTo(0, -8).stroke({ width: 10 * (1 - t), color: 0xffffe0, alpha: alpha * 0.5 });
      break;
    }
    case 'splash': {
      const alpha = 1 - t;
      const r = SPLASH_RADIUS * (0.4 + t * 0.6);
      g.ellipse(0, 0, r * TILE_W * 1.4, r * TILE_H * 1.4).fill({ color: 0x8a7050, alpha: alpha * 0.45 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.circle(Math.cos(a) * r * TILE_W, Math.sin(a) * r * TILE_H - t * 14, 3).fill({ color: 0x9a9a9e, alpha });
      }
      break;
    }
    case 'heal': {
      const rise = -18 - t * 26;
      const alpha = 1 - t;
      for (const [dx, dy] of [[-8, 0], [7, -6], [0, -14]] as const) {
        const x = dx;
        const y = rise + dy;
        g.rect(x - 1.5, y - 5, 3, 10).fill({ color: 0x6aff7a, alpha });
        g.rect(x - 5, y - 1.5, 10, 3).fill({ color: 0x6aff7a, alpha });
      }
      break;
    }
    case 'era': {
      const alpha = 1 - t;
      const r = 30 + t * 120;
      g.ellipse(0, 0, r * 1.4, r * 0.7).stroke({ width: 6, color: 0xffd34a, alpha });
      g.ellipse(0, 0, r, r * 0.5).stroke({ width: 3, color: 0xfff2b0, alpha });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.moveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.25 - 30).lineTo(Math.cos(a) * r * 1.1, Math.sin(a) * r * 0.55 - 30 - t * 40);
      }
      g.stroke({ width: 2, color: 0xffe27a, alpha: alpha * 0.8 });
      break;
    }
    case 'dust_puff': {
      const alpha = 0.55 * (1 - t);
      for (let i = 0; i < 3; i++) {
        const dx = (i - 1) * (5 + t * 7);
        g.ellipse(dx, -2 - t * 5 - (i % 2) * 2, 4 + t * 6, 2.5 + t * 3).fill({ color: 0xb9a07a, alpha });
      }
      break;
    }
    case 'hit_spark': {
      const alpha = 1 - t;
      const r0 = 2 + t * 6;
      const r1 = 6 + t * 10;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + item.seed;
        g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.7).lineTo(Math.cos(a) * r1, Math.sin(a) * r1 * 0.7);
      }
      g.stroke({ width: 2, color: 0xfff0a0, alpha });
      g.circle(0, 0, 3 * (1 - t)).fill({ color: 0xffffff, alpha });
      break;
    }
    case 'blood_hit': {
      const alpha = 0.9 * (1 - t);
      for (let i = 0; i < 4; i++) {
        const a = item.seed + i * 1.7;
        g.circle(Math.cos(a) * (3 + t * 8), Math.sin(a) * 3 + t * t * 10, 1.6).fill({ color: 0x7a1414, alpha });
      }
      break;
    }
  }
}

/** Placeholder loops: smoke rising, flames flickering, dust over building work. */
function drawLoop(g: Graphics, id: LoopId, time: number, seed: number): void {
  g.clear();
  switch (id) {
    case 'smoke':
      for (let i = 0; i < 4; i++) {
        const t = (time * 0.45 + i / 4) % 1;
        const drift = Math.sin(seed + time + i) * 4 + t * 10;
        g.ellipse(drift, -t * 46, 5 + t * 9, 4 + t * 7).fill({ color: 0x8a8a8a, alpha: 0.45 * (1 - t) });
      }
      break;
    case 'building_fire':
      for (let i = 0; i < 3; i++) {
        const flicker = Math.sin(time * 17 + i * 2.1 + seed) * 0.5 + 0.5;
        const x = (i - 1) * 8;
        const h = 12 + flicker * 9;
        g.poly([x - 5, 0, x, -h, x + 5, 0]).fill({ color: 0xe8682a, alpha: 0.9 });
        g.poly([x - 2.5, 0, x, -h * 0.55, x + 2.5, 0]).fill({ color: 0xffd25a, alpha: 0.95 });
      }
      break;
    case 'construct_dust':
      for (let i = 0; i < 3; i++) {
        const t = (time * 0.9 + i / 3) % 1;
        const x = Math.sin(seed + i * 2.3) * 22;
        g.ellipse(x, -t * 12, 4 + t * 7, 2.5 + t * 4).fill({ color: 0xc0a882, alpha: 0.4 * (1 - t) });
      }
      break;
  }
}
