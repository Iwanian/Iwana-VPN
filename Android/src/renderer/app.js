'use strict';
const $ = (id) => document.getElementById(id);
const fa = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
const ERR = {
  version_blocked: 'این نسخه منسوخ شده است؛ آخرین نسخه را نصب کنید.',
  too_slow: 'همهٔ کانفیگ‌های آزمایش‌شده خیلی کند بودند.',
  need_admin: 'برای تونل کل سیستم برنامه باید با دسترسی ادمین اجرا شود .',
  vpn_denied: 'اجازهٔ VPN داده نشد؛ دوباره «اتصال» را بزنید و در پنجرهٔ اندروید «تأیید» کنید.',
  not_supported_android: 'این قابلیت در نسخهٔ اندروید لازم نیست.',
  root_denied: 'رمز ادمین وارد نشد یا رد شد؛ برای تونل کل سیستم لازم است. دوباره «اتصال» را بزنید.', need_root: 'برای تونل کل سیستم pkexec (بستهٔ polkit) و ip (iproute2) لازم است.',
  tun_setup_failed: 'ساخت تونل سیستم ناموفق بود.', all_dead: 'هیچ‌کدام از کانفیگ‌های آزمایش‌شده سالم نبود. دوباره امتحان کنید یا سرور دیگری را انتخاب کنید.',
  country_unavailable: 'کانفیگ سالمی برای این کشور پیدا نشد. کشور دیگری انتخاب کنید یا بعداً دوباره امتحان کنید.',
  no_servers: 'برای این سرور کانفیگی وجود ندارد. به‌روزرسانی کنید.',
  server_empty: 'در این سرور کانفیگ سالمی پیدا نکردم. سرور دیگری انتخاب کنید یا حالت «خودکار» را بزنید.',
  server_country_miss: 'در این سرور برای کشورهای انتخاب‌شده کانفیگ سالمی پیدا نکردم. کشورها را عوض کنید یا سرور «خودکار» را بزنید.',
  no_traffic: 'اتصال برقرار نشد؛ سرور پاسخ واقعی نداد. دوباره امتحان کنید.',
  core_missing: (document.body.classList.contains('android') ? 'هستهٔ این سرور داخل این APK نیست (ساخت ابری آن را نساخته است).' : 'هستهٔ لازم برای این سرور نصب نیست؛ از تنظیمات › بروزرسانی برنامه نصبش کنید.'), core_failed: 'هسته اجرا نشد.', core_exited: 'هسته به‌طور ناگهانی بسته شد.',
  sub_empty: 'سروری برای نمایش وجود ندارد.', bad_setting: 'مقدار واردشده معتبر نیست.', internal_error: 'خطای داخلی.',
  update_required: 'این نسخه منسوخ شده است؛ نسخهٔ جدید را نصب کنید.', key_required: 'در حال حاضر ورود فقط با کلید ممکن است.', api_unreachable: 'دریافت فهرست از سرور ممکن نشد؛ فهرست ذخیره‌شده نمایش داده می‌شود.',
  bad_resolver: 'آدرس ریزالور معتبر نیست.', ovpn_userpass_not_supported: 'OpenVPN با نام‌کاربری/گذرواژه هنوز پشتیبانی نمی‌شود.', ovpn_tls_wrap_not_supported: 'OpenVPN با tls-auth/tls-crypt هنوز پشتیبانی نمی‌شود.', ovpn_no_inline_ca: 'فایل OpenVPN باید گواهی CA را درون‌خطی (<ca>) داشته باشد.', ovpn_no_remote: 'خط remote در فایل OpenVPN نبود.', no_valid_config: 'در متن کلیپ‌بورد هیچ کانفیگ معتبری پیدا نشد.', bad_sub_url: 'آدرس ساب باید https و یک دامنهٔ معتبر باشد.', sub_fetch_failed: 'دریافت ساب ناموفق بود.', too_many_subs: 'حداکثر ۱۰ ساب مجاز است.', busy: 'هنگام اتصال ممکن نیست؛ ابتدا قطع کنید.',
  daily_limit: 'سهمیهٔ امروزِ این سرور برای کاربر عادی تمام شده است. ساعت ۰۰:۰۰ به وقت تهران دوباره باز می‌شود؛ با کلید پرمیوم بدون محدودیت است.', proxy_set_failed: 'تنظیم پروکسی ویندوز ناموفق بود.',
  invalid_key: 'کلید نامعتبر است.', key_revoked: 'کلید ابطال شده است.', key_expired: 'کلید منقضی شده است.', device_limit: 'این کلید روی حداکثر تعداد دستگاه فعال است؛ از یکی از دستگاه‌ها خارج شوید.',
  new_keys_disabled: 'در حالت فعلی کلید جدید پذیرفته نمی‌شود.', rate_limited: 'تعداد تلاش زیاد است؛ کمی بعد دوباره امتحان کنید.', download_failed: 'دانلود ناموفق بود.', forbidden: 'دسترسی مجاز نیست.'
};
let S = { groups: [], servers: [], meta: {}, status: { phase: 'idle' }, settings: {}, versions: {}, account: {} };
const DNSERR = { dns_slow: 'ریزالورها در زمان مجاز جواب ندادند', timeout: 'ریزالورها یا سرور جواب ندادند (زمان تمام شد)', dns: 'ریزالورها نام سرور را پیدا نکردند', tls: 'اتصال امن (TLS) با آن IP برقرار نشد', reset: 'اتصال به IP پیدا‌شده قطع شد', other: 'خطای شبکه', offline: 'اینترنت قطع است', dns_timeout: 'ریزالور جواب نداد (زمان تمام شد)', dns_unreachable: 'ریزالور در دسترس نیست', dns_no_record: 'رکوردی پیدا نشد', dns_bad_signature: 'امضای پاسخ معتبر نیست (رد شد)', dns_bad_data: 'داده خراب یا دست‌کاری‌شده بود (رد شد)', dns_rollback: 'نسخهٔ قدیمی‌تر از قبلی (رد شد)', dns_expired: 'پاسخ منقضی شده است', dns_not_configured: 'هنوز پارامترهای DNS از سرور گرفته نشده (یک بار با API به‌روز کنید)', dns_no_resolvers: 'ریزالوری وارد نشده', dns_failed: 'خطای نامشخص DNS' };
const NETD = { dns: 'نام سرور پیدا نشد (مشکل DNS یا مسدودبودن دامنه)', timeout: 'پاسخی نرسید (زمان انتظار تمام شد؛ احتمالاً دامنه فیلتر است)', tls: 'اتصال امن برقرار نشد (TLS)', reset: 'اتصال قطع یا رد شد', offline: 'اینترنت دستگاه قطع است', other: 'خطای نامشخص شبکه' };
let tick = null, tick2 = null, adTimer = null, adIdx = 0;

