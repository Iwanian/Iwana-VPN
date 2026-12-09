'use strict';
// تونل کل سیستم در ویندوز (نیاز به دسترسی ادمین): آداپتر Wintun که Xray می‌سازد را آدرس‌دهی می‌کنیم،
// مسیر پیش‌فرض را به آن می‌دهیم و برای خودِ سرور مسیر مستقیم می‌گذاریم تا حلقه نشود.
// مسیرها به آداپتر وصل‌اند؛ با بسته‌شدن Xray آداپتر و مسیرهایش خودکار حذف می‌شوند.

const dns = require('node:dns').promises;
const { execFile } = require('../syspath');

const NAME = 'IwanaTun';
const GW = '10.77.0.1';
const IP = '10.77.0.2';

/** خروجی خطای PowerShell گاهی CLIXML است؛ فقط متن خطا را برمی‌داریم */
function cleanErr(s) {
  s = String(s);
  const m = [...s.matchAll(/<S S="Error">([\s\S]*?)<\/S>/g)].map((x) => x[1]).join(' ');
  const t = (m || s.replace(/<[^>]+>/g, ' ')).replace(/_x000D_|_x000A_|#< CLIXML/g, ' ').replace(/\s+/g, ' ').trim();
  return t.slice(0, 300) || 'unknown';
}

function ps(script, timeout = 20000) {
  return new Promise((resolve, reject) => {
    const enc = Buffer.from(script, 'utf16le').toString('base64');
    script = "$ProgressPreference='SilentlyContinue'\n" + script;
    const enc2 = Buffer.from(script, 'utf16le').toString('base64');
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc2], { windowsHide: true, timeout }, (e, out, err) =>
      e ? reject(Object.assign(new Error(cleanErr(err || e.message)), { code: 'tun_setup_failed' })) : resolve(String(out).trim())
    );
  });
}


// ───────── لینوکس: ip route با پوستهٔ root (linuxroot.js)؛ تونل را خود Xray می‌سازد ─────────
const isLinux = process.platform === 'linux';
const lroot = () => require('./linuxroot');
function sh(file, args) { return new Promise((resolve) => execFile(file, args, { timeout: 6000 }, (e, out) => resolve(e ? null : String(out)))); }
async function linuxGw() {
  const out = await sh('ip', ['-4', 'route', 'show', 'default']);
  const m = out && /default via (\d+\.\d+\.\d+\.\d+) dev (\S+)/.exec(out);
  if (!m) throw new Error('no default route');
  return { nextHop: m[1], dev: m[2] };
}
async function linuxBypass(ips, gw) {
  for (const ip of ips) await lroot().helper().cmd(`route ${ip} ${gw.nextHop} ${gw.dev}`);
}
/** آیا در این سیستم می‌شود دسترسی root گرفت (pkexec و ip نصب باشند) */
async function canElevate() { return isLinux && (await lroot().RootHelper.available()); }

let adminCache = null;
async function isAdmin() {
  if (isLinux) return canElevate();
  if (process.platform !== 'win32') return false;
  if (adminCache !== null) return adminCache;
  const fl = await new Promise((resolve) => execFile('fltmc.exe', [], { windowsHide: true, timeout: 4000 }, (e) => resolve(e ? (e.code === 'ENOENT' ? 'na' : false) : true)));
  if (fl !== 'na') return (adminCache = fl); // fltmc فقط برای ادمین موفق می‌شود (چند ده میلی‌ثانیه؛ PowerShell چند ثانیه)
  try {
    return (adminCache = (await ps("([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)", 8000)) === 'True');
  } catch {
    return false;
  }
}

async function resolveV4(host) {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return [host];
  try {
    return (await dns.resolve4(host)).slice(0, 8);
  } catch {
    return [];
  }
}

