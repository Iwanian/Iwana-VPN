'use strict';
// جایگزین dnsResolve.js: تبدیل نام با ریزالورهای کاربر و TLS را Kotlin انجام می‌دهد (fetch بومی با opts.resolvers)
const { nativeFetch } = require('./native');
const coded = (code, msg) => Object.assign(new Error(msg || code), { code });
const isV4 = (s) => /^(\d{1,3}\.){3}\d{1,3}$/.test(s) && s.split('.').every((n) => Number(n) <= 255);
const isV6 = (s) => /^[0-9a-fA-F:]+$/.test(s) && s.includes(':');
function normalizeResolver(s) {
  s = String(s || '').trim();
  let host = s, port = 53, v6 = false;
  const m6 = /^\[([^\]]+)\](?::(\d{1,5}))?$/.exec(s);
  const m4 = /^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?$/.exec(s);
  if (m6) { host = m6[1]; port = m6[2] ? Number(m6[2]) : 53; if (!isV6(host)) return null; v6 = true; }
  else if (m4) { host = m4[1]; port = m4[2] ? Number(m4[2]) : 53; if (!isV4(host)) return null; }
  else if (isV6(s)) { host = s; v6 = true; } else return null;
  if (!(port >= 1 && port <= 65535)) return null;
  if (/^(0\.|127\.|255\.)/.test(host) || host === '::' || host === '::1') return null;
  return port === 53 ? host : (v6 ? `[${host}]:${port}` : `${host}:${port}`);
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
const plain = (init) => { const { signal, ...rest } = init || {}; return rest; };
async function dnsFetch(url, init = {}, { resolvers } = {}) {
  if (new URL(url).protocol !== 'https:') throw coded('bad_url');
  const res = await nativeFetch(url, { ...plain(init), resolvers: resolvers || [] }).catch((e) => { throw coded(/dns/.test(String(e && e.message)) ? 'dns_resolve_failed' : (e && e.code) || 'dns_connect_failed'); });
  return res;
}
async function fragFetch(url, init = {}) { return nativeFetch(url, plain(init)); }
async function publicIps() { return []; }
async function resolveHost(host) { return [host]; }
module.exports = { fragFetch, publicIps, parseResolvers, normalizeResolver, resolveHost, dnsFetch };
