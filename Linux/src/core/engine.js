'use strict';
// موتور برنامه: ساب، سرورها، اتصال/قطع، پروکسی سیستم و تنظیمات. هیچ وابستگی‌ای به Electron ندارد.

const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { extractServers, toPublic, parseLink } = require('./parser');
const { buildXrayConfig, buildMultiTestConfig } = require('./xrayConfig');
const { XrayRunner } = require('./runner');
const { LinuxTunRunner } = require('./linuxrunner');
const { pingViaHttpProxy, speedViaHttpProxy, tcpPing, checkViaHttpProxy, geoViaHttpProxy, geoForIp } = require('./netcheck');
const sysproxy = require('./sysproxy');
const { Usage } = require('./usage');
const { Custom, isCustomId } = require('./custom');
const { CoreManager, appLatest, appDownload } = require('./cores');
const { allowedFrom, isAllowed } = require('./versiongate');
const { parseResolvers } = require('./dnsResolve');
const tun = require('./tun');
const crypto = require('node:crypto');
const { Account } = require('./account');
const { MasterDnsRunner } = require('./masterdns');
const { socksFetch } = require('./socksfetch');
const { SubCoreRunner } = require('./subcore');

const DEFAULTS = { group: null, updateMode: 'api', dnsResolvers: [], split: { mode: 'all', apps: [] }, country: null, countries: [], autoDone: false, killSwitch: false, autoSwitch: false, exitOnDisconnect: false, bypassIran: true, proxyPrev: null, tunState: null, updateTunnel: '', updateTunnelRes: [] };
const BATCH = 10; // تعداد کانفیگ تصادفی که هر دور هم‌زمان تست می‌شود (اندروید: Engine._batch بزرگ‌تر)
const MAX_TESTED = 60; // سقف کانفیگ آزمایش‌شده در هر اتصال

const coded = (code, msg) => Object.assign(new Error(msg || code), { code });

function canListen(port) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once('error', () => resolve(false));
    s.listen(port, '127.0.0.1', () => s.close(() => resolve(true)));
  });
}
async function pickPort(preferred) {
  if (preferred && (await canListen(preferred))) return preferred;
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
}

class Engine extends EventEmitter {
  /**
   * @param {object} o
   * @param {string} o.userData   پوشهٔ داده‌ها
   * @param {string} o.binDir     پوشهٔ xray و geoip
   * @param {string} o.appVersion
   * @param {{encrypt:(s:string)=>Buffer, decrypt:(b:Buffer)=>string}|null} [o.vault] رمزنگاری کش (DPAPI)
   */
  constructor({ userData, binDir, appVersion, vault = null, apiUrl, fetchImpl, downloadsDir }) {
    super();
    this.userData = userData;
    this.binDir = binDir;
    this.appVersion = appVersion;
    this.vault = vault;
    this.binPath = path.join(binDir, process.platform === 'win32' ? 'xray.exe' : 'xray');
    this.regions = {};
    this.settings = { ...DEFAULTS };
    this.servers = [];
    this.groups = [];
    this.pings = new Map();
    this.downloadsDir = downloadsDir || path.join(userData, 'downloads');
    this.meta = { updatedAt: null, stale: false, skipped: {}, error: null };
    this.usage = new Usage(userData);
    this.custom = new Custom({ userData, vault, fetchImpl: fetchImpl || ((...a) => fetch(...a)) });
    this.state = { phase: 'idle', serverId: null, auto: false, ping: null, error: null, since: null, notice: null, limitEndsAt: null };
    this.runner = null;
    this.mdRunner = null;
    this.mdBin = path.join(binDir, process.platform === 'win32' ? 'masterdnsvpn-client.exe' : 'masterdnsvpn-client');
    this.cdBin = path.join(binDir, process.platform === 'win32' ? 'cottendns-client.exe' : 'cottendns-client');
    this.sdBin = path.join(binDir, process.platform === 'win32' ? 'stormdns-client.exe' : 'stormdns-client');
    this.soarBin = path.join(binDir, process.platform === 'win32' ? 'soar-client.exe' : 'soar-client');
    // یک نصب‌کنندهٔ یونیورسال: روی ویندوز ۷/۸/۸.۱ خودش حالت قدیمی را انتخاب می‌کند (Xray سازگار با ویندوز قدیمی؛ بدون هستهٔ DNS که Go جدید لازم دارد)
    this.legacy = process.platform === 'win32' && parseInt(require('node:os').release(), 10) < 10;
    this.cores = new CoreManager({ userData, bundledDir: binDir, fetchImpl: fetchImpl || ((...a) => fetch(...a)) });
    this.assetDir = binDir;
    if (process.platform !== 'android') { this._batch = 10; this._testMs = 5000; this._enoughOk = 1; this._graceMs = 400; } // اتصال سریع: دستهٔ بزرگ‌تر، مهلت تست کوتاه، اولین کانفیگ سالم کافی است
    this._applyCores();
    this.events = [];
    this.coreVersion = null;
    this._cancel = false;
    this.account = new Account({ userData, appVersion, vault, apiUrl, fetchImpl });
    this.account.on('account', (a) => this.emit('account', a));
    this._limitTimer = null;
    this._renewTimer = null;
    this.source = 'public';
  }

  _applyCores() {
    const r = this.cores.resolve();
    const updated = r.xrayBin && String(r.xrayBin).startsWith(path.join(this.userData, 'cores')); // Xray به‌روزشدهٔ دانلودی (برای ویندوز قدیمی نسخهٔ Win7 دانلود می‌شود)
    this.binPath = this.legacy && !updated && fs.existsSync(path.join(this.binDir, 'xray-legacy.exe')) ? path.join(this.binDir, 'xray-legacy.exe') : r.xrayBin; this.assetDir = r.assetDir; this.mdBin = r.mdBin; this.sbBin = r.sbBin; this.sdBin = r.sdBin; this.cdBin = r.cdBin;
  }
  async _readCoreVersion() {
    this.coreVersion = await new Promise((resolve) => execFile(this.binPath, ['version'], { timeout: 4000, windowsHide: true, env: { ...process.env, XRAY_LOCATION_ASSET: this.assetDir } }, (err, out) => resolve(err ? null : (/Xray\s+([\d.]+)/.exec(String(out)) || [])[1] || null)));
  }
  /** به‌روزرسانی هسته‌ها (فقط وقتی متصل نیستیم). which: 'xray' | 'masterdns' | 'singbox' | 'all' */
  async updateCores(which = 'all') {
    // هنگام اتصال هم مجاز است (دانلود از داخل تونل می‌گذرد)؛ فایل جدید در پوشهٔ جدا نصب می‌شود و از اتصال بعدی به کار می‌رود
    if (['connecting', 'disconnecting'].includes(this.state.phase)) throw coded('busy');
    // ویندوز قدیمی (۷/۸/۸.۱): فقط Xray و sing-box با نسخهٔ سازگار؛ هستهٔ DNS آنجا اجرا نمی‌شود. بقیهٔ معماری‌ها (x64/ia32/arm64): دارایی مناسب همان معماری انتخاب می‌شود (src/core/cores.js)
    const dnsCores = ['masterdns', 'stormdns', 'cottendns'];
    let list = which === 'all' ? ['xray', 'masterdns', 'stormdns', 'cottendns', ...(process.platform === 'android' ? [] : ['singbox'])] : [which];
    if (this.legacy) list = list.filter((w) => !dnsCores.includes(w));
    if (!list.length) return { [which]: { status: 'error', error: 'legacy_windows' } };
    const out = {};
    for (const w of list) {
      try { out[w] = await this.cores.update(w, { current: w === 'xray' ? this.coreVersion && 'v' + this.coreVersion : null, onProgress: (p) => this.emit('coreprog', p) }); } catch (e) { out[w] = { status: 'error', error: e.code || 'internal_error', detail: String(e.code ? '' : e.message || '').slice(0, 80) }; }
    }
    this._applyCores();
    await this._readCoreVersion();
    this.emit('cores', this.coresInfo());
    return out;
  }
  /** بررسی نسخهٔ جدید خود فیلترشکن در ریلیزهای GitHub */
  async checkAppUpdate() {
    const info = await appLatest(this.cores, this.appVersion);
    this._appRel = info;
    return { current: this.appVersion, latest: info.tag, newer: info.newer, page: info.page, file: info.asset ? info.asset.name : null };
  }
  async downloadAppUpdate() {
    if (!this._appRel) await this.checkAppUpdate();
    return appDownload(this.cores, this._appRel, this.downloadsDir);
  }
  resetCores() { for (const w of ['xray', 'masterdns', 'singbox', 'stormdns', 'cottendns']) this.cores.reset(w); this._applyCores(); return this._readCoreVersion().then(() => { this.emit('cores', this.coresInfo()); return this.coresInfo(); }); }
  coresInfo() { return { xray: this.coreVersion, tags: this.cores.info() }; }

  log(code) {
    this.events.push({ t: Date.now(), code });
    if (this.events.length > 60) this.events.shift();
  }

