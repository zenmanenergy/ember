// Runs a whole match with AI players and no rendering or network, as fast as
// the computer allows. Used by tools/headless (testing, balance, replaying
// bugs) and by the tests.
//
// The match is the same as on the server: same map from the seed, same
// command rules, same tick order. Every command is recorded with its tick, so
// a match can be replayed exactly from its log.

import {
  TICK_RATE,
  applyCommand,
  clearEvents,
  createMapSettings,
  createWorld,
  generateMap,
  slotsForPlayers,
  stepWorld,
  RESOURCE_TYPES,
  emptyResources,
  unitType,
} from '@ember/shared';
import type { AiDifficulty, MapSettings, PlayerCommand, ResourceType, World } from '@ember/shared';
import { AiPlayer } from './ai-player';

export interface CommandRecord {
  tick: number;
  playerId: number;
  command: PlayerCommand;
}

/** Everything needed to replay a match. */
export interface MatchLog {
  settings: MapSettings;
  players: Array<{ id: number; slot: number; ai?: AiDifficulty }>;
  commands: CommandRecord[];
  /** Ticks the match ran for, and a fingerprint of the world at the end. */
  ticks: number;
  fingerprint: string;
}

export interface PlayerSummary {
  id: number;
  ai?: AiDifficulty;
  defeated: boolean;
  era: number;
  villagers: number;
  army: number;
  buildings: number;
  resources: Record<ResourceType, number>;
}

export interface HeadlessResult {
  winners: number[] | null;
  ticks: number;
  /** Simulated match length in seconds. */
  seconds: number;
  tickMs: { average: number; p99: number; max: number };
  /** AI decision time per tick, all AI players together. */
  aiMs: { average: number; max: number };
  players: PlayerSummary[];
  /** The tick each player reached the Stone era (or null). */
  eraTicks: Record<number, number | null>;
  log: MatchLog;
}

export interface HeadlessOptions {
  seed: number;
  /** One entry per player: an AI difficulty, or 'idle' for a player that never does anything. */
  players: Array<AiDifficulty | 'idle'>;
  /** Stop after this many simulated minutes if nobody has won. */
  maxMinutes: number;
  /** Called once per simulated minute, with each AI's description of what it's doing. */
  onMinute?: (minute: number, world: World, ai: Map<number, string>) => void;
}

/** Ticks between pauses in the async runs (30 game seconds, well under a second of work). */
const YIELD_EVERY = 30 * TICK_RATE;

/** Runs a match start to finish without stopping. */
export function runHeadless(options: HeadlessOptions): HeadlessResult {
  return finish(headlessSteps(options));
}

/**
 * The same match, pausing every 30 game seconds so the event loop can run.
 * The tests use this: a long match that never pauses blocks vitest's worker,
 * which then times out reporting to the main process.
 */
export function runHeadlessAsync(options: HeadlessOptions): Promise<HeadlessResult> {
  return finishAsync(headlessSteps(options));
}

function finish<T>(steps: Generator<void, T>): T {
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
  }
}

