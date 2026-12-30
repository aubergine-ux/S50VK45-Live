const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { Feed } = require('../src/feed');
const { createServer } = require('../src/server');

const call = (port, path, { method = 'GET', headers = {} } = {}) =>
  new Promise((resolve, reject) => {
    const req = http.request({ port, path, method, headers, host: '127.0.0.1' }, (res) => {
      res.once('data', (d) => {
        resolve({ status: res.statusCode, body: d.toString() });
        req.destroy();
      });
      res.once('end', () => resolve({ status: res.statusCode, body: '' }));
    });
    req.on('error', reject);
    req.end();
  });

test('server', async (t) => {
  const feed = new Feed();
  const server = createServer(feed);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });

  await t.test('serves the screen', async () => {
    assert.match((await call(port, '/')).body, /S50VK45-Live/);
  });
  await t.test('a new screen gets the latest values', async () => {
    feed.push({ type: 'data', d: { rpm: 700 } });
    const m = JSON.parse((await call(port, '/feed')).body.slice(6));
    assert.equal(m.d.rpm[0], 700);
  });
  await t.test('stays inside public/', async () => {
    assert.equal((await call(port, '/..%2fpackage.json')).status, 404);
    assert.equal((await call(port, '/../src/index.js')).status, 404);
  });
  await t.test('other websites can’t use it', async () => {
    const post = (headers) => call(port, '/scan', { method: 'POST', headers });
    assert.equal((await post({ origin: 'https://example.com' })).status, 403);
    assert.equal((await call(port, '/', { headers: { host: 'example.com' } })).status, 403);
  });
  await t.test('scan only works with a car attached', async () => {
    const scan = () => call(port, '/scan', { method: 'POST' });
    assert.equal((await scan()).status, 503);
    feed.scan = () => true;
    assert.equal((await scan()).status, 204);
  });
});