  // ---------- تنظیمات ----------
  _settingsPath() {
    return path.join(this.userData, 'settings.json');
  }
  _loadSettings() {
    try {
      const j = JSON.parse(fs.readFileSync(this._settingsPath(), 'utf8'));
      this.settings = { ...DEFAULTS, ...j };
      if (this.settings.updateMode === 'dns') this.settings.updateMode = 'api'; // حالت «با DNS خودم» حذف شد
      if (!Array.isArray(this.settings.countries)) this.settings.countries = this.settings.country ? [this.settings.country] : []; // کشور تکی قدیمی → فهرست
      if (!this.settings.group) this.settings.group = 'auto'; // پیش‌فرض: «خودکار»
      if (!this.settings.exitDef2) { this.settings.exitDef2 = true; this.settings.exitOnDisconnect = false; } // پیش‌فرض تازه: برنامه با قطع اتصال بسته نشود
    } catch {
      this.settings = { ...DEFAULTS };
    }
  }
  _saveSettings() {
    fs.mkdirSync(this.userData, { recursive: true });
    const tmp = this._settingsPath() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.settings, null, 2));
    fs.renameSync(tmp, this._settingsPath());
  }
  setSettings(patch) {
    const next = {};
    if ('updateTunnel' in patch) {
      const v = String(patch.updateTunnel || '').trim().slice(0, 4000);
      if (v) { const r = parseLink(v); if (!r.ok || r.server.protocol !== 'masterdns') throw coded('bad_tunnel_link'); }
      next.updateTunnel = v;
    }
    if ('updateTunnelRes' in patch) {
      const out = [], bad = [];
      for (const x of (Array.isArray(patch.updateTunnelRes) ? patch.updateTunnelRes : String(patch.updateTunnelRes || '').split(/[\s,;]+/)).map((t) => String(t).trim()).filter(Boolean)) {
        const m = /^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?$/.exec(x);
        if (!m || m[1].split('.').some((n) => Number(n) > 255) || /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(m[1]) || (m[2] && Number(m[2]) > 65535)) bad.push(x.slice(0, 40)); else if (!out.includes(x)) out.push(x);
      }
      if (bad.length) throw Object.assign(coded('bad_resolver'), { detail: bad.slice(0, 3).join(' ') });
      next.updateTunnelRes = out.slice(0, 5000);
    }
    if ('updateMode' in patch) next.updateMode = ['tunnel', 'mirror'].includes(patch.updateMode) ? patch.updateMode : 'api';
    if ('dnsResolvers' in patch) {
      const { resolvers, bad } = parseResolvers(patch.dnsResolvers);
      if (bad.length) throw Object.assign(coded('bad_resolver'), { detail: bad.join(' ') });
      next.dnsResolvers = resolvers;
    }
    if ('killSwitch' in patch) next.killSwitch = !!patch.killSwitch;
    if ('autoSwitch' in patch) next.autoSwitch = !!patch.autoSwitch;
    if ('exitOnDisconnect' in patch) next.exitOnDisconnect = !!patch.exitOnDisconnect;
    if ('bypassIran' in patch) next.bypassIran = !!patch.bypassIran;
    if ('countries' in patch || 'country' in patch) {
      const raw = 'countries' in patch ? (Array.isArray(patch.countries) ? patch.countries : []) : (patch.country ? [patch.country] : []);
      next.countries = [...new Set(raw.map((c) => String(c)).filter((c) => /^[A-Z]{2}$/.test(c)))].slice(0, 40);
      next.country = next.countries[0] || null;
    }
    if ('split' in patch && patch.split && typeof patch.split === 'object') {
      const m = ['all', 'only', 'except'].includes(patch.split.mode) ? patch.split.mode : 'all';
      const apps = [...new Set((Array.isArray(patch.split.apps) ? patch.split.apps : []).map((x) => String(x).trim()).filter((x) => /^[\w .()@+-]{1,80}$/.test(x)))].slice(0, 60);
      next.split = { mode: m, apps };
    }
    if ('group' in patch && (patch.group === null || /^[a-z0-9_-]{1,40}$/.test(String(patch.group)))) next.group = patch.group;
    if ('updateTunnel' in next || 'updateTunnelRes' in next) this._stopTunnel();
    this.settings = { ...this.settings, ...next };
    this._saveSettings();
    this._applyUpdateMode();
    return this.publicSettings();
  }
  publicSettings() {
    const { group, split, country, countries, killSwitch, autoSwitch, exitOnDisconnect, bypassIran, updateMode, dnsResolvers, updateTunnel, updateTunnelRes } = this.settings;
    return { group, split, country, countries: Array.isArray(countries) ? countries : [], killSwitch, autoSwitch, exitOnDisconnect: !!exitOnDisconnect, bypassIran: bypassIran !== false, updateMode, dnsResolvers, updateTunnel, updateTunnelRes };
  }

  // ---------- کش سرورها (رمزنگاری‌شده با DPAPI در ویندوز) ----------
  _cachePath() {
    return path.join(this.userData, 'servers.cache');
  }
  _saveCache() {
    try {
      const payload = JSON.stringify({ at: this.meta.updatedAt, servers: this.servers.filter((s) => !isCustomId(s.group)), groups: this.groups.filter((g) => !isCustomId(g.id)) });
      fs.mkdirSync(this.userData, { recursive: true });
      fs.writeFileSync(this._cachePath(), this.vault ? this.vault.encrypt(payload) : payload, { mode: 0o600 });
    } catch {
      /* کش اختیاری است */
    }
  }
  _loadCache() {
    try {
      const buf = fs.readFileSync(this._cachePath());
      const j = JSON.parse(this.vault ? this.vault.decrypt(buf) : buf.toString('utf8'));
      if (Array.isArray(j.servers) && j.servers.length) {
        this.servers = j.servers;
        this.groups = j.groups || [];
        this.meta.updatedAt = j.at || null;
        this.meta.stale = true;
      }
    } catch {
      /* بدون کش */
    }
  }

  // ---------- راه‌اندازی ----------
  async init() { this.initSync(); await this.initSlow(); }
  /** بنر: اگر بارگذاری نشد، چند بار دیگر (با فاصله) و بعد از اتصال هم امتحان می‌شود */
  _adsRetry(n = 0) {
    const has = () => this.account.info.ads && this.account.info.ads.items && this.account.info.ads.items.length;
    this.account.loadAds().then(() => { if (!has() && n < 6) this._adsTimer = setTimeout(() => this._adsRetry(n + 1), 8000 + n * 6000); }).catch(() => { if (n < 6) { clearTimeout(this._adsTimer); this._adsTimer = setTimeout(() => this._adsRetry(n + 1), 8000 + n * 6000); } });
  }
  /** بخش سریع و هم‌زمان: تنظیمات و کش (برای باز شدن فوری پنجره) */
  initSync() {
    this._loadSettings();
    this._loadVersions();
    this._loadRegions();
    this._applyUpdateMode();
    this._loadCache();
    this._applyCustom();
    this.account.load();
  }
  /** بخش کند: پاک‌سازی مسیرها/پروکسی جامانده (PowerShell) و نسخهٔ Xray */
  async initSlow() {
    if (this.settings.proxyPrev) {
      // پروکسی‌ای که قبلاً از بسته‌شدن ناگهانی جا مانده
      await sysproxy.disable(this.settings.proxyPrev).catch(() => {});
      this.settings.proxyPrev = null;
      this._saveSettings();
      this.log('proxy_restored_after_crash');
    }
    // مسیرهای جامانده از اجرای قبلی (کرش / تلاش ناموفق) کل اینترنت را قطع می‌کنند؛ همیشه پاک‌سازی
    await this._cleanStale();
    if (this.settings.tunState) { this.settings.tunState = null; this._saveSettings(); }
    // نسخهٔ Xray فقط برای نمایش است؛ اتصال منتظرش نمی‌ماند
    execFile(this.binPath, ['version'], { timeout: 4000, windowsHide: true, env: { ...process.env, XRAY_LOCATION_ASSET: this.assetDir } }, (err, out) => { this.coreVersion = err ? null : (/Xray\s+([\d.]+)/.exec(String(out)) || [])[1] || null; });
    // کلید/نشست هر ۲۴ ساعت (انقضای توکن) تمدید می‌شود؛ هر ساعت یک‌بار بررسی می‌کنیم
    this._renewTimer = setInterval(() => this._renew().catch(() => {}), 3600 * 1000);
    if (this._renewTimer.unref) this._renewTimer.unref();
  }

  async _renew() {
    await this.account.status().catch(() => {});
    await this.account.ensureSession();
    if (this.state.phase === 'connected') this._armLimit(this.state.since);
  }

  // ---------- دسته‌ها (سرورها) از ورکر ----------
  async refreshSub() {
    this.refreshing = true;
    this.emit('servers', this.serversPayload());
    try {
      const r = await this._refreshSub();
      if (r && r.ok === false) this._retryRefresh(); else { this._retryN = 0; clearTimeout(this._retryT); }
      return r;
    } finally {
      this.refreshing = false;
      this.emit('servers', this.serversPayload());
    }
  }
  /** دریافت فهرست ناموفق بود (دامنه گاهی فیلتر است): خودکار با فاصله‌های بیشتر دوباره تلاش می‌کنیم */
  _retryRefresh() {
    clearTimeout(this._retryT);
    this._retryN = (this._retryN || 0) + 1;
    if (this._retryN > 8) return;
    this._retryT = setTimeout(() => { if (!this.refreshing) this.refreshSub().catch(() => {}); }, Math.min(90000, 8000 * this._retryN));
    if (this._retryT.unref) this._retryT.unref();
  }
  /** گروه‌های شخصی (کلیپ‌بورد/ساب) را با گروه‌های ورکر ادغام می‌کند؛ جدا از dedupe ورکر */
  _applyCustom() {
    this.groups = this.groups.filter((g) => !isCustomId(g.id));
    this.servers = this.servers.filter((s) => !isCustomId(s.group));
    for (const g of this.custom.groups()) {
      const r = extractServers(g.lines.join('\n'));
      const seen = new Set();
      let n = 0;
      for (const s of r.servers) { if (seen.has(s.id)) continue; seen.add(s.id); s.group = g.id; this.servers.push(s); n++; }
      this.groups.push({ id: g.id, label: g.label, count: n, custom: true });
    }
    this._arrange(this.groups, this.servers);
    if (!this.groups.some((g) => g.id === this.settings.group) && this.groups.length) { this.settings.group = this.groups[0].id; this._saveSettings(); }
    this.emit('servers', this.serversPayload());
  }
  /** ترتیب فهرست: «خودکار» اول، بعد سرورهای معمولی، دی‌ان‌اس، و در آخر کانفیگ/ساب‌های خود کاربر */
  _arrange(groups, servers) {
    const n = servers.filter((s) => !isCustomId(s.group)).length;
    const i0 = groups.findIndex((g) => g.id === 'auto');
    if (i0 >= 0) groups.splice(i0, 1);
    if (n > 0) groups.unshift({ id: 'auto', label: 'خودکار', count: n, auto: true });
    const NAMES = { iwana: 'Iwana', telegram: 'Telegrams', masterdns: 'DNS' };
    groups.forEach((g) => { if (NAMES[g.id]) g.label = NAMES[g.id]; });
    const rank = (g) => (g.id === 'auto' ? 0 : isCustomId(g.id) || g.custom ? 4 : g.id === 'masterdns' ? 3 : 1);
    const sorted = groups.map((g, i) => [g, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((x) => x[0]);
    groups.length = 0;
    groups.push(...sorted);
    return groups;
  }
  addClipboard(text) { const r = this.custom.addFromText(text); this._applyCustom(); return r; }
  async addSub(url, name) { const r = await this.custom.addSub(url, name); this._applyCustom(); return r; }
  customDetail(id) { const g = this.custom.groups().find((x) => x.id === String(id)); return g ? g.lines.map((l, i) => { let n = ''; try { const r = parseLink(l); n = r.ok ? (r.server.name || r.server.host || r.server.protocol) : ''; } catch { /* */ } return { i, name: n || ('کانفیگ ' + (i + 1)) }; }) : []; }
  customRemoveLine(id, i) { this.custom.removeLine(String(id), Number(i)); this._applyCustom(); return this.custom.list(); }
  customRename(id, name) { this.custom.rename(String(id), name); this._applyCustom(); return this.custom.list(); }
  async customRefresh() { await this.custom.refreshSubs(); this._applyCustom(); return this.custom.list(); }
  removeCustom(id) { this.custom.remove(String(id)); this._applyCustom(); return this.custom.list(); }

  /** اعمال حالت به‌روزرسانی روی Account: DNS کاربر (ریزالورها) یا مسیر عادی؛ شکست یکی خودکار به دیگری برمی‌گردد */
  /** درخواست از طریق تونل DNS کاربر (مستر/کاتن/استورم)؛ هسته فقط در حین بروزرسانی بالا می‌ماند */
  async _tunnelFetch(url, init = {}) {
    const r = parseLink(this.settings.updateTunnel || '');
    if (!r.ok || r.server.protocol !== 'masterdns') throw coded('bad_tunnel_link');
    if (!this._tun) {
      const mine = this.settings.updateTunnelRes || [];
      const server = mine.length ? { ...r.server, shared: false, resolvers: mine } : r.server.shared ? { ...r.server, resolvers: this.account.sharedResolvers() } : r.server;
      if (!server.resolvers || !server.resolvers.length) throw coded('no_resolvers');
      this._tun = (async () => {
        const port = await pickPort(19000);
        const bin = this._dnsBin(server);
        const runner = new MasterDnsRunner({ binPath: bin, workDir: path.join(this.userData, 'run'), readyTimeoutMs: 60000 });
        await runner.start(server, port);
        runner.on('exit', () => { if (this._tunRunner === runner) { this._tunRunner = null; this._tun = null; } });
        this._tunRunner = runner;
        return port;
      })();
      this._tun.catch(() => { this._tun = null; });
    }
    const port = await this._tun;
    clearTimeout(this._tunIdle);
    this._tunIdle = setTimeout(() => this._stopTunnel(), 20000);
    if (this._tunIdle.unref) this._tunIdle.unref();
    const res = await socksFetch(url, init, { port });
    clearTimeout(this._tunIdle);
    this._tunIdle = setTimeout(() => this._stopTunnel(), 20000);
    if (this._tunIdle.unref) this._tunIdle.unref();
    return res;
  }
  _dnsBin(server) { return server.engine === 'cottendns' ? this.cdBin : server.engine === 'stormdns' ? this.sdBin : server.engine === 'soar' ? this.soarBin : this.mdBin; }
  async _stopTunnel() {
    const r = this._tunRunner; this._tunRunner = null; this._tun = null;
    if (r) await r.stop().catch(() => {});
  }

  _applyUpdateMode() {
    this.account.resolvers = this.settings.dnsResolvers || [];
    this.account.dnsFirst = false;
    this.account.updMode = this.settings.updateMode;
    this.account.tunnelOn = this.settings.updateMode === 'tunnel' && !!this.settings.updateTunnel;
    this.account.tunnelFetch = (u, i) => this._tunnelFetch(u, i);
  }

  _vfile() { return path.join(this.userData, 'versions.json'); }
  _loadVersions() { try { this.allowedVersions = JSON.parse(fs.readFileSync(this._vfile(), 'utf8')).allowed || null; } catch { this.allowedVersions = null; } this._applyGate(); }
  /** نسخه‌های مجاز از Version.txt؛ اگر نسخهٔ برنامه در فهرست نبود، برنامه قفل می‌شود. خطا/فایل خالی = قفل نمی‌شود (آخرین فهرست ذخیره‌شده می‌ماند). */
  async _checkVersion() {
    try {
      const list = allowedFrom(await this.account.source.text('Version.txt'));
      if (list.length) {
        this.allowedVersions = list;
        try { fs.mkdirSync(this.userData, { recursive: true }); fs.writeFileSync(this._vfile(), JSON.stringify({ allowed: list, at: Date.now() })); } catch { /* اختیاری */ }
      }
    } catch { /* بدون تغییر */ }
    this._applyGate();
  }
  _applyGate() {
    const blocked = isAllowed(this.appVersion, this.allowedVersions) === false;
    if (blocked === !!this.versionBlocked) return;
    this.versionBlocked = blocked;
    this.emit('gate', { blocked });
    if (blocked && ['connected', 'connecting'].includes(this.state.phase)) this.disconnect().catch(() => {});
  }

  async _refreshSub() {
    this._checkVersion();
    try {
      this.custom.refreshSubs().then(() => this._applyCustom()).catch(() => {});
      this._applyUpdateMode();
      this.account.dnsErr = null;
      this._adsRetry(); // تبلیغات (عکس + txt در پوشهٔ pic ریپو): هم‌زمان و از همان ابتدا، بدون انتظار برای بقیه
      const [, { groups }] = await Promise.all([this.account.status().catch(() => {}), this.account.fetchGroups()]);
      this.source = this.account.via;
      this.dnsNote = this.account.dnsFirst && this.account.via === 'api' ? this.account.dnsErr || 'dns_failed' : null;
      let servers = [];
      const skipped = {};
      const seen = new Set();
      const outGroups = [];
      const parseNote = [];
      for (const g of groups) {
        const r = extractServers(g.lines.join('\n'));
        let n = 0;
        for (const s of r.servers) {
          if (seen.has(s.id)) continue; // کانفیگ تکراری در دستهٔ دیگر
          seen.add(s.id);
          s.group = g.id;
          servers.push(s);
          n++;
        }
        for (const [k, v] of Object.entries(r.skipped)) skipped[k] = (skipped[k] || 0) + v;
        outGroups.push({ id: g.id, label: g.label, count: n });
        parseNote.push(`${g.id}:${g.lines.length}>${n}`);
      }
      this._parseNote = parseNote.join(' ') + (Object.keys(skipped).length ? ' skip=' + JSON.stringify(skipped).slice(0, 80) : '');
      if (this.legacy) { // هسته‌های DNS (نیازمند Go جدید) روی ویندوز قدیمی اجرا نمی‌شوند؛ نشان داده نمی‌شوند
        servers = servers.filter((x) => !(x.protocol === 'masterdns' || x.group === 'masterdns'));
        for (let i = outGroups.length - 1; i >= 0; i--) if (outGroups[i].id === 'masterdns') outGroups.splice(i, 1);
      }
      if (!outGroups.length) throw coded('sub_empty');
      servers = servers.filter((x) => x.core !== 'singbox' || ['ssh', 'hysteria', 'hysteria2'].includes(x.protocol)); // از sing-box فقط SSH و Hysteria پشتیبانی می‌شود
      this.servers = servers;
      this._arrange(outGroups, servers);
      this.groups = outGroups;
      if (!outGroups.some((g) => g.id === this.settings.group) && !isCustomId(this.settings.group)) { this.settings.group = outGroups.length ? outGroups[0].id : null; this._saveSettings(); }
      this.meta = { updatedAt: Date.now(), stale: false, skipped, error: null, detail: null, dnsNote: this.dnsNote || null };
      this._saveCache();
      this._applyCustom();
      this.log(`sub_ok:${servers.length}`);
      this.emit('servers', this.serversPayload());
      return { ok: true, count: servers.length, skipped };
    } catch (e) {
      const code = ['update_required', 'key_required', 'sub_empty'].includes(e.code) ? e.code : 'api_unreachable';
      this.meta = { ...this.meta, stale: this.servers.length > 0, error: code, detail: this.account.lastError || e.detail || (e && !e.code && e.message ? 'js: ' + String(e.message).slice(0, 90) : null), dnsNote: this.dnsNote || null };
      this._applyCustom();
      this.log(`sub_fail:${code}`);
      this.emit('servers', this.serversPayload());
      return { ok: false, error: code, stale: this.servers.length > 0 };
    }
  }

  serversPayload() {
    return {
      groups: this.groups,
      servers: this.servers.map(toPublic),
      pings: {},
      meta: { ...this.meta, source: this.source, refreshing: !!this.refreshing },
    };
  }

  /** تست واقعی یک دسته: همهٔ کانفیگ‌ها در «یک» پردازهٔ Xray (سریع‌تر و کم‌مصرف‌تر). به‌محض اولین موفق، حداکثر ۱٫۵ ثانیه برای بقیه صبر می‌کنیم
   *  تا بهترین پینگ را از بین سریع‌ها بگیریم (کیفیت انتخاب همان است). خروجی: [{s, ms|null, done}] */
  async _testMany(batch, opts = {}) {
    const real = batch.filter((x) => !(x.protocol === 'masterdns' || x.core));
    const out = batch.map((s) => ({ s, ms: s.protocol === 'masterdns' || s.core ? 1 : null, done: true }));
    if (this._realPing !== Engine.prototype._realPing || real.length < 2) {
      await Promise.all(out.map(async (o) => { if (o.ms === null) o.ms = await this._realPing(o.s); }));
      return out;
    }
    const ports = [];
    for (let i = 0; i < real.length; i++) ports.push(await pickPort(0));
    const runner = new XrayRunner({ binPath: this.binPath, assetDir: this.assetDir, workDir: path.join(this.userData, 'run') });
    try {
      await runner.start(buildMultiTestConfig(real.map((m, i) => ({ m, port: ports[i] }))));
    } catch {
      await runner.stop().catch(() => {});
      await Promise.all(out.map(async (o) => { if (o.ms === null) o.ms = await this._realPing(o.s); })); // یک کانفیگ ناسازگار کل دسته را خراب نکند
      return out;
    }
    try {
      await new Promise((resolve) => {
        let left = real.length, grace = null, okN = 0;
        real.forEach((m, i) => {
          const o = out.find((x) => x.s === m); o.done = false;
          checkViaHttpProxy(ports[i], this._testMs || 4500).then(async (r) => {
            if (r.ok && opts.geo) { const g = await geoViaHttpProxy(ports[i], 6000).catch(() => null); if (g && g.cc) o.cc = g.cc; }
            o.done = true; o.ms = r.ok ? r.ms : null; if (!r.ok) o.code = r.code;
            if (r.ok) okN++;
            if (okN >= (this._enoughOk || 3) && !opts.geo) { clearTimeout(grace); resolve(); } // چند کانفیگ سالم برای انتخاب بهترین تاخیر کافی است
            else if (r.ok && !grace && !opts.geo) grace = setTimeout(resolve, this._graceMs || 1500);
            if (--left === 0) { clearTimeout(grace); resolve(); }
          });
        });
      });
    } finally { await runner.stop().catch(() => {}); }
    return out;
  }

  /** تأخیر واقعی: برای هر سرور یک نمونهٔ موقت Xray بالا می‌آید و یک درخواست HTTPS واقعی از آن عبور می‌کند. */
  async _realPing(server, ctl = null) {
    if (server.protocol === 'masterdns' || server.core) return 1; // تونل DNS جدا تست نمی‌شود؛ خودِ اتصال راه‌اندازی و بررسی می‌شود
    const httpPort = await pickPort(0);
    const socksPort = await pickPort(0);
    const runner = new XrayRunner({ binPath: this.binPath, assetDir: this.assetDir, workDir: path.join(this.userData, 'run') });
    if (ctl) { if (ctl.cancelled) return null; ctl.runners.push(runner); }
    try {
      await runner.start(buildXrayConfig(server, { socksPort, httpPort }));
      if (ctl && ctl.cancelled) return null;
      const r = await checkViaHttpProxy(httpPort, 7000);
      return r.ok ? r.ms : null;
    } catch {
      return null;
    } finally {
      await runner.stop().catch(() => {});
    }
  }

  // ---------- اتصال ----------
  _set(patch) {
    this.state = { ...this.state, ...patch };
    this.emit('status', { ...this.state });
  }
  _fail(code) {
    this.log(`fail:${code}`);
    this._set({ phase: 'error', error: code, serverId: this.state.serverId });
  }

  /** کاربر یک «سرور» (دسته) را انتخاب می‌کند؛ از کانفیگ‌های آن دسته تصادفی تست واقعی می‌گیریم و بهترینِ سالم وصل می‌شود. */
  async connect(groupId) {
    if (this.versionBlocked) throw coded('version_blocked');
    if (this.ready) await this.ready.catch(() => {}); // پاک‌سازی شروع برنامه تمام شود
    if (this._tdP) { await this._tdP; this._tdP = null; } // قطع قبلی کامل شود
    if (this.state.phase === 'connecting' || this.state.phase === 'disconnecting') return;
    const wasConnected = this.state.phase === 'connected';
    this._cancel = false;
    if (typeof tun.warm === 'function') tun.warm().catch(() => {});
    this._clearLimit();
    const gid = typeof groupId === 'string' && this.groups.some((g) => g.id === groupId) ? groupId : this.settings.group;
    this._firstFail = null; this._diag = []; this._mixed = false; this._tcpTried = false;
    this._set({ phase: 'connecting', serverId: null, auto: false, ping: null, error: null, since: null, notice: null, region: null, ip: null, fromGroup: null, fromWhy: null });
    if (wasConnected) await this._teardown().catch(() => {});
    if (this._dirty) { await this._cleanStale(); this._dirty = false; }
    const isAuto = gid === 'auto';
    if (!gid || !(isAuto ? this.servers.some((s) => !isCustomId(s.group)) : this.servers.some((s) => s.group === gid))) { this._set({ detail: this._parseNote || null }); return this._fail('no_servers'); }
    if (gid !== this.settings.group) { this.settings.group = gid; this._saveSettings(); }
    // سرور انتخابی اول؛ اگر هیچ‌کدام از کانفیگ‌هایش وصل نشد، سرور بعدی (به ترتیب فهرست، چرخشی). گروه‌های شخصی فقط خودشان.
    const ids = this.groups.map((g) => g.id);
    const rotated = ids.slice(ids.indexOf(gid)).concat(ids.slice(0, ids.indexOf(gid)));
    // «خودکار»: همهٔ سرورها به ترتیب فهرست. سرور مشخص: فقط خودش؛ اگر در آن پیدا نشد، به سرور دیگری نمی‌رویم.
    const order = isAuto ? ids.filter((id) => id !== 'auto' && id !== 'masterdns' && !isCustomId(id) && this.servers.some((s) => s.group === id)) : [gid];
    let lastCode = 'all_dead';
    this._countryMiss = false;
    const ccs = this._ccs();
    if (ccs.length && !isCustomId(gid)) {
      // کشور انتخابی: در «همهٔ سرورها» دنبالش می‌گردیم (اول سرور انتخابی، بعد بقیه) و تا وصل نشده سراغ کشور دیگری نمی‌رویم
      for (let pass = 0; pass < 3 && !this._cancel; pass++) {
        for (const id of order) {
          if (this._cancel) break;
          if (!this.servers.some((x) => x.group === id && ccs.includes(this.regions[x.id]))) continue;
          const r0 = await this._tryGroup('@country:' + id);
          if (r0.connected) return;
          if (r0.fatal) { this._fail(r0.code); return; }
        }
        if (this._cancel) return;
        // کانفیگ‌های هنوز ناشناخته را واقعاً تست می‌کنیم و کشورشان را درمی‌آوریم
        for (const id of order) {
          if (this._cancel) break;
          const found = await this._scanCountry(id, ccs);
          if (this._cancel) return;
          if (found) {
            const r0 = await this._tryGroup('@country:' + id);
            if (r0.connected) return;
            if (r0.fatal) { this._fail(r0.code); return; }
          }
        }
      }
      if (!this._cancel) this._fail(isAuto ? 'country_unavailable' : 'server_country_miss');
      return;
    }
    if (isAuto && order.length > 1) {
      const r1 = await this._tryGroup('@mix');
      if (r1.connected) return;
      this._mixed = true;
      if (r1.fatal) { this._fail(r1.code); return; }
      if (r1.code) lastCode = r1.code;
    }
    for (const id of order) {
      if (this._cancel) break;
      if (id !== gid) this.log('next_server:' + id);
      const r = await this._tryGroup(id);
      if (r.connected) return;
      lastCode = r.code || lastCode;
      if (!this._firstFail) this._firstFail = { group: id, code: r.code || null, detail: this.state.detail || null };
      if (r.fatal) break;
    }
    if (!this._cancel) { this._set({ detail: [(this._diag || []).slice(-10).join(' ; '), this.state.detail].filter(Boolean).join(' || ').slice(0, 900) || null }); this._fail(!isAuto && !isCustomId(gid) && !['vpn_denied', 'need_admin', 'need_root', 'tun_setup_failed'].includes(lastCode) ? 'server_empty' : lastCode); }
  }
  _ccs() { const a = this.settings.countries; return Array.isArray(a) ? a : this.settings.country ? [this.settings.country] : []; }

  _coreDirs() { return [this.binDir, path.join(this.userData, 'cores')]; }
  /** پردازه/مسیر/قاعدهٔ فایروال جامانده از اجرای قبلی (اینترنت را قطع می‌کنند) */
  async _cleanStale() {
    await tun.killStale(this._coreDirs()).catch(() => {});
    if (this.settings.tunState) await tun.cleanup(this.settings.tunState).catch(() => {});
    if (!this._holdKill) await tun.killSwitchOff().catch(() => {});
  }
  /** آیا geoip.dat / geosite.dat برچسب ایران (geoip:ir و category-ir) دارند؟ اگر نه، bypass ایران خاموش می‌ماند تا Xray بالا بیاید */
  _geoCheck() {
    if (this._geoOk !== undefined) return this._geoOk;
    try {
      const dirs = [path.join(this.userData, 'cores'), this.binDir, this.assetDir].filter(Boolean);
      const d = dirs.find((x) => fs.existsSync(path.join(x, 'geoip.dat')) && fs.existsSync(path.join(x, 'geosite.dat')));
      this._geoOk = !!d && fs.readFileSync(path.join(d, 'geoip.dat')).includes(Buffer.from([0x0a, 0x02, 0x49, 0x52])) && fs.readFileSync(path.join(d, 'geosite.dat')).includes('CATEGORY-IR');
    } catch { this._geoOk = false; }
    if (!this._geoOk) this.log('geo_ir_missing');
    return this._geoOk;
  }
  _exes() { return [this.binPath, this.mdBin, this.cdBin, this.sdBin, this.soarBin, this.sbBin, process.execPath]; }
  /** هستهٔ در حال اجرا ناگهانی بسته شد */
  async _coreDied() {
    if (this.state.phase !== 'connected') return;
    this._dirty = true;
    const gid = this.settings.group;
    if (this.settings.autoSwitch && (this._recoveries = (this._recoveries || 0) + 1) <= 3 && gid) {
      this.log('auto_reconnect');
      this._holdKill = !!this.settings.killSwitch;
      await this._teardown().catch(() => {});
      this._set({ phase: 'idle' });
      return this.connect(gid);
    }
    this._holdKill = !!this.settings.killSwitch;
    await this._teardown().catch(() => {});
    this._fail('core_exited');
  }
  /** پینگ نمایشی؛ اندروید این را با سنجش دقیق‌تر جایگزین می‌کند */
  async _measurePing(server, httpPort) { // بهترین از ۳ نمونهٔ واقعی؛ نمونهٔ اول شامل هزینهٔ برپایی اتصال است
    let best = null;
    for (let i = 0; i < 3; i++) { const m = await pingViaHttpProxy(httpPort, 1800).catch(() => null); if (m != null && (best == null || m < best)) best = m; if (best != null && (best < 300 || i >= 1)) break; }
    return best;
  }
  /** نمونهٔ پینگ تازه؛ جهش‌های ناگهانی (چند برابر کمینهٔ اخیر) تنها اگر ۳ بار پشت‌سرهم تکرار شوند نشان داده می‌شوند */
  _pushPing(v) {
    const h = this._pingHist || [];
    const lo = h.length ? Math.min(...h) : 0;
    if (lo && v > lo * 2.5 && v > 700) { this._spike = (this._spike || 0) + 1; if (this._spike < 3) return; }
    this._spike = 0;
    this._pingHist = h.concat(v).slice(-5);
    if (this.state.phase === 'connected') this._set({ ping: Math.min(...this._pingHist) });
  }
  _startWatchdog() {
    clearInterval(this._wd); let bad = 0;
    this._wd = setInterval(async () => {
      if (this.state.phase !== 'connected' || !this._httpPort || this._wdBusy) return;
      this._wdBusy = true;
      try {
        const r = await checkViaHttpProxy(this._httpPort, 6000);
        if (r.ok) { const cur = this.servers.find((x) => x.id === this.state.serverId); const pm = await this._measurePing(cur, this._httpPort).catch(() => null); const v = pm || r.ms; if (v) this._pushPing(v); }
        bad = r.ok ? 0 : bad + 1;
        if (r.ok && Date.now() - (this.state.since || 0) > 60000) this._recoveries = 0;
      } finally { this._wdBusy = false; }
      if (bad >= 2 && this.settings.autoSwitch && this.state.phase === 'connected') { bad = 0; this.log('no_data_switch'); this._coreDied(); }
    }, 15000);
    if (this._wd.unref) this._wd.unref();
  }
  /** پس از اتصال: ریجن‌هایی که کاربران دیگر برای کانفیگ‌های ایوانا/ارسالی/تلگرامی ثبت کرده‌اند (فقط برای کانفیگ‌هایی که خودمان ریجنشان را نمی‌دانیم) */
  async _pullRegions() {
    try {
      let n = 0;
      for (const g of this.groups) {
        if (g.id === 'auto' || isCustomId(g.id) || /^vpn_/.test(g.id)) continue;
        const rr = await this.account.remoteRegions(g.id);
        for (const s of this.servers) {
          if (s.group !== g.id || this.regions[s.id] || !s.raw) continue;
          const cc = rr[crypto.createHash('sha1').update(s.raw).digest('hex').slice(0, 12)];
          if (/^[A-Z]{2}$/.test(cc || '')) { this.regions[s.id] = cc; n++; }
        }
      }
      if (n) this._saveRegions();
    } catch { /* اختیاری */ }
  }
  _loadRegions() { try { this.regions = JSON.parse(fs.readFileSync(path.join(this.userData, 'regions.json'), 'utf8')) || {}; } catch { this.regions = {}; } }
  _saveRegions() { try { fs.mkdirSync(this.userData, { recursive: true }); fs.writeFileSync(path.join(this.userData, 'regions.json'), JSON.stringify(this.regions)); } catch { /* اختیاری */ } }
  /** کشور خروجی را بی‌صدا از داخل تونل می‌پرسد و برای این کانفیگ ثبت می‌کند */
  async _detectRegion(server) {
    if (!this._httpPort) return;
    // چند بار با فاصله: تونل تازه وصل‌شده (به‌خصوص تونل‌های DNS) ممکن است چند ثانیه طول بکشد تا ترافیک واقعی ببرد
    let g = null;
    if (this._geoP && this._geoP.id === server.id) { g = await this._geoP.p; this._geoP = null; }
    for (let i = 0; i < 8 && !g; i++) {
      if (i) { await new Promise((r) => setTimeout(r, Math.min(1500 * i, 6000))); if (this.state.phase !== 'connected' || this.state.serverId !== server.id) return; }
      g = await geoViaHttpProxy(this._httpPort).catch(() => null);
    }
    // کشور خروجی نیامد: برای سرور با آدرس IP عمومی، کشور همان IP
    if (!g && /^\d{1,3}(\.\d{1,3}){3}$/.test(String(server.server || '')) && this.state.phase === 'connected' && this.state.serverId === server.id) g = await geoForIp(this._httpPort, server.server).catch(() => null);
    const cc = g && g.cc;
    if (!cc || this.state.phase !== 'connected' || this.state.serverId !== server.id) return;
    if (this.regions[server.id] !== cc) { this.regions[server.id] = cc; const ks = Object.keys(this.regions); if (ks.length > 3000) for (const k of ks.slice(0, ks.length - 3000)) delete this.regions[k]; this._saveRegions(); }
    if (!isCustomId(server.group) && !/^vpn_/.test(server.group) && server.raw) { this.account.queueRegion(server.group, server.raw, cc); this.account.flushReports().catch(() => {}); }
    this._set({ region: cc, ip: g.ip || null });
  }

  /** ورکر فقط بعد از اتصال به یک فیلترشکن فعال می‌شود: نشست/آمار، «منابع ما»، گزارش کانفیگ‌های قطع و کشورها */
  async _workerSync(gid) {
    const a = this.account;
    a.online = true;
    try {
      await a.ensureSession();
      await a.startSession(isCustomId(gid) || String(gid).startsWith('@country') ? '' : gid).catch(() => {});
      await a.status();
      await a.flushReports();
      await this._pullRegions();
    } catch { /* ورکر در دسترس نبود؛ بعداً */ }
  }
  _onConnected(s, ms, gid, byCountry) { this._pingHist = [];
    if (!(this.account.info.ads && this.account.info.ads.items && this.account.info.ads.items.length)) setTimeout(() => this._adsRetry(), 2500); // بنر هنوز نیامده: حالا از مسیر تونل
    this.log('connected');
    if (!s.core && s.protocol !== 'masterdns') { try { const l = (Array.isArray(this.settings.lastGood) ? this.settings.lastGood : []).filter((x) => x !== s.id); l.unshift(s.id); this.settings.lastGood = l.slice(0, 8); this._saveSettings(); } catch { /* ادامه */ } }
    const since = Date.now();
    this._usage = { category: isCustomId(gid) || byCountry || /^vpn_/.test(gid) ? '' : gid, since };
    const real = byCountry ? String(gid).split(':')[1] : gid; // سروری که واقعاً به آن وصل شدیم
    const fell = this.settings.group !== 'auto' && !isCustomId(this.settings.group) && real !== this.settings.group;
    this._set({ phase: 'connected', serverId: s.id, activeGroup: real, fromGroup: fell ? this.settings.group : null, fromWhy: fell && this._firstFail ? { code: this._firstFail.code, detail: this._firstFail.detail } : null, region: this.regions[s.id] || null, ping: null, error: null, since, notice: this._countryMiss ? 'country_miss' : null });
    this._detectRegion(s);
    this._startWatchdog();
    this._workerSync(gid);
    // پس از اتصال، فهرست را از داخل تونل هم تازه می‌کنیم (اگر ورکر بدون تونل بسته بود)
    if (this.meta.error || this.meta.stale) setTimeout(() => { if (this.state.phase === 'connected') this.refreshSub().catch(() => {}); }, 1500);
  }

  /** کانفیگ‌های بدون کشورِ شناخته‌شدهٔ یک سرور را دسته‌ای تست می‌کند و کشور سالم‌ها را ذخیره می‌کند؛ true اگر کشور مطلوب پیدا شد */
  async _scanCountry(gid, ccs) {
    const pool = this.servers.filter((s) => s.group === gid && !this.regions[s.id] && s.protocol !== 'masterdns' && !s.core);
    for (let i = pool.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const limit = Math.min(pool.length, 80), t0 = Date.now();
    let found = false;
    for (let i = 0; i < limit && !this._cancel && Date.now() - t0 < 120000; i += Math.max(this._batch || BATCH, 12)) {
      const bs = Math.max(this._batch || BATCH, 12);
      const res = await this._testMany(pool.slice(i, i + bs), { geo: true });
      let any = false;
      for (const r of res) if (r.ms != null && r.cc) { this.regions[r.s.id] = r.cc; any = true; if (ccs.includes(r.cc)) found = true; }
      if (any) this._saveRegions();
      if (found) break;
    }
    return found;
  }

  /** کانفیگ‌های یک سرور (دسته) و دسته‌ای تست واقعی می‌کند و به اولین سالم وصل می‌شود. */
  async _tryGroup(gid) {
    const byCountry = String(gid).startsWith('@country');
    const mix = gid === '@mix'; // «خودکار»: همهٔ کانفیگ‌های Xray از همهٔ سرورها یک‌جا (به‌جای دسته‌به‌دسته)
    const G = (s) => (mix ? s.group : gid);
    const pool = mix ? this.servers.filter((s) => !isCustomId(s.group) && s.group !== 'auto' && !s.core && s.protocol !== 'masterdns') : byCountry ? this.servers.filter((s) => s.group === gid.split(':')[1] && this._ccs().includes(this.regions[s.id])) : this.servers.filter((s) => s.group === gid);
    if (this._mixed && !mix && !byCountry) { const f = pool.filter((s) => s.core || s.protocol === 'masterdns'); pool.length = 0; pool.push(...f); } // کانفیگ‌های معمولی قبلاً در دورِ «همه» تست شده‌اند
    if (this._avoid && this._avoid.size) { const f = pool.filter((s) => !this._avoid.has(s.id)); if (f.length) { pool.length = 0; pool.push(...f); } }
    for (let i = pool.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    // کانفیگ‌هایی که قبلاً وصل شده‌اند (حتی از اجرای قبلی برنامه) اول تست می‌شوند؛ دور اول تقریباً همیشه سالم پیدا می‌کند و اتصال سریع‌تر می‌شود
    const lg = Array.isArray(this.settings.lastGood) ? this.settings.lastGood : [];
    if (lg.length) {
      const rank = (x) => { const k = lg.indexOf(x.id); return k < 0 ? 99 : k; };
      const front = pool.filter((x) => rank(x) < 99 && !x.core && x.protocol !== 'masterdns').sort((x, y) => rank(x) - rank(y));
      if (front.length) { const rest = pool.filter((x) => !front.includes(x)); pool.length = 0; pool.push(...front, ...rest); }
    }
    // آخرین کانفیگِ سالم را مستقیم و با بررسی کوتاه امتحان می‌کنیم؛ اگر هنوز کار کند دور تست حذف می‌شود (اتصال چند ثانیه سریع‌تر)
    {
      const lg0 = Array.isArray(this.settings.lastGood) ? this.settings.lastGood[0] : null;
      const fav = lg0 && !byCountry && pool.find((x) => x.id === lg0 && !x.core && x.protocol !== 'masterdns');
      if (fav && !this._cancel) {
        try {
          const ms = await this._tryServer(fav, 3500);
          if (this._cancel) { await this._teardown(); return { connected: false }; }
          this._onConnected(fav, ms, G(fav), byCountry);
          return { connected: true };
        } catch (e) {
          if (e.code === 'need_admin' || e.code === 'root_denied' || e.code === 'tun_setup_failed') return { connected: false, code: e.code, fatal: true };
          this.log(`fav_fail:${e.code || 'core_failed'}`); await this._teardown().catch(() => {});
        }
      }
    }
    const failed = [];
    let anyAlive = false;
    let lastCode = 'all_dead';
    let tested = 0;
    const slow = [];
    let result = { connected: false };
    outer: while (tested < Math.min(MAX_TESTED, pool.length) && !this._cancel) {
      const batch = pool.slice(tested, tested + (pool[tested].protocol === 'masterdns' || pool[tested].core ? 1 : this._batch || BATCH));
      tested += batch.length;
      const tT = Date.now();
      const res = await this._testMany(batch);
      this.log(`time_test:${Date.now() - tT}ms alive:${res.filter((r) => r.ms != null).length}/${res.length}`);
      (this._diag = this._diag || []).push(`${mix ? 'all' : gid}: ${res.filter((r) => r.ms != null).length}/${res.length} alive (${Date.now() - tT}ms)`);
      if (!res.some((r) => r.ms != null)) { // علت صفر بودن را در خطا ببینیم: timeout یا tls_error یا ...
        const h = {}; for (const r of res) { const k = r.code || 'timeout'; h[k] = (h[k] || 0) + 1; }
        this._diag.push('codes: ' + Object.entries(h).map(([k, v]) => `${k}×${v}`).join(','));
      }
      if (this._cancel) break;
      // تست موازیِ Xray هیچ کانفیگ سالمی نشان نداد: مستقیم به خود سرورها TCP می‌زنیم؛ هرکدام که در دسترس بود را واقعاً وصل می‌کنیم (اتصال اصلی خودش تصمیم می‌گیرد)
      if (!res.some((r) => r.ms != null) && !this._tcpTried) {
        this._tcpTried = true;
        const real = batch.filter((x) => !x.core && x.protocol !== 'masterdns' && /^(vless|vmess|trojan|shadowsocks|ss)$/.test(x.protocol || ''));
        const net1 = await tcpPing('1.1.1.1', 443, 2500);
        const tcp = (await Promise.all(real.map(async (x) => ({ s: x, ms: await tcpPing(x.server, x.port, 2500) })))).filter((x) => x.ms != null).sort((a, b) => a.ms - b.ms);
        this._diag.push(`net1.1.1.1:${net1 == null ? 'fail' : net1 + 'ms'} tcp:${tcp.length}/${real.length}`);
        for (const { s } of tcp.slice(0, 2)) {
          if (this._cancel) break outer;
          try {
            const ms = await this._tryServer(s, 8000);
            if (this._cancel) { await this._teardown(); break outer; }
            this._onConnected(s, ms, G(s), byCountry);
            result = { connected: true };
            break outer;
          } catch (e) {
            lastCode = e.code || 'core_failed';
            this._diag.push(`${s.protocol}@tcpfallback: ${lastCode}`);
            await this._teardown().catch(() => {});
            if (lastCode === 'need_admin' || lastCode === 'tun_setup_failed') { result = { connected: false, code: lastCode, fatal: true }; break outer; }
          }
        }
      }
      if (this._cancel) break;
      if (Array.isArray(this.settings.lastGood) && this.settings.lastGood.length) { const dead = new Set(res.filter((r) => r.ms == null && r.s).map((r) => r.s.id)); if (dead.size) this.settings.lastGood = this.settings.lastGood.filter((x) => !dead.has(x)); } // کانفیگ مرده از فهرست «سالم‌ها» می‌افتد
      for (const r of res) {
        if (r.ms == null) { if (r.done) failed.push(r.s.raw); } else anyAlive = true;
      }
      const alive = res.filter((r) => r.ms != null).sort((a, b) => (a.kb != null && b.kb != null ? b.kb - a.kb : a.kb != null ? -1 : b.kb != null ? 1 : a.ms - b.ms)); // اگر سرعت اندازه‌گیری شده بود، پرسرعت‌ترین اول
      for (const { s } of alive) {
        if (this._cancel) break outer;
        try {
          const tC = Date.now();
          const ms = await this._tryServer(s, 0, { knownMs: (alive.find((a) => a.s === s) || {}).ms });
          this.log(`time_connect:${Date.now() - tC}ms`);
          if (this._cancel) { await this._teardown(); break outer; }
          if (mix) { this._lastOk = this._lastOk || {}; this._lastOk['@mix'] = s.id; }
          this._onConnected(s, ms, G(s), byCountry);
          result = { connected: true };
          break outer;
        } catch (e) {
          lastCode = e.code || 'core_failed';
          if (lastCode === 'too_slow') slow.push({ s, kb: e.kbps || 0 });
          this.log(`try_fail:${lastCode}`);
          (this._diag = this._diag || []).push(`${s.protocol || '?'}@${mix ? s.group : gid}: ${lastCode}${e.message && e.message !== lastCode ? ' (' + String(e.message).replace(/\s+/g, ' ').slice(0, 60) + ')' : ''}`);
          if (e.tail) this.log('md_tail:' + e.tail.replace(/\s+/g, ' ').slice(-300));
          this.state.detail = [e.message && e.message !== lastCode ? e.message : '', e.tail ? String(e.tail).replace(/\s+/g, ' ').slice(-220) : ''].filter(Boolean).join(' | ') || null;
          await this._teardown().catch(() => {});
          if (lastCode === 'tun_setup_failed' || lastCode === 'core_failed') this._dirty = true;
          if (lastCode === 'need_admin' || lastCode === 'root_denied' || lastCode === 'vpn_denied' || lastCode === 'tun_setup_failed') { result = { connected: false, code: lastCode, fatal: true }; break outer; }
        }
      }
    }
    // همه خیلی کند بودند: به سریع‌ترینِ آن‌ها وصل می‌شویم تا کاربر بی‌اتصال نماند
    if (!result.connected && !this._cancel && slow.length && lastCode === 'too_slow') {
      slow.sort((a, b) => b.kb - a.kb);
      try {
        const ms = await this._tryServer(slow[0].s, 0, { minKBps: 0 });
        if (!this._cancel) { this._onConnected(slow[0].s, ms, G(slow[0].s), byCountry); result = { connected: true }; }
        else await this._teardown();
      } catch (e) { await this._teardown().catch(() => {}); lastCode = e.code || 'core_failed'; }
    }
    // گزارش منفی فقط وقتی دستگاه حداقل یک کانفیگ سالم دیده (یعنی اینترنت خودش مشکل نداشته)
    if (mix) {
      if (anyAlive) { const by = {}; for (const r of failed) { const sv = pool.find((x) => x.raw === r); if (sv) (by[sv.group] = by[sv.group] || []).push(r); } for (const [g, l] of Object.entries(by)) if (!/^vpn_/.test(g)) this.account.reportFailed(g, l).catch(() => {}); }
    } else if (anyAlive && failed.length && !isCustomId(gid) && !byCountry && !/^vpn_/.test(gid)) this.account.reportFailed(gid, failed.filter(Boolean)).catch(() => {});
    if (!result.connected && !result.code) result.code = lastCode;
    return result;
  }

  async _tryServer(server, checkMs = 0, opts = {}) {
    const isWin = process.platform === 'win32';
    const lin = process.platform === 'linux';
    // لینوکس: تونل کل سیستم با pkexec (رمز ادمین یک‌بار)؛ اگر pkexec نبود یا کاربر خاموشش کرد، حالت پروکسی سیستم
    const andr = process.platform === 'android'; // اندروید: VpnService همیشه تونل کل گوشی می‌دهد؛ تونل را خود لایهٔ بومی می‌سازد
    let useTun = isWin ? (/^6\.1\./.test(require('node:os').release()) ? false : await tun.isAdmin()) : andr ? true : lin;
    if (lin && !(await tun.canElevate())) throw coded('need_root'); // لینوکس: فقط حالت تونل (دسترسی مدیر اجباری)
    if (isWin && !useTun) throw coded('need_admin'); // در ویندوز فقط حالت VPN (تونل) وجود دارد
    const isDns = server.protocol === 'masterdns';
    const sub = server.core === 'singbox';
    if (isDns && server.shared) {
      // ریزالورهای مشترک (Resolver.txt ریپو)
      const rs = this.account.sharedResolvers();
      if (!rs.length) throw coded('no_resolvers');
      server = { ...server, resolvers: rs };
    }
    // ریزالورها زیاد (یا کشف‌شده) باشند، مسیر جدا برای هر کدام ممکن نیست؛ پردازهٔ هسته مستقیم از کارت شبکهٔ واقعی می‌رود
    const dnsDirect = isDns && (server.resolvers.length > 64 || (server.engine === 'soar' && server.discovery));
    // ریزالورهای زیاد، آی‌پی‌های نامعلومی دارند که از تونل مستثنا نمی‌شوند (در لینوکس پردازه‌محور نداریم) ⇒ برای این‌ها پروکسی سیستم
    // لینوکس: دیگر حالت پروکسی نداریم؛ هسته‌های کمکی با قاعدهٔ process مستقیم می‌روند (مثل ویندوز)
    let upstreamPort = 0;
    if (sub) {
      const bin = this.sbBin;
      if (!bin) throw coded('core_missing', server.core);
      upstreamPort = await pickPort(18000);
      const sc = new SubCoreRunner({ kind: server.core, binPath: bin, workDir: path.join(this.userData, 'run') });
      this.mdRunner = sc;
      sc.on('exit', () => { if (this.mdRunner === sc) this._coreDied(); });
      if (useTun) {
        // آدرس سرور (یا DNS اسلیپ‌نت) باید بیرون از تونل سیستم برود
        this.settings.tunState = { bypass: [] }; this._saveSettings();
        const hosts = [server.server];
        const early = await tun.bypassOnly(hosts).catch((e) => { throw coded('tun_setup_failed', e.message); });
        this.settings.tunState = early; this._saveSettings();
      }
      await sc.start(server, upstreamPort);
    }
    if (isDns) {
      // ابتدا کلاینت MasterDnsVPN و تونل DNS؛ بعد Xray از SOCKS5 محلی آن عبور می‌کند.
      // ریزالورها باید مستقیم (بیرون از تونل سیستم) بروند، وگرنه حلقه می‌شود.
      upstreamPort = await pickPort(18000);
      const md = new MasterDnsRunner({ binPath: this._dnsBin(server), workDir: path.join(this.userData, 'run') });
      this.mdRunner = md;
      md.on('exit', () => { if (this.mdRunner === md) this._coreDied(); });
      if (useTun && !dnsDirect) {
        // مسیر مستقیم ریزالورها باید قبل از بالاآمدن تونل سیستم برقرار باشد
        this.settings.tunState = { bypass: [] };
        this._saveSettings();
        const early = await tun.bypassOnly(server.resolvers).catch((e) => { throw coded('tun_setup_failed', e.message); });
        this.settings.tunState = early;
        this._saveSettings();
      }
      await md.start(server, upstreamPort);
    }
    const socksPort = await pickPort(10808);
    const httpPort = await pickPort(10809 === socksPort ? 10810 : 10809);
    const split = andr ? null : this.settings.split; // اندروید: تونل انتخابی را VpnService انجام می‌دهد (نه قاعدهٔ process)
    const bypassIranOn = useTun && !andr && this.settings.bypassIran !== false && this._geoCheck();
    const physIf = useTun && (bypassIranOn || dnsDirect || (split && split.mode !== 'all')) ? await tun.physicalInterface() : null;
    this._apiPort = await pickPort(11000);
    this._httpPort = httpPort;
    this._tunName = 'IwanaTun' + String(Date.now() % 1000000);
    // فقط لینوکس+تونل: دامنهٔ سرور از قبل به IP نگاشت می‌شود تا حل‌کردنش داخل خود تونل نیفتد (حلقه)
    let hosts = null;
    if ((lin || isWin) && useTun && server.server && !/^\d+\.\d+\.\d+\.\d+$/.test(server.server) && !/:/.test(server.server)) {
      try { const ips = await require('dns').promises.resolve4(server.server); if (ips[0]) hosts = { [server.server]: ips[0] }; } catch { /* */ }
    }
    const config = buildXrayConfig(server, { hosts, dnsHijack: useTun, socksPort, httpPort, tun: useTun, tunName: this._tunName, upstreamPort, split, physIf, apiPort: this._apiPort, bypassIran: andr ? this.settings.bypassIran !== false && this._geoOk !== false : bypassIranOn, directProcess: andr ? null : dnsDirect ? [path.basename(this._dnsBin(server))] : null });
    const runner = new (lin && useTun ? LinuxTunRunner : XrayRunner)({ binPath: this.binPath, assetDir: this.assetDir, workDir: path.join(this.userData, 'run') });
    this.runner = runner;
    runner.on('exit', () => { if (this.runner === runner) this._coreDied(); });
    try { await runner.start(config); } catch (e) {
      // لینوکس با تونل: اگر پوستهٔ root/Xray بالا نیامد، امتحان ده‌ها کانفیگ دیگر بی‌فایده است؛ همان‌جا با دلیل واقعی خطا بده (به‌جای چرخیدنِ بی‌صدا در «در حال اتصال»)
      if (lin && useTun && e && e.code !== 'root_denied' && e.code !== 'need_root') throw coded('tun_setup_failed', ((e.code || '') + ' ' + (e.message && e.message !== e.code ? e.message : '') + ' | ' + String(runner.tail || '').replace(/\s+/g, ' ').slice(-250)).trim().slice(0, 600));
      throw e;
    }
    // کشور خروجی را هم‌زمان با راه‌اندازی تونل سیستم و تست اتصال می‌گیریم تا هنگام «متصل» آماده باشد
    // ساخت تونل سیستم هم‌زمان با تست اتصال/سرعت (از پروکسی محلی Xray؛ مستقل از تونل است) تا چند ثانیه کوتاه‌تر شود
    let setupP = null;
    if (useTun) {
      // ردیابی قبل از اجرا تا در صورت کرش، پاک‌سازی بعدی ممکن باشد
      if (!isDns && !sub) { this.settings.tunState = { bypass: [] }; this._saveSettings(); }
      setupP = tun.setup(isDns || sub ? [] : server.server, this._tunName).then((st) => { this.settings.tunState = st; this._saveSettings(); });
      setupP.catch(() => {});
    }
    const waitSetup = async () => {
      if (!setupP) return;
      await setupP.catch((e) => { throw coded('tun_setup_failed', (e.message + ' | xray: ' + String(runner.tail || '').replace(/\s+/g, ' ').slice(-250)).slice(0, 600)); });
    };
    try {
    // بررسی واقعی روی همین تونل (مثل «تأخیر واقعی» v2rayNG): فقط به سروری وصل می‌شویم که ترافیک واقعی از آن رد شود
    let check = await checkViaHttpProxy(httpPort, checkMs || (isDns ? 24000 : 8000));
    // هسته‌های بالادستی (DNS، sing-box) بعد از «آماده» چند ثانیه طول می‌کشد تا واقعاً ترافیک بگذرانند؛ خطای فوری (مثل connection closed) را تا مهلت دوباره امتحان می‌کنیم
    if (!check.ok && (isDns || sub) && !/timeout/.test(String(check.code || ''))) {
      const end = Date.now() + (isDns ? 4000 : 8000);
      while (!check.ok && Date.now() < end && !this._cancel) {
        await new Promise((r) => setTimeout(r, 500));
        check = await checkViaHttpProxy(httpPort, 8000);
      }
    }
    if (!check.ok) { const er = coded('no_traffic', check.code); if (this.mdRunner && this.mdRunner.tail) er.tail = String(this.mdRunner.tail).split(/\r?\n/).filter(Boolean).slice(-4).join(' / ').slice(0, 300); throw er; }
    this._geoP = { id: server.id, p: geoViaHttpProxy(httpPort, 6000).catch(() => null) }; // بعد از اولین موفقیت واقعی (تا با تست اتصال رقابت نکند)
    this._proxyInfo = null;
    if ((lin || isWin) && !useTun) {
      // لینوکس بدون تونل (pkexec نیست یا هسته‌ای که تونل نمی‌شود): پروکسی سیستم (گنوم/KDE) را تنظیم می‌کنیم و آدرس را هم نشان می‌دهیم
      this._proxyInfo = { http: '127.0.0.1:' + httpPort, socks: '127.0.0.1:' + socksPort, system: false };
      try {
        if (this.settings.proxyPrev) await sysproxy.disable(this.settings.proxyPrev).catch(() => {});
        const r = await sysproxy.enable(httpPort, socksPort);
        if (r && r.prev) { this.settings.proxyPrev = r.prev; this._saveSettings(); this._proxyInfo.system = true; }
      } catch (e) { this.log('sysproxy_failed:' + String(e.message).slice(0, 80)); }
    }
    // کانفیگ‌های سرورهای خود برنامه که «وصل می‌شوند ولی عملاً کند/گیرکرده‌اند» حذف شوند؛ تست سرعت هم‌زمان با ساخت تونل است (زمان اضافه نمی‌گیرد).
    // کانفیگ دستی کاربر و هسته‌های DNS/ساب هیچ‌وقت به‌خاطر سرعت حذف نمی‌شوند.
    const mine = !isCustomId(server.group) && !server.custom;
    const minKBps = opts.minKBps != null ? opts.minKBps : (isDns || sub || !mine || andr || isWin ? 0 : 50);
    const speedP = minKBps > 0 ? speedViaHttpProxy(httpPort, andr ? 1300 : 2200, 120000).catch(() => null) : null;
    await waitSetup(); // تونل کامل شود، بعد کلید‌قطع‌کن (فایروال)
    if (useTun && this.settings.killSwitch) await tun.killSwitchOn(this._exes(), this._tunName).catch((e) => this.log('killswitch_failed:' + String(e.message).slice(0, 80)));
    else await tun.killSwitchOff().catch(() => {});
    this._holdKill = false;
    await waitSetup();
    if (speedP) {
      const kb = await speedP;
      this.log('speed:' + (kb == null ? '?' : kb));
      if (kb != null && kb < minKBps) throw Object.assign(coded('too_slow'), { kbps: kb });
    }
    // پینگ واقعی بعد از «متصل» اندازه‌گیری و جایگزین می‌شود؛ تا آن موقع زمان همین بررسیِ واقعی نشان داده می‌شود
    setTimeout(() => {
      if (this.runner !== runner || this._cancel) return;
      this._measurePing(server, httpPort).then((pm) => { if (pm && this.runner === runner && this.state.phase === 'connected') { this._pingHist = [pm]; this._spike = 0; this._set({ ping: pm }); } }).catch(() => {});
    }, 400);
    return check.ms;
    } catch (e) {
      if (setupP) await setupP.catch(() => {}); // تونلی که نیمه‌کاره مانده پیش از خطا تمام شود تا پاک‌سازی درست انجام شود
      throw e;
    }
  }

  /** حجم رد‌شده از خروجی proxy (آپلود/دانلود) از StatsService خود Xray */
  _readBytes() {
    const port = this._apiPort;
    if (!port) return Promise.resolve({ up: 0, down: 0 });
    return new Promise((resolve) => {
      execFile(this.binPath, ['api', 'statsquery', `--server=127.0.0.1:${port}`, '-pattern', 'outbound>>>proxy'], { windowsHide: true, timeout: 3000 }, (e, out) => {
        let up = 0, down = 0;
        try {
          for (const s of JSON.parse(out).stat || []) {
            if (/>>>uplink$/.test(s.name)) up += Number(s.value) || 0; else if (/>>>downlink$/.test(s.name)) down += Number(s.value) || 0;
          }
        } catch { /* بدون آمار */ }
        resolve({ up, down });
      });
    });
  }
  async _flushUsage() {
    const u = this._usage;
    this._usage = null;
    if (!u) return;
    const sec = (Date.now() - u.since) / 1000;
    const { up, down } = await this._readBytes();
    this._apiPort = 0;
    if (sec >= 5) this.usage.add({ sec, up, dn: down });
    this.emit('usage', this.usage.summary());
    // ارسال آمار به ورکر تا وقتی تونل برقرار است (حداکثر ۳ ثانیه)؛ بعدش ورکر دوباره خاموش می‌شود
    await Promise.race([this.account.endSession(u.category, sec, up, down).catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
  }

  async _teardown() {
    clearInterval(this._wd);
    await Promise.race([this._flushUsage().catch(() => {}), new Promise((r) => setTimeout(r, 600))]);
    this.account.online = false;
    const runner = this.runner;
    this.runner = null;
    if (runner) await runner.stop();
    const md = this.mdRunner;
    this.mdRunner = null;
    if (md) await md.stop();
    if (this.settings.tunState) {
      await tun.cleanup(this.settings.tunState);
      this.settings.tunState = null;
      this._saveSettings();
    }
    if (!this._holdKill) await tun.killSwitchOff().catch(() => {});
    if (this.settings.proxyPrev) {
      await sysproxy.disable(this.settings.proxyPrev).catch(() => {});
      this.settings.proxyPrev = null;
      this._saveSettings();
    }
  }

  // سقف هر اتصال (فقط غیرپرمیوم): پس از پایان قطع می‌شود و کاربر می‌تواند دوباره وصل شود
  _clearLimit() {
    clearTimeout(this._limitTimer);
    this._limitTimer = null;
    if (this.state.limitEndsAt) this.state = { ...this.state, limitEndsAt: null };
  }
  _armLimit(since) {
    clearTimeout(this._limitTimer);
    this._limitTimer = null;
    const lim = this.account.info.sessionLimit;
    if (!since || this.account.info.premium || !lim || !lim.limited || !lim.session_seconds) {
      if (this.state.limitEndsAt) this._set({ limitEndsAt: null });
      return;
    }
    const endsAt = since + lim.session_seconds * 1000;
    this._set({ limitEndsAt: endsAt });
    this._limitTimer = setTimeout(async () => {
      if (this.state.phase !== 'connected') return;
      await this.disconnect();
      this._set({ notice: 'session_ended' });
    }, Math.max(0, endsAt - Date.now()));
    if (this._limitTimer.unref) this._limitTimer.unref();
  }

  /** بازخورد کاربر دربارهٔ اتصال: «خیر» → کانفیگ به ورکر گزارش می‌شود تا برای بقیه کمتر انتخاب شود (کانفیگ شخصی گزارش نمی‌شود) */
  feedback(ok) {
    const s = this.servers.find((x) => x.id === this.state.serverId);
    if (!ok && s && s.raw && !s.custom && !isCustomId(s.group) && !/^vpn_/.test(s.group)) this.account.reportFailed(s.group, [s.raw]).catch(() => {});
    // «کند/قطع»: همان سرور/کشور، ولی با یک کانفیگ دیگر دوباره وصل می‌شویم
    if (!ok && s && this.state.phase === 'connected') {
      this._avoid = new Set([...(this._avoid || []), s.id]);
      this._teardown().catch(() => {}).then(() => { this._set({ phase: 'idle' }); return this.connect(); }).catch(() => {}).finally(() => { this._avoid = null; });
    }
    return { ok: true };
  }

  async disconnect() {
    this._cancel = true;
    this._holdKill = false;
    this._clearLimit();
    if (this.state.phase === 'idle' && !this.state.error) { await tun.killSwitchOff().catch(() => {}); return; }
    // رابط فوراً «قطع» می‌شود؛ پاک‌سازی مسیرها و پروکسی در پس‌زمینه تمام می‌شود و اتصال بعدی منتظرش می‌ماند
    this._tdP = this._teardown().catch(() => {});
    this.log('disconnected');
    this._set({ phase: 'idle', ping: null, error: null, since: null, auto: false, limitEndsAt: null, activeGroup: null, region: null, ip: null, fromGroup: null });
  }

  async shutdown() {
    this._cancel = true;
    await this._stopTunnel().catch(() => {});
    this._holdKill = false;
    this._clearLimit();
    clearInterval(this._renewTimer);
    if (this._tdP) await this._tdP;
    await this._teardown().catch(() => {});
  }

  snapshot() {
    return {
      settings: this.publicSettings(),
      ...this.serversPayload(),
      status: { ...this.state, proxy: this.state.phase === 'connected' ? this._proxyInfo || null : null },
      account: this.account.publicInfo(),
      usage: this.usage.summary(),
      gate: { blocked: !!this.versionBlocked },
      versions: { app: this.appVersion, core: this.coreVersion, tags: this.cores.info() },
      events: this.events.slice(-40),
    };
  }
}

module.exports = { Engine };
