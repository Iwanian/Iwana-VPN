'use strict';
// تونل کل سیستم در لینوکس: یک پوستهٔ root با pkexec (پنجرهٔ رمز ادمین خود دسکتاپ) فقط یک‌بار در هر اجرای برنامه باز می‌شود
// و دستورهای محدودِ تأییدشده می‌گیرد (مسیر، اجرای Xray، آدرس‌دهی تونل). با بسته‌شدن برنامه (حتی کرش) ورودی بسته می‌شود
// و پوسته خودش همه‌چیز را پاک می‌کند: Xray، مسیرها و کارت شبکهٔ تونل.

const { EventEmitter } = require('node:events');
const { spawn, execFile } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const coded = (code, msg) => Object.assign(new Error(msg || code), { code });

// نکته: این متن داخل sh -c اجرا می‌شود؛ هیچ ورودی کاربر مستقیم در آن جایگزین نمی‌شود، همه از stdin می‌آیند و اعتبارسنجی می‌شوند.
const SCRIPT = String.raw`
RUN=/run/iwana; mkdir -p "$RUN"; chmod 755 "$RUN"
# بعضی توزیع‌ها (اوبونتو/مینت) /run را noexec مانت می‌کنند و اجرای xray از آنجا «Permission denied» می‌دهد؛ اولین پوشه‌ای که اجرا را اجازه بدهد انتخاب می‌شود
XDIR=""
T=/bin/true; [ -x "$T" ] || T=/usr/bin/true
for d in /run/iwana /var/lib/iwana /usr/local/lib/iwana /opt/iwana /root/.iwana; do
  mkdir -p "$d" 2>/dev/null && chmod 755 "$d" 2>/dev/null && cp "$T" "$d/.t" 2>/dev/null && "$d/.t" 2>/dev/null && { rm -f "$d/.t"; XDIR="$d"; break; }
  rm -f "$d/.t" 2>/dev/null; [ "$d" = /run/iwana ] || rmdir "$d" 2>/dev/null
done
[ -n "$XDIR" ] || XDIR="$RUN"
ROUTES="$RUN/routes"; : > "$ROUTES"
TUN=""; XP=""
isip() { echo "$1" | grep -Eq '^([0-9]{1,3}\.){3}[0-9]{1,3}$'; }
isname() { echo "$1" | grep -Eq '^[A-Za-z0-9_.-]{1,15}$'; }
cleanup() {
  [ -n "$XP" ] && kill "$XP" 2>/dev/null
  while read -r ip; do [ -n "$ip" ] && ip route del "$ip/32" 2>/dev/null; done < "$ROUTES"
  if [ -n "$TUN" ]; then
    command -v resolvectl >/dev/null 2>&1 && resolvectl revert "$TUN" 2>/dev/null
    ip route del 0.0.0.0/1 dev "$TUN" 2>/dev/null; ip route del 128.0.0.0/1 dev "$TUN" 2>/dev/null; ip link del "$TUN" 2>/dev/null
  fi
  rm -f "$XDIR/xray"; [ "$XDIR" = "$RUN" ] || rmdir "$XDIR" 2>/dev/null
  rm -rf "$RUN"
}
trap 'cleanup; exit 0' EXIT INT TERM HUP
echo "R:READY"
while IFS=' ' read -r cmd a b c d e; do
  case "$cmd" in
    route)   # route IP GATEWAY DEV
      if isip "$a" && isip "$b" && isname "$c"; then
        if ip route replace "$a/32" via "$b" dev "$c" 2>/dev/null; then echo "$a" >> "$ROUTES"; echo "R:OK"; else echo "R:ERR route"; fi
      else echo "R:ERR args"; fi ;;
    unroute) # unroute IP
      if isip "$a"; then ip route del "$a/32" 2>/dev/null; fi; echo "R:OK" ;;
    xray)    # xray SRC_BIN CONFIG SHA256 ASSETDIR
      [ -n "$XP" ] && kill "$XP" 2>/dev/null && wait "$XP" 2>/dev/null; XP=""
      if [ -f "$a" ] && [ -f "$b" ] && echo "$c" | grep -Eq '^[0-9a-f]{64}$' && [ -d "$d" ]; then
        if [ "$(sha256sum "$a" | cut -d' ' -f1)" = "$c" ]; then
          cp "$a" "$XDIR/xray" && chmod 755 "$XDIR/xray"
          : > "$RUN/xray.log"; chmod 644 "$RUN/xray.log"
          XRAY_LOCATION_ASSET="$d" "$XDIR/xray" run -c "$b" > "$RUN/xray.log" 2>&1 &
          XP=$!; echo "R:OK"
        else echo "R:ERR sha"; fi
      else echo "R:ERR args"; fi ;;
    tunup)   # tunup NAME
      if isname "$a"; then
        i=0; while [ $i -lt 100 ] && ! ip link show "$a" >/dev/null 2>&1; do sleep 0.1; i=$((i+1)); done
        if ip link show "$a" >/dev/null 2>&1; then
          TUN="$a"
          ip addr replace 10.77.0.2/24 dev "$a" && ip link set "$a" up mtu 1400 &&
          ip route replace 0.0.0.0/1 dev "$a" && ip route replace 128.0.0.0/1 dev "$a" &&
          { if command -v resolvectl >/dev/null 2>&1; then resolvectl dns "$a" 1.1.1.1 8.8.8.8 2>/dev/null; resolvectl domain "$a" '~.' 2>/dev/null; fi; true; } &&
          echo "R:OK" || echo "R:ERR addr"
        else echo "R:ERR nodev"; fi
      else echo "R:ERR args"; fi ;;
    tundown)
      [ -n "$TUN" ] && { command -v resolvectl >/dev/null 2>&1 && resolvectl revert "$TUN" 2>/dev/null; ip route del 0.0.0.0/1 dev "$TUN" 2>/dev/null; ip route del 128.0.0.0/1 dev "$TUN" 2>/dev/null; }
      echo "R:OK" ;;
    stopxray)
      [ -n "$XP" ] && { kill "$XP" 2>/dev/null; wait "$XP" 2>/dev/null; }; XP=""
      [ -n "$TUN" ] && ip link del "$TUN" 2>/dev/null; TUN=""
      echo "R:OK" ;;
    alive)   # alive → کدام xray زنده است
      if [ -n "$XP" ] && kill -0 "$XP" 2>/dev/null; then echo "R:OK up"; else echo "R:OK down"; fi ;;
    quit) exit 0 ;;
    *) echo "R:ERR cmd" ;;
  esac
done
`;

