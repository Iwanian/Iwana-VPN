'use strict';
// spawn/execFile بر پایهٔ پردازه‌های بومی (فایل‌های اجرایی داخل پوشهٔ کتابخانهٔ برنامه؛ از VPN مستثنا هستند)
const EventEmitter = require('events');
const { sync, procs, nextPid } = require('./native');

class Proc extends EventEmitter {
  constructor(file, args, opts) {
    super();
    this.stdout = new EventEmitter(); this.stderr = new EventEmitter();
    this.id = nextPid(); this.pid = this.id; this.exitCode = null; this.killed = false;
    procs.set(this.id, this);
    const r = sync('procStart', this.id, file, JSON.stringify(args || []), (opts && opts.cwd) || '');
    if (r !== '1') setTimeout(() => { this.exitCode = -1; procs.delete(this.id); this.emit('error', Object.assign(new Error(String(r)), { code: /ENOENT|not found|No such/i.test(r) ? 'ENOENT' : 'EFAIL' })); this.emit('exit', -1); }, 0);
  }
  handle(kind, data) {
    if (kind === 'out' || kind === 'err') { const buf = Buffer.from(data || '', 'base64'); (kind === 'out' ? this.stdout : this.stderr).emit('data', buf); }
    else if (kind === 'exit') { this.exitCode = Number(data); procs.delete(this.id); this.emit('exit', this.exitCode); this.emit('close', this.exitCode); }
  }
  kill(sig) { this.killed = true; try { sync(sig === 'SIGKILL' ? 'procKillForce' : 'procKill', this.id); } catch { /* */ } return true; }
}
const spawn = (file, args, opts) => new Proc(file, args, opts);
function execFile(file, args, opts, cb) {
  if (typeof opts === 'function') { cb = opts; opts = {}; }
  const p = new Proc(file, args, opts || {});
  let out = '', er = '', done = false;
  const fin = (e) => { if (done) return; done = true; clearTimeout(t); cb && cb(e, out, er); };
  const t = setTimeout(() => { p.kill(); fin(Object.assign(new Error('timeout'), { killed: true })); }, (opts && opts.timeout) || 10000);
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { er += d; });
  p.once('error', (e) => fin(e));
  p.once('exit', (c) => fin(c === 0 ? null : Object.assign(new Error('exit ' + c), { code: c })));
  return p;
}
module.exports = { spawn, execFile };
