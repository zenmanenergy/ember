import { describe, expect, it } from 'vitest';
import { TICK_RATE } from '@ember/shared';
import type { ServerMessage } from '@ember/shared';
import { replayAsync, fingerprint, runHeadlessAsync } from '../src/ai/headless';
import { counterWeights, logEdge } from '../src/ai/counters';
import { unitKind } from '@ember/shared';
import { parseCommand } from '../src/net/validate';
import { Room } from '../src/rooms/room';
import { Match } from '../src/match';
import { createMapSettings, generateMap } from '@ember/shared';
import type { Connection } from '../src/net/connection';

const LONG = 120_000;
const minutes = (ticks: number) => ticks / TICK_RATE / 60;

describe('AI players', () => {
  it(
    'grows its economy, reaches the Stone era and beats a player who does nothing',
    async () => {
      const result = await runHeadlessAsync({ seed: 11, players: ['normal', 'idle'], maxMinutes: 25 });
      const ai = result.players[0]!;
      expect(result.winners).toEqual([1]);
      expect(ai.era).toBeGreaterThanOrEqual(2);
      expect(minutes(result.eraTicks[1]!)).toBeLessThan(9);
      expect(ai.villagers).toBeGreaterThanOrEqual(20);
    },
    LONG,
  );

  it(
    'only sends commands that pass the same checks as a human player',
    async () => {
      const result = await runHeadlessAsync({ seed: 12, players: ['hard', 'easy'], maxMinutes: 12 });
      expect(result.log.commands.length).toBeGreaterThan(100);
      for (const { command } of result.log.commands) expect(parseCommand(command)).toEqual(command);
      const kinds = new Set(result.log.commands.map((record) => record.command.type));
      for (const kind of ['gather', 'place', 'train', 'advance', 'move', 'attack']) expect(kinds.has(kind as never)).toBe(true);
    },
    LONG,
  );

  it(
    'plays the same match every time from a seed, and the command log replays it exactly',
    async () => {
      const a = await runHeadlessAsync({ seed: 13, players: ['normal', 'hard'], maxMinutes: 10 });
      const b = await runHeadlessAsync({ seed: 13, players: ['normal', 'hard'], maxMinutes: 10 });
      expect(a.log.fingerprint).toBe(b.log.fingerprint);
      expect(a.log.commands.length).toBe(b.log.commands.length);
      // Through JSON, as the runner saves it.
      const world = await replayAsync(JSON.parse(JSON.stringify(a.log)));
      expect(fingerprint(world)).toBe(a.log.fingerprint);
    },
    LONG,
  );

  it(
    'Normal beats Easy',
    async () => {
      const result = await runHeadlessAsync({ seed: 14, players: ['easy', 'normal'], maxMinutes: 45 });
      expect(result.winners).toEqual([2]);
      expect(result.tickMs.p99).toBeLessThan(10);
    },
    LONG,
  );
});

/** A stand-in for a browser connection that records what it's sent. */
function fakeConnection(id: number, name: string): Connection & { sent: ServerMessage[] } {
  const sent: ServerMessage[] = [];
  return { id, name, room: null, sent, send: (message: ServerMessage) => sent.push(message) } as unknown as Connection & {
    sent: ServerMessage[];
  };
}

function lastState(connection: { sent: ServerMessage[] }) {
  const states = connection.sent.filter((m) => m.t === 'roomState');
  const last = states[states.length - 1];
  return last?.t === 'roomState' ? last.players : [];
}

