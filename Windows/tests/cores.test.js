'use strict';
process.env.IWANA_TEST_PLATFORM = 'win32'; // این فایل رفتار ویندوز را می‌سنجد
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { CoreManager, parseDigest, assertGithub } = require('../src/core/cores');

const ZIP = Buffer.from('FAKEZIPCONTENT');
const SHA = crypto.createHash('sha256').update(ZIP).digest('hex');
function mk({ rel, zipBody = ZIP, extractFiles = { 'xray.exe': 'MZ' }, verify = true, finalUrl } = {}) {
  const bundled = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-'));
  fs.writeFileSync(path.join(bundled, 'geoip.dat'), 'g'); fs.writeFileSync(path.join(bundled, 'geosite.dat'), 'g');
  const user = fs.mkdtempSync(path.join(os.tmpdir(), 'ud-'));
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    if (String(url).includes('/releases/latest')) return new Response(JSON.stringify(rel), { status: 200 });
    if (String(url).endsWith('.dgst')) return new Response(`SHA2-256= ${SHA}\n`, { status: 200 });
    const r = new Response(zipBody, { status: 200 });
    Object.defineProperty(r, 'url', { value: finalUrl || String(url) });
    return r;
  };
  const extract = async (zip, dest) => { for (const [n, c] of Object.entries(extractFiles)) { fs.mkdirSync(path.dirname(path.join(dest, n)), { recursive: true }); fs.writeFileSync(path.join(dest, n), c); } };
  const cm = new CoreManager({ userData: user, bundledDir: bundled, fetchImpl, extract, verifyExe: async () => verify });
  return { cm, calls, bundled, user };
}
const REL = (extra = {}) => ({ tag_name: 'v99.1.2', assets: [{ name: 'Xray-windows-64.zip', size: ZIP.length, browser_download_url: 'https://github.com/XTLS/Xray-core/releases/download/v99.1.2/Xray-windows-64.zip', ...extra }, { name: 'Xray-windows-64.zip.dgst', browser_download_url: 'https://github.com/XTLS/Xray-core/releases/download/v99.1.2/Xray-windows-64.zip.dgst' }] });

test('به‌روزرسانی موفق با digest خود GitHub؛ هسته جدید فعال و geo کپی می‌شود', async () => {
  const { cm } = mk({ rel: REL({ digest: 'sha256:' + SHA }) });
  const r = await cm.update('xray', { current: 'v1.0.0' });
  assert.deepEqual(r, { status: 'updated', tag: 'v99.1.2' });
  const x = cm.resolve();
  assert.ok(x.xrayBin.includes('xray-v99.1.2'));
  assert.ok(fs.existsSync(path.join(x.assetDir, 'geoip.dat')));
  assert.equal(cm.info().xray, 'v99.1.2');
  assert.equal((await cm.update('xray')).status, 'up_to_date');
  cm.reset('xray');
  assert.ok(!cm.resolve().xrayBin.includes('v99'));
});

test('digest از فایل .dgst ریلیز؛ نبودن checksum → رد', async () => {
  const { cm } = mk({ rel: REL() });
  assert.equal((await cm.update('xray')).status, 'updated');
  const rel2 = REL(); rel2.assets.pop();
  const { cm: cm2 } = mk({ rel: rel2 });
  await assert.rejects(cm2.update('xray'), { code: 'no_checksum' });
});

