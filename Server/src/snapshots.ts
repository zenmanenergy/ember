// Builds each player's snapshot: only what that player can see, and only
// what changed since the last snapshot sent to them. Websockets deliver
// messages in order and never drop them, so "changed since last sent" is
// enough without acknowledgements.
//
// The state of each unit is the same for every player, so UnitStates works
// it out once per tick and each player's tracker only compares version
// numbers (doing it per player was the costliest part of an 8 player tick).

import {
  POSITION_SCALE,
  PROJECTILE_KINDS,
  RESOURCE_NODES,
  RESOURCE_TYPES,
  UNIT_CARRY_SHIFT,
  EFFECT_KINDS,
  TICK_RATE,
  UNIT_FLAG_BUFFED,
  UNIT_FLAG_PLAGUED,
  UNIT_FLAG_FLYING,
  UNIT_FLAG_PARKED,
  UNIT_FLAG_SHIELDED,
  UNIT_FLAG_CARCASS,
  UNIT_FLAG_FIGHTING,
  UNIT_FLAG_MOVING,
  UNIT_FLAG_WORKING,
  ERAS,
  buildingHealth,
  queueItemTime,
  buildingType,
  canSee,
  canSeeArea,
  canSeeUnit,
  fuelPercent,
  playerById,
  unitType,
} from '@ember/shared';
import type {
  Building,
  BuildingSnapshot,
  PathSnapshot,
  PlayerStats,
  ServerMessage,
  UnitSnapshot,
  World,
} from '@ember/shared';

type Snapshot = Extract<ServerMessage, { t: 'snapshot' }>;

interface UnitState {
  state: UnitSnapshot;
  key: string;
  /** Goes up whenever the state changes. */
  version: number;
}

/** Every unit's snapshot state for the current tick. Call refresh once per tick, before the trackers build. */
export class UnitStates {
  readonly units = new Map<number, UnitState>();
  private nextVersion = 1;

  refresh(world: World): void {
    for (const unit of world.units.values()) {
      let flags = 0;
      if (unit.order) flags |= UNIT_FLAG_MOVING;
      if (unit.task?.phase === 'work') flags |= UNIT_FLAG_WORKING;
      if (unit.carryType && unit.carry > 0) flags |= (RESOURCE_TYPES.indexOf(unit.carryType) + 1) << UNIT_CARRY_SHIFT;
      if (unit.carcass) flags |= UNIT_FLAG_CARCASS;
      if (unit.attackTargetId !== 0 && !unit.order) flags |= UNIT_FLAG_FIGHTING;
      if (world.tick < unit.buffUntil) flags |= UNIT_FLAG_BUFFED;
      if (world.tick < unit.armorUntil) flags |= UNIT_FLAG_SHIELDED;
      if (world.tick < unit.plagueUntil) flags |= UNIT_FLAG_PLAGUED;
      if (unit.air) {
        if (unit.air.mode === 'parked') flags |= UNIT_FLAG_PARKED;
        else flags |= UNIT_FLAG_FLYING | UNIT_FLAG_MOVING;
      }
      const state: UnitSnapshot = [
        unit.id,
        unit.owner,
        unit.kind,
        Math.round(unit.x * POSITION_SCALE),
        Math.round(unit.y * POSITION_SCALE),
        unit.dir,
        flags,
        // A transport's carried amount is how many units are on board.
        // A plane's is its fuel left, in percent.
        unit.air ? fuelPercent(unit) : unit.cargo.length > 0 ? unit.cargo.length : Math.floor(unit.carcass ? unit.food : unit.carry),
        Math.ceil(unit.hp),
        // A plane's is the seconds left until it is rearmed.
        Math.ceil((unit.air ? unit.air.rearm : unit.abilityCooldown) / TICK_RATE),
      ];
      const key = state.join(',');
      const entry = this.units.get(unit.id);
      if (!entry) this.units.set(unit.id, { state, key, version: this.nextVersion++ });
      else if (entry.key !== key) {
        entry.state = state;
        entry.key = key;
        entry.version = this.nextVersion++;
      }
    }
    for (const id of this.units.keys()) if (!world.units.has(id)) this.units.delete(id);
  }
}

