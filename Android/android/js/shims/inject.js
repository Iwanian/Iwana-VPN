import { Buffer } from 'buffer';
globalThis.Buffer = globalThis.Buffer || Buffer;
globalThis.process = globalThis.process || {
  platform: 'android', arch: 'arm64', env: {}, execPath: '/android/app', pid: 1, version: 'v0.0.0', versions: {},
  cwd: () => '/', nextTick: (f, ...a) => queueMicrotask(() => f(...a)), emitWarning() {}, on() {}, once() {}, off() {},
};

// ───── سازگاری با WebView قدیمی (اندروید ۵ تا ۷): تابع‌هایی که در Chrome قدیمی نیست ─────
(function () {
  const G = globalThis;
  const def = (o, k, v) => { if (!o[k]) { try { Object.defineProperty(o, k, { value: v, configurable: true, writable: true }); } catch (_) { /* */ } } };
  // مرورگر قدیمی (Chrome ۵۵ تا ۶۵) AbortController ندارد
  if (!G.AbortController) {
    const Sig = function () { this.aborted = false; this.reason = undefined; this._l = []; this.onabort = null; };
    Sig.prototype.addEventListener = function (t, f) { if (t === 'abort') this._l.push(f); };
    Sig.prototype.removeEventListener = function (t, f) { this._l = this._l.filter((x) => x !== f); };
    Sig.prototype.throwIfAborted = function () { if (this.aborted) throw this.reason; };
    G.AbortSignal = Sig;
    G.AbortController = function () { this.signal = new Sig(); };
    G.AbortController.prototype.abort = function (r) { const s = this.signal; if (s.aborted) return; s.aborted = true; s.reason = r || new Error('AbortError'); const ev = { type: 'abort', target: s }; if (typeof s.onabort === 'function') { try { s.onabort(ev); } catch (_) { /* */ } } s._l.slice().forEach((f) => { try { f(ev); } catch (_) { /* */ } }); };
  }
  def(String.prototype, 'padStart', function (n, p) { let s = String(this); p = p === undefined ? ' ' : String(p); if (s.length >= n || !p) return s; let pad = ''; while (pad.length < n - s.length) pad += p; return pad.slice(0, n - s.length) + s; });
  def(String.prototype, 'padEnd', function (n, p) { let s = String(this); p = p === undefined ? ' ' : String(p); if (s.length >= n || !p) return s; let pad = ''; while (pad.length < n - s.length) pad += p; return s + pad.slice(0, n - s.length); });
  def(Object, 'entries', (o) => Object.keys(o).map((k) => [k, o[k]]));
  def(Object, 'values', (o) => Object.keys(o).map((k) => o[k]));
  if (!G.queueMicrotask) G.queueMicrotask = (f) => Promise.resolve().then(f);
  def(Promise.prototype, 'finally', function (f) { const P = this.constructor; return this.then((v) => P.resolve(f()).then(() => v), (e) => P.resolve(f()).then(() => { throw e; })); });
  def(Promise, 'allSettled', (ps) => Promise.all(Array.from(ps, (p) => Promise.resolve(p).then((value) => ({ status: 'fulfilled', value }), (reason) => ({ status: 'rejected', reason })))));
  def(Promise, 'any', (ps) => new Promise((res, rej) => { const a = Array.from(ps); let n = a.length; const errs = []; if (!n) rej(new Error('AggregateError')); a.forEach((p, i) => Promise.resolve(p).then(res, (e) => { errs[i] = e; if (--n === 0) { const er = new Error('All promises were rejected'); er.errors = errs; rej(er); } })); }));
  def(Object, 'fromEntries', (it) => { const o = {}; for (const [k, v] of it) o[k] = v; return o; });
  def(Array.prototype, 'flat', function (d) { d = d === undefined ? 1 : d; return d < 1 ? this.slice() : this.reduce((a, x) => a.concat(Array.isArray(x) ? x.flat(d - 1) : [x]), []); });
  def(Array.prototype, 'flatMap', function (f, t) { return this.map(f, t).flat(1); });
  def(Array.prototype, 'at', function (i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return this[i]; });
  def(String.prototype, 'at', function (i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return this.charAt(i); });
  def(String.prototype, 'replaceAll', function (a, b) { return a instanceof RegExp ? this.replace(a, b) : this.split(String(a)).join(b); });
  def(String.prototype, 'matchAll', function* (re) { const g = new RegExp(re.source, re.flags.indexOf('g') < 0 ? re.flags + 'g' : re.flags); let m; while ((m = g.exec(this))) { yield m; if (m[0] === '') g.lastIndex++; } });
  def(String.prototype, 'trimStart', String.prototype.trimLeft);
  def(String.prototype, 'trimEnd', String.prototype.trimRight);
  if (G.AbortSignal && G.AbortController) {
    def(G.AbortSignal, 'timeout', (ms) => { const c = new G.AbortController(); setTimeout(() => c.abort(), ms); return c.signal; });
    def(G.AbortSignal, 'any', (sigs) => { const c = new G.AbortController(); for (const s of sigs) { if (s.aborted) { c.abort(); break; } s.addEventListener('abort', () => c.abort()); } return c.signal; });
  }
  // WebViewهای قدیمی آدرس‌های غیر http مثل vless://uuid@host:443?x=y#name را درست نمی‌خوانند؛ فقط اگر خراب بود جایگزین می‌شود
  (function () {
    const ok = (U) => { try { const u = new U('vless://a:b@h.example:443/p?x=1&y=2#fr'); return u.hostname === 'h.example' && u.port === '443' && u.username === 'a' && u.password === 'b' && u.searchParams && u.searchParams.get('y') === '2' && u.hash === '#fr'; } catch (e) { return false; } };
    const Native = G.URL;
    if (Native && ok(Native)) return;
    const SPECIAL = /^(https?|wss?|ftp|file):/i;
    function URLX(raw, base) {
      raw = String(raw).trim();
      if (SPECIAL.test(raw) || !/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) return base === undefined ? new Native(raw) : new Native(raw, base);
      const m = /^([a-z][a-z0-9+.-]*:)\/\/([^/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(raw);
      if (!m) throw new TypeError('Invalid URL');
      let auth = m[2], user = '', pass = '', host = auth;
      const at = auth.lastIndexOf('@');
      if (at >= 0) { const ui = auth.slice(0, at); host = auth.slice(at + 1); const c = ui.indexOf(':'); user = c >= 0 ? ui.slice(0, c) : ui; pass = c >= 0 ? ui.slice(c + 1) : ''; }
      let hostname = host, port = '';
      const pm = /^(\[[^\]]*\]|[^:]*)(?::(\d*))?$/.exec(host);
      if (pm) { hostname = pm[1]; port = pm[2] || ''; }
      this.href = raw; this.protocol = m[1].toLowerCase(); this.username = user; this.password = pass;
      this.hostname = hostname.toLowerCase(); this.port = port; this.host = this.hostname + (port ? ':' + port : '');
      this.origin = 'null'; this.pathname = m[3] || ''; this.search = m[4] && m[4] !== '?' ? m[4] : ''; this.hash = m[5] && m[5] !== '#' ? m[5] : '';
      this.searchParams = new G.URLSearchParams(this.search);
    }
    URLX.prototype.toString = function () { return this.href; };
    URLX.prototype.toJSON = function () { return this.href; };
    G.URL = function (raw, base) { const r = new URLX(raw, base); return r instanceof URLX ? r : r; };
    G.URL.prototype = URLX.prototype;
    G.URL.createObjectURL = Native && Native.createObjectURL; G.URL.revokeObjectURL = Native && Native.revokeObjectURL;
  })();
})();
