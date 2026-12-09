#!/usr/bin/env bash
# ساخت هسته‌های ویندوز برای یک معماری:  bash tools/build-cores-win.sh [x64|ia32|arm64]   (پیش‌فرض x64)
#   x64 → bin/win · ia32 → bin/win-ia32 · arm64 → bin/win-arm64   — در CI (windows-latest با Git Bash و Go) یا روی سیستم خودتان
# هسته‌هایی که از قبل داخل bin/win هستند (کامیت‌شده در مخزن) دست‌نخورده می‌مانند و دوباره ساخته نمی‌شوند؛ فقط موارد جاافتاده ساخته/دانلود می‌شوند.
# خروجی: bin/win/{xray.exe,geoip.dat,geosite.dat,wintun.dll,masterdnsvpn-client.exe,cottendns-client.exe,stormdns-client.exe,soar-client.exe}
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; W="${RUNNER_TEMP:-/tmp}/iwana-cores"
ARCH="${1:-x64}"
case "$ARCH" in
  x64)   OUT="$ROOT/bin/win";       GA=amd64; XASSET="Xray-windows-64.zip";         XW7=64;  WT=amd64 ;;
  ia32)  OUT="$ROOT/bin/win-ia32";  GA=386;   XASSET="Xray-windows-32.zip";         XW7=32;  WT=x86 ;;
  arm64) OUT="$ROOT/bin/win-arm64"; GA=arm64; XASSET="Xray-windows-arm64-v8a.zip";  XW7="";  WT=arm64 ;;
  *) echo "معماری نامعتبر: $ARCH"; exit 2 ;;
