// Buildings: sprites from the packed art where they exist (era looks,
// foundation, half built, done, damaged), otherwise placeholder drawings
// (faded with scaffolding while being built). Damaged buildings smoke and
// burn, buildings being built raise dust, and destroyed ones leave rubble
// for a while. Also the placement preview that follows the mouse.
// Buildings go into the shared depth-sorted container.

import { Container, Graphics, Text } from 'pixi.js';
import { buildingType } from '@ember/shared';
import type { BuildingSnapshot, MatchPlayer } from '@ember/shared';
import { shade } from '../assets/placeholder-colors';
import { diamond, worldToScene } from './iso';
import type { ViewRect } from './camera';
import { healthColor } from './health';
import { TeamSprite } from './team-sprite';
import type { Art } from '../assets/art';

/** Looping effects attached to buildings, and one-off bursts (see EffectLayer). */
export interface BuildingEffects {
  attach(key: string, id: 'smoke' | 'building_fire' | 'construct_dust', sceneX: number, sceneY: number): void;
  detach(key: string): void;
  burst(id: 'dust_puff', sceneX: number, sceneY: number, scale?: number): void;
}

/** Rubble stays this long after a building is destroyed, fading at the end. */
const RUBBLE_MS = 30_000;
/** Building dust shows while construction moved forward this recently. */
const BUILDING_DUST_MS = 700;

const HIDE = 0x8a6a48;
const HIDE_DARK = 0x6e5238;
const WOOD = 0x6b4526;
const WOOD_LIGHT = 0x8c6238;
const STONE = 0x9a9a9e;
const SOIL = 0x5e4127;

const BAR_WIDTH = 48;

const THATCH = 0xc8a050;
const THATCH_DARK = 0xa07c38;
const MUD = 0x9a7a58;

/** Wall neighbors (bits): 1 east (x + 1), 2 south (y + 1), 4 west (x - 1), 8 north (y - 1). */
const WALL_DIRECTIONS: ReadonlyArray<[bit: number, dx: number, dy: number]> = [
  [8, 32, -16],
  [4, -32, -16],
  [1, 32, 16],
  [2, -32, 16],
];

function stake(g: Graphics, x: number, y: number, height: number, fill: number): void {
  g.poly([x - 3.5, y, x - 3.5, y - height, x, y - height - 6, x + 3.5, y - height, x + 3.5, y]).fill(fill);
}

/**
 * Draws a building's body, centered on its footprint center, for its kind.
 * era: the owner's era (Stone era buildings get upgraded looks).
 * wallMask: for walls, which neighbors are also walls (see WALL_DIRECTIONS).
 */
