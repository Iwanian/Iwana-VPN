'use strict';
// آمار مصرف محلی کاربر (فقط روی همین دستگاه): ساعت، روز، هفته، ماه. [اتصال، ثانیه، آپلود، دانلود]
const fs = require('node:fs');
const path = require('node:path');

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (t) => {
  const d = new Date(t);
  const D = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return { h: `${D} ${pad(d.getHours())}`, d: D, m: D.slice(0, 7) };
};

class Usage {
  constructor(userData) {
    this.file = path.join(userData, 'usage.json');
    this.s = { h: {}, d: {}, m: {} };
    try { const j = JSON.parse(fs.readFileSync(this.file, 'utf8')); if (j && j.h && j.d && j.m) this.s = j; } catch { /* اولین اجرا */ }
  }
  add({ sec = 0, up = 0, dn = 0 }, now = Date.now()) {
    const k = keyOf(now);
    for (const [g, key] of [['h', k.h], ['d', k.d], ['m', k.m]]) {
      const v = this.s[g][key] || [0, 0, 0, 0];
      this.s[g][key] = [v[0] + 1, v[1] + sec, v[2] + up, v[3] + dn];
    }
    const keep = (g, n) => { const ks = Object.keys(this.s[g]).sort(); for (const x of ks.slice(0, Math.max(0, ks.length - n))) delete this.s[g][x]; };
    keep('h', 72); keep('d', 400); keep('m', 36);
    try { fs.writeFileSync(this.file, JSON.stringify(this.s)); } catch { /* اختیاری */ }
  }
  /** جمع: ساعت جاری و ۲۴ ساعت اخیر، امروز، ۷ روز اخیر، ۳۰ روز اخیر، ماه جاری */
  summary(now = Date.now()) {
    const sum = (g, keys) => keys.reduce((t, k) => { const v = this.s[g][k] || [0, 0, 0, 0]; return { n: t.n + v[0], sec: t.sec + v[1], up: t.up + v[2], dn: t.dn + v[3] }; }, { n: 0, sec: 0, up: 0, dn: 0 });
    const days = (n) => Array.from({ length: n }, (_, i) => keyOf(now - i * 86400000).d);
    const hours = Array.from({ length: 24 }, (_, i) => keyOf(now - i * 3600000).h);
    const bars = (g, keys) => keys.map((k) => { const v = this.s[g][k] || [0, 0, 0, 0]; return { k, sec: v[1], b: v[2] + v[3] }; });
    return {
      hours: bars('h', hours.slice().reverse()), days: bars('d', days(30).reverse()),
      hour: sum('h', [keyOf(now).h]), last24h: sum('h', hours), day: sum('d', [keyOf(now).d]),
      week: sum('d', days(7)), month: sum('m', [keyOf(now).m]), last30d: sum('d', days(30)),
    };
  }
}

module.exports = { Usage, keyOf };
