// Compact binary form of the snapshot message.
//
// Snapshots are most of the traffic: 20 per second, each listing every unit
// that moved. As JSON a moving unit costs about 45 bytes per snapshot, which
// came to around 200 KB/s per player in a full 8 player battle. Here a unit
// is written as the change from the last version of it this connection got,
// so a unit that only moved costs about 4 bytes.
//
// The encoder (server) and decoder (client) each remember the last state of
// every unit they passed through. That only works because a websocket
// delivers every message, in order; each new connection starts both sides
// from empty. Everything else (lobby messages and so on) stays JSON.
//
// Numbers are varints: 7 bits per byte, the high bit set when more follow.
// Signed numbers are zigzag encoded first (0, -1, 1, -2 ... becomes 0, 1, 2, 3 ...).

import type { BuildingSnapshot, ServerMessage, UnitSnapshot } from './messages';

type Snapshot = Extract<ServerMessage, { t: 'snapshot' }>;

/** First byte of a binary message. */
const SNAPSHOT_TAG = 1;
/** Fields of UnitSnapshot after the id. */
const UNIT_FIELDS = 9;

const BUILDING_QUEUE = 1;
const BUILDING_TRAIN = 2;
const BUILDING_RALLY = 4;
const BUILDING_ADVANCE = 8;

class Writer {
  private bytes = new Uint8Array(4096);
  private length = 0;

  private room(extra: number): void {
    if (this.length + extra <= this.bytes.length) return;
    const bigger = new Uint8Array(Math.max(this.bytes.length * 2, this.length + extra));
    bigger.set(this.bytes.subarray(0, this.length));
    this.bytes = bigger;
  }

  byte(value: number): void {
    this.room(1);
    this.bytes[this.length++] = value;
  }

  /** Unsigned whole number. */
  uint(value: number): void {
    this.room(10);
    let v = Math.max(0, Math.floor(value));
    while (v >= 0x80) {
      this.bytes[this.length++] = (v % 0x80) | 0x80;
      v = Math.floor(v / 0x80);
    }
    this.bytes[this.length++] = v;
  }

  /** Signed whole number. */
  int(value: number): void {
    const v = Math.round(value);
    this.uint(v >= 0 ? v * 2 : -v * 2 - 1);
  }

  /** A list of ids, sorted and written as gaps (small numbers, so mostly one byte each). */
  ids(list: number[]): void {
    const sorted = [...list].sort((a, b) => a - b);
    this.uint(sorted.length);
    let previous = 0;
    for (const id of sorted) {
      this.uint(id - previous);
      previous = id;
    }
  }

  finish(): Uint8Array {
    return this.bytes.slice(0, this.length);
  }
}

class Reader {
  private offset = 0;

  constructor(private readonly bytes: Uint8Array) {}

  byte(): number {
    const value = this.bytes[this.offset++];
    if (value === undefined) throw new Error('Snapshot ended early');
    return value;
  }

  uint(): number {
    let value = 0;
    let scale = 1;
    for (;;) {
      const b = this.byte();
      value += (b & 0x7f) * scale;
      if (b < 0x80) return value;
      scale *= 0x80;
    }
  }

  int(): number {
    const v = this.uint();
    return v % 2 === 0 ? v / 2 : -(v + 1) / 2;
  }

  ids(): number[] {
    const count = this.uint();
    const list: number[] = [];
    let previous = 0;
    for (let i = 0; i < count; i++) {
      previous += this.uint();
      list.push(previous);
    }
    return list;
  }

  get done(): boolean {
    return this.offset >= this.bytes.length;
  }
}

function writeBuilding(w: Writer, b: BuildingSnapshot): void {
  w.uint(b.id);
  w.uint(b.owner);
  w.uint(b.kind);
  w.int(b.x);
  w.int(b.y);
  w.uint(b.built);
  w.uint(b.hp);
  w.uint(b.maxHp);
  let flags = 0;
  if (b.queue) flags |= BUILDING_QUEUE;
  if (b.train !== undefined) flags |= BUILDING_TRAIN;
  if (b.rally) flags |= BUILDING_RALLY;
  if (b.advance !== undefined) flags |= BUILDING_ADVANCE;
  w.byte(flags);
  if (b.queue) {
    w.uint(b.queue.length);
    for (const kind of b.queue) w.uint(kind);
  }
  if (b.train !== undefined) w.uint(b.train);
  if (b.rally) {
    w.int(b.rally[0] * 100);
    w.int(b.rally[1] * 100);
  }
  if (b.advance !== undefined) w.uint(b.advance);
}

function readBuilding(r: Reader): BuildingSnapshot {
  const b: BuildingSnapshot = {
    id: r.uint(),
    owner: r.uint(),
    kind: r.uint(),
    x: r.int(),
    y: r.int(),
    built: r.uint(),
    hp: r.uint(),
    maxHp: r.uint(),
  };
  const flags = r.byte();
  if (flags & BUILDING_QUEUE) {
    const count = r.uint();
    b.queue = [];
    for (let i = 0; i < count; i++) b.queue.push(r.uint());
  }
  if (flags & BUILDING_TRAIN) b.train = r.uint();
  if (flags & BUILDING_RALLY) b.rally = [r.int() / 100, r.int() / 100];
  if (flags & BUILDING_ADVANCE) b.advance = r.uint();
  return b;
}

