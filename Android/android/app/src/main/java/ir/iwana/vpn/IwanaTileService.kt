package ir.iwana.vpn

import android.app.PendingIntent
import android.content.Intent
import android.graphics.drawable.Icon
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/**
 * کاشی «تنظیمات سریع» (منوی پایین‌کشیدنِ صفحه): روشن/خاموش‌کردن فیلترشکن بدون باز کردن برنامه.
 * روشن: برنامه برای یک لحظه باز می‌شود و با آخرین سرور انتخابی وصل می‌شود (اتصال را موتور داخل برنامه انجام می‌دهد).
 * خاموش: همان «قطع اتصال» اعلان.
 */
class IwanaTileService : TileService() {

    private val h = android.os.Handler(android.os.Looper.getMainLooper())
    private var listening = false
    private var hold = 0L   // پس از کلیک تا این لحظه حالت خوش‌بینانه می‌ماند تا کاشی بی‌جهت چشمک نزند
    private var holdOn = false
    private val poll = object : Runnable { override fun run() { if (!listening) return; update(); h.postDelayed(this, 600) } }

    override fun onTileAdded() { update() }
    override fun onStartListening() { listening = true; update(); h.removeCallbacks(poll); h.postDelayed(poll, 600) }
    override fun onStopListening() { listening = false; h.removeCallbacks(poll) }

    private fun update() {
        val t = qsTile ?: return
        var on = IwanaVpnService.active
        var busy = !on && IwanaVpnService.connecting
        if (System.currentTimeMillis() < hold) { if (holdOn) { if (!on) busy = true } else { on = false; busy = false } }
        t.state = if (on || busy) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
        t.label = "Iwana VPN"
        try { t.icon = Icon.createWithResource(this, R.drawable.ic_stat) } catch (_: Throwable) {}
        if (Build.VERSION.SDK_INT >= 29) t.subtitle = if (on) "متصل" else if (busy) "در حال اتصال…" else "قطع"
        try { t.updateTile() } catch (_: Throwable) {}
    }

    override fun onClick() {
        if (IwanaVpnService.active || IwanaVpnService.connecting) {
            // خاموش: همان مسیر دکمهٔ «قطع اتصال» اعلان
            hold = System.currentTimeMillis() + 2500; holdOn = false
            try { startService(Intent(this, IwanaVpnService::class.java).setAction(IwanaVpnService.ACTION_STOP)) } catch (_: Throwable) {}
            update()
        } else if (isLocked) {
            unlockAndRun { openAndConnect() }
        } else openAndConnect()
    }

    @Suppress("DEPRECATION")
    private fun openAndConnect() {
        hold = System.currentTimeMillis() + 6000; holdOn = true; update()
        val i = Intent(this, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(MainActivity.EXTRA_AUTOCONNECT, true)
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                startActivityAndCollapse(PendingIntent.getActivity(this, 2, i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            } else startActivityAndCollapse(i)
        } catch (_: Throwable) {}
    }
}
