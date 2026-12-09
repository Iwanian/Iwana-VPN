'use strict';
// دریافت از «همان آدرس اصلی» ولی با ریزالورهای خود کاربر: نام سرور (serv....workers.dev) با DNSهایی که کاربر وارد کرده
// به IP تبدیل می‌شود و اتصال HTTPS مستقیم به همان IP با SNI و Host و گواهی همان دامنه برقرار می‌شود.
// (مفید وقتی DNS پیش‌فرض اینترنت کاربر جواب غلط/خالی می‌دهد؛ اگر خود IP فیلتر باشد، کمکی نمی‌کند.)

const dns = require('node:dns');
const https = require('node:https');
const net = require('node:net');

const coded = (code, msg) => Object.assign(new Error(msg || code), { code });

/** ریزالور: IPv4/IPv6 با پورت اختیاری (1.1.1.1 ، 1.1.1.1:5353 ، [2606:4700::1111]:53) */
function normalizeResolver(s) {
  s = String(s || '').trim();
  let host = s, port = 53;
  const m6 = /^\[([^\]]+)\](?::(\d{1,5}))?$/.exec(s);
  const m4 = /^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?$/.exec(s);
  if (m6) { host = m6[1]; port = m6[2] ? Number(m6[2]) : 53; if (net.isIP(host) !== 6) return null; }
  else if (m4) { host = m4[1]; port = m4[2] ? Number(m4[2]) : 53; if (net.isIP(host) !== 4) return null; }
  else if (net.isIP(s) === 6) { host = s; } else return null;
  if (!(port >= 1 && port <= 65535)) return null;
  if (/^(0\.|127\.|255\.)/.test(host) || host === '::' || host === '::1') return null;
  return port === 53 ? host : (net.isIP(host) === 6 ? `[${host}]:${port}` : `${host}:${port}`);
}
function parseResolvers(list) {
  const out = [], bad = [];
  for (const raw of Array.isArray(list) ? list : String(list || '').split(/[\s,;]+/)) {
    if (!String(raw).trim()) continue;
    const n = normalizeResolver(raw);
    if (n) { if (!out.includes(n)) out.push(n); } else bad.push(String(raw).slice(0, 40));
  }
  return { resolvers: out.slice(0, 8), bad };
}

const defaultFactory = (servers, opts) => { const r = new dns.promises.Resolver(opts); r.setServers(servers); return r; };

/** نام را با ریزالورها به IP تبدیل می‌کند: همهٔ ریزالورها هم‌زمان پرسیده می‌شوند و اولین جواب خوب برنده است؛ IPv4 ترجیح دارد */
async function resolveHost(host, resolvers, { resolverFactory = defaultFactory, timeoutMs = 3500 } = {}) {
  if (net.isIP(host)) return [host];
  const okIp = (ip) => net.isIP(ip) && !/^(0\.|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) && ip !== '::1';
  let timedOut = false;
  const one = async (srv) => {
    const r = resolverFactory([srv], { timeout: timeoutMs, tries: 1 });
    for (const fn of ['resolve4', 'resolve6']) {
      try { const ok = (await r[fn](host)).filter(okIp); if (ok.length) return ok.slice(0, 4); } catch (e) { if (/ETIMEOUT|ETIMEDOUT/.test(String(e && e.code))) timedOut = true; }
    }
    throw coded('dns_resolve_failed');
  };
  try { return await Promise.any(resolvers.map(one)); } catch { throw coded(timedOut ? 'dns_timeout' : 'dns_resolve_failed'); }
}

const tls = require('node:tls');
/** اتصال TLS که ClientHello را تکه‌تکه می‌فرستد (SNI بین چند بستهٔ TCP می‌افتد؛ فیلترهای مبتنی بر SNI معمولاً نمی‌بینند) */
function fragSocket(ip, port, servername, ca) {
  const raw = net.connect({ host: ip, port });
  raw.setNoDelay(true);
  const ow = raw.write.bind(raw);
  let first = true, busy = false;
  const q = [];
  const pump = () => { if (busy) return; const it = q.shift(); if (!it) return; busy = true; it(() => { busy = false; pump(); }); };
  raw.write = (chunk, enc, cb) => {
    if (typeof enc === 'function') { cb = enc; enc = undefined; }
    if (first && Buffer.isBuffer(chunk) && chunk[0] === 0x16 && chunk.length > 80) {
      first = false;
      q.push((done) => {
        const parts = [chunk.subarray(0, 5)];
        for (let o = 5; o < chunk.length; o += 40) parts.push(chunk.subarray(o, o + 40));
        let i = 0;
        const next = () => { if (i >= parts.length) { if (cb) cb(); return done(); } ow(parts[i++], () => setTimeout(next, 3)); };
        next();
      });
      pump();
      return true;
    }
    if (!busy && !q.length) return ow(chunk, enc, cb);
    q.push((done) => ow(chunk, enc, (e) => { if (cb) cb(e); done(); }));
    pump();
    return true;
  };
  return tls.connect({ socket: raw, servername, ca, ALPNProtocols: ['http/1.1'] });
}

