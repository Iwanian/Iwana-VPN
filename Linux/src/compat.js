'use strict';
// سازگاری با Node 16 (Electron 22 برای ویندوز ۷/۸/۸.۱): Response/Headers/AbortSignal.any و یک fetch ساده
const https = require('node:https');
const http = require('node:http');
const zlib = require('node:zlib');

if (typeof globalThis.Headers === 'undefined') {
  globalThis.Headers = class Headers {
    constructor(init) { this._m = new Map(); if (init) { const it = typeof init.entries === 'function' && !(init instanceof Map) && !Array.isArray(init) ? init.entries() : init instanceof Map ? init.entries() : Array.isArray(init) ? init : Object.entries(init); for (const [k, v] of it) this.set(k, v); } }
    set(k, v) { this._m.set(String(k).toLowerCase(), String(v)); }
    append(k, v) { const key = String(k).toLowerCase(); this._m.set(key, this._m.has(key) ? this._m.get(key) + ', ' + v : String(v)); }
    get(k) { const v = this._m.get(String(k).toLowerCase()); return v === undefined ? null : v; }
    has(k) { return this._m.has(String(k).toLowerCase()); }
    delete(k) { this._m.delete(String(k).toLowerCase()); }
    entries() { return this._m.entries(); }
    [Symbol.iterator]() { return this._m.entries(); }
    forEach(f) { this._m.forEach((v, k) => f(v, k, this)); }
  };
}
if (typeof globalThis.Response === 'undefined') {
  globalThis.Response = class Response {
    constructor(body, init = {}) { this._body = body == null ? null : body; this.status = init.status == null ? 200 : init.status; this.statusText = init.statusText || ''; this.headers = init.headers instanceof globalThis.Headers ? init.headers : new globalThis.Headers(init.headers || {}); this.ok = this.status >= 200 && this.status < 300; this.url = init.url || ''; this.body = undefined; }
    async arrayBuffer() { const b = await this._buf(); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }
    async text() { return (await this._buf()).toString('utf8'); }
    async json() { return JSON.parse(await this.text()); }
    async _buf() {
      const b = this._body;
      if (b == null) return Buffer.alloc(0);
      if (Buffer.isBuffer(b)) return b;
      if (typeof b === 'string') return Buffer.from(b, 'utf8');
      if (b instanceof ArrayBuffer) return Buffer.from(b);
      if (ArrayBuffer.isView(b)) return Buffer.from(b.buffer, b.byteOffset, b.byteLength);
      if (b && typeof b[Symbol.asyncIterator] === 'function') { const parts = []; for await (const c of b) parts.push(Buffer.from(c)); return Buffer.concat(parts); }
      return Buffer.from(String(b));
    }
  };
}
if (typeof AbortSignal.any !== 'function') {
  AbortSignal.any = (signals) => {
    const ctl = new AbortController();
    for (const s of signals) { if (!s) continue; if (s.aborted) { ctl.abort(s.reason); break; } s.addEventListener('abort', () => ctl.abort(s.reason), { once: true }); }
    return ctl.signal;
  };
}

