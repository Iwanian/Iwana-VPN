'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Engine } = require('../src/core/engine');

test('کانفیگ شخصی و ساب شخصی: چسباندن، ساب base64، حذف، ماندگاری؛ گزارش به ورکر نمی‌رود', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cu-'));
  const body = Buffer.from('vless://u1@h1.test:443?security=tls#a\ntrojan://pw@h2.test:443#b\n').toString('base64');
  const fetchImpl = async (url) => (String(url).startsWith('https://sub.test') ? new Response(body, { status: 200 }) : new Response('nope', { status: 404 }));
  const eng = new Engine({ userData: dir, binDir: dir, appVersion: '0.7.0', fetchImpl });
  eng.account.load();
  const r = eng.addClipboard('سلام\nvless://u9@h9.test:443?security=tls#z\njunk\nvless://u9@h9.test:443?security=tls#z');
  assert.equal(r.added, 1);
  assert.throws(() => eng.addClipboard('هیچ لینکی نیست'), { code: 'no_valid_config' });
  const s = await eng.addSub('https://sub.test/abc', 'ساب من');
  assert.equal(s.count, 2);
  await assert.rejects(eng.addSub('http://sub.test/abc'), { code: 'bad_sub_url' });
  await assert.rejects(eng.addSub('https://127.0.0.1/x'), { code: 'bad_sub_url' });
  await assert.rejects(eng.addSub('https://other.test/x'), { code: 'sub_fetch_failed' });
  assert.deepEqual(eng.groups.map((g) => [g.id, g.label, g.count]), [['my', 'کانفیگ‌های شخصی', 1], ['sub-1', 'ساب من', 2]]);
  assert.ok(eng.servers.filter((x) => x.group === 'sub-1').length === 2);
  // ماندگار
  const eng2 = new Engine({ userData: dir, binDir: dir, appVersion: '0.7.0', fetchImpl });
  await eng2.init();
  assert.deepEqual(eng2.groups.map((g) => g.id), ['my', 'sub-1']);
  // اتصال به گروه شخصی: گزارش ناسالم‌ها به ورکر ندارد
  const reports = [];
  eng2.account.reportFailed = async (...a) => reports.push(a);
  eng2.account.startSession = async () => ({});
  eng2._realPing = async (x) => (x.raw.includes('h1.') ? 50 : null);
  eng2._tryServer = async () => 50;
  await eng2.connect('sub-1');
  assert.equal(eng2.state.phase, 'connected');
  assert.equal(reports.length, 0);
  eng2.removeCustom('sub-1');
  assert.deepEqual(eng2.groups.map((g) => g.id), ['my']);
  await eng2.shutdown();
});

test('اتصال: اگر هیچ‌کدام از کانفیگ‌های سرور انتخابی وصل نشد، سرور بعدی؛ گزارش هر سرور جدا', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-'));
  const eng = new Engine({ userData: dir, binDir: dir, appVersion: '0.8.0', fetchImpl: async () => { throw new Error('x'); } });
  eng.account.load();
  const mk = (g, n) => Array.from({ length: n }, (_, i) => ({ id: g + i, group: g, raw: `vless://${g}${i}`, protocol: 'vless' }));
  eng.servers = [...mk('a', 3), ...mk('b', 3), ...mk('c', 2), { id: 'm1', group: 'my', raw: 'vless://m1', protocol: 'vless' }];
  eng.groups = [{ id: 'auto' }, { id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'my' }];
  eng.account.startSession = async () => ({});
  const reports = [];
  eng.account.reportFailed = async (c, l) => reports.push([c, l.length]);
  eng._realPing = async (s) => { const ms = s.group === 'c' && s.id === 'c1' ? 40 : s.group === 'b' && s.id === 'b0' ? 10 : null; if (ms) await new Promise((r) => setTimeout(r, 30)); return ms; };
  let tried = [];
  eng._tryServer = async (s) => { tried.push(s.id); if (s.group === 'b') throw Object.assign(new Error('x'), { code: 'no_traffic' }); return 30; };
  // سرور مشخص: فقط خودش؛ پیدا نشد → خطای «در این سرور پیدا نکردم» و سراغ سرور دیگر نمی‌رود
  await eng.connect('a');
  assert.equal(eng.state.phase, 'error');
  assert.equal(eng.state.error, 'server_empty');
  tried = [];
  await eng.connect('auto');
  assert.equal(eng.state.phase, 'connected');
  assert.equal(eng.state.serverId, 'c1');
  assert.equal(eng.state.activeGroup, 'c');
  assert.deepEqual(tried, ['b0', 'c1']); // a: همه مرده، b: زنده ولی وصل نشد، c: وصل شد
  assert.deepEqual(reports.map((r) => r[0]).sort(), ['a', 'b', 'c']); // «خودکار» همه را یک‌جا تست می‌کند؛ چون جایی سالم بود (اینترنت مشکل ندارد)، کانفیگ‌های مردهٔ هر سرور جدا گزارش می‌شود
  // شخصی: فقط خودش
  await eng.disconnect();
  eng._realPing = async () => null; eng.settings.lastGood = {};
  await eng.connect('my');
  assert.equal(eng.state.phase, 'error');
  await eng.shutdown();
});
