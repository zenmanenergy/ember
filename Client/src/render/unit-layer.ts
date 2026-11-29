// Units: animated sprites from the packed art (tools/atlas) where a unit
// type has them, otherwise placeholder figures. Units go into the object
// layer's sorted container so they hide behind trees and buildings.
//
// Sprites pick an animation from what the unit is doing (walk, attack,
// chop, mine, forage, build, carry, cast) and face one of 8 directions,
// with team-colored parts tinted to the owner's color.
//
// Placeholder figures are drawn once per (unit kind, team color) into a
// shared GraphicsContext, face east, and are mirrored to face west.

import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { NATURE, unitType } from '@ember/shared';
import type { MatchPlayer, UnitClass } from '@ember/shared';
import type { Death, UnitView } from '../net/snapshot-store';
import { healthColor } from './health';
import { shade } from '../assets/placeholder-colors';
import { TILE_HEIGHT, TILE_WIDTH, worldToScene } from './iso';
import { TeamSprite } from './team-sprite';
import { drawLaterFigure } from './later-figures';
import type { Art, Clip } from '../assets/art';
import type { ViewRect } from './camera';

const SKIN = 0xc99a6e;
const HAIR = 0x3b2716;
const HIDE = 0x8b6a45;
const WOOD = 0x6b4526;
const DEER = 0x9b6332;
const DEER_DARK = 0x6b4222;

/** How long a body stays on the ground after a unit is killed. */
const CORPSE_MS = 5000;
const HEALTH_BAR_WIDTH = 22;

/**
 * Clickable box around a placeholder figure, in scene pixels relative to the
 * feet: from a little below the feet to just above the head, and this wide
 * either side. Covers the whole body, not just the middle of it.
 */
const FIGURE_HIT_TOP = 34;
const FIGURE_HIT_HALF_WIDTH = 10;
const HERO_HIT_TOP = 48;
/** Placeholder figure height and half width by unit class, where bigger than a person on foot. */
const PLACEHOLDER_SIZE: Partial<Record<UnitClass, [top: number, halfWidth: number]>> = {
  cavalry: [38, 14],
  lancer: [38, 14],
  horse_archer: [36, 16],
  elephant: [50, 22],
  siege: [36, 18],
  tank: [32, 26],
  aircraft: [28, 24],
  submarine: [20, 24],
};
/** Planes in the air are drawn this high above their shadow (scene pixels). */
const FLIGHT_HEIGHT = 56;
/** Parked planes are drawn smaller, so several fit on an Airport. */
const PARKED_SCALE = 0.7;
/** Planes in the air are drawn over everything on the ground. */
const AIR_Z = 5_000_000;
/** Drawn art: the box covers this fraction of the frame's width. */
const ART_HIT_WIDTH_FRACTION = 0.45;

/** A drawn unit's position and clickable box, in scene pixels (box measured from the feet). */
export interface UnitHitBox {
  id: number;
  x: number;
  y: number;
  /** How far the box reaches above the feet. */
  top: number;
  /** Half the box's width. */
  halfWidth: number;
}

/** Directions 5 (nw), 6 (w) and 7 (sw) face left. */
function facesWest(dir: number): boolean {
  return dir >= 5;
}

