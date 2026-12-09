'use strict';
// تست‌های شبکه: تأخیر TCP و بررسی واقعیِ عبور ترافیک از پروکسی محلی.
// نکته: تأخیر TCP فقط نشان می‌دهد پورت باز است، نه اینکه VPN کار می‌کند.
// معیار واقعی «کارکرد» فقط checkViaHttpProxy است.

const net = require('node:net');
const http = require('node:http');
const tls = require('node:tls');

function tcpPing(host, port, timeoutMs = 4000) {
  if (!host || !(Number(port) > 0 && Number(port) < 65536)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const t0 = Date.now();
    let done = false;
    const finish = (v) => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve(v);
    };
    let sock;
    try { sock = net.connect({ host, port: Number(port) }); } catch { return resolve(null); }
    sock.setTimeout(timeoutMs, () => finish(null));
    sock.once('connect', () => finish(Date.now() - t0));
    sock.once('error', () => finish(null));
  });
}

const TARGETS = ['www.gstatic.com', 'cp.cloudflare.com'];

function checkOnce(httpPort, host, timeoutMs) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    let done = false;
    const finish = (r) => {
      if (done) return;
      done = true;
      resolve(r);
    };
    const req = http.request({ host: '127.0.0.1', port: httpPort, method: 'CONNECT', path: `${host}:443`, timeout: timeoutMs });
    req.on('timeout', () => {
      req.destroy();
      finish({ ok: false, code: 'timeout' });
    });
    req.on('error', () => finish({ ok: false, code: 'proxy_error' }));
    req.on('connect', (res, socket) => {
      if (res.statusCode !== 200) {
        socket.destroy();
        return finish({ ok: false, code: `connect_${res.statusCode}` });
      }
      const s = tls.connect({ socket, servername: host }, () => {
        s.write(`GET /generate_204 HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\nUser-Agent: IwanaVPN\r\n\r\n`);
      });
      let buf = '';
      s.on('data', (d) => {
        buf += d.toString('latin1');
        if (buf.includes('\r\n')) {
          const ok = /^HTTP\/1\.[01] 204/.test(buf);
          s.destroy();
          finish(ok ? { ok: true, ms: Date.now() - t0 } : { ok: false, code: 'bad_response' });
        }
      });
      s.on('error', () => finish({ ok: false, code: 'tls_error' }));
      s.setTimeout(timeoutMs, () => {
        s.destroy();
        finish({ ok: false, code: 'timeout' });
      });
    });
    req.end();
  });
}

function checkViaHttpProxy(httpPort, timeoutMs = 8000) {
  // هر دو هدف هم‌زمان؛ اولین موفق برنده است
  return new Promise((resolve) => {
    let left = TARGETS.length, done = false, last = { ok: false, code: 'no_response' };
    for (const host of TARGETS) {
      checkOnce(httpPort, host, timeoutMs).then((r) => { if (done) return; if (r.ok) { done = true; resolve(r); } else { last = r; if (--left === 0) resolve(last); } });
    }
  });
}

// کشور خروجی (از طریق پروکسی محلی، بی‌صدا): چند سرویس GEO-IP هم‌زمان؛ اولین پاسخ معتبر برنده است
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
function geoOnce(httpPort, host, path, pick, timeoutMs) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    const req = http.request({ host: '127.0.0.1', port: httpPort, method: 'CONNECT', path: `${host}:443`, timeout: timeoutMs });
    req.on('timeout', () => { req.destroy(); finish(null); });
    req.on('error', () => finish(null));
    req.on('connect', (res, socket) => {
      if (res.statusCode !== 200) { socket.destroy(); return finish(null); }
      const s = tls.connect({ socket, servername: host }, () => s.write(`GET ${path} HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\nAccept: application/json\r\nUser-Agent: Mozilla/5.0 IwanaVPN\r\n\r\n`));
      let buf = '';
      const parse = () => {
        try {
          const i = buf.indexOf('{'), j = buf.lastIndexOf('}');
          if (i < 0 || j < i) return false;
          const [c, ip] = pick(JSON.parse(buf.slice(i, j + 1)));
          const cc = String(c).toUpperCase();
          if (!/^[A-Z]{2}$/.test(cc)) return false;
          finish({ cc, ip: /^[0-9a-fA-F:.]{3,45}$/.test(String(ip || '')) ? String(ip) : null });
          return true;
        } catch { return false; }
      };
      s.on('data', (d) => { buf += d.toString('utf8'); if (buf.length > 20000) s.destroy(); else if (parse()) s.destroy(); });
      s.on('end', () => { if (!parse()) finish(null); });
      s.on('error', () => finish(null));
      s.setTimeout(timeoutMs, () => { s.destroy(); finish(null); });
    });
    req.end();
  });
}
function geoViaHttpProxy(httpPort, timeoutMs = 8000) {
  return new Promise((resolve) => {
    let left = GEO.length, done = false;
    for (const [h, p, pick] of GEO) {
      geoOnce(httpPort, h, p, pick, timeoutMs).then((r) => { if (r && !done) { done = true; resolve(r); } else if (--left === 0 && !done) resolve(null); });
    }
  });
}

