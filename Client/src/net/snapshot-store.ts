// Keeps recent server snapshots and answers "where is each unit right now?"
// by interpolating between them.
//
// The server sends 20 snapshots per second. Drawing units exactly where the
// newest snapshot says would make them jump 20 times a second, so the client
// draws the world a little in the past (INTERPOLATION_DELAY_TICKS behind the
// newest tick it expects) and blends between the two snapshots around that
// moment. That hides small network hiccups too.

import {
  POSITION_SCALE,
  RESOURCE_TYPES,
  TICK_MS,
  EFFECT_KINDS,
  UNIT_CARRY_MASK,
  UNIT_CARRY_SHIFT,
  UNIT_FLAG_BUFFED,
  UNIT_FLAG_PLAGUED,
  UNIT_FLAG_FLYING,
  UNIT_FLAG_PARKED,
  UNIT_FLAG_SHIELDED,
  UNIT_FLAG_CARCASS,
  UNIT_FLAG_FIGHTING,
  UNIT_FLAG_MOVING,
  UNIT_FLAG_WORKING,
  PROJECTILE_KINDS,
} from '@ember/shared';
import type { BuildingSnapshot, Direction, PlayerStats, ProjectileKind, ResourceType, ServerMessage, ShotSnapshot } from '@ember/shared';

type Snapshot = Extract<ServerMessage, { t: 'snapshot' }>;

/** How far behind the newest server tick the client draws (2 ticks = 100 ms). */
const INTERPOLATION_DELAY_TICKS = 2;
/** If the clock is off by more than this many ticks, jump instead of drifting. */
const CLOCK_SNAP_TICKS = 6;
/** How much of the clock error is corrected per snapshot. */
const CLOCK_CORRECTION = 0.1;

interface Sample {
  tick: number;
  x: number;
  y: number;
  dir: Direction;
  moving: boolean;
  working: boolean;
  carryType: ResourceType | null;
  carry: number;
  hp: number;
  carcass: boolean;
  fighting: boolean;
  buffed: boolean;
  shielded: boolean;
  plagued: boolean;
  flying: boolean;
  parked: boolean;
  abilityCooldown: number;
}

/** Something to show once (lightning, war cry, heal, era celebration), timed on the delayed clock. */
export interface Effect {
  kind: (typeof EFFECT_KINDS)[number];
  x: number;
  y: number;
  tick: number;
}

/** A unit that was killed: drawn as a fading body for a few seconds. */
export interface Death {
  owner: number;
  kind: number;
  x: number;
  y: number;
  dir: Direction;
  /** Tick it died at. */
  tick: number;
}

/** A thrown rock, timed in ticks so it lines up with the (delayed) units. */
export interface Shot {
  x: number;
  y: number;
  targetId: number;
  startTick: number;
  ticks: number;
  projectile: ProjectileKind;
}

export interface UnitView {
  id: number;
  owner: number;
  kind: number;
  x: number;
  y: number;
  dir: Direction;
  moving: boolean;
  working: boolean;
  carryType: ResourceType | null;
  /** Carried amount, or the food left on a carcass. */
  carry: number;
  hp: number;
  carcass: boolean;
  fighting: boolean;
  /** War cry bonus active. */
  buffed: boolean;
  /** Shield wall (extra armor) active. */
  shielded: boolean;
  /** Sick with a prophet's plague. */
  plagued: boolean;
  /** A plane in the air. */
  flying: boolean;
  /** A plane parked at its Airport. */
  parked: boolean;
  /** Seconds until the unit's ability is ready (0 = ready). */
  abilityCooldown: number;
}

interface TrackedUnit {
  id: number;
  owner: number;
  kind: number;
  samples: Sample[];
  /** Tick at which the unit left view, or null while visible. */
  removedAt: number | null;
  /** Remaining waypoints [x0, y0, x1, y1, ...] for your own units. */
  path: number[];
}

export class SnapshotStore {
  /** Newest tick received. */
  latestTick = -1;
  /** Client's estimate of the server's current tick (fractional). */
  private clock = 0;
  private readonly units = new Map<number, TrackedUnit>();
  private readonly views = new Map<number, UnitView>();
  /** Views of units dropped during the last sample(), kept so a death can still be drawn where it happened. */
  private readonly lastViews = new Map<number, UnitView>();
  /** Buildings you own or have seen (enemy ones stay until you see they're gone). */
  readonly buildings = new Map<number, BuildingSnapshot>();
  /** Changes whenever a building is added, changed or removed. */
  buildingsVersion = 0;
  /** Resource nodes whose amount you've seen change: node id to amount (0 = used up). */
  readonly nodeAmounts = new Map<number, number>();
  /** Node ids reported used up since the last call to takeDepletedNodes. */
  private depleted: number[] = [];
  stats: PlayerStats | null = null;
  /** Units killed and shots thrown that haven't been handed to the renderer yet. */
  private deaths: Array<{ id: number; tick: number }> = [];
  private shots: Shot[] = [];
  private effects: Effect[] = [];

