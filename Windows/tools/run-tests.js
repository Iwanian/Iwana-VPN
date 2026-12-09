'use strict';
// تست‌های مستقل را اجرا می‌کند. account.test.js به مخزن iwana-api و android-shim.test.js به پوشهٔ android نیاز دارند و اینجا نیستند.
const fs = require('node:fs'); const path = require('node:path'); const { spawnSync } = require('node:child_process');
const skip = new Set(['account.test.js', 'android-shim.test.js']);
const dir = path.join(__dirname, '..', 'tests');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.test.js') && !skip.has(f)).map((f) => path.join(dir, f));
process.exit(spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' }).status || 0);
