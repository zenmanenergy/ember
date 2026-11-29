// Creates, finds and removes rooms, and routes each client message.

import {
  MAX_PLAYERS,
  PROTOCOL_VERSION,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
} from '@ember/shared';
import type { ClientMessage } from '@ember/shared';
import type { Connection } from '../net/connection';
import { Room } from './room';
import { log } from '../log';

const OUTDATED_MESSAGE = 'The game was updated. Please refresh the page.';

export class RoomManager {
  private readonly rooms = new Map<string, Room>();

  handle(connection: Connection, message: ClientMessage): void {
    switch (message.t) {
      case 'createRoom':
        if (message.version !== PROTOCOL_VERSION) {
          connection.send({ t: 'error', message: OUTDATED_MESSAGE });
          return;
        }
        this.leaveCurrentRoom(connection);
        connection.name = message.name;
        this.createRoom().add(connection);
        return;

      case 'joinRoom': {
        if (message.version !== PROTOCOL_VERSION) {
          connection.send({ t: 'error', message: OUTDATED_MESSAGE });
          return;
        }
        const room = this.rooms.get(message.code);
        if (!room) {
          connection.send({ t: 'error', message: `No game with code ${message.code}.` });
          return;
        }
        if (room.phase !== 'lobby') {
          connection.send({ t: 'error', message: 'That game has already started.' });
          return;
        }
        if (room.playerCount >= MAX_PLAYERS) {
          connection.send({ t: 'error', message: 'That game is full.' });
          return;
        }
        this.leaveCurrentRoom(connection);
        connection.name = message.name;
        room.add(connection);
        return;
      }

      case 'resume': {
        if (message.version !== PROTOCOL_VERSION) {
          connection.send({ t: 'resumeFailed', message: OUTDATED_MESSAGE });
          return;
        }
        const room = this.rooms.get(message.code);
        if (room && room === connection.room) return;
        this.leaveCurrentRoom(connection);
        if (!room || !room.resume(connection, message.token)) {
          connection.send({ t: 'resumeFailed', message: 'That game is over or has closed.' });
        }
        return;
      }

      case 'leaveRoom':
        this.leaveCurrentRoom(connection);
        connection.send({ t: 'left' });
        return;

      case 'startMatch':
        connection.room?.start(connection);
        return;

      case 'addAi':
        connection.room?.addAi(connection, message.difficulty);
        return;

      case 'setAi':
        connection.room?.setAi(connection, message.playerId, message.difficulty);
        return;

      case 'removeAi':
        connection.room?.removeAi(connection, message.playerId);
        return;

      case 'command':
        connection.room?.command(connection, message.command);
        return;

      case 'chat':
        connection.room?.chat(connection, message.text);
        return;

      case 'ping':
        connection.send({ t: 'pong', id: message.id });
        return;
    }
  }

  /** The connection dropped: the room holds the player's seat for them to come back. */
  disconnect(connection: Connection): void {
    connection.room?.drop(connection);
  }

  /** Tells everyone the server is going down (their games end), then stops every room. */
  shutdown(): void {
    for (const room of this.rooms.values()) {
      room.broadcast({ t: 'shutdown' });
      room.stop();
    }
    this.rooms.clear();
  }

  /** For the status page and deploy.sh. */
  status(): { rooms: number; matches: number; players: number; online: number; matchTicks: Array<{ code: string; p99: number; units: number }> } {
    let matches = 0;
    let players = 0;
    let online = 0;
    const matchTicks: Array<{ code: string; p99: number; units: number }> = [];
    for (const room of this.rooms.values()) {
      players += room.humanCount;
      online += room.onlineCount;
      if (room.matchRunning) {
        matches++;
        const stats = room.tickStats;
        if (stats) matchTicks.push({ code: room.code, ...stats });
      }
    }
    return { rooms: this.rooms.size, matches, players, online, matchTicks };
  }

  private leaveCurrentRoom(connection: Connection): void {
    connection.room?.leave(connection);
  }

  private closeRoom(room: Room): void {
    room.stop();
    this.rooms.delete(room.code);
    log(`room ${room.code} closed`);
  }

  private createRoom(): Room {
    let code: string;
    do {
      code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
      }
    } while (this.rooms.has(code));
    const room = new Room(code);
    // Computer players don't keep a room open: it closes when the last person's seat is given up.
    room.onEmpty = () => this.closeRoom(room);
    this.rooms.set(code, room);
    log(`room ${code} created`);
    return room;
  }
}
