'use strict';
// Iwana VPN is a 32-bit (ia32) Electron app so ONE installer runs on 32-bit, 64-bit and ARM64 Windows.
// On 64-bit Windows a 32-bit process is redirected to SysWOW64 (32-bit tools). The tunnel code needs the
// real 64-bit tools (PowerShell NetTCPIP cmdlets, netsh, route, fltmc), reachable through "Sysnative".
const path = require('node:path');
const cp = require('node:child_process');

const win = process.platform === 'win32';
const root = process.env.windir || process.env.SystemRoot || 'C:\\Windows';
const underWow64 = win && !!process.env.PROCESSOR_ARCHITEW6432; // 32-bit process on 64-bit Windows
const native = path.join(root, underWow64 ? 'Sysnative' : 'System32');
const TOOLS = new Set(['netsh.exe', 'route.exe', 'fltmc.exe', 'tasklist.exe', 'taskkill.exe', 'taskkill', 'reg.exe', 'ipconfig.exe', 'schtasks.exe', 'sc.exe']);

function resolve(name) {
  if (!win || typeof name !== 'string') return name;
  const low = name.toLowerCase();
  if (low === 'powershell.exe' || low === 'powershell') return path.join(native, 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  if (TOOLS.has(low)) return path.join(native, low.endsWith('.exe') ? low : low + '.exe');
  return name;
}
const execFile = (file, args, opts, cb) => cp.execFile(resolve(file), args, opts, cb);
const spawn = (file, args, opts) => cp.spawn(resolve(file), args, opts);
module.exports = { resolve, execFile, spawn, native, underWow64 };