describe('computer players in the lobby', () => {
  it('only the host adds, changes and removes them, and the match starts with them', () => {
    const room = new Room('TEST');
    const host = fakeConnection(9001, 'Steve');
    const guest = fakeConnection(9002, 'Bob');
    room.add(host);
    room.add(guest);

    room.addAi(guest, 'hard');
    expect(lastState(host).length).toBe(2);
    expect(guest.sent.some((m) => m.t === 'error')).toBe(true);

    room.addAi(host, 'easy');
    room.addAi(host, 'normal');
    const players = lastState(guest);
    expect(players.length).toBe(4);
    const [first, second] = players.filter((p) => p.ai);
    expect(first?.ai).toBe('easy');
    expect(first?.name).not.toBe(second?.name);

    room.setAi(host, first!.id, 'hard');
    room.removeAi(host, second!.id);
    expect(lastState(guest).filter((p) => p.ai).map((p) => p.ai)).toEqual(['hard']);
    expect(room.playerCount).toBe(3);
    expect(room.humanCount).toBe(2);

    room.start(host);
    const start = host.sent.find((m) => m.t === 'matchStart');
    expect(start?.t === 'matchStart' && start.players.filter((p) => p.ai).length).toBe(1);
    // Lobby changes are over once playing.
    room.addAi(host, 'easy');
    expect(room.playerCount).toBe(3);
    room.stop();
  });
});

describe('computer players on the server', () => {
  it(
    'play inside a real match: their commands go through the match loop like anyone else\'s',
    async () => {
      const settings = createMapSettings(15, 3);
      const sent: Array<{ playerId: number; message: ServerMessage }> = [];
      const match = new Match(
        generateMap(settings),
        [
          { id: 1, name: 'Steve', color: 0, slot: 0 },
          { id: 2, name: 'Flint', color: 0, slot: 1, ai: 'normal' },
          { id: 3, name: 'Ochre', color: 0, slot: 2, ai: 'easy' },
        ],
        (playerId, message) => sent.push({ playerId, message }),
        settings.seed,
      );
      // Run the loop by hand: 8 minutes of ticks.
      const step = (match as unknown as { step(): void }).step.bind(match);
      for (let i = 0; i < 8 * 60 * TICK_RATE; i++) {
        step();
        // Let the event loop run now and then, so vitest's worker can report in.
        if (i % (30 * TICK_RATE) === 0) await new Promise<void>((resolve) => setImmediate(resolve));
      }
      const world = match.world;
      const players = new Map(world.players.map((p) => [p.id, p]));
      expect(players.get(2)!.era).toBe(2);
      // Only the person gets snapshots; everyone hears about eras.
      expect(sent.every((s) => s.playerId === 1)).toBe(true);
      expect(sent.some((s) => s.message.t === 'era')).toBe(true);
      const aiUnits = [...world.units.values()].filter((u) => u.owner === 2).length;
      expect(aiUnits).toBeGreaterThan(25);
    },
    LONG,
  );
});

describe('AI counter-picking', () => {
  const pick = (candidates: string[], enemy: Array<[string, number]>) => {
    const weights = counterWeights(
      candidates.map(unitKind),
      new Map(enemy.map(([id, n]) => [unitKind(id), n])),
    );
    return candidates.reduce((best, id) => ((weights.get(unitKind(id)) ?? 0) > (weights.get(unitKind(best)) ?? 0) ? id : best));
  };

  // Pairs from the same EE age, as in EE's own Bronze-age damage table.
  it('spears beat horsemen, swords beat archers, mounted archers beat spears', () => {
    expect(logEdge(unitKind('phalanx'), unitKind('horseman'))).toBeGreaterThan(0);
    expect(logEdge(unitKind('short_sword'), unitKind('bowman'))).toBeGreaterThan(0);
    expect(logEdge(unitKind('chariot_archer'), unitKind('phalanx'))).toBeGreaterThan(0);
    expect(logEdge(unitKind('chariot_archer'), unitKind('javelin_thrower'))).toBeGreaterThan(0);
  });

  it('trains what beats the army it has seen', () => {
    const bronze = ['phalanx', 'short_sword', 'bowman', 'horseman', 'javelin_thrower'];
    expect(pick(bronze, [['horseman', 10]])).toBe('phalanx');
    expect(pick(bronze, [['phalanx', 10]])).not.toBe('short_sword');
    expect(['short_sword', 'horseman']).toContain(pick(bronze, [['bowman', 10]]));
  });

  it(
    'reaches the later eras in a long game',
    async () => {
      const result = await runHeadlessAsync({ seed: 7, players: ['hard', 'normal'], maxMinutes: 40 });
      expect(Math.max(...result.players.map((p) => p.era))).toBeGreaterThanOrEqual(4);
    },
    LONG,
  );
});
