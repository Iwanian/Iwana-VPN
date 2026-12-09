'use strict';
// کانفیگ‌های شخصی کاربر (چسباندن از کلیپ‌بورد) و ساب‌های شخصی. فقط روی همین دستگاه ذخیره می‌شود (در ویندوز با DPAPI).
// این گروه‌ها هرگز به ورکر گزارش نمی‌شوند.

const fs = require('node:fs');
const path = require('node:path');
const { looksWgConf, wgConfToLink, extractServers, looksOvpn, toOvpnLink, parseOvpn, jsonToLinks } = require('./parser');

const coded = (code, msg) => Object.assign(new Error(msg || code), { code });
const MAX_BODY = 2 * 1024 * 1024;
const MAX_SUBS = 10, MAX_LINES = 2000;

function decodeSubBody(text) {
  const t = String(text || '').trim();
  if (/^[a-z0-9]+:\/\//im.test(t)) return t;
  try { const d = Buffer.from(t.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'); if (/[a-z0-9]+:\/\//i.test(d)) return d; } catch { /* خراب */ }
  return t;
}
function checkSubUrl(u) {
  let url;
  try { url = new URL(String(u).trim()); } catch { throw coded('bad_sub_url'); }
  const h = url.hostname;
  if (url.protocol !== 'https:' || /^(localhost|.*\.local|.*\.internal)$/i.test(h) || /^[\d.]+$/.test(h) || h.includes(':') || String(u).length > 500) throw coded('bad_sub_url');
  return url.toString();
}

class Custom {
  constructor({ userData, vault = null, fetchImpl = (...a) => fetch(...a) }) {
    this.file = path.join(userData, 'custom.bin');
    this.vault = vault;
    this.fetch = fetchImpl;
    this.d = { configs: [], subs: [], next: 1 };
    try {
      const buf = fs.readFileSync(this.file);
      const txt = this.vault ? this.vault.decrypt(buf) : buf.toString('utf8');
      const j = JSON.parse(txt);
      if (j && Array.isArray(j.configs) && Array.isArray(j.subs)) this.d = { configs: j.configs.filter((x) => typeof x === 'string').slice(0, MAX_LINES), subs: j.subs.slice(0, MAX_SUBS), next: Number(j.next) || 1 };
    } catch { /* اولین اجرا */ }
  }
  _save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const txt = JSON.stringify(this.d);
      fs.writeFileSync(this.file, this.vault ? this.vault.encrypt(txt) : txt, { mode: 0o600 });
    } catch { /* اختیاری */ }
  }

  /** متن چسبانده‌شده (چند لینک در چند خط) */
  addFromText(text) {
    let t = String(text || '').slice(0, 500000);
    if (/^\s*[{[]/.test(t)) { const l = jsonToLinks(t); if (l.length) t = l.join('\n'); }
    if (looksWgConf(t)) { const l = wgConfToLink(t); if (!l) throw coded('no_valid_config'); t = l; }
    if (looksOvpn(t)) {
      const o = parseOvpn(t);
      if (!o.ok) throw coded('ovpn_' + o.reason);
      t = toOvpnLink(t);
    }
    const r = extractServers(decodeSubBody(t));
    if (!r.servers.length) throw coded('no_valid_config');
    const have = new Set(this.d.configs);
    let added = 0;
    for (const s of r.servers) if (s.raw && !have.has(s.raw) && this.d.configs.length < MAX_LINES) { this.d.configs.push(s.raw); have.add(s.raw); added++; }
    this._save();
    return { added, total: r.servers.length, skipped: Object.values(r.skipped || {}).reduce((a, b) => a + b, 0) };
  }

  async _download(url) {
    let res;
    try { res = await this.fetch(url, { headers: { 'user-agent': 'IwanaVPN-sub' }, signal: AbortSignal.timeout(15000) }); } catch { throw coded('sub_fetch_failed'); }
    if (!res.ok) throw coded('sub_fetch_failed');
    const len = Number(res.headers && res.headers.get && res.headers.get('content-length')) || 0;
    if (len > MAX_BODY) throw coded('sub_fetch_failed');
    const text = await res.text();
    if (text.length > MAX_BODY) throw coded('sub_fetch_failed');
    const r = extractServers(decodeSubBody(text));
    if (!r.servers.length) throw coded('sub_empty');
    return r.servers.map((s) => s.raw).filter(Boolean).slice(0, MAX_LINES);
  }

  async addSub(url, name) {
    const u = checkSubUrl(url);
    if (this.d.subs.length >= MAX_SUBS) throw coded('too_many_subs');
    const lines = await this._download(u);
    const nm = String(name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40) || new URL(u).hostname;
    const ex = this.d.subs.find((s) => s.url === u);
    if (ex) { ex.lines = lines; ex.name = nm; ex.at = Date.now(); this._save(); return { id: ex.id, count: lines.length }; }
    const id = 'sub-' + this.d.next++;
    this.d.subs.push({ id, name: nm, url: u, lines, at: Date.now() });
    this._save();
    return { id, count: lines.length };
  }

  /** به‌روزرسانی ساب‌ها؛ اگر یکی ناموفق بود، آخرین فهرست آن می‌ماند */
  async refreshSubs() {
    let changed = false;
    await Promise.all(this.d.subs.map(async (s) => { try { s.lines = await this._download(s.url); s.at = Date.now(); changed = true; } catch { /* قدیمی می‌ماند */ } }));
    if (changed) this._save();
  }

  remove(id) {
    if (id === 'my') this.d.configs = [];
    else this.d.subs = this.d.subs.filter((s) => s.id !== id);
    this._save();
  }

  removeLine(id, idx) {
    const arr = id === 'my' ? this.d.configs : (this.d.subs.find((s) => s.id === id) || {}).lines;
    if (Array.isArray(arr) && idx >= 0 && idx < arr.length) { arr.splice(idx, 1); this._save(); }
  }
  rename(id, name) {
    const s = this.d.subs.find((x) => x.id === id); const nm = String(name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40);
    if (s && nm) { s.name = nm; this._save(); }
  }

  groups() {
    const g = [];
    if (this.d.configs.length) g.push({ id: 'my', label: 'کانفیگ‌های شخصی', lines: this.d.configs });
    for (const s of this.d.subs) g.push({ id: s.id, label: s.name, lines: s.lines });
    return g;
  }
  list() { return this.groups().map((g) => ({ id: g.id, label: g.label, count: g.lines.length })); }
}
const isCustomId = (id) => id === 'my' || /^sub-\d+$/.test(String(id || ''));

module.exports = { Custom, isCustomId, checkSubUrl, decodeSubBody };
