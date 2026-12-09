'use strict';
// تنظیم پروکسی سیستم ویندوز (HKCU، بدون نیاز به ادمین) با ذخیرهٔ وضعیت قبلی برای بازگردانی.
// روی لینوکس: gsettings (گنوم و مشتقات) و kwriteconfig (KDE). روی بقیه کاری نمی‌کند.

const { execFile } = require('node:child_process');

const KEY = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings";
const OVERRIDE = '<local>;localhost;127.*;10.*;172.16.*;172.17.*;172.18.*;172.19.*;172.2*;172.30.*;172.31.*;192.168.*';

const NOTIFY = `
try {
$sig='[DllImport("wininet.dll")] public static extern bool InternetSetOption(IntPtr h,int o,IntPtr b,int l);'
$t=Add-Type -MemberDefinition $sig -Name W -Namespace I -PassThru
$t::InternetSetOption([IntPtr]::Zero,39,[IntPtr]::Zero,0) | Out-Null
$t::InternetSetOption([IntPtr]::Zero,37,[IntPtr]::Zero,0) | Out-Null
} catch {}
`;

function runPs(script) {
  return new Promise((resolve, reject) => {
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { windowsHide: true, timeout: 15000 },
      (err, stdout) => (err ? reject(err) : resolve(String(stdout).trim()))
    );
  });
}

// ───────── لینوکس: GNOME/Cinnamon/MATE/Budgie (gsettings) و KDE (kwriteconfig) ─────────
function sh(file, args, timeout = 5000) {
  return new Promise((resolve) => execFile(file, args, { timeout }, (e, out) => resolve(e ? null : String(out).trim())));
}
const GS = 'org.gnome.system.proxy';
async function linuxEnable(httpPort, socksPort) {
  const prev = {};
  let did = false;
  if ((await sh('gsettings', ['get', GS, 'mode'])) != null) {
    prev.gnome = {
      mode: await sh('gsettings', ['get', GS, 'mode']),
      http: await sh('gsettings', ['get', GS + '.http', 'host']), httpPort: await sh('gsettings', ['get', GS + '.http', 'port']),
      https: await sh('gsettings', ['get', GS + '.https', 'host']), httpsPort: await sh('gsettings', ['get', GS + '.https', 'port']),
      socks: await sh('gsettings', ['get', GS + '.socks', 'host']), socksPort: await sh('gsettings', ['get', GS + '.socks', 'port']),
    };
    const set = (k, key, v) => sh('gsettings', ['set', k, key, String(v)]);
    await set(GS + '.http', 'host', "'127.0.0.1'"); await set(GS + '.http', 'port', httpPort);
    await set(GS + '.https', 'host', "'127.0.0.1'"); await set(GS + '.https', 'port', httpPort);
    await set(GS + '.socks', 'host', "'127.0.0.1'"); await set(GS + '.socks', 'port', socksPort || httpPort);
    await set(GS, 'mode', "'manual'");
    did = (await sh('gsettings', ['get', GS, 'mode'])) === "'manual'";
  }
  const kw = (await sh('which', ['kwriteconfig6'])) ? 'kwriteconfig6' : (await sh('which', ['kwriteconfig5'])) ? 'kwriteconfig5' : null;
  if (kw) {
    const rd = (await sh('which', ['kreadconfig6'])) ? 'kreadconfig6' : 'kreadconfig5';
    prev.kde = { kw, type: await sh(rd, ['--file', 'kioslaverc', '--group', 'Proxy Settings', '--key', 'ProxyType']) };
    const w = (k, v) => sh(kw, ['--file', 'kioslaverc', '--group', 'Proxy Settings', '--key', k, String(v)]);
    await w('httpProxy', `http://127.0.0.1:${httpPort}`); await w('httpsProxy', `http://127.0.0.1:${httpPort}`);
    await w('socksProxy', `socks://127.0.0.1:${socksPort || httpPort}`); await w('ProxyType', 1);
    await sh('dbus-send', ['--session', '--type=signal', '/KIO/Scheduler', 'org.kde.KIO.Scheduler.reparseSlaveConfiguration', 'string:']);
    did = true;
  }
  return did ? { prev } : { prev: null, noop: true };
}
async function linuxDisable(prev) {
  if (!prev) return;
  if (prev.gnome) {
    const g = prev.gnome;
    const set = (k, key, v) => (v == null ? null : sh('gsettings', ['set', k, key, v]));
    await set(GS + '.http', 'host', g.http); await set(GS + '.http', 'port', g.httpPort);
    await set(GS + '.https', 'host', g.https); await set(GS + '.https', 'port', g.httpsPort);
    await set(GS + '.socks', 'host', g.socks); await set(GS + '.socks', 'port', g.socksPort);
    await sh('gsettings', ['set', GS, 'mode', g.mode && g.mode !== "'manual'" ? g.mode : "'none'"]);
  }
  if (prev.kde) {
    await sh(prev.kde.kw, ['--file', 'kioslaverc', '--group', 'Proxy Settings', '--key', 'ProxyType', String(prev.kde.type || 0)]);
    await sh('dbus-send', ['--session', '--type=signal', '/KIO/Scheduler', 'org.kde.KIO.Scheduler.reparseSlaveConfiguration', 'string:']);
  }
}

async function enable(httpPort, socksPort) {
  if (process.platform === 'linux') return linuxEnable(httpPort, socksPort);
  if (process.platform !== 'win32') return { prev: null, noop: true };
  const srv = `http=127.0.0.1:${httpPort};https=127.0.0.1:${httpPort}`;
  const out = await runPs(`
$ErrorActionPreference='Stop'
$k='${KEY}'
$cur=Get-ItemProperty $k
$prev=@{enable=$cur.ProxyEnable;server=$cur.ProxyServer;override=$cur.ProxyOverride;pac=$cur.AutoConfigURL} | ConvertTo-Json -Compress
Set-ItemProperty $k -Name ProxyServer -Value '${srv}'
Set-ItemProperty $k -Name ProxyOverride -Value '${OVERRIDE}'
Set-ItemProperty $k -Name ProxyEnable -Value 1 -Type DWord
Remove-ItemProperty $k -Name AutoConfigURL -ErrorAction SilentlyContinue
${NOTIFY}
$chk=Get-ItemProperty $k
if ($chk.ProxyEnable -ne 1 -or $chk.ProxyServer -ne '${srv}') { throw 'proxy_not_applied' }
$prev
`);
  let prev = null;
  try {
    prev = JSON.parse(out.split(/\r?\n/).pop());
  } catch {
    prev = { enable: 0, server: null, override: null, pac: null };
  }
  return { prev };
}

async function disable(prev) {
  if (process.platform === 'linux') return linuxDisable(prev);
  if (process.platform !== 'win32') return;
  const p = prev || { enable: 0, server: null, override: null };
  const setOrRemove = (name, val) =>
    val == null
      ? `Remove-ItemProperty $k -Name ${name} -ErrorAction SilentlyContinue`
      : `Set-ItemProperty $k -Name ${name} -Value '${String(val).replace(/'/g, "''")}'`;
  await runPs(`
$k='${KEY}'
Set-ItemProperty $k -Name ProxyEnable -Value ${p.enable ? 1 : 0} -Type DWord
${setOrRemove('ProxyServer', p.server)}
${setOrRemove('ProxyOverride', p.override)}
${setOrRemove('AutoConfigURL', p.pac)}
${NOTIFY}
`);
}

module.exports = { enable, disable };
