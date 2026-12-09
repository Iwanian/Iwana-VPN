'use strict';
// همان رابط netcheck.js دسکتاپ؛ درخواست‌ها را Kotlin از پروکسی محلی Xray می‌فرستد (HttpURLConnection با Proxy)
const { call } = require('./native');

const http = (port, url, timeout, want, extra = {}) => call('http', { port, url, timeout, want, ...extra });
const TARGETS = ['www.gstatic.com', 'cp.cloudflare.com'];

function tcpPing(host, port, timeoutMs = 4000) {
  if (!host || !(Number(port) > 0 && Number(port) < 65536)) return Promise.resolve(null);
  const t0 = Date.now();
  return call('tcp', host, String(port), String(timeoutMs)).then((r) => (r.ok ? Date.now() - t0 : null));
}
function checkViaHttpProxy(httpPort, timeoutMs = 8000) {
  return new Promise((resolve) => {
    let left = TARGETS.length, done = false, last = { ok: false, code: 'no_response' };
    for (const h of TARGETS) {
      http(httpPort, `https://${h}/generate_204`, timeoutMs, 'status').then((r) => {
        if (done) return;
        if (r.ok && r.status === 204) { done = true; resolve({ ok: true, ms: r.ms }); }
        else { last = { ok: false, code: r.ok ? 'bad_response' : r.error === 'timeout' ? 'timeout' : 'proxy_error:' + String(r.error || '').slice(0, 120) }; if (--left === 0) resolve(last); }
      });
    }
  });
}
async function pingViaHttpProxy(httpPort, timeoutMs = 5000) {
  const rs = await Promise.all(TARGETS.map((h) => http(httpPort, `http://${h}/generate_204`, timeoutMs, 'status')));
  let best = null;
  for (const r of rs) if (r.ok && r.status === 204 && (best == null || r.ms < best)) best = r.ms;
  return best;
}
async function speedViaHttpProxy(httpPort, timeoutMs = 6000, bytes = 300000) {
  const r = await http(httpPort, `https://speed.cloudflare.com/__down?bytes=${bytes}`, timeoutMs, 'speed', { bytes });
  return r.ok ? r.kbps : null;
}
const GEO = [
  ['ipwho.is', '/?fields=ip,country_code', (j) => [j.country_code, j.ip]],
  ['api.country.is', '/', (j) => [j.country, j.ip]],
  ['ipapi.co', '/json/', (j) => [j.country_code, j.ip]],
  ['api.myip.com', '/', (j) => [j.cc, j.ip]],
  ['get.geojs.io', '/v1/ip/country.json', (j) => [j.country, j.ip]],
  ['ipinfo.io', '/json', (j) => [j.country, j.ip]],
  ['freeipapi.com', '/api/json', (j) => [j.countryCode, j.ipAddress]],
  ['ifconfig.co', '/json', (j) => [j.country_iso, j.ip]],
  ['api.ipapi.is', '/', (j) => [j.location && j.location.country_code, j.ip]],
];
async function geoOnce(port, host, path, pick, timeoutMs) {
  const r = await http(port, `https://${host}${path}`, timeoutMs, 'body');
  if (!r.ok || r.status !== 200) return null;
  try {
    const txt = atob(r.body || '');
    const i = txt.indexOf('{'), j = txt.lastIndexOf('}');
    if (i < 0 || j < i) return null;
    const [c, ip] = pick(JSON.parse(txt.slice(i, j + 1)));
    const cc = String(c).toUpperCase();
    if (!/^[A-Z]{2}$/.test(cc)) return null;
    return { cc, ip: /^[0-9a-fA-F:.]{3,45}$/.test(String(ip || '')) ? String(ip) : null };
  } catch { return null; }
}
const raceGeo = (list, port, timeoutMs) => new Promise((resolve) => {
  let left = list.length, done = false;
  for (const [h, p, pick] of list) geoOnce(port, h, p, pick, timeoutMs).then((r) => { if (r && !done) { done = true; resolve(r); } else if (--left === 0 && !done) resolve(null); });
});
const geoViaHttpProxy = (httpPort, timeoutMs = 8000) => raceGeo(GEO, httpPort, timeoutMs);
const geoForIp = (httpPort, ip, timeoutMs = 8000) => raceGeo([
  ['ipwho.is', `/${ip}?fields=ip,country_code`, (j) => [j.country_code, j.ip]],
  ['api.country.is', `/${ip}`, (j) => [j.country, j.ip]],
  ['get.geojs.io', `/v1/ip/country/${ip}.json`, (j) => [j.country, j.ip]],
], httpPort, timeoutMs);

module.exports = { pingViaHttpProxy, speedViaHttpProxy, tcpPing, checkViaHttpProxy, geoViaHttpProxy, geoForIp };