export function drawBody(g: Graphics, id: string, color: number, era = 1, wallMask = 0): void {
  const tent = (x: number, y: number, w: number, h: number) => {
    g.poly([x - w, y, x, y - h, x + w, y]).fill(HIDE);
    g.poly([x, y - h, x + w, y, x + w * 0.2, y]).fill(HIDE_DARK);
    g.poly([x - w * 0.28, y, x, y - h * 0.36, x + w * 0.28, y]).fill(color);
  };
  if (era >= 2 && drawStoneEra(g, id, color)) return;
  switch (id) {
    case 'hunter_lodge':
      g.poly([-50, 6, -50, -22, 0, -46, 50, -22, 50, 6, 0, 30]).fill(WOOD);
      g.poly([-56, -18, 0, -64, 0, -40, -50, -14]).fill(THATCH);
      g.poly([0, -64, 56, -18, 50, -14, 0, -40]).fill(THATCH_DARK);
      g.poly([-10, 18, -10, -2, 6, -10, 6, 10]).fill(0x2a1e14);
      g.moveTo(-14, -10).lineTo(-20, -24).moveTo(-20, -24).lineTo(-26, -20).moveTo(-17, -17).lineTo(-12, -24)
        .moveTo(10, -18).lineTo(16, -32).moveTo(16, -32).lineTo(22, -28).moveTo(13, -25).lineTo(8, -32)
        .stroke({ width: 2, color: 0xe8dcc0 }); // antlers over the door
      g.circle(38, 10, 8).fill(0xd8c8a0).circle(38, 10, 5).fill(0xb03030).circle(38, 10, 2).fill(0xd8c8a0); // target
      g.moveTo(-44, 0).lineTo(-44, -44).stroke({ width: 2, color: WOOD });
      g.poly([-44, -44, -26, -39, -44, -34]).fill(color);
      break;
    case 'shrine':
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const x = Math.cos(a) * 26;
        const y = Math.sin(a) * 13;
        if (y < 0) stake(g, x, y, 22, WOOD_LIGHT);
      }
      g.ellipse(0, 2, 14, 7).fill(0x7a7a80).ellipse(0, 0, 14, 7).fill(0x9a9aa2); // altar stone
      g.ellipse(0, -2, 5, 2.5).fill(0x4a3a2a);
      g.ellipse(-2, -12, 6, 5).fill({ color: 0xcccccc, alpha: 0.5 }).ellipse(2, -22, 7, 6).fill({ color: 0xcccccc, alpha: 0.35 }); // smoke
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const x = Math.cos(a) * 26;
        const y = Math.sin(a) * 13;
        if (y >= 0) {
          stake(g, x, y, 22, WOOD_LIGHT);
          g.rect(x - 3.5, y - 18, 7, 3).fill(color);
        }
      }
      break;
    case 'watchtower':
      g.moveTo(-26, 4).lineTo(-14, -78).moveTo(26, 4).lineTo(14, -78).moveTo(0, 18).lineTo(0, -72).moveTo(0, -10).lineTo(0, -74)
        .stroke({ width: 5, color: WOOD });
      g.moveTo(-22, -24).lineTo(22, -44).moveTo(22, -24).lineTo(-22, -44).stroke({ width: 2.5, color: WOOD_LIGHT });
      g.moveTo(-6, 10).lineTo(-6, -70).moveTo(-1, 10).lineTo(-1, -70).stroke({ width: 1.5, color: 0x5a3a1e }); // ladder
      g.poly([-26, -78, 0, -90, 26, -78, 0, -66]).fill(WOOD_LIGHT); // platform
      g.poly([-30, -80, 0, -116, 0, -92]).fill(THATCH).poly([0, -116, 30, -80, 0, -92]).fill(THATCH_DARK);
      g.moveTo(0, -116).lineTo(0, -132).stroke({ width: 2, color: WOOD });
      g.poly([0, -132, 16, -127, 0, -122]).fill(color);
      break;
    case 'palisade': {
      // Back connectors first so nearer stakes are drawn over them.
      for (const [bit, dx, dy] of WALL_DIRECTIONS) {
        if (!(wallMask & bit)) continue;
        for (const t of [0.75, 0.5, 0.25]) stake(g, dx * t, dy * t, 22, t === 0.5 ? WOOD_LIGHT : WOOD);
      }
      stake(g, 0, 0, 26, 0x5a3a1e); // the post
      g.rect(-3.5, -16, 7, 3).fill(color);
      break;
    }
    case 'hearth':
      tent(0, -22, 18, 34);
      tent(-34, 2, 18, 34);
      tent(34, 2, 18, 34);
      g.ellipse(0, 12, 14, 7).fill(0x4a4a4a);
      g.poly([-8, 12, 0, -10, 8, 12]).fill(0xe8682a);
      g.poly([-4, 12, 0, -2, 4, 12]).fill(0xffd25a);
      break;
    case 'hut':
      g.ellipse(0, 4, 30, 15).fill({ color: 0x000000, alpha: 0.2 });
      g.poly([-28, 4, -20, -22, 0, -40, 20, -22, 28, 4]).fill(HIDE);
      g.poly([0, -40, 20, -22, 28, 4, 6, 4]).fill(HIDE_DARK);
      g.moveTo(-6, -46).lineTo(0, -38).lineTo(6, -46).stroke({ width: 2, color: WOOD });
      g.poly([-7, 4, -7, -12, 7, -12, 7, 4]).fill(0x2a1e14);
      g.rect(-24, -14, 48, 4).fill(color);
      break;
    case 'stockpile':
      g.ellipse(0, 4, 26, 13).fill(SOIL);
      g.ellipse(0, 4, 19, 9).fill(0x3a2817);
      for (let i = 0; i < 4; i++) g.rect(-30 + i * 3, -6 - i * 5, 22, 5).fill(i % 2 ? WOOD : WOOD_LIGHT);
      g.circle(18, -2, 6).fill(STONE).circle(25, 2, 5).fill(0x86868a).circle(20, 6, 4).fill(STONE);
      g.moveTo(10, -6).lineTo(10, -34).stroke({ width: 2, color: WOOD });
      g.poly([10, -34, 24, -30, 10, -25]).fill(color);
      break;
    case 'garden':
      g.poly(diamond(-0.9, -0.9, 1.8, 1.8)).fill(SOIL);
      for (let row = -2; row <= 2; row++) {
        const y = row * 6;
        g.moveTo(-26 + Math.abs(row) * 10, y).lineTo(26 - Math.abs(row) * 10, y).stroke({ width: 2, color: 0x7a5534 });
        for (let x = -20 + Math.abs(row) * 10; x <= 20 - Math.abs(row) * 10; x += 8) g.circle(x, y - 2, 2.5).fill(0x5aa03a);
      }
      g.moveTo(-28, 0).lineTo(-28, -18).stroke({ width: 2, color: WOOD });
      g.rect(-34, -22, 12, 6).fill(color);
      break;
    case 'warrior_camp': {
      // Palisade stakes around the back, a tent in the middle, a banner.
      for (let i = 0; i <= 12; i++) {
        const a = Math.PI + (i / 12) * Math.PI;
        const x = Math.cos(a) * 52;
        const y = Math.sin(a) * 26 + 6;
        g.poly([x - 3, y, x - 3, y - 20, x, y - 25, x + 3, y - 20, x + 3, y]).fill(i % 2 ? WOOD : WOOD_LIGHT);
      }
      tent(0, 4, 24, 40);
      g.moveTo(30, 12).lineTo(30, -40).stroke({ width: 2.5, color: WOOD });
      g.poly([30, -40, 52, -34, 30, -27]).fill(color);
      g.circle(-30, 12, 5).fill(STONE);
      break;
    }
    default:
      g.rect(-20, -30, 40, 30).fill(color);
  }
}

