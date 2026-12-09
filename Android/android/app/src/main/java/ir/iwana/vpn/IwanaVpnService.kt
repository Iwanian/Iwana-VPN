package ir.iwana.vpn

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import org.json.JSONObject
import java.io.File

/**
 * سرویس VPN: رابط TUN را می‌سازد و دسته‌اش (fd) را به Xray می‌دهد (ورودی tun خود Xray، env به نام XRAY_TUN_FD).
 * خود برنامه از VPN مستثنا است (addDisallowedApplication) تا اتصال Xray به سرور وارد حلقه نشود.
 */
class IwanaVpnService : VpnService() {

    companion object {
        const val ACTION_START = "ir.iwana.vpn.START"
        const val ACTION_STOP = "ir.iwana.vpn.STOP"
        const val EXTRA_CFG = "cfg"
        const val EXTRA_SPLIT = "split"
        private const val CHANNEL = "iwana_vpn"

        @Volatile var instance: IwanaVpnService? = null
        @Volatile var active: Boolean = false
        /** نتیجهٔ راه‌اندازی: null = موفق، وگرنه متن خطا */
        @Volatile var onStarted: ((String?) -> Unit)? = null
        /** سرویس از بیرون بسته شد (کاربر از تنظیمات سیستم قطع کرد) */
        @Volatile var onRevoked: (() -> Unit)? = null
        /** کاربر از اعلان «قطع اتصال» را زد؛ صفحه هم باید قطع شود */
        @Volatile var onUserStop: (() -> Unit)? = null
        /** Kill Switch فعال است: اگر تونل ناگهانی بمیرد، رابط مسدودکننده می‌ماند */
        @Volatile var killArmed: Boolean = false
        /** در حال برپاکردن تونل (برای کاشی تنظیمات سریع) */
        @Volatile var connecting: Boolean = false
        /** صفحهٔ برنامه (WebView) زنده است؟ اگر نه، «قطع اتصال» اعلان خودش پردازه را می‌بندد */
        @Volatile var uiAlive: Boolean = false

        /** «با قطع اتصال، برنامه بسته شود» (تنظیم «پس از اتصال»؛ پیش‌فرض روشن). موتور JS هر بار که عوض شود اینجا می‌نویسد تا اعلان و کاشی هم بدانند */
        fun exitOnDisconnect(ctx: android.content.Context): Boolean =
            try { ctx.getSharedPreferences("iwana", android.content.Context.MODE_PRIVATE).getBoolean("exitOnDisconnect", false) } catch (_: Throwable) { false }

        /** کاشی تنظیمات سریع را بروز می‌کند */
        fun refreshTile(ctx: android.content.Context) {
            try { android.service.quicksettings.TileService.requestListeningState(ctx, android.content.ComponentName(ctx, IwanaTileService::class.java)) } catch (_: Throwable) {}
        }

        fun setKill(ctx: android.content.Context, on: Boolean) {
            killArmed = on
            if (!on) instance?.releaseBlock()
        }
    }

    private val lock = Any()
    @Volatile private var split: JSONObject = JSONObject().put("mode", "all")
    private var blockPfd: ParcelFileDescriptor? = null
    private var ownPfd: ParcelFileDescriptor? = null
    @Volatile private var watch: Thread? = null

