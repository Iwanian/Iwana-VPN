'use strict';
// به‌روزرسانی هسته‌ها (Xray و کلاینت MasterDnsVPN) از ریپوهای رسمی GitHub.
// امنیت: ریپوها ثابت‌اند؛ فقط HTTPS و فقط میزبان‌های GitHub؛ بدون SHA-256 تأییدشده (digest خود GitHub یا فایل .dgst/checksum
// همان ریلیز) نصب نمی‌شود؛ هسته قبل از فعال‌شدن اجرا و بررسی می‌شود؛ هسته داخلی برنامه همیشه به‌عنوان بازگشت می‌ماند.

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('../syspath');

const PLAT = process.env.IWANA_TEST_PLATFORM || process.platform; // فقط تست‌ها این را عوض می‌کنند
const coded = (code, msg) => Object.assign(new Error(msg || code), { code });
const EXE = PLAT === 'win32' ? '.exe' : '';
const HOSTS = /^(github\.com|api\.github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com|github-releases\.githubusercontent\.com)$/;
const MAX_ZIP = 120 * 1024 * 1024;

/** هسته‌های ویندوز بر اساس معماری واقعی ویندوز (x64 / ia32 / arm64) و ویندوز قدیمی (۷/۸/۸.۱ ⇒ نسخهٔ سازگار) */
function winCores() {
  let arch = 'x64', legacy = false;
  try { arch = require('../arch').osArch(); } catch { /* x64 */ }
  if (process.platform === 'win32') legacy = parseInt(require('node:os').release(), 10) < 10;
  const only = (rx, want) => ({ test: (n) => rx.test(n) && (want === 'x64' ? !/arm|aarch|386|i386|ia32|win32|x86(?![_-]?64)/i.test(n) : want === 'ia32' ? !/arm|aarch|64/i.test(n.replace(/x86[_-]?64/i, 'x64')) || /(386|i386|ia32|x86(?![_-]?64)|win32)/i.test(n) && !/arm|aarch|amd64|x64|x86[_-]?64/i.test(n) : /arm64|aarch64/i.test(n)) });
  const win = /(windows|win)/i;
  const generic = (ext) => ({ test: (n) => win.test(n) && new RegExp('\\.(' + ext + ')$', 'i').test(n) && only(/./, arch).test(n) });
  const xrayName = legacy ? (arch === 'ia32' ? 'Xray-win7-32.zip' : 'Xray-win7-64.zip') : arch === 'ia32' ? 'Xray-windows-32.zip' : arch === 'arm64' ? 'Xray-windows-arm64-v8a.zip' : 'Xray-windows-64.zip';
  const sbTok = arch === 'ia32' ? '386' : arch === 'arm64' ? 'arm64' : 'amd64';
  return {
    xray: { repo: 'XTLS/Xray-core', asset: { test: (n) => n.toLowerCase() === xrayName.toLowerCase() }, exe: /^xray\.exe$/i, geo: true },
    singbox: { repo: 'SagerNet/sing-box', asset: new RegExp('^sing-box-[\\w.+-]*?-windows-' + sbTok + (legacy ? '-legacy-windows-7' : '') + '\\.zip$', 'i'), exe: /^sing-box\.exe$/i, geo: false },
    masterdns: { repo: 'masterking32/MasterDnsVPN', asset: generic('zip'), exe: /client.*\.exe$/i, geo: false },
    stormdns: { repo: 'NullRoute1970/StormDNS', asset: generic('zip|exe'), exe: /\.exe$/i, geo: false },
    cottendns: { repo: 'TaJirax/cottenDNS', asset: generic('zip|exe'), exe: /\.exe$/i, geo: false },
  };
}

