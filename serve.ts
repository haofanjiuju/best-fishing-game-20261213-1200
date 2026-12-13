// serve.ts — play The Last Light on Stillwater locally.
// A minimal static server for game/ (Node 22, standard library only):
//   node serve.ts [--port 8080]
// then open the printed address in a desktop browser. The game itself makes
// no network requests; this only hands its files to your own browser.

import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameRoot = resolve(fileURLToPath(new URL('./game', import.meta.url)));
const portArg = process.argv.indexOf('--port');
const requestedPort = portArg === -1 ? 8080 : Number(process.argv[portArg + 1]);
const port = Number.isInteger(requestedPort) && requestedPort > 0 && requestedPort < 65536
  ? requestedPort
  : 8080;

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function stillwaterFile(pathname: string): string | null {
  const withIndex = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
  const file = resolve(join(gameRoot, normalize(withIndex)));
  if (file !== gameRoot && !file.startsWith(gameRoot + sep)) return null;
  try {
    return statSync(file).isFile() ? file : null;
  } catch {
    return null;
  }
}

createServer((request, response) => {
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  } catch {
    response.writeHead(400).end('bad request');
    return;
  }
  const file = stillwaterFile(pathname);
  if (!file) {
    response.writeHead(404).end('not found on Stillwater');
    return;
  }
  response.writeHead(200, {
    'content-type': CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': statSync(file).size,
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1', () => {
  console.log(`The Last Light on Stillwater is on http://localhost:${port}`);
});
