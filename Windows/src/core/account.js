'use strict';
// ارتباط با ورکر ایوانا: نشست (با کلید یا بی‌کلید)، تمدید هر ۲۴ ساعت، دریافت کانفیگ‌ها، سقف هر اتصال، تبلیغ و وضعیت آپدیت.
const { EventEmitter } = require('node:events');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { fragFetch, dnsFetch } = require('./dnsResolve');
const { race } = require('./race');
const { decodeSubBody } = require('./custom');
const { jsonToLinks } = require('./parser');
const { Source, CATS, VPN_LIST, RESOLVER_LIST, fillResolvers, parseVpnList } = require('./source');

const DEFAULT_API = 'https://serv.iwanavpn.workers.dev';
const coded = (code, msg) => Object.assign(new Error(msg || code), { code });

/** دلیل قابل‌فهم برای خطای شبکه (نام‌یابی، زمان‌بندی، TLS، رد اتصال) */
function describeNetError(e) {
  const c = e && ((e.cause && (e.cause.code || e.cause.message)) || e.code || e.message || e.name) || '';
  const s = String(c);
  if (/^dns_/.test(String(e && e.code))) return String(e.code).replace('dns_resolve_failed', 'dns').replace('dns_timeout', 'timeout').replace('dns_connect_failed', 'reset');
  if (/ENOTFOUND|EAI_AGAIN|ERR_NAME_NOT_RESOLVED|getaddrinfo/i.test(s)) return 'dns';
  if (/TimeoutError|ETIMEDOUT|ERR_TIMED_OUT|ERR_CONNECTION_TIMED_OUT|aborted/i.test(s) || (e && e.name === 'TimeoutError')) return 'timeout';
  if (/CERT|TLS|SSL|ERR_SSL|ERR_CERT/i.test(s)) return 'tls';
  if (/ECONNREFUSED|ECONNRESET|ERR_CONNECTION_(REFUSED|RESET|CLOSED)|ERR_EMPTY_RESPONSE/i.test(s)) return 'reset';
  if (/ERR_INTERNET_DISCONNECTED|ENETUNREACH|EHOSTUNREACH|ERR_NETWORK_CHANGED/i.test(s)) return 'offline';
  return 'other';
}

class Account extends EventEmitter {
  constructor({ userData, appVersion, vault = null, apiUrl = DEFAULT_API, fetchImpl = (...a) => fetch(...a), now = () => Date.now() }) {
    super();
    this.userData = userData;
    this.appVersion = appVersion;
    this.vault = vault;
    this.apiUrl = apiUrl.replace(/\/+$/, '');
    this.primary = this.apiUrl;
    this.resolvers = [];
    this.dnsFirst = false;
    this.via = 'api';
    this.dnsOpts = {};
    this.lastError = null;
    this.fetch = fetchImpl;
    this.frag = !process.env.NODE_TEST_CONTEXT; // مسیر ClientHello تکه‌شده (در تست‌ها خاموش)
    this.now = now;
    this.deviceId = null;
    this.key = null;
    this.token = null;
    this.expiresAt = 0;
    this.info = { premium: false, mode: null, hasKey: false, keyHint: null, ads: null, sessionLimit: { limited: false }, update: null, keyRequired: false, notice: null, categories: [], resources: '' };
    this._pending = null;
    this.online = false; // ورکر فقط وقتی کاربر به یک فیلترشکن وصل است فعال می‌شود
    this.source = new Source(this);
    this.groupCache = {};
  }

