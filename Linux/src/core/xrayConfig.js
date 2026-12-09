'use strict';
// مدل داخلی سرور → کانفیگ کامل کلاینت Xray (socks + http محلی).

function parseJson(s) {
  if (!s) return undefined;
  try {
    const v = JSON.parse(s);
    return v && typeof v === 'object' ? v : undefined;
  } catch {
    return undefined;
  }
}

function clean(obj) {
  for (const k of Object.keys(obj)) if (obj[k] === undefined || obj[k] === '') delete obj[k];
  return obj;
}

function streamSettings(m) {
  const s = { network: m.network, security: m.security };
  switch (m.network) {
    case 'tcp':
      if (m.headerType === 'http') {
        s.tcpSettings = {
          header: {
            type: 'http',
            request: { path: [m.path || '/'], headers: { Host: m.host ? m.host.split(',') : [] } },
          },
        };
      }
      break;
    case 'ws':
      s.wsSettings = { path: m.path || '/', headers: m.host ? { Host: m.host } : {} };
      break;
    case 'grpc':
      s.grpcSettings = { serviceName: m.serviceName || '', multiMode: m.mode === 'multi' };
      break;
    case 'httpupgrade':
      s.httpupgradeSettings = clean({ path: m.path || '/', host: m.host });
      break;
    case 'xhttp':
      s.xhttpSettings = clean({ path: m.path || '/', host: m.host, mode: m.mode || 'auto', extra: parseJson(m.extra) });
      break;
    case 'kcp':
      s.kcpSettings = clean({ header: { type: m.headerType || 'none' }, seed: m.path });
      break;
    default:
      break;
  }
  if (m.security === 'tls') {
    s.tlsSettings = clean({
      serverName: m.sni || m.host || m.server,
      allowInsecure: m.allowInsecure || undefined,
      alpn: m.alpn,
      fingerprint: m.fp,
      pinnedPeerCertSha256: m.pcs,
    });
  } else if (m.security === 'reality') {
    s.realitySettings = {
      serverName: m.sni || m.host || m.server,
      fingerprint: m.fp || 'chrome',
      publicKey: m.pbk || '',
      shortId: m.sid || '',
      spiderX: m.spx || '',
    };
  }
  return s;
}

function proxyOutbound(m, upstreamPort) {
  if (m.protocol === 'masterdns' || m.core === 'singbox') {
    // MasterDnsVPN یک SOCKS5 محلی باز می‌کند؛ Xray (و تونل کل سیستم) از آن عبور می‌کند
    return { tag: 'proxy', protocol: 'socks', settings: { servers: [{ address: '127.0.0.1', port: upstreamPort }] } };
  }
  if (m.protocol === 'wireguard') {
    const host = String(m.server).includes(':') ? `[${m.server}]` : m.server;
    return { tag: 'proxy', protocol: 'wireguard', settings: clean({ secretKey: m.secretKey, address: m.address, peers: [clean({ publicKey: m.publicKey, preSharedKey: m.preSharedKey, endpoint: `${host}:${m.port}` })], mtu: m.mtu, reserved: m.reserved }) };
  }
  if (m.protocol === 'hysteria2') {
    return {
      tag: 'proxy', protocol: 'hysteria', settings: { version: 2, address: m.server, port: m.port },
      streamSettings: { network: 'hysteria', security: 'tls', tlsSettings: clean({ serverName: m.sni || m.server, allowInsecure: m.allowInsecure || undefined }), hysteriaSettings: { version: 2, auth: m.password } },
    };
  }
  const base = { tag: 'proxy', streamSettings: streamSettings(m), mux: { enabled: false } };
  switch (m.protocol) {
    case 'vless':
      return {
        ...base,
        protocol: 'vless',
        settings: {
          vnext: [
            {
              address: m.server,
              port: m.port,
              users: [clean({ id: m.uuid, encryption: m.encryption || 'none', flow: m.flow, level: 0 })],
            },
          ],
        },
      };
    case 'vmess':
      return {
        ...base,
        protocol: 'vmess',
        settings: {
          vnext: [
            { address: m.server, port: m.port, users: [{ id: m.uuid, alterId: m.aid || 0, security: m.scy || 'auto', level: 0 }] },
          ],
        },
      };
    case 'trojan':
      return { ...base, protocol: 'trojan', settings: { servers: [{ address: m.server, port: m.port, password: m.password, level: 0 }] } };
    case 'ss':
      return {
        ...base,
        protocol: 'shadowsocks',
        settings: { servers: [{ address: m.server, port: m.port, method: m.method, password: m.password, level: 0 }] },
      };
    default:
      throw Object.assign(new Error('protocol_not_supported'), { code: 'config_unsupported' });
  }
}