function figure(kind: string, team: number): GraphicsContext {
  const g = new GraphicsContext().ellipse(0, 0, 9, 4.5).fill({ color: 0x000000, alpha: 0.3 });
  const legs = (spread: number) =>
    g.moveTo(-2, -9).lineTo(-2 - spread, 0).moveTo(2, -9).lineTo(2 + spread, 0).stroke({ width: 2.5, color: SKIN });
  const head = (y: number) => g.circle(0, y, 4).fill(SKIN).circle(-1, y - 2, 3.5).fill(HAIR);

  switch (kind) {
    case 'villager':
      legs(1);
      g.poly([-5, -10, 5, -10, 4, -21, -4, -21]).fill(HIDE);
      g.rect(-5, -16, 10, 3).fill(team); // team sash
      head(-25);
      g.moveTo(4, -19).lineTo(8, -11).stroke({ width: 2, color: SKIN });
      g.rect(6, -11, 5, 4).fill(0x9a7a4a); // basket
      break;
    case 'club_fighter':
      legs(2);
      g.poly([-6, -10, 6, -10, 5, -23, -5, -23]).fill(team);
      g.poly([-6, -10, 6, -10, 5, -14, -5, -14]).fill(HIDE);
      head(-27);
      g.moveTo(4, -20).lineTo(9, -15).stroke({ width: 2.5, color: SKIN });
      g.moveTo(8, -14).lineTo(13, -31).stroke({ width: 4, color: WOOD }); // club
      g.circle(13, -31, 3.5).fill(WOOD);
      break;
    case 'rock_thrower':
      legs(1.5);
      g.poly([-5, -10, 5, -10, 4, -22, -4, -22]).fill(HIDE);
      g.poly([-5, -15, 5, -19, 5, -16, -5, -12]).fill(team); // strap
      head(-26);
      g.moveTo(4, -20).lineTo(7, -28).stroke({ width: 2, color: SKIN });
      g.circle(7, -30, 3).fill(0x9a9a9e); // rock
      g.rect(-8, -16, 4, 5).fill(0x7a5a38); // pouch
      break;
    case 'spear_fighter':
      legs(1.5);
      g.poly([-5, -10, 5, -10, 4, -23, -4, -23]).fill(HIDE);
      g.poly([-6, -23, -9, -9, -4, -10]).fill(team); // cape lining
      head(-27);
      g.rect(-4, -31, 8, 2).fill(team); // headband
      g.moveTo(3, -18).lineTo(8, -16).stroke({ width: 2, color: SKIN });
      g.moveTo(-2, -2).lineTo(14, -40).stroke({ width: 2, color: WOOD }); // spear shaft
      g.poly([14, -40, 12, -46, 17, -42]).fill(0x5a5a62); // flint tip
      break;
    case 'chieftain':
      g.moveTo(-3, -12).lineTo(-6, 0).moveTo(3, -12).lineTo(6, 0).stroke({ width: 3.5, color: SKIN });
      g.poly([-12, -4, 12, -4, 8, -30, -8, -30]).fill(0x4a3220); // bear cloak
      g.poly([-8, -12, 8, -12, 7, -28, -7, -28]).fill(HIDE);
      g.rect(-8, -28, 4, 8).fill(team); // shoulder banner
      for (let i = -2; i <= 2; i++) g.circle(i * 2.5, -26 + Math.abs(i), 1.2).fill(0xf0ead8); // teeth necklace
      g.circle(0, -34, 5).fill(SKIN).circle(-1, -37, 4.5).fill(HAIR);
      g.poly([-5, -38, -4, -46, -1, -40, 1, -47, 2, -40, 5, -46, 5, -38]).fill(0xd8b040); // feather crown
      g.moveTo(7, -24).lineTo(12, -18).stroke({ width: 3, color: SKIN });
      g.moveTo(11, -16).lineTo(15, -38).stroke({ width: 3.5, color: WOOD });
      g.circle(15, -40, 5).fill(0x8a8a92); // mace
      break;
    case 'deer':
      g.moveTo(-6, -8).lineTo(-6, 0).moveTo(5, -8).lineTo(5, 0).stroke({ width: 2, color: DEER_DARK });
      g.ellipse(0, -11, 10, 5).fill(DEER);
      g.circle(10, -17, 4).fill(DEER);
      g.moveTo(10, -21).lineTo(8, -27).moveTo(11, -21).lineTo(14, -27).stroke({ width: 1.5, color: 0x4d3018 });
      break;
    case 'deer_carcass':
      // Lying on its side, legs out.
      g.moveTo(-5, -3).lineTo(-9, 2).moveTo(4, -3).lineTo(8, 2).stroke({ width: 2, color: DEER_DARK });
      g.ellipse(0, -4, 11, 4.5).fill(DEER);
      g.circle(12, -2, 3.5).fill(DEER);
      g.ellipse(-2, -1, 5, 1.5).fill({ color: 0x7a1010, alpha: 0.7 });
      break;
    default:
      if (!drawLaterFigure(g, kind, team)) g.circle(0, -12, 8).fill(team);
  }
  return g;
}

