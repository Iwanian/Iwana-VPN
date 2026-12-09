'use strict';
// اجرای کلاینت MasterDnsVPN (هستهٔ جدا، تونل داخل DNS). یک SOCKS5 محلی باز می‌کند که Xray از آن عبور می‌کند.
// فایل‌های تنظیم فقط حین اجرا روی دیسک‌اند و بعد پاک می‌شوند.

const { EventEmitter } = require('node:events');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const coded = (code, msg) => Object.assign(new Error(msg || code), { code });
const q = (s) => JSON.stringify(String(s)); // رشتهٔ TOML (escape سازگار)

function buildToml(server, port) {
  return [
    ...(server.engine === 'cottendns' ? ['TERMINAL_UI = "plain"'] : []),
    ...(server.max ? ['TUNNEL_MODE = "cottenmax"'] : []),
    ...(server.engine ? ['STARTUP_MODE = "resolvers"'] : []),
    `DOMAINS = [${q(server.domain)}]`,
    `DATA_ENCRYPTION_METHOD = ${server.method}`,
    `ENCRYPTION_KEY = ${q(server.key)}`,
    'PROTOCOL_TYPE = "SOCKS5"',
    'LISTEN_IP = "127.0.0.1"',
    `LISTEN_PORT = ${port}`,
    'SOCKS5_AUTH = false',
    'LOCAL_DNS_ENABLED = false',
    'LOCAL_DNS_CACHE_PERSIST_TO_FILE = false',
    'SAVE_MTU_SERVERS_TO_FILE = false',
    'LOG_LEVEL = "INFO"',
    '',
  ].join('\n');
}

function portOpen(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port, timeout: 800 });
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('timeout', () => { s.destroy(); resolve(false); });
    s.once('error', () => resolve(false));
  });
}

class MasterDnsRunner extends EventEmitter {
  constructor({ binPath, workDir = os.tmpdir(), readyTimeoutMs = 90000 }) {
    super();
    this.binPath = binPath;
    this.workDir = workDir;
    this.readyTimeoutMs = readyTimeoutMs;
    this.proc = null;
    this.dir = null;
    this.tail = '';
  }

  async _startSoar(server, port) {
    const rf = path.join(this.dir, 'resolvers.txt');
    fs.writeFileSync(rf, server.resolvers.join('\n') + '\n', { mode: 0o600 });
    const args = ['-zone', server.domain, '-key', server.key, '-resolvers-file', rf, '-listen', `127.0.0.1:${port}`, ...(server.discovery ? ['-discovery', '-country', server.country || 'IR'] : [])];
    const proc = spawn(this.binPath, args, { cwd: this.dir, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    this.proc = proc;
    const onData = (d) => { this.tail = (this.tail + d.toString()).slice(-4000); };
    proc.stdout.on('data', onData); proc.stderr.on('data', onData);
    const t0 = Date.now();
    let ready = false;
    proc.once('exit', (c) => { if (ready) this.emit('exit', c); });
    try {
      await new Promise((resolve, reject) => {
        let done = false;
        const finish = (fn, v) => { if (!done) { done = true; clearInterval(poll); fn(v); } };
        proc.once('error', (er) => finish(reject, coded('core_failed', er && er.code === 'ENOENT' ? 'exe_missing' : undefined)));
        proc.once('exit', () => finish(reject, coded('core_failed')));
        const poll = setInterval(async () => {
          if (Date.now() - t0 > this.readyTimeoutMs) return finish(reject, coded('no_traffic', 'timeout'));
          if (/READY/.test(this.tail) && await portOpen(port)) finish(resolve);
        }, 150);
      });
      ready = true;
    } catch (e) {
      e.tail = this.tail.split(/\r?\n/).filter(Boolean).slice(-6).join('\n');
      await this.stop();
      throw e;
    }
  }

  /** تا وقتی نشست تونل برقرار شود (پورت SOCKS5 باز شود) صبر می‌کند. */
  async start(server, port) {
    if (!fs.existsSync(this.binPath)) throw coded('core_missing');
    fs.mkdirSync(this.workDir, { recursive: true });
    this.dir = fs.mkdtempSync(path.join(this.workDir, 'md-'));
    if (server.engine === 'soar') return this._startSoar(server, port);
    const cfg = path.join(this.dir, 'client_config.toml');
    const res = path.join(this.dir, 'client_resolvers.txt');
    fs.writeFileSync(cfg, buildToml(server, port), { mode: 0o600 });
    fs.writeFileSync(res, server.resolvers.join('\n') + '\n', { mode: 0o600 });
    const args = server.engine ? ['-config', cfg, '-resolvers', res] : ['-c', cfg, '-r', res];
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
          if ((this.tail.match(/No valid connections found/g) || []).length >= 2) return finish(reject, coded('no_traffic', 'no_valid_resolvers'));
          if (Date.now() - t0 > this.readyTimeoutMs) return finish(reject, coded('no_traffic', 'timeout'));
          if (await portOpen(port)) finish(resolve);
        }, 150);
      });
      ready = true;
    } catch (e) {
      e.tail = this.tail.split(/\r?\n/).filter(Boolean).slice(-6).join('\n');
      try { fs.writeFileSync(path.join(this.workDir, 'masterdns.log'), this.tail); } catch { /* اختیاری */ }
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
    if (this.dir) {
      try { fs.rmSync(this.dir, { recursive: true, force: true }); } catch { /* ignore */ }
      this.dir = null;
    }
  }
}

module.exports = { MasterDnsRunner, buildToml };
