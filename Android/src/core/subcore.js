'use strict';
// هسته‌های کمکی که یک SOCKS5 محلی باز می‌کنند و Xray (و تونل سیستم) از آن عبور می‌کند: sing-box .
// کانفیگ فقط حین اجرا روی دیسک است و بعد پاک می‌شود.

const { EventEmitter } = require('node:events');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const coded = (code, msg) => Object.assign(new Error(msg || code), { code });

const tls = (m) => {
  const t = { enabled: true };
  if (m.sni) t.server_name = m.sni;
  if (m.alpn && m.alpn.length) t.alpn = m.alpn;
  if (m.allowInsecure) t.insecure = true;
  return t;
};

/** مدل داخلی tuic / anytls / hysteria(v1) → کانفیگ sing-box با ورودی SOCKS5 محلی */
function buildSingboxConfig(m, port) {
  let out;
  if (m.protocol === 'tuic') {
    out = { type: 'tuic', tag: 'proxy', server: m.server, server_port: m.port, uuid: m.uuid, password: m.password, tls: tls(m) };
    if (m.congestion && /^(bbr|cubic|new_reno)$/.test(m.congestion)) out.congestion_control = m.congestion;
    if (m.udpRelay && /^(native|quic)$/.test(m.udpRelay)) out.udp_relay_mode = m.udpRelay;
  } else if (m.protocol === 'anytls') {
    out = { type: 'anytls', tag: 'proxy', server: m.server, server_port: m.port, password: m.password, tls: tls(m) };
  } else if (m.protocol === 'hysteria') {
    out = { type: 'hysteria', tag: 'proxy', server: m.server, server_port: m.port, up_mbps: m.up, down_mbps: m.down, tls: tls(m) };
    if (m.auth) out.auth_str = m.auth;
    if (m.obfs) out.obfs = m.obfs;
  } else if (m.protocol === 'hysteria2') {
    out = { type: 'hysteria2', tag: 'proxy', server: m.server, server_port: m.port, password: m.password, tls: tls(m) };
    if (m.obfs) out.obfs = { type: 'salamander', password: m.obfs.password };
  } else if (m.protocol === 'ssh') {
    out = { type: 'ssh', tag: 'proxy', server: m.server, server_port: m.port, user: m.user, password: m.password };
  } else if (m.protocol === 'openvpn') {
    const o = m.ovpn;
    const t = { certificate: o.ca };
    if (o.cert) { t.client_certificate = o.cert; t.client_key = o.key; }
    out = { type: 'openvpn-client', tag: 'proxy', server: m.server, server_port: m.port, network: m.network, mode: 'tls', tls: t };
    if (o.cipher) out.data_ciphers_fallback = o.cipher;
  } else throw coded('protocol_not_supported');
  return {
    log: { level: 'warn', timestamp: false },
    inbounds: [{ type: 'socks', tag: 'socks-in', listen: '127.0.0.1', listen_port: port }],
    ...(out.type === 'openvpn-client' ? { endpoints: [out], outbounds: [{ type: 'direct', tag: 'direct' }] } : { outbounds: [out] }),
    route: { final: 'proxy' },
  };
}

function portOpen(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port, timeout: 800 });
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('timeout', () => { s.destroy(); resolve(false); });
    s.once('error', () => resolve(false));
  });
}

class SubCoreRunner extends EventEmitter {
  /** kind: 'singbox' */
  constructor({ kind, binPath, workDir = os.tmpdir(), readyTimeoutMs = 30000 }) {
    super();
    this.kind = kind; this.binPath = binPath; this.workDir = workDir; this.readyTimeoutMs = readyTimeoutMs;
    this.proc = null; this.dir = null; this.tail = '';
  }

  async start(server, port) {
    if (!this.binPath || !fs.existsSync(this.binPath)) throw coded('core_missing', this.kind);
    fs.mkdirSync(this.workDir, { recursive: true });
    this.dir = fs.mkdtempSync(path.join(this.workDir, `${this.kind}-`));
    const cfg = path.join(this.dir, 'config.json');
    fs.writeFileSync(cfg, JSON.stringify(buildSingboxConfig(server, port)), { mode: 0o600 });
    const args = ['run', '-c', cfg, '-D', this.dir];
    const proc = spawn(this.binPath, args, { cwd: this.dir, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    this.proc = proc;
    const onData = (d) => { this.tail = (this.tail + d.toString()).slice(-4000); };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    let ready = false;
    proc.once('exit', (c) => { if (ready) this.emit('exit', c); });
    const t0 = Date.now();
    try {
      await new Promise((resolve, reject) => {
        let done = false;
        const finish = (fn, v) => { if (!done) { done = true; clearInterval(poll); fn(v); } };
        proc.once('error', (er) => finish(reject, coded('core_failed', er && er.code === 'ENOENT' ? 'exe_missing' : undefined)));
        proc.once('exit', () => finish(reject, coded('core_failed')));
        const poll = setInterval(async () => {
          if (Date.now() - t0 > this.readyTimeoutMs) return finish(reject, coded('no_traffic', 'timeout'));
          if (await portOpen(port)) finish(resolve);
        }, 300);
      });
      ready = true;
    } catch (e) {
      e.tail = this.tail.split(/\r?\n/).filter(Boolean).slice(-6).join('\n');
      await this.stop();
      throw e;
    }
  }

  async stop() {
    const proc = this.proc;
    this.proc = null;
    if (proc && proc.exitCode === null) {
      await new Promise((resolve) => {
        const t = setTimeout(() => { try { proc.kill('SIGKILL'); } catch { /* ignore */ } resolve(); }, 2000);
        proc.once('exit', () => { clearTimeout(t); resolve(); });
        try { proc.kill(); } catch { clearTimeout(t); resolve(); }
      });
    }
    if (this.dir) { try { fs.rmSync(this.dir, { recursive: true, force: true }); } catch { /* ignore */ } this.dir = null; }
  }
}

module.exports = { SubCoreRunner, buildSingboxConfig };