    override fun onCreate() {
        super.onCreate()
        instance = this
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            // قطع فوری: اعلان همین لحظه حذف می‌شود و بستن تونل در رشتهٔ جدا انجام می‌شود
            killArmed = false
            ticker?.interrupt()
            try { stopForeground(true) } catch (_: Throwable) {}
            try { nm().cancel(1) } catch (_: Throwable) {}
            try { onUserStop?.invoke() } catch (_: Throwable) {}
            val exit = exitOnDisconnect(this) || !uiAlive
            connecting = false
            if (exit) Thread { try { Thread.sleep(1800) } catch (_: Throwable) {}; android.os.Process.killProcess(android.os.Process.myPid()) }.apply { isDaemon = true }.start()
            Thread {
                stopTunnel()
                Bridge.killOrphans()
                releaseBlock()
                stopSelf()
                refreshTile(applicationContext)
                // قطع از اعلان/کاشی: اگر «بسته‌شدن با قطع اتصال» روشن باشد (پیش‌فرض) پردازه بسته می‌شود تا هیچ رابط VPN (آرم کلید) نماند
                if (exit) android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ android.os.Process.killProcess(android.os.Process.myPid()) }, 1500)
            }.start()
            return START_NOT_STICKY
        }
        val cfg = intent?.getStringExtra(EXTRA_CFG)
        split = try { JSONObject(intent?.getStringExtra(EXTRA_SPLIT) ?: "{}") } catch (_: Throwable) { JSONObject() }
        goForeground()
        startTicker()
        connecting = true
        refreshTile(this)
        if (cfg == null) {
            connecting = false
            refreshTile(this)
            onStarted?.invoke("no_config")
            return START_NOT_STICKY
        }
        Thread { startTunnel(cfg) }.start()
        return START_NOT_STICKY
    }

    @Volatile private var logoBmp: android.graphics.Bitmap? = null
    /** لوگوی برنامه (پسر کهکشانی) برای اعلان؛ آیکن کوچک اعلان باید تک‌رنگ باشد و مربع سفید می‌شد */
    private fun logoBitmap(): android.graphics.Bitmap? {
        logoBmp?.let { return it }
        return try { android.graphics.BitmapFactory.decodeResource(resources, R.mipmap.ic_launcher)?.also { logoBmp = it } } catch (_: Throwable) { null }
    }

    private fun nm() = getSystemService(NOTIFICATION_SERVICE) as NotificationManager

    private fun fmt(n: Long): String {
        val u = arrayOf("B", "KB", "MB", "GB", "TB"); var v = n.toDouble(); var i = 0
        while (v >= 1024 && i < u.size - 1) { v /= 1024; i++ }
        return if (i == 0) "${v.toLong()} ${u[i]}" else String.format(java.util.Locale.US, "%.1f %s", v, u[i])
    }

    /** اعلان ثابت: وضعیت، حجم ارسال/دریافت، زمان اتصال و دکمهٔ «قطع اتصال» */
    private fun buildNotif(text: String, since: Long): Notification {
        if (Build.VERSION.SDK_INT >= 26) {
            nm().createNotificationChannel(NotificationChannel(CHANNEL, "Iwana VPN", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
        }
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val stop = PendingIntent.getService(this, 1, Intent(this, IwanaVpnService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else Notification.Builder(this)
        b.setContentTitle("Iwana VPN")
            .setContentText(text)
            .setSmallIcon(R.drawable.ic_stat)
            .setLargeIcon(logoBitmap())
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setWhen(since).setShowWhen(true).setUsesChronometer(true)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "قطع اتصال", stop) // سازندهٔ Icon فقط از API 23 هست؛ این روی همهٔ نسخه‌ها (از ۵) کار می‌کند
        return b.build()
    }

    private var wake: android.os.PowerManager.WakeLock? = null
    private fun wakeOn() {
        try {
            if (wake == null) wake = (getSystemService(POWER_SERVICE) as android.os.PowerManager).newWakeLock(android.os.PowerManager.PARTIAL_WAKE_LOCK, "iwana:vpn")
            if (wake?.isHeld == false) wake?.acquire()
        } catch (_: Throwable) {}
    }
    private fun wakeOff() { try { if (wake?.isHeld == true) wake?.release() } catch (_: Throwable) {} }

    @Volatile private var since = 0L
    @Volatile private var ticker: Thread? = null

    private fun goForeground() {
        since = System.currentTimeMillis()
        startForeground(1, buildNotif("در حال اتصال…", since))
        wakeOn()
    }

    private fun startTicker() {
        val t = Thread {
            try {
                while (!Thread.currentThread().isInterrupted) {
                    val txt = if (active) {
                        val p = try { iwanacore.Iwanacore.stats().split(",") } catch (_: Throwable) { listOf("0", "0") }
                        try { getSharedPreferences("iwana", MODE_PRIVATE).edit().putString("sess", "$since,${p.getOrNull(0) ?: 0},${p.getOrNull(1) ?: 0},${System.currentTimeMillis()}").apply() } catch (_: Throwable) {}
                        "متصل  ↑ ${fmt(p.getOrNull(0)?.toLongOrNull() ?: 0)}   ↓ ${fmt(p.getOrNull(1)?.toLongOrNull() ?: 0)}"
                    } else if (blockPfd != null) "اتصال قطع است — Kill Switch فعال است" else "در حال اتصال…"
                    nm().notify(1, buildNotif(txt, since))
                    Thread.sleep(1500)
                }
            } catch (_: InterruptedException) {}
        }
        ticker?.interrupt(); ticker = t; t.isDaemon = true; t.start()
    }

    /** فایل‌های geo را (فقط یک بار) کنار فایل‌های برنامه می‌گذارد تا Xray پیدایشان کند */
    private fun assetDir(): String {
        val dir = File(filesDir, "xray")
        dir.mkdirs()
        for (name in listOf("geoip.dat", "geosite.dat")) {
            val f = File(dir, name)
            if (!f.exists()) {
                try { assets.open("xray/$name").use { i -> f.outputStream().use { o -> i.copyTo(o) } } } catch (_: Throwable) {}
            }
        }
        return dir.absolutePath
    }

    private fun startTunnel(cfg: String) {
        synchronized(lock) {
            stopTunnelLocked()
            closeBlockLocked()
            var fd = -1
            try {
                // گوشی‌های قدیمی (اندروید ۵/۶) گاهی با IPv6 یا با تنظیمات خاص establish را رد می‌کنند؛ پله‌پله ساده‌تر امتحان می‌شود
                var pfd: ParcelFileDescriptor? = null
                var why = "sdk${android.os.Build.VERSION.SDK_INT} "
                try { if (VpnService.prepare(this) != null) why += "noconsent " } catch (_: Throwable) {}
                // گوشی‌های قدیمی (اندروید ۵/۶) گاهی با IPv6 یا تنظیمات خاص establish را رد می‌کنند؛ پله‌پله ساده‌تر و چند دور (با مکث) امتحان می‌شود
                rounds@ for (round in 0..2) {
                    for (level in 0..4) {
                        try {
                            val b = Builder().setSession("Iwana VPN")
                            if (level == 4) { b.addAddress("10.0.0.2", 32).addRoute("0.0.0.0", 0) }
                            else {
                                b.addAddress("172.19.0.1", 30).addRoute("0.0.0.0", 0)
                                if (level < 3) b.setMtu(1400)
                                if (level == 0) { b.addAddress("fdfe:dcba:9876::1", 126); b.addRoute("::", 0) }
                                if (level < 3) { b.addDnsServer("1.1.1.1"); b.addDnsServer("8.8.8.8") }
                            }
                            if (level < 2) applySplit(b) else try { b.addDisallowedApplication(packageName) } catch (_: Throwable) {}
                            pfd = b.establish()
                            if (pfd != null) break@rounds
                            if (round == 0) why += "L$level:null "
                        } catch (e: Throwable) { if (round == 0) why += "L$level:${e.javaClass.simpleName}:${(e.message ?: "").take(40)} " }
                    }
                    Thread.sleep(700)
                }
                if (pfd == null) throw IllegalStateException("establish_failed ${why.trim()}")
                ownPfd = pfd // نسخهٔ اصلی پیش خود ما می‌ماند و هنگام قطع بسته می‌شود؛ Xray نسخهٔ dup را می‌گیرد
                fd = pfd.dup().detachFd()
                iwanacore.Iwanacore.start(cfg, assetDir(), fd.toLong())
                fd = -1
                active = true
                connecting = false
                refreshTile(this)
                startWatchdog()
                onStarted?.invoke(null)
            } catch (e: Throwable) {
                if (fd >= 0) {
                    try { ParcelFileDescriptor.adoptFd(fd).close() } catch (_: Throwable) {}
                }
                try { ownPfd?.close() } catch (_: Throwable) {}
                ownPfd = null
                active = false
                connecting = false
                refreshTile(this)
                onStarted?.invoke(e.message ?: "start_failed")
            }
        }
    }

    /** تقسیم برنامه‌ها: only ← فقط همان‌ها از VPN؛ except ← همه جز آن‌ها. خود برنامه همیشه مستثناست. */
    private fun applySplit(b: Builder) {
        val mode = split.optString("mode", "all")
        val apps = split.optJSONArray("apps")
        val list = ArrayList<String>()
        if (apps != null) for (i in 0 until apps.length()) list.add(apps.optString(i))
        val valid = list.filter { it.isNotEmpty() && it != packageName && try { packageManager.getApplicationInfo(it, 0); true } catch (_: Throwable) { false } }
        if (mode == "only" && valid.isNotEmpty()) {
            for (a in valid) b.addAllowedApplication(a)
        } else {
            b.addDisallowedApplication(packageName)
            if (mode == "except") for (a in valid) b.addDisallowedApplication(a)
        }
    }

    /** اگر هستهٔ Xray خودش بمیرد: تونل بسته می‌شود (با Kill Switch رابط مسدودکننده می‌ماند) و صفحه خبردار می‌شود */
    private fun startWatchdog() {
        val t = Thread {
            try {
                Thread.sleep(3000)
                while (!Thread.currentThread().isInterrupted && active) {
                    if (!iwanacore.Iwanacore.running()) { stopTunnel(); onRevoked?.invoke(); break }
                    Thread.sleep(2000)
                }
            } catch (_: InterruptedException) {}
        }
        watch?.interrupt(); watch = t; t.isDaemon = true; t.start()
    }

    private fun stopTunnelLocked() {
        try { ownPfd?.close() } catch (_: Throwable) {} // اول دستهٔ خودمان؛ آیکن کلید با بسته‌شدن همهٔ دسته‌ها می‌رود
        ownPfd = null
        run { // توقف هسته حداکثر ۱٫۵ ثانیه معطل می‌کند (خواندنِ گیرکردهٔ tun نباید قطع را قفل کند)
            val t = Thread { try { iwanacore.Iwanacore.stop() } catch (_: Throwable) {} }
            t.isDaemon = true; t.start(); try { t.join(1500) } catch (_: Throwable) {}
        }
        if (blockPfd == null) try { iwanacore.Iwanacore.sweepTun() } catch (_: Throwable) {}
        active = false
        connecting = false
        refreshTile(applicationContext)
    }

    /** رابط بدون خواننده: بستهٔ برنامه‌های هدف را بی‌صدا دور می‌ریزد (نشت IP واقعی نداریم) */
    private fun blockLocked() {
        if (blockPfd != null) return
        try {
            val b = Builder().setSession("Iwana VPN (Kill Switch)").setMtu(1400)
                .addAddress("172.19.0.1", 30).addAddress("fdfe:dcba:9876::1", 126)
                .addRoute("0.0.0.0", 0).addRoute("::", 0)
            applySplit(b)
            blockPfd = b.establish()
        } catch (_: Throwable) {}
    }
    private fun closeBlockLocked() {
        try { blockPfd?.close() } catch (_: Throwable) {}
        blockPfd = null
    }
    fun releaseBlock() {
        synchronized(lock) {
            closeBlockLocked()
            if (!active) stopSelf()
        }
    }

    fun stopTunnel() {
        synchronized(lock) {
            val was = active
            stopTunnelLocked()
            if (was && killArmed) blockLocked()
            if (blockPfd == null) { ticker?.interrupt(); stopForeground(true); stopSelf() }
        }
    }

    override fun onRevoke() {
        // کاربر VPN را از سیستم قطع کرد؛ سیستم خودش رابط را می‌بندد و بلوک ممکن نیست
        killArmed = false
        synchronized(lock) { stopTunnelLocked(); closeBlockLocked() }
        onRevoked?.invoke()
        stopSelf()
    }

    override fun onDestroy() {
        ticker?.interrupt()
        wakeOff()
        synchronized(lock) { stopTunnelLocked(); closeBlockLocked() }
        instance = null
        super.onDestroy()
    }
}