// لینوکس (x64): همان ریپوها، دارایی linux-amd64 و فایل بدون پسوند
const LINUX_CORES = {
  xray: { repo: 'XTLS/Xray-core', asset: /^Xray-linux-64\.zip$/i, exe: /^xray$/, geo: true },
  singbox: { repo: 'SagerNet/sing-box', asset: /^sing-box-[\w.+-]*?-linux-amd64\.zip$/i, exe: /^sing-box$/, geo: false },
  masterdns: { repo: 'masterking32/MasterDnsVPN', asset: /linux.*(amd64|x64|64).*\.zip$|(amd64|x64|64).*linux.*\.zip$/i, exe: /client[\w.-]*$/i, geo: false },
  stormdns: { repo: 'NullRoute1970/StormDNS', asset: /linux.*(amd64|x64|64)[\w.-]*\.zip$|(amd64|x64|64).*linux[\w.-]*\.zip$/i, exe: /^[\w.-]*client[\w.-]*$/i, geo: false },
  cottendns: { repo: 'TaJirax/cottenDNS', asset: /linux.*(amd64|x64|64)[\w.-]*\.zip$|(amd64|x64|64).*linux[\w.-]*\.zip$/i, exe: /^[\w.-]*client[\w.-]*$/i, geo: false },
};
const CORES = PLAT === 'linux' ? LINUX_CORES : winCores();

const sha256File = (f) => new Promise((resolve, reject) => { const h = crypto.createHash('sha256'); fs.createReadStream(f).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject); });
const run = (file, args, timeout = 60000) => new Promise((resolve) => execFile(file, args, { timeout, windowsHide: true }, (e, out, err) => resolve({ ok: !e, out: String(out || '') + String(err || '') })));

function assertGithub(url) {
  let u; try { u = new URL(url); } catch { throw coded('bad_url'); }
  if (u.protocol !== 'https:' || !HOSTS.test(u.hostname)) throw coded('bad_host');
}
function parseDigest(text, name) {
  const lines = String(text).split(/\r?\n/);
  for (const l of lines) {
    const m = /([0-9a-f]{64})/i.exec(l);
    if (m && (lines.length === 1 || /256/.test(l) || l.includes(name))) return m[1].toLowerCase();
  }
  return null;
}

class CoreManager {
  constructor({ userData, bundledDir, fetchImpl = (...a) => fetch(...a), extract = defaultExtract, verifyExe = defaultVerify }) {
    this.dir = path.join(userData, 'cores');
    this.file = path.join(this.dir, 'cores.json');
    this.bundled = bundledDir;
    this.fetch = fetchImpl;
    this.extract = extract;
    this.verifyExe = verifyExe;
    this.st = {};
    try { this.st = JSON.parse(fs.readFileSync(this.file, 'utf8')) || {}; } catch { /* هسته داخلی */ }
  }
  _save() { fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(this.file, JSON.stringify(this.st)); }

  /** مسیرهای فعال؛ اگر فایل هستهٔ به‌روز شده نبود، هسته داخلی */
  resolve() {
    const sb = this.st.singbox;
    const out = { sbBin: null, xrayBin: path.join(this.bundled, 'xray' + EXE), assetDir: this.bundled, mdBin: path.join(this.bundled, 'masterdnsvpn-client' + EXE), tags: {} };
    out.sdBin = path.join(this.bundled, 'stormdns-client' + EXE); out.cdBin = path.join(this.bundled, 'cottendns-client' + EXE);
    const sd = this.st.stormdns, cd = this.st.cottendns;
    if (sd && sd.exe && fs.existsSync(sd.exe)) { out.sdBin = sd.exe; out.tags.stormdns = sd.tag; }
    if (cd && cd.exe && fs.existsSync(cd.exe)) { out.cdBin = cd.exe; out.tags.cottendns = cd.tag; }
    const x = this.st.xray, m = this.st.masterdns;
    if (x && x.exe && fs.existsSync(x.exe)) { out.xrayBin = x.exe; out.assetDir = path.dirname(x.exe); out.tags.xray = x.tag; }
    if (m && m.exe && fs.existsSync(m.exe)) { out.mdBin = m.exe; out.tags.masterdns = m.tag; }
    const bundledSb = path.join(this.bundled, 'sing-box' + EXE);
    if (fs.existsSync(bundledSb)) out.sbBin = bundledSb;
    if (sb && sb.exe && fs.existsSync(sb.exe)) { out.sbBin = sb.exe; out.tags.singbox = sb.tag; }
    return out;
  }
  info() { const t = (k) => (this.st[k] ? this.st[k].tag : null); return { xray: t('xray'), masterdns: t('masterdns'), singbox: t('singbox'), stormdns: t('stormdns'), cottendns: t('cottendns') }; }
  reset(which) { delete this.st[which]; this._save(); }

