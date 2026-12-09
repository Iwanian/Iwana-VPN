'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { parseLink } = require('../src/core/parser');
const { buildXrayConfig } = require('../src/core/xrayConfig');

const UUID = '11111111-2222-3333-4444-555555555555';
const LINKS = {
  'vless xhttp tls': `vless://${UUID}@example.test:2087?type=xhttp&security=tls&sni=example.test&path=%2Fp&host=example.test&alpn=h2%2Chttp%2F1.1&fp=chrome&encryption=none&mode=auto&extra=%7B%22mode%22%3A%22auto%22%2C%22xPaddingBytes%22%3A%22100-1000%22%7D`,
  'vless reality': `vless://${UUID}@h.test:443?type=tcp&security=reality&sni=s.test&pbk=ZDQCFbBNnUsP6TBhQnTgLFTYJhhdyV2RXq0kkBDtRBM&sid=ab&fp=chrome&flow=xtls-rprx-vision`,
  'vless ws tls': `vless://${UUID}@h.test:443?type=ws&security=tls&sni=h.test&host=h.test&path=%2Fws`,
  'vless grpc tls': `vless://${UUID}@h.test:443?type=grpc&security=tls&sni=h.test&serviceName=svc`,
  trojan: 'trojan://pw@t.test:443?type=tcp&sni=t.test',
  vmess: 'vmess://' + Buffer.from(JSON.stringify({ add: 'v.test', port: '443', id: UUID, aid: '0', net: 'ws', tls: 'tls', host: 'v.test', path: '/w', sni: 'v.test' })).toString('base64'),
  ss: 'ss://' + Buffer.from('aes-256-gcm:secret').toString('base64') + '@s.test:8388',
};

test('ساختار کانفیگ: inboundهای محلی و خروجی proxy', () => {
  const m = parseLink(LINKS['vless xhttp tls']).server;
  const c = buildXrayConfig(m, { socksPort: 1080, httpPort: 1081 });
  assert.deepEqual(c.inbounds.map((i) => [i.protocol, i.port, i.listen]), [['socks', 1080, '127.0.0.1'], ['http', 1081, '127.0.0.1']]);
  const out = c.outbounds.find((o) => o.tag === 'proxy');
  assert.equal(out.protocol, 'vless');
  assert.equal(out.streamSettings.network, 'xhttp');
  assert.equal(out.streamSettings.xhttpSettings.path, '/p');
  assert.equal(out.streamSettings.tlsSettings.serverName, 'example.test');
  assert.deepEqual(out.streamSettings.tlsSettings.alpn, ['h2', 'http/1.1']);
});

// اعتبارسنجی واقعی با خود Xray (فقط اگر باینری لینوکس موجود باشد)
const bin = path.join(__dirname, '..', 'bin', 'linux', 'xray');
for (const [name, link] of Object.entries(LINKS)) {
  test(`xray -test می‌پذیرد: ${name}`, { skip: !fs.existsSync(bin) || process.platform !== 'linux' }, () => {
    const r = parseLink(link);
    assert.ok(r.ok, JSON.stringify(r));
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'iw-')), 'c.json');
    fs.writeFileSync(file, JSON.stringify(buildXrayConfig(r.server)));
    try {
      execFileSync(bin, ['run', '-test', '-c', file], { env: { ...process.env, XRAY_LOCATION_ASSET: path.dirname(bin) }, stdio: 'pipe' });
    } catch (e) {
      assert.fail(`xray رد کرد:\n${e.stdout}\n${e.stderr}`);
    }
  });
}

test('حالت tun: inbound تونل اضافه می‌شود و xray می‌پذیرد', { skip: !fs.existsSync(bin) || process.platform !== 'linux' }, () => {
  const m = parseLink(LINKS['vless xhttp tls']).server;
  const c = buildXrayConfig(m, { tun: true });
  assert.equal(c.inbounds[0].protocol, 'tun');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'iw-')), 'c.json');
  fs.writeFileSync(file, JSON.stringify(c));
  execFileSync(bin, ['run', '-test', '-c', file], { env: { ...process.env, XRAY_LOCATION_ASSET: path.dirname(bin) }, stdio: 'pipe' });
});

const { parseLink: pl } = require('../src/core/parser');
const { buildXrayConfig: bx } = require('../src/core/xrayConfig');
const { spawnSync } = require('node:child_process');
const nodeFs = require('node:fs');
const nodePath = require('node:path');
const nodeOs = require('node:os');
const KEY = 'cGFkZGluZ3BhZGRpbmdwYWRkaW5ncGFkZGluZ3BhZGQ=';

test('WireGuard: پارس و ساخت outbound', () => {
  const r = pl(`wireguard://${encodeURIComponent(KEY)}@1.2.3.4:51820?publickey=${encodeURIComponent(KEY)}&address=10.0.0.2/32,fd00::2&mtu=1420&reserved=1,2,3#x`);
  assert.equal(r.ok, true);
  const ob = bx(r.server).outbounds[0];
  assert.equal(ob.protocol, 'wireguard');
  assert.equal(ob.settings.peers[0].endpoint, '1.2.3.4:51820');
  assert.deepEqual(ob.settings.reserved, [1, 2, 3]);
  assert.deepEqual(ob.settings.address, ['10.0.0.2/32', 'fd00::2/128']);
  assert.equal(pl('wg://bad@1.2.3.4:1?publickey=x').ok, false);
});