test('جلوگیری از دست‌کاری: checksum اشتباه، میزبان غیر GitHub، ریدایرکت به میزبان بیرونی، تأیید ناموفق، فایل exe نبود', async () => {
  const { cm, user } = mk({ rel: REL({ digest: 'sha256:' + 'a'.repeat(64) }) });
  await assert.rejects(cm.update('xray'), { code: 'bad_checksum' });
  assert.equal(fs.readdirSync(path.join(user, 'cores')).filter((f) => f.startsWith('xray-') || f.startsWith('dl-')).length, 0); // پاک‌سازی
  const evil = REL({ digest: 'sha256:' + SHA }); evil.assets[0].browser_download_url = 'https://evil.example.com/x.zip';
  await assert.rejects(mk({ rel: evil }).cm.update('xray'), { code: 'bad_host' });
  await assert.rejects(mk({ rel: REL({ digest: 'sha256:' + SHA }), finalUrl: 'https://evil.example.com/x.zip' }).cm.update('xray'), { code: 'bad_host' });
  await assert.rejects(mk({ rel: REL({ digest: 'sha256:' + SHA }), verify: false }).cm.update('xray'), { code: 'verify_failed' });
  await assert.rejects(mk({ rel: REL({ digest: 'sha256:' + SHA }), extractFiles: { 'other.txt': 'x' } }).cm.update('xray'), { code: 'exe_not_found' });
  assert.throws(() => assertGithub('http://github.com/x'), { code: 'bad_host' });
  assert.equal(parseDigest('SHA2-256= ' + SHA + '\nSHA1= abc', 'x'), SHA);
});

test('MasterDnsVPN: پیدا کردن asset ویندوز و exe کلاینت', async () => {
  const rel = { tag_name: 'v2.0', assets: [{ name: 'MasterDnsVPN_Client_Windows_AMD64.zip', size: 10, digest: 'sha256:' + SHA, browser_download_url: 'https://github.com/masterking32/MasterDnsVPN/releases/download/v2.0/MasterDnsVPN_Client_Windows_AMD64.zip' }, { name: 'MasterDnsVPN_Server_Linux_AMD64.zip', browser_download_url: 'https://github.com/x/y/z.zip' }] };
  const { cm } = mk({ rel, extractFiles: { 'sub/MasterDnsVPN_Client_Windows_AMD64.exe': 'MZ' } });
  assert.equal((await cm.update('masterdns')).status, 'updated');
  assert.ok(cm.resolve().mdBin.endsWith('.exe'));
});

const { appLatest, appDownload, isNewer } = require('../src/core/cores');
test('نسخهٔ جدید خود فیلترشکن از ریلیز Iwanian/Iwana-VPN: مقایسه، دانلود با SHA-256، رد checksum اشتباه', async () => {
  const body = Buffer.from('INSTALLER');
  const sha = crypto.createHash('sha256').update(body).digest('hex');
  const mkRel = (digest) => ({ tag_name: 'v0.9.0', html_url: 'https://github.com/Iwanian/Iwana-VPN/releases/tag/v0.9.0', assets: [{ name: 'IwanaVPN-linux.zip', browser_download_url: 'https://github.com/Iwanian/Iwana-VPN/releases/download/v0.9.0/IwanaVPN-linux.zip' }, { name: 'IwanaVPN-Setup-win.exe', size: 9, digest, browser_download_url: 'https://github.com/Iwanian/Iwana-VPN/releases/download/v0.9.0/IwanaVPN-Setup-win.exe' }] });
  const mkMgr = (rel) => mk({ rel, zipBody: body }).cm;
  const cm = mkMgr(mkRel('sha256:' + sha));
  const info = await appLatest(cm, '0.8.0');
  assert.equal(info.newer, true);
  assert.equal(info.asset.name, 'IwanaVPN-Setup-win.exe');
  assert.equal((await appLatest(cm, '0.9.0')).newer, false);
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-'));
  const r = await appDownload(cm, info, out);
  assert.equal(r.verified, true);
  assert.equal(fs.readFileSync(r.path, 'utf8'), 'INSTALLER');
  await assert.rejects(appDownload(cm, { ...info, asset: { ...info.asset, digest: 'sha256:' + 'b'.repeat(64) } }, out), { code: 'bad_checksum' });
  assert.equal(isNewer('v1.10.0', '1.9.9'), true);
});

test('cores: singbox/slipnet entries match windows assets', () => {
  const { CORES } = require('../src/core/cores');
  assert.ok(CORES.singbox.asset.test('sing-box-1.14.3-windows-amd64.zip'));
  assert.ok(!CORES.singbox.asset.test('sing-box-1.14.3-windows-amd64-legacy-windows-7.zip'));
  assert.ok(!CORES.singbox.asset.test('sing-box-1.14.3-linux-amd64.tar.gz'));
});
