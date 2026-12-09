'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Account } = require('../src/core/account');
const { Engine } = require('../src/core/engine');

// ورکر واقعی (از پروژهٔ API) با KV و گیت‌هابِ ساختگی
let mk;
const load = async () => {
  if (mk) return mk;
  const h = await import('../../iwana-api/tests/helpers.js');
  const worker = (await import('../../iwana-api/src/index.js')).default;
  mk = { makeWorld: h.makeWorld, worker };
  return mk;
};
const LINK = (n) => `vless://11111111-2222-3333-4444-555555555555@h${n}.example.com:443?type=tcp&security=tls&sni=h${n}.example.com#n${n}`;
const FILES_MAP = { 'Iwana.txt': [1, 2, 3].map(LINK).join('\n') + '\n', 'Send.txt': LINK(4) + '\n', 'DNS.txt': '\n', 'Telegram.txt': LINK(5) + '\n', 'VPN.txt': 'https://github.com/Iwanian/Sub/blob/main/Telegram.txt - تلگرامی\nhttps://github.com/Other/Repo/blob/dev/x/list.txt - سرور دیگر\nجنک\n' };
const { parseRepoUrl } = require('../src/core/source');
const key = (f) => { if (!/^https:/.test(f)) return f; const t = parseRepoUrl(f); return t.o === 'Iwanian' ? t.path : t.o + '/' + t.path; };
const fakeSource = (files = FILES_MAP) => ({
  text: async (f) => { f = key(f); if (f === 'Other/x/list.txt') return LINK(9) + '\n'; if (!(f in files)) throw new Error('nf'); return files[f]; },
  bytes: async (f) => { if (!(f in files)) throw new Error('nf'); return Buffer.from(files[f]); },
  list: async (d) => Object.keys(files).filter((k) => k.startsWith(d + '/')).map((k) => ({ name: k.slice(d.length + 1), size: files[k].length })),
});
async function setup(version = '0.2.0') {
  const { makeWorld, worker } = await load();
  const w = makeWorld({ keys: 'APP-KEY-0001\n' });
  await w.setup();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-'));
  const fetchImpl = (url, init) => worker.fetch(new Request(url, init), w.env);
  const acc = new Account({ userData: dir, appVersion: version, apiUrl: 'https://x.test', fetchImpl });
  acc.load();
  acc.online = true;
  acc.frag = false;
  return { w, acc, dir, fetchImpl };
}

test('بدون کلید و محدودیت: همهٔ دسته‌ها (حتی مستر دی‌ان‌اس)', async () => {
  const { w, acc } = await setup();
  await acc.ensureSession();
  assert.deepEqual(acc.info.sessionLimit, { limited: false });
  acc.source = fakeSource();
  const r = await acc.fetchGroups();
  // ایوانا = Iwana.txt (۳ خط)؛ مستر دی‌ان‌اس خالی؛ تلگرامی؛ و یک سرور پویا (تکراری Telegram.txt حذف می‌شود)
  assert.deepEqual(r.groups.map((g) => g.label), ['ایوانا', 'تلگرامی', 'سرور دیگر']);
  assert.equal(r.groups[0].lines.length, 3);
  assert.match(r.groups[2].id, /^vpn_/);
  w.restore();
});

test('نسخهٔ منسوخ → update_required با لینک', async () => {
  const { w, acc } = await setup('0.1.0');
  await w.admin('POST', '/admin/config', { versions: { min: '0.2.0', url: 'https://example.com/get' } });
  await assert.rejects(acc.ensureSession(), { code: 'update_required' });
  assert.equal(acc.info.update.url, 'https://example.com/get');
  assert.ok(acc.allowedLinks().has('https://example.com/get'));
  w.restore();
});

test('گزارش دستگاه و مصرف به ورکر؛ «منابع ما» با لینک‌های مجاز', async () => {
  const { w, acc } = await setup('0.5.0');
  await acc.ensureSession();
  await acc.endSession('iwana', 120, 1000, 9000);
  await w.admin('POST', '/admin/config', { resources: 'کانال | https://t.me/iwana\nمتن' });
  assert.equal(await acc.resources(), 'کانال | https://t.me/iwana\nمتن');
  assert.ok(acc.allowedLinks().has('https://t.me/iwana'));
  const s = (await w.admin('GET', '/admin/stats')).data;
  assert.equal(s.devices.total, 1);
  assert.equal(s.devices.by_app['0.5.0'], 1);
  assert.deepEqual(s.totals, { sessions: 1, seconds: 120, up: 1000, down: 9000 });
  w.restore();
});

test('موتور: دسته انتخاب می‌شود، کانفیگ‌ها تصادفی تست می‌شوند؛ ناسالم‌ها گزارش می‌شوند', async () => {
  const { w, dir, fetchImpl } = await setup();
  const eng = new Engine({ userData: dir, binDir: dir, appVersion: '0.2.0', fetchImpl });
  eng.account.load();
  eng.account.frag = false;
  eng.account.source = fakeSource();
  const r = await eng.refreshSub();
  assert.equal(r.ok, true);
  assert.deepEqual(eng.groups.map((g) => g.label), ['ایوانا', 'تلگرامی', 'سرور دیگر']);
  assert.ok(eng.servers.every((s) => s.raw && s.group));
  // ساختگی: یک کانفیگ سالم و بقیه ناسالم
  const g = eng.settings.group;
  eng.servers = ['a', 'b', 'c'].map((x, i) => ({ id: 'id' + x, group: g, raw: 'vless://' + x, server: 'h', port: 1, protocol: 'vless' }));
  eng.groups = [{ id: g, label: 'گروه', count: 3 }];
  eng._realPing = async (s) => { if (s.id === 'ida') { await new Promise((r) => setTimeout(r, 30)); return 80; } return null; };
  eng._tryServer = async () => 80;
  const reports = [];
  eng.account.reportFailed = async (cat, lines) => reports.push([cat, lines.sort()]);
  await eng.connect(g);
  assert.equal(eng.state.phase, 'connected');
  assert.equal(eng.state.serverId, 'ida');
  assert.deepEqual(reports, [[g, ['vless://b', 'vless://c']]]);
  // بدون هیچ کانفیگ سالم: گزارش نمی‌دهیم (شاید اینترنت خود کاربر قطع است)
  reports.length = 0; eng.state = { ...eng.state, phase: 'idle' };
  eng._realPing = async () => null; eng.settings.lastGood = {};
  await eng.connect(g);
  assert.equal(eng.state.phase, 'error');
  assert.equal(reports.length, 0);
  await eng.shutdown(); w.restore();
});


test('صف گزارش: کشور کانفیگ و کانفیگ قطع با همان مسیر ارسال می‌شود و بعد خالی است', async () => {
  const { w, dir, fetchImpl } = await setup();
  const eng = new Engine({ userData: dir, binDir: dir, appVersion: '0.2.0', fetchImpl });
  eng.account.load();
  eng.account.frag = false;
  eng.account.source = fakeSource();
  eng.account.online = true;
  await eng.refreshSub();
  eng.account.queueRegion('iwana', 'vless://a', 'DE');
  eng.account.q.failed.iwana = ['vless://zzz'];
  await eng.account.flushReports();
  assert.deepEqual(eng.account._q().regions, {});
  assert.deepEqual(eng.account._q().failed, {});
  assert.deepEqual((await w.admin('GET', '/admin/stats')).data.regions, { DE: 1 });
  w.restore();
});
