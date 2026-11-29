// Placeholder figures for the units from the Stone era additions onward,
// built from a few parts (a soldier on foot, a rider, a siege engine) so
// thirty units don't need thirty hand drawings. Like the other placeholder
// figures they face east, stand on (0, 0), and use the team color for the
// parts that show who owns them. Real art replaces them (tools/atlas).

import type { GraphicsContext } from 'pixi.js';

const SKIN = 0xc99a6e;
const HAIR = 0x3b2716;
const HIDE = 0x8b6a45;
const WOOD = 0x6b4526;
const COPPER = 0xb87333;
const BRONZE = 0xcd8f3a;
const IRON = 0x8a8f98;
const STEEL = 0xb8bec8;
const HORSE = 0x7a5232;
const HORSE_DARK = 0x4e3420;
const ELEPHANT = 0x8e8a86;

type Weapon = 'club' | 'mace' | 'sword' | 'long_sword' | 'spear' | 'pike' | 'halberd' | 'bow' | 'long_bow' | 'crossbow' | 'sling' | 'javelin' | 'axe' | 'musket' | 'rifle' | 'hand_cannon' | 'machine_gun' | 'tube' | 'none';

interface Foot {
  /** Body (tunic or armor) color. */
  body: number;
  /** Metal of helmet and weapon, or 0 for none. */
  metal: number;
  weapon: Weapon;
  shield?: boolean;
  /** Big and slow (brutes). */
  bulky?: boolean;
}

function legs(g: GraphicsContext, spread: number, color = SKIN): void {
  g.moveTo(-2, -9).lineTo(-2 - spread, 0).moveTo(2, -9).lineTo(2 + spread, 0).stroke({ width: 2.5, color });
}

function head(g: GraphicsContext, y: number, helmet: number): void {
  g.circle(0, y, 4).fill(SKIN);
  if (helmet) g.poly([-4.5, y - 1, -4, y - 5, 0, y - 7, 4, y - 5, 4.5, y - 1]).fill(helmet);
  else g.circle(-1, y - 2, 3.5).fill(HAIR);
}

/** A weapon held in the right hand at (hx, hy). */
function weapon(g: GraphicsContext, kind: Weapon, hx: number, hy: number, metal: number): void {
  const tip = metal || 0x5a5a62;
  switch (kind) {
    case 'club':
      g.moveTo(hx, hy).lineTo(hx + 5, hy - 17).stroke({ width: 4, color: WOOD });
      g.circle(hx + 5, hy - 17, 4).fill(WOOD);
      break;
    case 'mace':
      g.moveTo(hx, hy).lineTo(hx + 4, hy - 16).stroke({ width: 2.5, color: WOOD });
      g.circle(hx + 4, hy - 17, 4).fill(tip);
      break;
    case 'axe':
      g.moveTo(hx, hy).lineTo(hx + 3, hy - 20).stroke({ width: 3, color: WOOD });
      g.poly([hx + 1, hy - 22, hx + 10, hy - 24, hx + 11, hy - 14, hx + 3, hy - 16]).fill(tip);
      break;
    case 'sword':
      g.moveTo(hx, hy).lineTo(hx + 7, hy - 14).stroke({ width: 2.5, color: tip });
      g.moveTo(hx - 2, hy - 1).lineTo(hx + 3, hy + 2).stroke({ width: 2, color: WOOD });
      break;
    case 'long_sword':
      g.moveTo(hx, hy).lineTo(hx + 9, hy - 22).stroke({ width: 2.5, color: tip });
      g.moveTo(hx - 3, hy - 1).lineTo(hx + 3, hy + 2).stroke({ width: 2, color: WOOD });
      break;
    case 'spear':
      g.moveTo(hx - 8, hy + 14).lineTo(hx + 10, hy - 26).stroke({ width: 2, color: WOOD });
      g.poly([hx + 10, hy - 26, hx + 8, hy - 32, hx + 13, hy - 28]).fill(tip);
      break;
    case 'pike':
      g.moveTo(hx - 10, hy + 14).lineTo(hx + 18, hy - 34).stroke({ width: 2, color: WOOD });
      g.poly([hx + 18, hy - 34, hx + 17, hy - 41, hx + 21, hy - 36]).fill(tip);
      break;
    case 'javelin':
      g.moveTo(hx - 4, hy + 2).lineTo(hx + 8, hy - 20).stroke({ width: 1.5, color: WOOD });
      g.poly([hx + 8, hy - 20, hx + 7, hy - 25, hx + 10, hy - 21]).fill(tip);
      break;
    case 'sling':
      g.moveTo(hx, hy).lineTo(hx + 3, hy - 12).stroke({ width: 1, color: 0x5a3a1e });
      g.circle(hx + 3, hy - 13, 2.5).fill(0x9a9a9e);
      break;
    case 'bow':
    case 'long_bow': {
      const h = kind === 'long_bow' ? 18 : 14;
      g.moveTo(hx + 2, hy - h).quadraticCurveTo(hx + 9, hy, hx + 2, hy + h - 4).stroke({ width: 2, color: WOOD });
      g.moveTo(hx + 2, hy - h).lineTo(hx + 2, hy + h - 4).stroke({ width: 1, color: 0xd8d0c0 });
      break;
    }
    case 'crossbow':
      g.moveTo(hx - 4, hy).lineTo(hx + 10, hy - 3).stroke({ width: 3, color: WOOD });
      g.moveTo(hx + 8, hy - 9).quadraticCurveTo(hx + 12, hy - 3, hx + 8, hy + 3).stroke({ width: 2, color: tip });
      break;
    case 'halberd':
      g.moveTo(hx - 8, hy + 14).lineTo(hx + 14, hy - 30).stroke({ width: 2, color: WOOD });
      g.poly([hx + 12, hy - 26, hx + 20, hy - 28, hx + 18, hy - 20]).fill(tip);
      g.poly([hx + 14, hy - 30, hx + 13, hy - 36, hx + 16, hy - 31]).fill(tip);
      break;
    case 'musket':
    case 'rifle': {
      // Held at the shoulder, pointing ahead.
      const long = kind === 'musket' ? 20 : 17;
      g.moveTo(hx - 6, hy + 2).lineTo(hx + long, hy - 4).stroke({ width: 2.5, color: WOOD });
      g.moveTo(hx + 4, hy - 1).lineTo(hx + long + 3, hy - 5).stroke({ width: 1.5, color: 0x3a3a40 });
      break;
    }
    case 'hand_cannon':
      g.moveTo(hx - 6, hy + 2).lineTo(hx + 8, hy - 2).stroke({ width: 2.5, color: WOOD });
      g.moveTo(hx + 6, hy - 2).lineTo(hx + 16, hy - 5).stroke({ width: 5, color: 0x4a4a50 });
      break;
    case 'machine_gun':
      g.rect(hx - 2, hy - 6, 14, 6).fill(0x3a3a40);
      g.moveTo(hx + 10, hy - 4).lineTo(hx + 22, hy - 5).stroke({ width: 2, color: 0x2a2a30 });
      g.moveTo(hx + 2, hy).lineTo(hx - 2, hy + 10).moveTo(hx + 6, hy).lineTo(hx + 10, hy + 10).stroke({ width: 1.5, color: 0x2a2a30 });
      break;
    case 'tube':
      // A mortar or grenade tube, aimed high.
      g.moveTo(hx, hy + 4).lineTo(hx + 8, hy - 14).stroke({ width: 5, color: 0x4a5040 });
      break;
    case 'none':
      break;
  }
}

