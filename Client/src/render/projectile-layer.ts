// Thrown rocks, arrows and spears, and later bullets, shells and bombs. The server sends each shot once (start
// point, target, flight time in ticks, what was thrown); it is drawn flying
// in an arc from the start toward where the target is drawn now, timed on
// the same delayed clock as the units so it lands as the hit happens.
// Arrows and spears turn to follow the arc. Uses the packed projectile art
// when it exists, otherwise small drawings. On landing it asks for an impact
// effect (dust for a rock, a little blood for a point on a unit, a spark on a building).

import { Container, Graphics, GraphicsContext, Sprite } from 'pixi.js';
import type { ProjectileKind } from '@ember/shared';
import type { Shot, UnitView } from '../net/snapshot-store';
import { worldToScene } from './iso';
import type { Art } from '../assets/art';

export type ImpactEffect = (id: 'dust_puff' | 'hit_spark' | 'blood_hit', sceneX: number, sceneY: number) => void;

/** Height of the arc at its middle, in scene pixels, per tile flown. */
const ARC_PER_TILE = 6;
/** Bullets fly almost flat; shells and bombs arc like rocks. */
const ARC_SCALE: Record<ProjectileKind, number> = { rock: 1, arrow: 1, spear: 1, bullet: 0.1, shell: 1.2, bomb: 1 };
/** These burst on landing rather than sticking in. */
const BURSTS: ReadonlySet<ProjectileKind> = new Set(['rock', 'shell', 'bomb']);
/** Rocks leave the hand and land at about chest height. */
const HAND_HEIGHT = 18;

interface Flying {
  shot: Shot;
  rock: Container;
  /** Arrows and spears point along their flight. */
  turns: boolean;
  hitsUnit: boolean;
  /** Last known target point, kept if the target disappears mid-flight. */
  tx: number;
  ty: number;
}

export class ProjectileLayer {
  readonly container = new Container();
  private readonly flying: Flying[] = [];
  private readonly contexts: Record<ProjectileKind, GraphicsContext> = {
    rock: new GraphicsContext().circle(0, 0, 2.5).fill(0x9a9a9e).stroke({ width: 1, color: 0x4a4a4e }),
    arrow: new GraphicsContext()
      .moveTo(-9, 0).lineTo(7, 0).stroke({ width: 1.5, color: 0x8c6a42 })
      .poly([7, -2, 11, 0, 7, 2]).fill(0x5a5a62)
      .poly([-9, 0, -12, -2.5, -8, 0, -12, 2.5]).fill(0xe8e0d0),
    spear: new GraphicsContext()
      .moveTo(-14, 0).lineTo(10, 0).stroke({ width: 2, color: 0x6b4526 })
      .poly([10, -2.5, 16, 0, 10, 2.5]).fill(0x5a5a62),
    bullet: new GraphicsContext().moveTo(-6, 0).lineTo(2, 0).stroke({ width: 1.5, color: 0xffe08a }),
    shell: new GraphicsContext().circle(0, 0, 3).fill(0x2a2a2e).stroke({ width: 1, color: 0x101012 }),
    bomb: new GraphicsContext()
      .ellipse(0, 0, 5, 2.5).fill(0x3a3f36)
      .poly([-5, 0, -8, -3, -8, 3]).fill(0x3a3f36),
  };

  constructor(
    private readonly art: Art,
    private readonly onImpact: ImpactEffect = () => {},
  ) {
    // Rocks are always drawn over units and buildings.
    this.container.zIndex = 20_000_000;
  }

  add(shots: Shot[], units: Map<number, UnitView>, buildingCenter: (id: number) => { x: number; y: number } | null): void {
    for (const shot of shots) {
      const target = targetPoint(shot.targetId, units, buildingCenter) ?? { x: shot.x, y: shot.y };
      const texture = this.art.projectile(shot.projectile);
      let rock: Container;
      if (texture) {
        const sprite = new Sprite(texture);
        sprite.anchor.set(0.5, 0.5);
        rock = sprite;
      } else {
        rock = new Graphics(this.contexts[shot.projectile]);
      }
      rock.visible = false;
      this.container.addChild(rock);
      this.flying.push({
        shot,
        rock,
        tx: target.x,
        ty: target.y,
        turns: shot.projectile !== 'rock' && shot.projectile !== 'shell',
        hitsUnit: units.has(shot.targetId),
      });
    }
  }

  update(renderTick: number, units: Map<number, UnitView>, buildingCenter: (id: number) => { x: number; y: number } | null): void {
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const item = this.flying[i] as Flying;
      const { shot, rock } = item;
      const t = (renderTick - shot.startTick) / Math.max(1, shot.ticks);
      if (t >= 1) {
        if (rock.visible) {
          const end = worldToScene(item.tx, item.ty);
          const y = end.y - HAND_HEIGHT;
          if (BURSTS.has(item.shot.projectile)) this.onImpact(item.hitsUnit ? 'hit_spark' : 'dust_puff', end.x, item.hitsUnit ? y : end.y);
          else this.onImpact(item.hitsUnit ? 'blood_hit' : 'hit_spark', end.x, y);
        }
        this.container.removeChild(rock);
        rock.destroy();
        this.flying.splice(i, 1);
        continue;
      }
      if (t < 0) continue; // Not thrown yet on the delayed clock.
      const target = targetPoint(shot.targetId, units, buildingCenter);
      if (target) {
        item.tx = target.x;
        item.ty = target.y;
      }
      const x = shot.x + (item.tx - shot.x) * t;
      const y = shot.y + (item.ty - shot.y) * t;
      const scene = worldToScene(x, y);
      const distance = Math.hypot(item.tx - shot.x, item.ty - shot.y);
      const height = HAND_HEIGHT + 4 * t * (1 - t) * ARC_PER_TILE * ARC_SCALE[shot.projectile] * distance;
      rock.position.set(scene.x, scene.y - height);
      if (item.turns) {
        // Direction of travel on screen: along the ground, plus the arc's climb or fall.
        const start = worldToScene(shot.x, shot.y);
        const end = worldToScene(item.tx, item.ty);
        const climb = 4 * (1 - 2 * t) * ARC_PER_TILE * distance;
        rock.rotation = Math.atan2(end.y - start.y - climb, end.x - start.x);
      } else {
        rock.rotation += 0.25;
      }
      rock.visible = true;
    }
  }

  destroy(): void {
    for (const item of this.flying) item.rock.destroy();
    this.flying.length = 0;
    for (const context of Object.values(this.contexts)) context.destroy();
  }
}

function targetPoint(
  id: number,
  units: Map<number, UnitView>,
  buildingCenter: (id: number) => { x: number; y: number } | null,
): { x: number; y: number } | null {
  const unit = units.get(id);
  if (unit) return { x: unit.x, y: unit.y };
  return buildingCenter(id);
}