// ---------- پس‌زمینه: فقط ستاره (سه لایهٔ عمق، چشمک، حرکت آرام، شهاب گاه‌به‌گاه) ----------
const LITE = document.body.classList.contains('android'); // موبایل: تعداد ذره کمتر
// ریتم فریم تطبیقی: به‌اندازهٔ نرخ تازه‌سازی صفحه (۹۰ هرتز و بالاتر) روان؛ اگر کشیدن فریم از بودجه بیشتر شد خودکار کم می‌شود تا گوشی ضعیف گیر نکند
const PERF = { level: 0 }; // سطح کاهش جلوه‌ها بر پایهٔ نرخ فریم واقعی (۰ کامل، ۱ سبک، ۲ خیلی سبک)
(function perfMon() {
  let last = 0, acc = 0, n = 0, good = 0;
  const f = (now) => {
    requestAnimationFrame(f);
    if (document.hidden) { last = 0; return; }
    if (last) { const d = now - last; if (d < 250) { acc += d; n++; } }
    last = now;
    if (n >= 45) {
      const avg = acc / n; acc = 0; n = 0;
      if (avg > 28 && PERF.level < 2) { PERF.level++; good = 0; }
      else if (avg < 19 && PERF.level > 0 && ++good >= 5) { PERF.level--; good = 0; }
    }
  };
  requestAnimationFrame(f);
})();
// ---------- نظرسنجی کیفیت اتصال (پنجرهٔ کشویی از بالا) ----------
let fbKey = null, fbT = null;
function askFeedback(st) {
  const bar = $('fb-bar');
  if (st.phase !== 'connected') { clearTimeout(fbT); bar.classList.remove('show'); if (st.phase === 'idle') fbKey = null; return; }
  if (st.activeGroup === 'masterdns') { clearTimeout(fbT); bar.classList.remove('show'); return; }
  if (!st.serverId || !st.since || fbKey === st.since || Date.now() - st.since > 6000 || !window.iwana.feedback) return;
  fbKey = st.since; clearTimeout(fbT);
  fbT = setTimeout(() => { bar.classList.add('show'); }, 4000);
}
function pacer(budgetMs, galaxy) {
  let gap = 0, n = 0, cost = 0, calm = 0;
  return {
    due: (now, last) => now - last >= 0.8 * Math.max(gap, 15, galaxy ? (PERF.level === 2 ? 33 : 0) : (PERF.level >= 1 ? 34 : 0)), // حداکثر ~۶۰ فریم: روان و مناسب گوشی، بدون مصرف اضافه
    note(ms) {
      cost += ms; if (++n < 30) return;
      const avg = cost / n; n = 0; cost = 0;
      if (avg > budgetMs && gap < 34) { gap = gap ? Math.min(34, gap * 2) : 17; calm = 0; }
      else if (avg < budgetMs * 0.5 && gap && ++calm >= 8) { gap = gap > 17 ? Math.round(gap / 2) : 0; calm = 0; }
    },
  };
}
(function stars() {
  const c = $('stars'), g = c.getContext('2d');
  let W = 0, H = 0, layers = [], shoot = null, nextShoot = 4000;
  const TINT = [[255, 255, 255], [255, 238, 205], [190, 215, 255], [255, 205, 230]];
  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, LITE ? 1.5 : 2);
    W = innerWidth; H = innerHeight; c.width = W * dpr; c.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const area = W * H;
    layers = [
      { n: Math.round(area / (LITE ? 6000 : 2600)), r: [0.25, 0.7], v: 2.2, a: 0.55 },
      { n: Math.round(area / (LITE ? 14000 : 7000)), r: [0.5, 1.2], v: 4.5, a: 0.8 },
      { n: Math.round(area / 45000), r: [1.0, 1.7], v: 8, a: 1 },
    ].map((L) => ({ ...L, s: Array.from({ length: L.n }, () => ({ x: Math.random() * W, y: Math.random() * H, r: L.r[0] + Math.random() * (L.r[1] - L.r[0]), p: Math.random() * 6.28, f: 0.5 + Math.random() * 1.6, t: TINT[Math.floor(Math.random() * TINT.length)] })) }));
  };
  size(); addEventListener('resize', size);
  let last = 0, t0 = performance.now();
  const pc = pacer(5);
  const frame = (now) => {
    requestAnimationFrame(frame);
    if (document.hidden || (document.hasFocus() ? !pc.due(now, last) : now - last < 300)) { if (document.hidden) last = now; return; }
    const c0 = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    const T = (now - t0) / 1000;
    g.clearRect(0, 0, W, H);
    for (const L of layers) {
      for (const s of L.s) {
        s.x -= L.v * dt; if (s.x < -3) { s.x += W + 6; s.y = Math.random() * H; }
        const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(T * s.f + s.p));
        const a = L.a * tw, [r, gg, b] = s.t;
        if (s.r > 1.1 && !PERF.level) { // ستارهٔ درشت: هالهٔ نرم
          const gr = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 3.2);
          gr.addColorStop(0, `rgba(${r},${gg},${b},${a * 0.4})`); gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
          g.fillStyle = gr; g.beginPath(); g.arc(s.x, s.y, s.r * 3.2, 0, 6.28); g.fill();
        }
        g.fillStyle = `rgba(${r},${gg},${b},${a})`; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.28); g.fill();
      }
    }
    // شهاب
    nextShoot -= dt * 1000;
    if (!shoot && nextShoot <= 0) { shoot = { x: Math.random() * W * 0.8 + W * 0.2, y: Math.random() * H * 0.35, vx: -(380 + Math.random() * 220), vy: 160 + Math.random() * 100, life: 0 }; nextShoot = 7000 + Math.random() * 9000; }
    if (shoot) {
      shoot.life += dt; shoot.x += shoot.vx * dt; shoot.y += shoot.vy * dt;
      const k = Math.max(0, 1 - shoot.life / 0.9), len = 0.12;
      const gr = g.createLinearGradient(shoot.x, shoot.y, shoot.x - shoot.vx * len, shoot.y - shoot.vy * len);
      gr.addColorStop(0, `rgba(255,245,225,${k})`); gr.addColorStop(1, 'rgba(255,245,225,0)');
      g.strokeStyle = gr; g.lineWidth = 1.6; g.beginPath(); g.moveTo(shoot.x, shoot.y); g.lineTo(shoot.x - shoot.vx * len, shoot.y - shoot.vy * len); g.stroke();
      if (shoot.life > 0.9) shoot = null;
    }
    pc.note(performance.now() - c0);
  };
  requestAnimationFrame(frame);
})();

// ---------- دکمهٔ اتصال: کهکشان مارپیچی (ذره‌ها) ----------
const GAL = {
  idle: { core: [255, 214, 120], mid: [255, 120, 70], edge: [130, 90, 255], speed: 0.12, glow: 1 },
  connecting: { core: [190, 235, 255], mid: [90, 170, 255], edge: [150, 110, 255], speed: 0.9, glow: 1.15 },
  connected: { core: [200, 255, 240], mid: [60, 230, 190], edge: [70, 150, 255], speed: 0.2, glow: 1.3 },
  disconnecting: { core: [255, 214, 120], mid: [255, 120, 70], edge: [130, 90, 255], speed: 0.5, glow: 0.9 },
  error: { core: [255, 200, 210], mid: [255, 80, 130], edge: [150, 70, 200], speed: 0.05, glow: 0.9 },
};