test('Hysteria2: پارس؛ obfs رد می‌شود', () => {
  const r = pl('hysteria2://pass%40word@example.com:8443?sni=a.com&insecure=1#n');
  assert.equal(r.ok, true);
  assert.equal(r.server.password, 'pass@word');
  assert.equal(bx(r.server).outbounds[0].protocol, 'hysteria');
  assert.equal(pl('hy2://p@example.com:443?obfs=salamander').ok, false);
});

test('Xray واقعی کانفیگ WireGuard و Hysteria2 ما را می‌پذیرد (-test)', { skip: !nodeFs.existsSync(nodePath.join(__dirname, '..', 'bin', 'linux', 'xray')) }, () => {
  const dir = nodePath.join(__dirname, '..', 'bin', 'linux');
  for (const link of [`wireguard://${encodeURIComponent(KEY)}@1.2.3.4:51820?publickey=${encodeURIComponent(KEY)}`, 'hysteria2://pw@example.com:443?sni=a.com']) {
    const f = nodePath.join(nodeOs.tmpdir(), 'x-' + Math.random().toString(36).slice(2) + '.json');
    nodeFs.writeFileSync(f, JSON.stringify(bx(pl(link).server)));
    const r = spawnSync(nodePath.join(dir, 'xray'), ['run', '-test', '-c', f], { env: { ...process.env, XRAY_LOCATION_ASSET: dir }, encoding: 'utf8' });
    nodeFs.unlinkSync(f);
    assert.match(r.stdout + r.stderr, /Configuration OK/, link);
  }
});

test('Xray واقعی: آمار (StatsService) و تونل انتخابی (process) پذیرفته می‌شود', { skip: !nodeFs.existsSync(nodePath.join(__dirname, '..', 'bin', 'linux', 'xray')) }, () => {
  const dir = nodePath.join(__dirname, '..', 'bin', 'linux');
  const srv = pl(`wireguard://${encodeURIComponent(KEY)}@1.2.3.4:51820?publickey=${encodeURIComponent(KEY)}`).server;
  for (const split of [null, { mode: 'only', apps: ['chrome.exe'] }, { mode: 'except', apps: ['Telegram.exe'] }]) {
    const cfg = bx(srv, { apiPort: 11111, split, physIf: 'Ethernet', tun: true });
    const f = nodePath.join(nodeOs.tmpdir(), 'x-' + Math.random().toString(36).slice(2) + '.json');
    nodeFs.writeFileSync(f, JSON.stringify(cfg));
    const r = spawnSync(nodePath.join(dir, 'xray'), ['run', '-test', '-c', f], { env: { ...process.env, XRAY_LOCATION_ASSET: dir }, encoding: 'utf8' });
    nodeFs.unlinkSync(f);
    assert.match(r.stdout + r.stderr, /Configuration OK/, JSON.stringify(split) + r.stderr);
  }
});

test('تست دسته‌ای: همهٔ پروتکل‌ها در «یک» کانفیگ Xray معتبر است و هر ورودی به خروجی خودش می‌رود', { skip: !fs.existsSync(bin) || process.platform !== 'linux' }, () => {
  const { buildMultiTestConfig } = require('../src/core/xrayConfig');
  const list = Object.values(LINKS).map((l, i) => ({ m: parseLink(l).server, port: 21000 + i }));
  const cfg = buildMultiTestConfig(list);
  assert.equal(cfg.inbounds.length, list.length);
  assert.deepEqual(cfg.routing.rules.map((r) => r.outboundTag), list.map((_, i) => 'out' + i));
  const file = path.join(os.tmpdir(), 'multi-test.json');
  fs.writeFileSync(file, JSON.stringify(cfg));
  try { execFileSync(bin, ['run', '-test', '-c', file], { env: { ...process.env, XRAY_LOCATION_ASSET: path.dirname(bin) }, stdio: 'pipe' }); } finally { fs.rmSync(file, { force: true }); }
});


test('bypass سایت‌های ایرانی: فقط روی تونل و قبل از قاعدهٔ QUIC، مستقیم', () => {
  const m = parseLink(LINKS.trojan).server;
  const on = buildXrayConfig(m, { tun: true, bypassIran: true });
  const idx = (c, f) => c.routing.rules.findIndex(f);
  const iDom = idx(on, (r) => r.domain && r.domain.includes('geosite:category-ir') && r.outboundTag === 'direct');
  const iIp = idx(on, (r) => r.ip && r.ip.includes('geoip:ir') && r.outboundTag === 'direct');
  const iQuic = idx(on, (r) => r.port === '443' && r.outboundTag === 'block');
  assert.ok(iDom >= 0 && iIp >= 0 && iQuic > iDom && iQuic > iIp);
  assert.ok(on.routing.rules[iDom].domain.includes('regexp:\\.ir$'));
  const off = buildXrayConfig(m, { tun: true });
  assert.equal(idx(off, (r) => (r.ip || []).includes('geoip:ir')), -1);
  const test = buildXrayConfig(m, { bypassIran: true }); // تست کانفیگ (بدون تونل) دست نمی‌خورد
  assert.equal(idx(test, (r) => (r.ip || []).includes('geoip:ir')), -1);
});