const CARRY_COLORS: Record<string, number> = { food: 0xc8283c, wood: 0x8a5a2e, stone: 0xa0a0a6, gold: 0xe8c040, iron: 0x5a6070 };
/** What a working villager is doing, by what it carries. */
const WORK_ANIMS: Record<string, string> = { wood: 'chop', stone: 'mine', gold: 'mine', iron: 'mine', food: 'forage' };

/** Local effects the unit layer asks for (dust when setting off, sparks on melee hits). */
export type UnitEffect = (id: 'dust_puff' | 'hit_spark', sceneX: number, sceneY: number) => void;

interface Animated {
  sprite: TeamSprite;
  /** Art id (unit type id). */
  id: string;
  anim: string;
  /** Seconds since the animation started. */
  time: number;
  /** A cast plays once when the ability is used, until this time. */
  castUntil: number;
}

interface UnitSprite {
  root: Container;
  /** War cry: a fiery ring at the feet. */
  glow: Graphics;
  /** Shield wall: a blue ring at the feet. */
  shield: Graphics;
  /** Plague: a green cloud over the head. */
  sick: Graphics;
  /** Planes in the air: their shadow on the ground. */
  shadow: Graphics;
  /** What it was drawn as: redrawn if either changes. */
  kind: number;
  owner: number;
  /** The placeholder figure, or the animated sprite's container. */
  body: Container;
  animated: Animated | null;
  ring: Graphics;
  load: Graphics;
  loadKey: string;
  health: Graphics;
  healthKey: string;
  carcass: boolean;
  x: number;
  y: number;
  wasMoving: boolean;
  lastCooldown: number;
  /** Seconds until the next melee hit spark. */
  swing: number;
  /** Clickable box size (see UnitHitBox). */
  hitTop: number;
  hitHalfWidth: number;
}

interface Corpse {
  body: Container;
  age: number;
  animated: Animated | null;
  dir: number;
}

export class UnitLayer {
  private readonly sprites = new Map<number, UnitSprite>();
  private readonly contexts = new Map<string, GraphicsContext>();
  private readonly ringContext = new GraphicsContext()
    .ellipse(0, 0, 12, 6)
    .stroke({ width: 2, color: 0x7dff7d, alpha: 0.95 });
  private readonly enemyRingContext = new GraphicsContext()
    .ellipse(0, 0, 12, 6)
    .stroke({ width: 2, color: 0xff6b5a, alpha: 0.95 });
  private readonly glowContext = new GraphicsContext()
    .ellipse(0, 0, 13, 6.5)
    .fill({ color: 0xff8a20, alpha: 0.35 })
    .ellipse(0, 0, 13, 6.5)
    .stroke({ width: 2, color: 0xffc040 });
  private readonly shieldContext = new GraphicsContext()
    .ellipse(0, 0, 15, 7.5)
    .stroke({ width: 2.5, color: 0x5aa8ff, alpha: 0.9 });
  private readonly sickContext = new GraphicsContext()
    .ellipse(-5, -30, 6, 4)
    .fill({ color: 0x7ab83a, alpha: 0.7 })
    .ellipse(5, -36, 5, 3.5)
    .fill({ color: 0x9ad04a, alpha: 0.6 });
  private readonly natureRingContext = new GraphicsContext()
    .ellipse(0, 0, 12, 6)
    .stroke({ width: 2, color: 0xf0e070, alpha: 0.95 });
  private readonly colors = new Map<number, number>();
  private readonly corpses: Corpse[] = [];
  private time = 0;