// ---- ظاهر اپلیکیشن (ذخیره در مرورگر خود برنامه؛ پیش‌فرض = همین ظاهر فعلی)
const LOOK_DEF = { btn: 'circle', theme: 'dark', colors: {}, bg: 'stars', noanim: false, size: 100, order: ['hero', 'servers', 'ad', 'add'], homeAdd: false, lookShow: true };
const PH_DEF = { idle: '#FFB23E', connecting: '#4FB6FF', connected: '#3CEFC0', error: '#FF4F82' };
let LOOK = { ...LOOK_DEF, colors: {} };
try { const j = JSON.parse(localStorage.getItem('iwana.look') || 'null'); if (j && typeof j === 'object') LOOK = { btn: j.btn === 'gal' ? 'gal' : 'circle', theme: j.theme === 'light' ? 'light' : 'dark', colors: j.colors && typeof j.colors === 'object' ? j.colors : {} }; } catch (e) { /* بدون ذخیره */ }
try { const j = JSON.parse(localStorage.getItem('iwana.look') || 'null'); if (j && typeof j === 'object') {
  LOOK.bg = ['stars', 'plain'].includes(j.bg) ? j.bg : 'stars'; LOOK.noanim = !!j.noanim; LOOK.size = Math.min(150, Math.max(80, Number(j.size) || 100));
  LOOK.homeAdd = j.homeAdd === true; LOOK.lookShow = true;
  const base = ['hero', 'servers', 'ad', 'add']; LOOK.order = Array.isArray(j.order) && base.every((k) => j.order.includes(k)) && j.order.length === 4 ? j.order : base;
} } catch (e) { /* ignore */ }
const saveLook = () => { try { localStorage.setItem('iwana.look', JSON.stringify(LOOK)); } catch (e) { /* ignore */ } };
const hexRgb = (h) => { const m = /^#([0-9a-f]{6})$/i.exec(h || ''); return m ? [0, 2, 4].map((i) => parseInt(m[1].substr(i, 2), 16)) : null; };
const lerpC = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
function palFor(ph) {
  const rgb = hexRgb(LOOK.colors[ph]);
  const base = GAL[ph] || GAL.idle;
  if (!rgb) return base;
  return { ...base, core: lerpC(rgb, [255, 255, 255], 0.55), mid: rgb, edge: lerpC(rgb, [130, 90, 255], 0.5) };
}
function makeGalaxy(c, animated, phaseFn) {
  const ctl = { stop: false };
  const g = c.getContext('2d');
  const S = c.width, C = S / 2, R = S * 0.46;
  const arms = 2, P = [];
  for (let k = 0; k < arms; k++) for (let i = 0; i < (LITE ? 420 : 900); i++) {
    const t = Math.pow(Math.random(), 0.8);
    const ang = (k * Math.PI * 2) / arms + t * 3.4 * Math.PI + (Math.random() - 0.5) * (0.5 + t * 0.35);
    const rad = t * R * (0.97 + Math.random() * 0.1) + Math.random() * 6;
    P.push({ t, ang, rad, sz: 0.9 + Math.random() * (2.3 - t), b: 0.35 + Math.random() * 0.65, ph: Math.random() * 6.28 });
  }
  for (let i = 0; i < (LITE ? 180 : 420); i++) { const t = Math.pow(Math.random(), 1.8) * 0.5; P.push({ t, ang: Math.random() * 6.28, rad: t * R, sz: 0.7 + Math.random() * 1.4, b: 0.5 + Math.random() * 0.5, ph: Math.random() * 6.28 }); } // هستهٔ متراکم
  for (const p of P) p.bk = Math.min(15, Math.floor(p.t * 16)); // دسته‌بندی رنگ: بدون ساخت رشته/آرایهٔ جدید برای هر ذره در هر فریم
  P.sort((a, b) => a.bk - b.bk);
  let rot = 0, last = 0, cur = { ...GAL.idle }, flat = 0.8;
  const pc = pacer(7, true);
  const mix = (a, b, k) => a + (b - a) * k;
  const col = (pal, t) => (t < 0.5 ? pal.core.map((v, i) => mix(v, pal.mid[i], t / 0.5)) : pal.mid.map((v, i) => mix(v, pal.edge[i], (t - 0.5) / 0.5)));
  const frame = (now) => {
    if (ctl.stop) return;
    if (animated) requestAnimationFrame(frame);
    if (document.hidden || (document.hasFocus() ? !pc.due(now, last) : now - last < 300)) { if (document.hidden) last = now; return; }
    const c0 = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    const tgt = palFor(phaseFn ? phaseFn() : 'idle');
    const k = Math.min(1, dt * 3);
    for (const key of ['core', 'mid', 'edge']) cur[key] = cur[key].map((v, i) => mix(v, tgt[key][i], k));
    cur.speed = mix(cur.speed, tgt.speed, k); cur.glow = mix(cur.glow, tgt.glow, k);
    rot += cur.speed * dt;
    g.clearRect(0, 0, S, S);
    g.globalCompositeOperation = 'lighter';
    // هالهٔ نرم
    const halo = g.createRadialGradient(C, C, 0, C, C, R);
    const [hr, hg, hb] = cur.mid;
    halo.addColorStop(0, `rgba(${cur.core.map(Math.round)},${0.5 * cur.glow})`); halo.addColorStop(0.35, `rgba(${Math.round(hr)},${Math.round(hg)},${Math.round(hb)},${0.18 * cur.glow})`); halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(C, C, R, 0, 6.28); g.fill();
    const T = now / 1000;
    const BC = [];
    for (let i = 0; i < 16; i++) { const [r, gg, b] = col(cur, (i + 0.5) / 16); BC.push(`rgb(${r | 0},${gg | 0},${b | 0})`); }
    let lastBk = -1;
    for (const p of P) {
      const a = p.ang + rot * (1.6 - p.t); // چرخش دیفرانسیلی: مرکز سریع‌تر
      const x = C + Math.cos(a) * p.rad, y = C + Math.sin(a) * p.rad * flat;
      const tw = 0.7 + 0.3 * Math.sin(T * 2 + p.ph);
      if (p.bk !== lastBk) { g.fillStyle = BC[p.bk]; lastBk = p.bk; }
      g.globalAlpha = Math.min(1, p.b * tw * (0.55 + (1 - p.t) * 0.7));
      g.beginPath(); g.arc(x, y, p.sz, 0, 6.28); g.fill();
    }
    g.globalAlpha = 1;
    // درخشش هسته
    const cg = g.createRadialGradient(C, C, 0, C, C, R * 0.28);
    cg.addColorStop(0, `rgba(255,250,235,${0.85 * cur.glow})`); cg.addColorStop(0.4, `rgba(${cur.core.map(Math.round)},${0.4 * cur.glow})`); cg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = cg; g.beginPath(); g.arc(C, C, R * 0.28, 0, 6.28); g.fill();
    g.globalCompositeOperation = 'source-over';
    pc.note(performance.now() - c0);
  };
  if (animated) requestAnimationFrame(frame); else frame(1000);
  return ctl;
}

let btnGal = null;
const BLK = { hero: 'blk-hero', servers: 'blk-servers', ad: 'ad', add: 'blk-add' };
const BLK_NAME = { hero: 'دکمهٔ اتصال و وضعیت', servers: 'انتخاب سرور', ad: 'بنر', add: 'دکمه‌های افزودن کانفیگ/ساب' };
function applyLayout() {
  // اندازهٔ دکمه با zoom تغییر می‌کند (چیدمان هم جابه‌جا می‌شود و متن وضعیت روی دکمه نمی‌افتد) و از عرض صفحه بیرون نمی‌زند
  $('blk-add').hidden = !LOOK.homeAdd; if (!LOOK.homeAdd) $('home-toast').hidden = true;
  document.body.classList.toggle('bg-plain', LOOK.bg === 'plain');
  document.body.classList.toggle('noanim', !!LOOK.noanim);
  $('look-noanim').checked = !!LOOK.noanim;
  $('opt-homeadd').checked = !!LOOK.homeAdd;
  document.querySelectorAll('#look-bg button').forEach((b) => b.classList.toggle('on', b.dataset.v === LOOK.bg));
}
function applyLook() {
  applyLayout();
  document.documentElement.dataset.theme = LOOK.theme;
  document.body.classList.toggle('look-gal', LOOK.btn === 'gal');
  if (LOOK.btn !== 'gal' && btnGal) { btnGal.stop = true; btnGal = null; }
  if (LOOK.btn === 'gal' && !btnGal) btnGal = makeGalaxy($('pgal'), true, () => (S.status && GAL[S.status.phase] ? S.status.phase : 'idle'));
  const pw = $('power'), ph = S.status && S.status.phase ? S.status.phase : 'idle', rgb = hexRgb(LOOK.colors[ph]);
  pw.style.color = rgb ? `rgb(${lerpC(rgb, LOOK.theme === 'light' ? [0, 0, 0] : [255, 255, 255], LOOK.theme === 'light' ? 0.15 : 0.6)})` : '';
  pw.style.borderColor = rgb && LOOK.btn !== 'gal' ? `rgba(${rgb},.7)` : '';
  pw.style.boxShadow = rgb && LOOK.btn !== 'gal' ? `0 0 40px rgba(${rgb},.5),inset 0 2px 14px rgba(255,255,255,.28),inset 0 -10px 26px rgba(${rgb},.2)` : '';
  document.querySelectorAll('#look-btn button').forEach((b) => b.classList.toggle('on', b.dataset.v === LOOK.btn));
  document.querySelectorAll('#look-theme button').forEach((b) => b.classList.toggle('on', b.dataset.v === LOOK.theme));
  document.querySelectorAll('.colrow input').forEach((i) => { if (document.activeElement !== i) i.value = LOOK.colors[i.dataset.ph] || PH_DEF[i.dataset.ph]; });
}
document.querySelectorAll('#look-btn button').forEach((b) => (b.onclick = () => { LOOK.btn = b.dataset.v; saveLook(); applyLook(); }));
document.querySelectorAll('#look-theme button').forEach((b) => (b.onclick = () => { LOOK.theme = b.dataset.v; saveLook(); applyLook(); }));
document.querySelectorAll('.colrow input').forEach((i) => (i.oninput = () => { LOOK.colors[i.dataset.ph] = i.value; saveLook(); applyLook(); }));
$('look-reset').onclick = () => { LOOK = { ...LOOK_DEF, colors: {}, order: LOOK_DEF.order.slice() }; saveLook(); applyLook(); };
document.querySelectorAll('#look-bg button').forEach((b) => (b.onclick = () => { LOOK.bg = b.dataset.v; saveLook(); applyLook(); }));
$('look-noanim').onchange = (e) => { LOOK.noanim = e.target.checked; saveLook(); applyLook(); };
$('opt-homeadd').onchange = (e) => { LOOK.homeAdd = e.target.checked; saveLook(); applyLayout(); };

applyLook();

const fmtSize = (n) => (n > 1048576 ? fa((n / 1048576).toFixed(1)) + ' مگابایت' : fa(Math.max(1, Math.round(n / 1024))) + ' کیلوبایت');

let ddOpen = false;
// پرچم‌ها را در پس‌زمینه از قبل بارگذاری می‌کنیم تا فهرست کشورها فوری نمایش داده شود
setTimeout(() => { const l = (typeof COUNTRIES !== 'undefined' ? COUNTRIES : []).slice(); const step = () => { const c = l.shift(); if (!c) return; const i = new Image(); i.decoding = 'async'; i.src = `../../assets/flags/${c.toLowerCase()}.svg`; setTimeout(step, 12); }; step(); }, 0);
function ddHint() { const u = $('groups'); u.classList.toggle('more', !u.hidden && u.scrollHeight > u.clientHeight + 6 && u.scrollTop + u.clientHeight < u.scrollHeight - 8); }
$('groups').addEventListener('scroll', ddHint);
function setDd(open) { ddOpen = open; $('groups').hidden = !open; if (open) { $('groups').scrollTop = 0; requestAnimationFrame(ddHint); } $('dd-btn').setAttribute('aria-expanded', String(open)); }
function renderGroups() {
  const ul = $('groups');
  ul.textContent = '';
  const cur = S.groups.find((g) => g.id === S.settings.group);
  $('dd-name').textContent = cur ? cur.label : (S.groups.length ? S.groups[0].label : 'هنوز سروری دریافت نشده');
  $('dd-sub').textContent = '';
  const busy = ['connecting', 'connected', 'disconnecting'].includes(S.status.phase);
  $('dd-btn').disabled = !S.groups.length;
  S.groups.forEach((gp) => {
    const li = document.createElement('li');
    const sel = S.settings.group === gp.id;
    li.className = 'grp' + (sel ? ' sel' : '') + (S.status.phase === 'connected' && sel ? ' active' : '');
    li.setAttribute('role', 'option');
    const radio = document.createElement('span'); radio.className = 'radio';
    const info = document.createElement('div'); info.className = 'info';
    const name = document.createElement('div'); name.className = 'name'; name.textContent = gp.label;
    info.append(name);
    li.append(radio, info);
    li.onclick = async () => {
      if (busy) return;
      setDd(false);
      const r = await window.iwana.setSettings({ group: gp.id });
      if (r.ok) { S.settings = r.data; renderGroups(); renderStatus(); }
    };
    ul.append(li);
  });
}


function renderStatus() {
  const st = S.status, p = st.phase;
  $('power').dataset.phase = p;
  if (typeof applyLook === 'function' && (LOOK.btn === 'gal' || Object.keys(LOOK.colors).length)) applyLook();
  const gp = S.groups.find((x) => x.id === S.settings.group);
  const T = {
    idle: ['قطع', gp ? `سرور انتخابی: ${gp.label}` : 'یک سرور انتخاب کنید'],
    connecting: ['در حال اتصال…', gp ? gp.label : ''],
    connected: ['متصل', ((S.groups.find((x) => x.id === st.activeGroup) || gp || {}).label) || ''],
    disconnecting: ['در حال قطع…', ''],
    error: ['ناموفق', (ERR[st.error] || ERR.internal_error) + (st.detail ? ' (' + st.detail + ')' : '')]
  }[p];
  if (p === 'idle' && st.notice === 'session_ended') T[1] = 'زمان این اتصال تمام شد؛ دوباره وصل شوید یا کلید پرمیوم وارد کنید.';
  const wants = Array.isArray(S.settings.countries) ? S.settings.countries : [];
  const want = wants[0] || null;
  let flagCc = null;
  if (p === 'connected' && st.region) { T[1] = 'اتصال به کشور ' + cname(st.region) + (T[1] ? ' · سرور ' + T[1] : ''); flagCc = st.region; }
  else if ((p === 'connecting' || p === 'idle') && want) { T[1] = 'اتصال به کشور ' + wants.map(cname).join('، '); flagCc = wants.length === 1 ? want : null; }
  if (p === 'connected' && st.fromGroup) { const fg = S.groups.find((x) => x.id === st.fromGroup); T[1] += ` (در «${fg ? fg.label : 'سرور انتخابی'}» کانفیگ سالمی پیدا نشد${st.fromWhy ? ' — دلیل: ' + (ERR[st.fromWhy.code] || st.fromWhy.code || '') + (st.fromWhy.detail ? ' | ' + st.fromWhy.detail : '') : ''})`; }
    setFlag(flagCc);
  { const cf = $('cflag'), ct = $('ctxt'); ct.textContent = wants.length > 1 ? fa(wants.length) + ' کشور' : want ? cname(want) : 'کشورها'; if (wants.length === 1) { cf.src = `../../assets/flags/${want.toLowerCase()}.svg`; cf.hidden = false; } else cf.hidden = true; }
  $('status-title').textContent = T[0]; $('status-sub').textContent = T[1];
  { const ip = $('status-ip'); ip.hidden = !(p === 'connected' && st.ping); ip.textContent = st.ping ? 'پینگ: ' + fa(st.ping) + ' ms' : ''; if (st.ping) ip.dataset.q = st.ping < 350 ? 'great' : st.ping < 700 ? 'good' : st.ping < 1000 ? 'ok' : 'bad'; else delete ip.dataset.q;
    // لینوکس: اگر پروکسی سیستم تنظیم نشد (دسکتاپ ناشناخته)، آدرس را نشان می‌دهیم تا کاربر دستی وارد کند
    if (p === 'connected' && st.proxy && !st.proxy.system) { ip.hidden = false; ip.textContent += (ip.textContent ? ' — ' : '') + 'پروکسی: ' + st.proxy.http + ' (SOCKS5: ' + st.proxy.socks + ')'; ip.style.direction = 'ltr'; } }
  clearInterval(tick); clearInterval(tick2);
  askFeedback(st);
  const tm = $('timer');
  if (p === 'connected' && st.since) {
    tm.hidden = false;
    const f = () => { const s = Math.floor((Date.now() - st.since) / 1000); const z = (n) => fa(String(n).padStart(2, '0')); tm.textContent = `${z(Math.floor(s / 3600))}:${z(Math.floor(s / 60) % 60)}:${z(s % 60)}`; };
    f(); tick = setInterval(() => { if (!document.hidden) f(); }, 1000);
  } else tm.hidden = true;
  const ln = $('limit-note');
  if (p === 'connected' && st.limitEndsAt) {
    ln.hidden = false;
    const g = () => { const s = Math.max(0, Math.floor((st.limitEndsAt - Date.now()) / 1000)); ln.textContent = `باقی‌ماندهٔ این اتصال: ${fa(String(Math.floor(s / 60)).padStart(2, '0'))}:${fa(String(s % 60).padStart(2, '0'))} (کاربر عادی؛ بعد از پایان می‌توانید دوباره وصل شوید)`; };
    g(); tick2 = setInterval(g, 1000);
  } else ln.hidden = true;
  renderGroups();
}

function renderMeta() {
  const n = $('notice'), e = S.meta && S.meta.error;
  n.hidden = !e; n.className = 'notice' + (e ? '' : ' info');
  if (e) n.textContent = (ERR[e] || ERR.api_unreachable) + (S.meta.detail ? ' — ' + (NETD[S.meta.detail] || (/^http_/.test(S.meta.detail) ? 'پاسخ ' + fa(S.meta.detail.slice(5)) + ' از سرور' : S.meta.detail)) : '');
  if (!e && S.meta && S.meta.source === 'dns' && S.settings.updateMode) { n.hidden = false; n.textContent = 'فهرست از طریق DNS دریافت شد.'; }
  else if (!e && S.meta && S.meta.dnsNote) { n.hidden = false; n.textContent = 'DNS ناموفق بود (' + (DNSERR[S.meta.dnsNote] || S.meta.dnsNote) + ')؛ از API دریافت شد.'; }
  const rb = $('btn-refresh'), on = !!(S.meta && S.meta.refreshing);
  rb.classList.toggle('busy', on); rb.querySelector('.spin').hidden = !on; $('refresh-txt').textContent = on ? 'در حال بررسی…' : 'به‌روزرسانی';
}

function renderAccount() {
  $('gate').hidden = !(S.gate && S.gate.blocked);
  const a = S.account || {};
  const u = a.update;
  $('update').hidden = !(u && u.required);
  if (u && u.required) { $('update-msg').textContent = u.message || ERR.update_required; $('update-btn').hidden = !u.url; $('update-btn').onclick = () => window.iwana.openLink(u.url); }
  clearInterval(adTimer);
  const ad = $('ad'), items = (a.ads && a.ads.items) || [];
  if (items.length) {
    const show = () => { const it = items[adIdx++ % items.length]; ad.hidden = false; $('ad-title').textContent = it.title || ''; $('ad-text').textContent = it.text || ''; const im = $('ad-img'); if (it.image && /^data:image\//.test(it.image)) { im.src = it.image; im.hidden = false; } else im.hidden = true; ad.onclick = (e) => { e.preventDefault(); if (it.link) window.iwana.openLink(it.link); }; };
    show(); if (items.length > 1) adTimer = setInterval(show, Math.max(2, a.ads.interval_seconds || 3) * 1000);
  } else ad.hidden = true;
}

const COUNTRIES = ['DE','NL','FR','GB','US','CA','SE','FI','CH','AT','NO','DK','ES','IT','PL','CZ','RO','BG','TR','AE','JP','SG','HK','KR','AU','LT','LV','EE','IE','BE','PT','UA','AM','GE','HU','GR','LU','IS','SK','SI','HR','RS','MD','IN','BR','RU','CY','MT','MK','ME','BA','AL','AZ','BY','KZ','UZ','LI','QA','SA','KW','BH','OM','JO','LB','EG','MA','TN','ZA','NG','KE','PK','BD','LK','TH','MY','ID','VN','PH','TW','CN','MN','NZ','MX','AR','CL','CO','PE','CR','PA','UY'];
let dn = null; try { dn = new Intl.DisplayNames(['fa'], { type: 'region' }); } catch { /* بدون نام فارسی */ }
const cname = (cc) => { try { return (dn && dn.of(cc)) || cc; } catch { return cc; } };
function buildCountries() {
  const box = $('c-list'); box.textContent = '';
  const cur = () => (Array.isArray(S.settings.countries) ? S.settings.countries : []);
  const save = async (list) => { const r = await window.iwana.setSettings({ countries: list }); if (r.ok) { S.settings = r.data; renderStatus(); buildCountries(); } };
  const add = (cc, name) => {
    const on = cc ? cur().includes(cc) : !cur().length;
    const b = document.createElement('button'); b.className = 'citem' + (on ? ' on' : '');
    if (cc) { const i = document.createElement('img'); i.className = 'flag'; i.alt = ''; i.src = `../../assets/flags/${cc.toLowerCase()}.svg`; b.append(i); }
    const t = document.createElement('span'); t.textContent = (on && cc ? '✓ ' : '') + name; b.append(t);
    b.onclick = () => save(!cc ? [] : on ? cur().filter((x) => x !== cc) : [...cur(), cc]);
    box.append(b);
  };
  add('', 'مهم نیست!');
  COUNTRIES.map((c) => [c, cname(c)]).sort((a, b) => a[1].localeCompare(b[1], 'fa')).forEach(([c, n]) => add(c, n));
}
function setFlag(cc) { const f = $('flag'); if (cc && COUNTRIES.includes(cc)) { f.src = `../../assets/flags/${cc.toLowerCase()}.svg`; f.hidden = false; } else f.hidden = true; }
const fmtBytes = (n) => { n = n || 0; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return fa((i ? n.toFixed(1) : Math.round(n))) + ' ' + u[i]; };
const fmtDur = (s) => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? fa(h) + ' ساعت و ' + fa(m) + ' دقیقه' : fa(m) + ' دقیقه'; };
function renderUsage() {
  const box = $('usage-box'), u = S.usage; box.textContent = '';
  if (!u) return;
  const rows = [['', 'مدت', 'حجم'], ['ساعت جاری', u.hour], ['۲۴ ساعت اخیر', u.last24h], ['امروز', u.day], ['۷ روز اخیر (هفته)', u.week], ['ماه جاری', u.month], ['۳۰ روز اخیر', u.last30d]];
  rows.forEach((r, i) => {
    const d = document.createElement('div'); d.className = 'u' + (i ? '' : ' h');
    const cells = i ? [r[0], fmtDur(r[1].sec), fmtBytes(r[1].up + r[1].dn)] : r;
    cells.forEach((c, k) => { const s = document.createElement(i && k === 0 ? 'b' : 'span'); s.textContent = c; d.append(s); });
    box.append(d);
  });
  renderCharts();
}
function drawBars(cv, items, fmtLabel) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, cs = getComputedStyle(document.documentElement);
  const accent = (cs.getPropertyValue('--gold') || '#FFB23E').trim(), mut = (cs.getPropertyValue('--muted') || '#8a8fa8').trim() || '#8a8fa8';
  g.clearRect(0, 0, W, H);
  const max = Math.max(1, ...items.map((x) => x.b)), padB = 22, padT = 16, bw = W / items.length;
  g.fillStyle = mut; g.font = '12px Vazirmatn, sans-serif'; g.textAlign = 'left'; g.fillText(fmtBytes(max), 2, 11);
  items.forEach((x, i) => {
    const h = Math.max(x.b ? 2 : 0, ((H - padB - padT) * x.b) / max);
    g.fillStyle = accent; g.globalAlpha = x.b ? 0.9 : 0.25;
    g.fillRect(i * bw + bw * 0.18, H - padB - (x.b ? h : 1), bw * 0.64, x.b ? h : 1);
    g.globalAlpha = 1;
    const lab = fmtLabel(x, i); if (lab) { g.fillStyle = mut; g.textAlign = 'center'; g.fillText(lab, i * bw + bw / 2, H - 6); }
  });
}
function renderCharts() {
  const u = S.usage; if (!u || !u.hours) return;
  drawBars($('ch-h'), u.hours, (x, i) => (i % 4 === 3 ? fa(x.k.slice(11)) : ''));
  drawBars($('ch-d'), u.days, (x, i) => (i % 5 === 4 ? fa(x.k.slice(8)) : ''));
}
function renderSplit() {
  $('opt-kill').checked = !!S.settings.killSwitch; $('opt-auto').checked = !!S.settings.autoSwitch;
  $('opt-exit').checked = S.settings.exitOnDisconnect !== false; $('opt-iran').checked = S.settings.bypassIran !== false;
  const sp = S.settings.split || { mode: 'all', apps: [] };
  $('split-sel').value = sp.mode;
  $('split-apps').hidden = sp.mode === 'all';
  $('split-hint').textContent = sp.mode === 'only' ? 'فقط ترافیک این برنامه‌ها از تونل می‌گذرد و بقیه مستقیم می‌روند.' : 'ترافیک این برنامه‌ها مستقیم می‌رود (بدون تونل) و بقیه از تونل می‌گذرند.';
  const list = $('app-list'); list.textContent = '';
  if (!sp.apps.length) { const e = document.createElement('span'); e.textContent = 'هنوز برنامه‌ای انتخاب نشده'; list.append(e); }
  sp.apps.forEach((n) => { const s = document.createElement('span'); s.textContent = n; if (window.iwana.appInfo) window.iwana.appInfo(n).then((r) => { if (r.ok && r.data && r.data.label) { s.firstChild.textContent = r.data.label + ' '; if (r.data.icon) { const im = document.createElement('img'); im.src = 'data:image/png;base64,' + r.data.icon; im.width = im.height = 22; im.style.cssText = 'vertical-align:middle;border-radius:5px;margin-inline-end:6px'; s.prepend(im); } } }); const x = document.createElement('b'); x.textContent = '✕'; x.onclick = () => saveSplit({ ...sp, apps: sp.apps.filter((a) => a !== n) }); s.append(x); list.append(s); });
  $('app-ver').textContent = `نسخهٔ فعلی برنامه: ${fa(S.versions.app || '')}`;
  $('upd-sel').value = S.settings.updateMode || 'api';
  $('tun-box').hidden = (S.settings.updateMode || 'api') !== 'tunnel';
  if (document.activeElement !== $('tun-link')) $('tun-link').value = S.settings.updateTunnel || '';
  if (document.activeElement !== $('tun-res')) $('tun-res').value = (S.settings.updateTunnelRes || []).join('\n');
  if (S.versions.coreText) $('core-info').textContent = S.versions.coreText; else $('core-info').textContent = `Xray: ${S.versions.core ? fa(S.versions.core) : 'نامشخص'}${S.versions.tags && S.versions.tags.xray ? ' (به‌روزشده)' : ' (داخلی)'} · MasterDns: ${S.versions.tags && S.versions.tags.masterdns ? fa(S.versions.tags.masterdns) + ' (به‌روزشده)' : 'داخلی'} · StormDNS: ${S.versions.tags && S.versions.tags.stormdns ? fa(S.versions.tags.stormdns) : 'داخلی'} · CottenDNS: ${S.versions.tags && S.versions.tags.cottendns ? fa(S.versions.tags.cottendns) : 'داخلی'}`;
}
async function saveSplit(sp) { const r = await window.iwana.setSettings({ split: sp }); if (r.ok) { S.settings = r.data; renderSplit(); } }
const LINK_RE = /^(.*?)\s*\|\s*(https:\/\/\S+)\s*$/;
async function renderResources() {
  const box = $('resources'); box.textContent = 'در حال دریافت…';
  const r = await window.iwana.resources();
  box.textContent = '';
  const text = r.ok ? String(r.data || '').trim() : '';
  if (!text) { box.textContent = r.ok ? 'پس از اولین اتصال، محتوا دریافت و نمایش داده می‌شود.' : (ERR.api_unreachable); return; }
  const INL = /([^\s()][^()\n]*?)\(\s*(https:\/\/[^\s)]+)\s*\)/g;
  text.split('\n').forEach((line) => {
    const m = LINK_RE.exec(line);
    if (m) { const href = m[2]; const a = document.createElement('a'); a.textContent = m[1] || href; a.onclick = () => window.iwana.openLink(href); box.append(a); }
    else {
      let last = 0, mm; INL.lastIndex = 0;
      while ((mm = INL.exec(line))) {
        if (mm.index > last) box.append(document.createTextNode(line.slice(last, mm.index)));
        const href = mm[2]; const a = document.createElement('a'); a.textContent = mm[1]; a.onclick = () => window.iwana.openLink(href); box.append(a);
        last = mm.index + mm[0].length;
      }
      if (last < line.length) box.append(document.createTextNode(line.slice(last)));
    }
    box.append(document.createElement('br'));
  });
}

