'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

// در پردازهٔ جدا با پلتفرم لینوکس (ثابت‌های ماژول هنگام require ساخته می‌شوند)
function inLinux(code) {
  return execFileSync(process.execPath, ['-e', code], { env: { ...process.env, IWANA_TEST_PLATFORM: 'linux' }, cwd: path.join(__dirname, '..') }).toString();
}

test('لینوکس: دارایی‌های هسته linux-amd64 و فایل بدون پسوند', () => {
  const out = JSON.parse(inLinux(`
    const { CORES } = require('./src/core/cores');
    const t = (k, n) => CORES[k].asset.test(n);
    console.log(JSON.stringify({
      xray: t('xray', 'Xray-linux-64.zip'), xrayWin: t('xray', 'Xray-windows-64.zip'),
      sb: t('singbox', 'sing-box-1.12.0-linux-amd64.zip'), sbWin: t('singbox', 'sing-box-1.12.0-windows-amd64.zip'),
      xe: CORES.xray.exe.test('xray'), xeWin: CORES.xray.exe.test('xray.exe'),
      md: t('masterdns', 'MasterDnsVPN_Client_Linux_AMD64_v1.zip'), mdWin: t('masterdns', 'MasterDnsVPN_Client_Windows_AMD64.zip'),
    }));`));
  assert.deepEqual(out, { xray: true, xrayWin: false, sb: true, sbWin: false, xe: true, xeWin: false, md: true, mdWin: false });
});

test('لینوکس: ریلیز خود برنامه، فایل AppImage انتخاب می‌شود', async () => {
  const out = JSON.parse(inLinux(`
    const { appLatest } = require('./src/core/cores');
    const rel = { tag_name: 'v1.0.1', html_url: 'https://github.com/Iwanian/Iwana-VPN/releases/tag/v1.0.1', assets: [
      { name: 'IwanaVPN-Setup-1.0.1-x64.exe' }, { name: 'IwanaVPN-1.0.1-x86_64.AppImage' }, { name: 'IwanaVPN-1.0.1-aarch64.AppImage' } ] };
    appLatest({ _json: async () => rel }, '1.0.0').then((r) => console.log(JSON.stringify({ n: r.asset.name, newer: r.newer })));`));
  assert.equal(out.n, 'IwanaVPN-1.0.1-x86_64.AppImage');
  assert.equal(out.newer, true);
});