function request(url, init, ip, { ca, timeoutMs = 12000, maxBytes = 100 * 1024 * 1024, frag = false }) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request({
      host: u.hostname, port: u.port || 443, path: u.pathname + u.search, method: init.method || 'GET', headers: { ...(init.headers || {}), host: u.host },
      servername: u.hostname, ca, timeout: timeoutMs,
      ...(frag ? { agent: undefined, createConnection: () => fragSocket(ip, Number(u.port || 443), u.hostname, ca) } : {}),
      lookup: (_h, o, cb) => (o && o.all ? cb(null, [{ address: ip, family: net.isIP(ip) }]) : cb(null, ip, net.isIP(ip))),
    }, (res) => {
      const chunks = []; let n = 0;
      res.on('data', (d) => { n += d.length; if (n > maxBytes) { req.destroy(coded('too_large')); return; } chunks.push(d); });
      res.on('end', () => {
        const h = new Headers(); for (const [k, v] of Object.entries(res.headers)) if (v != null) h.set(k, Array.isArray(v) ? v.join(', ') : String(v));
        const body = [204, 205, 304].includes(res.statusCode) ? null : Buffer.concat(chunks);
        resolve(new Response(body, { status: res.statusCode, headers: h }));
      });
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
    req.on('error', reject);
    if (init.signal) { if (init.signal.aborted) return req.destroy(coded('aborted')); init.signal.addEventListener('abort', () => req.destroy(coded('aborted')), { once: true }); }
    if (init.body) req.write(init.body);
    req.end();
  });
}

/** مثل fetch ولی با تبدیل نام به IP توسط ریزالورهای کاربر */
async function dnsFetch(url, init = {}, { resolvers, resolverFactory, ca, timeoutMs, ipOverride, frag = false } = {}) {
  const u = new URL(url);
  if (u.protocol !== 'https:') throw coded('bad_url');
  const resolved = await resolveHost(u.hostname, resolvers, { resolverFactory });
  const ips = ipOverride ? [ipOverride] : resolved; // ipOverride فقط برای تست
  let last = coded('dns_connect_failed');
  for (const ip of ips) {
    try { return await request(url, init, ip, { ca, timeoutMs, frag }); } catch (e) { last = e; if (init.signal && init.signal.aborted) break; }
  }
  throw last;
}

const isPrivate = (ip) => /^(0\.|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) || ip === '::1';
/** IPهای میزبان: DNS سیستم + ریزالورهای عمومی (اگر DNS سیستم دستکاری شده باشد) */
async function publicIps(host, { extra = ['1.1.1.1', '8.8.8.8'], resolverFactory } = {}) {
  const out = [];
  try { for (const a of await dns.promises.lookup(host, { all: true, family: 4 })) if (!isPrivate(a.address)) out.push(a.address); } catch { /* بعدی */ }
  try { for (const ip of await resolveHost(host, extra, { resolverFactory, timeoutMs: 2500 })) if (!out.includes(ip)) out.push(ip); } catch { /* بدون IP اضافه */ }
  return out.slice(0, 6);
}
/** درخواست با ClientHello تکه‌شده روی IPهای داده‌شده */
async function fragFetch(url, init = {}, { ips, ca, timeoutMs } = {}) {
  const u = new URL(url);
  if (u.protocol !== 'https:') throw coded('bad_url');
  let last = coded('dns_connect_failed');
  for (const ip of ips || await publicIps(u.hostname)) {
    try { return await request(url, init, ip, { ca, timeoutMs, frag: true }); } catch (e) { last = e; if (init.signal && init.signal.aborted) break; }
  }
  throw last;
}

module.exports = { fragFetch, publicIps, parseResolvers, normalizeResolver, resolveHost, dnsFetch };