function renderAll() {
  $('about').textContent = `Iwana VPN نسخهٔ ${fa(S.versions.app || '')}`;
  renderAccount(); renderMeta(); renderStatus(); renderSplit(); renderUsage();
}

function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, 4500); }
async function renderMy() {
  const box = $('my-list'); box.textContent = '';
  const r = await window.iwana.customList();
  const list = r.ok ? r.data : [];
  if (!list.length) { box.textContent = 'هنوز چیزی اضافه نکرده‌اید. از صفحهٔ اصلی «افزودن از کلیپ‌بورد» یا «افزودن ساب» را بزنید.'; box.className = 'my muted'; return; }
  box.className = 'my';
  list.forEach((g) => {
    const d = document.createElement('div'); d.className = 'it'; d.style.flexWrap = 'wrap';
    const s = document.createElement('span'); s.textContent = `${g.label} (${fa(String(g.count))})`; s.style.flex = '1';
    const mk = (t, fn) => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = t; b.onclick = fn; return b; };
    const det = document.createElement('div'); det.style.cssText = 'width:100%;display:none;margin-top:6px'; 
    const open = mk('مدیریت', async () => {
      if (det.style.display === 'block') { det.style.display = 'none'; return; }
      det.textContent = ''; det.style.display = 'block';
      const dr = await window.iwana.customDetail(g.id); const rows = dr.ok ? dr.data : [];
      if (g.id !== 'my') {
        const inp = document.createElement('input'); inp.value = g.label; inp.maxLength = 40; inp.style.cssText = 'width:60%;margin:0 0 6px';
        det.append(inp, mk('تغییر نام', async () => { await window.iwana.customRename(g.id, inp.value); renderMy(); }), mk('بروزرسانی', async () => { toast('در حال بروزرسانی…'); await window.iwana.customRefresh(); renderMy(); }));
      }
      rows.forEach((c) => { const r = document.createElement('div'); r.className = 'it'; const n = document.createElement('span'); n.textContent = c.name; r.append(n, mk('حذف', async () => { await window.iwana.customRemoveLine(g.id, c.i); renderMy(); })); det.append(r); });
      if (!rows.length) det.append(document.createTextNode('خالی است.'));
    });
    d.append(s, open, mk('حذف همه', async () => { await window.iwana.customRemove(g.id); renderMy(); }), det); box.append(d);
  });
}

