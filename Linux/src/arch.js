'use strict';
// One installer for every Windows architecture: the app itself is a 32-bit Electron (runs on x86, x64 and ARM64 through
// emulation) and the cores (Xray, DNS cores, wintun) are shipped per architecture and picked here from the REAL OS architecture.
const fs = require('node:fs');
const path = require('node:path');

function osArch() {
  const a = String(process.env.PROCESSOR_ARCHITEW6432 || process.env.PROCESSOR_ARCHITECTURE || process.arch).toLowerCase();
  if (/arm64/.test(a)) return 'arm64';
  if (/amd64|x64|x86_64/.test(a)) return 'x64';
  return 'ia32';
}
const CHAIN = { arm64: ['arm64', 'ia32'], x64: ['x64', 'ia32'], ia32: ['ia32'] };

/** پوشهٔ هسته‌های مناسب این ویندوز: bin-<معماری> کنار برنامه (نصب‌شده)، یا bin/win* هنگام توسعه */
function pickBinDir(isPackaged, resourcesPath, devRoot) {
  const arch = osArch();
  const cands = [];
  for (const a of CHAIN[arch]) {
    if (isPackaged) cands.push(path.join(resourcesPath, 'bin-' + a));
    else cands.push(path.join(devRoot, 'bin', a === 'x64' ? 'win' : 'win-' + a));
  }
  if (isPackaged) cands.push(resourcesPath);
  return cands.find((d) => fs.existsSync(path.join(d, 'xray.exe'))) || cands[0];
}
module.exports = { osArch, pickBinDir };