/** A gunman in a coat and hat (Renaissance to World War I). */
function gunman(g: GraphicsContext, team: number, coat: number, hat: number, gun: Weapon, helmet = false): void {
  legs(g, 1.8, 0x3a3a3a);
  g.poly([-6, -10, 6, -10, 5, -24, -5, -24]).fill(coat);
  g.moveTo(-6, -22).lineTo(6, -12).stroke({ width: 2, color: team }); // sash
  g.circle(0, -28, 4).fill(SKIN);
  if (helmet) g.ellipse(0, -31, 6, 2.5).fill(hat).circle(0, -31.5, 3.5).fill(hat);
  else g.poly([-6, -30, 6, -30, 4, -33, 2, -36, -2, -36, -4, -33]).fill(hat);
  weapon(g, gun, 4, -20, IRON);
}

/** A field gun on two wheels, barrel to the east. */
function cannon(g: GraphicsContext, team: number, barrel: number, length: number, thick: number, high = false): void {
  g.poly([-16, -4, 4, -4, 6, -9, -12, -9]).fill(WOOD); // trail
  if (high) g.moveTo(-2, -11).lineTo(length * 0.6, -11 - length * 0.6).stroke({ width: thick, color: barrel });
  else g.moveTo(-4, -12).lineTo(length, -14).stroke({ width: thick, color: barrel });
  g.rect(-10, -9, 8, 3).fill(team);
  g.circle(0, -6, 6).fill(0x3a2412).circle(0, -6, 2.5).fill(WOOD);
}

/** A World War I tank: a rhomboid hull on tracks, with a gun. */
function tank(g: GraphicsContext, team: number, heavy: boolean): void {
  const len = heavy ? 26 : 22;
  g.poly([-len, -4, -len + 6, -22, len - 6, -22, len, -4, len - 4, 0, -len + 4, 0]).fill(heavy ? 0x5a5e48 : 0x6a6e50);
  g.moveTo(-len + 4, -2).lineTo(len - 4, -2).stroke({ width: 3, color: 0x2a2a2a }); // track
  g.rect(-8, -28, 16, 7).fill(heavy ? 0x4a4e3a : 0x5a5e44);
  g.moveTo(6, -25).lineTo(heavy ? 20 : 16, -25).stroke({ width: heavy ? 4 : 3, color: 0x2a2a2a });
  g.rect(-len + 8, -14, 10, 4).fill(team);
}

