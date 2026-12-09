'use strict';
// پارس لینک‌های اشتراک (vless / vmess / trojan / ss) به مدل داخلی.
// پروتکل‌هایی که Xray پشتیبانی نمی‌کند (hysteria2، tuic، ...) رد می‌شوند و در گزارش `skipped` می‌آیند.

const crypto = require('node:crypto');

const NETWORKS = new Set(['tcp', 'ws', 'grpc', 'xhttp', 'httpupgrade', 'kcp']);
const SECURITIES = new Set(['none', 'tls', 'reality']);

const b64decode = (s) =>
  Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
const safeDecode = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
const unbracket = (h) => String(h || '').replace(/^\[|\]$/g, '');
const fail = (protocol, reason) => ({ ok: false, protocol, reason });

function normNetwork(n) {
  const v = String(n || 'tcp').toLowerCase();
  if (v === 'splithttp') return 'xhttp';
  if (v === 'mkcp') return 'kcp';
  return v;
}

// get(key) → مقدار پارامتر (کوئری لینک یا فیلد JSON)
function fromParams(get) {
  const sec = String(get('security') || 'none').toLowerCase();
  const alpn = get('alpn');
  return {
    network: normNetwork(get('type')),
    security: sec === '' ? 'none' : sec,
    sni: get('sni') || get('peer') || undefined,
    host: get('host') || undefined,
    path: get('path') || undefined,
    alpn: alpn ? String(alpn).split(',').map((s) => s.trim()).filter(Boolean) : undefined,
    fp: get('fp') || undefined,
    flow: get('flow') || undefined,
    encryption: get('encryption') || undefined,
    pbk: get('pbk') || undefined,
    sid: get('sid') || undefined,
    spx: get('spx') || undefined,
    serviceName: get('serviceName') || undefined,
    mode: get('mode') || undefined,
    extra: get('extra') || undefined,
    headerType: get('headerType') || undefined,
    pcs: get('pcs') || undefined,
    allowInsecure: get('allowInsecure') === '1' || get('allowInsecure') === 'true' || get('insecure') === '1',
  };
}

function finalize(m, raw) {
  if (!m.server || !(m.port > 0 && m.port < 65536)) return fail(m.protocol, 'bad_address');
  if (m.protocol === 'vless' || m.protocol === 'vmess') {
    if (!m.uuid) return fail(m.protocol, 'missing_id');
  } else if (!m.password) return fail(m.protocol, 'missing_password');
  if (!NETWORKS.has(m.network)) return fail(m.protocol, `network_not_supported:${m.network}`);
  if (!SECURITIES.has(m.security)) return fail(m.protocol, `security_not_supported:${m.security}`);
  m.id = crypto.createHash('sha1').update(raw).digest('hex').slice(0, 12);
  return { ok: true, server: m };
}