/** Stone era looks for the buildings both eras have. Returns false if the type has none. */
function drawStoneEra(g: Graphics, id: string, color: number): boolean {
  switch (id) {
    case 'hearth':
      // A longhouse: timber and mud walls under a long thatched roof, a fire ring at the door.
      g.poly([-62, 10, -62, -14, 10, -50, 62, -24, 62, 0, -10, 36]).fill(MUD);
      g.poly([-70, -10, 4, -78, 10, -50, -62, -14]).fill(THATCH);
      g.poly([4, -78, 70, -20, 62, -24, 10, -50]).fill(THATCH_DARK);
      g.poly([-14, 24, -14, 4, 2, -4, 2, 16]).fill(0x2a1e14);
      g.ellipse(-30, 30, 12, 6).fill(0x5a5a5a);
      g.poly([-36, 30, -30, 14, -24, 30]).fill(0xe8682a).poly([-33, 30, -30, 22, -27, 30]).fill(0xffd25a);
      g.moveTo(-60, -8).lineTo(-60, -50).moveTo(60, -20).lineTo(60, -62).stroke({ width: 2, color: WOOD });
      g.poly([-60, -50, -42, -45, -60, -40]).fill(color).poly([60, -62, 78, -57, 60, -52]).fill(color);
      return true;
    case 'hut':
      g.ellipse(0, 4, 30, 15).fill({ color: 0x000000, alpha: 0.2 });
      g.poly([-24, 4, -24, -16, 24, -16, 24, 4]).fill(MUD);
      g.ellipse(0, 4, 24, 12).fill(MUD);
      g.poly([-30, -14, 0, -52, 30, -14]).fill(THATCH);
      g.poly([0, -52, 30, -14, 8, -14]).fill(THATCH_DARK);
      g.poly([-6, 14, -6, -4, 6, -4, 6, 14]).fill(0x2a1e14);
      g.rect(-6, -6, 12, 4).fill(color);
      return true;
    case 'stockpile':
      g.ellipse(0, 4, 28, 14).fill(SOIL);
      g.moveTo(-24, 6).lineTo(-24, -26).moveTo(24, 0).lineTo(24, -30).moveTo(0, 16).lineTo(0, -18).stroke({ width: 3, color: WOOD });
      g.poly([-32, -24, 0, -46, 32, -28, 0, -10]).fill(THATCH);
      for (let i = 0; i < 3; i++) g.rect(-20 + i * 2, -2 - i * 4, 18, 4).fill(i % 2 ? WOOD : WOOD_LIGHT);
      g.rect(6, -6, 8, 8).fill(STONE).rect(15, -2, 7, 7).fill(0x86868a);
      g.ellipse(-4, 10, 4, 5).fill(0xb06a3a).ellipse(4, 12, 4, 5).fill(0xb06a3a); // clay pots
      g.rect(20, -34, 10, 5).fill(color);
      return true;
    case 'garden':
      g.poly(diamond(-0.9, -0.9, 1.8, 1.8)).fill(SOIL);
      for (let row = -2; row <= 2; row++) {
        const y = row * 6;
        for (let x = -20 + Math.abs(row) * 10; x <= 20 - Math.abs(row) * 10; x += 6) {
          g.moveTo(x, y).lineTo(x, y - 7).stroke({ width: 1.5, color: 0xd8b040 });
          g.circle(x, y - 8, 1.8).fill(0xe8c858);
        }
      }
      g.ellipse(26, 4, 5, 6).fill(0xb06a3a);
      g.moveTo(-28, 0).lineTo(-28, -18).stroke({ width: 2, color: WOOD });
      g.rect(-34, -22, 12, 6).fill(color);
      return true;
    case 'warrior_camp': {
      for (let i = 0; i <= 16; i++) {
        const a = Math.PI + (i / 16) * Math.PI;
        stake(g, Math.cos(a) * 56, Math.sin(a) * 28 + 6, 26, i % 2 ? WOOD : WOOD_LIGHT);
      }
      g.moveTo(-26, 10).lineTo(-26, -20).moveTo(26, 10).lineTo(26, -20).stroke({ width: 3, color: WOOD });
      g.poly([-36, -16, 0, -48, 36, -16, 0, 0]).fill(THATCH);
      g.moveTo(-10, 14).lineTo(-4, -8).moveTo(-4, 14).lineTo(2, -8).stroke({ width: 2, color: WOOD_LIGHT }); // spear rack
      g.moveTo(36, 16).lineTo(36, -50).stroke({ width: 2.5, color: WOOD });
      g.poly([36, -50, 60, -43, 36, -35]).fill(color);
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * Math.PI;
        if (i % 4 === 0) continue; // gaps for the gate
        stake(g, Math.cos(a) * 56, Math.sin(a) * 28 + 6, 18, i % 2 ? WOOD : WOOD_LIGHT);
      }
      return true;
    }
    default:
      return false;
  }
}

