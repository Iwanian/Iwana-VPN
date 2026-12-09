'use strict';
// نسخهٔ اندروید: «همان موتور دسکتاپ» (src/core/engine.js) داخل WebView، با لایهٔ بومی Kotlin به‌جای ویندوز:
// فایل‌ها، پردازه‌ها (هسته‌های DNS/Psiphon/sing-box)، Xray + VpnService و شبکه از راه پل بومی.
const { Engine } = require('../../src/core/engine');
const { call, sync, nativeFetch } = require('./shims/native');

const APP_REPO = 'Iwanian/Iwana-VPN';

globalThis.__IWANA_TUN_MTU = 1400; // MTU کمی کوچک‌تر: بسته‌های بزرگ روی شبکه‌های موبایل کمتر گم می‌شوند و قطع‌ووصل کم می‌شود

class AndroidEngine extends Engine {
  constructor() {
    const info = JSON.parse(sync('nativeInfo'));
    super({ userData: info.files, binDir: info.native, appVersion: sync('appVersion'), vault: null, fetchImpl: nativeFetch, downloadsDir: info.cache });
    this.native = info;
    this._pickFastest = true;
    // اتصال سریع‌تر: دستهٔ تست بزرگ‌تر، مهلت کوتاه‌تر و انتخاب زودتر از بین کانفیگ‌های سالم
    this._batch = 8; this._testMs = 2500; this._enoughOk = 1; this._graceMs = 400;
    this.soarBin = info.native + '/libsoar.so';
  }
  /** هسته‌ها همراه APK‌اند (lib*.so در پوشهٔ کتابخانهٔ برنامه) */
  _applyCores() {
    const n = this.native || JSON.parse(sync('nativeInfo'));
    this.binPath = n.native + '/libxray-none.so';
    this.assetDir = n.files;
    this.mdBin = n.native + '/libmasterdns.so';
    this.cdBin = n.native + '/libcottendns.so';
    this.sdBin = n.native + '/libstormdns.so';
    this.sbBin = sync('fsExists', n.native + '/libsingbox.so') === '1' ? n.native + '/libsingbox.so' : null;
  }
  async _readCoreVersion() { this.coreVersion = sync('xrayVersion') || null; }
  async init() { await super.init(); this.coreVersion = sync('xrayVersion') || null;
    this._syncNativePrefs(); this._recoverUsage(); this._restoreSession(); try { this._geoOk = sync('geoOk') === '1'; } catch (e) { this._geoOk = false; } }
  /** برنامه وقتی تونل در حال اجراست بسته شده بود (حالت «با قطع اتصال بسته نشود») و دوباره باز شد: وضعیت «متصل» را برمی‌گردانیم تا دکمهٔ قطع کار کند */
  /** مصرفِ نشستی که برنامه در آن بسته شد (سرویس خودش ذخیره کرده) به آمار اضافه می‌شود */
  _recoverUsage() {
    try {
      if (sync('vpnActive') === '1') return;
      const [s, u, d, t] = String(sync('takeSess') || '').split(',').map(Number);
      const sec = ((t || Date.now()) - s) / 1000;
      if (!s || !(u || d)) return;
      this.usage.add({ sec: Math.max(0, Math.min(sec, 86400)), up: u || 0, dn: d || 0 }, s);
    } catch (e) { /* بی‌خطر */ }
  }
  _restoreSession() {
    try {
      if (sync('vpnActive') !== '1') return;
      const st = JSON.parse(sync('getLastConn') || 'null');
      this._set({ phase: 'connected', serverId: st && st.serverId || null, activeGroup: st && st.activeGroup || null, region: st && st.region || null, ping: st && st.ping || null, since: st && st.since || Date.now(), error: null });
    } catch (e) { /* بی‌خطر */ }
  }
  _onConnected(...a) {
    super._onConnected(...a);
    this._bytes = null; clearInterval(this._snapT); this._snapT = setInterval(() => this._snapBytes(), 4000);
    const s = this.state;
    try { sync('setLastConn', JSON.stringify({ serverId: s.serverId, activeGroup: s.activeGroup, region: s.region, ping: s.ping, since: s.since })); } catch (e) { /* ignore */ }
  }
  async _teardown() {
    clearInterval(this._snapT);
    await this._snapBytes(); // پیش از بستن تونل (بعدش شمارنده‌ها صفر می‌شوند)
    // آیکن «کلید» VPN فوراً برداشته شود: تونل پیش از کارهای کُند پاک‌سازی بسته می‌شود
    try { if (sync('vpnActive') === '1') call('vpnStop').catch(() => {}); } catch (e) { /* ignore */ }
    await super._teardown();
    // بعد از بازگردانی نشست، رانر خودش «بالا» نیست؛ تونل را مستقیم می‌بندیم
    try { if (sync('vpnActive') === '1') await call('vpnStop'); } catch (e) { /* ignore */ }
    try { sync('setLastConn', ''); } catch (e) { /* ignore */ }
  }
  /** تنظیماتی که اعلان/تایل (بخش بومی، بدون صفحه) هم باید بداند */
  _syncNativePrefs() { try { sync('setExitOnDisconnect', this.settings.exitOnDisconnect ? '1' : '0'); } catch (e) { /* نسخهٔ قدیمی پل */ } }
  setSettings(patch) { const r = super.setSettings(patch); this._syncNativePrefs(); return r; }
  /** آمار مصرف از خود Xray (کتابخانهٔ Go) */
  _readLive() {
    return call('stats').then((r) => ({ up: r.ok ? Number(r.up) || 0 : 0, down: r.ok ? Number(r.down) || 0 : 0 }));
  }
  /** شمارنده‌ها با بسته‌شدن تونل صفر می‌شوند؛ پس هنگام اتصال هر چند ثانیه یک‌بار ذخیره می‌شوند و در قطع از همان آخرین مقدار استفاده می‌شود */
  async _snapBytes() { try { const r = await this._readLive(); if (r.up || r.down) this._bytes = r; } catch (e) { /* ignore */ } }
  async _readBytes() {
    const live = await this._readLive().catch(() => ({ up: 0, down: 0 }));
    const b = live.up || live.down ? live : (this._bytes || { up: 0, down: 0 });
    this._bytes = null;
    return b;
  }
  /** آزمایش خودکار: هرکدام از لایه‌ها که خراب باشد در گزارش پیداست */
  /** قطع فوری: آمار را بخوان، گزارش پایان نشست را در پس‌زمینه بفرست (منتظرش نمان) */
  async _flushUsage() {
    const t = this._usage; this._usage = null;
    if (!t) return;
    const sec = (Date.now() - t.since) / 1000;
    const { up, down } = await this._readBytes();
    this._apiPort = 0;
    if (sec >= 5) this.usage.add({ sec, up, dn: down });
    try { sync('clearSess'); } catch (e) { /* ignore */ }
    this.emit('usage', this.usage.summary());
    this.account.endSession(t.category, sec, up, down).catch(() => {});
  }
  async selfTest() {
    const out = [], n = this.native;
    const step = async (name, fn) => { const t0 = Date.now(); try { out.push(`TEST ${name}: ${await fn()} (${Date.now() - t0}ms)`); } catch (e) { out.push(`TEST ${name}: FAIL ${String((e && e.message) || e).slice(0, 200)}`); } };
    await step('geo-files', async () => ['geoip.dat', 'geosite.dat'].map((f) => f + '=' + sync('fsExists', n.files + '/xray/' + f)).join(' '));
    await step('direct-http', async () => { const r = await call('http', { direct: true, url: 'https://cp.cloudflare.com/generate_204', timeout: 8000, want: 'status' }); return JSON.stringify(r); });
    await step('xray-test-instance', async () => {
      const cfg = { log: { loglevel: 'warning' }, inbounds: [{ tag: 'in', listen: '127.0.0.1', port: 24999, protocol: 'http' }], outbounds: [{ protocol: 'freedom' }] };
      const s = await call('testStart', cfg);
      if (!s.ok) return 'start-failed: ' + s.error;
      const r = await call('http', { port: 24999, url: 'https://cp.cloudflare.com/generate_204', timeout: 8000, want: 'status' });
      await call('testStop');
      return 'start-ok http=' + JSON.stringify(r);
    });
    await step('exec-masterdns', async () => {
      const cp = require('./shims/child_process');
      return await new Promise((res) => { cp.execFile(n.native + '/libmasterdns.so', ['-h'], { timeout: 4000 }, (e, so, se) => res((e ? 'err=' + (e.code || e.message) : 'ok') + ' ' + String(so || se || '').replace(/\s+/g, ' ').slice(0, 120))); });
    });
    return out;
  }
  snapshot() {
    const s = super.snapshot();
    let c = {}; try { c = JSON.parse(sync('coresInfo') || '{}'); } catch { /* */ }
    const has = (f) => sync('fsExists', this.native.native + '/' + f) === '1';
    const row = (name, f, key) => `${name}: ${has(f) ? 'همراه برنامه' + (c[key] ? ' (' + c[key] + ')' : '') : 'در این APK نیست'}`;
    s.versions.coreText = [`Xray: ${this.coreVersion || 'نامشخص'} (داخل برنامه)`, row('MasterDns', 'libmasterdns.so', 'masterdns'), row('CottenDNS', 'libcottendns.so', 'cottendns'),
      row('StormDNS', 'libstormdns.so', 'stormdns'), row('Soar', 'libsoar.so', 'soar'), row('sing-box (SSH/Hysteria)', 'libsingbox.so', 'singbox')].join(' · ') +
      ' — هسته‌ها همراه هر نسخهٔ APK بروز می‌شوند؛ برای هستهٔ تازه‌تر «بروزرسانی برنامه» را بزنید.';
    return s;
  }
  async updateCores() { const e = new Error('not_supported_android'); e.code = 'not_supported_android'; throw e; }
  async downloadAppUpdate() {
    if (!this._appRel) await this.checkAppUpdate();
    const a = this._appRel && this._appRel.asset;
    sync('openLink', (a && a.browser_download_url) || `https://github.com/${APP_REPO}/releases/latest`);
    return { path: a ? a.name : 'APK', verified: false };
  }
  /** سرویس VPN از بیرون بسته شد (کاربر از تنظیمات سیستم قطع کرد) */
  nativeVpnDied() { const r = this.runner; if (r && r.tun) r.emit('exit', 1); }
}

