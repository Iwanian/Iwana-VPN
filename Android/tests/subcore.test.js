'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { parseLink } = require('../src/core/parser');
const { buildSingboxConfig, SubCoreRunner } = require('../src/core/subcore');
const { buildXrayConfig } = require('../src/core/xrayConfig');

const SB = '/tmp/claude-0/sb/sing-box-1.14.3-linux-amd64/sing-box';
const U = '11111111-2222-3333-4444-555555555555';
const links = {
  tuic: `tuic://${U}:pw@1.2.3.4:443?congestion_control=bbr&udp_relay_mode=native&alpn=h3&sni=a.com#x`,
  anytls: 'anytls://secret@1.2.3.4:443?sni=a.com&insecure=1#x',
  hysteria: 'hysteria://1.2.3.4:443?auth=abc&upmbps=10&downmbps=50&peer=a.com&insecure=1#x',
};
for (const [k, l] of Object.entries(links)) {
  test(`parse+config ${k}`, () => {
    const r = parseLink(l);
    assert.ok(r.ok, JSON.stringify(r));
    assert.equal(r.server.core, 'singbox');
    const cfg = buildSingboxConfig(r.server, 18123);
    assert.equal(cfg.outbounds[0].type, k);
    assert.equal(cfg.inbounds[0].listen_port, 18123);
    if (fs.existsSync(SB)) {
      const f = path.join(require('node:os').tmpdir(), `sbt-${k}.json`);
      fs.writeFileSync(f, JSON.stringify(cfg));
      execFileSync(SB, ['check', '-c', f]); // throws on invalid
      fs.unlinkSync(f);
    }
    const x = buildXrayConfig(r.server, { upstreamPort: 18123 });
    assert.equal(x.outbounds.find((o) => o.tag === 'proxy').protocol, 'socks');
  });
}
test('bad tuic/anytls rejected', () => {
  assert.equal(parseLink('tuic://x@1.2.3.4:443').ok, false);
  assert.equal(parseLink('anytls://@1.2.3.4:443').ok, false);
});
test('runner: missing core', async () => {
  const r = new SubCoreRunner({ kind: 'singbox', binPath: '/nonexistent' });
  await assert.rejects(() => r.start(parseLink(links.anytls).server, 18999), (e) => e.code === 'core_missing');
});
test('runner: real sing-box opens socks port', { skip: !fs.existsSync(SB) }, async () => {
  const r = new SubCoreRunner({ kind: 'singbox', binPath: SB, workDir: require('node:os').tmpdir() });
  await r.start(parseLink(links.anytls).server, 18777);
  await r.stop();
});

const { parseOvpn, looksOvpn, toOvpnLink, extractServers } = require('../src/core/parser');
const OVPN = `client
dev tun
proto udp
remote 1.2.3.4 1194
cipher AES-256-GCM
<ca>
-----BEGIN CERTIFICATE-----
MIIBkTCB+wIJAK
-----END CERTIFICATE-----
</ca>
`;
test('openvpn: parse, link roundtrip, rejections', () => {
  assert.ok(looksOvpn(OVPN));
  const r = parseOvpn(OVPN);
  assert.ok(r.ok); assert.equal(r.server.port, 1194); assert.equal(r.server.network, 'udp');
  const x = extractServers(toOvpnLink(OVPN));
  assert.equal(x.servers.length, 1); assert.equal(x.servers[0].protocol, 'openvpn');
  assert.equal(parseOvpn(OVPN + '\nauth-user-pass\n').reason, 'userpass_not_supported');
  assert.equal(parseOvpn(OVPN + '\n<tls-crypt>\nx\n</tls-crypt>').reason, 'tls_wrap_not_supported');
  assert.equal(parseOvpn('client\nremote a 1').reason, 'no_inline_ca');
});
test('openvpn config passes sing-box check', { skip: !fs.existsSync(SB) }, () => {
  const cfg = buildSingboxConfig(parseOvpn(OVPN).server, 18124);
  const f = path.join(require('node:os').tmpdir(), 'sbt-ovpn.json');
  fs.writeFileSync(f, JSON.stringify(cfg));
  execFileSync(SB, ['check', '-c', f]); fs.unlinkSync(f);
});

test('json outbounds -> links -> valid servers', () => {
  const { jsonToLinks } = require('../src/core/parser');
  const j = JSON.stringify({ outbounds: [
    { tag: 'a', protocol: 'vless', settings: { vnext: [{ address: 'a.example.com', port: 443, users: [{ id: U, flow: '', encryption: 'none' }] }] }, streamSettings: { network: 'ws', security: 'tls', tlsSettings: { serverName: 'a.example.com' }, wsSettings: { path: '/x', headers: { Host: 'a.example.com' } } } },
    { tag: 'b', protocol: 'trojan', settings: { servers: [{ address: '1.2.3.4', port: 443, password: 'pw' }] }, streamSettings: { network: 'tcp', security: 'tls', tlsSettings: { serverName: 's.com' } } },
    { tag: 'c', protocol: 'shadowsocks', settings: { servers: [{ address: '1.2.3.4', port: 8388, method: 'aes-256-gcm', password: 'pw' }] } },
    { tag: 'd', protocol: 'vmess', settings: { vnext: [{ address: '1.2.3.4', port: 443, users: [{ id: U, alterId: 0 }] }] }, streamSettings: { network: 'ws', security: 'tls', wsSettings: { path: '/v' } } },
    { tag: 'direct', protocol: 'freedom' },
  ] });
  const links = jsonToLinks(j);
  assert.equal(links.length, 4);
  const x = extractServers(links.join('\n'));
  assert.equal(x.servers.length, 4, JSON.stringify(x.skipped));
  const { Custom } = require('../src/core/custom');
  const c = new Custom({ userData: require('node:fs').mkdtempSync(path.join(require('node:os').tmpdir(), 'cj-')) });
  assert.equal(c.addFromText(j).total, 4);
});
test('ssh link via sing-box', () => {
  const r = parseLink('ssh://user:pass@1.2.3.4:22#x');
  assert.ok(r.ok); assert.equal(r.server.core, 'singbox');
  const cfg = buildSingboxConfig(r.server, 18125);
  assert.equal(cfg.outbounds[0].type, 'ssh');
  if (fs.existsSync(SB)) { const f = path.join(require('node:os').tmpdir(), 'sbt-ssh.json'); fs.writeFileSync(f, JSON.stringify(cfg)); execFileSync(SB, ['check', '-c', f]); fs.unlinkSync(f); }
});

test('hysteria2 با obfs سالامندر → sing-box', () => {
  const { parseLink } = require('../src/core/parser');
  const { buildSingboxConfig } = require('../src/core/subcore');
  const r = parseLink('hysteria2://pass@1.2.3.4:443?obfs=salamander&obfs-password=sec&sni=a.com#x');
  assert.equal(r.ok, true);
  assert.equal(r.server.core, 'singbox');
  const c = buildSingboxConfig(r.server, 18000);
  assert.deepEqual(c.outbounds[0].obfs, { type: 'salamander', password: 'sec' });
  assert.equal(parseLink('hysteria2://pass@1.2.3.4:443?obfs=other&obfs-password=x').ok, false);
});
