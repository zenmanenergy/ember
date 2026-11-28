// The packed sprite art (see tools/atlas). Loaded once at startup; if there
// is none yet, or loading fails, everything here answers "no art" and the
// renderers keep drawing their placeholder shapes. Art can arrive piece by
// piece: each unit, building or effect switches over as soon as its own
// sprites are packed.

import { Assets, Texture } from 'pixi.js';
import type { Spritesheet } from 'pixi.js';
import { TEAM_SUFFIX, emptyManifest, frameNames } from './art-manifest';
import type { Anchor, AnimationInfo, ArtManifest } from './art-manifest';

export const ASSET_BASE = `${import.meta.env.BASE_URL}assets/`;

const DIRECTIONS = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'];

/** Frames of one animation in one direction, ready to draw. */
export interface Clip {
  textures: Texture[];
  /** Team-color masks per frame (null where a frame has none). */
  masks: Array<Texture | null>;
  /** Drawn flipped left to right (the art only has the mirror direction). */
  mirror: boolean;
  fps: number;
  loop: boolean;
}

/** Fallbacks when an animation hasn't been drawn yet. */
const ANIMATION_FALLBACKS: Record<string, string[]> = {
  'carry-walk': ['walk'],
  chop: ['attack', 'idle'],
  mine: ['attack', 'idle'],
  forage: ['attack', 'idle'],
  build: ['attack', 'idle'],
  cast: ['attack', 'idle'],
  attack: ['idle'],
  walk: ['idle'],
  idle: ['walk'],
  carcass: ['death'],
};

export class Art {
  private readonly textures = new Map<string, Texture>();
  private readonly clips = new Map<string, Clip | null>();

  private constructor(readonly manifest: ArtManifest) {}

  static empty(): Art {
    return new Art(emptyManifest());
  }

  /** Loads the manifest and atlas pages. Never throws: no art means placeholders. */
  static async load(): Promise<Art> {
    try {
      const response = await fetch(`${ASSET_BASE}manifest.json`, { cache: 'no-cache' });
      if (!response.ok) return Art.empty();
      const manifest = (await response.json()) as ArtManifest;
      if (manifest.version !== 1 || !Array.isArray(manifest.pages)) return Art.empty();
      const art = new Art({ ...emptyManifest(), ...manifest });
      const sheets = await Promise.all(manifest.pages.map((page) => Assets.load<Spritesheet>(`${ASSET_BASE}${page}`)));
      for (const sheet of sheets) {
        for (const [name, texture] of Object.entries(sheet.textures)) art.textures.set(name, texture);
      }
      return art;
    } catch (error) {
      console.warn('Sprite art could not be loaded; drawing placeholder shapes instead.', error);
      return Art.empty();
    }
  }

  /** True once any sprites are loaded. */
  get loaded(): boolean {
    return this.textures.size > 0;
  }

  texture(name: string): Texture | null {
    return this.textures.get(name) ?? null;
  }

  teamMask(name: string): Texture | null {
    return this.textures.get(name + TEAM_SUFFIX) ?? null;
  }

  /** URL of a UI icon, or null if it hasn't been drawn. */
  icon(id: string): string | null {
    const file = this.manifest.icons[id];
    return file ? `${ASSET_BASE}${file}` : null;
  }

  hasUnit(id: string): boolean {
    return this.manifest.units[id] !== undefined;
  }

  unitAnchor(id: string): Anchor {
    return this.manifest.units[id]?.anchor ?? [0.5, 0.85];
  }

  /**
   * An animation for a unit facing a direction (0 s ... 7 sw). Falls back to
   * the mirrored direction, then any drawn direction, then related
   * animations (chop falls back to attack, and so on). Null if the unit has
   * no art at all.
   */
  clip(id: string, anim: string, dir: number): Clip | null {
    const key = `${id}|${anim}|${dir}`;
    if (this.clips.has(key)) return this.clips.get(key) ?? null;
    const unit = this.manifest.units[id];
    let clip: Clip | null = null;
    if (unit) {
      const tried = [anim, ...(ANIMATION_FALLBACKS[anim] ?? [])];
      for (const name of [...tried, ...Object.keys(unit.anims)]) {
        const info = unit.anims[name];
        if (info) {
          clip = this.buildClip(id, name, info, dir);
          if (clip) break;
        }
      }
    }
    this.clips.set(key, clip);
    return clip;
  }

  private buildClip(id: string, anim: string, info: AnimationInfo, dir: number): Clip | null {
    const want = DIRECTIONS[dir] ?? 's';
    // The mirror of a direction across the screen's vertical axis: se <-> sw, e <-> w, ne <-> nw.
    const mirrorDir = DIRECTIONS[(8 - dir) % 8] ?? 's';
    let use = want;
    let mirror = false;
    if (!info.dirs.includes(want)) {
      if (info.dirs.includes(mirrorDir)) {
        use = mirrorDir;
        mirror = true;
      } else {
        use = info.dirs[0] ?? 'any';
      }
    }
    const textures: Texture[] = [];
    const masks: Array<Texture | null> = [];
    for (let i = 0; i < info.frames; i++) {
      const name = frameNames.unit(id, anim, use, i);
      const texture = this.textures.get(name);
      if (!texture) break;
      textures.push(texture);
      masks.push(this.textures.get(name + TEAM_SUFFIX) ?? null);
    }
    if (textures.length === 0) return null;
    return { textures, masks, mirror, fps: info.fps, loop: info.loop };
  }

  /** A building picture for a state, trying era-specific art first (hut_e2, then hut_e1, then hut). */
  building(id: string, era: number, state: string): { texture: Texture; mask: Texture | null; anchor: Anchor } | null {
    for (const name of [`${id}_e${era}`, ...(era > 1 ? [`${id}_e1`] : []), id]) {
      const entry = this.manifest.buildings[name];
      if (!entry || !entry.states.includes(state)) continue;
      const frame = frameNames.building(name, state);
      const texture = this.textures.get(frame);
      if (texture) return { texture, mask: this.textures.get(frame + TEAM_SUFFIX) ?? null, anchor: entry.anchor };
    }
    return null;
  }

  /** A resource picture: stage (full, half, low, empty, stump) and a variation number (any size, wrapped). */
  resource(id: string, stage: string, variation: number): { texture: Texture; anchor: Anchor } | null {
    const entry = this.manifest.resources[id];
    const count = entry?.stages[stage] ?? 0;
    if (!entry || count === 0) return null;
    const texture = this.textures.get(frameNames.resource(id, stage, variation % count));
    return texture ? { texture, anchor: entry.anchor } : null;
  }

  terrain(id: string, variation: number): Texture | null {
    const count = this.manifest.terrain[id] ?? 0;
    if (count === 0) return null;
    return this.textures.get(frameNames.terrain(id, variation % count)) ?? null;
  }

  effect(id: string): { textures: Texture[]; fps: number; loop: boolean; anchor: Anchor } | null {
    const entry = this.manifest.effects[id];
    if (!entry) return null;
    const textures: Texture[] = [];
    for (let i = 0; i < entry.frames; i++) {
      const texture = this.textures.get(frameNames.effect(id, i));
      if (texture) textures.push(texture);
    }
    return textures.length > 0 ? { textures, fps: entry.fps, loop: entry.loop, anchor: entry.anchor } : null;
  }

  projectile(id: string): Texture | null {
    return this.textures.get(frameNames.projectile(id)) ?? null;
  }
}
