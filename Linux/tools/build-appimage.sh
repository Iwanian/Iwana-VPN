#!/bin/sh
# ساخت AppImage لینوکس x64:  sh tools/build-appimage.sh   (یا: npm run appimage)
# پیش‌نیاز: Node 18+، پوشهٔ bin/linux (xray و چهار هستهٔ DNS با همین نام‌ها)، و دسترسی به GitHub (appimagetool و در صورت نیاز geoip/geosite کامل)
set -e
cd "$(dirname "$0")/.."
VER=$(node -p "require('./package.json').version")
mkdir -p dist

# ۱) هسته‌ها را در پوشهٔ مرحله‌ای کپی می‌کنیم؛ geoip/geosite کامل (با IR) لازم است و بعد به چیزی که برنامه می‌خواهد (IR/PRIVATE/category-ir) کوچک می‌شود
STAGE=dist/stage-linux; rm -rf "$STAGE"; mkdir -p "$STAGE"; cp bin/linux/* "$STAGE/"
big() { [ -f "$1" ] && [ "$(wc -c < "$1")" -gt 100000 ]; }
if ! big "$STAGE/geoip.dat" || ! big "$STAGE/geosite.dat"; then
  echo "geoip/geosite کامل دانلود می‌شود…"
  XV=$(git ls-remote --tags --refs https://github.com/XTLS/Xray-core | awk -F/ '{print $3}' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -1)
  curl -fsSL "https://github.com/XTLS/Xray-core/releases/download/$XV/Xray-linux-64.zip" -o dist/xray-linux.zip
  unzip -qo dist/xray-linux.zip geoip.dat geosite.dat -d "$STAGE"
fi
node tools/slim-geo.js "$STAGE/geoip.dat" "$STAGE/geoip.dat" IR,PRIVATE
node tools/slim-geo.js "$STAGE/geosite.dat" "$STAGE/geosite.dat" CATEGORY-IR
R=""; for f in "$STAGE"/*; do R="$R --extra-resource=$f"; done

# ۲) بسته‌بندی Electron
rm -rf dist/IwanaVPN-linux-x64
npx @electron/packager . IwanaVPN --platform=linux --arch=x64 --out=dist --overwrite --asar $R --ignore=^/bin --ignore=^/dist --ignore=^/tests --ignore=^/tools
node tools/slim.js dist/IwanaVPN-linux-x64

# ۳) AppImage (آیکون گرد: assets/logo.png)
A=dist/AppDir; rm -rf $A; mkdir -p $A/usr/lib/iwana
cp -a dist/IwanaVPN-linux-x64/. $A/usr/lib/iwana/
cp assets/logo.png $A/iwana-vpn.png; cp assets/logo.png $A/.DirIcon
cat > $A/iwana-vpn.desktop <<'D'
[Desktop Entry]
Type=Application
Name=Iwana VPN
Comment=Anti-censorship client
Exec=AppRun %U
Icon=iwana-vpn
Terminal=false
Categories=Network;Security;
StartupWMClass=Iwana VPN
D
printf '#!/bin/sh\nHERE="$(dirname "$(readlink -f "$0")")"\nexec "$HERE/usr/lib/iwana/IwanaVPN" --no-sandbox "$@"\n' > $A/AppRun
chmod +x $A/AppRun
[ -x dist/appimagetool ] || { curl -L -o dist/appimagetool https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-x86_64.AppImage; chmod +x dist/appimagetool; }
# فشرده‌سازی xz: AppImage کوچک‌تر از gzip پیش‌فرض (و روی همهٔ اجراکننده‌های AppImage پشتیبانی می‌شود)
ARCH=x86_64 dist/appimagetool --appimage-extract-and-run --no-appstream --comp xz $A dist/IwanaVPN-$VER-x86_64.AppImage
echo "OK: dist/IwanaVPN-$VER-x86_64.AppImage"