  /** The unit under the mouse (0 for none): a fainter ring and its health bar. */
  hovered = 0;
  /** Selected unit ids (owned by the selection input). */
  selected: ReadonlySet<number> = new Set();

  constructor(
    private readonly parent: Container,
    players: MatchPlayer[],
    private readonly myId: number,
    private readonly art: Art,
    private readonly onEffect: UnitEffect = () => {},
  ) {
    for (const player of players) this.colors.set(player.id, player.color);
  }

  /** Where each drawn unit is and how big its clickable box is, for click and box selection. */
  positions(): Iterable<UnitHitBox> {
    const list: UnitHitBox[] = [];
    for (const [id, sprite] of this.sprites) {
      list.push({ id, x: sprite.x, y: sprite.y, top: sprite.hitTop, halfWidth: sprite.hitHalfWidth });
    }
    return list;
  }

  update(units: Map<number, UnitView>, view: ViewRect, deltaMs: number): void {
    const dt = deltaMs / 1000;
    this.time += dt;

    for (const [id, sprite] of this.sprites) {
      const unit = units.get(id);
      // A deer that was just killed is redrawn as a carcass.
      // Redrawn when a deer becomes a carcass, a priest converts it, or a new era upgrades it.
      if (!unit || unit.carcass !== sprite.carcass || unit.kind !== sprite.kind || unit.owner !== sprite.owner) this.remove(id, sprite);
    }

    for (const unit of units.values()) {
      let sprite = this.sprites.get(unit.id);
      if (!sprite) sprite = this.create(unit);
      const scene = worldToScene(unit.x, unit.y);
      // Planes in the air fly high over their shadow; parked ones sit small on the Airport.
      const lift = unit.flying ? FLIGHT_HEIGHT : 0;
      sprite.x = scene.x;
      sprite.y = scene.y - lift;
      sprite.root.position.set(scene.x, scene.y - lift);
      sprite.root.zIndex = unit.flying ? AIR_Z + scene.y : unit.parked ? scene.y + 200 : scene.y;
      sprite.root.scale.set(unit.parked ? PARKED_SCALE : 1);
      sprite.shadow.visible = unit.flying;
      const onScreen = scene.x >= view.left && scene.x <= view.right && scene.y >= view.top && scene.y <= view.bottom;
      sprite.root.visible = onScreen;
      if (!onScreen) {
        // Nothing off screen is drawn, so skip the animation and bar work
        // (in a big match most units are off screen at any moment).
        sprite.lastCooldown = unit.abilityCooldown;
        continue;
      }

      if (sprite.animated) this.animate(sprite, sprite.animated, unit, dt);
      else this.pose(sprite, unit);

      if (!unit.carcass) this.localEffects(sprite, unit, scene.x, scene.y, dt);
      sprite.lastCooldown = unit.abilityCooldown;

      const selected = this.selected.has(unit.id);
      const hovered = unit.id === this.hovered;
      sprite.ring.visible = selected || hovered;
      sprite.ring.alpha = selected ? 1 : 0.6;
      sprite.glow.visible = unit.buffed;
      if (unit.buffed) sprite.glow.alpha = 0.55 + Math.sin(this.time * 10 + unit.id) * 0.25;
      sprite.shield.visible = unit.shielded;
      sprite.sick.visible = unit.plagued;
      if (unit.plagued) sprite.sick.alpha = 0.5 + Math.sin(this.time * 4 + unit.id) * 0.25;
      this.drawHealth(sprite, unit, selected || hovered);
    }

    this.updateCorpses(deltaMs);
  }

