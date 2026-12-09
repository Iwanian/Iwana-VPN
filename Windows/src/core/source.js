'use strict';
// منبع داده: ریپوی GitHub «Iwanian/Sub». ترتیب مسیرها:
//  ۱) raw.githubusercontent.com  ۲) میرور scorpian.ir  ۳) همان‌ها با ClientHello تکه‌شده  ۴) همان‌ها با DNS خودِ کاربر.
// مسیرها پلکانی و هم‌زمان‌اند و اولین پاسخ معتبر برنده است.

const { race } = require('./race');
const { fragFetch, dnsFetch } = require('./dnsResolve');

const REPO = 'Iwanian/Sub', BRANCH = 'main';
const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/`;
// میرور: https://scorpian.ir/repos/{owner}/{repo}/blob/{path} (بدون شاخه)
const MIRROR_BASE = 'https://scorpian.ir/repos/';
const MIRRORS = [`${MIRROR_BASE}${REPO}/blob/`];
const MAX_TEXT = 2 * 1024 * 1024;

// سرورهای ثابت؛ «ایوانا» از Iwana.txt
const CATS = [
  { id: 'iwana', label: 'ایوانا', files: ['Iwana.txt'] },
  { id: 'masterdns', label: 'دی‌ان‌اس', files: ['DNS.txt'] },
  { id: 'telegram', label: 'تلگرامی', files: ['Telegram.txt'] },
];
const VPN_LIST = 'VPN.txt';
const RESOLVER_LIST = 'Resolver.txt'; // ریزالور پیش‌فرض برای کانفیگ‌های دی‌ان‌اسِ بدون ریزالور
const DNS_SCHEMES = /^(masterdns|cottendns|stormdns|soar):\/\//i;
/** کانفیگ دی‌ان‌اس بدون ریزالور → ریزالورهای Resolver.txt اضافه می‌شود */
function fillResolvers(line, resolvers) {
  if (!resolvers || !resolvers.length || !DNS_SCHEMES.test(line)) return line;
  // فهرست ریزالورها (هزاران عدد) داخل لینک نمی‌آید؛ نشانهٔ @shared می‌گذاریم و هنگام اتصال از فهرست مشترک پر می‌شود
  if (/^soar:\/\/[A-Za-z0-9+/_=-]{40,}$/.test(line)) {
    try {
      const j = JSON.parse(Buffer.from(line.slice(7).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
      const p = j && j.profile;
      if (!p || (Array.isArray(p.resolvers) && p.resolvers.length) || (p.soarSettings && p.soarSettings.discovery === true)) return line;
      p.resolvers = ['@shared'];
      return 'soar://' + Buffer.from(JSON.stringify(j)).toString('base64');
    } catch { return line; }
  }
  try {
    const hashAt = line.indexOf('#');
    const base = hashAt >= 0 ? line.slice(0, hashAt) : line, tag = hashAt >= 0 ? line.slice(hashAt) : '';
    const u = new URL(base.replace(/^(\w+):/, 'http:'));
    if ((u.searchParams.get('r') || '').trim()) return line;
    const sep = base.includes('?') ? '&' : '?';
    return base.replace(/[&?]r=(?=&|$)/, '') + sep + 'r=@shared' + tag;
  } catch { return line; }
}
const MAX_DYNAMIC = 20;

/** آدرس گیت‌هاب (blob/tree/raw یا raw.githubusercontent) → {o,r,ref,path}؛ فقط همین دو میزبان */
function parseRepoUrl(u) {
  let x; try { x = new URL(String(u).trim()); } catch { return null; }
  if (x.protocol !== 'https:') return null;
  const seg = x.pathname.split('/').filter(Boolean).map((t) => { try { return decodeURIComponent(t); } catch { return t; } });
  let o, r, ref, rest;
  if (x.hostname === 'raw.githubusercontent.com') { [o, r, ref, ...rest] = seg; }
  else if ((x.hostname === 'github.com' || x.hostname === 'www.github.com') && ['blob', 'tree', 'raw'].includes(seg[2])) { [o, r, , ref, ...rest] = seg; }
  else return null;
  if (!o || !r || !ref || !rest || !rest.length) return null;
  const ok = (t) => /^[A-Za-z0-9._-]+$/.test(t) && t !== '..' && t !== '.';
  if (![o, r, ref].every(ok) || !rest.every((t) => t && t !== '..' && t !== '.' && !/[\\\u0000-\u001f]/.test(t))) return null;
  return { o, r, ref, path: rest.join('/') };
}
/** «<لینک> - <نام>» → {url,name} */
function parseVpnList(text) {
  const out = [], seen = new Set();
  for (const line of String(text).split(/\r?\n/)) {
    const m = /^\s*(https:\/\/\S+?)\s+-\s+(.+?)\s*$/.exec(line);
    if (!m) continue;
    const t = parseRepoUrl(m[1]);
    try { new URL(m[1]); } catch { continue; }
    const key = (t ? `${t.o}/${t.r}/${t.path}` : m[1]).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ url: m[1], name: m[2].slice(0, 40), target: t, key });
    if (out.length >= MAX_DYNAMIC) break;
  }
  return out;
}

const DEFAULT_T = { o: 'Iwanian', r: 'Sub', ref: BRANCH };
/** متن فایل از صفحهٔ HTML نمایش فایل (میرور)؛ اگر خطی شبیه کانفیگ/آدرس نداشت، رشتهٔ خالی */
function htmlToText(html) {
  const t = String(html).replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(tr|div|li|p|pre|td|nav|table|section|header|footer|ul|h[1-6])>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#x2F;/gi, '/').replace(/&nbsp;/g, ' ');
  const lines = t.split('\n').map((l) => l.trim()).filter(Boolean);
  return lines.some((l) => /^[a-z][a-z0-9+.-]*:\/\/\S/i.test(l) || /^\d{1,3}(\.\d{1,3}){3}/.test(l)) ? lines.join('\n') + '\n' : '';
}

/** هدف: مسیر داخل ریپوی پیش‌فرض یا آدرس کامل گیت‌هاب → {raw, mirror, api, o,r,ref,path} */
function resolveTarget(t) {
  if (typeof t === 'string' && /^https:\/\//i.test(t) && !parseRepoUrl(t)) return { raw: t, mirror: null, api: null, external: true };
  const x = typeof t === 'string' && /^https:\/\//i.test(t) ? parseRepoUrl(t) : { ...DEFAULT_T, path: String(t) };
  if (!x) throw Object.assign(new Error('bad_url'), { code: 'bad_url' });
  const e = enc(x.path);
  return { ...x, raw: `https://raw.githubusercontent.com/${x.o}/${x.r}/${encodeURIComponent(x.ref)}/${e}`, mirror: `https://scorpian.ir/raw/${x.o}/${x.r}/${encodeURIComponent(x.ref)}/${e}`, api: `https://api.github.com/repos/${x.o}/${x.r}/contents/${e}?ref=${encodeURIComponent(x.ref)}` };
}
const enc = (p) => String(p).split('/').map(encodeURIComponent).join('/');
const coded = (code, msg) => Object.assign(new Error(msg || code), { code });
const isHtml = (b) => /^\s*<(!doctype|html|\?xml)/i.test(b.subarray(0, 64).toString('utf8'));

