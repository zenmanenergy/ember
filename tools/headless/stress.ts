// Stress test: the worst case the server has to handle. Eight players at full
// population (150 units each, 1,200 in all), with villagers gathering and
// every army marching to the middle of the map to fight. Measures the server
// work per tick (simulation plus building and encoding all eight players'
// snapshots) and what each player's connection has to carry.
//
//   npm run stress
//   npm run stress -- --players 8 --seconds 90 --seed 5
//
// Options
//   --players N    2 to 8 (default 8)
//   --seconds S    simulated seconds to run (default 90)
//   --seed N       map seed (default 1)
//   --ai LEVEL     also run a computer player for every player (easy, normal or hard), as in a real match
//
// Tick times leave out the first two seconds (see WARM_UP_TICKS).
//
// Exits with code 1 if the server tick goes over its budget (10 ms at the
// 99th percentile) or a player's average bandwidth goes over 30 KB/s
// (docs/style-guide.md, section 10).

import {
  SnapshotEncoder,
  TICK_RATE,
  applyCommand,
  clearEvents,
  createMapSettings,
  createWorld,
  generateMap,
  slotsForPlayers,
  stepWorld,
} from '@ember/shared';
import type { AiDifficulty, PlayerCommand } from '@ember/shared';
import { SnapshotTracker, UnitStates } from '../../Server/src/snapshots';
import { fillPopulations } from '../../Server/src/stress';
import { AiPlayer } from '../../Server/src/ai/ai-player';

const TICK_BUDGET_MS = 10;
const BANDWIDTH_BUDGET_KBS = 30;
/**
 * Tick times from the first two seconds aren't counted: the test hands out
 * 1,200 orders on the first tick while the JavaScript engine is still cold,
 * which never happens in a real match.
 */
const WARM_UP_TICKS = 2 * TICK_RATE;

function option(name: string, fallback: number): number {
  const index = process.argv.indexOf(`--${name}`);
  const value = index >= 0 ? Number(process.argv[index + 1]) : fallback;
  return Number.isFinite(value) ? value : fallback;
}

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;
}

const pending: Array<{ playerId: number; command: PlayerCommand }> = [];

const playerCount = Math.max(2, Math.min(8, option('players', 8)));
const seconds = option('seconds', 90);
const seed = option('seed', 1);

const settings = createMapSettings(seed, playerCount);
const map = generateMap(settings);
const slots = slotsForPlayers(playerCount, settings.layout);
const world = createWorld(
  map,
  slots.map((slot, index) => ({ id: index + 1, slot })),
);
for (const player of world.players) player.era = 2;
fillPopulations(world, (playerId, command) => pending.push({ playerId, command }));
const aiIndex = process.argv.indexOf('--ai');
const aiLevel = aiIndex >= 0 ? (process.argv[aiIndex + 1] as AiDifficulty) : null;
const ais = aiLevel ? world.players.map((player) => new AiPlayer(player.id, aiLevel, seed)) : [];
const aiMs: number[] = [];
const trackers = world.players.map((player) => new SnapshotTracker(player.id, world));
const encoders = world.players.map(() => new SnapshotEncoder());
const states = new UnitStates();

const simMs: number[] = [];
const snapMs: number[] = [];
const totalMs: number[] = [];
const bytes = new Array<number>(playerCount).fill(0);
const ticks = seconds * TICK_RATE;
let peakSecondBytes = 0;
let secondBytes = 0;

console.log(
  `Stress: ${playerCount} players${aiLevel ? ` (${aiLevel} AI)` : ''}, ${world.units.size} units, map ${map.size}x${map.size}, ${seconds} s simulated`,
);
for (let tick = 0; tick < ticks; tick++) {
  const started = performance.now();
  clearEvents(world);
  for (const { playerId, command } of pending.splice(0)) applyCommand(world, playerId, command);
  stepWorld(world);
  const simulated = performance.now();
  states.refresh(world);
  trackers.forEach((tracker, index) => {
    const size = (encoders[index] as SnapshotEncoder).encode(tracker.build(world, states)).length;
    bytes[index] = (bytes[index] ?? 0) + size;
    if (index === 0) secondBytes += size;
  });
  const aiStarted = performance.now();
  for (const ai of ais) for (const command of ai.think(world)) pending.push({ playerId: ai.playerId, command });
  const finished = performance.now();
  if (tick >= WARM_UP_TICKS) {
    simMs.push(simulated - started);
    snapMs.push(aiStarted - simulated);
    aiMs.push(finished - aiStarted);
    totalMs.push(finished - started);
  }

  if ((tick + 1) % TICK_RATE === 0) {
    peakSecondBytes = Math.max(peakSecondBytes, secondBytes);
    secondBytes = 0;
  }
  if ((tick + 1) % (TICK_RATE * 15) === 0) {
    const alive = new Map<number, number>();
    for (const unit of world.units.values()) alive.set(unit.owner, (alive.get(unit.owner) ?? 0) + 1);
    const recent = totalMs.slice(-TICK_RATE * 15);
    const line = world.players.map((p) => `P${p.id} ${alive.get(p.id) ?? 0}`).join(' ');
    console.log(
      `  ${String((tick + 1) / TICK_RATE).padStart(4)} s  units ${line}  tick p99 ${percentile(recent, 0.99).toFixed(2)} ms`,
    );
  }
}

const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const kbs = bytes.map((b) => b / 1024 / seconds);
console.log(`  simulation ms: average ${average(simMs).toFixed(2)}, p99 ${percentile(simMs, 0.99).toFixed(2)}`);
console.log(`  snapshots ms (all players): average ${average(snapMs).toFixed(2)}, p99 ${percentile(snapMs, 0.99).toFixed(2)}`);
if (ais.length > 0) console.log(`  AI ms (all players): average ${average(aiMs).toFixed(2)}, p99 ${percentile(aiMs, 0.99).toFixed(2)}, max ${Math.max(...aiMs).toFixed(2)}`);
const p99 = percentile(totalMs, 0.99);
console.log(`  server tick ms: average ${average(totalMs).toFixed(2)}, p99 ${p99.toFixed(2)}, max ${Math.max(...totalMs).toFixed(2)}`);
console.log(
  `  bandwidth per player KB/s: ${kbs.map((k) => k.toFixed(1)).join(', ')} (player 1 peak second ${(peakSecondBytes / 1024).toFixed(1)} KB)`,
);

let failed = false;
if (p99 > TICK_BUDGET_MS) {
  console.error(`FAIL: server tick p99 ${p99.toFixed(2)} ms is over the ${TICK_BUDGET_MS} ms budget`);
  failed = true;
}
const worst = Math.max(...kbs);
if (worst > BANDWIDTH_BUDGET_KBS) {
  console.error(`FAIL: ${worst.toFixed(1)} KB/s for one player is over the ${BANDWIDTH_BUDGET_KBS} KB/s budget`);
  failed = true;
}
if (failed) process.exit(1);
console.log('OK: within the server tick and bandwidth budgets');
