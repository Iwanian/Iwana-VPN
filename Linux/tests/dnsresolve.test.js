'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { parseResolvers, resolveHost, dnsFetch } = require('../src/core/dnsResolve');
const { Account } = require('../src/core/account');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tls-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem'), '-days', '2', '-subj', '/CN=serv.test', '-addext', 'subjectAltName=DNS:serv.test'], { stdio: 'ignore' });
const key = fs.readFileSync(path.join(dir, 'k.pem')), cert = fs.readFileSync(path.join(dir, 'c.pem'));

const startServer = () => new Promise((resolve) => {
  const seen = [];
  const s = https.createServer({ key, cert }, (req, res) => {
    seen.push({ host: req.headers.host, url: req.url });
    let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: true, echo: b, url: req.url })); });
  }).listen(0, '127.0.0.1', () => resolve({ s, port: s.address().port, seen }));
});
const fakeFactory = (map) => (servers) => ({
  resolve4: async (h) => { if (servers[0] === '9.9.9.9') throw Object.assign(new Error('t'), { code: 'ETIMEOUT' }); if (!map[h]) throw Object.assign(new Error('n'), { code: 'ENOTFOUND' }); return map[h]; },
  resolve6: async () => { throw Object.assign(new Error('n'), { code: 'ENODATA' }); },
});

test('ریزالورها: اعتبارسنجی و نرمال‌سازی', () => {
  const r = parseResolvers('1.1.1.1\n8.8.8.8:5353, [2606:4700:4700::1111]:53 ; 1.1.1.1 abc 127.0.0.1 300.1.1.1');
  assert.deepEqual(r.resolvers, ['1.1.1.1', '8.8.8.8:5353', '2606:4700:4700::1111']);
  assert.deepEqual(r.bad, ['abc', '127.0.0.1', '300.1.1.1']);
});

test('resolveHost: ریزالور خراب رد می‌شود؛ IP محلی/خصوصی (پاسخ مسموم) نادیده؛ همه شکست → خطا', async () => {
  const f = fakeFactory({ 'serv.test': ['10.10.34.35', '104.18.2.2'], 'bad.test': ['127.0.0.1'] });
  assert.deepEqual(await resolveHost('serv.test', ['9.9.9.9', '1.1.1.1'], { resolverFactory: f }), ['104.18.2.2']);
  await assert.rejects(resolveHost('bad.test', ['1.1.1.1'], { resolverFactory: f }), { code: 'dns_resolve_failed' });
  await assert.rejects(resolveHost('serv.test', ['9.9.9.9'], { resolverFactory: f }), { code: 'dns_timeout' });
});

test('dnsFetch: اتصال به IP پاسخ ریزالور با Host و SNI همان دامنه و اعتبارسنجی گواهی', async () => {
  const { s, port, seen } = await startServer();
  try {
    // پاسخ ریزالور ۱۲۷.۰.۰.۱ است ولی برای تست مستقیم IP را در lookup نگه می‌داریم: از یک IP «عمومی» ساختگی استفاده نمی‌شود،
    // پس resolveHost را دور می‌زنیم و فقط درستیِ request را با ca و servername می‌سنجیم.
    const r = await dnsFetch(`https://serv.test:${port}/v1/x?q=1`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"a":1}' }, { resolvers: ['1.1.1.1'], resolverFactory: fakeFactory({ 'serv.test': ['93.184.216.34'] }), ca: cert, ipOverride: '127.0.0.1' });
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { ok: true, echo: '{"a":1}', url: '/v1/x?q=1' });
    assert.equal(seen[0].host, `serv.test:${port}`);
  } finally { s.close(); }
});

test('fragFetch: ClientHello تکه‌شده هم کار می‌کند (ارسال بدنه، SNI/Host درست، چند بدنهٔ پیاپی)', async () => {
  const { fragFetch } = require('../src/core/dnsResolve');
  const { s, port, seen } = await startServer();
  try {
    for (let i = 0; i < 3; i++) {
      const r = await fragFetch(`https://serv.test:${port}/v1/x?q=${i}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"a":1}' }, { ips: ['127.0.0.1'], ca: cert });
      assert.equal(r.status, 200);
      assert.deepEqual(await r.json(), { ok: true, echo: '{"a":1}', url: `/v1/x?q=${i}` });
    }
    assert.equal(seen[0].host, `serv.test:${port}`);
    await assert.rejects(fragFetch(`https://serv.test:${port}/`, {}, { ips: ['127.0.0.1'] })); // بدون CA رد شود
  } finally { s.close(); }
});

test('dnsFetch: گواهی نامعتبر (CA ندادن) رد می‌شود', async () => {
  const { s, port } = await startServer();
  try {
    await assert.rejects(dnsFetch(`https://serv.test:${port}/`, {}, { resolvers: ['1.1.1.1'], resolverFactory: fakeFactory({ 'serv.test': ['93.184.216.34'] }), ipOverride: '127.0.0.1' }));
  } finally { s.close(); }
});

test('Account: حالت DNS اول ریزالور کاربر؛ شکست → مسیر عادی؛ مسیر عادی شکست → DNS؛ دلیل خطا', async () => {
  const user = fs.mkdtempSync(path.join(os.tmpdir(), 'acc-'));
  const calls = [];
  const normal = async (url) => { calls.push('normal'); if (normal.fail) throw Object.assign(new Error('x'), { cause: { code: 'ENOTFOUND' } }); return new Response('{"mode":"NORMAL"}', { status: 200 }); };
  const acc = new Account({ userData: user, appVersion: '0.8.0', apiUrl: 'https://serv.test', fetchImpl: normal });
  acc.online = true;
  acc.load();
  acc.resolvers = ['1.1.1.1'];
  acc.dnsOpts = { resolverFactory: fakeFactory({ 'serv.test': ['93.184.216.34'] }), ipOverride: '127.0.0.1', ca: cert };
  // سرور
  const { s, port } = await startServer();
  acc.apiUrl = `https://serv.test:${port}`;
  try {
    acc.dnsFirst = true;
    await acc.status();
    assert.equal(acc.via, 'dns');
    assert.deepEqual(calls, []);
    acc.dnsOpts = { resolverFactory: fakeFactory({}), ipOverride: '127.0.0.1', ca: cert }; // ریزالور جواب نمی‌دهد
    await acc.status();
    assert.equal(acc.via, 'api');
    assert.equal(calls.length, 1);
    acc.dnsFirst = false; normal.fail = true;
    acc.dnsOpts = { resolverFactory: fakeFactory({ 'serv.test': ['93.184.216.34'] }), ipOverride: '127.0.0.1', ca: cert };
    await acc.status();
    assert.equal(acc.via, 'dns');
    acc.resolvers = [];
    await assert.rejects(acc._call('GET', '/v1/status', null, false), { code: 'api_unreachable', detail: 'dns' });
  } finally { s.close(); }
});
