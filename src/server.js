const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

// Serves the screen and a live event stream, to this computer only.
function createServer(feed) {
  const clients = new Set();
  feed.on('message', (m) => {
    for (const c of clients) c.write(`data: ${JSON.stringify(m)}\n\n`);
  });

  return http.createServer((req, res) => {
    const end = (code) => {
      res.writeHead(code);
      res.end();
    };
    const host = req.headers.host || '';
    if (!/^(localhost|127\.0\.0\.1):\d+$/.test(host)) return end(403);
    const { pathname } = new URL(req.url, 'http://localhost');

    if (req.method === 'POST') {
      const { origin } = req.headers;
      if (origin && origin !== `http://${host}`) return end(403);
      if (pathname !== '/scan') return end(404);
      return end(feed.scan() ? 204 : 503);
    }
    if (req.method !== 'GET') return end(405);

    if (pathname === '/feed') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
      res.write(`data: ${JSON.stringify(feed.snapshot())}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }

    const file = path.join(ROOT, pathname === '/' ? 'index.html' : pathname);
    const type = TYPES[path.extname(file)];
    if (!type || !file.startsWith(ROOT + path.sep) || !fs.existsSync(file)) return end(404);
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

module.exports = { createServer };
