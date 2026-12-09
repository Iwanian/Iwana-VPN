'use strict';
// اجرای Xray با دسترسی root از طریق پوستهٔ pkexec (برای تونل کل سیستم در لینوکس). همان رابط XrayRunner را دارد.

const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { helper, sha256 } = require('./linuxroot');

const coded = (code, msg) => Object.assign(new Error(msg || code), { code });
const LOG = '/run/iwana/xray.log';

class LinuxTunRunner extends EventEmitter {
  constructor({ binPath, assetDir, workDir }) {
    super();
    this.binPath = binPath; this.assetDir = assetDir;
    // پروتکل پوستهٔ root با فاصله جدا می‌شود؛ مسیر دارای فاصله (مثل ~/.config/Iwana VPN) باعث «ERR args» می‌شد ← پوشهٔ بدون فاصله
    this.workDir = /\s/.test(workDir) ? path.join(require('node:os').tmpdir(), `iwana-run-${process.getuid ? process.getuid() : 0}`) : workDir;
    this.cfgPath = null; this.running = false; this._poll = null;
  }
  get tail() { try { return fs.readFileSync(LOG, 'utf8').slice(-4000); } catch { return ''; } }

  async start(config) {
    if (!fs.existsSync(this.binPath)) throw coded('core_missing');
    fs.mkdirSync(this.workDir, { recursive: true, mode: 0o700 });
    // root از داخل AppImage (FUSE) نمی‌تواند بخواند؛ نسخه‌ای در پوشهٔ کاربر می‌گذاریم و هشتش را به پوسته می‌دهیم تا تطبیق بدهد
    const copy = path.join(this.workDir, 'xray-tun');
    fs.copyFileSync(this.binPath, copy); fs.chmodSync(copy, 0o755);
    // پوشهٔ geo هم باید برای root خوانا باشد (مسیر AppImage با FUSE برای root بسته است ← «ERR args»)؛ کپی در پوشهٔ کاربر
    const assets = path.join(this.workDir, 'assets');
    fs.mkdirSync(assets, { recursive: true });
    for (const f of ['geoip.dat', 'geosite.dat']) {
      const src = path.join(this.assetDir, f), dst = path.join(assets, f);
      try { if (fs.existsSync(src) && (!fs.existsSync(dst) || fs.statSync(dst).size !== fs.statSync(src).size)) fs.copyFileSync(src, dst); } catch { /* */ }
    }
    this.cfgPath = path.join(this.workDir, `run-${process.pid}-${Math.random().toString(36).slice(2, 8)}.json`);
    fs.writeFileSync(this.cfgPath, JSON.stringify(config), { mode: 0o600 });
    const h = helper();
    try {
      await h.cmd(`xray ${copy} ${this.cfgPath} ${sha256(copy)} ${assets}`, 120000);
    } catch (e) { await this.stop(); throw e; }
    this.running = true;
    await new Promise((resolve, reject) => {
      const t0 = Date.now();
      const iv = setInterval(async () => {
        if (/started/i.test(this.tail)) { clearInterval(iv); resolve(); }
        else if (Date.now() - t0 > 2500) {
          clearInterval(iv);
          (await h.cmd('alive').catch(() => 'down')) === 'up' ? resolve() : reject(coded('core_failed', this.tail.slice(-300)));
        }
      }, 80);
    }).catch(async (e) => { await this.stop(); throw e; });
    // مرگ ناگهانی Xray را خبر بده
    this._poll = setInterval(async () => {
      if (!this.running) return;
      const s = await h.cmd('alive', 5000).catch(() => 'down');
      if (s !== 'up' && this.running) { this.running = false; clearInterval(this._poll); this.emit('exit', 1); }
    }, 3000);
    if (this._poll.unref) this._poll.unref();
  }

  async stop() {
    clearInterval(this._poll);
    const was = this.running; this.running = false;
    if (was || helper().alive()) await helper().cmd('stopxray', 8000).catch(() => {});
    for (const f of [this.cfgPath, path.join(this.workDir, 'xray-tun')]) { if (f) { try { fs.unlinkSync(f); } catch { /* */ } } }
    this.cfgPath = null;
  }
}

module.exports = { LinuxTunRunner };
