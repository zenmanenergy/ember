// Headless match runner: AI vs AI with no rendering, as fast as possible.
//
//   npm run headless -- --ai hard,normal --seed 1234
//   npm run headless -- --ai normal,normal,normal,normal --runs 5
//   npm run headless -- --ai normal,idle --save match.json
//   npm run headless -- --replay match.json
//
// Options
//   --ai LIST       one entry per player: easy, normal, hard or idle (does nothing). Default normal,normal
//   --seed N        map seed (default: random). With --runs, seeds N, N+1, ...
//   --runs K        play K matches and print a summary of each. Default 1
//   --minutes M     stop a match after M simulated minutes. Default 45
//   --every M       print a line per player every M minutes (0 for none). Default 5 for one run, 0 for several
//   --verbose       with --every, also print what each AI is doing (its attack wave)
//   --save FILE     write the match log (settings and every command) to FILE, for replaying
//   --replay FILE   replay a saved log with no AI and check it ends exactly the same
//
// Exits with code 1 if a match throws, a replay doesn't match, or a tick
// goes over the server budget (10 ms at the 99th percentile).

import { readFileSync, writeFileSync } from 'node:fs';
import { AI_DIFFICULTIES, TICK_RATE, randomSeed } from '@ember/shared';
import type { AiDifficulty, World } from '@ember/shared';
import { fingerprint, replay, runHeadless, summarize } from '../../Server/src/ai/headless';
import type { HeadlessResult, MatchLog } from '../../Server/src/ai/headless';

/** Server tick budget (docs/style-guide.md, section 10). */
const TICK_BUDGET_MS = 10;

function option(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function playersLine(world: World, setups: Array<{ id: number; ai?: AiDifficulty }>): string {
  return summarize(world, setups)
    .map((p) => {
      if (p.defeated) return `P${p.id} out`;
      const r = p.resources;
      return `P${p.id} era ${p.era} vil ${p.villagers} army ${p.army} bld ${p.buildings} (${r.food}f ${r.wood}w ${r.stone}s ${r.gold}g ${r.iron}i)`;
    })
    .join(' | ');
}

function minutes(ticks: number): string {
  const seconds = Math.round(ticks / TICK_RATE);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function report(result: HeadlessResult, seed: number): boolean {
  const names = result.players.map((p) => `P${p.id} ${p.ai ?? 'idle'}`).join(', ');
  const winners = result.winners ? result.winners.map((id) => `P${id}`).join(', ') || 'nobody' : 'none yet (time limit)';
  const eras = Object.entries(result.eraTicks)
    .map(([id, tick]) => `P${id} ${tick === null ? '-' : minutes(tick)}`)
    .join(', ');
  const overBudget = result.tickMs.p99 > TICK_BUDGET_MS;
  console.log(`seed ${seed}: ${names}`);
  console.log(`  winner ${winners} after ${minutes(result.ticks)}`);
  console.log(`  Stone era reached: ${eras}`);
  console.log(`  last era: ${result.players.map((p) => `P${p.id} ${p.era}`).join(', ')}`);
  console.log(
    `  tick ms: average ${result.tickMs.average.toFixed(3)}, p99 ${result.tickMs.p99.toFixed(3)}, max ${result.tickMs.max.toFixed(1)}` +
      `   AI ms per tick: average ${result.aiMs.average.toFixed(3)}, max ${result.aiMs.max.toFixed(1)}` +
      (overBudget ? '   OVER BUDGET' : ''),
  );
  console.log(`  commands: ${result.log.commands.length}, fingerprint ${result.log.fingerprint}`);
  return !overBudget;
}

function replayFile(file: string): void {
  const log = JSON.parse(readFileSync(file, 'utf8')) as MatchLog;
  console.log(`replaying ${file}: seed ${log.settings.seed}, ${log.players.length} players, ${log.commands.length} commands, ${minutes(log.ticks)}`);
  const started = performance.now();
  const world = replay(log);
  const result = fingerprint(world);
  console.log(`  done in ${((performance.now() - started) / 1000).toFixed(1)} s, fingerprint ${result} (recorded ${log.fingerprint})`);
  console.log(`  ${playersLine(world, log.players)}`);
  if (result !== log.fingerprint) fail('  REPLAY DIFFERS: the simulation is not deterministic for this log.');
  console.log('  replay matches');
}

function main(): void {
  const replayPath = option('replay');
  if (replayPath) {
    replayFile(replayPath);
    return;
  }

  const players = (option('ai') ?? 'normal,normal').split(',').map((entry) => entry.trim());
  for (const entry of players) {
    if (entry !== 'idle' && !(AI_DIFFICULTIES as readonly string[]).includes(entry)) fail(`Unknown player type "${entry}".`);
  }
  if (players.length < 2 || players.length > 8) fail('Use 2 to 8 players.');
  const runs = Number(option('runs') ?? 1);
  const firstSeed = Number(option('seed') ?? randomSeed());
  const maxMinutes = Number(option('minutes') ?? 45);
  const every = Number(option('every') ?? (runs === 1 ? 5 : 0));
  const savePath = option('save');
  const verbose = process.argv.includes('--verbose');

  let ok = true;
  for (let run = 0; run < runs; run++) {
    const seed = (firstSeed + run) >>> 0;
    const setups = players.map((kind, index) => ({ id: index + 1, ...(kind === 'idle' ? {} : { ai: kind as AiDifficulty }) }));
    let result: HeadlessResult;
    try {
      result = runHeadless({
        seed,
        players: players as Array<AiDifficulty | 'idle'>,
        maxMinutes,
        onMinute: (minute, world, ai) => {
          if (every <= 0 || minute % every !== 0) return;
          console.log(`  ${String(minute).padStart(3)} min  ${playersLine(world, setups)}`);
          if (verbose) for (const [id, state] of ai) console.log(`           P${id}: ${state}`);
        },
      });
    } catch (error) {
      console.error(`seed ${seed}: the match threw an error`);
      console.error(error);
      process.exit(1);
    }
    ok = report(result, seed) && ok;
    if (savePath) {
      const path = runs > 1 ? savePath.replace(/(\.json)?$/, `-${seed}.json`) : savePath;
      writeFileSync(path, JSON.stringify(result.log));
      console.log(`  saved ${path}`);
    }
  }
  if (!ok) process.exit(1);
}

main();