  get unitCount(): number {
    return this.units.size;
  }

  /** The tick being drawn: slightly in the past. */
  get renderTick(): number {
    return this.clock - INTERPOLATION_DELAY_TICKS;
  }

  apply(snapshot: Snapshot): void {
    const tick = snapshot.tick;
    if (this.latestTick < 0) this.clock = tick;
    this.latestTick = Math.max(this.latestTick, tick);

    const error = tick - this.clock;
    if (Math.abs(error) > CLOCK_SNAP_TICKS) this.clock = tick;
    else this.clock += error * CLOCK_CORRECTION;

    for (const [id, owner, kind, sx, sy, dir, flags, carry, hp, cooldown] of snapshot.units) {
      const carryIndex = (flags >> UNIT_CARRY_SHIFT) & UNIT_CARRY_MASK;
      const sample: Sample = {
        tick,
        x: sx / POSITION_SCALE,
        y: sy / POSITION_SCALE,
        dir: dir as Direction,
        moving: (flags & UNIT_FLAG_MOVING) !== 0,
        working: (flags & UNIT_FLAG_WORKING) !== 0,
        carryType: carryIndex > 0 ? (RESOURCE_TYPES[carryIndex - 1] ?? null) : null,
        carry,
        hp,
        carcass: (flags & UNIT_FLAG_CARCASS) !== 0,
        fighting: (flags & UNIT_FLAG_FIGHTING) !== 0,
        buffed: (flags & UNIT_FLAG_BUFFED) !== 0,
        shielded: (flags & UNIT_FLAG_SHIELDED) !== 0,
        plagued: (flags & UNIT_FLAG_PLAGUED) !== 0,
        flying: (flags & UNIT_FLAG_FLYING) !== 0,
        parked: (flags & UNIT_FLAG_PARKED) !== 0,
        abilityCooldown: cooldown,
      };
      let unit = this.units.get(id);
      if (!unit || unit.removedAt !== null) {
        // New, or back in view: start fresh so it doesn't slide in from where it was last seen.
        unit = { id, owner, kind, samples: [], removedAt: null, path: unit?.path ?? [] };
        this.units.set(id, unit);
      }
      // Converted by a priest, or upgraded by a new era.
      unit.owner = owner;
      unit.kind = kind;
      const last = unit.samples[unit.samples.length - 1];
      if (last && tick - last.tick > 1) {
        // The server only sends units that changed, so a gap means it stood
        // still until the tick before this one. Without this sample it would
        // start drifting toward the new position too early.
        unit.samples.push({ ...last, tick: tick - 1 });
      }
      unit.samples.push(sample);
    }

    for (const id of snapshot.removed) {
      const unit = this.units.get(id);
      if (unit) unit.removedAt = tick;
    }

    for (const [id, ...points] of snapshot.paths) {
      const unit = this.units.get(id as number);
      if (unit) unit.path = points.map((value) => value / POSITION_SCALE);
    }

    for (const building of snapshot.buildings) this.buildings.set(building.id, building);
    for (const id of snapshot.removedBuildings) this.buildings.delete(id);
    if (snapshot.buildings.length > 0 || snapshot.removedBuildings.length > 0) this.buildingsVersion++;

    for (const [id, amount] of snapshot.nodes) {
      this.nodeAmounts.set(id, amount);
      if (amount <= 0) this.depleted.push(id);
    }
    if (snapshot.me) this.stats = snapshot.me;

    for (const id of snapshot.deaths) this.deaths.push({ id, tick });
    for (const shot of snapshot.shots) this.shots.push(toShot(shot, tick));
    for (const [kind, x, y] of snapshot.effects) {
      const name = EFFECT_KINDS[kind];
      if (name) this.effects.push({ kind: name, x: x / POSITION_SCALE, y: y / POSITION_SCALE, tick });
    }
  }

  /**
   * Units whose death the render tick has reached (each reported once), with
   * where they were last drawn. Call after sample().
   */
  takeDeaths(): Death[] {
    const due: Death[] = [];
    const renderTick = this.renderTick;
    this.deaths = this.deaths.filter((death) => {
      if (death.tick > renderTick) return true;
      const view = this.views.get(death.id) ?? this.lastViews.get(death.id);
      if (view) due.push({ owner: view.owner, kind: view.kind, x: view.x, y: view.y, dir: view.dir, tick: death.tick });
      return false;
    });
    this.lastViews.clear();
    return due;
  }

