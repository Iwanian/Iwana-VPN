
# پل JavaScript، خدمت‌ها و هستهٔ gomobile نباید حذف/تغییرنام شوند
-keep class ir.iwana.vpn.** { *; }
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
-keep class iwanacore.** { *; }
-keep class go.** { *; }
-dontwarn **
