const path = require('path');
const A = require('path').join(__dirname, '..', 'src', 'core') + '/';
const tun = require(A + 'tun'); const { LinuxTunRunner } = require(A + 'linuxrunner'); const { buildXrayConfig } = require(A + 'xrayConfig');
const { execSync } = require('child_process');
(async () => {
  console.log('canElevate', await tun.canElevate());
  const cfg = buildXrayConfig({ protocol: 'vless', server: '203.0.113.5', port: 1, uuid: '00000000-0000-0000-0000-000000000000', network: 'tcp', security: 'none' }, { tun: true, tunName: 'IwanaTunT1', logLevel: 'info' });
  // خروجی proxy را با freedom عوض می‌کنیم تا بدون سرور واقعی مسیر تونل ثابت شود
  cfg.outbounds[0] = { tag: 'proxy', protocol: 'freedom', settings: {} };
  const r = new LinuxTunRunner({ binPath: require('path').join(__dirname, '..', 'bin', 'linux', 'xray'), assetDir: require('path').join(__dirname, '..', 'bin', 'linux'), workDir: '/tmp/iwana-selftest' });
  await tun.bypassOnly(['203.0.113.5']);
  await r.start(cfg);
  const st = await tun.setup([], 'IwanaTunT1'); console.log('setup', JSON.stringify(st));
  console.log(execSync('ip route; ip addr show IwanaTunT1 | head -n 3').toString());
  try { console.log('curl:', execSync('curl -s -m 6 http://203.0.113.5:8080/ ; echo rc=$?').toString()); } catch (e) { console.log('curl fail', String(e.stdout)); }
  console.log('--- xray log'); console.log(r.tail.split('\n').filter((l) => /tun-in|accepted|started/.test(l)).slice(-6).join('\n'));
  await r.stop(); await tun.cleanup({ bypass: ['203.0.113.5'] });
  console.log('after stop:\n' + execSync('ip route; ip link | grep -c Iwana || true').toString());
  require(A + 'linuxroot').helper().close();
})().catch((e) => { console.log('ERR', e.code, e.message); process.exit(1); });