let which = (bin) => new Promise((r) => execFile('sh', ['-c', `command -v ${bin}`], (e, o) => r(e ? null : String(o).trim())));

class RootHelper extends EventEmitter {
  constructor() { super(); this.proc = null; this.buf = ''; this.waiters = []; this.ready = null; }

  /** آیا می‌شود دسترسی root گرفت (pkexec و ip موجود) */
  static async available() { return (process.env.IWANA_TEST_NOPKEXEC === '1' || !!(await which('pkexec'))) && !!(await which('ip')); }

  alive() { return !!this.proc && this.proc.exitCode === null; }

  async ensure() {
    if (this.alive() && this.ready) return this.ready;
    this.ready = new Promise((resolve, reject) => {
      const direct = process.env.IWANA_TEST_NOPKEXEC === '1'; // فقط تست‌ها (بدون پنجرهٔ رمز)
      const proc = direct ? spawn('/bin/sh', ['-c', SCRIPT], { stdio: ['pipe', 'pipe', 'pipe'] }) : spawn('pkexec', ['/bin/sh', '-c', SCRIPT], { stdio: ['pipe', 'pipe', 'pipe'] });
      this.proc = proc; this.buf = ''; this.waiters = [];
      let err = '';
      proc.stderr.on('data', (d) => { err = (err + d).slice(-500); });
      proc.stdout.on('data', (d) => {
        this.buf += d;
        let i;
        while ((i = this.buf.indexOf('\n')) >= 0) {
          const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1);
          if (!line.startsWith('R:')) continue;
          const w = this.waiters.shift();
          if (w) w(line.slice(2));
        }
      });
      proc.once('error', () => { this.ready = null; reject(coded('need_root')); });
      proc.once('exit', (code) => {
        this.proc = null; this.ready = null;
        for (const w of this.waiters.splice(0)) w('ERR exit');
        // 126 = رمز وارد نشد / 127 = احراز هویت انجام نشد
        reject(coded(code === 126 || code === 127 ? 'root_denied' : 'tun_setup_failed', err.trim()));
        this.emit('exit', code);
      });
      this.waiters.push((m) => (m === 'READY' ? resolve(true) : reject(coded('tun_setup_failed', m))));
      // پنجرهٔ رمز (pkexec) اگر اصلاً ظاهر نشود یا بی‌جواب بماند، تا ابد منتظر نمی‌مانیم
      const to = setTimeout(() => { if (this.ready && this.waiters.length) { try { proc.kill(); } catch { /* */ } reject(coded('root_denied', 'pkexec timeout')); } }, 120000);
      proc.once('exit', () => clearTimeout(to));
      const rdy = this.waiters[0]; if (rdy) this.waiters[0] = (m) => { clearTimeout(to); rdy(m); };
    });
    this.ready.catch(() => {});
    return this.ready;
  }

  /** یک دستور بفرست و جواب «OK …» یا خطا را بگیر */
  async cmd(line, timeout = 15000) {
    await this.ensure();
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(coded('tun_setup_failed', 'helper timeout')), timeout);
      this.waiters.push((m) => { clearTimeout(t); m.startsWith('OK') ? resolve(m.slice(2).trim()) : reject(coded('tun_setup_failed', m)); });
      try { this.proc.stdin.write(line + '\n'); } catch (e) { clearTimeout(t); reject(coded('tun_setup_failed', e.message)); }
    });
  }

  close() {
    const p = this.proc; this.proc = null; this.ready = null;
    if (p) { try { p.stdin.end('quit\n'); } catch { /* */ } }
  }
}

const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
let singleton = null;
const helper = () => (singleton || (singleton = new RootHelper()));

module.exports = { RootHelper, helper, sha256, SCRIPT };