function drawScaffold(g: Graphics, size: number): void {
  const w = size * 16;
  const h = size * 14;
  g.moveTo(-w, 0).lineTo(-w, -h).moveTo(w, 0).lineTo(w, -h).moveTo(0, -size * 8).lineTo(0, -h - size * 6)
    .moveTo(-w, -h * 0.6).lineTo(w, -h * 0.6).moveTo(-w, -h).lineTo(0, -h - size * 6).lineTo(w, -h)
    .stroke({ width: 2, color: 0xc9a46a, alpha: 0.9 });
}

interface BuildingSprite {
  key: string;
  decal: Graphics;
  root: Container;
  body: Graphics;
  /** The sprite, when this building has art. */
  art: TeamSprite;
  bars: Graphics;
  label: Text | null;
  sceneX: number;
  sceneY: number;
  /** Last seen construction progress, and when it last moved (ms, layer clock). */
  built: number;
  builtAt: number;
  /** Footprint, for rubble and dust. */
  size: number;
  kindId: string;
  era: number;
  wallMask: number;
}

interface Rubble {
  display: Container;
  age: number;
}

export class BuildingLayer {
  private readonly sprites = new Map<number, BuildingSprite>();
  private readonly colors = new Map<number, number>();
  private readonly names = new Map<number, string>();
  private readonly ghost = new Container();
  private readonly ghostFootprint = new Graphics();
  private readonly ghostBody = new Graphics();
  private ghostKey = '';
  private readonly ghostArt = new TeamSprite(null);
  private readonly rallyFlag = new Graphics();
  private readonly rubble: Rubble[] = [];
  private clock = 0;