  /** Placeholder figures: mirrored to face west, bobbing and leaning to show what they're doing. */
  private pose(sprite: UnitSprite, unit: UnitView): void {
    const body = sprite.body;
    body.scale.x = facesWest(unit.dir) ? -1 : 1;
    // A little bob while walking, offset per unit so a group doesn't bob in step.
    body.y = unit.moving ? -Math.abs(Math.sin(this.time * 12 + unit.id)) * 2 : 0;
    // Working: lean in and out, like chopping or digging.
    // Fighting: a quicker, bigger swing.
    let lean = 0;
    if (unit.fighting && !unit.moving) lean = Math.sin(this.time * 14 + unit.id) * 0.22;
    else if (unit.working && !unit.moving) lean = Math.sin(this.time * 9 + unit.id) * 0.12;
    body.rotation = lean * body.scale.x;
    const loadKey = !unit.carcass && unit.carryType && unit.carry > 0 ? `${unit.carryType}:${Math.min(3, Math.ceil(unit.carry / 4))}` : '';
    if (loadKey !== sprite.loadKey) {
      sprite.loadKey = loadKey;
      sprite.load.clear();
      if (loadKey && unit.carryType) {
        const color = CARRY_COLORS[unit.carryType] ?? 0xffffff;
        const pieces = Math.min(3, Math.ceil(unit.carry / 4));
        for (let i = 0; i < pieces; i++) sprite.load.circle(-6 + i * 2, -14 - i * 3, 3).fill(color);
      }
    }
    sprite.load.scale.x = body.scale.x;
    sprite.load.y = body.y;
  }

  /** Sprites: choose the animation for what the unit is doing and advance it. */
  private animate(sprite: UnitSprite, animated: Animated, unit: UnitView, dt: number): void {
    if (unit.abilityCooldown > 0 && sprite.lastCooldown === 0) {
      const cast = this.art.clip(animated.id, 'cast', unit.dir);
      if (cast) animated.castUntil = this.time + cast.textures.length / cast.fps;
    }
    const anim = this.chooseAnim(animated, unit);
    if (anim !== animated.anim) {
      animated.anim = anim;
      animated.time = 0;
    } else {
      animated.time += dt;
    }
    const clip = this.art.clip(animated.id, anim, unit.dir);
    if (!clip) return;
    // Stagger idle and walk loops per unit so groups don't move in step.
    const offset = anim === 'idle' || anim === 'walk' ? (unit.id % 7) / 7 : 0;
    showFrame(animated, clip, frameAt(clip, animated.time, offset), this.art.unitAnchor(animated.id));
  }

  private chooseAnim(animated: Animated, unit: UnitView): string {
    if (unit.carcass) return 'carcass';
    const type = unitType(unit.kind);
    // Ships have no loaded look: a full fishing boat sails like an empty one.
    if (unit.moving) return unit.carry > 0 && unit.carryType && !type.naval ? 'carry-walk' : 'walk';
    if (this.time < animated.castUntil) return 'cast';
    if (unit.fighting) return 'attack';
    if (unit.working) return type.builds ? (WORK_ANIMS[unit.carryType ?? ''] ?? 'build') : type.gather ? 'forage' : 'attack';
    return 'idle';
  }

  /** Dust as a unit sets off, and a spark at each melee blow. */
  private localEffects(sprite: UnitSprite, unit: UnitView, x: number, y: number, dt: number): void {
    if (unit.moving && !sprite.wasMoving && unit.owner !== NATURE) this.onEffect('dust_puff', x, y);
    sprite.wasMoving = unit.moving;
    const attack = unitType(unit.kind).attack;
    if (!attack || attack.projectileSpeed || !unit.fighting || unit.moving) {
      sprite.swing = 0.35;
      return;
    }
    sprite.swing -= dt;
    if (sprite.swing <= 0) {
      sprite.swing += attack.cooldown;
      const angle = Math.PI / 2 - (unit.dir * Math.PI) / 4;
      this.onEffect('hit_spark', x + Math.cos(angle) * TILE_WIDTH * 0.3, y + Math.sin(angle) * TILE_HEIGHT * 0.3 - 16);
    }
  }