  async _json(url) {
    assertGithub(url);
    let res;
    try { res = await this.fetch(url, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'IwanaVPN' }, signal: AbortSignal.timeout(20000) }); } catch { throw coded('github_unreachable'); }
    if (res.status === 403 || res.status === 429) throw coded('github_rate_limited');
    if (!res.ok) throw coded('github_unreachable');
    return res.json();
  }
  async _text(url) {
    assertGithub(url);
    const res = await this.fetch(url, { headers: { 'user-agent': 'IwanaVPN' }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw coded('checksum_unavailable');
    return (await res.text()).slice(0, 200000);
  }

  /** نسخهٔ آخر را بررسی می‌کند (بدون دانلود) */
  async latest(which) {
    const def = CORES[which];
    if (!def) throw coded('bad_core');
    const rel = await this._json(`https://api.github.com/repos/${def.repo}/releases/latest`);
    const asset = (rel.assets || []).find((a) => def.asset.test(a.name));
    if (!rel.tag_name || !asset) throw coded('asset_not_found');
    return { tag: String(rel.tag_name), asset, rel };
  }

  async update(which, { current = null, onProgress = null } = {}) {
    const def = CORES[which];
    const { tag, asset, rel } = await this.latest(which);
    const have = (this.st[which] && this.st[which].tag) || current;
    if (have && String(have).replace(/^v/, '') === tag.replace(/^v/, '')) return { status: 'up_to_date', tag };
    // SHA-256 تأییدشده
    let want = /^sha256:([0-9a-f]{64})$/i.exec(asset.digest || '');
    want = want ? want[1].toLowerCase() : null;
    if (!want) {
      const sib = (rel.assets || []).find((a) => a.name === asset.name + '.dgst') || (rel.assets || []).find((a) => /^(sha256sums?|checksums?)(\.txt)?$/i.test(a.name));
      if (sib) { try { want = parseDigest(await this._text(sib.browser_download_url), asset.name); } catch { /* ادامه */ } }
    }
    if (!want) throw coded('no_checksum');
    if (Number(asset.size) > MAX_ZIP) throw coded('too_large');
    assertGithub(asset.browser_download_url);
    fs.mkdirSync(this.dir, { recursive: true });
    const zip = path.join(this.dir, `dl-${which}-${Date.now()}.bin`);
    const dest = path.join(this.dir, `${which}-${tag.replace(/[^\w.-]/g, '_')}`);
    try {
      let res;
      try { res = await this.fetch(asset.browser_download_url, { headers: { 'user-agent': 'IwanaVPN' }, signal: AbortSignal.timeout(300000) }); } catch { throw coded('github_unreachable'); }
      if (!res.ok) throw coded('download_failed');
      if (res.url) assertGithub(res.url); // مقصد نهایی پس از ریدایرکت هم باید GitHub باشد
      const total = Number(res.headers && res.headers.get && res.headers.get('content-length')) || Number(asset.size) || 0;
      const buf = await readBody(res, MAX_ZIP, (got) => { if (onProgress) onProgress({ which, got, total, pct: total ? Math.min(99, Math.floor((got * 100) / total)) : null }); });
      if (onProgress) onProgress({ which, got: buf.length, total, pct: 100 });
      fs.writeFileSync(zip, buf);
      if ((await sha256File(zip)) !== want) throw coded('bad_checksum');
      fs.rmSync(dest, { recursive: true, force: true });
      fs.mkdirSync(dest, { recursive: true });
      let exe;
      if (/\.exe$/i.test(asset.name) || (PLAT === 'linux' && !/\.(zip|tar|gz|tgz)$/i.test(asset.name))) { exe = path.join(dest, asset.name); fs.copyFileSync(zip, exe); } // فایل اجرایی مستقیم
      else { await this.extract(zip, dest); exe = findFile(dest, def.exe); }
      if (!exe) throw coded('exe_not_found');
      if (def.geo) for (const g of ['geoip.dat', 'geosite.dat']) { if (!fs.existsSync(path.join(path.dirname(exe), g)) && fs.existsSync(path.join(this.bundled, g))) fs.copyFileSync(path.join(this.bundled, g), path.join(path.dirname(exe), g)); }
      if (PLAT !== 'win32') fs.chmodSync(exe, 0o755);
      if (!(await this.verifyExe(which, exe, path.dirname(exe)))) throw coded('verify_failed');
      const prev = this.st[which];
      this.st[which] = { tag, exe };
      this._save();
      if (prev && prev.exe && prev.exe !== exe) fs.rmSync(path.dirname(prev.exe), { recursive: true, force: true });
      return { status: 'updated', tag };
    } catch (e) {
      fs.rmSync(dest, { recursive: true, force: true });
      throw e;
    } finally { fs.rmSync(zip, { force: true }); }
  }
}

const APP_REPO = 'Iwanian/Iwana-VPN';
const verNum = (v) => { const m = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(String(v || '')); return m ? [Number(m[1]), Number(m[2]), Number(m[3] || 0)] : null; };
const isNewer = (a, b) => { const x = verNum(a), y = verNum(b); if (!x || !y) return false; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

/** آخرین ریلیز خود فیلترشکن (برنامه) در GitHub */
async function appLatest(mgr, current) {
  const rel = await mgr._json(`https://api.github.com/repos/${APP_REPO}/releases/latest`);
  if (!rel.tag_name) throw coded('asset_not_found');
  const assets = (rel.assets || []).filter((a) => /\.(exe|msi|zip|7z|asar|appimage|apk)$/i.test(a.name));
  const arch = '(universal|' + (process.arch === 'arm64' ? 'arm64' : process.arch === 'ia32' ? 'ia32|x86|win32|x64' : 'x64') + ')';
  if (PLAT === 'android') {
    const apks = (rel.assets || []).filter((a) => /\.apk$/i.test(a.name));
    const pickA = apks.find((a) => /android/i.test(a.name)) || apks[0] || null;
    return { tag: String(rel.tag_name), newer: isNewer(rel.tag_name, current), page: String(rel.html_url || '').startsWith(`https://github.com/${APP_REPO}/`) ? rel.html_url : `https://github.com/${APP_REPO}/releases/latest`, asset: pickA, rel };
  }
  if (PLAT === 'linux') {
    const ai = assets.filter((a) => /\.appimage$/i.test(a.name));
    const la = process.arch === 'arm64' ? /(arm64|aarch64)/i : /(x86_64|x64|amd64)/i;
    const pickL = ai.find((a) => la.test(a.name)) || ai[0] || null;
    return { tag: String(rel.tag_name), newer: isNewer(rel.tag_name, current), page: String(rel.html_url || '').startsWith(`https://github.com/${APP_REPO}/`) ? rel.html_url : `https://github.com/${APP_REPO}/releases/latest`, asset: pickL, rel };
  }
  const mine = assets.find((a) => new RegExp(arch, 'i').test(a.name) && /\.exe$/i.test(a.name));
  const pick = mine || assets.find((a) => /win/i.test(a.name) && /\.(exe|msi)$/i.test(a.name)) || assets.find((a) => /win/i.test(a.name)) || assets[0] || null;
  return { tag: String(rel.tag_name), newer: isNewer(rel.tag_name, current), page: String(rel.html_url || '').startsWith(`https://github.com/${APP_REPO}/`) ? rel.html_url : `https://github.com/${APP_REPO}/releases/latest`, asset: pick, rel };
}

/** دانلود فایل نصب/بستهٔ نسخهٔ جدید به پوشهٔ Downloads (SHA-256 در صورت وجود بررسی می‌شود). اجرا نمی‌شود؛ کاربر خودش باز می‌کند. */
async function appDownload(mgr, info, dir) {
  const asset = info.asset;
  if (!asset) throw coded('asset_not_found');
  assertGithub(asset.browser_download_url);
  if (!/^[\w.() -]{1,120}$/.test(asset.name) || asset.name.includes('..')) throw coded('bad_name');
  if (Number(asset.size) > 400 * 1024 * 1024) throw coded('too_large');
  let want = /^sha256:([0-9a-f]{64})$/i.exec(asset.digest || '');
  want = want ? want[1].toLowerCase() : null;
  if (!want) {
    const sib = (info.rel.assets || []).find((a) => a.name === asset.name + '.sha256' || a.name === asset.name + '.dgst') || (info.rel.assets || []).find((a) => /^(sha256sums?|checksums?)(\.txt)?$/i.test(a.name));
    if (sib) { try { want = parseDigest(await mgr._text(sib.browser_download_url), asset.name); } catch { /* بدون checksum */ } }
  }
  let res;
  try { res = await mgr.fetch(asset.browser_download_url, { headers: { 'user-agent': 'IwanaVPN' }, signal: AbortSignal.timeout(600000) }); } catch { throw coded('github_unreachable'); }
  if (!res.ok) throw coded('download_failed');
  if (res.url) assertGithub(res.url);
  const buf = Buffer.from(await res.arrayBuffer());
  if (want && crypto.createHash('sha256').update(buf).digest('hex') !== want) throw coded('bad_checksum');
  fs.mkdirSync(dir, { recursive: true });
  const ext = path.extname(asset.name), base = path.basename(asset.name, ext);
  let dest = path.join(dir, asset.name);
  for (let i = 1; fs.existsSync(dest); i++) dest = path.join(dir, `${base} (${i})${ext}`);
  fs.writeFileSync(dest, buf);
  if (PLAT === 'linux' && /\.appimage$/i.test(dest)) { try { fs.chmodSync(dest, 0o755); } catch { /* */ } }
  return { path: dest, verified: !!want };
}

/** بدنهٔ پاسخ را تکه‌تکه می‌خواند تا درصد پیشرفت گزارش شود */
async function readBody(res, max, cb) {
  if (!res.body || !res.body.getReader) { const b = Buffer.from(await res.arrayBuffer()); if (b.length > max) throw coded('too_large'); return b; }
  const rd = res.body.getReader(); const parts = []; let got = 0, last = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(Buffer.from(value)); got += value.length;
    if (got > max) { try { await rd.cancel(); } catch { /* */ } throw coded('too_large'); }
    const now = Date.now(); if (cb && now - last > 150) { last = now; cb(got); }
  }
  return Buffer.concat(parts);
}
function findFile(dir, re, depth = 0) {
  if (depth > 3) return null;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isFile() && re.test(e.name)) return p;
  }
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) { const r = findFile(path.join(dir, e.name), re, depth + 1); if (r) return r; }
  return null;
}
async function defaultExtract(zip, dest) {
  const r = process.platform === 'win32'
    ? await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${dest.replace(/'/g, "''")}' -Force`], 120000)
    : await run('unzip', ['-o', '-q', zip, '-d', dest], 120000);
  if (!r.ok) throw coded('extract_failed');
}
async function defaultVerify(which, exe, dir) {
  if (which === 'xray') {
    const r = await new Promise((resolve) => execFile(exe, ['version'], { timeout: 6000, windowsHide: true, env: { ...process.env, XRAY_LOCATION_ASSET: dir } }, (e, out) => resolve(!e && /Xray/i.test(String(out)))));
    return r;
  }
  if (which === 'singbox') return new Promise((resolve) => execFile(exe, ['version'], { timeout: 8000, windowsHide: true }, (e, out) => resolve(!e && /sing-box/i.test(String(out)))));
  return fs.statSync(exe).size > 100000; // کلاینت MasterDnsVPN: فقط وجود فایل اجرایی منطقی
}

module.exports = { appLatest, appDownload, isNewer, APP_REPO, CoreManager, CORES, parseDigest, assertGithub };