  _file() { return path.join(this.userData, 'account.json'); }
  load() {
    let j = {};
    try { j = JSON.parse(fs.readFileSync(this._file(), 'utf8')); } catch { /* اولین اجرا */ }
    this.deviceId = /^[A-Za-z0-9_-]{16,64}$/.test(j.deviceId || '') ? j.deviceId : 'dv' + crypto.randomBytes(16).toString('hex');
    this._loadCache();
    this.info.hasKey = !!this.key;
    this.info.keyHint = this.key ? this.key.slice(-4) : null;
    this._save();
  }
  _save() {
    try {
      fs.mkdirSync(this.userData, { recursive: true });
      fs.writeFileSync(this._file(), JSON.stringify({ deviceId: this.deviceId }), { mode: 0o600 });
    } catch { /* اختیاری */ }
  }
  _emit() { this.emit('account', this.publicInfo()); }
  publicInfo() { return { ...this.info, loggedIn: !!this.token }; }
  /** متن «منابع ما» (از پنل مدیر) */
  async resources() {
    await this.status().catch(() => {});
    return this.info.about || this.info.resources || '';
  }
  /** فقط لینک‌هایی که خود ورکر داده مجاز به باز شدن‌اند */
  allowedLinks() {
    const l = new Set();
    for (const m of String((this.info.about || '') + '\n' + (this.info.resources || '')).matchAll(/https:\/\/[^\s|<>"')(]+/g)) l.add(m[0]);
    if (this.info.update && this.info.update.url) l.add(this.info.update.url);
    for (const a of (this.info.ads && this.info.ads.items) || []) if (a.link) l.add(a.link);
    return l;
  }

  /** درخواست به ورکر: چند مسیر هم‌زمان (عادی، ClientHello تکه‌شده، DNS کاربر)؛ اولین پاسخ برنده است. */
  async _fetch(url, init = {}) {
    const R = this.resolvers.length > 0, dnsFirst = R && this.dnsFirst;
    let res5 = null;
    this.dnsErr = null;
    const wrap = (via, fn) => async (i) => { const r = await fn(i); if (r.status >= 500) { res5 = r; throw Object.assign(new Error('http_' + r.status), { code: 'http_' + r.status }); } this._via = via; return r; };
    const strats = [
      { via: 'api', delay: dnsFirst ? 7000 : 0, run: wrap('api', (i) => this.fetch(url, i)) },
      ...(this.frag ? [{ via: 'api', delay: dnsFirst ? 8500 : 900, run: wrap('api', (i) => fragFetch(url, i, {})) }] : []),
      ...(R ? [
        { via: 'dns', delay: dnsFirst ? 0 : 1800, run: wrap('dns', (i) => dnsFetch(url, i, { resolvers: this.resolvers, ...this.dnsOpts })) },
        ...(this.frag ? [{ via: 'dns', delay: dnsFirst ? 700 : 2600, run: wrap('dns', (i) => dnsFetch(url, i, { resolvers: this.resolvers, ...this.dnsOpts, frag: true })) }] : []),
      ] : []),
    ];
    try {
      const r = await race(strats, init, { onFail: (st, e) => { if (st.via === 'dns') this.dnsErr = describeNetError(e); }, onWin: (st) => { if (st.via === 'api' && dnsFirst && !this.dnsErr) this.dnsErr = 'dns_slow'; } });
      this.via = this._via;
      return r;
    } catch (e) { if (res5) return res5; throw e; }
  }

  async _call(method, p, body, auth = true) {
    if (!this.online) throw coded('offline');
    const headers = { 'content-type': 'application/json', 'x-app-version': this.appVersion, 'user-agent': `IwanaVPN/${this.appVersion}` };
    if (auth && this.token) headers.authorization = 'Bearer ' + this.token;
    let res, err;
    for (let attempt = 0; attempt < 2 && !res; attempt++) {
      try {
        res = await this._fetch(this.apiUrl + p, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(this.resolvers.length ? 25000 : 15000) });
      } catch (e) { err = e; }
    }
    if (!res) {
      this.lastError = describeNetError(err);
      throw Object.assign(coded('api_unreachable'), { detail: this.lastError });
    }
    this.lastError = null;
    let data = null;
    try { data = await res.json(); } catch { /* غیر JSON */ }
    if (res.status === 426) {
      const e = (data && data.error) || {};
      this.info.update = { required: true, url: e.url || null, message: e.message || null, latest: e.latest || null };
      this._emit();
      throw coded('update_required');
    }
    return { status: res.status, data };
  }

  _applySession(d) {
    this.token = d.token;
    this.expiresAt = d.expires_at;
    Object.assign(this.info, {
      premium: !!d.premium, mode: d.mode || this.info.mode, categories: d.categories || [], ads: d.ads || this.info.ads || null,
      sessionLimit: d.session_limit || { limited: false }, keyRequired: false,
    });
    if (d.update && !d.update.required) this.info.update = d.update.available ? { required: false, available: true, url: d.update.url, latest: d.update.latest } : null;
    this._emit();
  }

  /** وضعیت عمومی (بدون نیاز به نشست): حالت، نیاز به کلید و آپدیت */
  async status() {
    if (!this.online) return;
    try {
      const { status, data } = await this._call('GET', '/v1/status', null, false);
      if (status === 200 && data) {
        this.info.mode = data.mode;
        this.info.keyRequired = false;
        this.info.resources = typeof data.resources === 'string' ? data.resources : '';
        this._saveCache();
        const u = data.update;
        if (u && u.required) this.info.update = { required: true, url: u.url, message: u.message, latest: u.latest };
        else if (u && u.available) this.info.update = { required: false, available: true, url: u.url, latest: u.latest };
        else this.info.update = null;
        this._emit();
      }
    } catch (e) {
      if (e.code !== 'update_required') throw e;
    }
  }

  async ensureSession({ force = false } = {}) {
    if (!force && this.token && this.expiresAt - 60000 > this.now()) return;
    if (this._pending) return this._pending;
    this._pending = this._renew().finally(() => { this._pending = null; });
    return this._pending;
  }

  async _renew() {
    const keep = this.token;
    this.token = null;
    const { status, data } = await this._call('POST', '/v1/auth/session', { device_id: this.deviceId, platform: process.platform, os_release: os.release().split('.')[0] === '10' ? os.release() : os.release().slice(0, 20), arch: process.arch }, false).catch((e) => { this.token = keep; throw e; });
    if (status === 200) { this._applySession(data); return; }
    this.token = keep;
    throw coded('api_unreachable');
  }

  /** دسته‌ها (هر دسته = یک «سرور» در اپ) مستقیم از ریپوی GitHub؛ دستهٔ ناموفق از آخرین نسخهٔ موفق می‌آید */
  async fetchGroups() {
    const linesOf = (t) => { if (/^\s*[{[]/.test(t)) { const l = jsonToLinks(t); if (l.length) t = l.join('\n'); } return decodeSubBody(t); };
    const linesOf2 = (t) => linesOf(t).split(/\r?\n/).map((x) => x.trim()).filter((x) => /^[a-z0-9]+:\/\//i.test(x)).map((x) => fillResolvers(x, this.groupCache['resolvers'] || []));
    const grab = (target) => this.source.text(target).then((t) => linesOf2(t), () => null);
    const resolverTxt = await this.source.text(RESOLVER_LIST).catch(() => null);
    if (resolverTxt !== null) { this.groupCache['resolvers'] = [...new Set([...String(resolverTxt).matchAll(/\b(\d{1,3}(?:\.\d{1,3}){3}(?::\d{1,5})?)\b/g)].map((m) => m[1]).filter((x) => { const [ip, pt] = x.split(':'); const o = ip.split('.').map(Number); return o.every((n) => n <= 255) && o[0] < 224 && (pt === undefined || (Number(pt) >= 1 && Number(pt) <= 65535)) && !/^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x); }))].slice(0, 20000); }
    const resolvers = Array.isArray(this.groupCache['resolvers']) ? this.groupCache['resolvers'] : [];
    const [fixed, vpn] = await Promise.all([
      Promise.all(CATS.map(async (c) => ({ c, parts: await Promise.all(c.files.map(grab)) }))),
      this.source.text(VPN_LIST).catch(() => null),
    ]);
    const groups = [];
    let okCount = 0;
    for (const { c, parts } of fixed) {
      let lines;
      if (parts.some((p) => p !== null)) { okCount++; lines = [...new Set(parts.flat().filter(Boolean))]; this.groupCache[c.id] = lines; }
      else lines = this.groupCache[c.id];
      if (lines && lines.length) groups.push({ id: c.id, label: c.label, lines });
    }
    // سرورهای پویا: خطوط VPN.txt
    let dyn = null;
    if (vpn !== null) { dyn = parseVpnList(vpn); this.dynList = dyn.map((d) => ({ id: 'vpn_' + crypto.createHash('sha1').update(d.key).digest('hex').slice(0, 8), name: d.name, url: d.url })); }
    const fixedKeys = new Set(CATS.flatMap((c) => c.files.map((f) => 'iwanian/sub/' + f.toLowerCase())));
    const list = (dyn || []).filter((d) => !fixedKeys.has(d.key)).map((d) => ({ d, id: 'vpn_' + crypto.createHash('sha1').update(d.key).digest('hex').slice(0, 8) }));
    const dres = await Promise.all(list.map(async (x) => ({ ...x, lines: await grab(x.d.url) })));
    const keep = new Set();
    for (const x of dres) {
      keep.add(x.id);
      let lines = x.lines;
      if (lines !== null) { okCount++; this.groupCache[x.id] = lines; this.groupCache['name_' + x.id] = x.d.name; }
      else lines = this.groupCache[x.id];
      if (lines && lines.length) groups.push({ id: x.id, label: x.d.name, lines });
    }
    if (dyn) for (const k of Object.keys(this.groupCache)) if (k.startsWith('vpn_') && !keep.has(k)) { delete this.groupCache[k]; delete this.groupCache['name_' + k]; }
    if (!okCount) throw Object.assign(coded('api_unreachable'), { detail: 'source_unreachable' + (this.source.lastErr ? ' (' + this.source.lastErr + ')' : '') });
    this._saveCache();
    return { groups };
  }

  sharedResolvers() { return Array.isArray(this.groupCache['resolvers']) ? this.groupCache['resolvers'] : []; }
  _cfile() { return path.join(this.userData, 'datacache.json'); }
  _loadCache() {
    try {
      const j = JSON.parse(fs.readFileSync(this._cfile(), 'utf8'));
      if (j.groups && typeof j.groups === 'object') this.groupCache = j.groups;
      if (typeof j.resources === 'string') this.info.resources = j.resources;
      if (typeof j.about === 'string') this.info.about = j.about;
      if (j.ads && Array.isArray(j.ads.items)) this.info.ads = j.ads;
    } catch { /* اولین اجرا */ }
  }
  _saveCache() { try { fs.mkdirSync(this.userData, { recursive: true }); fs.writeFileSync(this._cfile(), JSON.stringify({ groups: this.groupCache, resources: this.info.resources || '', about: this.info.about || '', ads: this.info.ads || null })); } catch { /* اختیاری */ } }

  /** تبلیغات: در پوشهٔ pic/ ریپو یک عکس و یک فایل txt هم‌نام که آدرس تبلیغ داخلش است (خط اول، https) */
  async loadAds() {
    const files = await this.source.list('pic', { fresh: true });
    const base = (n) => n.replace(/\.[^.]+$/, '');
    const key = (n) => base(n).trim().toLowerCase();
    const txts = new Map(files.filter((f) => /\.txt$/i.test(f.name)).map((f) => [key(f.name), f.name]));
    // فقط عکسی که txt هم‌نام با لینک https دارد
    const imgs = files.filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f.name)).slice(0, 12);
    const old = ((this.info.ads && this.info.ads.items) || []);
    const items = [];
    for (const f of imgs) {
      try {
        if (!txts.has(key(f.name))) continue;
        const link = String((await this.source.text('pic/' + txts.get(key(f.name)))).split(/\r?\n/)[0] || '').trim();
        if (!/^(https:\/\/|tg:\/\/)[^\s<>"']{4,500}$/.test(link)) continue; // لینک https یا تلگرام (tg://resolve?domain=...)
        const ver = f.sha || String(f.size || '') || String(Math.floor(Date.now() / 60000));
        const prev = old.find((x) => x.id === base(f.name) && x.sha && x.sha === f.sha);
        let image;
        if (prev) image = prev.image;
        else {
          const buf = await this.source.bytes('pic/' + f.name, 30 * 1024 * 1024, { ver });
          const ext = f.name.split('.').pop().toLowerCase();
          const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'png' ? 'image/png' : ext === 'gif' ? 'image/gif' : 'image/webp';
          image = `data:${mime};base64,${buf.toString('base64')}`;
        }
        items.push({ id: base(f.name), sha: f.sha || '', title: '', text: '', link, image });
      } catch {
        // دانلود این عکس نشد: نسخهٔ قبلی‌اش (اگر بود) بماند تا بنر نپرد
        const prev = old.find((x) => x.id === base(f.name));
        if (prev) items.push(prev);
      }
    }
    this.loadAbout().catch(() => {});
    // لیست خالی/خطای شبکه بنر را پاک نکند؛ فقط وقتی پوشه واقعاً خوانده شد و تبلیغ معتبری نداشت پاک می‌شود
    if (items.length) this.info.ads = { interval_seconds: 3, items };
    else if (files.length && !imgs.length) this.info.ads = null;
    this._saveCache(); this._emit();
    return items.length;
  }

  /** «درباره ما»: فایل US.txt ریپو؛ هر خط = یک خط در اپ، لینک وسط جمله به شکل نام(لینک) */
  async loadAbout() {
    const t = String(await this.source.text('US.txt')).replace(/\r/g, '').trim();
    if (!t) return;
    this.info.about = t.slice(0, 20000);
    this._saveCache(); this._emit();
  }

  /** گزارش کانفیگ‌های ناسالم (فقط وقتی دستگاه خودش اینترنت سالم داشته) */
  // صف گزارش‌ها (کانفیگ‌های قطع + کشور کانفیگ‌ها): روی دیسک می‌ماند و با همان مسیر دریافت فهرست (DNS یا API) ارسال می‌شود
  _qfile() { return path.join(this.userData, 'pending.json'); }
  _q() {
    if (!this.q) { try { this.q = JSON.parse(fs.readFileSync(this._qfile(), 'utf8')); } catch { this.q = {}; } this.q.failed = this.q.failed || {}; this.q.regions = this.q.regions || {}; }
    return this.q;
  }
  _qsave() { try { fs.mkdirSync(this.userData, { recursive: true }); fs.writeFileSync(this._qfile(), JSON.stringify(this.q)); } catch { /* اختیاری */ } }
  async reportFailed(category, lines) {
    if (!lines.length) return;
    const q = this._q();
    q.failed[category] = [...new Set([...(q.failed[category] || []), ...lines])].slice(-200);
    this._qsave();
    await this.flushReports();
  }
  queueRegion(category, raw, cc) {
    if (!category || !raw || !/^[A-Z]{2}$/.test(cc)) return;
    const q = this._q();
    q.regions[category + '|' + crypto.createHash('sha1').update(raw).digest('hex').slice(0, 12)] = cc;
    const ks = Object.keys(q.regions); if (ks.length > 500) for (const k of ks.slice(0, ks.length - 500)) delete q.regions[k];
    this._qsave();
  }
  /** ریجن کانفیگ‌هایی که کاربران دیگر تشخیص داده‌اند ({هش۱۲: کد کشور}) */
  async remoteRegions(category) {
    if (!this.online) return {};
    await this.ensureSession();
    const r = await this._call('GET', '/v1/regions/' + encodeURIComponent(category)).catch(() => null);
    return r && r.data && r.data.regions && typeof r.data.regions === 'object' ? r.data.regions : {};
  }
  async flushReports() {
    if (this._flushing || !this.online) return;
    this._flushing = true;
    try {
      const q = this._q();
      if (!Object.keys(q.failed).length && !Object.keys(q.regions).length) return;
      await this.ensureSession();
      for (const [cat, lines] of Object.entries(q.failed)) {
        for (let i = 0; i < lines.length; i += 20) {
          const r = await this._call('POST', '/v1/report', { category: cat, failed: lines.slice(i, i + 20) }).catch(() => null);
          if (!r || r.status >= 500 || r.status === 0) return;
        }
        delete q.failed[cat]; this._qsave();
      }
      const regs = Object.entries(q.regions);
      for (let i = 0; i < regs.length; i += 50) {
        const items = regs.slice(i, i + 50).map(([k, cc]) => { const [category, h] = k.split('|'); return { category, h, cc }; });
        const r = await this._call('POST', '/v1/regions', { items }).catch(() => null);
        if (!r || r.status >= 500 || r.status === 0) return;
        for (const [k] of regs.slice(i, i + 50)) delete q.regions[k];
        this._qsave();
      }
    } catch { /* بعداً دوباره */ } finally { this._flushing = false; }
  }

  /** شروع اتصال: سقف همین اتصال را از ورکر می‌گیرد؛ اگر در دسترس نبود، آخرین مقدار معتبر می‌ماند */
  async startSession(category) {
    await this.ensureSession();
    const r = await this._call('POST', '/v1/usage/start', { category: category || '' }).catch((e) => { if (e.code === 'update_required') throw e; return null; });
    if (r && r.status === 200) {
      const d = r.data || {};
      this.info.sessionLimit = { limited: !!d.limited, session_seconds: d.session_seconds };
      this.info.mode = d.mode || this.info.mode;
      this._emit();
      if (d.daily && d.daily.exhausted) throw Object.assign(coded('daily_limit'), { resetsAt: d.daily.resets_at, limitSeconds: d.daily.limit_seconds });
    }
    return this.info.sessionLimit;
  }

  /** پایان اتصال: مدت و حجم برای آمار مدیر (بهترین‌تلاش؛ در صورت شکست برای بعد نگه داشته می‌شود) */
  async endSession(category, seconds, up = 0, down = 0) {
    const secs = Math.round(seconds || 0);
    if (secs < 5) return;
    this._pendingUsage = this._pendingUsage || [];
    this._pendingUsage.push({ category, seconds: secs, up: Math.round(up), down: Math.round(down) });
    const rest = [];
    for (const u of this._pendingUsage) {
      try {
        await this.ensureSession();
        const r = await this._call('POST', '/v1/usage/end', u);
        if (r.status >= 500) rest.push(u);
      } catch (e) { if (e.code === 'api_unreachable') rest.push(u); }
    }
    this._pendingUsage = rest.slice(-10);
  }
}

module.exports = { Account, DEFAULT_API };