  /** Killed units: a body falls over (or plays its death animation) where each one was and fades out. */
  addDeaths(deaths: Death[]): void {
    for (const death of deaths) {
      const type = unitType(death.kind);
      const color = this.colors.get(death.owner) ?? 0xffffff;
      const scene = worldToScene(death.x, death.y);
      let body: Container;
      let animated: Animated | null = null;
      if (this.art.hasUnit(type.id) && this.art.clip(type.id, 'death', death.dir)) {
        const sprite = new TeamSprite(death.owner === NATURE ? null : color);
        animated = { sprite, id: type.id, anim: 'death', time: 0, castUntil: 0 };
        body = sprite;
        body.position.set(scene.x, scene.y);
        this.showDeath(animated, death.dir);
      } else {
        body = new Graphics(this.contextFor(type.id, color));
        const west = facesWest(death.dir);
        body.scale.x = west ? -1 : 1;
        body.rotation = west ? 1.35 : -1.35;
        body.position.set(scene.x, scene.y - 2);
      }
      body.zIndex = scene.y - 1;
      this.parent.addChild(body);
      this.corpses.push({ body, age: 0, animated, dir: death.dir });
    }
  }

  private showDeath(animated: Animated, dir: number): void {
    const clip = this.art.clip(animated.id, 'death', dir);
    if (clip) showFrame(animated, clip, frameAt({ ...clip, loop: false }, animated.time, 0), this.art.unitAnchor(animated.id));
  }

