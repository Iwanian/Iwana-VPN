'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { pingViaHttpProxy } = require('../src/core/netcheck');

test('پینگ: GET ساده generate_204 از داخل پروکسی HTTP', async () => {
  const seen = [];
  const srv = http.createServer((req, res) => { seen.push(req.url); res.statusCode = 204; res.end(); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const ms = await pingViaHttpProxy(srv.address().port, 2000);
  srv.close();
  assert.ok(ms >= 0 && ms < 2000);
  assert.ok(seen.every((u) => /^http:\/\/(www\.gstatic\.com|cp\.cloudflare\.com)\/generate_204$/.test(u)));
});