async function load() {
  const r = await window.iwana.getState();
  if (r.ok) { S = { ...S, ...r.data }; renderAll(); }
}

$('power').onclick = () => (['connected', 'connecting'].includes(S.status.phase) ? window.iwana.disconnect() : window.iwana.connect(S.settings.group));
$('btn-refresh').onclick = () => window.iwana.refresh();
$('dd-btn').onclick = (e) => { e.stopPropagation(); setDd(!ddOpen); };
document.addEventListener('click', () => { if (ddOpen) setDd(false); });
const IS_WIN = !/linux|android/i.test(navigator.userAgent);
const PAGES = ['pg-look', 'view-home', 'view-settings', 'pg-split', 'pg-servers', 'pg-mine', 'pg-app', 'pg-after', 'pg-usage', 'pg-res'];
const show = (id) => { for (const v of PAGES) $(v).hidden = v !== id; window.scrollTo(0, 0); };
document.querySelectorAll('.tile').forEach((t) => (t.onclick = () => { show(t.dataset.page); if (t.dataset.page === 'pg-res') renderResources(); if (t.dataset.page === 'pg-mine') renderMy(); }));
document.querySelectorAll('.pback').forEach((b) => (b.onclick = () => show('view-settings')));
$('btn-settings').onclick = () => show('view-settings');
$('btn-back').onclick = () => show('view-home');
$('split-sel').onchange = (e) => saveSplit({ ...(S.settings.split || { apps: [] }), mode: e.target.value });
if (!IS_WIN) { $('btn-pick').textContent = 'انتخاب برنامه'; $('app-name').placeholder = 'firefox'; }
$('btn-pick').onclick = async () => { const r = await window.iwana.pickApps(); if (r.ok && (r.data.length || window.iwana.pickReplace)) { const sp = S.settings.split || { mode: 'only', apps: [] }; saveSplit({ ...sp, apps: window.iwana.pickReplace ? r.data : [...new Set([...sp.apps, ...r.data])] }); } };
$('btn-addapp').onclick = () => { const v = $('app-name').value.trim(); if (!v) return; const sp = S.settings.split || { mode: 'only', apps: [] }; $('app-name').value = ''; saveSplit({ ...sp, apps: [...new Set([...sp.apps, (IS_WIN && !/\.\w+$/.test(v)) ? v + '.exe' : v])] }); };
$('upd-sel').onchange = async (e) => { const r = await window.iwana.setSettings({ updateMode: e.target.value }); if (r.ok) { S.settings = r.data; renderSplit(); } };
$('btn-tun-save').onclick = async () => {
  const msg = $('tun-msg'); msg.textContent = 'در حال ذخیره…';
  const r = await window.iwana.setSettings({ updateTunnel: $('tun-link').value.trim(), updateTunnelRes: $('tun-res').value });
  if (!r.ok) { msg.textContent = r.error === 'bad_tunnel_link' ? 'لینک معتبر نیست (soar:// ، cottendns:// ، stormdns:// یا masterdns://).' : (ERR[r.error] || ERR.internal_error); return; }
  S.settings = r.data; renderSplit();
  msg.textContent = 'در حال آزمایش (ممکن است یک دقیقه طول بکشد)…';
  await window.iwana.refresh();
  msg.textContent = 'ذخیره شد';
};
const CE = { busy: 'هنگام اتصال‌شدن ممکن نیست؛ بعد از اتصال یا قطع امتحان کنید', github_unreachable: 'GitHub در دسترس نیست', github_rate_limited: 'محدودیت GitHub؛ بعداً', no_checksum: 'checksum تأییدشده پیدا نشد (نصب نشد)', bad_checksum: 'checksum مطابقت نداشت (نصب نشد)', asset_not_found: 'فایل ویندوز در ریلیز نبود', verify_failed: 'هستهٔ جدید اجرا نشد (نصب نشد)', exe_not_found: 'فایل اجرایی در بسته نبود', bad_host: 'آدرس دانلود مجاز نبود', download_failed: 'دانلود ناموفق', extract_failed: 'باز کردن بسته ناموفق', too_large: 'حجم فایل زیاد است', bad_name: 'نام فایل نامعتبر' };
const CN = { xray: 'Xray', masterdns: 'MasterDns', stormdns: 'StormDNS', cottendns: 'CottenDNS' };
let curBtn = null, curBtnTxt = null;
window.iwana.onCoreProg((p) => {
  const t = p.pct == null ? 'در حال دانلود…' : 'دانلود ' + fa(p.pct) + '٪';
  $('core-msg').textContent = CN[p.which] + ': ' + t;
  if (curBtn && !curBtn.querySelector('.spin')) curBtn.textContent = CN[p.which] + ' ' + (p.pct == null ? '…' : fa(p.pct) + '٪');
  else if ($('core-upd-txt') && curBtn === $('btn-core-upd')) $('core-upd-txt').textContent = CN[p.which] + ' ' + (p.pct == null ? '…' : fa(p.pct) + '٪');
});
async function coreUpdate(which, btn) {
  const m = $('core-msg'); const sp = btn.querySelector('.spin'); const t0 = btn.textContent;
  curBtn = btn; btn.classList.add('busy'); if (sp) sp.hidden = false; else btn.textContent = 'در حال بررسی…'; m.textContent = '';
  const r = await window.iwana.updateCores(which);
  curBtn = null; btn.classList.remove('busy'); if (sp) { sp.hidden = true; $('core-upd-txt').textContent = 'بروزرسانی همهٔ هسته‌ها'; } else btn.textContent = t0;
  if (!r.ok) { m.textContent = ERR[r.error] || ERR.internal_error; return; }
  const N = CN;
  m.textContent = Object.entries(r.data).map(([k, v]) => N[k] + ': ' + (v.status === 'updated' ? 'به‌روز شد (' + v.tag + ')' : v.status === 'up_to_date' ? 'آخرین نسخه است' : (CE[v.error] || v.error) + (v.detail ? ' (' + v.detail + ')' : ''))).join(' · ');
  await load();
}
$('btn-core-upd').onclick = () => coreUpdate('all', $('btn-core-upd'));
$('btn-core-xray').onclick = () => coreUpdate('xray', $('btn-core-xray'));
$('btn-core-md').onclick = () => coreUpdate('masterdns', $('btn-core-md'));
$('btn-core-sd').onclick = () => coreUpdate('stormdns', $('btn-core-sd'));
$('btn-core-cd').onclick = () => coreUpdate('cottendns', $('btn-core-cd'));
let appRel = null;
$('btn-app-chk').onclick = async () => {
  const b = $('btn-app-chk'), m = $('app-msg'); b.classList.add('busy'); b.querySelector('.spin').hidden = false; $('app-chk-txt').textContent = 'در حال بررسی…'; m.textContent = ''; $('btn-app-dl').hidden = true;
  const r = await window.iwana.checkApp();
  b.classList.remove('busy'); b.querySelector('.spin').hidden = true; $('app-chk-txt').textContent = 'بررسی نسخهٔ جدید فیلترشکن';
  if (!r.ok) { m.textContent = CE[r.error] || ERR[r.error] || ERR.internal_error; return; }
  appRel = r.data;
  if (!r.data.newer) { m.textContent = 'نسخهٔ شما آخرین نسخه است ✓'; return; }
  m.textContent = 'نسخهٔ جدید ' + fa(r.data.latest) + ' موجود است.'; $('btn-app-dl').hidden = !r.data.file;
};
$('btn-app-dl').onclick = async () => {
  const b = $('btn-app-dl'), m = $('app-msg'); b.disabled = true; m.textContent = 'در حال دانلود…';
  const r = await window.iwana.downloadApp();
  b.disabled = false;
  m.textContent = r.ok ? 'دانلود شد و در پوشه نمایش داده شد' + (r.data.verified ? ' (SHA-256 تأیید شد)' : ' (checksum در ریلیز نبود)') + '؛ برنامه را ببندید و نصب کنید.' : (CE[r.error] || ERR[r.error] || ERR.internal_error);
};
$('btn-core-reset').onclick = async () => { await window.iwana.resetCores(); $('core-msg').textContent = 'به هستهٔ داخلی برگشت'; await load(); };
$('btn-clip').onclick = async () => { const r = await window.iwana.addClipboard(); toast(r.ok ? (r.data.added ? 'به «کانفیگ‌های شخصی» اضافه شد' : 'این کانفیگ‌ها قبلاً اضافه شده بود') : (ERR[r.error] || ERR.internal_error) + (r.detail ? ' (' + r.detail + ')' : '')); };
function homeToast(msg) { const t = $('home-toast'); t.textContent = msg; t.hidden = false; clearTimeout(homeToast.h); homeToast.h = setTimeout(() => { t.hidden = true; }, 4500); }
$('btn-clip2').onclick = async () => { const r = await window.iwana.addClipboard(); homeToast(r.ok ? (r.data.added ? 'به «کانفیگ‌های شخصی» اضافه شد' : 'کانفیگی در کلیپ‌بورد پیدا نشد') : 'خطا در افزودن'); };
$('btn-sub2').onclick = () => $('btn-sub').onclick();
$('btn-sub').onclick = () => { $('sub-msg').textContent = ''; $('sub-url').value = ''; $('sub-name').value = ''; $('subdlg').hidden = false; $('sub-url').focus(); };
$('sub-cancel').onclick = () => { $('subdlg').hidden = true; };
$('sub-ok').onclick = async () => {
  const b = $('sub-ok'); b.disabled = true; $('sub-msg').textContent = 'در حال دریافت…';
  const r = await window.iwana.addSub($('sub-url').value, $('sub-name').value);
  b.disabled = false;
  if (r.ok) { $('subdlg').hidden = true; toast('ساب اضافه شد'); } else $('sub-msg').textContent = ERR[r.error] || ERR.internal_error;
};
$('tile-support').onclick = () => window.iwana.openSupport();
$('btn-country').onclick = () => { buildCountries(); $('cdlg').hidden = false; };
$('c-close').onclick = () => { $('cdlg').hidden = true; };
$('opt-kill').onchange = (e) => window.iwana.setSettings({ killSwitch: e.target.checked }).then((r) => { if (r.ok) S.settings = r.data; });
$('fb-yes').onclick = () => { $('fb-bar').classList.remove('show'); try { window.iwana.feedback(true); } catch (e) { /* */ } };
$('fb-no').onclick = () => { $('fb-bar').classList.remove('show'); try { window.iwana.feedback(false); } catch (e) { /* */ } };
$('opt-exit').onchange = (e) => window.iwana.setSettings({ exitOnDisconnect: e.target.checked }).then((r) => { if (r.ok) S.settings = r.data; });
$('opt-iran').onchange = (e) => window.iwana.setSettings({ bypassIran: e.target.checked }).then((r) => { if (r.ok) S.settings = r.data; });
$('opt-auto').onchange = (e) => window.iwana.setSettings({ autoSwitch: e.target.checked }).then((r) => { if (r.ok) S.settings = r.data; });
window.iwana.onUsage((u) => { S.usage = u; renderUsage(); });
window.iwana.onAccount((a) => { S.account = a; renderAccount(); });
let ac = null;
function ding() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const t = ac.currentTime, g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    g.connect(ac.destination);
    for (const [f, a, d] of [[1318.5, 1, 0], [1975.5, 0.5, 0], [2637, 0.25, 0], [1568, 0.7, 0.16]]) {
      const o = ac.createOscillator(), gg = ac.createGain(); o.type = 'sine'; o.frequency.value = f;
      gg.gain.setValueAtTime(0.0001, t + d); gg.gain.exponentialRampToValueAtTime(a * 0.5, t + d + 0.01); gg.gain.exponentialRampToValueAtTime(0.0001, t + d + 1.2);
      o.connect(gg); gg.connect(g); o.start(t + d); o.stop(t + d + 1.3);
    }
  } catch { /* بدون صدا */ }
}
window.iwana.onGate((g) => { S.gate = g; $('gate').hidden = !g.blocked; });
$('gate-btn').onclick = async () => {
  const b = $('gate-btn'), m = $('gate-msg'); b.disabled = true; m.textContent = 'در حال دانلود…';
  const r = await window.iwana.downloadApp();
  b.disabled = false;
  if (r.ok) { m.textContent = 'دانلود شد و در پوشه نمایش داده شد؛ برنامه را ببندید و فایل نصب را اجرا کنید.'; return; }
  m.textContent = 'دانلود مستقیم ممکن نشد؛ صفحهٔ دانلود در مرورگر باز شد.';
  window.iwana.openRelease('https://github.com/Iwanian/Iwana-VPN/releases/latest');
};
window.iwana.onStatus((s) => { if (s.phase === 'connected' && S.status.phase !== 'connected') ding(); S.status = s; renderStatus(); });
window.iwana.onServers((p) => { S = { ...S, ...p }; renderMeta(); renderGroups(); });
load();

