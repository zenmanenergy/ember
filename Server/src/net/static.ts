// Serves the built client from Client/dist under /ember/.

import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { BASE_PATH } from '@ember/shared';

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

export async function serveStatic(
  rootDir: string,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const url = new URL(request.url ?? '/', 'http://localhost');
  let path = decodeURIComponent(url.pathname);

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405);
    response.end();
    return;
  }
  if (path === '/' || path === BASE_PATH) {
    response.writeHead(302, { Location: `${BASE_PATH}/` });
    response.end();
    return;
  }
  if (path === `${BASE_PATH}/health`) {
    response.writeHead(200, { 'Content-Type': 'text/plain' });
    response.end('ok');
    return;
  }
  if (!path.startsWith(`${BASE_PATH}/`)) {
    response.writeHead(404);
    response.end('Not found');
    return;
  }

  path = path.slice(BASE_PATH.length + 1) || 'index.html';
  const filePath = normalize(join(rootDir, path));
  if (filePath !== rootDir && !filePath.startsWith(rootDir + sep)) {
    response.writeHead(403);
    response.end();
    return;
  }

  let target = filePath;
  const info = await stat(target).catch(() => null);
  if (!info || info.isDirectory()) target = join(rootDir, 'index.html');

  const body = await readFile(target).catch(() => null);
  if (!body) {
    response.writeHead(404, { 'Content-Type': 'text/plain' });
    response.end('Client not built yet. Run: npm run build');
    return;
  }

  // Vite gives built assets hashed names, so they can be cached forever.
  // index.html must never be cached, so players always get the newest build.
  const isHashedAsset = target.includes(`${sep}assets${sep}`);
  response.writeHead(200, {
    'Content-Type': CONTENT_TYPES[extname(target)] ?? 'application/octet-stream',
    'Cache-Control': isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  response.end(request.method === 'HEAD' ? undefined : body);
}
