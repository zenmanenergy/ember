// Ember game server: serves the built client and runs game rooms over websockets.
//
//   games.socrates.guru/ember/      -> client files (Client/dist)
//   games.socrates.guru/ember/ws    -> websocket
//   games.socrates.guru/ember/health -> "ok" (for monitoring)
//   games.socrates.guru/ember/status -> rooms, players and tick times as JSON (deploy.sh reads it)

import http from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { BASE_PATH, DEFAULT_PORT, PROTOCOL_VERSION, WS_PATH, validateResearchData, validateUnitData } from '@ember/shared';
import { Connection } from './net/connection';
import { serveStatic } from './net/static';
import { RoomManager } from './rooms/room-manager';
import { log } from './log';

// Bad game data should stop the server at startup with a clear error, not mid-match.
validateUnitData();
validateResearchData();

const port = Number(process.env.PORT ?? DEFAULT_PORT);
const clientDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../Client/dist');

/** How often every connection is pinged; one that misses a ping is closed. */
const HEARTBEAT_MS = 5_000;

const rooms = new RoomManager();
const connections = new Set<Connection>();
const startedAt = Date.now();

const server = http.createServer((request, response) => {
  if ((request.url ?? '').split('?')[0] === `${BASE_PATH}/status`) {
    const body = JSON.stringify({
      ...rooms.status(),
      connections: connections.size,
      protocol: PROTOCOL_VERSION,
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    });
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    response.end(body);
    return;
  }
  serveStatic(clientDir, request, response).catch((error: unknown) => {
    log('static file error', error);
    if (!response.headersSent) response.writeHead(500);
    response.end();
  });
});

const sockets = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

server.on('upgrade', (request, socket, head) => {
  const path = (request.url ?? '').split('?')[0];
  if (path !== WS_PATH) {
    socket.destroy();
    return;
  }
  sockets.handleUpgrade(request, socket, head, (ws) => {
    const connection = new Connection(ws, rooms);
    connections.add(connection);
    ws.on('close', () => connections.delete(connection));
    log(`connection ${connection.id} opened`);
  });
});

setInterval(() => {
  for (const connection of connections) connection.heartbeat();
}, HEARTBEAT_MS).unref();

server.listen(port, () => {
  log(`Ember server listening on port ${port}`);
  log(`Serving client files from ${clientDir}`);
});

function shutdown(): void {
  log('shutting down');
  // Tells players their game is ending, then closes each connection cleanly (after that message).
  rooms.shutdown();
  for (const connection of connections) connection.close();
  sockets.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
