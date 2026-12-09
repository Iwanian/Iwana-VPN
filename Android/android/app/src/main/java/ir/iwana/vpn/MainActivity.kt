package ir.iwana.vpn

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader

open class MainActivity : Activity() {
    companion object {
        /** از کاشی تنظیمات سریع: بعد از باز شدن، خودکار وصل شو */
        const val EXTRA_AUTOCONNECT = "autoconnect"
    }
    private val REQ_PRE_VPN = 4712

    protected lateinit var web: WebView
    private lateinit var bridge: Bridge

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        IwanaVpnService.uiAlive = true
        // تلویزیون: افقی؛ گوشی: عمودی
        requestedOrientation = if (Bridge.isTelevision(this)) android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE else android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        web = WebView(this)
        setContentView(web)

        val s = web.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.allowFileAccess = false
        s.allowContentAccess = false
        s.cacheMode = WebSettings.LOAD_DEFAULT
        s.setSupportZoom(false)
        s.mediaPlaybackRequiresUserGesture = false // صدای «دینگ» هنگام اتصال
        web.setBackgroundColor(0xFF070520.toInt())
        web.overScrollMode = WebView.OVER_SCROLL_NEVER

        // https://appassets.androidplatform.net/assets/... ← پوشهٔ assets (برای CSP «self» لازم است)
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean = true
        }

        bridge = Bridge(this, web)
        web.addJavascriptInterface(bridge, "IwanaNative")
        web.loadUrl("https://appassets.androidplatform.net/assets/www/src/renderer/index.html")

        if (intent?.getBooleanExtra(EXTRA_AUTOCONNECT, false) == true) { intent.removeExtra(EXTRA_AUTOCONNECT); autoConnect() }

        // مثل بقیهٔ برنامه‌های VPN: همان ابتدای ورود اجازهٔ VPN را یک‌بار می‌گیریم (بعد از آن اعلان‌ها)
        val prep = try { android.net.VpnService.prepare(this) } catch (_: Throwable) { null }
        if (prep != null) {
            try { startActivityForResult(prep, REQ_PRE_VPN) } catch (_: Throwable) { askNotifications() }
        } else askNotifications()
    }

    /** کاشی تنظیمات سریع وقتی برنامه از قبل باز است */
    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent?.getBooleanExtra(EXTRA_AUTOCONNECT, false) == true) { intent.removeExtra(EXTRA_AUTOCONNECT); autoConnect() }
    }

    /** منتظر آماده‌شدن موتور و فهرست سرورها می‌ماند (تا ~۳۰ ثانیه) و اگر قطع بود، همان دکمهٔ اتصال را می‌زند */
    private fun autoConnect() {
        val js = "(function go(n){var e=window.__iwanaEngine,b=document.getElementById('power');" +
            "if(e&&b&&e.groups&&e.groups.length){var p=e.state&&e.state.phase;if(p==='idle'||p==='error')b.click();}" +
            "else if(n<75)setTimeout(function(){go(n+1)},400)})(0)"
        web.postDelayed({ try { web.evaluateJavascript(js, null) } catch (_: Throwable) {} }, 600)
    }

    /** از بسته‌شدن برنامه توسط «بهینه‌سازی باتری» جلوگیری می‌کند (یک‌بار می‌پرسد) */
    private fun askBatteryExemption() {
        try {
            val pm = getSystemService(POWER_SERVICE) as android.os.PowerManager
            if (!pm.isIgnoringBatteryOptimizations(packageName)) {
                startActivity(Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, android.net.Uri.parse("package:$packageName")))
            }
        } catch (_: Throwable) {}
        askAutostartOnce()
    }

    /** شیائومی/MIUI و چند برند دیگر برنامه را با کشیدن از لیست اخیر می‌کشند مگر «شروع خودکار» روشن باشد؛ یک‌بار صفحهٔ آن را باز می‌کنیم */
    private fun askAutostartOnce() {
        try {
            val sp = getSharedPreferences("iwana", MODE_PRIVATE)
            if (sp.getBoolean("autostartAsked", false) || Bridge.isTelevision(this)) return
            val m = Build.MANUFACTURER.lowercase()
            val cands = when {
                m.contains("xiaomi") || m.contains("redmi") || m.contains("poco") -> listOf("com.miui.securitycenter" to "com.miui.permcenter.autostart.AutoStartManagementActivity")
                m.contains("huawei") || m.contains("honor") -> listOf("com.huawei.systemmanager" to "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity")
                m.contains("oppo") || m.contains("realme") -> listOf("com.coloros.safecenter" to "com.coloros.safecenter.permission.startup.StartupAppListActivity")
                m.contains("vivo") -> listOf("com.vivo.permissionmanager" to "com.vivo.permissionmanager.activity.BgStartUpManagerActivity")
                m.contains("samsung") -> listOf("com.samsung.android.lool" to "com.samsung.android.sm.ui.battery.BatteryActivity")
                else -> emptyList()
            }
            sp.edit().putBoolean("autostartAsked", true).apply()
            for ((pkg, cls) in cands) {
                try { startActivity(Intent().setClassName(pkg, cls)); android.widget.Toast.makeText(this, "«Iwana VPN» را در این فهرست روشن (مجاز) کنید تا با بستن برنامه اتصال قطع نشود", android.widget.Toast.LENGTH_LONG).show(); break } catch (_: Throwable) {}
            }
        } catch (_: Throwable) {}
    }

    private fun askNotifications() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        } else askBatteryExemption()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        askBatteryExemption()
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == Bridge.REQ_VPN) bridge.onVpnPermission(resultCode == RESULT_OK)
        if (requestCode == REQ_PRE_VPN) askNotifications()
    }

    override fun onDestroy() {
        if (isFinishing) {
            IwanaVpnService.uiAlive = false
            // موتور JS صفحه نباید بعد از بسته‌شدن برنامه نیمه‌جان بماند (پایش سلامتش بدون صفحه اتصال سالم را قطع می‌کرد)
            try { (web.parent as? android.view.ViewGroup)?.removeView(web); web.stopLoading(); web.loadUrl("about:blank"); web.destroy() } catch (_: Throwable) {}
            // «با قطع اتصال، برنامه بسته شود» خاموش است و تونل برقرار است: بستن برنامه اتصال را قطع نمی‌کند؛
            // تا زدن «قطع اتصال» اعلان یا باز کردن دوباره برنامه و قطع از داخل آن ادامه می‌دهد
            val keepAlive = IwanaVpnService.active || IwanaVpnService.connecting
            if (keepAlive) bridge.detach() else bridge.shutdown()
            if (!keepAlive) {
                IwanaVpnService.killArmed = false
                IwanaVpnService.instance?.let { Thread { it.stopTunnel(); it.releaseBlock() }.start() }
            }
        }
        super.onDestroy()
    }

    /** دکمهٔ بازگشت: اگر صفحهٔ داخلی (تنظیمات) باز است برگردد، وگرنه برنامه به پس‌زمینه برود (VPN قطع نشود) */
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val js = "(function(){var e=[].slice.call(document.querySelectorAll('.spage,#view-settings')).filter(function(x){return !x.hidden})[0];" +
            "if(!e)return 'exit';var b=e.querySelector('.pback')||document.getElementById('btn-back');if(b){b.click();return 'ok'}return 'exit'})()"
        web.evaluateJavascript(js) { r -> if (r == null || r.contains("exit")) moveTaskToBack(true) }
    }
}
