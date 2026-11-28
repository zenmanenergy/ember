// The list of packed art that tools/atlas writes to assets/manifest.json,
// and the frame names it uses in the atlas pages. Shared by the tool and
// the game, so keep this file free of browser-only code.

export type Anchor = [x: number, y: number];

export interface AnimationInfo {
  frames: number;
  fps: number;
  loop: boolean;
  /** Directions drawn (s, se, e, ...), or ['any'] for a single-direction animation. */
  dirs: string[];
}

export interface ArtManifest {
  version: 1;
  /** Atlas pages (Pixi spritesheet JSON files), relative to the assets folder. */
  pages: string[];
  /** Units and animals by id. */
  units: Record<string, { anchor: Anchor; team: boolean; anims: Record<string, AnimationInfo> }>;
  /** Buildings by id with era suffix (hut_e1) or plain id, and the states drawn. */
  buildings: Record<string, { anchor: Anchor; team: boolean; states: string[] }>;
  /** Resources by id: variations drawn per depletion stage. */
  resources: Record<string, { anchor: Anchor; stages: Record<string, number> }>;
  /** Terrain by id: how many variations. */
  terrain: Record<string, number>;
  effects: Record<string, { frames: number; fps: number; loop: boolean; anchor: Anchor }>;
  projectiles: string[];
  /** UI icons by id: image file relative to the assets folder. */
  icons: Record<string, string>;
}

/** Suffix for a frame's team-color mask. */
export const TEAM_SUFFIX = '~t';

export const frameNames = {
  unit: (id: string, anim: string, dir: string, index: number) => `u/${id}/${anim}/${dir}/${index}`,
  building: (id: string, state: string) => `b/${id}/${state}`,
  resource: (id: string, stage: string, variation: number) => `r/${id}/${stage}/${variation}`,
  terrain: (id: string, variation: number) => `t/${id}/${variation}`,
  effect: (id: string, index: number) => `fx/${id}/${index}`,
  projectile: (id: string) => `p/${id}`,
};

export function emptyManifest(): ArtManifest {
  return { version: 1, pages: [], units: {}, buildings: {}, resources: {}, terrain: {}, effects: {}, projectiles: [], icons: {} };
}