esac
rm -rf "$W"; mkdir -p "$W" "$OUT"; FAILED=""
export CGO_ENABLED=0 GOOS=windows GOARCH=$GA GOTOOLCHAIN=auto
LD='-s -w'
clone() { git clone --quiet --depth 1 ${3:+--branch "$3"} "$1" "$W/$2" || { FAILED="$FAILED clone-$2"; return 1; }; }
have() { [ -s "$OUT/$1" ]; }
gb() { # dir out pkg  (اگر فایل از قبل هست، ساخته نمی‌شود)
  if have "$2"; then echo "SKIP $2 (از قبل در bin/win هست)"; return 0; fi
  ( cd "$W/$1" && go build -trimpath -ldflags "$LD" -o "$OUT/$2" "$3" ) && echo "OK   $2" || { echo "FAIL $2"; FAILED="$FAILED $2"; rm -f "$OUT/$2"; }
}
# --- Xray + geo + Wintun (برای هر معماری)
XV=$(git ls-remote --tags --refs https://github.com/XTLS/Xray-core | awk -F/ '{print $3}' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -1)
geo_big() { [ -f "$OUT/geoip.dat" ] && [ "$(stat -c%s "$OUT/geoip.dat" 2>/dev/null || wc -c < "$OUT/geoip.dat")" -gt 100000 ] && [ "$(stat -c%s "$OUT/geosite.dat" 2>/dev/null || wc -c < "$OUT/geosite.dat")" -gt 100000 ]; }
if have xray.exe && geo_big; then echo "SKIP xray.exe و geo (از قبل در bin/win هستند)"
else
  curl -fsSL "https://github.com/XTLS/Xray-core/releases/download/$XV/$XASSET" -o "$W/xray.zip" && mkdir -p "$W/x" && unzip -qo "$W/xray.zip" xray.exe geoip.dat geosite.dat LICENSE -d "$W/x" || FAILED="$FAILED xray"
  have xray.exe || cp "$W/x/xray.exe" "$OUT/xray.exe" 2>/dev/null
  # geoip/geosite کامل (با IR) جای فایل‌های کوچک/ساختگی می‌نشیند؛ آن‌ها برای bypass ایران لازم‌اند
  geo_big || cp "$W/x/geoip.dat" "$W/x/geosite.dat" "$OUT/" 2>/dev/null
  [ -f "$OUT/LICENSE-xray.txt" ] || cp "$W/x/LICENSE" "$OUT/LICENSE-xray.txt" 2>/dev/null
fi
# Xray سازگار با ویندوز ۷/۸/۸.۱ (برنامه روی ویندوز قدیمی خودش این را انتخاب می‌کند؛ برای ARM64 وجود ندارد)
if [ -n "$XW7" ]; then
  for u in "https://github.com/XTLS/Xray-core/releases/download/$XV/Xray-win7-$XW7.zip" "https://github.com/XTLS/Xray-core/releases/download/v1.8.4/Xray-windows-$XW7.zip"; do
    [ -s "$OUT/xray-legacy.exe" ] && break
    curl -fsSL "$u" -o "$W/xray7.zip" && mkdir -p "$W/x7" && unzip -qo "$W/xray7.zip" xray.exe -d "$W/x7" && mv -f "$W/x7/xray.exe" "$OUT/xray-legacy.exe" && echo "OK   xray-legacy.exe ($u)"
  done
  [ -s "$OUT/xray-legacy.exe" ] || echo "هشدار: xray-legacy.exe ساخته نشد؛ ویندوز ۷/۸/۸.۱ پشتیبانی نمی‌شود"
fi
if ! have wintun.dll; then
  curl -fsSL https://www.wintun.net/builds/wintun-0.14.1.zip -o "$W/wintun.zip" && unzip -qo "$W/wintun.zip" "wintun/bin/$WT/wintun.dll" -d "$W" && cp "$W/wintun/bin/$WT/wintun.dll" "$OUT/" || FAILED="$FAILED wintun"
fi
# --- هسته‌های DNS
have masterdnsvpn-client.exe && echo "SKIP masterdnsvpn-client.exe (از قبل در bin/win هست)" || { clone https://github.com/masterking32/masterdnsvpn masterdnsvpn && gb masterdnsvpn masterdnsvpn-client.exe ./cmd/client; }
have cottendns-client.exe && echo "SKIP cottendns-client.exe (از قبل در bin/win هست)" || { clone https://github.com/TaJirax/cottenDNS cottenDNS && gb cottenDNS cottendns-client.exe ./cmd/client; }
have stormdns-client.exe && echo "SKIP stormdns-client.exe (از قبل در bin/win هست)" || { clone https://github.com/NullRoute1970/StormDNS StormDNS && gb StormDNS stormdns-client.exe ./cmd/client; }
if have soar-client.exe; then echo "SKIP soar-client.exe (از قبل در bin/win هست)"
else
# --- Soar: go.mod آن به ../soar اشاره می‌کند و go.sum کامل نیست ⇒ «go mod tidy» لازم است (علت خطای ساخت)
clone https://github.com/getlantern/soar soar
cp -r "$ROOT/cores-src/soar-client" "$W/soar-client"
soarbuild() { ( cd "$W/soar-client" && GOFLAGS=-mod=mod go mod tidy -e && GOFLAGS=-mod=mod go build -trimpath -ldflags "$LD" -o "$OUT/soar-client.exe" . ); }
rm -f "$W/soar-client/go.sum"
if soarbuild; then echo "OK   soar-client.exe"
else
  # نسخهٔ پین‌شدهٔ x/crypto یا x/sys ممکن است وجود نداشته باشد؛ جایگزین‌ها (replace) را برمی‌داریم و نسخهٔ سازگار را خود Go انتخاب می‌کند
  echo "تلاش دوم برای soar-client بدون replace های x/crypto و x/sys"
  sed -i '/^replace golang.org\/x\//d' "$W/soar-client/go.mod"
  soarbuild && echo "OK   soar-client.exe (تلاش دوم)" || { echo "FAIL soar-client.exe"; FAILED="$FAILED soar-client.exe"; rm -f "$OUT/soar-client.exe"; }
fi
fi
echo "=== خلاصه ==="; ls -la "$OUT"
for f in xray.exe geoip.dat geosite.dat wintun.dll; do [ -f "$OUT/$f" ] || { echo "فایل ضروری نیست: $f"; exit 1; }; done
[ "$ARCH" = x64 ] && for f in masterdnsvpn-client.exe cottendns-client.exe stormdns-client.exe soar-client.exe; do [ -f "$OUT/$f" ] || { echo "هستهٔ DNS ساخته نشد: $f (ساخت متوقف شد تا نصب‌کنندهٔ ناقص منتشر نشود)"; exit 1; }; done
[ -z "$FAILED" ] || echo "هشدار: این موارد ساخته نشد:$FAILED"
