'use strict';
// اجرای فرایند Xray. کانفیگ فقط موقع اجرا روی دیسک است و بعد از توقف پاک می‌شود.

const { EventEmitter } = require('node:events');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const coded = (code, msg) => Object.assign(new Error(msg || code), { code });

class XrayRunner extends EventEmitter {
  constructor({ binPath, assetDir, workDir }) {
    super();
    this.binPath = binPath;
    this.assetDir = assetDir;
    this.workDir = workDir;
    this.proc = null;
    this.cfgPath = null;
    this.tail = '';
  }

  async start(config) {
    if (!fs.existsSync(this.binPath)) throw coded('core_missing');
    fs.mkdirSync(this.workDir, { recursive: true });
    this.cfgPath = path.join(this.workDir, `run-${process.pid}-${Math.random().toString(36).slice(2, 8)}.json`);
    fs.writeFileSync(this.cfgPath, JSON.stringify(config), { mode: 0o600 });

    const proc = spawn(this.binPath, ['run', '-c', this.cfgPath], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, XRAY_LOCATION_ASSET: this.assetDir },
    });
    this.proc = proc;
    const onData = (d) => {
      this.tail = (this.tail + d.toString()).slice(-4000);
    };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    proc.once('exit', (code) => {
      this.emit('exit', code);
    });

    await new Promise((resolve, reject) => {
      let settled = false;
      const ok = () => {
        if (!settled) {
          settled = true;
          clearInterval(poll);
          clearTimeout(timer);
          resolve();
        }
      };
      const bad = (e) => {
        if (!settled) {
          settled = true;
          clearInterval(poll);
          clearTimeout(timer);
          reject(e);
        }
      };
      proc.once('error', () => bad(coded('core_failed')));
      proc.once('exit', () => bad(coded('core_failed', this.tail.slice(-300))));
      const poll = setInterval(() => {
        if (/started/i.test(this.tail)) ok();
      }, 50);
      const timer = setTimeout(() => (proc.exitCode === null ? ok() : bad(coded('core_failed'))), 2500);
    }).catch(async (e) => {
      await this.stop();
      throw e;
    });
  }

  async stop() {
    const proc = this.proc;
    this.proc = null;
    if (proc && proc.exitCode === null) {
      await new Promise((resolve) => {
        const t = setTimeout(() => {
          try {
            proc.kill('SIGKILL');
          } catch {
            /* ignore */
          }
          resolve();
        }, 2000);
        proc.once('exit', () => {
          clearTimeout(t);
          resolve();
        });
        try {
          proc.kill();
        } catch {
          clearTimeout(t);
          resolve();
        }
      });
    }
    if (this.cfgPath) {
      try {
        fs.unlinkSync(this.cfgPath);
      } catch {
        /* ignore */
      }
      this.cfgPath = null;
    }
  }
}

module.exports = { XrayRunner };
