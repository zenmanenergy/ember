// Websocket connection to the game server, with typed messages.
// Snapshots arrive as binary messages (see Shared/src/protocol/codec.ts);
// everything else is JSON.

import { SnapshotDecoder, WS_PATH } from '@ember/shared';
import type { ClientMessage, ServerMessage } from '@ember/shared';

type MessageHandler = (message: ServerMessage) => void;
type CloseHandler = () => void;

export class ServerConnection {
  private ws: WebSocket | null = null;
  private connecting: Promise<void> | null = null;
  private readonly messageHandlers: MessageHandler[] = [];
  private readonly closeHandlers: CloseHandler[] = [];
  /** When the last message arrived (performance.now()), to notice a connection that went quiet. */
  lastMessageAt = 0;
  /** Bytes received since the page loaded (the F4 overlay shows the rate). */
  bytesReceived = 0;

  get isOpen(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /** Connects if not already connected. */
  connect(): Promise<void> {
    if (this.isOpen) return Promise.resolve();
    if (this.connecting) return this.connecting;

    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${location.host}${WS_PATH}`);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    // Snapshots are sent as changes since the last one, so every connection starts a fresh decoder.
    const decoder = new SnapshotDecoder();

    this.connecting = new Promise<void>((resolve, reject) => {
      ws.onopen = () => {
        this.connecting = null;
        this.lastMessageAt = performance.now();
        resolve();
      };
      ws.onerror = () => {
        this.connecting = null;
        reject(new Error('Could not connect to the game server.'));
      };
    });

    ws.onmessage = (event) => {
      if (ws !== this.ws) return;
      this.lastMessageAt = performance.now();
      this.bytesReceived += event.data instanceof ArrayBuffer ? event.data.byteLength : String(event.data).length;
      let message: ServerMessage | null;
      try {
        message =
          event.data instanceof ArrayBuffer
            ? decoder.decode(new Uint8Array(event.data))
            : (JSON.parse(String(event.data)) as ServerMessage);
      } catch (error) {
        // A snapshot that can't be read leaves the decoder out of step with
        // the server, so start over on a new connection (which reconnects).
        console.warn('Unreadable message from server', error);
        this.drop();
        return;
      }
      if (!message) return;
      for (const handler of this.messageHandlers) handler(message);
    };
    ws.onclose = () => {
      if (ws !== this.ws) return;
      this.ws = null;
      this.connecting = null;
      for (const handler of this.closeHandlers) handler();
    };

    return this.connecting;
  }

  send(message: ClientMessage): void {
    if (this.isOpen) this.ws?.send(JSON.stringify(message));
  }

  /** Closes the connection (close handlers run, which start a reconnect if there's a game to get back to). */
  drop(): void {
    const ws = this.ws;
    if (!ws) return;
    this.ws = null;
    this.connecting = null;
    ws.onclose = null;
    ws.onmessage = null;
    ws.close();
    for (const handler of this.closeHandlers) handler();
  }

  onMessage(handler: MessageHandler): void {
    this.messageHandlers.push(handler);
  }

  onClose(handler: CloseHandler): void {
    this.closeHandlers.push(handler);
  }
}
