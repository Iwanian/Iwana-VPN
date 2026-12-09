// باندل موتور اندروید برای WebView:  cd android/js && npm i && npm run build
const esbuild = require('esbuild');
const path = require('node:path');
const fs = require('node:fs');
const out = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'www');
const sh = (f) => path.join(__dirname, 'shims', f);
// ماژول‌های ویژهٔ ویندوز/Node که در اندروید جایگزین می‌شوند (به نام فایل، هرجا import شوند)
const REPLACE = { runner: 'runner-android.js', linuxrunner: 'empty.js', tun: 'tun-android.js', sysproxy: 'sysproxy-android.js', netcheck: 'netcheck-android.js', socksfetch: 'socksfetch-android.js', dnsResolve: 'dnsresolve-android.js' };
(async () => {
  await esbuild.build({
    entryPoints: [path.join(__dirname, 'engine-android.js')],
    bundle: true, format: 'iife', platform: 'browser', target: 'chrome55', minify: true, sourcemap: false,
    outfile: path.join(out, 'engine.js'),
    inject: [sh('inject.js')],
    alias: {
      'node:crypto': sh('crypto.js'), 'node:fs': sh('fs.js'), 'node:os': sh('os.js'), 'node:child_process': sh('child_process.js'), 'node:net': sh('net.js'),
      'node:events': 'events', 'node:path': 'path-browserify', 'node:dns': sh('empty.js'), 'node:https': sh('empty.js'), 'node:http': sh('empty.js'), 'node:tls': sh('empty.js'), 'node:dgram': sh('empty.js'),
    },
    plugins: [{ name: 'android-replace', setup(b) {
      b.onResolve({ filter: /^\.\.?\/(runner|linuxrunner|tun|sysproxy|netcheck|socksfetch|dnsResolve)$/ }, (a) => (a.importer.includes(`${path.sep}src${path.sep}core${path.sep}`) ? { path: sh(REPLACE[a.path.split('/').pop()]) } : null));
    } }],
    logLevel: 'info',
  });
  // رابط کاربری: همان فایل‌های دسکتاپ + تنظیمات مخصوص موبایل
  const src = path.join(__dirname, '..', '..', 'src', 'renderer');
  const dst = path.join(out, 'src', 'renderer');
  fs.mkdirSync(dst, { recursive: true });
  for (const f of ['index.html', 'style.css']) fs.copyFileSync(path.join(src, f), path.join(dst, f));
  // رابط کاربری هم برای WebView قدیمی (اندروید ۵ تا ۷) به سینتکس قدیمی‌تر برگردانده می‌شود
  fs.writeFileSync(path.join(dst, 'app.js'), esbuild.transformSync(fs.readFileSync(path.join(src, 'app.js'), 'utf8'), { target: 'chrome55', loader: 'js' }).code);
  let html = fs.readFileSync(path.join(dst, 'index.html'), 'utf8');
    // نمایش خطای جاوااسکریپت روی صفحه (برای عیب‌یابی WebView قدیمی)؛ فایل جدا چون CSP اسکریپت درون‌خطی را نمی‌پذیرد
  fs.writeFileSync(path.join(dst, 'errbox.js'), `(function(){function box(t){try{var d=document.getElementById('__err');if(!d){d=document.createElement('pre');d.id='__err';d.style.cssText='position:fixed;left:0;right:0;bottom:0;max-height:40%;overflow:auto;margin:0;padding:8px;background:#300;color:#fff;font:11px monospace;z-index:99999;direction:ltr;white-space:pre-wrap';document.body.appendChild(d)}d.textContent+=t+'\\n'}catch(_){}}window.addEventListener('error',function(e){box((e.message||'error')+' @'+String(e.filename||'').split('/').pop()+':'+e.lineno)});window.addEventListener('unhandledrejection',function(e){box('promise: '+String(e.reason&&e.reason.message||e.reason))})})();`);
  const errBox = '<script src="errbox.js"></script>';
  html = html.replace('<script src="app.js"></script>', errBox + '<script src="../../engine.js"></script>\n<script src="app.js"></script>').replace('<link rel="stylesheet" href="style.css">', '<link rel="stylesheet" href="style.css">\n<link rel="stylesheet" href="android.css">').replace('<body>', '<body class="android">')
    .replace('placeholder="chrome.exe"', 'placeholder="com.android.chrome"').replace('انتخاب برنامه (exe)', 'انتخاب برنامه');
  fs.writeFileSync(path.join(dst, 'index.html'), html);
  fs.copyFileSync(path.join(__dirname, 'android.css'), path.join(dst, 'android.css'));
  fs.cpSync(path.join(__dirname, '..', '..', 'assets'), path.join(out, 'assets'), { recursive: true, filter: (s) => !/galaxy\.jpg$|icon\.ico$/.test(s) });
  console.log('www ready');
})().catch((e) => { console.error(e.message); process.exit(1); });
