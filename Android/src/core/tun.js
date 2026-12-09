'use strict';
// تونل کل سیستم در ویندوز (نیاز به دسترسی ادمین): آداپتر Wintun که Xray می‌سازد را آدرس‌دهی می‌کنیم،
// مسیر پیش‌فرض را به آن می‌دهیم و برای خودِ سرور مسیر مستقیم می‌گذاریم تا حلقه نشود.
// مسیرها به آداپتر وصل‌اند؛ با بسته‌شدن Xray آداپتر و مسیرهایش خودکار حذف می‌شوند.

const dns = require('node:dns').promises;
const { execFile } = require('node:child_process');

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
let gwCache = null;
async function defaultGw() {
  if (gwCache && Date.now() - gwCache.t < 45000) return gwCache.v;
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
  await ps(`
Remove-NetRoute -DestinationPrefix 0.0.0.0/1 -NextHop ${GW} -Confirm:$false -ErrorAction SilentlyContinue
Remove-NetRoute -DestinationPrefix 128.0.0.0/1 -NextHop ${GW} -Confirm:$false -ErrorAction SilentlyContinue
Get-NetRoute -NextHop ${GW} -ErrorAction SilentlyContinue | Remove-NetRoute -Confirm:$false -ErrorAction SilentlyContinue
`).catch(() => {});
}

/** پردازه‌های هسته‌ای که از اجرای قبلی جا مانده‌اند (داخل پوشه‌های خودمان) آداپتر و مسیرها را نگه می‌دارند و اینترنت را قطع می‌کنند */
async function killStale(dirs) {
  if (process.platform !== 'win32') return;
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
  await ps("Get-NetFirewallRule -DisplayName 'IwanaKill*' -ErrorAction SilentlyContinue | Remove-NetFirewallRule", 20000).catch(() => {});
}

/** پیش‌گرم‌کردن (هم‌زمان با تست کانفیگ‌ها): نقش مدیر و دروازهٔ پیش‌فرض را از قبل می‌گیرد تا هنگام اتصال PowerShell دوباره منتظر نماند */
async function warm() {
  if (process.platform !== 'win32') return;
  await Promise.all([isAdmin().catch(() => {}), defaultGw().catch(() => {})]);
}

module.exports = { warm, canElevate, killStale, killSwitchOn, killSwitchOff, isAdmin, setup, cleanup, bypassOnly, physicalInterface };