function install() {
  const eng = new AndroidEngine();
  globalThis.__iwanaEngine = eng;
  const wrap = (fn) => async (...a) => { try { return { ok: true, data: await fn(...a) }; } catch (e) { return { ok: false, error: e.code || 'internal_error', detail: e.detail || (e.code ? undefined : String((e && e.message) || e).slice(0, 160)) }; } };
  const ev = (name) => (cb) => { eng.on(name, cb); return () => eng.off(name, cb); };
  globalThis.__nativeVpnDied = () => eng.nativeVpnDied();
  window.iwana = {
    getState: wrap(async () => eng.snapshot()),
    refresh: wrap(() => eng.refreshSub()),
    connect: wrap((id) => eng.connect(typeof id === 'string' ? id.slice(0, 40) : null)),
    disconnect: wrap(async () => {
      const was = eng.state.phase;
      try { await eng._snapBytes(); } catch (e) { /* ignore */ }
      try { if (window.IwanaNative && window.IwanaNative.vpnStopNow) window.IwanaNative.vpnStopNow(); } catch (e) { /* ignore */ }
      if (eng.settings.exitOnDisconnect && ['connected', 'connecting'].includes(was)) setTimeout(() => { try { window.IwanaNative.exitApp(); } catch (e) { /* ignore */ } }, 1600); // سقف انتظار
      await eng.disconnect();
      // قطع توسط کاربر: تونل کامل بسته می‌شود و (اگر در «پس از اتصال» روشن باشد؛ پیش‌فرض روشن) برنامه هم بسته می‌شود
      if (eng.settings.exitOnDisconnect && ['connected', 'connecting'].includes(was)) setTimeout(() => { try { if (window.IwanaNative && window.IwanaNative.exitApp) window.IwanaNative.exitApp(); } catch (e) { /* ignore */ } }, 350);
    }),
    setSettings: wrap(async (p) => eng.setSettings(p && typeof p === 'object' ? p : {})),
    addClipboard: wrap(async () => eng.addClipboard(String(sync('clipboard') || '').slice(0, 500000))),
    addSub: wrap((u, n) => eng.addSub(String(u || ''), String(n || ''))),
    customList: wrap(async () => eng.custom.list()),
    customDetail: wrap(async (id) => eng.customDetail(id)),
    customRemoveLine: wrap(async (id, i) => eng.customRemoveLine(id, i)),
    customRename: wrap(async (id, n) => eng.customRename(id, String(n || ''))),
    customRefresh: wrap(() => eng.customRefresh()),
    customRemove: wrap(async (id) => eng.removeCustom(String(id))),
    checkApp: wrap(() => eng.checkAppUpdate()),
    feedback: wrap(async (ok) => eng.feedback(!!ok)),
    downloadApp: wrap(async () => { const r = await eng.downloadAppUpdate(); return { name: r.path, verified: r.verified }; }),
    openRelease: wrap(async (u) => { if (typeof u === 'string' && /^https:\/\/github\.com\/Iwanian\/Iwana-VPN\//.test(u)) { sync('openLink', u); return { ok: true }; } return { ok: false }; }),
    updateCores: wrap(() => eng.updateCores()),
    resetCores: wrap(async () => ({})),
    pickReplace: true,
    copyLog: wrap(async () => {
      const probe = await eng.selfTest();
      const t = (x) => new Date(x).toISOString().slice(11, 19);
      const lines = [`app ${sync('appVersion')} xray ${eng.coreVersion || '?'} phase=${eng.state.phase} err=${eng.state.error || ''} detail=${eng.state.detail || ''}`]
        .concat(['libmasterdns.so', 'libcottendns.so', 'libstormdns.so', 'libsoar.so', 'libsingbox.so'].map((f) => f + '=' + sync('fsExists', eng.native.native + '/' + f)))
        .concat(probe)
        .concat(eng.events.map((e) => t(e.t) + ' ' + e.code));
      sync('setClipboard', lines.join('\n'));
      return { lines: lines.length };
    }),
    appInfo: wrap(async (pkg) => JSON.parse(sync('appInfo', String(pkg)) || 'null')),
    pickApps: wrap(async () => { const sp = eng.settings.split; const r = await call('pickApps', (sp && sp.apps) || []); return r.ok && !r.cancelled ? r.apps || [] : []; }),
    resources: wrap(() => eng.account.resources()),
    openLink: wrap(async (u) => { if (typeof u === 'string' && eng.account.allowedLinks().has(u) && /^(https|tg):\/\//.test(u)) { sync('openLink', u); return { ok: true }; } return { ok: false }; }),
    openSupport: wrap(async () => { sync('openLink', 'https://iwanian.github.io/support.html'); return { ok: true }; }),
    onGate: ev('gate'), onCoreProg: ev('coreprog'), onUsage: ev('usage'), onAccount: ev('account'), onStatus: ev('status'), onServers: ev('servers'),
  };
  eng.init().then(() => eng.refreshSub()).catch(() => {});
}
if (typeof window !== 'undefined') install();
module.exports = { AndroidEngine };
