'use strict';
// geoip.dat / geosite.dat را به همان چیزی که برنامه لازم دارد کوچک می‌کند (حدود ۲۵ مگابایت → چند ده کیلوبایت):
//   geoip: IR و PRIVATE   |   geosite: CATEGORY-IR
// استفاده: node tools/slim-geo.js <ورودی.dat> <خروجی.dat> <کد1,کد2,...>
const fs = require('node:fs');
function varint(b, p) { let n = 0, s = 0, c; do { c = b[p.i++]; n += (c & 0x7f) * 2 ** s; s += 7; } while (c & 0x80); return n; }
function enc(n) { const o = []; while (n > 127) { o.push((n & 127) | 128); n = Math.floor(n / 128); } o.push(n); return Buffer.from(o); }
function slim(buf, keep) {
  const out = []; const p = { i: 0 }; let kept = 0;
  while (p.i < buf.length) {
    const tag = varint(buf, p); const len = varint(buf, p); const body = buf.subarray(p.i, p.i + len); p.i += len;
    if (tag !== 10) continue; // فقط entry (فیلد ۱)
    const q = { i: 0 }; if (varint(body, q) !== 10) continue; // country_code
    const code = body.subarray(q.i + 1, q.i + 1 + body[q.i]).toString('latin1').toUpperCase();
    if (keep.has(code)) { out.push(Buffer.from([10]), enc(body.length), body); kept++; }
  }
  return { data: Buffer.concat(out), kept };
}
if (require.main === module) {
  const [inp, outp, codes] = process.argv.slice(2);
  const r = slim(fs.readFileSync(inp), new Set(String(codes).toUpperCase().split(',')));
  if (!r.kept) { console.error(`slim-geo: هیچ‌کدام از ${codes} در ${inp} نبود؛ فایل اصلی دست‌نخورده می‌ماند`); process.exit(0); }
  fs.writeFileSync(outp, r.data);
  console.log(`slim-geo: ${inp} → ${outp}: ${(fs.statSync(inp).size / 1048576).toFixed(1)}MB → ${(r.data.length / 1024).toFixed(0)}KB (${r.kept} مورد)`);
}
module.exports = { slim };