class Source {
  /** acc: { fetch, resolvers, dnsFirst, frag, dnsOpts } */
  constructor(acc) { this.acc = acc; this._lc = new Map(); }

  _modes() {
    const a = this.acc;
    return {
      normal: (u, i) => a.fetch(u, i),
      frag: (u, i) => fragFetch(u, i, {}),
      dns: (u, i) => dnsFetch(u, i, { resolvers: a.resolvers, ...(a.dnsOpts || {}) }),
      tunnel: (u, i) => (a.tunnelFetch ? a.tunnelFetch(u, i) : Promise.reject(coded('no_tunnel'))),
      dnsfrag: (u, i) => dnsFetch(u, i, { resolvers: a.resolvers, ...(a.dnsOpts || {}), frag: true }),
    };
  }
  /** فهرست (mode, tierUrls, delay) به ترتیب اولویت */
  _plan(rawUrls, mirrorUrls, anyMode = false) {
    const R = (this.acc.resolvers || []).length > 0;
    const mode = anyMode ? 'api' : (this.acc.updMode || 'api');
    // «آدرس داخلی»: فقط با میرور
    if (mode === 'mirror') return [['normal', mirrorUrls, 0]];
    // «با تونل DNS»: فقط از تونل DNS (در صورت تنظیم‌بودن کانفیگ تونل)
    if (mode === 'tunnel' && this.acc.tunnelOn) return [['tunnel', rawUrls, 0], ['tunnel', mirrorUrls, 1500]];
    // «عادی»: اول گیت‌هاب، اگر نشد آدرس داخلی، اگر نشد DNS
    const plan = [['normal', rawUrls, 0], ['normal', mirrorUrls, 1500], ['frag', rawUrls, 3000], ['frag', mirrorUrls, 3900], ...(R ? [['dns', rawUrls, 4800], ['dns', mirrorUrls, 5600], ['dnsfrag', rawUrls, 6400]] : [])];
    return this.acc.tunnelOn ? [...plan, ['tunnel', rawUrls, 7000], ['tunnel', mirrorUrls, 7800]] : plan;
  }
  /** get(rawUrls, mirrorUrls, read) → read(response) باید مقدار معتبر برگرداند یا خطا بدهد */
  _get(rawUrls, mirrorUrls, read, timeoutMs = 20000) {
    const modes = this._modes();
    const strats = this._plan(rawUrls, mirrorUrls).filter(([, urls]) => urls.length).map(([m, urls, delay]) => ({
      delay,
      run: async (init) => {
        let last;
        for (const u of urls) {
          try {
            const r = await modes[m](u, init);
            if (!r.ok) throw coded('http_' + r.status);
            return await read(r);
          } catch (e) { last = e; this.lastErr = m + ':' + String((e && (e.detail || e.message || e.code)) || e).slice(0, 70); if (init.signal && init.signal.aborted) break; }
        }
        throw last || coded('api_unreachable');
      },
    }));
    return race(strats, { signal: AbortSignal.timeout(timeoutMs) });
  }