function buildXrayConfig(m, { socksPort = 10808, httpPort = 10809, logLevel = 'warning', tun = false, tunName = 'IwanaTun', upstreamPort = 0, split = null, physIf = null, apiPort = 0, directProcess = null, hosts = null, dnsHijack = false, bypassIran = false } = {}) {
  // تونل انتخابی: split = {mode:'only'|'except', apps:['chrome.exe']}
  const apps = split && split.mode !== 'all' && Array.isArray(split.apps) ? split.apps.filter((a) => /^[\w .()@+-]{1,80}$/.test(a)).slice(0, 60) : [];
  const useSplit = tun && apps.length > 0 && (split.mode === 'only' || split.mode === 'except');
  // لینوکس+تونل: درخواست‌های DNS سیستم را خود Xray می‌گیرد و با TCP از مسیر پروکسی حل می‌کند (اغلب سرورها UDP را رد نمی‌کنند)
  const dnsRule = dnsHijack ? [{ type: 'field', inboundTag: ['tun-in'], port: '53', outboundTag: 'dns-out' }] : [];
  // سایت‌های ایرانی (دامنهٔ .ir، فهرست دامنه‌های ایرانی و IPهای ایران) تونل نمی‌شوند و مستقیم می‌روند. فقط روی تونل (نه تست کانفیگ‌ها)
  const iranRules = tun && bypassIran ? [
    { type: 'field', domain: ['regexp:\\.ir$', 'geosite:category-ir'], outboundTag: 'direct' },
    { type: 'field', ip: ['geoip:ir'], outboundTag: 'direct' },
  ] : [];
  const rules = [...dnsRule, ...(apiPort ? [{ type: 'field', inboundTag: ['api-in'], outboundTag: 'api' }] : []), { type: 'field', ip: ['geoip:private'], outboundTag: 'direct' },
    // بررسی اتصال (و هر کاربرِ پروکسی محلی) فقط از خود سرور رد شود؛ قانون ایران/تونل نباید آن را به مسیر مستقیم ببرد
    ...(tun ? [{ type: 'field', inboundTag: ['http-in', 'socks-in'], outboundTag: 'proxy' }] : []), ...iranRules,
    // QUIC (UDP/443) از اغلب سرورها رد نمی‌شود و یوتیوب ۲۰–۳۰ ثانیه منتظرش می‌ماند؛ بستنش برنامه را فوراً به TCP برمی‌گرداند
    ...(tun ? [{ type: 'field', network: 'udp', port: '443', outboundTag: 'block' }] : [])];
  // پردازهٔ هستهٔ کمکی همیشه مستقیم و از کارت شبکهٔ واقعی برود، وگرنه ترافیکش دوباره داخل تونل می‌افتد
  if (tun && directProcess && directProcess.length) rules.splice(apiPort ? 1 : 0, 0, { type: 'field', process: directProcess, outboundTag: 'direct' });
  if (useSplit && split.mode === 'only') rules.push({ type: 'field', process: apps, outboundTag: 'proxy' }, { type: 'field', network: 'tcp,udp', outboundTag: 'direct' });
  if (useSplit && split.mode === 'except') rules.push({ type: 'field', process: apps, outboundTag: 'direct' });
  const direct = { tag: 'direct', protocol: 'freedom', settings: {} };
  if ((useSplit || (tun && (directProcess || bypassIran))) && physIf) direct.streamSettings = { sockopt: { interface: physIf } };
  const sniffing = { enabled: true, destOverride: ['http', 'tls', 'quic'], routeOnly: true };
  return {
    log: { loglevel: logLevel },
    ...(dnsHijack ? { dns: { ...(hosts && Object.keys(hosts).length ? { hosts } : {}), servers: ['tcp://1.1.1.1', 'tcp://8.8.8.8'], queryStrategy: 'UseIPv4' } } : hosts && Object.keys(hosts).length ? { dns: { hosts, servers: ['localhost'] } } : {}),
    ...(apiPort ? { stats: {}, api: { tag: 'api', services: ['StatsService'] }, policy: { system: { statsOutboundUplink: true, statsOutboundDownlink: true } } } : {}),
    inbounds: [
      ...(tun ? [{ tag: 'tun-in', protocol: 'tun', settings: { name: tunName, MTU: Number(globalThis.__IWANA_TUN_MTU) || (process.platform === 'linux' ? 1400 : 1500) }, sniffing }] : []),
      { tag: 'socks-in', listen: '127.0.0.1', port: socksPort, protocol: 'socks', settings: { auth: 'noauth', udp: true }, sniffing },
      ...(apiPort ? [{ tag: 'api-in', listen: '127.0.0.1', port: apiPort, protocol: 'dokodemo-door', settings: { address: '127.0.0.1' } }] : []),
      { tag: 'http-in', listen: '127.0.0.1', port: httpPort, protocol: 'http', settings: {}, sniffing },
    ],
    outbounds: [
      proxyOutbound(m, upstreamPort),
      direct,
      { tag: 'block', protocol: 'blackhole', settings: {} },
      ...(dnsHijack ? [{ tag: 'dns-out', protocol: 'dns', settings: {} }] : []),
    ],
    routing: {
      domainStrategy: 'AsIs',
      rules,
    },
  };
}

/** چند کانفیگ در «یک» پردازهٔ Xray برای تست هم‌زمان: هر کانفیگ یک ورودی HTTP جدا دارد (سریع‌تر و کم‌مصرف‌تر از چند پردازه) */
function buildMultiTestConfig(list) {
  return {
    log: { loglevel: 'warning' },
    inbounds: list.map((x, i) => ({ tag: 'in' + i, listen: '127.0.0.1', port: x.port, protocol: 'http', settings: {} })),
    outbounds: [...list.map((x, i) => ({ ...proxyOutbound(x.m, 0), tag: 'out' + i })), { tag: 'direct', protocol: 'freedom', settings: {} }],
    routing: { domainStrategy: 'AsIs', rules: list.map((x, i) => ({ type: 'field', inboundTag: ['in' + i], outboundTag: 'out' + i })) },
  };
}

module.exports = { buildXrayConfig, buildMultiTestConfig };
