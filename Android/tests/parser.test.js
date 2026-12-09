'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseLink, extractServers, toPublic } = require('../src/core/parser');

const UUID = '11111111-2222-3333-4444-555555555555';
const vlessXhttp =
  `vless://${UUID}@example.test:2087?type=xhttp&security=tls&sni=example.test&path=%2Fp&host=example.test` +
  `&alpn=h2%2Chttp%2F1.1&fp=chrome&encryption=none&mode=auto&extra=%7B%22mode%22%3A%22auto%22%7D&pcs=ab12#%F0%9F%87%A9%F0%9F%87%AA%20x`;

test('vless + xhttp + tls: همه فیلدها', () => {
  const r = parseLink(vlessXhttp);
  assert.ok(r.ok);
  const m = r.server;
  assert.equal(m.protocol, 'vless');
  assert.equal(m.uuid, UUID);
  assert.equal(m.server, 'example.test');
  assert.equal(m.port, 2087);
  assert.equal(m.network, 'xhttp');
  assert.equal(m.security, 'tls');
  assert.equal(m.path, '/p');
  assert.deepEqual(m.alpn, ['h2', 'http/1.1']);
  assert.equal(m.fp, 'chrome');
  assert.equal(m.pcs, 'ab12');
  assert.equal(m.id.length, 12);
});

test('vless + reality', () => {
  const r = parseLink(`vless://${UUID}@h.test:443?type=tcp&security=reality&sni=s.test&pbk=KEY&sid=ab&fp=chrome&flow=xtls-rprx-vision#r`);
  assert.ok(r.ok);
  assert.equal(r.server.security, 'reality');
  assert.equal(r.server.pbk, 'KEY');
  assert.equal(r.server.flow, 'xtls-rprx-vision');
});

test('vmess (base64 JSON)', () => {
  const j = { v: '2', ps: 'n', add: 'v.test', port: '443', id: UUID, aid: '0', net: 'ws', tls: 'tls', host: 'v.test', path: '/w', sni: 'v.test' };
  const r = parseLink('vmess://' + Buffer.from(JSON.stringify(j)).toString('base64'));
  assert.ok(r.ok);
  assert.equal(r.server.network, 'ws');
  assert.equal(r.server.security, 'tls');
  assert.equal(r.server.path, '/w');
});

test('trojan: پیش‌فرض TLS', () => {
  const r = parseLink('trojan://pass%40word@t.test:443?type=tcp&sni=t.test#t');
  assert.ok(r.ok);
  assert.equal(r.server.password, 'pass@word');
  assert.equal(r.server.security, 'tls');
});

test('shadowsocks: SIP002 و فرم قدیمی', () => {
  const ui = Buffer.from('aes-256-gcm:secret').toString('base64');
  const a = parseLink(`ss://${ui}@s.test:8388#n`);
  assert.ok(a.ok);
  assert.equal(a.server.method, 'aes-256-gcm');
  assert.equal(a.server.password, 'secret');
  const legacy = parseLink('ss://' + Buffer.from('aes-256-gcm:secret@s.test:8388').toString('base64') + '#n');
  assert.ok(legacy.ok);
  assert.equal(legacy.server.port, 8388);
});

test('پروتکل‌ها/ترنسپورت‌های پشتیبانی‌نشده با دلیل رد می‌شوند', () => {
  assert.deepEqual(parseLink('mieru://p@h.test:22'), { ok: false, protocol: 'mieru', reason: 'protocol_not_supported' });
  const h2 = parseLink(`vless://${UUID}@h.test:443?type=h2&security=tls`);
  assert.equal(h2.ok, false);
  assert.match(h2.reason, /network_not_supported/);
  assert.equal(parseLink('ss://abc@h.test:1?plugin=obfs-local').reason, 'plugin_not_supported');
  assert.equal(parseLink('vless://bad').ok, false);
  assert.equal(parseLink('hello').ok, false);
});

test('extractServers: ساده، base64 و حذف تکراری', () => {
  const text = [vlessXhttp, vlessXhttp, 'mieru://p@h.test:22', '# comment', 'junk'].join('\n');
  const a = extractServers(text);
  assert.equal(a.servers.length, 1);
  assert.deepEqual(a.skipped, { 'mieru:protocol_not_supported': 1 });
  const b = extractServers(Buffer.from(vlessXhttp).toString('base64'));
  assert.equal(b.servers.length, 1);
});

test('toPublic اسرار را نشت نمی‌دهد', () => {
  const p = toPublic(parseLink(vlessXhttp).server);
  assert.deepEqual(Object.keys(p).sort(), ['host', 'id', 'network', 'port', 'protocol', 'security']);
  assert.ok(!JSON.stringify(p).includes(UUID));
});

test('فایل .conf وایرگارد → لینک wireguard و پارس موفق', () => {
  const { looksWgConf, wgConfToLink, parseLink } = require('../src/core/parser');
  const K = 'A'.repeat(43) + '=';
  const conf = `[Interface]\nPrivateKey = ${K}\nAddress = 10.0.0.2/32, fd00::2/128\nMTU = 1280\n\n[Peer]\nPublicKey = ${K}\nEndpoint = 1.2.3.4:51820\nAllowedIPs = 0.0.0.0/0\n`;
  assert.ok(looksWgConf(conf));
  const r = parseLink(wgConfToLink(conf));
  assert.equal(r.ok, true);
  assert.equal(r.server.protocol, 'wireguard');
  assert.equal(r.server.port, 51820);
  assert.equal(wgConfToLink('[Interface]\n[Peer]\n'), null);
});

test('پروفایل base64: cottendns:// و soar:// پذیرفته می‌شوند', () => {
  const mk = (scheme, o) => scheme + '://' + Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '');
  const prof = { profile: { engine: 'cottendns', name: 'x', resolvers: ['1.1.1.1', '8.8.8.8'], server: { domain: 'cot.example.com', encryption_key: 'ab'.repeat(32), encryption_method: 5 } }, schema: 'whitedns.profile', version: 1 };
  const r = parseLink(mk('cottendns', prof));
  assert.equal(r.ok, true);
  assert.equal(r.server.engine, 'cottendns');
  assert.equal(r.server.domain, 'cot.example.com');
  assert.equal(r.server.method, 5);
  assert.deepEqual(r.server.resolvers, ['1.1.1.1', '8.8.8.8']);
  const s = parseLink(mk('stormdns', { profile: { resolvers: ['1.1.1.1'], server: { domain: 'st.example.com', encryption_key: 'k'.repeat(20), encryption_method: 1 } } }));
  assert.equal(s.ok, true);
  assert.equal(s.server.engine, 'stormdns');
});