  constructor(
    private readonly parent: Container,
    players: MatchPlayer[],
    private readonly myId: number,
    /** A player's current era (buildings look different in later eras). */
    private readonly eraOf: (playerId: number) => number,
    private readonly art: Art,
    private readonly effects: BuildingEffects,
  ) {
    for (const player of players) {
      this.colors.set(player.id, player.color);
      this.names.set(player.id, player.name);
    }
    this.ghost.addChild(this.ghostFootprint, this.ghostBody, this.ghostArt);
    this.ghost.visible = false;
    this.ghost.zIndex = 10_000_000;
    this.rallyFlag.visible = false;
    this.parent.addChild(this.ghost, this.rallyFlag);
  }

  /** Syncs drawings with the known buildings. Cheap when nothing changed. */
  update(buildings: Map<number, BuildingSnapshot>, selectedId: number | null, view: ViewRect, deltaMs = 16): void {
    this.clock += deltaMs;
    for (const [id, sprite] of this.sprites) {
      if (!buildings.has(id)) {
        this.parent.removeChild(sprite.root);
        this.parent.removeChild(sprite.decal);
        sprite.root.destroy({ children: true });
        sprite.decal.destroy();
        this.sprites.delete(id);
        this.detachEffects(id);
        this.addRubble(sprite);
      }
    }
    this.updateRubble(deltaMs);
    // Wall segments by tile, so each one can join up with its neighbors.
    const walls = new Map<number, number>();
    for (const building of buildings.values()) {
      if (buildingType(building.kind).wall) walls.set(building.y * 65536 + building.x, building.owner);
    }
    for (const building of buildings.values()) {
      let sprite = this.sprites.get(building.id);
      const era = this.eraOf(building.owner);
      const mask = buildingType(building.kind).wall ? wallMask(walls, building) : 0;
      const key = `${building.built}|${building.hp}|${building.queue?.length ?? 0}|${building.train ?? 0}|${building.advance ?? -1}|${selectedId === building.id}|${era}|${mask}`;
      if (!sprite) sprite = this.create(building);
      if (sprite.key !== key) {
        sprite.key = key;
        this.redraw(sprite, building, selectedId === building.id, era, mask);
      }
      const visible =
        sprite.sceneX >= view.left - 100 && sprite.sceneX <= view.right + 100 &&
        sprite.sceneY >= view.top - 100 && sprite.sceneY <= view.bottom + 100;
      sprite.root.visible = visible;
      sprite.decal.visible = visible;
      this.updateEffects(building, sprite);
    }

    const selected = selectedId === null ? undefined : buildings.get(selectedId);
    if (selected?.rally && selected.owner === this.myId) {
      const point = worldToScene(selected.rally[0], selected.rally[1]);
      this.rallyFlag.clear();
      this.rallyFlag
        .moveTo(0, 0).lineTo(0, -26).stroke({ width: 2, color: 0xffffff })
        .poly([0, -26, 14, -21, 0, -16]).fill(this.colors.get(this.myId) ?? 0xffffff)
        .ellipse(0, 0, 6, 3).stroke({ width: 1.5, color: 0xffffff, alpha: 0.8 });
      this.rallyFlag.position.set(point.x, point.y);
      this.rallyFlag.zIndex = point.y;
      this.rallyFlag.visible = true;
    } else {
      this.rallyFlag.visible = false;
    }
  }