/** fetch روی پشتهٔ شبکهٔ Chromium (electron.net.request): همان TLS/DNS/پروکسی سیستم که net.fetch در Electron جدید دارد */
function netFetch(url, init = {}) {
  const { net } = require('electron');
  return new Promise((resolve, reject) => {
    let done = false; const fin = (fn, v) => { if (!done) { done = true; clearTimeout(timer); fn(v); } };
    const req = net.request({ url, method: init.method || 'GET', redirect: 'follow', useSessionCookies: false });
    for (const [k, v] of Object.entries(init.headers || {})) { if (/^content-length$/i.test(k)) continue; try { req.setHeader(k, v); } catch { /* هدر ممنوع */ } }
    const parts = [];
    const timer = setTimeout(() => { try { req.abort(); } catch { /* */ } fin(reject, new Error('timeout')); }, 30000);
    req.on('response', (res) => {
      res.on('data', (d) => parts.push(Buffer.from(d)));
      res.on('error', (e) => fin(reject, e));
      res.on('aborted', () => fin(reject, new Error('aborted')));
      res.on('end', () => {
        const h = new globalThis.Headers(); for (const [k, v] of Object.entries(res.headers || {})) if (v != null && k.toLowerCase() !== 'content-encoding') h.set(k, Array.isArray(v) ? v.join(', ') : v);
        fin(resolve, new globalThis.Response([204, 205, 304].includes(res.statusCode) ? null : Buffer.concat(parts), { status: res.statusCode, statusText: res.statusMessage, headers: h, url }));
      });
    });
    req.on('error', (e) => fin(reject, e));
    if (init.signal) {
      if (init.signal.aborted) { try { req.abort(); } catch { /* */ } return fin(reject, init.signal.reason || new Error('aborted')); }
      init.signal.addEventListener('abort', () => { try { req.abort(); } catch { /* */ } fin(reject, init.signal.reason || new Error('aborted')); }, { once: true });
    }
    if (init.body != null) req.write(Buffer.isBuffer(init.body) ? init.body : Buffer.from(String(init.body)));
    req.end();
  });
}

/** fetch ساده روی https/http خود Node (برای Electron ۲۲ که net.fetch ندارد). ریدایرکت را دنبال می‌کند و gzip را باز می‌کند. */
function legacyFetch(url, init = {}, depth = 0) {
  if (depth === 0) {
    try { const el = require('electron'); if (el && el.net && typeof el.net.request === 'function' && el.app && el.app.isReady && el.app.isReady()) return netFetch(url, init); } catch { /* بیرون از Electron */ }
  }
  return new Promise((resolve, reject) => {
    if (depth > 6) return reject(new Error('too_many_redirects'));
    let u; try { u = new URL(url); } catch (e) { return reject(e); }
    const mod = u.protocol === 'http:' ? http : https;
    const headers = { 'accept-encoding': 'gzip, deflate', ...(init.headers || {}) };
    const body = init.body == null ? null : Buffer.isBuffer(init.body) ? init.body : Buffer.from(String(init.body));
    if (body && !Object.keys(headers).some((k) => k.toLowerCase() === 'content-length')) headers['content-length'] = body.length;
    const req = mod.request(u, { method: init.method || 'GET', headers }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        const next = new URL(res.headers.location, u).toString();
        return resolve(legacyFetch(next, res.statusCode === 303 ? { ...init, method: 'GET', body: undefined } : init, depth + 1));
      }
      let stream = res; const enc = String(res.headers['content-encoding'] || '').toLowerCase();
      if (enc === 'gzip') stream = res.pipe(zlib.createGunzip()); else if (enc === 'deflate') stream = res.pipe(zlib.createInflate());
      const parts = [];
      stream.on('data', (d) => parts.push(d));
      stream.on('error', reject);
      stream.on('end', () => {
        const h = new globalThis.Headers(); for (const [k, v] of Object.entries(res.headers)) if (v != null && k !== 'content-encoding') h.set(k, Array.isArray(v) ? v.join(', ') : v);
        resolve(new globalThis.Response([204, 205, 304].includes(res.statusCode) ? null : Buffer.concat(parts), { status: res.statusCode, statusText: res.statusMessage, headers: h, url: u.toString() }));
      });
    });
    req.on('error', reject);
    if (init.signal) {
      if (init.signal.aborted) { req.destroy(); return reject(init.signal.reason || new Error('aborted')); }
      init.signal.addEventListener('abort', () => { req.destroy(); reject(init.signal.reason || new Error('aborted')); }, { once: true });
    }
    req.setTimeout(30000, () => req.destroy(new Error('timeout')));
    if (body) req.write(body);
    req.end();
  });
}
module.exports = { legacyFetch };