function run(file, args) {
  return new Promise((resolve) => execFile(file, args, { windowsHide: true, timeout: 8000 }, (e) => resolve(!e)));
}
async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function nsh(args, timeout = 8000) { return new Promise((resolve) => execFile('netsh.exe', args, { windowsHide: true, timeout }, (e, out) => resolve({ ok: !e, out: String(out || '') }))); }
async function ifIndexByName(name) {
  const r = await nsh(['interface', 'ipv4', 'show', 'interfaces'], 6000);
  for (const l of r.out.split(/\r?\n/)) { const m = l.match(/^\s*(\d+)\s+(.*)$/); if (m && m[2].trim().endsWith(' ' + name) || (m && m[2].trim() === name)) return Number(m[1]); }
  return 0;
}
async function retry(fn, n = 10, gap = 300) { for (let k = 0; k < n; k++) { if (await fn()) return true; await sleep(gap); } return false; }
/** تونل با netsh و route.exe (چند ده میلی‌ثانیه)؛ PowerShell فقط پشتیبان است */
async function fastSetup(name) {
  let ix = 0; const t0 = Date.now();
  while (!ix && Date.now() - t0 < 30000) { ix = await ifIndexByName(name); if (!ix) await sleep(150); }
  if (!ix) throw new Error('adapter missing');
  if (!(await retry(async () => (await nsh(['interface', 'ipv4', 'set', 'address', `name=${ix}`, 'source=static', `address=${IP}`, 'mask=255.255.255.0'])).ok))) throw new Error('address failed');
  const routes = ['0.0.0.0', '128.0.0.0'].map((net) => retry(() => run('route.exe', ['ADD', net, 'MASK', '128.0.0.0', GW, 'METRIC', '1', 'IF', String(ix)]), 8, 300));
  const side = (async () => {
    await nsh(['interface', 'ipv4', 'set', 'interface', `interface=${ix}`, 'metric=1']);
    await nsh(['interface', 'ipv4', 'set', 'dnsservers', `name=${ix}`, 'source=static', 'address=1.1.1.1', 'validate=no']);
    await nsh(['interface', 'ipv4', 'add', 'dnsservers', `name=${ix}`, 'address=8.8.8.8', 'index=2', 'validate=no']);
  })();
  const [r1, r2] = await Promise.all([...routes, side]);
  if (!r1 || !r2) throw new Error('route failed');
}
let gwCache = null;
function parseRoutePrint(out) {
  let best = null;
  for (const l of String(out).split(/\r?\n/)) {
    const m = l.match(/^\s*0\.0\.0\.0\s+0\.0\.0\.0\s+(\d+\.\d+\.\d+\.\d+)\s+(\d+\.\d+\.\d+\.\d+)\s+(\d+)/);
    if (!m || m[1] === GW || m[2] === IP) continue;
    if (!best || Number(m[3]) < best.metric) best = { nextHop: m[1], ifIp: m[2], metric: Number(m[3]) };
  }
  return best;
}
async function fastGw() {
  const out = await new Promise((resolve) => execFile('route.exe', ['print', '-4', '0.0.0.0'], { windowsHide: true, timeout: 6000 }, (e, o) => resolve(e ? '' : String(o))));
  const b = parseRoutePrint(out); if (!b) return null;
  let alias = null;
  for (const [nm, list] of Object.entries(require('node:os').networkInterfaces())) if ((list || []).some((a) => a.address === b.ifIp)) { alias = nm; break; }
  if (!alias) return null;
  const ix = await ifIndexByName(alias); if (!ix) return null;
  return { nextHop: b.nextHop, ifIndex: String(ix), alias };
}
async function defaultGw() {
  if (gwCache && Date.now() - gwCache.t < 45000) return gwCache.v;
  if (process.platform === 'win32') { try { const g = await fastGw(); if (g) { gwCache = { t: Date.now(), v: g }; return g; } } catch { /* PowerShell */ } }
  const out = await ps(`
$ErrorActionPreference='Stop'
$def = Get-NetRoute -DestinationPrefix 0.0.0.0/0 | Where-Object { $_.InterfaceAlias -notlike 'IwanaTun*' -and $_.NextHop -ne '${GW}' } | Sort-Object RouteMetric | Select-Object -First 1
if(-not $def){ throw 'no default route' }
"$($def.NextHop)|$($def.InterfaceIndex)|$($def.InterfaceAlias)"
`, 15000);
  const [nextHop, ifIndex, alias] = out.split(/\r?\n/).pop().split('|');
  gwCache = { t: Date.now(), v: { nextHop, ifIndex, alias } };
  return gwCache.v;
}
/** مسیر مستقیم /32 برای IPها با route.exe (سریع؛ بسیار سریع‌تر از New-NetRoute برای ده‌ها آی‌پی) */
async function addBypass(ips, gw) {
  await pool(ips, 8, (ip) => run('route.exe', ['ADD', ip, 'MASK', '255.255.255.255', gw.nextHop, 'METRIC', '1', 'IF', String(gw.ifIndex)]));
}

/** نام آداپتر شبکهٔ واقعی (برای اتصال خروجی direct به آن در حالت تونل انتخابی) */
async function physicalInterface() {
  if (isLinux) { try { return (await linuxGw()).dev; } catch { return null; } }
  try { return (await defaultGw()).alias; } catch { return null; }
}