  /** Building center in scene coordinates, for hit tests and camera jumps. */
  sceneCenter(id: number): { x: number; y: number } | null {
    const sprite = this.sprites.get(id);
    return sprite ? { x: sprite.sceneX, y: sprite.sceneY } : null;
  }

  /** Shows the placement preview at a top-left tile, green when it can go there, red when it can't. */
  showGhost(kind: number, x: number, y: number, valid: boolean): void {
    const type = buildingType(kind);
    const key = `${kind}|${valid}`;
    if (key !== this.ghostKey) {
      this.ghostKey = key;
      this.ghostBody.clear();
      const color = this.colors.get(this.myId) ?? 0xffffff;
      const picture = this.art.building(type.id === 'palisade' ? 'palisade_post' : type.id, this.eraOf(this.myId), 'done');
      this.ghostArt.visible = picture !== null;
      if (picture) {
        this.ghostArt.team.tint = color;
        this.ghostArt.show(picture.texture, picture.mask, picture.anchor);
        this.ghostArt.alpha = 0.6;
      } else {
        drawBody(this.ghostBody, type.id, color, this.eraOf(this.myId));
        this.ghostBody.alpha = 0.55;
      }
    }
    const half = type.size / 2;
    const center = worldToScene(x + half, y + half);
    this.ghostFootprint.clear();
    this.ghostFootprint
      .poly(diamond(x, y, type.size, type.size).map((value, i) => value - (i % 2 === 0 ? center.x : center.y)))
      .fill({ color: valid ? 0x4cd04c : 0xe04848, alpha: 0.35 })
      .stroke({ width: 2, color: valid ? 0x7dff7d : 0xff6b6b });
    this.ghost.position.set(center.x, center.y);
    this.ghost.visible = true;
  }

  /** Preview for a wall line: one diamond per tile, green where a segment can go, red where it can't. */
  showWallGhost(tiles: Array<{ x: number; y: number; valid: boolean }>): void {
    this.ghostKey = '';
    this.ghostBody.clear();
    this.ghostArt.visible = false;
    this.ghostFootprint.clear();
    for (const tile of tiles) {
      this.ghostFootprint
        .poly(diamond(tile.x, tile.y, 1, 1))
        .fill({ color: tile.valid ? 0x4cd04c : 0xe04848, alpha: 0.4 })
        .stroke({ width: 1.5, color: tile.valid ? 0x7dff7d : 0xff6b6b });
    }
    this.ghost.position.set(0, 0);
    this.ghost.visible = true;
  }

  hideGhost(): void {
    this.ghost.visible = false;
  }

  /** Removes everything this layer drew (rubble included). */
  destroy(): void {
    for (const id of this.sprites.keys()) this.detachEffects(id);
    for (const item of this.rubble) item.display.destroy({ children: true });
    this.rubble.length = 0;
  }

  /**
   * The sprite for a building in a state, falling back to a later state when
   * one hasn't been drawn (a foundation can show as the finished building).
   * exact: the state asked for was found. Walls pick a segment by their neighbors.
   */
  private picture(id: string, era: number, wallMask: number, state: string) {
    const chain: Record<string, string[]> = { found: ['found', 'half', 'done'], half: ['half', 'done'], dmg: ['dmg', 'done'], done: ['done'] };
    let ids = [id];
    if (id === 'palisade') {
      // East-west neighbors (bits 1, 4) run down to the right on screen: the nw piece; north-south: the ne piece.
      const along = wallMask === 0 ? '' : (wallMask & ~5) === 0 ? 'palisade_nw' : (wallMask & ~10) === 0 ? 'palisade_ne' : '';
      ids = along ? [along, 'palisade_post'] : ['palisade_post'];
    }
    for (const candidate of ids) {
      for (const [index, name] of (chain[state] ?? ['done']).entries()) {
        const picture = this.art.building(candidate, era, name);
        if (picture) return { ...picture, exact: index === 0 };
      }
    }
    return null;
  }

