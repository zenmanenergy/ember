// Map objects (trees, berries, stone): sprites from the packed art where
// they exist, showing how used up each one is (full, half, low) and leaving
// a stump when a tree is cut down; otherwise placeholder shapes. Deer are
// units (they move and can be hunted), so the unit layer draws them.
// This layer's container is the depth-sorted container for everything that
// stands on the map (objects, buildings, units): sorted by screen y, so
// nearer things draw in front of farther ones.
//
// Identical shapes share one GraphicsContext, so thousands of trees cost
// little more than one.

import { Container, Graphics, GraphicsContext, Sprite } from 'pixi.js';
import { RESOURCE_NODES, hash2 } from '@ember/shared';
import type { GameMap, MapObjectKind } from '@ember/shared';
import { tileCenter } from './iso';
import type { ViewRect } from './camera';
import type { Art } from '../assets/art';

/** Art ids per map object kind; trees choose between two kinds. */
const OBJECT_ART: Partial<Record<MapObjectKind, string[]>> = {
  tree: ['tree_pine', 'tree_oak'],
  berries: ['berry_bush'],
  stone: ['stone_outcrop'],
};

/** Depletion stage for how much is left (fraction of the starting amount). */
function stageFor(kind: MapObjectKind, left: number): string {
  if (left <= 0) return kind === 'tree' ? 'stump' : 'empty';
  if (left > 0.66) return 'full';
  return left > 0.33 ? 'half' : 'low';
}

function shadow(context: GraphicsContext, rx: number, ry: number): GraphicsContext {
  return context.ellipse(0, 0, rx, ry).fill({ color: 0x000000, alpha: 0.25 });
}

function makeContexts(): Record<string, GraphicsContext> {
  const roundTree = shadow(new GraphicsContext(), 14, 7)
    .rect(-3, -16, 6, 16)
    .fill(0x5b3a1e)
    .circle(0, -30, 15)
    .fill(0x2f5a24)
    .circle(-4, -34, 9)
    .fill(0x3d7130);

  const pineTree = shadow(new GraphicsContext(), 12, 6)
    .rect(-3, -10, 6, 10)
    .fill(0x5b3a1e)
    .poly([0, -52, 14, -10, -14, -10])
    .fill(0x234d26)
    .poly([0, -52, 0, -10, -14, -10])
    .fill(0x1b3d1e);

  const berries = shadow(new GraphicsContext(), 14, 6)
    .ellipse(0, -7, 14, 9)
    .fill(0x3f7a2f)
    .circle(-6, -9, 2.5)
    .fill(0xc8283c)
    .circle(3, -12, 2.5)
    .fill(0xc8283c)
    .circle(7, -6, 2.5)
    .fill(0xc8283c)
    .circle(-1, -4, 2.5)
    .fill(0xc8283c);

  const stone = shadow(new GraphicsContext(), 16, 7)
    .poly([-15, 0, -12, -14, -2, -20, 10, -16, 15, -4, 8, 3, -8, 3])
    .fill(0x8c8c90)
    .poly([-12, -14, -2, -20, 10, -16, 2, -10])
    .fill(0xb4b4b8);

  return { roundTree, pineTree, berries, stone };
}

interface Placed {
  display: Container;
  x: number;
  y: number;
  gone: boolean;
  /** Art version: which resource and variation, and the stage shown. */
  artId: string | null;
  variation: number;
  stage: string;
  kind: MapObjectKind;
}

export class ObjectLayer {
  readonly container = new Container();
  private readonly placed: Placed[] = [];
  private readonly contexts = makeContexts();
  /** Placed item per map object, by node id (object index + 1). */
  private readonly byNodeId = new Map<number, Placed>();

  constructor(
    map: GameMap,
    private readonly art: Art,
  ) {
    this.container.sortableChildren = true;

    map.objects.forEach((object, index) => {
      // Deer are animals that move: the unit layer draws them.
      if (object.kind === 'deer') return;
      const center = tileCenter(object.x, object.y);
      const roll = hash2(object.x, object.y, map.settings.seed ^ 0x5bd1e995);
      const variation = Math.floor(hash2(object.y, object.x, map.settings.seed) * 1000);
      // Trees pick pine or oak by a roll; use whichever has art if only one does.
      const choices = (OBJECT_ART[object.kind] ?? []).filter((id) => art.resource(id, 'full', 0));
      const artId = choices.length > 0 ? (choices[Math.floor(roll * choices.length)] as string) : null;
      let display: Container;
      if (artId) {
        display = new Sprite();
      } else {
        display = new Graphics(this.contextFor(object.kind, object.x, object.y, map.settings.seed));
      }
      display.position.set(center.x, center.y);
      display.zIndex = center.y;
      const item = this.add(display, center.x, center.y, object.kind);
      item.artId = artId;
      item.variation = variation;
      this.setStage(item, 'full');
      this.byNodeId.set(index + 1, item);
    });
  }

  /** How much is left in a node changed: show its depletion stage. */
  setAmount(id: number, amount: number): void {
    const item = this.byNodeId.get(id);
    if (!item || item.gone || !item.artId) return;
    const start = RESOURCE_NODES[item.kind]?.amount ?? 1;
    this.setStage(item, stageFor(item.kind, amount / start));
  }

  private setStage(item: Placed, stage: string): boolean {
    if (!item.artId || !(item.display instanceof Sprite)) return false;
    // A stage that hasn't been drawn falls back to the one before it.
    const order = ['full', 'half', 'low', stage === 'stump' ? 'stump' : 'empty'];
    for (let i = order.indexOf(stage); i >= 0; i--) {
      const picture = this.art.resource(item.artId, order[i] as string, item.variation);
      if (!picture) continue;
      if (i < order.indexOf(stage) && (stage === 'stump' || stage === 'empty')) return false;
      item.display.texture = picture.texture;
      item.display.anchor.set(picture.anchor[0], picture.anchor[1]);
      item.stage = stage;
      return true;
    }
    return false;
  }

  cull(view: ViewRect): void {
    for (const item of this.placed) {
      item.display.visible =
        !item.gone && item.x >= view.left && item.x <= view.right && item.y >= view.top && item.y <= view.bottom;
    }
  }

  /** A resource ran out: remove it from the map. */
  removeNode(id: number): void {
    const item = this.byNodeId.get(id);
    if (!item || item.gone || item.stage === 'stump' || item.stage === 'empty') return;
    // Trees leave a stump (and berry bushes an empty bush) when there's art for it.
    if (this.setStage(item, item.kind === 'tree' ? 'stump' : 'empty')) {
      item.display.zIndex -= 4;
      return;
    }
    item.gone = true;
    item.display.visible = false;
  }

  destroy(): void {
    for (const context of Object.values(this.contexts)) context.destroy();
  }

  private contextFor(kind: MapObjectKind, x: number, y: number, seed: number): GraphicsContext {
    const contexts = this.contexts;
    switch (kind) {
      case 'tree':
        return (hash2(x, y, seed ^ 0x5bd1e995) < 0.5 ? contexts.pineTree : contexts.roundTree) as GraphicsContext;
      case 'berries':
        return contexts.berries as GraphicsContext;
      case 'stone':
        return contexts.stone as GraphicsContext;
      case 'deer':
        return contexts.berries as GraphicsContext; // Never drawn (see the constructor).
    }
  }

  private add(display: Container, x: number, y: number, kind: MapObjectKind): Placed {
    this.container.addChild(display);
    const item: Placed = { display, x, y, gone: false, artId: null, variation: 0, stage: 'full', kind };
    this.placed.push(item);
    return item;
  }
}