/** Server side, one per connection. */
export class SnapshotEncoder {
  private readonly units = new Map<number, UnitSnapshot>();

  encode(s: Snapshot): Uint8Array {
    const w = new Writer();
    w.byte(SNAPSHOT_TAG);
    w.uint(s.tick);

    // Units: the id gap, a bit mask of the fields that changed, then each change.
    const units = [...s.units].sort((a, b) => a[0] - b[0]);
    w.uint(units.length);
    let previousId = 0;
    for (const unit of units) {
      const id = unit[0];
      const old = this.units.get(id);
      w.uint(id - previousId);
      previousId = id;
      let mask = 0;
      for (let f = 0; f < UNIT_FIELDS; f++) {
        if (unit[f + 1] !== (old ? old[f + 1] : 0)) mask |= 1 << f;
      }
      w.uint(mask);
      for (let f = 0; f < UNIT_FIELDS; f++) {
        if (mask & (1 << f)) w.int((unit[f + 1] as number) - (old ? (old[f + 1] as number) : 0));
      }
      this.units.set(id, [...unit] as UnitSnapshot);
    }
    w.ids(s.removed);
    for (const id of s.removed) this.units.delete(id);

    w.uint(s.paths.length);
    for (const path of s.paths) {
      w.uint(path[0] as number);
      w.uint((path.length - 1) / 2);
      let px = 0;
      let py = 0;
      for (let i = 1; i < path.length; i += 2) {
        const x = path[i] as number;
        const y = path[i + 1] as number;
        w.int(x - px);
        w.int(y - py);
        px = x;
        py = y;
      }
    }

    w.uint(s.buildings.length);
    for (const building of s.buildings) writeBuilding(w, building);
    w.ids(s.removedBuildings);

    const nodes = [...s.nodes].sort((a, b) => a[0] - b[0]);
    w.uint(nodes.length);
    let previousNode = 0;
    for (const [id, amount] of nodes) {
      w.uint(id - previousNode);
      previousNode = id;
      w.uint(amount);
    }

    if (s.me) {
      w.byte(1);
      for (const value of s.me) w.uint(value);
    } else {
      w.byte(0);
    }

    w.uint(s.shots.length);
    for (const shot of s.shots) {
      w.int(shot[0]);
      w.int(shot[1]);
      w.uint(shot[2]);
      w.uint(shot[3]);
      w.uint(shot[4]);
    }
    w.ids(s.deaths);
    w.uint(s.effects.length);
    for (const effect of s.effects) {
      w.uint(effect[0]);
      w.int(effect[1]);
      w.int(effect[2]);
    }
    return w.finish();
  }
}

/** Client side, one per connection. Returns null for a message it doesn't know. */
export class SnapshotDecoder {
  private readonly units = new Map<number, UnitSnapshot>();

  decode(bytes: Uint8Array): Snapshot | null {
    const r = new Reader(bytes);
    if (r.byte() !== SNAPSHOT_TAG) return null;
    const s: Snapshot = {
      t: 'snapshot',
      tick: r.uint(),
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

    const unitCount = r.uint();
    let id = 0;
    for (let i = 0; i < unitCount; i++) {
      id += r.uint();
      const old = this.units.get(id);
      const unit = (old ? [...old] : [id, 0, 0, 0, 0, 0, 0, 0, 0, 0]) as UnitSnapshot;
      const mask = r.uint();
      for (let f = 0; f < UNIT_FIELDS; f++) {
        if (mask & (1 << f)) unit[f + 1] = (unit[f + 1] as number) + r.int();
      }
      this.units.set(id, unit);
      s.units.push([...unit] as UnitSnapshot);
    }
    s.removed = r.ids();
    for (const removed of s.removed) this.units.delete(removed);

    const pathCount = r.uint();
    for (let i = 0; i < pathCount; i++) {
      const path = [r.uint()];
      const points = r.uint();
      let x = 0;
      let y = 0;
      for (let p = 0; p < points; p++) {
        x += r.int();
        y += r.int();
        path.push(x, y);
      }
      s.paths.push(path);
    }

    const buildingCount = r.uint();
    for (let i = 0; i < buildingCount; i++) s.buildings.push(readBuilding(r));
    s.removedBuildings = r.ids();

    const nodeCount = r.uint();
    let nodeId = 0;
    for (let i = 0; i < nodeCount; i++) {
      nodeId += r.uint();
      s.nodes.push([nodeId, r.uint()]);
    }

    if (r.byte() === 1) s.me = [r.uint(), r.uint(), r.uint(), r.uint(), r.uint(), r.uint(), r.uint()];

    const shotCount = r.uint();
    for (let i = 0; i < shotCount; i++) s.shots.push([r.int(), r.int(), r.uint(), r.uint(), r.uint()]);
    s.deaths = r.ids();
    const effectCount = r.uint();
    for (let i = 0; i < effectCount; i++) s.effects.push([r.uint(), r.int(), r.int()]);
    if (!r.done) throw new Error('Snapshot has extra bytes');
    return s;
  }
}