function halftrack(g: GraphicsContext, team: number): void {
  g.poly([-18, -4, 16, -4, 18, -12, 8, -16, -18, -16]).fill(0x6a6e50);
  g.moveTo(-16, -2).lineTo(0, -2).stroke({ width: 3, color: 0x2a2a2a });
  g.circle(12, -4, 4).fill(0x2a2a2a);
  g.moveTo(-6, -16).lineTo(4, -32).moveTo(-2, -16).lineTo(8, -32).stroke({ width: 2, color: 0x3a3a40 }); // flak guns
  g.rect(-14, -12, 10, 4).fill(team);
}

type PlaneKind = 'fighter' | 'fighter_bomber' | 'bomber';

/** A biplane seen from the side, nose to the east, wheels on y = 0. */
function plane(g: GraphicsContext, team: number, kind: PlaneKind): void {
  const big = kind === 'bomber' ? 1.4 : 1;
  const body = kind === 'fighter' ? 0x8a7a5a : kind === 'fighter_bomber' ? 0x7a5a4a : 0x6a6a5a;
  g.poly([-18 * big, -14, -14 * big, -20, 14 * big, -14, 16 * big, -10, -14 * big, -10]).fill(body); // fuselage
  g.poly([-18 * big, -14, -22 * big, -24, -16 * big, -14]).fill(body); // tail fin
  g.rect(-6 * big, -24, 16 * big, 3).fill(0xd8ccb0); // top wing
  g.rect(-6 * big, -11, 16 * big, 3).fill(0xd8ccb0); // lower wing
  g.moveTo(-2 * big, -21).lineTo(-2 * big, -11).moveTo(7 * big, -21).lineTo(7 * big, -11).stroke({ width: 1, color: 0x4a3018 });
  g.circle(2 * big, -22.5, 2.5).fill(team); // roundel
  g.moveTo(16 * big, -18).lineTo(16 * big, -6).stroke({ width: 1.5, color: 0x3a3a3a }); // propeller
  g.moveTo(-2, -8).lineTo(-3, -2).moveTo(6, -8).lineTo(7, -2).stroke({ width: 1, color: 0x3a3a3a });
  g.circle(-3, -2, 2).circle(7, -2, 2).fill(0x2a2a2a);
  if (kind === 'bomber') g.rect(-4, -10, 10, 3).fill(0x3a3f36); // bomb rack
}

/** Ships from the Renaissance on: steam and steel from the Industrial age. */
function laterShip(g: GraphicsContext, team: number, kind: 'frigate' | 'galley' | 'battleship', step: number): void {
  if (step <= 5 || kind === 'galley') {
    // Sailing ships with gun ports (galleons stay under sail).
    ship(g, team, kind === 'galley' ? 'frigate' : kind, 3);
    const half = 22 * (kind === 'battleship' ? 1.3 : 1.05);
    for (let i = 0; i < 5; i++) g.rect(-half + 8 + i * ((2 * half - 18) / 4), -6, 2.5, 2.5).fill(0x1a1a1a);
    return;
  }
  // Steam: a grey hull, superstructure, funnels and turrets.
  const big = kind === 'battleship' ? 1.35 : 1.1;
  const half = 24 * big;
  g.ellipse(-2, 1, half + 4, 3.5).fill({ color: 0xffffff, alpha: 0.25 });
  g.poly([-half, -8, half + 4, -8, half - 4, 1, -half + 4, 1]).fill(0x5a5e66);
  g.moveTo(-half + 2, -6).lineTo(half, -6).stroke({ width: 1.5, color: team });
  g.rect(-8 * big, -16, 14 * big, 8).fill(0x7a7e86);
  g.rect(-4 * big, -24, 4, 8).fill(0x3a3a40).rect(2 * big, -22, 4, 6).fill(0x3a3a40); // funnels
  const turret = (x: number) => g.rect(x - 4, -12, 8, 4).fill(0x4a4e56).moveTo(x + 3, -11).lineTo(x + 12, -12).stroke({ width: 2, color: 0x2a2a30 });
  turret(half - 14);
  if (kind === 'battleship') turret(-half + 10);
}

function submarine(g: GraphicsContext, team: number): void {
  g.ellipse(0, -2, 24, 4).fill(0x3a3e46);
  g.rect(-4, -12, 9, 8).fill(0x4a4e56);
  g.moveTo(1, -12).lineTo(1, -18).stroke({ width: 1.5, color: 0x2a2a30 }); // periscope
  g.rect(-2, -10, 5, 2).fill(team);
  g.ellipse(0, 1, 26, 2.5).fill({ color: 0xffffff, alpha: 0.2 });
}

/** A gunman officer hero on horseback (the later heroes). */
function officer(g: GraphicsContext, team: number, coat: number, gun: Weapon): void {
  mounted(g, team, { animal: 'horse', rider: { body: coat, metal: 0xd8b040, weapon: gun } });
}

