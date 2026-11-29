// One running match: owns the simulation and runs the fixed-rate loop.
// Each tick: apply queued commands, step the simulation, send every player
// their own snapshot.

import { TICK_MS, applyCommand, clearEvents, createWorld, playerById, stepWorld } from '@ember/shared';
import type { GameMap, MatchPlayer, MatchResume, PlayerCommand, ServerMessage, World } from '@ember/shared';
import { SnapshotTracker, UnitStates } from './snapshots';
import { MatchStatsRecorder } from './match-stats';
import { AiPlayer } from './ai/ai-player';
import { fillPopulations } from './stress';
import { log } from './log';

/** If the server stalls, never run more than this many catch-up ticks at once. */
const MAX_CATCH_UP_TICKS = 5;
/** Commands beyond this per player per tick are dropped (protects against floods). */
const MAX_COMMANDS_PER_TICK = 10;
/** Log a warning when a tick takes longer than this. */
const SLOW_TICK_MS = 25;

type SendTo = (playerId: number, message: ServerMessage) => void;

export class Match {
  readonly world: World;
  private timer: NodeJS.Timeout | null = null;
  private lastTime = 0;
  private accumulator = 0;
  private readonly trackers = new Map<number, SnapshotTracker>();
  private readonly unitStates = new UnitStates();
  /** People still in the match (not resigned or given up), connected or not. */
  private readonly connected = new Set<number>();
  /** People whose connection is down: no snapshots are built for them meanwhile. */
  private readonly offline = new Set<number>();
  /** Recent tick times, for the status page. */
  private readonly tickTimes: number[] = [];
  private commands: Array<{ playerId: number; command: PlayerCommand }> = [];
  private readonly commandCounts = new Map<number, number>();
  /** Computer players. They have no connection and get no snapshots: they read the world directly (only what they can see). */
  private readonly ais: AiPlayer[] = [];
  /** Timeline for the stats screen. */
  private readonly statsRecorder: MatchStatsRecorder;

  constructor(
    readonly map: GameMap,
    readonly players: MatchPlayer[],
    private readonly sendTo: SendTo,
    seed: number,
  ) {
    this.world = createWorld(
      map,
      players.map((player) => ({ id: player.id, slot: player.slot })),
    );
    for (const player of players) {
      if (player.ai) {
        this.ais.push(new AiPlayer(player.id, player.ai, seed));
        continue;
      }
      this.trackers.set(player.id, new SnapshotTracker(player.id, this.world));
      this.connected.add(player.id);
    }
    this.statsRecorder = new MatchStatsRecorder(this.world);
    this.warmUp();
  }

  /**
   * The first path search after the server starts is several times slower
   * while the JavaScript engine optimizes the code. Run one throwaway search
   * between two starts now, so the first real order of the match is quick.
   * It doesn't change the world, so the simulation is unaffected.
   */
  private warmUp(): void {
    const [a, b] = this.map.starts;
    if (a && b) this.world.pathfinder.find(a.x + 3.5, a.y + 3.5, b.x + 3.5, b.y + 3.5, 0.3, 40_000);
  }

  /** Test setup only (EMBER_STRESS=1): every player starts at full population, armies marching on the middle. */
  fillForStress(): void {
    for (const player of this.world.players) player.era = 2;
    fillPopulations(this.world, (playerId, command) => this.commands.push({ playerId, command }));
  }

