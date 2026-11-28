// A sprite with its team color: the picture, plus the magenta parts cut out
// by tools/atlas as a grey mask that is tinted with the owner's color and
// drawn on top. Tinting keeps batching intact, so hundreds of units cost
// about the same as with no team color at all.

import { Container, Sprite, Texture } from 'pixi.js';
import type { Anchor } from '../assets/art-manifest';

export class TeamSprite extends Container {
  readonly base = new Sprite(Texture.EMPTY);
  readonly team = new Sprite(Texture.EMPTY);
  /** False for wild animals: they keep their own colors. */
  private readonly teamColored: boolean;

  constructor(color: number | null) {
    super();
    this.team.visible = false;
    this.teamColored = color !== null;
    if (color !== null) this.team.tint = color;
    this.addChild(this.base, this.team);
  }

  /** Shows a frame. mask: its team-color mask, if any. */
  show(texture: Texture, mask: Texture | null, anchor: Anchor, mirror = false): void {
    if (this.base.texture !== texture) this.base.texture = texture;
    this.base.anchor.set(anchor[0], anchor[1]);
    this.base.scale.x = mirror ? -1 : 1;
    this.team.visible = mask !== null && this.teamColored;
    if (mask && this.teamColored) {
      if (this.team.texture !== mask) this.team.texture = mask;
      this.team.anchor.set(anchor[0], anchor[1]);
      this.team.scale.x = this.base.scale.x;
    }
  }
}