function foot(g: GraphicsContext, team: number, f: Foot): void {
  const w = f.bulky ? 8 : 6;
  legs(g, f.bulky ? 2.5 : 1.8);
  g.poly([-w, -10, w, -10, w - 1, -24, -(w - 1), -24]).fill(f.body);
  g.rect(-w, -17, w * 2, 3).fill(team); // team belt
  head(g, -28, f.metal);
  g.moveTo(4, -20).lineTo(8, -15).stroke({ width: 2.5, color: SKIN });
  weapon(g, f.weapon, 8, -14, f.metal);
  if (f.shield) {
    g.ellipse(-7, -17, 4.5, 7).fill(f.metal || WOOD);
    g.ellipse(-7, -17, 2, 3.5).fill(team);
  }
}

interface Mount {
  animal: 'horse' | 'elephant' | 'chariot';
  rider: Foot;
}

function mounted(g: GraphicsContext, team: number, m: Mount): void {
  if (m.animal === 'elephant') {
    g.moveTo(-10, -12).lineTo(-10, 0).moveTo(-3, -12).lineTo(-3, 0).moveTo(8, -12).lineTo(8, 0).moveTo(14, -12).lineTo(14, 0).stroke({
      width: 5,
      color: ELEPHANT,
    });
    g.ellipse(2, -20, 17, 11).fill(ELEPHANT);
    g.circle(19, -24, 7).fill(ELEPHANT);
    g.moveTo(24, -22).quadraticCurveTo(30, -12, 26, -4).stroke({ width: 4, color: ELEPHANT }); // trunk
    g.moveTo(22, -18).lineTo(28, -16).stroke({ width: 2, color: 0xf0ead8 }); // tusk
    g.rect(-10, -34, 20, 6).fill(team); // howdah cloth
    g.rect(-8, -40, 16, 6).fill(WOOD);
    g.circle(0, -45, 4).fill(SKIN);
    weapon(g, m.rider.weapon, 5, -40, m.rider.metal);
    return;
  }
  if (m.animal === 'chariot') {
    g.circle(-6, -6, 6).stroke({ width: 2, color: WOOD });
    g.rect(-12, -16, 14, 8).fill(WOOD);
    g.rect(-12, -16, 14, 2).fill(team);
    g.moveTo(2, -10).lineTo(12, -12).stroke({ width: 2, color: WOOD });
    g.moveTo(12, -12).lineTo(12, 0).moveTo(22, -12).lineTo(22, 0).stroke({ width: 2, color: HORSE_DARK });
    g.ellipse(17, -14, 8, 4).fill(HORSE);
    g.poly([23, -16, 29, -24, 31, -21, 26, -13]).fill(HORSE);
    g.poly([-9, -16, -3, -16, -4, -28, -8, -28]).fill(m.rider.body);
    head(g, -32, m.rider.metal);
    weapon(g, m.rider.weapon, 0, -24, m.rider.metal);
    return;
  }
  // Horse: legs, body, neck and head, then the rider.
  g.moveTo(-8, -10).lineTo(-9, 0).moveTo(-4, -10).lineTo(-3, 0).moveTo(6, -10).lineTo(7, 0).moveTo(10, -10).lineTo(11, 0).stroke({
    width: 2.5,
    color: HORSE_DARK,
  });
  g.ellipse(1, -14, 12, 6).fill(HORSE);
  g.poly([9, -17, 16, -28, 20, -25, 13, -13]).fill(HORSE);
  g.poly([16, -28, 22, -27, 22, -24, 18, -23]).fill(HORSE);
  g.moveTo(-11, -14).lineTo(-15, -6).stroke({ width: 2, color: HORSE_DARK }); // tail
  g.rect(-5, -19, 10, 4).fill(team); // saddle cloth
  g.poly([-4, -18, 4, -18, 3, -30, -3, -30]).fill(m.rider.body);
  head(g, -34, m.rider.metal);
  weapon(g, m.rider.weapon, 6, -26, m.rider.metal);
  if (m.rider.shield) g.ellipse(-5, -24, 4, 6).fill(m.rider.metal || WOOD);
}

type SiegeKind = 'ram' | 'heavy_ram' | 'catapult' | 'trebuchet' | 'stone_thrower' | 'ballista' | 'siege_tower' | 'heavy_siege_tower';