  start(): void {
    this.lastTime = performance.now();
    this.sendSnapshots();
    // Check twice per tick so ticks stay close to their scheduled time.
    this.timer = setInterval(() => this.update(), TICK_MS / 2);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  queueCommand(playerId: number, command: PlayerCommand): void {
    if (!this.connected.has(playerId)) return;
    const count = this.commandCounts.get(playerId) ?? 0;
    if (count >= MAX_COMMANDS_PER_TICK) return;
    this.commandCounts.set(playerId, count + 1);
    this.commands.push({ playerId, command });
  }

  /** Leaving a match counts as resigning: everything the player owns is removed next tick. */
  removePlayer(playerId: number): void {
    if (!this.connected.has(playerId)) return;
    this.connected.delete(playerId);
    this.offline.delete(playerId);
    const player = playerById(this.world, playerId);
    if (this.timer && player && !player.defeated) this.commands.push({ playerId, command: { type: 'resign' } });
  }

  setOnline(playerId: number, online: boolean): void {
    if (online) this.offline.delete(playerId);
    else if (this.connected.has(playerId)) this.offline.add(playerId);
  }

  /**
   * A player came back on a new connection, which knows nothing yet: the
   * next snapshot sends them everything again, as if for the first time.
   */
  rejoin(playerId: number): void {
    this.trackers.get(playerId)?.reset(this.world);
  }

  /** What a returning player's client needs besides the snapshot to pick up where they were. */
  resumeInfo(playerId: number, offline: number[]): MatchResume {
    const player = playerById(this.world, playerId);
    const explored: number[] = [];
    if (player) {
      let value = 0;
      let run = 0;
      for (const tile of player.explored) {
        if (tile === value) {
          run++;
        } else {
          explored.push(run);
          value = tile;
          run = 1;
        }
      }
      explored.push(run);
    }
    return {
      tick: this.world.tick,
      eras: this.world.players.filter((p) => p.era > 1).map((p) => [p.id, p.era]),
      defeated: this.world.players.filter((p) => p.defeated).map((p) => p.id),
      explored,
      offline,
      research: this.world.players.filter((p) => p.research.list().length > 0).map((p) => [p.id, p.research.list()]),
      wonders: this.wonderTimers(),
    };
  }

  private wonderTimers(): Array<[number, number]> {
    return [...this.world.wonderVictory].sort((a, b) => a[0] - b[0]);
  }

  /** p99 tick time over the last minute, and the unit count. */
  stats(): { p99: number; units: number } {
    const sorted = [...this.tickTimes].sort((a, b) => a - b);
    const p99 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))] ?? 0;
    return { p99: Math.round(p99 * 100) / 100, units: this.world.units.size };
  }

  get over(): boolean {
    return this.world.winners !== null;
  }

  private update(): void {
    const now = performance.now();
    this.accumulator += now - this.lastTime;
    this.lastTime = now;

    let ticksRun = 0;
    while (this.timer && this.accumulator >= TICK_MS && ticksRun < MAX_CATCH_UP_TICKS) {
      this.accumulator -= TICK_MS;
      this.step();
      ticksRun++;
    }
    if (ticksRun === MAX_CATCH_UP_TICKS) this.accumulator = 0;
  }

  private step(): void {
    const started = performance.now();

    clearEvents(this.world);
    const commands = this.commands;
    this.commands = [];
    this.commandCounts.clear();
    for (const { playerId, command } of commands) applyCommand(this.world, playerId, command);

    stepWorld(this.world);
    this.statsRecorder.update(this.world);
    this.sendSnapshots();

    // AI players decide after the tick; their commands apply at the start of the next one.
    for (const ai of this.ais) {
      for (const command of ai.think(this.world)) this.commands.push({ playerId: ai.playerId, command });
    }

    for (const playerId of new Set(this.world.events.research)) {
      const player = playerById(this.world, playerId);
      if (player) this.broadcast({ t: 'research', playerId, techs: player.research.list() });
    }
    if (this.world.events.wonders) this.broadcast({ t: 'wonders', timers: this.wonderTimers() });
    for (const playerId of this.world.events.eras) {
      const era = playerById(this.world, playerId)?.era ?? 1;
      log(`player ${playerId} reached era ${era} at tick ${this.world.tick}`);
      this.broadcast({ t: 'era', playerId, era });
    }
    for (const playerId of this.world.events.defeated) {
      log(`player ${playerId} is out at tick ${this.world.tick}`);
      this.broadcast({ t: 'defeated', playerId });
      // A person who is out sees the stats so far while the others play on.
      if (!this.world.winners && this.connected.has(playerId) && !this.offline.has(playerId)) {
        this.sendTo(playerId, { t: 'stats', stats: this.statsRecorder.build(this.world) });
      }
    }
    if (this.world.winners) {
      log(`match over at tick ${this.world.tick}, winners: ${this.world.winners.join(', ') || 'none'}`);
      this.broadcast({ t: 'matchOver', winners: this.world.winners, stats: this.statsRecorder.build(this.world) });
      this.stop();
      return;
    }

    const elapsed = performance.now() - started;
    this.tickTimes.push(elapsed);
    if (this.tickTimes.length > 60 * 20) this.tickTimes.shift();
    if (elapsed > SLOW_TICK_MS) {
      log(`slow tick ${this.world.tick}: ${elapsed.toFixed(1)} ms, ${this.world.units.size} units`);
    }
  }

  private broadcast(message: ServerMessage): void {
    for (const playerId of this.connected) if (!this.offline.has(playerId)) this.sendTo(playerId, message);
  }

  private sendSnapshots(): void {
    this.unitStates.refresh(this.world);
    for (const [playerId, tracker] of this.trackers) {
      if (this.connected.has(playerId) && !this.offline.has(playerId)) {
        this.sendTo(playerId, tracker.build(this.world, this.unitStates));
      }
    }
  }
}
