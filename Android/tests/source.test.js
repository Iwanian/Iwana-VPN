'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Source, RAW } = require('../src/core/source');
const { Account } = require('../src/core/account');

const resp = (body, status = 200, headers = {}) => new Response(body, { status, headers });
const mkSource = (fetch, extra = {}) => new Source({ fetch, resolvers: [], dnsFirst: false, frag: false, dnsOpts: {}, ...extra });

test('source: ریپوی گیت‌هاب (raw) اول؛ سریع و بدون میرور', async () => {
  const calls = [];
  const s = mkSource(async (u) => { calls.push(u); return resp('vless://a\n'); });
  assert.equal(await s.text('Iwana.txt'), 'vless://a\n');
  assert.ok(calls[0].startsWith(RAW + 'Iwana.txt'));
  assert.equal(calls.length, 1);
});

test('source: raw شکست → میرور scorpian.ir (/repos/o/r/blob/path)؛ صفحهٔ HTML رد می‌شود', async () => {
  const calls = [];
  const s = mkSource(async (u) => { calls.push(u); if (u.startsWith('https://raw.githubusercontent.com')) throw new Error('blocked'); return resp('vless://mirror\n'); });
  assert.equal(await s.text('Iwana.txt'), 'vless://mirror\n');
  assert.ok(calls.includes('https://scorpian.ir/raw/Iwanian/Sub/main/Iwana.txt'));
  await assert.rejects(mkSource(async () => resp('')) ._buf(resp('<!doctype html><html>login</html>'), 1000), { code: 'not_data' });
});

test('آدرس گیت‌هاب blob/tree/raw → raw و میرور؛ میزبان بیگانه رد می‌شود', () => {
  const { parseRepoUrl, resolveTarget, parseVpnList } = require('../src/core/source');
  const t = resolveTarget('https://github.com/Iwanian/Sub/blob/main/Telegram.txt');
  assert.equal(t.raw, 'https://raw.githubusercontent.com/Iwanian/Sub/main/Telegram.txt');
  assert.equal(t.mirror, 'https://scorpian.ir/raw/Iwanian/Sub/main/Telegram.txt');
  assert.equal(parseRepoUrl('https://raw.githubusercontent.com/a/b/dev/x/y.txt').path, 'x/y.txt');
  assert.equal(parseRepoUrl('https://evil.com/a/b/blob/main/x'), null);
  assert.equal(parseRepoUrl('https://github.com/a/b/blob/main/../x'), null);
  const l = parseVpnList('https://github.com/Iwanian/Sub/blob/main/A.txt - الف\nbad line\nhttps://github.com/Iwanian/Sub/blob/main/A.txt - تکرار');
  assert.deepEqual(l.map((x) => x.name), ['الف']);
});

test('source: فهرست پوشه از API گیت‌هاب؛ پوشه‌ها حذف می‌شوند', async () => {
  const s = mkSource(async () => resp(JSON.stringify([{ name: 'a.png', type: 'file', size: 10 }, { name: 'sub', type: 'dir', size: 0 }, { name: 'a.txt', type: 'file', size: 5 }])));
  assert.deepEqual(await s.list('pic'), [{ name: 'a.png', size: 10 }, { name: 'a.txt', size: 5 }]);
});

test('تبلیغات: فقط عکسی که txt هم‌نام با لینک https دارد؛ عکس به data URI', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ad-'));
  const acc = new Account({ userData: dir, appVersion: '0.1.0', apiUrl: 'https://x.test', fetchImpl: async () => resp('') });
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const files = { 'pic/a.png': PNG, 'pic/a.txt': Buffer.from('https://example.com/offer\nextra'), 'pic/b.jpg': PNG, 'pic/c.png': PNG, 'pic/c.txt': Buffer.from('http://insecure.example') };
  acc.source = {
    list: async () => Object.keys(files).map((k) => ({ name: k.slice(4), size: files[k].length })),
    text: async (f) => files[f].toString('utf8'),
    bytes: async (f) => files[f],
  };
  assert.equal(await acc.loadAds(), 1);
  assert.equal(acc.info.ads.items[0].link, 'https://example.com/offer');
  assert.ok(acc.info.ads.items[0].image.startsWith('data:image/png;base64,'));
  assert.ok(acc.allowedLinks().has('https://example.com/offer'));
});

test('ورکر وقتی متصل نیستیم فعال نیست (فراخوانی نمی‌شود)', async () => {
  let n = 0;
  const acc = new Account({ userData: fs.mkdtempSync(path.join(os.tmpdir(), 'of-')), appVersion: '0.1.0', apiUrl: 'https://x.test', fetchImpl: async () => { n++; return resp('{}'); } });
  await assert.rejects(acc.ensureSession(), { code: 'offline' });
  await acc.flushReports();
  assert.equal(n, 0);
});

test('کانفیگ دی‌ان‌اس بدون ریزالور از Resolver.txt پر می‌شود', () => {
  const { fillResolvers } = require('../src/core/source');
  const R = ['1.1.1.1', '8.8.8.8:53'];
  assert.equal(fillResolvers('masterdns://v.example.com?m=1&k=abc#x', R), 'masterdns://v.example.com?m=1&k=abc&r=@shared#x');
  assert.equal(fillResolvers('cottendns://v.example.com?m=1&k=abc&r=9.9.9.9', R), 'cottendns://v.example.com?m=1&k=abc&r=9.9.9.9');
  assert.equal(fillResolvers('vless://a@b:1', R), 'vless://a@b:1');
  const { parseLink } = require('../src/core/parser');
  assert.equal(parseLink(fillResolvers('stormdns://v.example.com?m=1&k=abc', R)).ok, true);
  const prof = { profile: { resolvers: [], server: { domain: 'a.soar.example.download', public_key: 'GWZkcRUQ+Pxj2q2utJfYDWg0GgNGp2nkU2cyPO2JMT0=' } } };
  const r = parseLink(fillResolvers('soar://' + Buffer.from(JSON.stringify(prof)).toString('base64'), R));
  assert.equal(r.ok, true); assert.equal(r.server.shared, true);
});

test('source: میرور داخلی صفحهٔ HTML بدهد، متن فایل از آن استخراج می‌شود', async () => {
  const html = '<!doctype html><html><body><nav>ورود</nav><table><tr><td class="code">vless://a@h:1?x=1&amp;y=2#n</td></tr><tr><td>vmess://zzz</td></tr></table></body></html>';
  const s = mkSource(async (u) => { if (u.includes('raw.githubusercontent')) throw new Error('blocked'); return resp(html); }, { updMode: 'mirror' });
  assert.equal(await s.text('Iwana.txt'), 'ورود\nvless://a@h:1?x=1&y=2#n\nvmess://zzz\n');
});
