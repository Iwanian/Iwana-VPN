'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseLink, extractServers, toPublic } = require('../src/core/parser');
const { buildXrayConfig } = require('../src/core/xrayConfig');
const { MasterDnsRunner, buildToml } = require('../src/core/masterdns');

const LINE = 'masterdns://bfw.d4was.com?m=1&k=aaaaaaaaa-%40BetForward-bbbbbbbbbb&r=95.80.164.6,84.241.3.33,10.233.249.52,8.8.8.8:5353,999.1.1.1#%D8%A8%D8%AA';

test('پارس masterdns:// : دامنه، روش، کلید رمزگشایی‌شده، فقط ریزالور عمومی و معتبر', () => {
  const r = parseLink(LINE);
  assert.equal(r.ok, true);
  const s = r.server;
  assert.equal(s.protocol, 'masterdns');
  assert.equal(s.domain, 'bfw.d4was.com');
  assert.equal(s.method, 1);
  assert.equal(s.key, 'aaaaaaaaa-@BetForward-bbbbbbbbbb');
  assert.deepEqual(s.resolvers, ['95.80.164.6', '84.241.3.33', '8.8.8.8:5353']); // خصوصی و نامعتبر حذف
  assert.ok(!JSON.stringify(toPublic(s)).includes('BetForward')); // کلید به رابط نمی‌رسد
});

test('masterdns: ورودی‌های نامعتبر رد می‌شوند', () => {
  assert.equal(parseLink('masterdns://bad_domain?m=1&k=x&r=1.1.1.1').ok, false);
  assert.equal(parseLink('masterdns://a.example.com?m=9&k=x&r=1.1.1.1').ok, false);
  assert.equal(parseLink('masterdns://a.example.com?m=1&r=1.1.1.1').ok, false); // کلید لازم است
  assert.equal(parseLink('masterdns://a.example.com?m=1&k=x&r=10.0.0.1').ok, false); // فقط IP خصوصی
  assert.equal(parseLink('masterdns://a.example.com?m=0&r=1.1.1.1').ok, true); // بدون رمز: کلید لازم نیست
});

test('extractServers خط masterdns را با raw نگه می‌دارد', () => {
  const r = extractServers(`# c\n${LINE}\nvless://x`);
  assert.equal(r.servers[0].raw, LINE);
});

test('Xray برای masterdns از SOCKS5 محلی عبور می‌کند', () => {
  const s = parseLink(LINE).server;
  const c = buildXrayConfig(s, { upstreamPort: 18123 });
  const ob = c.outbounds[0];
  assert.equal(ob.tag, 'proxy');
  assert.equal(ob.protocol, 'socks');
  assert.deepEqual(ob.settings.servers[0], { address: '127.0.0.1', port: 18123 });
});

test('TOML کلاینت: کلید با کاراکتر خاص امن نوشته می‌شود', () => {
  const t = buildToml({ domain: 'a.example.com', method: 3, key: 'k"e\\y@' }, 18000);
  assert.match(t, /^DOMAINS = \["a\.example\.com"\]$/m);
  assert.match(t, /^ENCRYPTION_KEY = "k\\"e\\\\y@"$/m);
  assert.match(t, /^LISTEN_PORT = 18000$/m);
});

test('کلاینت واقعی MasterDnsVPN (لینوکس): کانفیگ ساخته‌شده خوانده می‌شود و ریزالور مرده → خطای تمیز', { skip: process.platform !== 'linux' || !fs.existsSync(path.join(__dirname, '..', 'bin', 'linux', 'masterdnsvpn-client')) }, async () => {
  const s = parseLink('masterdns://a.example.com?m=1&k=abc&r=203.0.113.9').server; // آدرس مستند TEST-NET
  const run = new MasterDnsRunner({ binPath: path.join(__dirname, '..', 'bin', 'linux', 'masterdnsvpn-client'), workDir: fs.mkdtempSync(path.join(os.tmpdir(), 'mdt-')), readyTimeoutMs: 20000 });
  await assert.rejects(run.start(s, 18999), (e) => e.code === 'no_traffic' || e.code === 'core_failed');
  assert.equal(run.proc, null);
  assert.equal(run.dir, null); // فایل‌ها پاک شدند
});

test('CottenDNS: همان قالب لینک، موتور جدا', () => {
  const { parseLink } = require('../src/core/parser');
  const r = parseLink('cottendns://v.example.com?m=1&k=abc&r=8.8.8.8#x');
  assert.equal(r.ok, true);
  assert.equal(r.server.protocol, 'masterdns');
  assert.equal(r.server.engine, 'cottendns');
  assert.equal(parseLink('masterdns://v.example.com?m=1&k=abc&r=8.8.8.8').server.engine, undefined);
});

test('soar:// و mode=max → CottenMax در موتور CottenDNS', () => {
  const { parseLink } = require('../src/core/parser');
  const a = parseLink('soar://v.example.com?m=1&k=abc&r=8.8.8.8#x');
  assert.equal(a.ok, true); assert.equal(a.server.engine, 'cottendns'); assert.equal(a.server.max, true);
  const b = parseLink('cottendns://v.example.com?m=1&k=abc&r=8.8.8.8&mode=max');
  assert.equal(b.server.max, true);
  assert.equal(parseLink('stormdns://v.example.com?m=1&k=abc&r=8.8.8.8&mode=max').server.max, undefined);
});

test('soar:// پروفایل base64 (Soar اصلی با کلید عمومی)', () => {
  const { parseLink } = require('../src/core/parser');
  const prof = { profile: { resolvers: ['1.1.1.1', '8.8.8.8'], server: { domain: 'abc.soar.example.download', public_key: 'GWZkcRUQ+Pxj2q2utJfYDWg0GgNGp2nkU2cyPO2JMT0=' }, soarSettings: { discovery: true, country: 'IR' } }, schema: 'whitedns.profile', version: 1 };
  const link = 'soar://' + Buffer.from(JSON.stringify(prof)).toString('base64');
  const r = parseLink(link);
  assert.equal(r.ok, true);
  assert.equal(r.server.engine, 'soar');
  assert.deepEqual(r.server.resolvers, ['1.1.1.1', '8.8.8.8']);
  assert.equal(r.server.discovery, true);
  prof.profile.server.public_key = 'short';
  assert.equal(parseLink('soar://' + Buffer.from(JSON.stringify(prof)).toString('base64')).ok, false);
});
