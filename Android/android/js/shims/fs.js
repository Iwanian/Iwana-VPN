'use strict';
// fs روی فایل‌های واقعی برنامه، از راه پل بومی همگام (فایل‌های کوچک: تنظیمات، کش، کانفیگ هسته‌ها).
const { sync, coded } = require('./native');
const err = (code, p) => Object.assign(new Error(`${code}: ${p}`), { code, path: p });
const b64 = (data) => (typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(data)).toString('base64');

function readFileSync(p, opts) {
  const r = sync('fsRead', p);
  if (!r || r[0] !== 'Y') throw err('ENOENT', p);
  const buf = Buffer.from(r.slice(1), 'base64');
  const enc = typeof opts === 'string' ? opts : opts && opts.encoding;
  return enc ? buf.toString(enc === 'utf-8' ? 'utf8' : enc) : buf;
}
function writeFileSync(p, data) { if (sync('fsWrite', p, b64(data)) !== '1') throw err('EIO', p); }
function existsSync(p) { try { return sync('fsExists', p) === '1'; } catch { return false; } }
function mkdirSync(p) { sync('fsMkdir', p); return p; }
function rmSync(p) { sync('fsRm', p); }
function unlinkSync(p) { sync('fsRm', p); }
function renameSync(a, b) { if (sync('fsRename', a, b) !== '1') throw err('EIO', a); }
function copyFileSync(a, b) { writeFileSync(b, readFileSync(a)); }
function chmodSync() {}
function statSync(p) {
  const r = sync('fsStat', p);
  if (!r || r === 'null') throw err('ENOENT', p);
  const j = JSON.parse(r);
  return { size: j.size, isFile: () => !j.dir, isDirectory: () => !!j.dir, mtimeMs: j.mtime || 0 };
}
function readdirSync(p, opts) {
  const names = JSON.parse(sync('fsList', p) || '[]');
  if (opts && opts.withFileTypes) return names.map((n) => { let d = false; try { d = statSync(p + '/' + n).isDirectory(); } catch { /* */ } return { name: n, isFile: () => !d, isDirectory: () => d }; });
  return names;
}
function mkdtempSync(prefix) { return sync('fsMkdtemp', prefix); }
const createReadStream = () => { throw coded('not_supported'); };
module.exports = { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, unlinkSync, renameSync, copyFileSync, chmodSync, statSync, readdirSync, mkdtempSync, createReadStream };