/** باید پس از شروع Xray صدا زده شود. خروجی: {bypass:[ip...], gateway} برای پاک‌سازی. */
async function setup(serverHost, name = NAME) {
  // یک میزبان یا فهرستی از آن‌ها
  const hosts = (Array.isArray(serverHost) ? serverHost : [serverHost]).filter(Boolean);
  const ips = [...new Set((await Promise.all(hosts.map((h) => resolveV4(String(h).replace(/:\d+$/, ''))))).flat())];
  if (isLinux) {
    const g = await linuxGw();
    await linuxBypass(ips, g);
    await lroot().helper().cmd(`tunup ${name}`, 20000);
    return { bypass: ips, gateway: g.nextHop };
  }
  const gw = await defaultGw();
  // مسیر مستقیمِ سرور پیش از مسیرهای تونل: بررسی اتصال می‌تواند هم‌زمان با ساخت تونل انجام شود و خود Xray هیچ‌وقت داخل تونل نمی‌افتد
  await addBypass(ips, gw);
  if (process.platform === 'win32') { try { await fastSetup(name); return { bypass: ips, gateway: gw.nextHop, fast: true }; } catch { /* برگشت به PowerShell */ } }
  try {
  await ps(`
$ErrorActionPreference='Stop'
$ad=$null; $ix=$null
for($i=0;$i -lt 120 -and -not $ix;$i++){
  $ad=Get-NetAdapter -IncludeHidden -ErrorAction SilentlyContinue | Where-Object { $_.Name -eq '${name}' } | Select-Object -First 1
  if($ad){
    $c=Get-NetIPInterface -InterfaceIndex $ad.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue
    if($c){ $ix=$ad.ifIndex }
  }
  if(-not $ix){Start-Sleep -Milliseconds 250}
}
if(-not $ix){ throw ('adapter missing; adapters: ' + ((Get-NetAdapter -IncludeHidden -ErrorAction SilentlyContinue | ForEach-Object { $_.Name + '/' + $_.InterfaceDescription }) -join ', ')) }
function Try3($sb){ for($k=0;$k -lt 8;$k++){ try { & $sb; return } catch { Start-Sleep -Milliseconds 400 } } & $sb }
Try3 { New-NetIPAddress -InterfaceIndex $ix -IPAddress ${IP} -PrefixLength 24 -ErrorAction Stop | Out-Null }
Set-NetIPInterface -InterfaceIndex $ix -InterfaceMetric 1 -ErrorAction SilentlyContinue
Set-DnsClientServerAddress -InterfaceIndex $ix -ServerAddresses ('1.1.1.1','8.8.8.8') -ErrorAction SilentlyContinue
Try3 { New-NetRoute -DestinationPrefix 0.0.0.0/1 -InterfaceIndex $ix -NextHop ${GW} -RouteMetric 1 -PolicyStore ActiveStore -ErrorAction Stop | Out-Null }
Try3 { New-NetRoute -DestinationPrefix 128.0.0.0/1 -InterfaceIndex $ix -NextHop ${GW} -RouteMetric 1 -PolicyStore ActiveStore -ErrorAction Stop | Out-Null }
`, 50000);
  } catch (e) { await cleanup({ bypass: ips }).catch(() => {}); throw e; }
  return { bypass: ips, gateway: gw.nextHop };
}

/** فقط مسیر مستقیم برای میزبان‌ها (قبل از تونل). خروجی همان قالب state برای cleanup. */
async function bypassOnly(hosts) {
  const ips = [...new Set((await Promise.all(hosts.map((h) => resolveV4(String(h).replace(/:\d+$/, ''))))).flat())];
  if (isLinux) { await linuxBypass(ips, await linuxGw()); return { bypass: ips }; }
  await addBypass(ips, await defaultGw());
  return { bypass: ips };
}

/** حذف مسیرهای عبوریِ سرور (مسیرهای آداپتر خودکار پاک می‌شوند). بی‌خطر و چندبارمصرف. */
async function cleanup(state) {
  if (isLinux) {
    const h = lroot().helper();
    if (!h.alive()) return; // پوسته نیست ⇒ چیزی هم نمانده (با بسته‌شدنش خودش پاک می‌کند)
    for (const ip of (state && state.bypass) || []) await h.cmd(`unroute ${ip}`, 5000).catch(() => {});
    await h.cmd('tundown', 5000).catch(() => {});
    return;
  }
  if (process.platform !== 'win32') return;
  const ips = (state && state.bypass) || [];
  await pool(ips, 8, (ip) => run('route.exe', ['DELETE', ip, 'MASK', '255.255.255.255']));
  if (state && state.fast) { await Promise.all(['0.0.0.0', '128.0.0.0'].map((n) => run('route.exe', ['DELETE', n, 'MASK', '128.0.0.0', GW]))); return; } // مسیرهای آداپتر با بسته‌شدن آن هم پاک می‌شوند؛ PowerShell لازم نیست
  await ps(`
Remove-NetRoute -DestinationPrefix 0.0.0.0/1 -NextHop ${GW} -Confirm:$false -ErrorAction SilentlyContinue
Remove-NetRoute -DestinationPrefix 128.0.0.0/1 -NextHop ${GW} -Confirm:$false -ErrorAction SilentlyContinue
Get-NetRoute -NextHop ${GW} -ErrorAction SilentlyContinue | Remove-NetRoute -Confirm:$false -ErrorAction SilentlyContinue
`).catch(() => {});
}