// صفحهٔ آغاز: ستاره‌ها (ثابت) + «رها در خلأ» که تایپ‌شونده ظاهر می‌شود؛ سه ثانیه
(function splash() {
  const sp = $('splash'), cv = $('sstars'), t = $('splash-t');
  try {
    cv.width = innerWidth; cv.height = innerHeight; const g = cv.getContext('2d');
    const n = Math.round(innerWidth * innerHeight / (LITE ? 3500 : 2200));
    for (let i = 0; i < n; i++) { const r = Math.random(); g.globalAlpha = 0.25 + Math.random() * 0.75; g.fillStyle = r < 0.12 ? '#FFE2B0' : r < 0.22 ? '#BFD8FF' : '#FFFFFF'; g.beginPath(); g.arc(Math.random() * cv.width, Math.random() * cv.height, Math.random() < 0.08 ? 1.8 : 0.5 + Math.random() * 1.1, 0, 6.28); g.fill(); }
  } catch (e) { /* بدون ستاره */ }
  const chars = Array.from('رها در خلأ'); let i = 0;
  t.textContent = '';
  const iv = setInterval(() => { i++; t.textContent = chars.slice(0, i).join(''); if (i >= chars.length) clearInterval(iv); }, 170);
  setTimeout(() => { sp.classList.add('out'); setTimeout(() => { window.__splashDone = true; sp.remove(); }, 550); }, 3000);
})();