  /** Smoke and fire on damaged buildings, dust while one is being built. */
  private updateEffects(building: BuildingSnapshot, sprite: BuildingSprite): void {
    if (building.built !== sprite.built) {
      if (building.built > sprite.built) sprite.builtAt = this.clock;
      sprite.built = building.built;
    }
    const finished = building.built >= 1000;
    const maxHp = buildingMaxHp(building);
    const health = maxHp > 0 ? building.hp / maxHp : 1;
    const wall = sprite.size === 1;
    const lift = sprite.size * 12;
    const key = `b${building.id}`;
    const toggle = (name: string, on: boolean, id: 'smoke' | 'building_fire' | 'construct_dust', dx: number, dy: number) => {
      if (on) this.effects.attach(`${key}:${name}`, id, sprite.sceneX + dx, sprite.sceneY + dy);
      else this.effects.detach(`${key}:${name}`);
    };
    toggle('smoke', finished && !wall && health < 0.6 && sprite.root.visible, 'smoke', -sprite.size * 6, -lift);
    toggle('fire', finished && !wall && health < 0.35 && sprite.root.visible, 'building_fire', sprite.size * 6, -lift * 0.4);
    toggle('dust', !finished && this.clock - sprite.builtAt < BUILDING_DUST_MS && sprite.root.visible, 'construct_dust', 0, sprite.size * 4);
  }

  private detachEffects(id: number): void {
    for (const name of ['smoke', 'fire', 'dust']) this.effects.detach(`b${id}:${name}`);
  }

  /** A destroyed (or vanished) building leaves rubble for a while, in a cloud of dust. */
  private addRubble(sprite: BuildingSprite): void {
    if (!sprite.root.visible) return;
    const picture = sprite.kindId === 'palisade' ? null : this.art.building(sprite.kindId, sprite.era, 'rubble');
    let display: Container;
    if (picture) {
      const art = new TeamSprite(null);
      art.show(picture.texture, null, picture.anchor);
      display = art;
    } else {
      const g = new Graphics();
      const spread = sprite.size * 14;
      for (let i = 0; i < 4 + sprite.size * 3; i++) {
        const a = i * 2.39996;
        const r = spread * Math.sqrt((i + 0.5) / (4 + sprite.size * 3));
        g.ellipse(Math.cos(a) * r * 1.6, Math.sin(a) * r * 0.8, 6, 3.5).fill(i % 2 ? 0x6e5a44 : 0x857360);
      }
      display = g;
    }
    display.position.set(sprite.sceneX, sprite.sceneY);
    display.zIndex = sprite.sceneY - sprite.size * 16;
    this.parent.addChild(display);
    this.rubble.push({ display, age: 0 });
    for (let i = 0; i < sprite.size + 1; i++) {
      this.effects.burst('dust_puff', sprite.sceneX + (i - sprite.size / 2) * 18, sprite.sceneY + ((i % 2) - 0.5) * 10, 1.5 + sprite.size * 0.4);
    }
  }

  private updateRubble(deltaMs: number): void {
    for (let i = this.rubble.length - 1; i >= 0; i--) {
      const item = this.rubble[i] as Rubble;
      item.age += deltaMs;
      item.display.alpha = Math.max(0, Math.min(1, (RUBBLE_MS - item.age) / 4000));
      if (item.age >= RUBBLE_MS) {
        this.parent.removeChild(item.display);
        item.display.destroy({ children: true });
        this.rubble.splice(i, 1);
      }
    }
  }

  private create(building: BuildingSnapshot): BuildingSprite {
    const type = buildingType(building.kind);
    const half = type.size / 2;
    const center = worldToScene(building.x + half, building.y + half);
    const decal = new Graphics();
    decal.zIndex = -1_000_000; // Ground decal: always below things standing on the map.
    const root = new Container();
    root.position.set(center.x, center.y);
    root.zIndex = center.y;
    const body = new Graphics();
    const art = new TeamSprite(this.colors.get(building.owner) ?? 0xffffff);
    art.visible = false;
    const bars = new Graphics();
    root.addChild(body, art, bars);
    let label: Text | null = null;
    if (type.id === 'hearth') {
      label = new Text({
        text: this.names.get(building.owner) ?? '',
        style: {
          fontFamily: 'Segoe UI, sans-serif',
          fontSize: 15,
          fontWeight: '600',
          fill: 0xffffff,
          stroke: { color: 0x000000, width: 4 },
        },
      });
      label.anchor.set(0.5, 1);
      label.position.set(0, -62);
      root.addChild(label);
    }
    this.parent.addChild(decal, root);
    const sprite: BuildingSprite = {
      key: '',
      decal,
      root,
      body,
      art,
      bars,
      label,
      sceneX: center.x,
      sceneY: center.y,
      built: building.built,
      builtAt: -Infinity,
      size: type.size,
      kindId: type.id,
      era: 1,
      wallMask: 0,
    };
    this.sprites.set(building.id, sprite);
    return sprite;
  }