function parseVless(raw) {
  const u = new URL(raw);
  const q = u.searchParams;
  const m = {
    protocol: 'vless',
    remark: safeDecode(u.hash.replace(/^#/, '')),
    server: unbracket(u.hostname),
    port: parseInt(u.port, 10),
    uuid: safeDecode(u.username),
    ...fromParams((k) => q.get(k)),
  };
  return finalize(m, raw);
}

function parseTrojan(raw) {
  const u = new URL(raw);
  const q = u.searchParams;
  const params = fromParams((k) => q.get(k));
  const m = {
    protocol: 'trojan',
    remark: safeDecode(u.hash.replace(/^#/, '')),
    server: unbracket(u.hostname),
    port: parseInt(u.port, 10),
    password: safeDecode(u.username),
    ...params,
    // ترو‌جان بدون security صریح، TLS است
    security: q.get('security') ? params.security : 'tls',
  };
  return finalize(m, raw);
}

function parseVmess(raw) {
  let j;
  try {
    j = JSON.parse(b64decode(raw.slice('vmess://'.length).trim()));
  } catch {
    return fail('vmess', 'bad_payload');
  }
  const map = {
    type: j.net,
    security: j.tls === 'tls' ? 'tls' : 'none',
    sni: j.sni,
    host: j.host,
    path: j.path,
    alpn: j.alpn,
    fp: j.fp,
    headerType: j.type,
    serviceName: j.path,
  };
  const m = {
    protocol: 'vmess',
    remark: j.ps || '',
    server: unbracket(j.add),
    port: parseInt(j.port, 10),
    uuid: j.id,
    aid: parseInt(j.aid || 0, 10) || 0,
    scy: j.scy || 'auto',
    ...fromParams((k) => map[k]),
  };
  return finalize(m, raw);
}

function parseShadowsocks(raw) {
  let body = raw.slice('ss://'.length);
  const hashIdx = body.indexOf('#');
  const remark = hashIdx >= 0 ? safeDecode(body.slice(hashIdx + 1)) : '';
  if (hashIdx >= 0) body = body.slice(0, hashIdx);
  const qIdx = body.indexOf('?');
  if (qIdx >= 0) {
    if (/plugin=/i.test(body.slice(qIdx))) return fail('ss', 'plugin_not_supported');
    body = body.slice(0, qIdx);
  }
  body = body.replace(/\/$/, '');
  let userinfo;
  let hostport;
  const at = body.lastIndexOf('@');
  if (at >= 0) {
    const ui = body.slice(0, at);
    userinfo = ui.includes(':') ? safeDecode(ui) : b64decode(ui);
    hostport = body.slice(at + 1);
  } else {
    const dec = b64decode(body);
    const at2 = dec.lastIndexOf('@');
    if (at2 < 0) return fail('ss', 'bad_payload');
    userinfo = dec.slice(0, at2);
    hostport = dec.slice(at2 + 1);
  }
  const c = userinfo.indexOf(':');
  const colon = hostport.lastIndexOf(':');
  if (c < 0 || colon < 0) return fail('ss', 'bad_payload');
  const m = {
    protocol: 'ss',
    remark,
    server: unbracket(hostport.slice(0, colon)),
    port: parseInt(hostport.slice(colon + 1), 10),
    method: userinfo.slice(0, c),
    password: userinfo.slice(c + 1),
    network: 'tcp',
    security: 'none',
  };
  return finalize(m, raw);
}

function parseSoarProfile(raw) {
  let j;
  try { j = JSON.parse(Buffer.from(raw.slice(7).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch { return fail('soar', 'bad_profile'); }
  const p = j && j.profile, srv = p && p.server;
  const domain = srv && String(srv.domain || '').toLowerCase();
  if (!domain || !/^(?=.{3,253}$)([a-z0-9-]{1,63}\.)+[a-z0-9-]{2,63}$/.test(domain)) return fail('soar', 'bad_domain');
  const key = String(srv.public_key || '');
  if (Buffer.from(key, 'base64').length !== 32) return fail('soar', 'bad_key');
  const resolvers = [];
  for (const x of Array.isArray(p.resolvers) ? p.resolvers : []) {
    const t = String(x).trim(), m = /^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?$/.exec(t);
    if (!m || m[1].split('.').some((n) => Number(n) > 255) || PRIVATE_V4.test(m[1]) || (m[2] && (Number(m[2]) < 1 || Number(m[2]) > 65535))) continue;
    if (!resolvers.includes(t)) resolvers.push(t);
  }
  const st = p.soarSettings || {};
  const discovery = st.discovery === true;
  const shared = Array.isArray(p.resolvers) && p.resolvers.includes('@shared');
  if (!resolvers.length && !discovery && !shared) return fail('soar', 'no_resolvers');
  const cc = /^[A-Za-z]{2}$/.test(st.country || '') ? String(st.country).toUpperCase() : '';
  const m = { protocol: 'masterdns', engine: 'soar', server: domain, port: 0, network: 'dns', security: 'none', domain, key, method: 0, resolvers: resolvers.slice(0, 200), discovery, country: cc, ...(shared ? { shared: true } : {}) };
  m.id = crypto.createHash('sha1').update(raw).digest('hex').slice(0, 12);
  return { ok: true, server: m };
}

/** cottendns:// ، stormdns:// ، masterdns:// با پروفایل base64 (قالب whitedns.profile): {profile:{engine, resolvers, server:{domain, encryption_key, encryption_method}}} */
function parseDnsProfile(raw, engine) {
  const scheme = raw.slice(0, raw.indexOf('://'));
  let j;
  try { j = JSON.parse(Buffer.from(raw.slice(scheme.length + 3).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch { return fail(engine, 'bad_profile'); }
  const p = j && j.profile, srv = p && p.server;
  const domain = srv && String(srv.domain || '').toLowerCase();
  if (!domain) return fail(engine, 'bad_domain');
  const key = String(srv.encryption_key || srv.key || '');
  const method = srv.encryption_method != null ? Number(srv.encryption_method) : srv.method != null ? Number(srv.method) : 1;
  const rs = (Array.isArray(p.resolvers) ? p.resolvers : []).map((x) => String(x).trim()).filter(Boolean);
  const eng = /^(masterdns|cottendns|stormdns)$/.test(String(p.engine || '')) ? String(p.engine) : engine;
  const q = new URLSearchParams({ m: String(Number.isInteger(method) ? method : 1), k: key, r: rs.join(',') });
  const r = parseMasterDns(`masterdns://${domain}?${q}`, eng === 'masterdns' ? 'masterdns' : eng);
  if (r.ok) r.server.id = crypto.createHash('sha1').update(raw).digest('hex').slice(0, 12);
  return r;
}
const B64PROFILE = /^[a-z]+:\/\/[A-Za-z0-9+/_=-]{40,}$/;

// masterdns://DOMAIN?m=METHOD&k=KEY&r=IP1,IP2,...#NAME  (هستهٔ جدا: MasterDnsVPN؛ تونل داخل DNS)
const PRIVATE_V4 = /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
function parseMasterDns(raw, engine = 'masterdns') {
  const u = new URL(raw);
  const domain = u.hostname.toLowerCase();
  if (!/^(?=.{3,253}$)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/.test(domain)) return fail('masterdns', 'bad_domain');
  const method = u.searchParams.has('m') ? Number(u.searchParams.get('m')) : 1;
  if (!Number.isInteger(method) || method < 0 || method > 5) return fail('masterdns', 'bad_method');
  const key = u.searchParams.get('k') || '';
  if (method > 0 && !key) return fail('masterdns', 'missing_key');
  const resolvers = [];
  const shared = /(^|,)@shared(,|$)/.test(String(u.searchParams.get('r') || ''));
  for (const x of String(u.searchParams.get('r') || '').split(',')) {
    const t = x.trim();
    const m = /^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?$/.exec(t);
    if (!m || m[1].split('.').some((n) => Number(n) > 255) || PRIVATE_V4.test(m[1])) continue;
    if (m[2] && (Number(m[2]) < 1 || Number(m[2]) > 65535)) continue;
    if (!resolvers.includes(t)) resolvers.push(t);
  }
  if (!resolvers.length && !shared) return fail('masterdns', 'no_resolvers');
  const maxMode = engine === 'cottendns' && /^(max|cottenmax)$/i.test(u.searchParams.get('mode') || '');
  const m = { ...(maxMode ? { max: true } : {}), protocol: 'masterdns', server: domain, port: 0, network: 'dns', security: 'none', domain, method, key, resolvers: resolvers.slice(0, 200), ...(shared ? { shared: true } : {}), ...(engine !== 'masterdns' ? { engine } : {}) };
  m.id = crypto.createHash('sha1').update(raw).digest('hex').slice(0, 12);
  return { ok: true, server: m };
}

// wireguard://PRIVATEKEY@host:port?publickey=..&address=10.0.0.2/32&mtu=1280&reserved=1,2,3&presharedkey=..#name
const B64_32 = (s) => /^[A-Za-z0-9+/]{43}=$/.test(s || '');
function parseWireguard(raw) {
  const u = new URL(raw.replace(/^wg:\/\//i, 'wireguard://'));
  const secretKey = safeDecode(u.username).replace(/ /g, '+');
  const q = (k) => u.searchParams.get(k) || '';
  const publicKey = (q('publickey') || q('peer_public_key') || q('pbk')).replace(/ /g, '+');
  const psk = q('presharedkey') || q('psk') || '';
  if (!u.hostname || !(Number(u.port) > 0 && Number(u.port) < 65536)) return fail('wireguard', 'bad_address');
  if (!B64_32(secretKey)) return fail('wireguard', 'bad_private_key');
  if (!B64_32(publicKey)) return fail('wireguard', 'bad_public_key');
  const address = (q('address') || q('ip') || '10.0.0.2/32').split(',').map((s) => s.trim()).filter(Boolean).map((s) => (s.includes('/') ? s : s + (s.includes(':') ? '/128' : '/32')));
  const reserved = q('reserved') ? q('reserved').split(',').map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 255) : undefined;
  const mtu = Math.min(Math.max(Number(q('mtu')) || 1280, 576), 1500);
  const m = { protocol: 'wireguard', server: unbracket(u.hostname), port: Number(u.port), network: 'udp', security: 'none', secretKey, publicKey, preSharedKey: psk && B64_32(psk.replace(/ /g, '+')) ? psk.replace(/ /g, '+') : undefined, address, mtu, reserved: reserved && reserved.length === 3 ? reserved : undefined };
  m.id = crypto.createHash('sha1').update(raw).digest('hex').slice(0, 12);
  return { ok: true, server: m };
}

/** فایل .conf وایرگارد (WireGuard رسمی/ وارپ) → لینک wireguard:// */
function looksWgConf(t) { return /^\s*\[Interface\]/im.test(t) && /^\s*\[Peer\]/im.test(t); }
function wgConfToLink(t) {
  const sec = {}; let cur = null;
  for (const line of String(t).split(/\r?\n/)) {
    const h = /^\s*\[(\w+)\]\s*$/.exec(line);
    if (h) { cur = h[1].toLowerCase(); sec[cur] = sec[cur] || {}; continue; }
    const m = /^\s*([A-Za-z]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && cur && !(m[1].toLowerCase() in sec[cur])) sec[cur][m[1].toLowerCase()] = m[2];
  }
  const i = sec.interface || {}, p = sec.peer || {};
  const ep = /^(\[[^\]]+\]|[^:]+):(\d{1,5})$/.exec(p.endpoint || '');
  if (!i.privatekey || !p.publickey || !ep) return null;
  const q = new URLSearchParams({ publickey: p.publickey });
  if (i.address) q.set('address', i.address.replace(/\s+/g, ''));
  if (i.mtu) q.set('mtu', i.mtu);
  if (p.presharedkey) q.set('presharedkey', p.presharedkey);
  return `wireguard://${encodeURIComponent(i.privatekey)}@${ep[1]}:${ep[2]}?${q.toString()}#WireGuard`;
}

// hysteria2://AUTH@host:port?sni=..&insecure=1#name  (obfs پشتیبانی نمی‌شود)
function parseHysteria2(raw) {
  const u = new URL(raw.replace(/^hy2:\/\//i, 'hysteria2://'));
  const obfsType = u.searchParams.get('obfs');
  if (obfsType && (obfsType !== 'salamander' || !u.searchParams.get('obfs-password'))) return fail('hysteria2', 'obfs_not_supported');
  const auth = safeDecode(u.password ? `${u.username}:${u.password}` : u.username);
  const port = Number(u.port || 443);
  if (!u.hostname || !auth || !(port > 0 && port < 65536)) return fail('hysteria2', 'bad_address');
  const m = { protocol: 'hysteria2', server: unbracket(u.hostname), port, password: auth, network: 'hysteria', security: 'tls', sni: u.searchParams.get('sni') || undefined, allowInsecure: u.searchParams.get('insecure') === '1' || u.searchParams.get('allowInsecure') === '1' };
  m.id = crypto.createHash('sha1').update(raw).digest('hex').slice(0, 12);
  // obfs سالامندر را Xray ندارد؛ با sing-box اجرا می‌شود
  if (obfsType) { m.core = 'singbox'; m.obfs = { type: 'salamander', password: u.searchParams.get('obfs-password') }; }
  return { ok: true, server: m };
}


// ---- پروتکل‌هایی که با هستهٔ sing-box اجرا می‌شوند (Xray ندارد) ----
const sbId = (raw) => crypto.createHash('sha1').update(raw).digest('hex').slice(0, 12);
const truthy = (v) => v === '1' || v === 'true';
function sbCommon(u, protocol) {
  const port = Number(u.port || 443);
  const alpn = u.searchParams.get('alpn');
  return { protocol, core: 'singbox', server: unbracket(u.hostname), port, network: protocol === 'anytls' ? 'tcp' : 'udp', security: 'tls', sni: u.searchParams.get('sni') || u.searchParams.get('peer') || undefined, alpn: alpn ? alpn.split(',').map((x) => x.trim()).filter(Boolean) : undefined, allowInsecure: truthy(u.searchParams.get('insecure')) || truthy(u.searchParams.get('allow_insecure')) || truthy(u.searchParams.get('allowInsecure')) };
}
// tuic://UUID:PASSWORD@host:port?congestion_control=bbr&udp_relay_mode=native&alpn=h3&sni=..
function parseTuic(raw) {
  const u = new URL(raw);
  const uuid = safeDecode(u.username), password = safeDecode(u.password);
  if (!/^[0-9a-f-]{32,36}$/i.test(uuid) || !password) return fail('tuic', 'missing_id');
  const m = sbCommon(u, 'tuic');
  if (!m.server || !(m.port > 0 && m.port < 65536)) return fail('tuic', 'bad_address');
  Object.assign(m, { uuid, password, congestion: u.searchParams.get('congestion_control') || undefined, udpRelay: u.searchParams.get('udp_relay_mode') || undefined });
  m.id = sbId(raw);
  return { ok: true, server: m };
}
// anytls://PASSWORD@host:port?sni=..&insecure=1
function parseAnytls(raw) {
  const u = new URL(raw);
  const password = safeDecode(u.password ? `${u.username}:${u.password}` : u.username);
  const m = sbCommon(u, 'anytls');
  if (!password) return fail('anytls', 'missing_password');
  if (!m.server || !(m.port > 0 && m.port < 65536)) return fail('anytls', 'bad_address');
  m.password = password;
  m.id = sbId(raw);
  return { ok: true, server: m };
}
// hysteria://host:port?auth=..&upmbps=..&downmbps=..&peer=..&insecure=1&obfsParam=..  (Hysteria نسخهٔ ۱)
function parseHysteria1(raw) {
  const u = new URL(raw);
  const m = sbCommon(u, 'hysteria');
  const auth = u.searchParams.get('auth') || u.searchParams.get('auth_str') || '';
  if (!m.server || !(m.port > 0 && m.port < 65536)) return fail('hysteria', 'bad_address');
  const num = (k, d) => Math.min(Math.max(Number(u.searchParams.get(k)) || d, 1), 1000);
  Object.assign(m, { auth, up: num('upmbps', 20), down: num('downmbps', 100), obfs: u.searchParams.get('obfsParam') || u.searchParams.get('obfs-password') || undefined });
  m.id = sbId(raw);
  return { ok: true, server: m };
}

// پروفایل OpenVPN (.ovpn، متن چندخطی با گواهی‌های درون‌خطی) → اجرا با کلاینت OpenVPN داخل sing-box.
// پشتیبانی نمی‌شود: tls-auth / tls-crypt، نام‌کاربری/گذرواژه، فایل‌های خارجی گواهی.
const ovBlock = (t, tag) => { const m = new RegExp(`<${tag}>\\s*([\\s\\S]*?)\\s*</${tag}>`, 'i').exec(t); return m ? m[1].split(/\r?\n/).map((x) => x.trim()).filter(Boolean) : null; };
function parseOvpn(text) {
  const t = String(text || '');
  if (t.length > 60000) return fail('openvpn', 'too_large');
  const rem = /^\s*remote\s+([^\s#;]+)\s+(\d{1,5})(?:\s+(udp|tcp)[46]?)?/im.exec(t);
  if (!rem) return fail('openvpn', 'no_remote');
  const proto = (/^\s*proto\s+(udp|tcp)/im.exec(t) || [])[1] || rem[3] || 'udp';
  const ca = ovBlock(t, 'ca');
  if (!ca) return fail('openvpn', 'no_inline_ca');
  if (/<(tls-auth|tls-crypt|tls-crypt-v2)>|^\s*(tls-auth|tls-crypt)\s/im.test(t)) return fail('openvpn', 'tls_wrap_not_supported');
  if (/^\s*auth-user-pass/im.test(t)) return fail('openvpn', 'userpass_not_supported');
  const cert = ovBlock(t, 'cert'), key = ovBlock(t, 'key');
  if (!!cert !== !!key) return fail('openvpn', 'bad_client_cert');
  const port = Number(rem[2]);
  if (!(port > 0 && port < 65536)) return fail('openvpn', 'bad_address');
  const cipher = (/^\s*cipher\s+(\S+)/im.exec(t) || [])[1];
  const m = { protocol: 'openvpn', core: 'singbox', server: rem[1], port, network: proto, security: 'tls', ovpn: { ca, cert: cert || undefined, key: key || undefined, cipher: cipher && /^[A-Za-z0-9-]+$/.test(cipher) ? cipher : undefined } };
  m.id = sbId(t);
  return { ok: true, server: m };
}
// ssh://USER:PASSWORD@host:port  (با هستهٔ sing-box)
function parseSsh(raw) {
  const u = new URL(raw);
  const user = safeDecode(u.username), password = safeDecode(u.password);
  const port = Number(u.port || 22);
  if (!u.hostname || !user || !password || !(port > 0 && port < 65536)) return fail('ssh', 'bad_address');
  const m = { protocol: 'ssh', core: 'singbox', server: unbracket(u.hostname), port, network: 'tcp', security: 'none', user, password };
  m.id = sbId(raw);
  return { ok: true, server: m };
}

// ---- JSON (کانفیگ Xray/V2Ray: outbounds) → لینک‌های استاندارد ----
const qs = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(Array.isArray(v) ? v.join(',') : v)}`).join('&');
function streamQuery(ss) {
  ss = ss || {};
  const net = ss.network || 'tcp', sec = ss.security || 'none';
  const q = { type: net, security: sec };
  const t = ss.tlsSettings || ss.xtlsSettings || {}, r = ss.realitySettings || {};
  if (sec === 'tls') Object.assign(q, { sni: t.serverName, fp: t.fingerprint, alpn: t.alpn, allowInsecure: t.allowInsecure ? '1' : undefined });
  if (sec === 'reality') Object.assign(q, { sni: r.serverName, fp: r.fingerprint, pbk: r.publicKey, sid: r.shortId, spx: r.spiderX });
  if (net === 'ws') { const w = ss.wsSettings || {}; Object.assign(q, { path: w.path, host: (w.headers && (w.headers.Host || w.headers.host)) || w.host }); }
  if (net === 'grpc') Object.assign(q, { serviceName: (ss.grpcSettings || {}).serviceName, mode: (ss.grpcSettings || {}).multiMode ? 'multi' : undefined });
  if (net === 'xhttp' || net === 'splithttp') { const x = ss.xhttpSettings || ss.splithttpSettings || {}; Object.assign(q, { type: 'xhttp', path: x.path, host: x.host, mode: x.mode }); }
  if (net === 'httpupgrade') { const h = ss.httpupgradeSettings || {}; Object.assign(q, { path: h.path, host: h.host }); }
  return q;
}
function outboundToLink(o) {
  const p = String(o.protocol || o.type || '').toLowerCase(), st = o.settings || {};
  const name = encodeURIComponent(o.tag || 'json');
  const host = (h) => (String(h).includes(':') ? `[${h}]` : h);
  if (p === 'vless') {
    const v = (st.vnext || [])[0]; const u = v && (v.users || [])[0]; if (!u) return null;
    return `vless://${u.id}@${host(v.address)}:${v.port}?${qs({ ...streamQuery(o.streamSettings), flow: u.flow, encryption: u.encryption || 'none' })}#${name}`;
  }
  if (p === 'trojan') {
    const v = (st.servers || [])[0]; if (!v) return null;
    return `trojan://${encodeURIComponent(v.password)}@${host(v.address)}:${v.port}?${qs(streamQuery(o.streamSettings))}#${name}`;
  }
  if (p === 'shadowsocks') {
    const v = (st.servers || [])[0]; if (!v || !v.method || !v.password) return null;
    return `ss://${Buffer.from(`${v.method}:${v.password}`).toString('base64')}@${host(v.address)}:${v.port}#${name}`;
  }
  if (p === 'vmess') {
    const v = (st.vnext || [])[0]; const u = v && (v.users || [])[0]; if (!u) return null;
    const q = streamQuery(o.streamSettings);
    const j = { v: '2', ps: o.tag || 'json', add: v.address, port: String(v.port), id: u.id, aid: String(u.alterId || 0), scy: u.security || 'auto', net: q.type, type: 'none', host: q.host || '', path: q.path || q.serviceName || '', tls: q.security === 'tls' ? 'tls' : '', sni: q.sni || '', alpn: Array.isArray(q.alpn) ? q.alpn.join(',') : '', fp: q.fp || '' };
    return 'vmess://' + Buffer.from(JSON.stringify(j)).toString('base64');
  }
  return null;
}
function jsonToLinks(text) {
  let j; try { j = JSON.parse(String(text).trim()); } catch { return []; }
  const out = [];
  const walk = (x, d = 0) => {
    if (!x || d > 4) return;
    if (Array.isArray(x)) return x.forEach((y) => walk(y, d + 1));
    if (typeof x !== 'object') return;
    if (Array.isArray(x.outbounds)) return x.outbounds.forEach((y) => { const l = outboundToLink(y); if (l) out.push(l); });
    if (x.protocol || x.type) { const l = outboundToLink(x); if (l) out.push(l); }
  };
  walk(j);
  return out.slice(0, 500);
}
function parseLink(raw) {
  const line = String(raw || '').trim();
  const scheme = (/^([a-z0-9]+):\/\//i.exec(line) || [])[1];
  if (!scheme) return fail('unknown', 'not_a_link');
  const proto = scheme.toLowerCase();
  try {
    switch (proto) {
      case 'vless':
        return parseVless(line);
      case 'vmess':
        return parseVmess(line);
      case 'trojan':
        return parseTrojan(line);
      case 'ss':
        return parseShadowsocks(line);
      case 'masterdns':
        return B64PROFILE.test(line) ? parseDnsProfile(line, 'masterdns') : parseMasterDns(line);
      case 'cottendns': // CottenDNS و StormDNS: هم‌خانوادهٔ مستر دی‌ان‌اس با همان قالب لینک
        return B64PROFILE.test(line) ? parseDnsProfile(line, 'cottendns') : parseMasterDns(line, 'cottendns');
      case 'stormdns':
        return B64PROFILE.test(line) ? parseDnsProfile(line, 'stormdns') : parseMasterDns(line, 'stormdns');
      case 'soar': {
        // پروفایل Soar اصلی: soar://<base64 JSON با دامنه، کلید عمومی سرور و ریزالورها>
        if (/^soar:\/\/[A-Za-z0-9+/_=-]{40,}$/.test(line)) return parseSoarProfile(line);
        // حالت CottenMax (موتور Soar داخل CottenDNS)؛ همان دامنه و کلید
        const r = parseMasterDns(line.replace(/^soar:/i, 'cottendns:'), 'cottendns');
        if (r.ok) { r.server.max = true; r.server.id = crypto.createHash('sha1').update(line).digest('hex').slice(0, 12); }
        return r;
      }
      case 'wireguard':
      case 'wg':
        return parseWireguard(line);
      case 'hysteria2':
      case 'hy2':
        return parseHysteria2(line);
      case 'ssh':
        return parseSsh(line);
      case 'tuic':
        return parseTuic(line);
      case 'anytls':
        return parseAnytls(line);
      case 'hysteria':
        return parseHysteria1(line);
      case 'ovpn': {
        const r = parseOvpn(Buffer.from(line.slice(7), 'base64').toString('utf8'));
        if (r.ok) r.server.id = sbId(line);
        return r;
      }
      default:
        return fail(proto, 'protocol_not_supported');
    }
  } catch {
    return fail(proto, 'parse_failed');
  }
}

// متن ساب (ساده یا base64) → { servers, skipped }
function extractServers(input) {
  let text = String(input || '').trim();
  if (text && !/:\/\//.test(text)) {
    try {
      const d = b64decode(text.replace(/\s+/g, ''));
      if (/:\/\//.test(d)) text = d;
    } catch {
      /* متن ساده است */
    }
  }
  const servers = [];
  const skipped = {};
  const seen = new Set();
  for (const line of text.split(/\r?\n/)) {
    const l = line.trim();
    if (!/^[a-z0-9]+:\/\//i.test(l)) continue;
    const r = parseLink(l);
    if (r.ok) {
      if (!seen.has(r.server.id)) {
        seen.add(r.server.id);
        r.server.raw = l;
        servers.push(r.server);
      }
    } else {
      const k = `${r.protocol}:${r.reason}`;
      skipped[k] = (skipped[k] || 0) + 1;
    }
  }
  return { servers, skipped };
}

// نسخهٔ بدون اسرار برای رابط کاربری
function toPublic(m) {
  return {
    id: m.id,
    protocol: m.protocol,
    network: m.network,
    security: m.security,
    host: m.server,
    port: m.port,
    ...(m.core ? { core: m.core } : {}),
  };
}

const looksOvpn = (t) => /^\s*remote\s+\S+\s+\d+/im.test(t) && /<ca>/i.test(t);
const toOvpnLink = (t) => 'ovpn://' + Buffer.from(String(t), 'utf8').toString('base64');
module.exports = { looksWgConf, wgConfToLink, jsonToLinks, looksOvpn, toOvpnLink, parseOvpn, parseLink, extractServers, toPublic };