// ---- اندروید TV: کلاس tv و جابه‌جایی با کلیدهای جهتی ریموت
try { if (window.IwanaNative && window.IwanaNative.isTv && window.IwanaNative.isTv()) document.body.classList.add('tv'); } catch (e) { /* ignore */ }
(function dpad() {
  const FOC = 'button,a[href],input,select,textarea,[tabindex],.grp,.tile,.chip,.orow';
  const mk = () => document.querySelectorAll('.grp,.tile').forEach((e) => { if (!e.hasAttribute('tabindex')) e.tabIndex = 0; });
  new MutationObserver(mk).observe(document.body, { childList: true, subtree: true }); mk();
  const vis = (e) => { if (e.disabled || e.tabIndex < 0 || e.closest('[hidden]')) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  addEventListener('keydown', (ev) => {
    const t = document.activeElement;
    if ((ev.key === 'Enter' || ev.key === ' ') && t && t !== document.body && !/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName)) { t.click(); ev.preventDefault(); return; }
    const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[ev.key];
    if (!dir || (t && /^(TEXTAREA)$/.test(t.tagName)) || (t && t.tagName === 'INPUT' && t.type === 'text' && dir[0])) return;
    if (t && t.tagName === 'INPUT' && t.type === 'range' && dir[0]) return;
    const cur = t && t !== document.body ? t.getBoundingClientRect() : null;
    const cx = cur ? cur.left + cur.width / 2 : innerWidth / 2, cy = cur ? cur.top + cur.height / 2 : 0;
    let best = null, bs = 1e9;
    for (const e of document.querySelectorAll(FOC)) {
      if (e === t || !vis(e)) continue;
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const along = (x - cx) * dir[0] + (y - cy) * dir[1], perp = Math.abs((x - cx) * dir[1]) + Math.abs((y - cy) * dir[0]);
      if (cur && along <= 4) continue;
      const sc = (cur ? along : y) + perp * 2.2;
      if (sc < bs) { bs = sc; best = e; }
    }
    if (best) { best.focus({ preventScroll: false }); best.scrollIntoView({ block: 'nearest' }); ev.preventDefault(); }
  });
})();
