'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const http = require('node:http');
const { socksFetch } = require('../src/core/socksfetch');

test('socksFetch: SOCKS5 → HTTP (chunked و عادی)', async () => {
  const web = http.createServer((req, res) => {
    if (req.url === '/c') { res.write('hel'); setTimeout(() => res.end('lo'), 10); } else { res.setHeader('content-length', 5); res.end('vless'); }
  });
  await new Promise((r) => web.listen(0, '127.0.0.1', r));
  const seen = [];
  const socks = net.createServer((c) => {
    c.once('data', () => { c.write(Buffer.from([5, 0])); c.once('data', (d) => {
      const hl = d[4]; seen.push(d.subarray(5, 5 + hl).toString());
      const up = net.connect(web.address().port, '127.0.0.1', () => { c.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0])); c.pipe(up); up.pipe(c); });
    }); });
  });
  await new Promise((r) => socks.listen(0, '127.0.0.1', r));
  const port = socks.address().port;
  const a = await socksFetch(`http://example.test:${web.address().port}/a`, {}, { port });
  assert.equal(await a.text(), 'vless');
  const c = await socksFetch(`http://example.test:${web.address().port}/c`, {}, { port });
  assert.equal(await c.text(), 'hello');
  assert.equal(seen[0], 'example.test');
  socks.close(); web.close();
});
