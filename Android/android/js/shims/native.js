'use strict';
// پل Kotlin ↔ JS. فراخوانی‌های همگام (فایل، اطلاعات) مستقیم‌اند؛ شبکه/پردازه ناهمگام با شناسه و پاسخ window.__ncb / __nproc.
const coded = (code, msg) => Object.assign(new Error(msg || code), { code });
const N = () => globalThis.IwanaNative;
const str = (a) => (typeof a === 'string' ? a : JSON.stringify(a));

const pending = new Map();
let nid = 0;
globalThis.__ncb = (id, json) => {
  const r = pending.get(id); if (!r) return; pending.delete(id);
  let v; try { v = JSON.parse(json); } catch { v = { ok: false, error: 'bad_reply' }; }
  r(v);
};
/** ناهمگام: N.fn(id, ...args) → {ok,...} */
function call(fn, ...args) {
  return new Promise((resolve) => {
    const id = ++nid;
    pending.set(id, resolve);
    try { N()[fn](id, ...args.map(str)); } catch (e) { pending.delete(id); resolve({ ok: false, error: String((e && e.message) || e) }); }
  });
}
/** همگام: N.fn(...args) → رشته */
const sync = (fn, ...args) => N()[fn](...args.map(str));

// پردازه‌ها
const procs = new Map();
let pid = 0;
globalThis.__nproc = (id, kind, data) => { const p = procs.get(id); if (p) p.handle(kind, data); };

/** fetch بومی (بدون CORS؛ اگر VPN فعال باشد از پروکسی محلی Xray می‌گذرد). رابط Response دارد. */
async function nativeFetch(url, init = {}) {
  const r = await call('fetch', String(url), { headers: init.headers || {}, method: init.method || 'GET', body: init.body == null ? null : String(init.body), resolvers: init.resolvers || null, timeout: 20000 });
  if (!r.ok) throw coded(r.error === 'timeout' ? 'timeout' : 'network', r.error);
  const bin = atob(r.body || '');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const nullBody = [101, 204, 205, 304].includes(r.status);
  const res = new Response(nullBody ? null : bytes, { status: r.status, headers: r.headers || {} });
  Object.defineProperty(res, 'url', { value: String(url) });
  return res;
}

module.exports = { call, sync, nativeFetch, procs, nextPid: () => ++pid, coded };
