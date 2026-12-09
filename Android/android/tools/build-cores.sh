#!/usr/bin/env bash
# ساخت هسته‌های کمکی (DNS) برای اندروید؛ خروجی: app/src/main/jniLibs/<abi>/lib*.so
# اجرا در CI (نیاز: Go، NDK در ANDROID_NDK_HOME). این فایل‌ها اجرایی‌اند، نه کتابخانه؛ نامشان lib*.so است تا اندروید کنار برنامه استخراجشان کند.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/android/app/src/main/jniLibs"
W="${RUNNER_TEMP:-/tmp}/iwana-cores"; rm -rf "$W"; mkdir -p "$W"
TC="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64/bin"
FAILED=""

declare -A PIN
# آخرین نسخهٔ شاخهٔ اصلی گرفته می‌شود؛ کامیت ثابتِ قبلی فقط برای حالتی است که نسخهٔ جدید ساخته نشود
clone() { # url dir pinned-commit
  git clone --quiet "$1" "$W/$2" && PIN[$2]="$3"
}
clone https://github.com/TaJirax/cottenDNS cottenDNS 7cca6c2 || FAILED="$FAILED clone-cottendns"
clone https://github.com/NullRoute1970/StormDNS StormDNS a9a8e92 || FAILED="$FAILED clone-stormdns"
clone https://github.com/masterking32/masterdnsvpn masterdnsvpn acbf1c6 || FAILED="$FAILED clone-masterdns"
clone https://github.com/getlantern/soar soar a8af533 || FAILED="$FAILED clone-soar"
cp -r "$ROOT/cores-src/soar-client" "$W/soar-client"

build() { # abi name dir pkg [extra go args]
  local abi="$1" name="$2" dir="$3" pkg="$4"; shift 4
  local goarch cc
  if [ "$abi" = arm64-v8a ]; then goarch=arm64; cc="$TC/aarch64-linux-android21-clang"; else goarch=arm; cc="$TC/armv7a-linux-androideabi21-clang"; fi
  mkdir -p "$OUT/$abi"
  _gb() { ( cd "$W/$dir" && GOOS=android GOARCH=$goarch GOARM=7 CGO_ENABLED=1 CC="$cc" GOTOOLCHAIN=auto \
      go build -trimpath -buildmode=pie -ldflags="-s -w -checklinkname=0 -extldflags=-Wl,-z,max-page-size=16384" "$@" -o "$OUT/$abi/$name" "$pkg" ); }
  if _gb "$@"; then echo "OK   $abi $name ($(git -C "$W/$dir" rev-parse --short HEAD 2>/dev/null))"
  elif [ -n "${PIN[$dir]:-}" ] && git -C "$W/$dir" checkout --quiet "${PIN[$dir]}" 2>/dev/null && _gb "$@"; then echo "OK   $abi $name (نسخهٔ جدید ساخته نشد؛ کامیت ثابت ${PIN[$dir]})"
  else echo "FAIL $abi $name"; FAILED="$FAILED $abi/$name"; rm -f "$OUT/$abi/$name"; fi
}

for abi in arm64-v8a armeabi-v7a; do
  build $abi libmasterdns.so masterdnsvpn ./cmd/client
  # armeabi-v7a (گوشی‌های قدیمی/جعبه‌های TV): فقط هسته‌های ضروری تا APK یونیورسال زیر حدود ۶۵ مگابایت بماند
  if [ "$abi" = arm64-v8a ]; then
    build $abi libcottendns.so cottenDNS ./cmd/client
    build $abi libstormdns.so StormDNS ./cmd/client
    build $abi libsoar.so soar-client .
  fi
done

# sing-box فقط برای SSH و Hysteria (نسخهٔ کم‌حجم: بدون gvisor/utls و فقط arm64)
SBTAG=$(git ls-remote --tags --refs https://github.com/SagerNet/sing-box 2>/dev/null | awk -F/ '{print $3}' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -1)
SBV=""
if [ -n "$SBTAG" ] && git clone --quiet --depth 1 --branch "$SBTAG" https://github.com/SagerNet/sing-box "$W/sb"; then
  mkdir -p "$OUT/arm64-v8a"
  ( cd "$W/sb" && GOFLAGS=-mod=mod GOOS=android GOARCH=arm64 CGO_ENABLED=1 CC="$TC/aarch64-linux-android21-clang" GOTOOLCHAIN=auto \
      go build -trimpath -buildmode=pie -ldflags="-s -w -extldflags=-Wl,-z,max-page-size=16384" -tags "with_quic" \
      -o "$OUT/arm64-v8a/libsingbox.so" ./cmd/sing-box ) \
    && { echo "OK   arm64-v8a libsingbox.so"; SBV="$SBTAG"; } || { echo "SKIP libsingbox.so"; rm -f "$OUT/arm64-v8a/libsingbox.so"; }
fi
mkdir -p "$ROOT/android/app/src/main/assets"
gc() { git -C "$W/$1" rev-parse --short HEAD 2>/dev/null || echo "?"; }
printf '{"cottendns":"%s","stormdns":"%s","masterdns":"%s","soar":"%s","singbox":"%s"}' "$(gc cottenDNS)" "$(gc StormDNS)" "$(gc masterdnsvpn)" "$(gc soar)" "$SBV" > "$ROOT/android/app/src/main/assets/cores.json"
echo "=== خلاصه ==="; ls -la "$OUT"/*/ 2>/dev/null
# هستهٔ DNS ضروری است؛ اگر هیچ‌کدام ساخته نشد، ساخت متوقف شود تا APK ناقص منتشر نشود
for abi in arm64-v8a armeabi-v7a; do
  n=$(ls "$OUT/$abi"/lib{cottendns,stormdns,masterdns,soar}.so 2>/dev/null | wc -l)
  [ "$n" -ge 1 ] || { echo "هیچ هستهٔ DNS برای $abi ساخته نشد: $FAILED"; exit 1; }
done
[ -z "$FAILED" ] || echo "هشدار: بعضی ساخت‌ها ناموفق بود:$FAILED"