  async _buf(r, max, allowHtml = false) {
    const len = Number(r.headers.get('content-length')) || 0;
    if (len > max) throw coded('too_large');
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length > max) throw coded('too_large');
    if (isHtml(b) && !(allowHtml && htmlToText(b.toString('utf8')))) throw coded('not_data'); // صفحهٔ خطا/ورود میرور
    return b;
  }

  /** متن یک فایل ریپو (کانفیگ‌ها) */
  text(file) {
    const t = resolveTarget(file);
    // میرور داخلی ممکن است صفحهٔ HTML نمایش فایل بدهد (blob)؛ (نسخهٔ raw ندارد) متن فایل را از صفحه بیرون می‌کشیم
    const mirrors = t.mirror ? [t.mirror] : [];
    return this._get([t.raw], mirrors, async (r) => {
      const b = await this._buf(r, MAX_TEXT, true);
      return isHtml(b) ? htmlToText(b.toString('utf8')) : b.toString('utf8');
    });
  }
  /** بایت‌های یک فایل (عکس تبلیغ / فایل دانلودی). فایل‌ها بزرگ‌اند، پس مسیرها یکی‌یکی امتحان می‌شوند (هر مسیر ۱۰ ثانیه برای شروع پاسخ فرصت دارد)،
   *  نه هم‌زمان؛ وگرنه چند دانلود سنگین هم‌زمان راه می‌افتاد. */
  async bytes(file, max, opts = {}) {
    const t = resolveTarget(file), modes = this._modes();
    // نسخهٔ فایل در آدرس: با عوض‌کردن عکسِ هم‌نام، کش CDN گیت‌هاب (۵ دقیقه) نسخهٔ قدیمی را نمی‌دهد
    const raw = opts.ver ? `${t.raw}${t.raw.includes('?') ? '&' : '?'}v=${encodeURIComponent(opts.ver)}` : t.raw;
    const plan = this._plan([raw], [t.mirror], this.acc.updMode === 'tunnel');
    const overall = AbortSignal.timeout(600000);
    let last = coded('api_unreachable');
    for (const [m, urls] of plan) {
      if (m === 'tunnel') continue; // فایل‌های بزرگ از تونل DNS نمی‌آیند
      for (const u of urls) {
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
        try {
          const r = await modes[m](u, { signal: AbortSignal.any([ctl.signal, overall]) });
          clearTimeout(t);
          if (!r.ok) throw coded('http_' + r.status);
          return await this._buf(r, max);
        } catch (e) { clearTimeout(t); last = e; }
      }
    }
    throw last;
  }
  /** فهرست یک پوشه: [{name,size}] — از API گیت‌هاب (حد ۶۰ درخواست در ساعت برای هر IP؛ ۱۰ دقیقه کش) و در میرور از روی HTML */
  async list(dir, opts = {}) {
    const c = this._lc.get(dir);
    if (!opts.fresh && c && Date.now() - c.t < 10 * 60000) return c.v;
    const t = resolveTarget(dir);
    const v = await this._get([t.api], [`${MIRROR_BASE}${t.o}/${t.r}/tree/${enc(t.path)}`, `${MIRROR_BASE}${t.o}/${t.r}/blob/${enc(t.path)}/`], async (r) => {
      const b = await this._buf(r, MAX_TEXT).catch((e) => { if (e.code === 'not_data') return null; throw e; });
      const txt = b ? b.toString('utf8') : await r.text();
      let j = null; try { j = JSON.parse(txt); } catch { /* HTML میرور */ }
      let out = [];
      if (Array.isArray(j)) out = j.filter((x) => x && x.type === 'file').map((x) => ({ name: String(x.name), size: Number(x.size) || 0, ...(x.sha ? { sha: String(x.sha) } : {}) }));
      else {
        const names = new Set();
        for (const m of String(txt).matchAll(new RegExp(`href="[^"]*?/${t.path.replace(/[/\\^$*+?.()|[\]{}]/g, '\\$&')}/([^"/?#]+)"`, 'g'))) { try { names.add(decodeURIComponent(m[1])); } catch { /* رد */ } }
        out = [...names].map((name) => ({ name, size: 0 }));
      }
      if (!out.length && !Array.isArray(j)) throw coded('empty_listing');
      return out;
    }, 25000);
    this._lc.set(dir, { t: Date.now(), v });
    return v;
  }
}

module.exports = { Source, CATS, VPN_LIST, RESOLVER_LIST, fillResolvers, RAW, MIRRORS, parseRepoUrl, parseVpnList, resolveTarget };