function siege(g: GraphicsContext, team: number, kind: SiegeKind): void {
  const wheels = (xs: number[]) => {
    for (const x of xs) g.circle(x, -5, 5).fill(0x3a2412).circle(x, -5, 2).fill(WOOD);
  };
  if (kind === 'ram' || kind === 'heavy_ram') {
    const big = kind === 'heavy_ram';
    g.poly([-16, -8, 16, -8, 12, big ? -30 : -26, -12, big ? -30 : -26]).fill(big ? 0x5a4a3a : HIDE); // roof
    g.rect(-14, -12, 28, 4).fill(WOOD);
    g.moveTo(-14, -16).lineTo(22, -16).stroke({ width: 5, color: WOOD }); // log
    g.poly([22, -19, 27, -16, 22, -13]).fill(big ? STEEL : IRON);
    g.rect(-12, -24, 8, 3).fill(team);
    wheels([-10, 10]);
    return;
  }
  if (kind === 'siege_tower' || kind === 'heavy_siege_tower') {
    // A tall wheeled tower with a drawbridge at the top.
    const top = kind === 'heavy_siege_tower' ? -58 : -48;
    g.poly([-12, -6, 12, -6, 9, top, -9, top]).fill(WOOD);
    for (let y = -14; y > top + 4; y -= 9) g.moveTo(-11, y).lineTo(11, y).stroke({ width: 1, color: 0x3a2412 });
    g.poly([9, top + 2, 20, top + 10, 18, top + 12, 9, top + 6]).fill(0x7a5a30); // drawbridge
    g.rect(-6, top + 4, 12, 4).fill(team);
    wheels([-8, 8]);
    return;
  }
  if (kind === 'ballista') {
    // A big crossbow on a wheeled stand.
    g.rect(-12, -10, 24, 4).fill(WOOD);
    g.moveTo(-2, -10).lineTo(0, -18).stroke({ width: 3, color: WOOD });
    g.moveTo(-14, -18).lineTo(16, -18).stroke({ width: 3, color: 0x5a3a1e });
    g.moveTo(10, -26).quadraticCurveTo(18, -18, 10, -10).stroke({ width: 2.5, color: WOOD });
    g.rect(-8, -14, 8, 3).fill(team);
    wheels([-9, 9]);
    return;
  }
  if (kind === 'catapult' || kind === 'stone_thrower') {
    if (kind === 'stone_thrower') {
      // Smaller, no wheels: a torsion arm on a sled.
      g.rect(-11, -7, 22, 5).fill(WOOD);
      g.moveTo(-2, -7).lineTo(-12, -24).stroke({ width: 2.5, color: 0x5a3a1e });
      g.circle(-13, -26, 3).fill(0x9a9a9e);
      g.rect(3, -11, 7, 3).fill(team);
      return;
    }
    g.rect(-14, -10, 28, 5).fill(WOOD);
    g.moveTo(-8, -10).lineTo(-2, -22).moveTo(4, -10).lineTo(-2, -22).stroke({ width: 3, color: WOOD });
    g.moveTo(-2, -20).lineTo(-16, -32).stroke({ width: 2.5, color: 0x5a3a1e });
    g.circle(-17, -34, 4).fill(0x9a9a9e);
    g.rect(6, -14, 8, 3).fill(team);
    wheels([-10, 10]);
    return;
  }
  // Trebuchet: a tall frame with a long arm and a counterweight.
  g.rect(-16, -8, 32, 5).fill(WOOD);
  g.moveTo(-10, -8).lineTo(0, -40).moveTo(10, -8).lineTo(0, -40).stroke({ width: 3, color: WOOD });
  g.moveTo(-22, -54).lineTo(10, -32).stroke({ width: 2.5, color: 0x5a3a1e });
  g.rect(6, -32, 9, 9).fill(0x6e6e74);
  g.moveTo(-22, -54).lineTo(-24, -40).stroke({ width: 1, color: 0x3a2412 });
  g.rect(-14, -14, 8, 3).fill(team);
  wheels([-12, 12]);
}

function robed(g: GraphicsContext, team: number, robe: number, staffTop: number, hat: number): void {
  g.poly([-7, 0, 7, 0, 4, -24, -4, -24]).fill(robe);
  g.poly([-1.5, 0, 1.5, 0, 1.5, -22, -1.5, -22]).fill(team); // stole
  head(g, -28, 0);
  if (hat) g.poly([-4, -31, 0, -40, 4, -31]).fill(hat);
  g.moveTo(9, 0).lineTo(9, -38).stroke({ width: 2, color: WOOD });
  g.circle(9, -40, 3).fill(staffTop);
}

function hero(g: GraphicsContext, team: number, metal: number, crown: number, weaponKind: Weapon): void {
  g.moveTo(-3, -12).lineTo(-6, 0).moveTo(3, -12).lineTo(6, 0).stroke({ width: 3.5, color: SKIN });
  g.poly([-12, -4, 12, -4, 8, -30, -8, -30]).fill(team); // cloak
  g.poly([-8, -12, 8, -12, 7, -28, -7, -28]).fill(metal);
  g.circle(0, -34, 5).fill(SKIN).circle(-1, -37, 4.5).fill(HAIR);
  g.poly([-5, -38, -4, -45, -1, -40, 1, -46, 2, -40, 5, -45, 5, -38]).fill(crown);
  g.moveTo(7, -24).lineTo(12, -18).stroke({ width: 3, color: SKIN });
  weapon(g, weaponKind, 12, -18, STEEL);
}


