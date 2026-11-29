import { describe, expect, it } from 'vitest';
import { CHAT_MAX_LENGTH } from '@ember/shared';
import type { ServerMessage } from '@ember/shared';
import { parseClientMessage } from '../src/net/validate';
import { Room } from '../src/rooms/room';
import type { Connection } from '../src/net/connection';

/** A stand-in for a browser's connection that records what it was sent. */
function fakeConnection(name: string): Connection & { sent: ServerMessage[]; wasClosed: boolean } {
  const fake = {
    name,
    playerId: 0,
    room: null,
    sent: [] as ServerMessage[],
    wasClosed: false,
    send(message: ServerMessage) {
      fake.sent.push(message);
    },
    close() {
      fake.wasClosed = true;
    },
  };
  return fake as unknown as Connection & { sent: ServerMessage[]; wasClosed: boolean };
}

function tokenOf(connection: { sent: ServerMessage[] }): string {
  const joined = connection.sent.find((m) => m.t === 'joined');
  return joined?.t === 'joined' ? joined.token : '';
}

function lastState(connection: { sent: ServerMessage[] }) {
  const states = connection.sent.filter((m) => m.t === 'roomState');
  const last = states[states.length - 1];
  return last?.t === 'roomState' ? last : null;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('room seats and reconnecting', () => {
  it('holds a dropped seat and gives it back with the token', () => {
    const room = new Room('ABCD');
    const alice = fakeConnection('Alice');
    const bob = fakeConnection('Bob');
    room.add(alice);
    room.add(bob);
    const aliceId = alice.playerId;
    const token = tokenOf(alice);
    expect(token.length).toBe(24);

    room.drop(alice);
    expect(room.humanCount).toBe(2);
    expect(room.onlineCount).toBe(1);
    expect(lastState(bob)?.players.find((p) => p.id === aliceId)?.offline).toBe(true);

    const back = fakeConnection('');
    expect(room.resume(back, 'wrong-token-wrong-token!')).toBe(false);
    expect(room.resume(back, token)).toBe(true);
    expect(back.playerId).toBe(aliceId);
    expect(back.name).toBe('Alice');
    expect(lastState(bob)?.players.find((p) => p.id === aliceId)?.offline).toBeUndefined();
    room.stop();
  });

  it('a newer connection takes the seat from an older one', () => {
    const room = new Room('ABCD');
    const first = fakeConnection('Alice');
    room.add(first);
    const second = fakeConnection('');
    expect(room.resume(second, tokenOf(first))).toBe(true);
    expect(first.wasClosed).toBe(true);
    expect(first.room).toBe(null);
    expect(room.onlineCount).toBe(1);
    room.stop();
  });

  it('gives the seat up when the player does not come back in time, and closes an empty room', async () => {
    const room = new Room('ABCD', { lobby: 20, match: 20 });
    let closed = false;
    room.onEmpty = () => {
      closed = true;
    };
    const alice = fakeConnection('Alice');
    room.add(alice);
    room.drop(alice);
    await wait(60);
    expect(room.humanCount).toBe(0);
    expect(closed).toBe(true);
    expect(room.resume(fakeConnection(''), tokenOf(alice))).toBe(false);
  });

  it('rejoins a running match with a fresh start and resume info', () => {
    const room = new Room('ABCD');
    const alice = fakeConnection('Alice');
    room.add(alice);
    room.addAi(alice, 'easy');
    room.start(alice);
    room.drop(alice);
    const back = fakeConnection('');
    expect(room.resume(back, tokenOf(alice))).toBe(true);
    const start = back.sent.find((m) => m.t === 'matchStart');
    expect(start?.t === 'matchStart' && start.resume !== undefined).toBe(true);
    if (start?.t === 'matchStart' && start.resume) {
      const tiles = start.resume.explored.reduce((sum, run) => sum + run, 0);
      expect(tiles).toBe(start.settings.size * start.settings.size);
    }
    room.stop();
  });

  it('leaving on purpose gives the seat up at once', () => {
    const room = new Room('ABCD');
    const alice = fakeConnection('Alice');
    const bob = fakeConnection('Bob');
    room.add(alice);
    room.add(bob);
    room.leave(alice);
    expect(room.humanCount).toBe(1);
    expect(lastState(bob)?.players.find((p) => p.isHost)?.name).toBe('Bob');
    room.stop();
  });
});

describe('in-game chat', () => {
  it('relays chat to everyone in the match, but not in the lobby, and limits floods', () => {
    const room = new Room('ABCD');
    const alice = fakeConnection('Alice');
    const bob = fakeConnection('Bob');
    room.add(alice);
    room.add(bob);
    const chats = (c: { sent: ServerMessage[] }) => c.sent.filter((m) => m.t === 'chat');

    room.chat(alice, 'too early');
    expect(chats(bob).length).toBe(0);

    room.start(alice);
    room.chat(alice, 'hello');
    const got = chats(bob)[0];
    expect(got?.t === 'chat' && got.from === alice.playerId && got.text === 'hello').toBe(true);
    expect(chats(alice).length).toBe(1); // Your own message comes back too.

    for (let i = 0; i < 10; i++) room.chat(alice, `spam ${i}`);
    expect(chats(bob).length).toBe(5);
    room.chat(bob, 'still my turn');
    expect(chats(alice).length).toBe(6);
    room.stop();
  });

  it('cleans chat text: control characters out, length capped, empty dropped', () => {
    const parsed = parseClientMessage(JSON.stringify({ t: 'chat', text: '  hi\u0000\nthere  ' }));
    expect(parsed?.t === 'chat' && parsed.text).toBe('hi there');
    const long = parseClientMessage(JSON.stringify({ t: 'chat', text: 'x'.repeat(500) }));
    expect(long?.t === 'chat' && long.text.length).toBe(CHAT_MAX_LENGTH);
    expect(parseClientMessage(JSON.stringify({ t: 'chat', text: '   ' }))).toBe(null);
    expect(parseClientMessage(JSON.stringify({ t: 'chat', text: 42 }))).toBe(null);
  });
});