/** پردازه‌های هسته‌ای که از اجرای قبلی جا مانده‌اند (داخل پوشه‌های خودمان) آداپتر و مسیرها را نگه می‌دارند و اینترنت را قطع می‌کنند */
const CORE_EXES = ['xray.exe', 'xray-legacy.exe', 'masterdnsvpn-client.exe', 'cottendns-client.exe', 'stormdns-client.exe', 'soar-client.exe', 'sing-box.exe'];
/** آیا یکی از هسته‌های ما در حال اجراست؟ (tasklist: چند ده میلی‌ثانیه؛ بدون PowerShell) */
function anyCoreRunning() {
  return new Promise((resolve) => execFile('tasklist.exe', ['/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 6000, maxBuffer: 8 * 1024 * 1024 }, (e, out) => {
    if (e) return resolve(true); // نامطمئن: پاک‌سازی کامل
    const txt = String(out).toLowerCase();
    resolve(CORE_EXES.some((n) => txt.includes('"' + n + '"')));
  }));
}
async function killStale(dirs) {
  if (process.platform !== 'win32') return;
  if (!(await anyCoreRunning())) return; // چیزی برای بستن نیست؛ PowerShell لازم نیست
  const list = dirs.filter(Boolean).map((d) => "'" + String(d).replace(/'/g, "''").replace(/[\\/]+$/, '') + "\\'").join(',');
  if (!list) return;
  await ps(`
$dirs=@(${list})
Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $p=$_.ExecutablePath; $p -and ($dirs | Where-Object { $p.StartsWith($_, [StringComparison]::OrdinalIgnoreCase) }) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 700
`, 20000).catch(() => {});
}

/** کلیدقطع‌کن (Kill Switch): همهٔ ترافیک خروجی بسته می‌شود مگر از آداپتر تونل، برنامه‌های خودمان و شبکهٔ محلی */
async function killSwitchOn(exes, name = NAME) {
  if (process.platform !== 'win32') return;
  const list = exes.filter(Boolean).map((e) => "'" + String(e).replace(/'/g, "''") + "'").join(',');
  await ps(`
$ErrorActionPreference='Stop'
Get-NetFirewallRule -DisplayName 'IwanaKill*' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName 'IwanaKill-Block' -Direction Outbound -Action Block -RemoteAddress Any -Profile Any | Out-Null
New-NetFirewallRule -DisplayName 'IwanaKill-Allow-Tun' -Direction Outbound -Action Allow -InterfaceAlias '${name}' -Profile Any | Out-Null
New-NetFirewallRule -DisplayName 'IwanaKill-Allow-LAN' -Direction Outbound -Action Allow -RemoteAddress LocalSubnet -Profile Any | Out-Null
$i=0
foreach($e in @(${list})){ $i++; New-NetFirewallRule -DisplayName ('IwanaKill-Allow-'+$i) -Direction Outbound -Action Allow -Program $e -Profile Any | Out-Null }
`, 30000);
}
async function killSwitchOff() {
  if (process.platform !== 'win32') return;
  // قانونی از کلید-قطع جا نمانده؟ (netsh چند ده میلی‌ثانیه؛ اگر نبود PowerShell اجرا نمی‌شود)
  const has = await new Promise((resolve) => execFile('netsh.exe', ['advfirewall', 'firewall', 'show', 'rule', 'name=IwanaKill-Block'], { windowsHide: true, timeout: 6000 }, (e) => resolve(!e)));
  if (!has) return;
  await ps("Get-NetFirewallRule -DisplayName 'IwanaKill*' -ErrorAction SilentlyContinue | Remove-NetFirewallRule", 20000).catch(() => {});
}

/** پیش‌گرم‌کردن (هم‌زمان با تست کانفیگ‌ها): نقش مدیر و دروازهٔ پیش‌فرض را از قبل می‌گیرد تا هنگام اتصال PowerShell دوباره منتظر نماند */
async function warm() {
  if (process.platform !== 'win32') return;
  await Promise.all([isAdmin().catch(() => {}), defaultGw().catch(() => {})]);
}

module.exports = { parseRoutePrint, warm, canElevate, killStale, killSwitchOn, killSwitchOff, isAdmin, setup, cleanup, bypassOnly, physicalInterface };