type ShipKind = 'fishing_boat' | 'transport' | 'war_raft' | 'galley' | 'frigate' | 'battleship';

/** Each ship line has steps (_2, _3 ...); later ones are bigger and use better metal, and from _4 on they carry guns. */
function shipOf(kind: string): { hull: ShipKind; step: number } | null {
  const match = /^(fishing_boat|transport|war_raft|galley|frigate|battleship)(?:_(\d+))?$/.exec(kind);
  if (!match) return null;
  return { hull: match[1] as ShipKind, step: match[2] ? Number(match[2]) : 1 };
}

/** A boat seen from the side, bow to the east, waterline at y = 0. */
function ship(g: GraphicsContext, team: number, kind: ShipKind, step = 1): void {
  const big = (kind === 'fishing_boat' ? 0.6 : kind === 'war_raft' ? 0.75 : kind === 'transport' ? 1.05 : kind === 'battleship' ? 1.15 : 1) * (1 + (step - 1) * 0.08);
  const trim = step >= 3 ? STEEL : step === 2 ? IRON : BRONZE;
  const half = 22 * big;
  const deck = -7 * big;
  // Wake on the water.
  g.ellipse(-2, 1, half + 4, 3.5).fill({ color: 0xffffff, alpha: 0.25 });
  // Hull: flat bottom, raised bow and stern.
  g.poly([-half, deck - 3, -half + 5, 1, half - 6, 1, half + 4, deck - 5, half - 2, deck, -half + 3, deck]).fill(WOOD);
  g.moveTo(-half + 4, deck + 2).lineTo(half - 3, deck + 2).stroke({ width: 1.5, color: team });
  if (kind === 'galley') {
    // Ram at the bow, just under water.
    g.poly([half - 4, -1, half + 9, -2, half - 2, 2]).fill(trim);
  }
  if (kind === 'galley' || kind === 'war_raft') {
    // Oars down to the water.
    for (let i = 0; i < 5; i++) {
      const x = -half + 8 + i * ((2 * half - 16) / 4);
      g.moveTo(x, deck + 2).lineTo(x - 4, 3).stroke({ width: 1.2, color: 0x4a3018 });
    }
  }
  // Mast and sail.
  const mastX = kind === 'battleship' ? -6 : 0;
  const mastTop = deck - (kind === 'fishing_boat' ? 18 : 26);
  g.moveTo(mastX, deck).lineTo(mastX, mastTop).stroke({ width: 2, color: 0x4a3018 });
  const sail = step >= 2 ? 0xe8e0d0 : 0xd8ccb0;
  g.poly([mastX - 8 * big, mastTop + 3, mastX + 8 * big, mastTop + 3, mastX + 9 * big, deck - 4, mastX - 9 * big, deck - 4]).fill(sail);
  g.rect(mastX - 9 * big, mastTop + 9, 18 * big, 4).fill(team);
  if (step >= 2) g.poly([mastX, mastTop, mastX + 8, mastTop + 2, mastX, mastTop + 4]).fill(team);
  switch (kind) {
    case 'fishing_boat':
      // A net hanging over the side.
      g.moveTo(half - 8, deck).lineTo(half + 4, 2).stroke({ width: 1, color: 0xc8c0a0 });
      g.moveTo(half - 2, deck).lineTo(half - 2, 2).stroke({ width: 1, color: 0xc8c0a0 });
      break;
    case 'transport':
      // Crates and a roof over the hold.
      g.rect(-half + 6, deck - 6, 8, 6).fill(0x8a6a40);
      g.rect(half - 15, deck - 6, 8, 6).fill(0x8a6a40);
      break;
    case 'war_raft':
      g.rect(-half + 5, deck - 4, 2 * half - 10, 2).fill(0x5a3a20);
      break;
    case 'galley':
      g.rect(-half + 5, deck - 3, 2 * half - 10, 2).fill(trim);
      break;
    case 'frigate':
      // Archers' rail and a second, smaller sail.
      g.rect(-half + 5, deck - 4, 2 * half - 10, 2).fill(trim);
      g.moveTo(half - 10, deck).lineTo(half - 10, deck - 16).stroke({ width: 1.5, color: 0x4a3018 });
      g.poly([half - 15, deck - 14, half - 5, deck - 14, half - 4, deck - 4, half - 16, deck - 4]).fill(0xd8ccb0);
      break;
    case 'battleship':
      // Throwing arm on the foredeck.
      g.rect(6, deck - 5, 10, 5).fill(0x5a3a20);
      g.moveTo(8, deck - 4).lineTo(17, deck - 17).stroke({ width: 2.5, color: WOOD });
      g.circle(17, deck - 18, 3).fill(0x8a8478);
      break;
  }
}

