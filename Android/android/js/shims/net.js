'use strict';
const EventEmitter = require('events');
const { call } = require('./native');
let nextPort = 24000;
// پورت‌ها: ۱۰۸۰۸/۱۰۸۰۹/… ثابت‌اند و آزادند؛ برای پورت دلخواه (۰) شمارندهٔ داخلی (برنامه تنها کاربر این بازه است)
function createServer() {
  const e = new EventEmitter(); let port = 0;
  e.listen = (p, host, cb) => { port = p || nextPort++; setTimeout(() => cb && cb(), 0); return e; };
  e.address = () => ({ port });
  e.close = (cb) => { cb && setTimeout(cb, 0); return e; };
  return e;
}
function connect(opts) {
  const s = new EventEmitter(); let dead = false;
  s.destroy = () => { dead = true; }; s.setTimeout = () => s;
  call('tcp', String(opts.host || '127.0.0.1'), String(opts.port), String(opts.timeout || 3000)).then((r) => { if (dead) return; if (r.ok) s.emit('connect'); else if (r.error === 'timeout') s.emit('timeout'); else s.emit('error', new Error(r.error || 'connect')); });
  return s;
}
module.exports = { createServer, connect };