  private redraw(sprite: BuildingSprite, building: BuildingSnapshot, selected: boolean, era: number, mask: number): void {
    const type = buildingType(building.kind);
    const color = this.colors.get(building.owner) ?? 0xffffff;
    const finished = building.built >= 1000;

    sprite.decal.clear();
    sprite.decal
      .poly(diamond(building.x, building.y, type.size, type.size))
      .fill({ color: shade(color, 0.6), alpha: finished ? 0.35 : 0.2 })
      .stroke({ width: selected ? 3 : 2, color: selected ? 0xffffff : color, alpha: selected ? 1 : 0.9 });

    sprite.era = era;
    sprite.wallMask = mask;
    sprite.body.clear();
    const maxHp = buildingMaxHp(building);
    const health = maxHp > 0 ? building.hp / maxHp : 1;
    const picture = this.picture(type.id, era, mask, finished ? (health < 0.5 ? 'dmg' : 'done') : building.built < 500 ? 'found' : 'half');
    sprite.art.visible = picture !== null;
    if (picture) {
      sprite.art.show(picture.texture, picture.mask, picture.anchor);
      // Fade in while being built if there's no art for the building stages.
      sprite.art.alpha = finished || picture.exact ? 1 : 0.3 + 0.5 * (building.built / 1000);
    } else {
      drawBody(sprite.body, type.id, color, era, mask);
      sprite.body.alpha = finished ? 1 : 0.3 + 0.5 * (building.built / 1000);
      if (!finished) drawScaffold(sprite.body, type.size);
    }

    sprite.bars.clear();
    const top = type.id === 'watchtower' ? -146 : type.wall ? -40 : -type.size * 22 - 14;
    const bar = (y: number, fraction: number, fill: number) => {
      sprite.bars
        .rect(-BAR_WIDTH / 2 - 1, y - 1, BAR_WIDTH + 2, 7).fill({ color: 0x000000, alpha: 0.7 })
        .rect(-BAR_WIDTH / 2, y, BAR_WIDTH * Math.max(0, Math.min(1, fraction)), 5).fill(fill);
    };
    // Health: shown when damaged or selected, above the other bar.
    if (selected || health < 0.999) bar(top - 9, health, healthColor(health));
    if (!finished) bar(top, building.built / 1000, 0xe8c070);
    else if (building.advance !== undefined) bar(top, building.advance / 1000, 0xffd34a);
    else if (building.owner === this.myId && building.queue && building.queue.length > 0) {
      bar(top, (building.train ?? 0) / 1000, 0x7dff7d);
    }
  }
}

/** Full health for what's built so far (an unfinished building is weaker). */
export function buildingMaxHp(building: BuildingSnapshot): number {
  const hp = buildingType(building.kind).hp;
  return building.built >= 1000 ? hp : hp * Math.max(0.1, building.built / 1000);
}

/** Which neighboring tiles hold a wall of the same owner (bits as in WALL_DIRECTIONS). */
function wallMask(walls: Map<number, number>, building: BuildingSnapshot): number {
  let mask = 0;
  const at = (x: number, y: number) => walls.get(y * 65536 + x) === building.owner;
  if (at(building.x + 1, building.y)) mask |= 1;
  if (at(building.x, building.y + 1)) mask |= 2;
  if (at(building.x - 1, building.y)) mask |= 4;
  if (at(building.x, building.y - 1)) mask |= 8;
  return mask;
}
