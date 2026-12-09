// آزمایش دود نسخهٔ اندروید در Chromium: UI + موتور واقعی، با پل بومی جعلی (fetch واقعی از Node، تست/اتصال ساختگی)
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const www = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'www');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(www, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(www) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise((r) => srv.listen(0, r));
  const port = srv.address().port;
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 390, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const calls = [];
  const FAKE = [
    'vless://11111111-1111-1111-1111-111111111111@a.example.com:443?security=tls&type=ws&host=a.example.com&path=%2F&sni=a.example.com#a',
    'vless://22222222-2222-2222-2222-222222222222@b.example.com:443?security=tls&type=tcp&sni=b.example.com#b',
  ].join('\n');
  await page.exposeFunction('nodeFetch', async (url) => {
    calls.push(url);
    if (/Iwana\.txt|Send\.txt|Telegram\.txt/.test(url)) return { ok: true, status: 200, headers: { 'content-type': 'text/plain' }, body: Buffer.from(FAKE).toString('base64') };
    if (/DNS\.txt/.test(url)) return { ok: true, status: 200, headers: {}, body: Buffer.from('masterdns://bfw.d4was.com?m=1&k=abcdefghij-key&r=95.80.164.6,84.241.3.33#dns1').toString('base64') };
    if (/Version\.txt/.test(url)) return { ok: true, status: 200, headers: {}, body: Buffer.from('1.0.0\n').toString('base64') };
    return { ok: true, status: 404, headers: {}, body: '' };
  });
  await page.addInitScript(() => {
    const reply = (id, o) => setTimeout(() => window.__ncb(id, JSON.stringify(o)), 5);
    window.__log = [];
    const files = new Map(); // فایل‌سیستم جعلی در حافظه
    const dirs = new Set(['/f', '/n', '/c', '/n/libpsiphon.so', '/n/libmasterdns.so']);
    let tmpn = 0;
    window.IwanaNative = {
      nativeInfo: () => JSON.stringify({ files: '/f', native: '/n', cache: '/c' }), appVersion: () => '1.0.0', xrayVersion: () => '26.3.27',
      setClipboard: (t) => window.__log.push('clip:' + t.split('\\n').filter((l) => l.startsWith('TEST')).join('|')), clipboard: () => 'vless://33333333-3333-3333-3333-333333333333@c.example.com:443?security=tls&type=tcp&sni=c.example.com#c',
      openLink: (u) => window.__log.push('open:' + u),
      fsRead: (p) => (files.has(p) ? 'Y' + files.get(p) : 'N'), fsWrite: (p, b) => { files.set(p, b); return '1'; },
      fsExists: (p) => (files.has(p) || dirs.has(p) ? '1' : '0'), fsMkdir: (p) => { dirs.add(p); return '1'; },
      fsRm: (p) => { for (const k of [...files.keys()]) if (k === p || k.startsWith(p + '/')) files.delete(k); return '1'; },
      fsRename: (a, b) => { files.set(b, files.get(a)); files.delete(a); return '1'; },
      fsList: (p) => JSON.stringify([...files.keys()].filter((k) => k.startsWith(p + '/')).map((k) => k.slice(p.length + 1).split('/')[0])),
      fsStat: (p) => (files.has(p) ? JSON.stringify({ size: files.get(p).length, dir: false }) : dirs.has(p) ? JSON.stringify({ size: 0, dir: true }) : 'null'),
      fsMkdtemp: (pre) => { const d = pre + (++tmpn); dirs.add(d); return d; },
      procStart: (id, file, args) => { window.__log.push('proc:' + file.split('/').pop()); return '1'; }, procKill: () => '1',
      fetch: (id, url, o) => window.nodeFetch(url).then((r) => window.__ncb(id, JSON.stringify(r))),
      testStart: (id, cfg) => { window.__log.push('testStart'); reply(id, { ok: true }); }, testStop: (id) => reply(id, { ok: true }),
      http: (id, o) => { o = JSON.parse(o); if (o.want === 'speed') return reply(id, { ok: true, kbps: 900 }); if (o.want === 'body') return reply(id, { ok: true, status: 200, body: btoa('{"country_code":"DE","ip":"1.2.3.4"}') }); reply(id, { ok: true, status: 204, ms: 100 + (Number(o.port) % 7) }); },
      tcp: (id) => reply(id, { ok: true }),
      vpnStart: (id, o) => { o = JSON.parse(o); window.__log.push('vpnStart:' + o.config.inbounds[0].protocol + ':' + o.split.mode); reply(id, { ok: true }); }, vpnStop: (id) => reply(id, { ok: true }),
      killArm: (id, v) => { window.__log.push('kill:' + JSON.parse(v)); reply(id, { ok: true }); }, stats: (id) => reply(id, { ok: true, up: 1000, down: 5000 }),
      psiStart: (id, cfg) => { window.__log.push('psiStart:' + JSON.parse(cfg).LocalSocksProxyPort); reply(id, { ok: true }); setTimeout(() => window.__psi('connected'), 40); }, psiStop: (id) => { window.__log.push('psiStop'); reply(id, { ok: true }); },
      coresInfo: () => '{"psiphon":"v2.0.39"}', appInfo: () => 'null',
      pickApps: (id) => reply(id, { ok: true, apps: ['org.telegram.messenger'] }),
    };
  });
  await page.goto(`http://127.0.0.1:${port}/src/renderer/index.html`);
  await page.waitForFunction(() => window.__iwanaEngine && window.__iwanaEngine.servers.length > 0, null, { timeout: 15000 });
  const info = await page.evaluate(() => ({ groups: window.__iwanaEngine.groups, servers: window.__iwanaEngine.servers.length }));
  console.log('groups', JSON.stringify(info));
  await page.click('#power');
  await page.waitForFunction(() => window.__iwanaEngine.state.phase === 'connected', null, { timeout: 15000 });
  console.log('state', await page.evaluate(() => JSON.stringify(window.__iwanaEngine.state)), 'title:', await page.textContent('#status-title'));
  console.log('log', await page.evaluate(() => window.__log.join(',')));
  await page.screenshot({ path: path.join(__dirname, 'smoke.png') });
  await page.evaluate(() => { localStorage.setItem('iwana.look', JSON.stringify({ btn: 'gal', theme: 'dark', colors: {} })); });
  await page.reload(); await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(__dirname, 'look-splash.png') }); await page.waitForTimeout(3500);
  console.log('DBG', await page.evaluate(() => JSON.stringify({ cls: document.body.className, d: getComputedStyle(document.getElementById('pgal')).display, sz: document.getElementById('pgal').getBoundingClientRect().width, px: Array.from(document.getElementById('pgal').getContext('2d').getImageData(0,0,440,440).data).filter((v,i)=>i%4==3&&v>0).length })));
  await page.screenshot({ path: path.join(__dirname, 'look-light-gal.png') });
  await page.click('#btn-settings'); await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(__dirname, 'look-settings.png') });
  await page.click('[data-page=pg-look]'); await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(__dirname, 'look-page.png') });
  await page.evaluate(() => localStorage.removeItem('iwana.look')); await page.reload();
  await page.waitForFunction(() => window.__iwanaEngine && window.__iwanaEngine.servers.length > 0, null, { timeout: 15000 });
  await page.click('#power');
  await page.waitForFunction(() => window.__iwanaEngine.state.phase === 'connected', null, { timeout: 15000 });
  const clip = await page.evaluate(() => window.iwana.addClipboard());
  console.log('clip', JSON.stringify(clip), 'groups', await page.evaluate(() => window.__iwanaEngine.groups.map((g) => g.id).join(',')));
  await page.click('#power');
  await page.waitForFunction(() => window.__iwanaEngine.state.phase === 'idle', null, { timeout: 10000 });
  // تونل انتخابی + کلیدقطع‌کن
  await page.evaluate(() => window.iwana.setSettings({ killSwitch: true, split: { mode: 'only', apps: ['org.telegram.messenger'] } }));
  await page.evaluate(() => { window.__log.length = 0; });
  await page.click('#power');
  await page.waitForFunction(() => window.__iwanaEngine.state.phase === 'connected', null, { timeout: 15000 });
  console.log('log2', await page.evaluate(() => window.__log.join(',')));
  await page.click('#power');
  await page.waitForFunction(() => window.__iwanaEngine.state.phase === 'idle', null, { timeout: 10000 });
  await page.evaluate(() => { window.__log.length = 0; return window.iwana.connect('masterdns'); });
  await page.waitForFunction(() => ['connected', 'error'].includes(window.__iwanaEngine.state.phase), null, { timeout: 20000 });
  console.log('dns', await page.evaluate(() => window.__iwanaEngine.state.phase + ' ' + (window.__iwanaEngine.state.error || '') + ' | ' + window.__log.join(',')));
  await page.evaluate(() => window.iwana.disconnect());
  console.log('ui', JSON.stringify(await page.evaluate(() => ({ serversTile: !!document.querySelector('[data-page=pg-servers]') && getComputedStyle(document.querySelector('[data-page=pg-servers]')).display !== 'none', core: document.getElementById('core-info').textContent.slice(0, 160), psiphon: window.__iwanaEngine.groups.some((g) => g.id === 'psiphon') }))));
  console.log('copylog', JSON.stringify(await page.evaluate(() => window.iwana.copyLog())));
  console.log('pick', JSON.stringify(await page.evaluate(() => window.iwana.pickApps())));
  await page.evaluate(() => window.iwana.disconnect());
  await page.waitForFunction(() => window.__iwanaEngine.state.phase === 'idle', null, { timeout: 10000 });
  console.log('disconnected; page errors:', JSON.stringify(errors));
  await b.close(); srv.close();
  if (errors.length) process.exit(1);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
