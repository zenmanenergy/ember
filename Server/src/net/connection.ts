// One connected browser. Owns the websocket and passes valid messages to the room manager.
//
// A connection is not a player: if the connection drops, the player's seat
// waits for them to come back on a new connection (see Room).

import type { WebSocket } from 'ws';
import { SnapshotEncoder } from '@ember/shared';
import type { ServerMessage } from '@ember/shared';
import type { RoomManager } from '../rooms/room-manager';
import type { Room } from '../rooms/room';
import { parseClientMessage } from './validate';
import { log } from '../log';

let nextConnectionId = 1;

/**
 * A client this far behind on reading (unsent bytes queued for it) is
 * dropped. It reconnects and gets a fresh snapshot, which is quicker than
 * catching up and keeps the server's memory in check.
 */
const MAX_BUFFERED_BYTES = 2 * 1024 * 1024;

export class Connection {
  /** For logs only. */
  readonly id = nextConnectionId++;
  name = '';
  /** The player whose seat this connection holds (0 before joining a room). */
  playerId = 0;
  room: Room | null = null;
  /** Snapshots are sent as changes from the last ones this connection got, so each connection has its own encoder. */
  private encoder = new SnapshotEncoder();
  /** Cleared each heartbeat, set again by the browser's pong. */
  private alive = true;
  private closed = false;

  constructor(
    private readonly ws: WebSocket,
    private readonly rooms: RoomManager,
  ) {
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      const message = parseClientMessage(data.toString());
      if (!message) {
        log(`connection ${this.id} sent an invalid message (ignored)`);
        return;
      }
      this.rooms.handle(this, message);
    });
    ws.on('pong', () => {
      this.alive = true;
    });
    ws.on('close', () => {
      this.closed = true;
      log(`connection ${this.id} closed${this.playerId ? ` (player ${this.playerId})` : ''}`);
      this.rooms.disconnect(this);
    });
    ws.on('error', (error) => log(`connection ${this.id} socket error`, error.message));
  }

  get isOpen(): boolean {
    return !this.closed && this.ws.readyState === this.ws.OPEN;
  }

  send(message: ServerMessage): void {
    if (!this.isOpen) return;
    if (this.ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      log(`connection ${this.id} is too far behind (${this.ws.bufferedAmount} bytes queued), dropping it`);
      this.ws.terminate();
      return;
    }
    if (message.t === 'snapshot') this.ws.send(this.encoder.encode(message), { binary: true });
    else this.ws.send(JSON.stringify(message));
  }

  /**
   * Called every few seconds. A connection that didn't answer the last ping
   * is dead (a laptop lid closed, Wi-Fi dropped): close it so its seat
   * starts waiting for the player to reconnect.
   */
  heartbeat(): void {
    if (this.closed) return;
    if (!this.alive) {
      log(`connection ${this.id} stopped answering, closing it`);
      this.ws.terminate();
      return;
    }
    this.alive = false;
    this.ws.ping();
  }

  close(): void {
    this.ws.close();
  }
}
