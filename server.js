// Read-only: visitors can look at the sweater, never make Nani work.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const FILES = {
  '/': ['public/index.html', 'text/html; charset=utf-8'],
  '/app.js': ['public/app.js', 'text/javascript'],
  '/pattern.js': ['public/pattern.js', 'text/javascript'],
  '/style.css': ['public/style.css', 'text/css'],
  '/sweater.json': ['data/sweater.json', 'application/json'],
};
createServer(async (req, res) => {
  const hit = Object.hasOwn(FILES, req.url.split('?')[0]) && FILES[req.url.split('?')[0]];
  try {
    if (!hit) throw 0;
    const body = await readFile(new URL(hit[0], import.meta.url));
    res.writeHead(200, {
      'content-type': hit[1], 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
    }).end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(process.env.PORT || 8080, '0.0.0.0');