  private updateCorpses(deltaMs: number): void {
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const corpse = this.corpses[i] as Corpse;
      corpse.age += deltaMs;
      if (corpse.animated) {
        corpse.animated.time += deltaMs / 1000;
        this.showDeath(corpse.animated, corpse.dir);
      }
      // Fully visible for most of the time, then fade.
      corpse.body.alpha = Math.max(0, Math.min(corpse.animated ? 1 : 0.85, (CORPSE_MS - corpse.age) / 1500));
      if (corpse.age >= CORPSE_MS) {
        this.parent.removeChild(corpse.body);
        corpse.body.destroy({ children: true });
        this.corpses.splice(i, 1);
      }
    }
  }

  /** Health bar over the head: shown when hurt or selected. Redrawn only when it changes. */
  private drawHealth(sprite: UnitSprite, unit: UnitView, selected: boolean): void {
    const max = unitType(unit.kind).hp;
    const fraction = max > 0 ? Math.max(0, Math.min(1, unit.hp / max)) : 1;
    const show = !unit.carcass && (selected || fraction < 0.999);
    const key = show ? `${unit.hp}` : '';
    if (key === sprite.healthKey) return;
    sprite.healthKey = key;
    sprite.health.clear();
    if (!show) return;
    const w = HEALTH_BAR_WIDTH;
    sprite.health
      .rect(-w / 2 - 1, -1, w + 2, 5).fill({ color: 0x000000, alpha: 0.7 })
      .rect(-w / 2, 0, w * fraction, 3).fill(healthColor(fraction));
  }

  private remove(id: number, sprite: UnitSprite): void {
    this.parent.removeChild(sprite.root);
    sprite.root.destroy({ children: true });
    this.sprites.delete(id);
  }

  destroy(): void {
    for (const context of this.contexts.values()) context.destroy();
    this.ringContext.destroy();
    this.enemyRingContext.destroy();
    this.natureRingContext.destroy();
    this.glowContext.destroy();
    this.shieldContext.destroy();
    this.sickContext.destroy();
    for (const corpse of this.corpses) corpse.body.destroy({ children: true });
    this.corpses.length = 0;
  }

  private contextFor(kindId: string, color: number): GraphicsContext {
    const key = `${kindId}:${color}`;
    let context = this.contexts.get(key);
    if (!context) {
      context = figure(kindId, color);
      this.contexts.set(key, context);
    }
    return context;
  }

  private create(unit: UnitView): UnitSprite {
    const color = this.colors.get(unit.owner) ?? 0xffffff;
    const typeId = unitType(unit.kind).id;
    const nature = unit.owner === NATURE;
    const root = new Container();
    const ringContext = nature ? this.natureRingContext : unit.owner === this.myId ? this.ringContext : this.enemyRingContext;
    const ring = new Graphics(ringContext);
    ring.visible = false;
    let body: Container;
    let animated: Animated | null = null;
    let healthY = -41;
    // Heroes are drawn taller than everyone else.
    let hitTop = unitType(unit.kind).hero ? HERO_HIT_TOP : FIGURE_HIT_TOP;
    let hitHalfWidth = FIGURE_HIT_HALF_WIDTH;
    if (this.art.hasUnit(typeId) && this.art.clip(typeId, unit.carcass ? 'carcass' : 'idle', unit.dir)) {
      const sprite = new TeamSprite(nature ? null : color);
      animated = { sprite, id: typeId, anim: '', time: 0, castUntil: 0 };
      body = sprite;
      // The bar sits just above the top of the canvas the art was drawn on.
      const clip = this.art.clip(typeId, 'idle', 0);
      const height = clip?.textures[0]?.height ?? 64;
      const width = clip?.textures[0]?.width ?? 64;
      healthY = -Math.round(this.art.unitAnchor(typeId)[1] * height * 0.85) - 2;
      hitTop = Math.max(FIGURE_HIT_TOP * 0.6, -healthY - 2);
      hitHalfWidth = Math.max(FIGURE_HIT_HALF_WIDTH * 0.6, (width * ART_HIT_WIDTH_FRACTION) / 2);
    } else {
      body = new Graphics(this.contextFor(typeId + (unit.carcass ? '_carcass' : ''), color));
      // Animals are longer than they are tall, and a carcass lies flat.
      if (unit.carcass) {
        hitTop = 12;
        hitHalfWidth = 14;
      } else if (nature) {
        hitTop = 26;
        hitHalfWidth = 14;
      } else {
        // Riders, elephants and siege engines are bigger than people on foot.
        const size = PLACEHOLDER_SIZE[unitType(unit.kind).class];
        if (size) {
          hitTop = size[0];
          hitHalfWidth = size[1];
          healthY = -size[0] - 6;
        }
      }
    }
    const load = new Graphics();
    const health = new Graphics();
    health.y = healthY;
    const glow = new Graphics(this.glowContext);
    glow.visible = false;
    const shield = new Graphics(this.shieldContext);
    shield.visible = false;
    const sick = new Graphics(this.sickContext);
    sick.visible = false;
    const shadow = new Graphics().ellipse(0, FLIGHT_HEIGHT, 14, 5).fill({ color: 0x000000, alpha: 0.28 });
    shadow.visible = false;
    root.addChild(shadow, glow, shield, ring);
    // A thin team-colored base so ownership reads even when zoomed out (not for wild animals).
    if (!nature) root.addChild(new Graphics().ellipse(0, 0, 7, 3.5).stroke({ width: 1.5, color: shade(color, 0.8), alpha: 0.8 }));
    root.addChild(body, load, health, sick);
    this.parent.addChild(root);
    const sprite: UnitSprite = {
      root,
      glow,
      shield,
      sick,
      shadow,
      kind: unit.kind,
      owner: unit.owner,
      body,
      animated,
      ring,
      load,
      loadKey: '',
      health,
      healthKey: '',
      carcass: unit.carcass,
      x: 0,
      y: 0,
      wasMoving: unit.moving,
      lastCooldown: unit.abilityCooldown,
      swing: 0.35,
      hitTop,
      hitHalfWidth,
    };
    this.sprites.set(unit.id, sprite);
    return sprite;
  }
}

/** Frame index at a time into a clip. offset: a fraction of a loop, to stagger units. */
export function frameAt(clip: Pick<Clip, 'textures' | 'fps' | 'loop'>, time: number, offset: number): number {
  const count = clip.textures.length;
  const raw = Math.floor(time * clip.fps + offset * count);
  return clip.loop ? raw % count : Math.min(count - 1, raw);
}

function showFrame(animated: Animated, clip: Clip, index: number, anchor: [number, number]): void {
  const texture = clip.textures[index];
  if (texture) animated.sprite.show(texture, clip.masks[index] ?? null, anchor, clip.mirror);
}