/** Draws a later unit. Returns false for kinds it doesn't know. */
export function drawLaterFigure(g: GraphicsContext, kind: string, team: number): boolean {
  switch (kind) {
    // Stone era additions
    case 'slinger':
      foot(g, team, { body: HIDE, metal: 0, weapon: 'sling' });
      return true;
    case 'brute':
      foot(g, team, { body: 0x5e4a3a, metal: 0, weapon: 'club', bulky: true });
      return true;
    case 'war_dog':
      g.moveTo(-6, -6).lineTo(-7, 0).moveTo(-2, -6).lineTo(-2, 0).moveTo(4, -6).lineTo(5, 0).moveTo(7, -6).lineTo(8, 0).stroke({
        width: 2,
        color: 0x4a3828,
      });
      g.ellipse(0, -9, 9, 4).fill(0x6a5038);
      g.poly([7, -11, 13, -15, 15, -11, 9, -8]).fill(0x6a5038);
      g.poly([10, -14, 11, -18, 12, -14]).fill(0x4a3828); // ear
      g.moveTo(-9, -10).lineTo(-13, -14).stroke({ width: 1.5, color: 0x4a3828 });
      g.rect(5, -12, 3, 3).fill(team); // collar
      return true;
    // Copper
    case 'mace_fighter':
      foot(g, team, { body: HIDE, metal: COPPER, weapon: 'mace' });
      return true;
    case 'bowman':
      foot(g, team, { body: 0x7a5a3a, metal: 0, weapon: 'bow' });
      return true;
    case 'horseman':
      mounted(g, team, { animal: 'horse', rider: { body: HIDE, metal: COPPER, weapon: 'mace' } });
      return true;
    case 'priest':
      robed(g, team, 0xe8e0d0, 0xffe080, 0);
      return true;
    // Bronze
    case 'phalanx':
      foot(g, team, { body: BRONZE, metal: BRONZE, weapon: 'spear', shield: true });
      return true;
    case 'short_sword':
      foot(g, team, { body: BRONZE, metal: BRONZE, weapon: 'sword', shield: true });
      return true;
    case 'javelin_thrower':
      foot(g, team, { body: 0x8a6a48, metal: BRONZE, weapon: 'javelin' });
      return true;
    case 'lancer':
      mounted(g, team, { animal: 'horse', rider: { body: BRONZE, metal: BRONZE, weapon: 'spear', shield: true } });
      return true;
    case 'chariot_archer':
      mounted(g, team, { animal: 'chariot', rider: { body: 0x7a5a3a, metal: BRONZE, weapon: 'bow' } });
      return true;
    case 'war_elephant':
      mounted(g, team, { animal: 'elephant', rider: { body: HIDE, metal: BRONZE, weapon: 'spear' } });
      return true;
    case 'ram':
    case 'heavy_ram':
    case 'catapult':
    case 'trebuchet':
    case 'stone_thrower':
    case 'ballista':
    case 'siege_tower':
    case 'heavy_siege_tower':
      siege(g, team, kind);
      return true;
    case 'elephant_archer':
      mounted(g, team, { animal: 'elephant', rider: { body: 0x7a5a3a, metal: BRONZE, weapon: 'bow' } });
      return true;
    case 'marshal':
      hero(g, team, IRON, 0xc0c0c8, 'long_sword');
      return true;
    case 'general':
      hero(g, team, BRONZE, BRONZE, 'sword');
      return true;
    // Dark
    case 'barbarian':
      foot(g, team, { body: 0x4a3a2a, metal: IRON, weapon: 'axe', bulky: true });
      return true;
    case 'persian_cavalry':
      mounted(g, team, { animal: 'horse', rider: { body: 0x8a3a3a, metal: IRON, weapon: 'sword', shield: true } });
      return true;
    case 'raider':
      foot(g, team, { body: 0x6a5a4a, metal: IRON, weapon: 'axe', shield: true });
      return true;
    case 'pilum_thrower':
      foot(g, team, { body: 0x9a3a2a, metal: IRON, weapon: 'javelin', shield: true });
      return true;
    case 'composite_bow':
      foot(g, team, { body: 0x6a5a3a, metal: IRON, weapon: 'bow' });
      return true;
    case 'crossbowman':
      foot(g, team, { body: 0x5a5a62, metal: IRON, weapon: 'crossbow' });
      return true;
    case 'cataphract':
      mounted(g, team, { animal: 'horse', rider: { body: IRON, metal: IRON, weapon: 'spear', shield: true } });
      return true;
    case 'prophet':
      robed(g, team, 0x3a2a4a, 0x9ad04a, 0x3a2a4a);
      return true;
    // Middle
    case 'pikeman':
      foot(g, team, { body: STEEL, metal: STEEL, weapon: 'pike' });
      return true;
    case 'long_sword':
      foot(g, team, { body: STEEL, metal: STEEL, weapon: 'long_sword', shield: true });
      return true;
    case 'long_bow':
      foot(g, team, { body: 0x4a6a3a, metal: 0, weapon: 'long_bow' });
      return true;
    case 'knight':
      mounted(g, team, { animal: 'horse', rider: { body: STEEL, metal: STEEL, weapon: 'long_sword', shield: true } });
      return true;
    case 'cavalry_archer':
      mounted(g, team, { animal: 'horse', rider: { body: 0x6a5a3a, metal: IRON, weapon: 'bow' } });
      return true;
    case 'king':
      hero(g, team, STEEL, 0xd8b040, 'long_sword');
      return true;
    // Renaissance
    case 'arquebus':
      gunman(g, team, 0x7a4a2a, 0x8a8f98, 'musket', true);
      return true;
    case 'royal_cuirassier':
      mounted(g, team, { animal: 'horse', rider: { body: STEEL, metal: STEEL, weapon: 'sword' } });
      return true;
    case 'carabineer':
      mounted(g, team, { animal: 'horse', rider: { body: 0x3a4a6a, metal: 0, weapon: 'rifle' } });
      return true;
    case 'basilisk':
    case 'serpentine':
      cannon(g, team, kind === 'basilisk' ? BRONZE : 0x5a5a62, 26, 6);
      return true;
    case 'culverin':
    case 'bronze_cannon':
      cannon(g, team, kind === 'culverin' ? 0x5a5a62 : BRONZE, 22, 5);
      return true;
    // Imperial
    case 'halberdier':
      foot(g, team, { body: STEEL, metal: STEEL, weapon: 'halberd' });
      return true;
    case 'musketeer':
      gunman(g, team, 0x3a4a7a, 0x1a1a1a, 'musket');
      return true;
    case 'hand_cannoneer':
      gunman(g, team, 0x6a4a3a, 0x3a3a3a, 'hand_cannon');
      return true;
    case 'elite_guard':
      gunman(g, team, 0x9a2a2a, 0x1a1a1a, 'musket');
      return true;
    case 'sharpshooter':
      gunman(g, team, 0x3a5a3a, 0x2a3a2a, 'rifle');
      return true;
    case 'bombard':
    case 'artillery':
      cannon(g, team, kind === 'bombard' ? 0x4a4a50 : 0x5a5e48, 30, 7);
      return true;
    case 'conqueror':
      officer(g, team, 0x7a1a1a, 'sword');
      return true;
    case 'grand_marshal':
      officer(g, team, 0x2a3a6a, 'sword');
      return true;
    // Industrial
    case 'grenadier':
      gunman(g, team, 0x8a2a2a, 0x1a1a1a, 'musket');
      return true;
    case 'partisan':
      gunman(g, team, 0x5a4a3a, 0x3a2a1a, 'rifle');
      return true;
    case 'imperial_cuirassier':
      mounted(g, team, { animal: 'horse', rider: { body: STEEL, metal: 0xd8b040, weapon: 'long_sword' } });
      return true;
    case 'dragoon':
      mounted(g, team, { animal: 'horse', rider: { body: 0x2a5a3a, metal: STEEL, weapon: 'rifle' } });
      return true;
    case 'howitzer':
      cannon(g, team, 0x5a5e48, 20, 8, true);
      return true;
    // World War I
    case 'doughboy':
      gunman(g, team, 0x6a6a44, 0x5a5e48, 'rifle', true);
      return true;
    case 'trench_mortar':
      gunman(g, team, 0x6a6a44, 0x5a5e48, 'tube', true);
      return true;
    case 'grenade_launcher':
      gunman(g, team, 0x5a5a40, 0x5a5e48, 'tube', true);
      return true;
    case 'machine_gun':
      gunman(g, team, 0x6a6a44, 0x5a5e48, 'machine_gun', true);
      return true;
    case 'sniper':
      gunman(g, team, 0x4a5a3a, 0x3a4a2a, 'rifle');
      return true;
    case 'light_tank':
    case 'heavy_tank':
      tank(g, team, kind === 'heavy_tank');
      return true;
    case 'at_gun':
      cannon(g, team, 0x4a4e3a, 18, 4);
      return true;
    case 'flak_halftrack':
      halftrack(g, team);
      return true;
    case 'fighter':
    case 'fighter_bomber':
    case 'bomber':
      plane(g, team, kind);
      return true;
    case 'war_hero':
      officer(g, team, 0x6a6a44, 'rifle');
      return true;
    case 'field_general':
      officer(g, team, 0x4a4a3a, 'sword');
      return true;
    case 'submarine':
      submarine(g, team);
      return true;
    case 'aa_cruiser':
      laterShip(g, team, 'frigate', 7);
      g.moveTo(4, -16).lineTo(10, -28).moveTo(8, -16).lineTo(14, -28).stroke({ width: 1.5, color: 0x2a2a30 });
      return true;
    default: {
      const boat = shipOf(kind);
      if (!boat) return false;
      if (boat.step >= 4 && boat.hull !== 'fishing_boat' && boat.hull !== 'transport' && boat.hull !== 'war_raft') {
        laterShip(g, team, boat.hull, boat.step);
        return true;
      }
      ship(g, team, boat.hull, boat.step);
      return true;
    }
  }
}