interface SentBuilding {
  key: string;
  x: number;
  y: number;
  size: number;
  /** What was sent, so a returning player can be told about it again. */
  state: BuildingSnapshot;
}

export class SnapshotTracker {
  /** Unit id to the version of its state last sent. */
  private readonly sentUnits = new Map<number, number>();
  private readonly sentPathVersions = new Map<number, number>();
  private readonly sentBuildings = new Map<number, SentBuilding>();
  /** Last amount sent per map object (starts at the full amount the client assumes). */
  private sentNodes: Int32Array;
  private sentStats = '';
  /** Enemy buildings to send again although they're out of sight (after reset). */
  private readonly resend = new Set<number>();

  constructor(
    private readonly playerId: number,
    private readonly world: World,
  ) {
    this.sentNodes = this.fullNodes();
  }

  /** The amounts a client assumes before it's told anything: every map object full. */
  private fullNodes(): Int32Array {
    return Int32Array.from(this.world.map.objects, (object) => Math.ceil(RESOURCE_NODES[object.kind]?.amount ?? 0));
  }

  /**
   * Forget what was sent, for a player who reconnected with a fresh client.
   * Enemy buildings they had seen are sent again (as last seen), so their map
   * keeps what they had scouted.
   */
  reset(world: World): void {
    this.sentUnits.clear();
    this.sentPathVersions.clear();
    this.sentStats = '';
    this.sentNodes = this.fullNodes();
    for (const [id, sent] of this.sentBuildings) {
      sent.key = '';
      this.resend.add(id);
    }
    void world;
  }

  build(world: World, states: UnitStates): Snapshot {
    const snapshot: Snapshot = {
      t: 'snapshot',
      tick: world.tick,
      units: [],
      removed: [],
      paths: [],
      buildings: [],
      removedBuildings: [],
      nodes: [],
      shots: [],
      deaths: [],
      effects: [],
    };
    for (const effect of world.events.effects) {
      if (!canSee(world, this.playerId, effect.x, effect.y)) continue;
      snapshot.effects.push([
        EFFECT_KINDS.indexOf(effect.kind),
        Math.round(effect.x * POSITION_SCALE),
        Math.round(effect.y * POSITION_SCALE),
      ]);
    }
    // Before addUnits forgets them: deaths you saw (you had been sent the unit).
    for (const id of world.events.deaths) {
      if (this.sentUnits.has(id)) snapshot.deaths.push(id);
    }
    for (const shot of world.events.shots) {
      const target = world.units.get(shot.targetId) ?? world.buildings.get(shot.targetId);
      const seen =
        canSee(world, this.playerId, shot.x, shot.y) ||
        (target !== undefined && canSee(world, this.playerId, target.x, target.y));
      if (seen) {
        snapshot.shots.push([
          Math.round(shot.x * POSITION_SCALE),
          Math.round(shot.y * POSITION_SCALE),
          shot.targetId,
          shot.ticks,
          Math.max(0, PROJECTILE_KINDS.indexOf(shot.projectile)),
        ]);
      }
    }
    this.addUnits(world, states, snapshot);
    this.addBuildings(world, snapshot);
    this.addNodes(world, snapshot);

    const player = playerById(world, this.playerId);
    if (player) {
      const stats: PlayerStats = [
        Math.floor(player.resources.food),
        Math.floor(player.resources.wood),
        Math.floor(player.resources.stone),
        Math.floor(player.resources.gold),
        Math.floor(player.resources.iron),
        player.population,
        player.populationCap,
      ];
      const key = stats.join(',');
      if (key !== this.sentStats) {
        this.sentStats = key;
        snapshot.me = stats;
      }
    }
    return snapshot;
  }

