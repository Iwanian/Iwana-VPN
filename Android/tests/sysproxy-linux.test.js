'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

// gsettings جعلی که وضعیت را در یک فایل نگه می‌دارد؛ پروکسی تنظیم و دقیقاً به حالت قبل برگردانده شود
test('لینوکس: gsettings پروکسی را تنظیم و بازمی‌گرداند', { skip: process.platform !== 'linux' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gs-'));
  const db = path.join(dir, 'db.json');
  fs.writeFileSync(db, JSON.stringify({ 'org.gnome.system.proxy mode': "'none'" }));
  const bin = path.join(dir, 'gsettings');
  fs.writeFileSync(bin, `#!/usr/bin/env node
const fs=require('fs');const db=${JSON.stringify(db)};const d=JSON.parse(fs.readFileSync(db,'utf8'));
const [cmd,schema,key,val]=process.argv.slice(2);const k=schema+' '+key;
if(cmd==='get'){console.log(d[k]??"''")}else{d[k]=val;fs.writeFileSync(db,JSON.stringify(d))}`, { mode: 0o755 });
  const code = `
    const sp = require('./src/core/sysproxy');
    (async () => {
      const r = await sp.enable(10809, 10808);
      const mid = JSON.parse(require('fs').readFileSync(${JSON.stringify(db)}, 'utf8'));
      await sp.disable(r.prev);
      const end = JSON.parse(require('fs').readFileSync(${JSON.stringify(db)}, 'utf8'));
      console.log(JSON.stringify({ ok: !!r.prev, mid, end }));
    })();`;
  const out = JSON.parse(execFileSync(process.execPath, ['-e', code], { cwd: path.join(__dirname, '..'), env: { PATH: dir + ':' + process.env.PATH, HOME: dir } }).toString());
  assert.equal(out.ok, true);
  assert.equal(out.mid['org.gnome.system.proxy mode'], "'manual'");
  assert.equal(out.mid['org.gnome.system.proxy.http port'], '10809');
  assert.equal(out.mid['org.gnome.system.proxy.socks port'], '10808');
  assert.equal(out.end['org.gnome.system.proxy mode'], "'none'");
});