async function finishAsync<T>(steps: Generator<void, T>): Promise<T> {
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

function* headlessSteps(options: HeadlessOptions): Generator<void, HeadlessResult> {
  const settings = createMapSettings(options.seed, options.players.length);
  const map = generateMap(settings);
  const slots = slotsForPlayers(options.players.length, settings.layout);
  const setups = options.players.map((kind, index) => ({
    id: index + 1,
    slot: slots[index] ?? index,
    ai: kind === 'idle' ? undefined : kind,
  }));
  const world = createWorld(map, setups);
  const ais = setups.filter((s) => s.ai).map((s) => new AiPlayer(s.id, s.ai as AiDifficulty, settings.seed));

  const commands: CommandRecord[] = [];
  let pending: CommandRecord[] = [];
  const tickTimes: number[] = [];
  let aiTotal = 0;
  let aiMax = 0;
  const eraTicks: Record<number, number | null> = Object.fromEntries(setups.map((s) => [s.id, null]));
  const maxTicks = Math.round(options.maxMinutes * 60 * TICK_RATE);

  while (!world.winners && world.tick < maxTicks) {
    const started = performance.now();
    clearEvents(world);
    for (const record of pending) applyCommand(world, record.playerId, record.command);
    pending = [];
    stepWorld(world);
    const simulated = performance.now();
    // The Stone era: the first era each player reaches.
    for (const playerId of world.events.eras) if (eraTicks[playerId] === null) eraTicks[playerId] = world.tick;

    // The AI decides after the tick and its commands apply at the start of the next one (as on the server).
    for (const ai of ais) {
      for (const command of ai.think(world)) {
        const record = { tick: world.tick, playerId: ai.playerId, command };
        pending.push(record);
        commands.push(record);
      }
    }
    const done = performance.now();
    tickTimes.push(simulated - started);
    aiTotal += done - simulated;
    aiMax = Math.max(aiMax, done - simulated);
    if (options.onMinute && world.tick % (60 * TICK_RATE) === 0) {
      const states = new Map(ais.map((ai) => [ai.playerId, ai.describe()]));
      options.onMinute(world.tick / (60 * TICK_RATE), world, states);
    }
    if (world.tick % YIELD_EVERY === 0) yield;
  }

  const sorted = [...tickTimes].sort((a, b) => a - b);
  return {
    winners: world.winners,
    ticks: world.tick,
    seconds: world.tick / TICK_RATE,
    tickMs: {
      average: tickTimes.reduce((sum, t) => sum + t, 0) / Math.max(1, tickTimes.length),
      p99: sorted[Math.floor(sorted.length * 0.99)] ?? 0,
      max: sorted[sorted.length - 1] ?? 0,
    },
    aiMs: { average: aiTotal / Math.max(1, tickTimes.length), max: aiMax },
    players: summarize(world, setups),
    eraTicks,
    log: {
      settings,
      players: setups.map(({ id, slot, ai }) => (ai ? { id, slot, ai } : { id, slot })),
      commands,
      ticks: world.tick,
      fingerprint: fingerprint(world),
    },
  };
}

/**
 * Replays a recorded match: same map, same commands at the same ticks, no AI.
 * Returns the world at the end; its fingerprint matches the log's if the
 * simulation is deterministic.
 */
export function replay(log: MatchLog): World {
  return finish(replaySteps(log));
}

/** replay, pausing every 30 game seconds (see runHeadlessAsync). */
export function replayAsync(log: MatchLog): Promise<World> {
  return finishAsync(replaySteps(log));
}

function* replaySteps(log: MatchLog): Generator<void, World> {
  const map = generateMap(log.settings);
  const world = createWorld(
    map,
    log.players.map(({ id, slot }) => ({ id, slot })),
  );
  let next = 0;
  while (world.tick < log.ticks) {
    clearEvents(world);
    // A command recorded at tick t was decided after tick t was simulated, so it applies now, before the next one.
    while (next < log.commands.length && (log.commands[next] as CommandRecord).tick <= world.tick) {
      const record = log.commands[next] as CommandRecord;
      applyCommand(world, record.playerId, record.command);
      next++;
    }
    stepWorld(world);
    if (world.tick % YIELD_EVERY === 0) yield;
  }
  return world;
}

export function summarize(world: World, setups: Array<{ id: number; ai?: AiDifficulty }>): PlayerSummary[] {
  return setups.map(({ id, ai }) => {
    const player = world.players.find((p) => p.id === id);
    let villagers = 0;
    let army = 0;
    for (const unit of world.units.values()) {
      if (unit.owner !== id) continue;
      if (unitType(unit.kind).gather) villagers++;
      else army++;
    }
    let buildings = 0;
    for (const building of world.buildings.values()) if (building.owner === id) buildings++;
    const resources = emptyResources();
    for (const type of RESOURCE_TYPES) resources[type] = Math.floor(player?.resources[type] ?? 0);
    return {
      id,
      ...(ai ? { ai } : {}),
      defeated: player?.defeated ?? true,
      era: player?.era ?? 1,
      villagers,
      army,
      buildings,
      resources,
    };
  });
}

/** A short hash of everything that matters in the world, to compare runs. */
export function fingerprint(world: World): string {
  let hash = 2166136261;
  const mix = (value: number) => {
    // Positions and amounts to 1/1000, so the hash is about game state, not float noise in printing.
    hash = Math.imul(hash ^ Math.round(value * 1000), 16777619) >>> 0;
  };
  mix(world.tick);
  for (const unit of world.units.values()) {
    mix(unit.id);
    mix(unit.owner);
    mix(unit.kind);
    mix(unit.x);
    mix(unit.y);
    mix(unit.hp);
    mix(unit.carry);
  }
  for (const building of world.buildings.values()) {
    mix(building.id);
    mix(building.progress);
    mix(building.damage);
  }
  for (const player of world.players) {
    for (const type of RESOURCE_TYPES) mix(player.resources[type]);
    mix(player.era);
  }
  return hash.toString(16).padStart(8, '0');
}