// کشور یک IP مشخص (آخرین راه‌حل وقتی کشور خروجی از هیچ سرویسی نیامد؛ برای سرور با آدرس IP مستقیم درست است)
function geoForIp(httpPort, ip, timeoutMs = 8000) {
  const list = [
    ['ipwho.is', `/${ip}?fields=ip,country_code`, (j) => [j.country_code, j.ip]],
    ['api.country.is', `/${ip}`, (j) => [j.country, j.ip]],
    ['get.geojs.io', `/v1/ip/country/${ip}.json`, (j) => [j.country, j.ip]],
  ];
  return new Promise((resolve) => {
    let left = list.length, done = false;
    for (const [h, p, pick] of list) geoOnce(httpPort, h, p, pick, timeoutMs).then((r) => { if (r && !done) { done = true; resolve(r); } else if (--left === 0 && !done) resolve(null); });
  });
}

/** پینگ واقعی «مثل کلاینت‌های دیگر»: یک GET ساده HTTP (generate_204) از داخل پروکسی؛ دو بار پشت‌سرهم و کمترین مقدار (اولی اتصال خروجی را گرم می‌کند) */
function pingOnce(httpPort, host, timeoutMs) {
  // تونل CONNECT به پورت ۸۰؛ درخواست اول اتصال (هندشیک سرور + اتصال به مقصد) را گرم می‌کند و زمانِ درخواست دوم روی همان اتصال
  // «تأخیر واقعی یک رفت‌وبرگشت از مسیر فیلترشکن» است (نه چند برابرش).
  return new Promise((resolve) => {
    let done = false, t1 = null;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    const req = http.request({ host: '127.0.0.1', port: httpPort, method: 'CONNECT', path: `${host}:80`, timeout: timeoutMs });
    req.on('timeout', () => { req.destroy(); finish(t1); });
    req.on('error', () => finish(t1));
    req.on('connect', (res, socket) => {
      if (res.statusCode !== 200) { socket.destroy(); return finish(null); }
      let buf = '', round = 0, t0 = Date.now();
      const send = () => { t0 = Date.now(); socket.write(`GET /generate_204 HTTP/1.1\r\nHost: ${host}\r\nConnection: keep-alive\r\nUser-Agent: IwanaVPN\r\n\r\n`); };
      const timer = setTimeout(() => { socket.destroy(); finish(t1); }, timeoutMs);
      socket.on('error', () => { clearTimeout(timer); finish(t1); });
      socket.on('data', (d) => {
        buf += d.toString('latin1');
        if (buf.indexOf('\r\n\r\n') < 0) return;
        if (!/^HTTP\/1\.[01] 204/.test(buf)) { clearTimeout(timer); socket.destroy(); return finish(t1); }
        const ms = Date.now() - t0; buf = '';
        if (round++ === 0) { t1 = ms; send(); }
        else { clearTimeout(timer); socket.destroy(); finish(ms); }
      });
      send();
    });
    req.end();
  });
}
async function pingViaHttpProxy(httpPort, timeoutMs = 5000) {
  let best = null;
  for (let i = 0; i < 2; i++) {
    const r = await Promise.race([pingOnce(httpPort, 'www.gstatic.com', timeoutMs), pingOnce(httpPort, 'cp.cloudflare.com', timeoutMs)].map((p) => p.then((v) => v == null ? new Promise(() => {}) : v)).concat([new Promise((x) => setTimeout(() => x(null), timeoutMs))]));
    if (r != null && (best == null || r < best)) best = r;
  }
  return best;
}

/** سرعت دانلود واقعی از داخل پروکسی محلی (KB/s)؛ اگر سرویس تست در دسترس نبود null (یعنی نمی‌دانیم، جریمه نمی‌شود) */
function speedViaHttpProxy(httpPort, timeoutMs = 6000, bytes = 300000) {
  return new Promise((resolve) => {
    let done = false;
    const host = 'speed.cloudflare.com';
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    const t0 = Date.now();
    const req = http.request({ host: '127.0.0.1', port: httpPort, method: 'CONNECT', path: `${host}:443`, timeout: timeoutMs });
    req.on('timeout', () => { req.destroy(); finish(null); });
    req.on('error', () => finish(null));
    req.on('connect', (res, socket) => {
      if (res.statusCode !== 200) { socket.destroy(); return finish(null); }
      const s = tls.connect({ socket, servername: host }, () => s.write(`GET /__down?bytes=${bytes} HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\nUser-Agent: Mozilla/5.0 IwanaVPN\r\n\r\n`));
      let got = 0, hdr = true, buf = '', t1 = 0;
      const stop = () => { s.destroy(); const body = got; if (!t1) return finish(null); const sec = Math.max((Date.now() - t1) / 1000, 0.2); finish(body > 20000 ? Math.round(body / 1024 / sec) : 0); };
      const timer = setTimeout(stop, timeoutMs);
      s.on('data', (d) => {
        if (hdr) { buf += d.toString('latin1'); const i = buf.indexOf('\r\n\r\n'); if (i < 0) return; if (!/^HTTP\/1\.[01] 200/.test(buf)) { clearTimeout(timer); s.destroy(); return finish(null); } hdr = false; t1 = Date.now(); got += buf.length - i - 4; buf = ''; } else got += d.length;
        if (got >= bytes) { clearTimeout(timer); stop(); }
      });
      s.on('end', () => { clearTimeout(timer); stop(); });
      s.on('error', () => { clearTimeout(timer); finish(null); });
    });
    req.end();
    void t0;
  });
}

module.exports = { pingViaHttpProxy, speedViaHttpProxy, tcpPing, checkViaHttpProxy, geoViaHttpProxy, geoForIp };