  private addUnits(world: World, states: UnitStates, snapshot: Snapshot): void {
    const current = new Set<number>();
    const visible = world.visibility.get(this.playerId);
    const size = world.map.size;
    for (const unit of world.units.values()) {
      const own = unit.owner === this.playerId;
      if (!own && visible?.[Math.floor(unit.y) * size + Math.floor(unit.x)] !== 1) continue;
      if (!own && !canSeeUnit(world, this.playerId, unit)) continue;
      current.add(unit.id);

      const entry = states.units.get(unit.id);
      if (entry && this.sentUnits.get(unit.id) !== entry.version) {
        snapshot.units.push(entry.state);
        this.sentUnits.set(unit.id, entry.version);
      }

      if (own && this.sentPathVersions.get(unit.id) !== unit.pathVersion) {
        this.sentPathVersions.set(unit.id, unit.pathVersion);
        const path: PathSnapshot = [unit.id];
        if (unit.path) {
          for (let i = unit.pathIndex * 2; i < unit.path.length; i++) {
            path.push(Math.round((unit.path[i] as number) * POSITION_SCALE));
          }
        }
        snapshot.paths.push(path);
      }
    }

    for (const id of this.sentUnits.keys()) {
      if (!current.has(id)) snapshot.removed.push(id);
    }
    for (const id of snapshot.removed) {
      this.sentUnits.delete(id);
      this.sentPathVersions.delete(id);
    }
  }

  private addBuildings(world: World, snapshot: Snapshot): void {
    for (const id of this.resend) {
      const sent = this.sentBuildings.get(id);
      if (sent && !canSeeArea(world, this.playerId, sent.x, sent.y, sent.size)) {
        snapshot.buildings.push(sent.state);
        sent.key = JSON.stringify(sent.state);
      }
    }
    this.resend.clear();
    for (const building of world.buildings.values()) {
      const own = building.owner === this.playerId;
      if (!own && !canSeeArea(world, this.playerId, building.x, building.y, building.size)) continue;
      const state = this.describe(world, building, own);
      const key = JSON.stringify(state);
      if (this.sentBuildings.get(building.id)?.key !== key) {
        snapshot.buildings.push(state);
        this.sentBuildings.set(building.id, { key, x: building.x, y: building.y, size: building.size, state });
      }
    }
    // A building you knew about is only removed from your map once you see the spot again.
    for (const [id, sent] of this.sentBuildings) {
      if (world.buildings.has(id)) continue;
      if (canSeeArea(world, this.playerId, sent.x, sent.y, sent.size)) {
        snapshot.removedBuildings.push(id);
        this.sentBuildings.delete(id);
      }
    }
  }

  private describe(world: World, building: Building, own: boolean): BuildingSnapshot {
    const type = buildingType(building.kind);
    const state: BuildingSnapshot = {
      id: building.id,
      owner: building.owner,
      kind: building.kind,
      x: building.x,
      y: building.y,
      built: building.complete ? 1000 : Math.floor((building.progress / type.buildTime) * 1000),
      hp: Math.ceil(buildingHealth(building)),
      maxHp: Math.ceil(building.maxHp),
    };
    if (own) {
      if (building.queue.length > 0) {
        state.queue = [...building.queue];
        const first = building.queue[0] as number;
        state.train = Math.floor((building.trainProgress / queueItemTime(first)) * 1000);
      }
      if (building.rally) state.rally = [round2(building.rally.x), round2(building.rally.y)];
      if (building.advance >= 0) state.advance = Math.floor((building.advance / advanceTimeFor(world, building.owner)) * 1000);
    }
    return state;
  }

  private addNodes(world: World, snapshot: Snapshot): void {
    const objects = world.map.objects;
    const visible = world.visibility.get(this.playerId);
    if (!visible) return;
    const size = world.map.size;
    for (let i = 0; i < objects.length; i++) {
      const amount = Math.ceil(world.nodeAmounts[i] as number);
      if (amount === this.sentNodes[i]) continue;
      const object = objects[i];
      if (!object || visible[object.y * size + object.x] !== 1) continue;
      this.sentNodes[i] = amount;
      snapshot.nodes.push([i + 1, amount]);
    }
  }
}

function advanceTimeFor(world: World, owner: number): number {
  const player = playerById(world, owner);
  return ERAS.find((era) => era.number === (player?.era ?? 0) + 1)?.advanceTime ?? 1;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
