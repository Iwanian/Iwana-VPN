'use strict';
// درخواست HTTP(S) از طریق یک SOCKS5 محلی (تونل DNS). پاسخ شبیه fetch برمی‌گردد.
const net = require('node:net');
const tls = require('node:tls');

const coded = (code, msg) => Object.assign(new Error(msg || code), { code });
const MAX = 8 * 1024 * 1024;

function readN(sock, n) {
  return new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0);
    const on = (d) => { buf = Buffer.concat([buf, d]); if (buf.length >= n) { cleanup(); sock.pause(); if (buf.length > n) sock.unshift(buf.subarray(n)); resolve(buf.subarray(0, n)); } };
    const bad = () => { cleanup(); reject(coded('socks_closed')); };
    const cleanup = () => { sock.off('data', on); sock.off('error', bad); sock.off('close', bad); };
    sock.on('data', on); sock.once('error', bad); sock.once('close', bad); sock.resume();
  });
}

async function socksConnect(port, host, destPort) {
  const sock = net.connect({ host: '127.0.0.1', port });
  await new Promise((res, rej) => { sock.once('connect', res); sock.once('error', rej); });
  sock.write(Buffer.from([5, 1, 0]));
  const g = await readN(sock, 2);
  if (g[0] !== 5 || g[1] !== 0) throw coded('socks_auth');
  const h = Buffer.from(host);
  sock.write(Buffer.concat([Buffer.from([5, 1, 0, 3, h.length]), h, Buffer.from([destPort >> 8, destPort & 255])]));
  const r = await readN(sock, 4);
  if (r[1] !== 0) throw coded('socks_refused', String(r[1]));
  await readN(sock, r[3] === 1 ? 6 : r[3] === 4 ? 18 : (await readN(sock, 1))[0] + 2);
  return sock;
}

function parseHttp(raw) {
  const i = raw.indexOf('\r\n\r\n');
  if (i < 0) throw coded('bad_response');
  const head = raw.subarray(0, i).toString('latin1').split('\r\n');
  const status = Number(/^HTTP\/1\.[01] (\d{3})/.exec(head[0]) && /^HTTP\/1\.[01] (\d{3})/.exec(head[0])[1]);
  if (!status) throw coded('bad_response');
  const headers = new Headers();
  for (const l of head.slice(1)) { const k = l.indexOf(':'); if (k > 0) headers.append(l.slice(0, k).trim(), l.slice(k + 1).trim()); }
  let body = raw.subarray(i + 4);
  if (/chunked/i.test(headers.get('transfer-encoding') || '')) {
    const parts = []; let p = 0;
    while (p < body.length) {
      const e = body.indexOf('\r\n', p); if (e < 0) break;
      const n = parseInt(body.subarray(p, e).toString('latin1'), 16);
      if (!Number.isFinite(n) || n === 0) break;
      parts.push(body.subarray(e + 2, e + 2 + n)); p = e + 2 + n + 2;
    }
    body = Buffer.concat(parts);
  }
  return { status, headers, body };
}

/** url: https:// یا http://؛ init.signal پشتیبانی می‌شود */
async function socksFetch(url, init = {}, { port, timeoutMs = 30000 } = {}) {
  const u = new URL(url);
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw coded('bad_url');
  const destPort = Number(u.port) || (u.protocol === 'https:' ? 443 : 80);
  let sock = null;
  const timer = setTimeout(() => sock && sock.destroy(coded('timeout')), timeoutMs);
  const onAbort = () => sock && sock.destroy(coded('aborted'));
  if (init.signal) init.signal.addEventListener('abort', onAbort, { once: true });
  try {
    sock = await socksConnect(port, u.hostname, destPort);
    sock.resume();
    const stream = u.protocol === 'https:' ? await new Promise((res, rej) => { const t = tls.connect({ socket: sock, servername: u.hostname }, () => res(t)); t.once('error', rej); }) : sock;
    stream.write(`GET ${u.pathname}${u.search} HTTP/1.1\r\nHost: ${u.host}\r\nConnection: close\r\nAccept-Encoding: identity\r\nUser-Agent: IwanaVPN\r\n\r\n`);
    const chunks = []; let total = 0;
    await new Promise((resolve, reject) => {
      stream.on('data', (d) => { total += d.length; if (total > MAX) { stream.destroy(); reject(coded('too_large')); } else chunks.push(d); });
      stream.once('end', resolve); stream.once('close', resolve); stream.once('error', reject);
    });
    const r = parseHttp(Buffer.concat(chunks));
    return new Response(r.status === 204 || r.status === 304 ? null : r.body, { status: r.status, headers: r.headers });
  } finally { clearTimeout(timer); if (init.signal) init.signal.removeEventListener('abort', onAbort); if (sock) sock.destroy(); }
}

module.exports = { socksFetch };
