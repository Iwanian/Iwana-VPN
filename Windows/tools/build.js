'use strict';
// ساخت «یک» نصب‌کنندهٔ یونیورسال ویندوز: node tools/build.js
//  • خود برنامه: Electron 22 نسخهٔ ۳۲بیتی (ia32). روی ویندوز ۷/۸/۸.۱/۱۰/۱۱ و روی ۳۲بیتی، ۶۴بیتی و ARM64 (با شبیه‌ساز ویندوز) اجرا می‌شود.
//  • هسته‌ها (Xray، DNS، Wintun) برای هر معماری جدا در bin-x64 / bin-ia32 / bin-arm64 داخل نصب می‌آیند و برنامه موقع اجرا
//    مناسب معماری واقعی ویندوز را انتخاب می‌کند (src/arch.js). هر پوشه‌ای که در مخزن نباشد رد می‌شود.
//  مخزن:  bin/win (x64)  ·  bin/win-ia32  ·  bin/win-arm64
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const pkg = require('../package.json');
const RES = ['xray.exe', 'xray-legacy.exe', 'geoip.dat', 'geosite.dat', 'wintun.dll', 'masterdnsvpn-client.exe', 'cottendns-client.exe', 'stormdns-client.exe', 'soar-client.exe', 'Soar-LICENSE-Apache2.txt', 'StormDNS-LICENSE.txt', 'CottenDNS-LICENSE.txt', 'MasterDnsVPN-LICENSE.txt', 'LICENSE-xray.txt'];
const SRC = { x64: 'bin/win', ia32: 'bin/win-ia32', arm64: 'bin/win-arm64' };
fs.mkdirSync(path.join(root, 'dist', 'installers'), { recursive: true });
const NSIS = ['C:\\Program Files (x86)\\NSIS\\makensis.exe', 'C:\\Program Files\\NSIS\\makensis.exe'].find((p) => fs.existsSync(p));
const MAKENSIS = NSIS || 'makensis';

// ۱) پوشه‌های مرحله‌ای هسته‌ها (+ geoip/geosite کوچک‌شده: فقط IR/PRIVATE/category-ir)
const stage = path.join(root, 'dist', 'stage');
fs.rmSync(stage, { recursive: true, force: true });
const extra = [];
for (const [arch, rel] of Object.entries(SRC)) {
  const bin = path.join(root, rel);
  if (!fs.existsSync(path.join(bin, 'xray.exe'))) { console.log(`[${arch}] ${rel} (با xray.exe) نیست؛ رد شد.`); continue; }
  const dst = path.join(stage, 'bin-' + arch);
  fs.mkdirSync(dst, { recursive: true });
  for (const f of RES) if (fs.existsSync(path.join(bin, f))) fs.copyFileSync(path.join(bin, f), path.join(dst, f));
  for (const [f, codes] of Object.entries({ 'geoip.dat': 'IR,PRIVATE', 'geosite.dat': 'CATEGORY-IR' })) {
    if (!fs.existsSync(path.join(bin, f))) continue;
    try { execFileSync('node', [path.join('tools', 'slim-geo.js'), path.join(bin, f), path.join(dst, f), codes], { cwd: root, stdio: 'inherit' }); } catch { /* اصل فایل می‌ماند */ }
  }
  extra.push(`--extra-resource=${path.relative(root, dst)}`);
  console.log(`[${arch}] ✓ هسته‌ها آماده شد (${rel})`);
}
if (!extra.length) { console.error('هیچ پوشهٔ هسته‌ای (bin/win …) پیدا نشد.'); process.exit(1); }

// ۲) بسته‌بندی Electron 22 ia32
const out = path.join(root, 'dist', 'pkg');
const args = ['@electron/packager', '.', 'IwanaVPN', '--platform=win32', '--arch=ia32', `--out=${out}`, '--overwrite', '--asar', '--icon=assets/icon.ico', '--ignore=^/bin', '--ignore=^/dist', '--ignore=^/tests', '--ignore=^/tools', '--win32metadata.requested-execution-level=requireAdministrator', '--electron-version=22.3.27', ...extra];
const zipDir = path.join(root, 'electron-zips'); // اگر دانلود Electron ممکن نیست: electron-v22.3.27-win32-ia32.zip را اینجا بگذارید
if (fs.existsSync(zipDir)) { args.push(`--electron-zip-dir=${zipDir}`); console.log('از پوشهٔ electron-zips استفاده می‌شود'); }
console.log('packager…');
execFileSync('npx', args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
const dir = path.join(out, 'IwanaVPN-win32-ia32');
execFileSync('node', ['tools/slim.js', dir], { cwd: root, stdio: 'inherit' });

// ۳) نصب‌کننده
const setup = path.join(root, 'dist', 'installers', `IwanaVPN-Setup-${pkg.version}-universal.exe`);
console.log('makensis…');
execFileSync(MAKENSIS, ['-V2', '-DARCH=ia32', `-DSRC=${dir}`, `-DOUT=${setup}`, `-DVERSION=${pkg.version}`, path.join('tools', 'installer.nsi')], { cwd: root, stdio: 'inherit' });
console.log(`✓ ${path.relative(root, setup)} (${(fs.statSync(setup).size / 1048576).toFixed(0)} MB)`);
