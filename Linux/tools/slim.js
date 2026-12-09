'use strict';
// پس از بسته‌بندی: زبان‌های اضافهٔ Chromium (فقط en-US و fa می‌ماند) و فایل‌های بی‌مصرف Electron پاک می‌شوند
const fs = require('node:fs');
const path = require('node:path');
const root = process.argv[2] || 'dist/IwanaVPN-win32-x64';
let n = 0, bytes = 0;
const rm = (p) => { try { const s = fs.statSync(p); fs.rmSync(p, { recursive: true, force: true }); n++; bytes += s.size; } catch { /* نبود */ } };
const dir = path.join(root, 'locales');
if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (!/^(en-US|fa)\.pak$/.test(f)) rm(path.join(dir, f));
// رندر نرم‌افزاری Vulkan/SwiftShader و مجوزهای HTML (برنامه WebGL/Vulkan لازم ندارد)
for (const f of ['vk_swiftshader.dll', 'vk_swiftshader_icd.json', 'vulkan-1.dll', 'LICENSES.chromium.html']) rm(path.join(root, f));
console.log(`slim: ${n} فایل پاک شد (~${(bytes / 1048576).toFixed(0)}MB)`);