  /** Effects whose moment the render tick has reached (each returned once). */
  takeEffects(): Effect[] {
    const renderTick = this.renderTick;
    const due = this.effects.filter((effect) => effect.tick <= renderTick);
    if (due.length > 0) this.effects = this.effects.filter((effect) => effect.tick > renderTick);
    return due;
  }

  /** Shots thrown since the last call. */
  takeShots(): Shot[] {
    const list = this.shots;
    this.shots = [];
    return list;
  }

  /** Where a unit is drawn right now (after sample()), for aiming shots. */
  viewOf(id: number): UnitView | undefined {
    return this.views.get(id);
  }

  /** Nodes newly seen used up (each reported once). */
  takeDepletedNodes(): number[] {
    const list = this.depleted;
    this.depleted = [];
    return list;
  }

  /** Advances the clock; call once per frame. */
  advance(deltaMs: number): void {
    if (this.latestTick < 0) return;
    this.clock += deltaMs / TICK_MS;
    // Never run ahead of the data by more than a tick.
    this.clock = Math.min(this.clock, this.latestTick + 1);
  }

  /**
   * Interpolated state of every unit at the render tick. The returned objects
   * are reused between frames; copy anything you need to keep.
   */
  sample(): Map<number, UnitView> {
    const renderTick = this.renderTick;

    for (const [id, unit] of this.units) {
      if (unit.removedAt !== null && renderTick >= unit.removedAt) {
        const view = this.views.get(id);
        if (view) this.lastViews.set(id, view);
        this.units.delete(id);
        this.views.delete(id);
        continue;
      }
      const samples = unit.samples;
      // Drop old samples, keeping one at or before the render tick to blend from.
      let drop = 0;
      while (drop + 1 < samples.length && (samples[drop + 1] as Sample).tick <= renderTick) drop++;
      if (drop > 0) samples.splice(0, drop);

      const a = samples[0] as Sample;
      const b = samples[1];
      let x = a.x;
      let y = a.y;
      let dir = a.dir;
      let moving = a.moving;
      let latest = a;
      if (b && renderTick > a.tick) {
        const t = Math.min(1, (renderTick - a.tick) / (b.tick - a.tick));
        x = a.x + (b.x - a.x) * t;
        y = a.y + (b.y - a.y) * t;
        dir = t < 0.5 ? a.dir : b.dir;
        moving = a.moving || b.moving;
        if (t >= 0.5) latest = b;
      }

      let view = this.views.get(id);
      if (!view) {
        view = {
          id,
          owner: unit.owner,
          kind: unit.kind,
          x,
          y,
          dir,
          moving,
          working: false,
          carryType: null,
          carry: 0,
          hp: latest.hp,
          carcass: false,
          fighting: false,
          buffed: false,
          shielded: false,
          plagued: false,
          flying: false,
          parked: false,
          abilityCooldown: 0,
        };
        this.views.set(id, view);
      }
      view.owner = unit.owner;
      view.kind = unit.kind;
      view.x = x;
      view.y = y;
      view.dir = dir;
      view.moving = moving;
      view.working = latest.working;
      view.carryType = latest.carryType;
      view.carry = latest.carry;
      view.hp = latest.hp;
      view.carcass = latest.carcass;
      view.fighting = latest.fighting;
      view.buffed = latest.buffed;
      view.shielded = latest.shielded;
      view.plagued = latest.plagued;
      view.flying = latest.flying;
      view.parked = latest.parked;
      view.abilityCooldown = latest.abilityCooldown;

      // Trim waypoints the unit has already reached (only used for the F2 path view).
      const path = unit.path;
      if (!moving && path.length > 0 && !b) unit.path = [];
      while (path.length >= 4 && Math.hypot((path[0] as number) - x, (path[1] as number) - y) < 0.35) {
        path.splice(0, 2);
      }
    }
    return this.views;
  }

  /** Remaining waypoints of one of your units. */
  pathOf(id: number): number[] {
    return this.units.get(id)?.path ?? [];
  }
}

function toShot([x, y, targetId, ticks, kind]: ShotSnapshot, tick: number): Shot {
  return { x: x / POSITION_SCALE, y: y / POSITION_SCALE, targetId, startTick: tick, ticks, projectile: PROJECTILE_KINDS[kind] ?? 'rock' };
}
