package ir.iwana.vpn

import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.net.Uri
import android.net.VpnService
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.Socket
import java.net.SocketTimeoutException
import java.net.URL
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * پل JS ↔ Kotlin (قرارداد جدید).
 * همگام: رشته برمی‌گردانند. ناهمگام: آرگومان اول شناسه (Int) و پاسخ با window.__ncb(id, json).
 * رویداد پردازه‌ها: window.__nproc(id, 'out'|'err', base64) و (id, 'exit', code).
 */
class Bridge(private val activity: MainActivity, private val web: WebView) {

    private val pool = Executors.newCachedThreadPool()
    private val procs = ConcurrentHashMap<Int, Process>()
    @Volatile private var pendingVpn: Triple<Int, String, String>? = null // id, config, splitJson

    companion object {
        const val REQ_VPN = 4711
        /** هسته‌های کمکی (سایفون/DNS) که برنامه بسته شده ولی تونل ادامه دارد؛ با قطع اتصال کشته می‌شوند */
        val orphans: MutableSet<Process> = java.util.concurrent.ConcurrentHashMap.newKeySet()
        /** هستهٔ کمکیِ مانده از اجرای قبلی (پردازهٔ فرزند با کشته‌شدن برنامه نمی‌میرد) قفل دیتابیس سایفون را نگه می‌دارد و هستهٔ تازه بی‌صدا می‌ماند */
        fun isTelevision(ctx: android.content.Context): Boolean = try {
            (ctx.getSystemService(android.content.Context.UI_MODE_SERVICE) as android.app.UiModeManager).currentModeType == android.content.res.Configuration.UI_MODE_TYPE_TELEVISION ||
                ctx.packageManager.hasSystemFeature("android.software.leanback")
        } catch (_: Throwable) { false }
        fun killStale(exePath: String) {
            try {
                val me = android.os.Process.myPid()
                java.io.File("/proc").listFiles()?.forEach { d ->
                    val pid = d.name.toIntOrNull() ?: return@forEach
                    if (pid == me) return@forEach
                    val cmd = try { java.io.File(d, "cmdline").readText().substringBefore('\u0000') } catch (_: Throwable) { return@forEach }
                    if (cmd == exePath) try { android.os.Process.killProcess(pid) } catch (_: Throwable) {}
                }
            } catch (_: Throwable) {}
        }
        fun killOrphans() { orphans.forEach { try { if (android.os.Build.VERSION.SDK_INT >= 26) it.destroyForcibly() else it.destroy() } catch (_: Throwable) {} }; orphans.clear() }
    }

    private val filesRoot: File = activity.filesDir.canonicalFile
    private val cacheRoot: File = activity.cacheDir.canonicalFile
    private val nativeRoot: File = File(activity.applicationInfo.nativeLibraryDir).canonicalFile

    init {
        IwanaVpnService.onRevoked = { js("window.__nativeVpnDied && window.__nativeVpnDied()") }
        IwanaVpnService.onUserStop = { js("window.iwana && window.iwana.disconnect()") }
    }

    // ───────── کمکی‌ها ─────────
    private fun js(code: String) { activity.runOnUiThread { try { if (!activity.isDestroyed) web.evaluateJavascript(code, null) } catch (_: Throwable) {} } }
    private fun reply(id: Int, o: JSONObject) = js("window.__ncb($id, ${JSONObject.quote(o.toString())})")
    private fun ok(id: Int, build: JSONObject.() -> Unit = {}) = reply(id, JSONObject().put("ok", true).apply(build))
    private fun err(id: Int, e: String?) = reply(id, JSONObject().put("ok", false).put("error", e ?: "error"))
    private fun b64(b: ByteArray) = Base64.encodeToString(b, Base64.NO_WRAP)

    /** فقط داخل پوشهٔ فایل‌ها و کش برنامه (خواندن: پوشهٔ کتابخانه هم) */
    private fun safe(path: String, write: Boolean): File? = try {
        val f = File(path).canonicalFile
        fun inside(r: File) = f.path == r.path || f.path.startsWith(r.path + File.separator)
        if (inside(filesRoot) || inside(cacheRoot) || (!write && inside(nativeRoot))) f else null
    } catch (_: Throwable) { null }

    @Volatile private var geoReady = false
    private fun assetDir(): String {
        val dir = File(activity.filesDir, "xray")
        dir.mkdirs()
        if (geoReady) return dir.absolutePath
        for (name in listOf("geoip.dat", "geosite.dat")) {
            val f = File(dir, name)
            // اگر فایل نبود یا با نسخهٔ داخل APK فرق داشت (مثلاً بعد از بروزرسانی؛ فایل‌های قدیمی خالی/بدون ایران بودند) دوباره کپی می‌شود
            try {
                val bytes = activity.assets.open("xray/$name").use { it.readBytes() }
                if (!f.exists() || f.length() != bytes.size.toLong()) f.writeBytes(bytes)
            } catch (_: Throwable) {}
        }
        geoReady = true
        return dir.absolutePath
    }

    private fun proxyFor(port: Int?): Proxy =
        if (port != null) Proxy(Proxy.Type.HTTP, InetSocketAddress("127.0.0.1", port))
        else if (IwanaVpnService.active) Proxy(Proxy.Type.HTTP, InetSocketAddress("127.0.0.1", 10809))
        else Proxy.NO_PROXY

    /** بسته‌شدن کامل برنامه: پردازه‌های کمکی کشته می‌شوند */
    /** برنامه بسته می‌شود ولی تونل می‌ماند: هسته‌های کمکی را نکش، فقط جدا کن */
    fun detach() { orphans.addAll(procs.values); procs.clear() }
    fun shutdown() { procs.values.forEach { try { if (android.os.Build.VERSION.SDK_INT >= 26) it.destroyForcibly() else it.destroy() } catch (_: Throwable) {} }; procs.clear() }

    // ───────── اطلاعات ─────────
    @JavascriptInterface fun nativeInfo(): String = JSONObject()
        .put("files", filesRoot.path).put("native", nativeRoot.path).put("cache", cacheRoot.path).toString()


    /** تونل هم‌اکنون برقرار است؟ (برای بازگرداندن وضعیت «متصل» وقتی برنامه بسته و دوباره باز شده) */
    @JavascriptInterface fun vpnActive(): String = if (IwanaVpnService.active) "1" else "0"
    @JavascriptInterface fun setLastConn(v: String): String {
        try { activity.getSharedPreferences("iwana", Context.MODE_PRIVATE).edit().putString("lastConn", v).apply() } catch (_: Throwable) {}
        return "1"
    }
    /** آمار آخرین نشستی که برنامه بسته بود: "since,up,down" (و پاک می‌شود) */
    @JavascriptInterface fun takeSess(): String = try {
        val p = activity.getSharedPreferences("iwana", Context.MODE_PRIVATE)
        val v = p.getString("sess", "") ?: ""
        p.edit().remove("sess").apply(); v
    } catch (_: Throwable) { "" }
    @JavascriptInterface fun clearSess(): String { try { activity.getSharedPreferences("iwana", Context.MODE_PRIVATE).edit().remove("sess").apply() } catch (_: Throwable) {}; return "1" }
    @JavascriptInterface fun getLastConn(): String =
        try { activity.getSharedPreferences("iwana", Context.MODE_PRIVATE).getString("lastConn", "") ?: "" } catch (_: Throwable) { "" }

    /** فایل‌های geo سالم و کامل‌اند؟ (برای «بای‌پس ایران»؛ اگر نه، قاعدهٔ ایران در پیکربندی نمی‌آید تا Xray بالا نیاید) */
    @JavascriptInterface fun geoOk(): String {
        return try {
            val d = File(assetDir())
            if (File(d, "geoip.dat").length() > 10000 && File(d, "geosite.dat").length() > 10000) "1" else "0"
        } catch (_: Throwable) { "0" }
    }

    @JavascriptInterface fun appVersion(): String =
        try { activity.packageManager.getPackageInfo(activity.packageName, 0).versionName ?: "1.0.1" } catch (_: Throwable) { "1.0.1" }

    /** «با قطع اتصال، برنامه بسته شود»؛ اعلان و کاشی (بدون صفحه) هم از همین مقدار می‌خوانند */
    @JavascriptInterface fun setExitOnDisconnect(v: String): String {
        try { activity.getSharedPreferences("iwana", Context.MODE_PRIVATE).edit().putBoolean("exitOnDisconnect", v == "1").apply() } catch (_: Throwable) { return "0" }
        return "1"
    }

    @JavascriptInterface fun xrayVersion(): String = try { iwanacore.Iwanacore.version() } catch (_: Throwable) { "" }

    @JavascriptInterface fun clipboard(): String {
        val cm = activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        return cm.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(activity)?.toString() ?: ""
    }

    @JavascriptInterface fun setClipboard(t: String) {
        activity.runOnUiThread {
            val cm = activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(android.content.ClipData.newPlainText("Iwana log", t))
        }
    }

    @JavascriptInterface fun openLink(url: String) {
        if (!url.startsWith("https://") && !url.startsWith("tg://")) return
        activity.runOnUiThread { try { activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } catch (_: Throwable) {} }
    }

    @JavascriptInterface fun appInfo(pkg: String): String = try {
        val pm = activity.packageManager
        val ai = pm.getApplicationInfo(pkg, 0)
        val d = pm.getApplicationIcon(ai)
        val bmp = android.graphics.Bitmap.createBitmap(48, 48, android.graphics.Bitmap.Config.ARGB_8888)
        val c = android.graphics.Canvas(bmp); d.setBounds(0, 0, 48, 48); d.draw(c)
        val bo = ByteArrayOutputStream(); bmp.compress(android.graphics.Bitmap.CompressFormat.PNG, 90, bo)
        JSONObject().put("label", pm.getApplicationLabel(ai).toString()).put("icon", b64(bo.toByteArray())).toString()
    } catch (_: Throwable) { "null" }

    /** نسخهٔ هسته‌های همراه APK (فایل cores.json در assets؛ ساخت ابری می‌نویسدش) */
    @JavascriptInterface fun coresInfo(): String = try { activity.assets.open("cores.json").bufferedReader().use { it.readText() } } catch (_: Throwable) { "{}" }

    // ───────── فایل (همگام) ─────────
    @JavascriptInterface fun fsRead(p: String): String {
        val f = safe(p, false) ?: return "N"
        return try { if (f.isFile) "Y" + b64(f.readBytes()) else "N" } catch (_: Throwable) { "N" }
    }
    @JavascriptInterface fun fsWrite(p: String, data: String): String {
        val f = safe(p, true) ?: return "0"
        return try { f.parentFile?.mkdirs(); f.writeBytes(Base64.decode(data, Base64.DEFAULT)); "1" } catch (_: Throwable) { "0" }
    }
    @JavascriptInterface fun fsExists(p: String): String = if (safe(p, false)?.exists() == true) "1" else "0"
    @JavascriptInterface fun fsMkdir(p: String): String = if (safe(p, true)?.mkdirs() == true) "1" else "0"
    @JavascriptInterface fun fsRm(p: String): String {
        val f = safe(p, true) ?: return "0"
        if (f.path == filesRoot.path || f.path == cacheRoot.path) return "0"
        return try { f.deleteRecursively(); "1" } catch (_: Throwable) { "0" }
    }
    @JavascriptInterface fun fsRename(a: String, b: String): String {
        val x = safe(a, true) ?: return "0"; val y = safe(b, true) ?: return "0"
        return try { y.parentFile?.mkdirs(); if (x.renameTo(y)) "1" else "0" } catch (_: Throwable) { "0" }
    }
    @JavascriptInterface fun fsList(p: String): String {
        val f = safe(p, false) ?: return "[]"
        return JSONArray((f.list() ?: emptyArray()).toList()).toString()
    }
    @JavascriptInterface fun fsStat(p: String): String {
        val f = safe(p, false) ?: return "null"
        if (!f.exists()) return "null"
        return JSONObject().put("size", f.length()).put("dir", f.isDirectory).put("mtime", f.lastModified()).toString()
    }
    @JavascriptInterface fun fsMkdtemp(prefix: String): String {
        val base = safe(prefix, true) ?: cacheRoot
        val parent = base.parentFile ?: cacheRoot
        parent.mkdirs()
        for (i in 0 until 20) {
            val d = File(parent, base.name + java.lang.Long.toString(System.nanoTime(), 36) + i)
            if (d.mkdir()) return d.path
        }
        return ""
    }

    // ───────── پردازه‌ها (هسته‌های کمکی از پوشهٔ کتابخانه) ─────────
    @JavascriptInterface fun procStart(id: Int, file: String, argsJson: String, cwd: String): String {
        val exe = safe(file, false) ?: return "ENOENT: not allowed"
        if (!exe.exists()) return "ENOENT: " + exe.name
        return try {
            val args = JSONArray(argsJson)
            val cmd = ArrayList<String>().apply { add(exe.path); for (i in 0 until args.length()) add(args.getString(i)) }
            val pb = ProcessBuilder(cmd)
            val dir = if (cwd.isNotEmpty()) safe(cwd, true) else null
            pb.directory(dir ?: filesRoot)
            // برنامه‌های Go روی اندروید بدون این‌ها پوشهٔ موقت قابل‌نوشتن ندارند (پیش‌فرض /data/local/tmp بسته است) و HOME ندارند
            try { pb.environment().apply { put("TMPDIR", activity.cacheDir.absolutePath); put("HOME", activity.filesDir.absolutePath) } } catch (_: Throwable) {}
            val p = pb.start()
            procs[id] = p
            fun pump(s: java.io.InputStream, kind: String) = pool.execute {
                val buf = ByteArray(8192)
                try { while (true) { val n = s.read(buf); if (n < 0) break; js("window.__nproc($id,'$kind','${b64(buf.copyOf(n))}')") } } catch (_: Throwable) {}
            }
            pump(p.inputStream, "out"); pump(p.errorStream, "err")
            pool.execute {
                val c = try { p.waitFor() } catch (_: Throwable) { -1 }
                procs.remove(id)
                js("window.__nproc($id,'exit','$c')")
            }
            "1"
        } catch (e: Throwable) { e.message ?: "EFAIL" }
    }
    @JavascriptInterface fun procKill(id: Int) { procs[id]?.destroy() }
    @JavascriptInterface fun procKillForce(id: Int) { procs[id]?.let { try { if (android.os.Build.VERSION.SDK_INT >= 26) it.destroyForcibly() else it.destroy() } catch (_: Throwable) { it.destroy() } } }

    // ───────── شبکه ─────────
    /** پرسش A از یک ریزالور با UDP؛ resolver مثل "1.1.1.1" یا "1.1.1.1:5353" */
    private fun dnsA(host: String, resolver: String, timeoutMs: Int): List<String> {
        var h = resolver; var port = 53
        val m6 = Regex("^\\[([^\\]]+)\\](?::(\\d+))?$").find(resolver)
        if (m6 != null) { h = m6.groupValues[1]; if (m6.groupValues[2].isNotEmpty()) port = m6.groupValues[2].toInt() }
        else if (resolver.count { it == ':' } == 1) { h = resolver.substringBefore(':'); port = resolver.substringAfter(':').toInt() }
        val q = ByteArrayOutputStream()
        val txid = (System.nanoTime() and 0xFFFF).toInt()
        q.write(txid shr 8); q.write(txid and 255); q.write(1); q.write(0); q.write(0); q.write(1); q.write(0); q.write(0); q.write(0); q.write(0); q.write(0); q.write(0)
        for (l in host.split(".")) { q.write(l.length); q.write(l.toByteArray()) }
        q.write(0); q.write(0); q.write(1); q.write(0); q.write(1)
        val data = q.toByteArray()
        java.net.DatagramSocket().use { sock ->
            sock.soTimeout = timeoutMs
            sock.send(java.net.DatagramPacket(data, data.size, java.net.InetAddress.getByName(h), port))
            val buf = ByteArray(1500); val pk = java.net.DatagramPacket(buf, buf.size)
            sock.receive(pk)
            val r = buf; var o = 12
            val qd = ((r[4].toInt() and 255) shl 8) or (r[5].toInt() and 255)
            val an = ((r[6].toInt() and 255) shl 8) or (r[7].toInt() and 255)
            fun skipName() { while (true) { val l = r[o].toInt() and 255; if (l == 0) { o++; return }; if (l and 0xC0 == 0xC0) { o += 2; return }; o += l + 1 } }
            repeat(qd) { skipName(); o += 4 }
            val out = ArrayList<String>()
            repeat(an) {
                skipName()
                val type = ((r[o].toInt() and 255) shl 8) or (r[o + 1].toInt() and 255)
                val rl = ((r[o + 8].toInt() and 255) shl 8) or (r[o + 9].toInt() and 255)
                if (type == 1 && rl == 4) out.add("${r[o + 10].toInt() and 255}.${r[o + 11].toInt() and 255}.${r[o + 12].toInt() and 255}.${r[o + 13].toInt() and 255}")
                o += 10 + rl
            }
            return out.filter { !it.startsWith("0.") && !it.startsWith("127.") && !it.startsWith("10.") && !it.startsWith("192.168.") }
        }
    }

    /** سیستم‌عامل‌های قدیمی (اندروید ۵/۶) ریشه‌های جدید (ISRG, GTS, ...) را ندارند؛ ریشه‌های همراه برنامه به ریشه‌های سیستم افزوده می‌شوند */
    private val trustCtx: javax.net.ssl.SSLContext by lazy {
        try {
            val ks = java.security.KeyStore.getInstance(java.security.KeyStore.getDefaultType()); ks.load(null, null)
            val sysTm = javax.net.ssl.TrustManagerFactory.getInstance(javax.net.ssl.TrustManagerFactory.getDefaultAlgorithm()).also { it.init(null as java.security.KeyStore?) }
            (sysTm.trustManagers.firstOrNull { it is javax.net.ssl.X509TrustManager } as? javax.net.ssl.X509TrustManager)?.acceptedIssuers?.forEachIndexed { i, c -> ks.setCertificateEntry("sys$i", c) }
            val cf = java.security.cert.CertificateFactory.getInstance("X.509")
            activity.resources.openRawResource(R.raw.extra_roots).use { st -> cf.generateCertificates(st).forEachIndexed { i, c -> ks.setCertificateEntry("iw$i", c) } }
            val tmf = javax.net.ssl.TrustManagerFactory.getInstance(javax.net.ssl.TrustManagerFactory.getDefaultAlgorithm()); tmf.init(ks)
            javax.net.ssl.SSLContext.getInstance("TLSv1.2").also { it.init(null, tmf.trustManagers, null) }
        } catch (_: Throwable) { javax.net.ssl.SSLContext.getDefault() }
    }

    /** اتصال TLS به IP با SNI و بررسی گواهی برای نام اصلی */
    private fun openByIp(url: URL, ip: String): HttpURLConnection {
        val u2 = URL("https", ip, if (url.port > 0) url.port else 443, url.file)
        val c = u2.openConnection(proxyFor(null)) as javax.net.ssl.HttpsURLConnection
        val base = if (android.os.Build.VERSION.SDK_INT < 25) trustCtx.socketFactory else javax.net.ssl.SSLContext.getDefault().socketFactory
        val sni = url.host
        c.sslSocketFactory = object : javax.net.ssl.SSLSocketFactory() {
            private fun fix(s: Socket): Socket { (s as? javax.net.ssl.SSLSocket)?.let { ss ->
                if (android.os.Build.VERSION.SDK_INT >= 24) { val p = ss.sslParameters; p.serverNames = listOf(javax.net.ssl.SNIHostName(sni)); ss.sslParameters = p }
                else { try { ss.javaClass.getMethod("setHostname", String::class.java).invoke(ss, sni) } catch (_: Throwable) {} }
            }; return s }
            override fun getDefaultCipherSuites() = base.defaultCipherSuites
            override fun getSupportedCipherSuites() = base.supportedCipherSuites
            override fun createSocket(s: Socket, h: String, p: Int, a: Boolean) = fix(base.createSocket(s, sni, p, a))
            override fun createSocket(h: String, p: Int) = fix(base.createSocket(h, p))
            override fun createSocket(h: String, p: Int, la: java.net.InetAddress, lp: Int) = fix(base.createSocket(h, p, la, lp))
            override fun createSocket(a: java.net.InetAddress, p: Int) = fix(base.createSocket(a, p))
            override fun createSocket(a: java.net.InetAddress, p: Int, la: java.net.InetAddress, lp: Int) = fix(base.createSocket(a, p, la, lp))
        }
        c.hostnameVerifier = javax.net.ssl.HostnameVerifier { _, session ->
            javax.net.ssl.HttpsURLConnection.getDefaultHostnameVerifier().verify(sni, session)
        }
        c.setRequestProperty("Host", sni)
        return c
    }

    @JavascriptInterface fun fetch(id: Int, url: String, optsJson: String) {
        pool.execute {
            try {
                val o = JSONObject(optsJson)
                val u = URL(url)
                val resolvers = o.optJSONArray("resolvers")
                val ips = ArrayList<String>()
                if (resolvers != null && resolvers.length() > 0) {
                    val tasks = (0 until resolvers.length()).map { i -> java.util.concurrent.Callable { dnsA(u.host, resolvers.getString(i), 3500).also { if (it.isEmpty()) throw Exception("empty") } } }
                    try { ips.addAll(pool.invokeAny(tasks)) } catch (_: Throwable) { throw Exception("dns_resolve_failed") }
                }
                var last: Throwable? = null
                val targets: List<String?> = if (ips.isEmpty()) listOf(null) else ips.take(4)
                for (ip in targets) {
                    try {
                        val c: HttpURLConnection = if (ip == null) (u.openConnection(proxyFor(null)) as HttpURLConnection).also { if (android.os.Build.VERSION.SDK_INT < 25 && it is javax.net.ssl.HttpsURLConnection) it.sslSocketFactory = trustCtx.socketFactory } else openByIp(u, ip)
                        c.instanceFollowRedirects = ip == null
                        c.connectTimeout = o.optInt("timeout", 20000); c.readTimeout = c.connectTimeout
                        c.requestMethod = o.optString("method", "GET")
                        o.optJSONObject("headers")?.let { h -> h.keys().forEach { k -> c.setRequestProperty(k, h.getString(k)) } }
                        if (!o.isNull("body")) { c.doOutput = true; c.outputStream.use { it.write(o.getString("body").toByteArray()) } }
                        val code = c.responseCode
                        val stream = if (code >= 400) c.errorStream else c.inputStream
                        val bo = ByteArrayOutputStream()
                        stream?.use { it.copyTo(bo) }
                        val hs = JSONObject()
                        c.headerFields.forEach { (k, v) -> if (k != null && v.isNotEmpty()) hs.put(k.lowercase(), v.last()) }
                        ok(id) { put("status", code); put("headers", hs); put("body", b64(bo.toByteArray())) }
                        return@execute
                    } catch (e: Throwable) { last = e }
                }
                throw last ?: Exception("network")
            } catch (e: SocketTimeoutException) { err(id, "timeout") } catch (e: Throwable) { err(id, e.javaClass.simpleName + (e.message?.let { ": " + it.take(80) } ?: "")) }
        }
    }

    @JavascriptInterface fun http(id: Int, optsJson: String) {
        pool.execute {
            val t0 = System.currentTimeMillis()
            try {
                val o = JSONObject(optsJson)
                val want = o.optString("want", "status")
                val c = URL(o.getString("url")).openConnection(if (o.optBoolean("direct")) Proxy.NO_PROXY else if (o.optInt("socks", 0) > 0) Proxy(Proxy.Type.SOCKS, InetSocketAddress("127.0.0.1", o.getInt("socks"))) else proxyFor(o.optInt("port", 10809))) as HttpURLConnection
                val to = o.optInt("timeout", 8000)
                c.connectTimeout = to; c.readTimeout = to; c.instanceFollowRedirects = false
                c.setRequestProperty("User-Agent", "Mozilla/5.0 IwanaVPN")
                val code = c.responseCode
                val ms = (System.currentTimeMillis() - t0).toInt()
                when (want) {
                    "body" -> {
                        val bo = ByteArrayOutputStream(); val buf = ByteArray(8192)
                        (if (code >= 400) c.errorStream else c.inputStream)?.use { s ->
                            while (bo.size() < 200_000) { val n = s.read(buf); if (n < 0) break; bo.write(buf, 0, n) }
                        }
                        ok(id) { put("status", code); put("ms", ms); put("body", b64(bo.toByteArray())) }
                    }
                    "speed" -> {
                        var got = 0L; val t1 = System.currentTimeMillis(); val buf = ByteArray(16384)
                        try { c.inputStream.use { s -> while (System.currentTimeMillis() - t1 < to) { val n = s.read(buf); if (n < 0) break; got += n } } } catch (_: Throwable) {}
                        val sec = Math.max((System.currentTimeMillis() - t1) / 1000.0, 0.2)
                        ok(id) { put("kbps", if (got > 20000) Math.round(got / 1024.0 / sec) else 0L) }
                    }
                    else -> { c.disconnect(); ok(id) { put("status", code); put("ms", ms) } }
                }
            } catch (e: SocketTimeoutException) { err(id, "timeout") } catch (e: Throwable) { err(id, e.message ?: "proxy_error") }
        }
    }

    @JavascriptInterface fun tcp(id: Int, host: String, port: String, timeout: String) {
        pool.execute {
            try {
                Socket().use { it.connect(InetSocketAddress(host, port.toInt()), timeout.toIntOrNull() ?: 3000) }
                ok(id)
            } catch (e: SocketTimeoutException) { err(id, "timeout") } catch (e: Throwable) { err(id, e.message ?: "connect") }
        }
    }

    // ───────── Xray ─────────
    @JavascriptInterface fun testStart(id: Int, cfg: String) {
        pool.execute { try { iwanacore.Iwanacore.startTest(cfg, assetDir()); ok(id) } catch (e: Throwable) { err(id, e.message) } }
    }
    @JavascriptInterface fun testStop(id: Int) {
        pool.execute { try { iwanacore.Iwanacore.stopTest() } catch (_: Throwable) {}; ok(id) }
    }
    @JavascriptInterface fun stats(id: Int) {
        pool.execute {
            try {
                val p = iwanacore.Iwanacore.stats().split(",")
                ok(id) { put("up", p.getOrNull(0)?.toLongOrNull() ?: 0L); put("down", p.getOrNull(1)?.toLongOrNull() ?: 0L) }
            } catch (e: Throwable) { err(id, e.message) }
        }
    }

    // ───────── VPN ─────────
    @JavascriptInterface fun vpnStart(id: Int, json: String) {
        val o = JSONObject(json)
        val cfg = o.getJSONObject("config").toString()
        val split = (o.optJSONObject("split") ?: JSONObject().put("mode", "all")).toString()
        activity.runOnUiThread {
            val intent = VpnService.prepare(activity)
            if (intent == null) launchVpn(id, cfg, split)
            else {
                pendingVpn = Triple(id, cfg, split)
                try { activity.startActivityForResult(intent, REQ_VPN) } catch (_: Throwable) { pendingVpn = null; err(id, "vpn_denied") }
            }
        }
    }
    fun onVpnPermission(granted: Boolean) {
        val p = pendingVpn ?: return
        pendingVpn = null
        if (granted) launchVpn(p.first, p.second, p.third) else err(p.first, "vpn_denied")
    }
    private fun launchVpn(id: Int, cfg: String, split: String) {
        IwanaVpnService.onStarted = { e -> IwanaVpnService.onStarted = null; if (e == null) ok(id) else err(id, e) }
        try {
            val i = Intent(activity, IwanaVpnService::class.java).setAction(IwanaVpnService.ACTION_START)
                .putExtra(IwanaVpnService.EXTRA_CFG, cfg).putExtra(IwanaVpnService.EXTRA_SPLIT, split)
            if (android.os.Build.VERSION.SDK_INT >= 26) activity.startForegroundService(i) else activity.startService(i)
        } catch (e: Throwable) { IwanaVpnService.onStarted = null; err(id, e.message) }
    }
    /** پس از قطع‌کردن توسط کاربر: تونل و سرویس بسته، برنامه از لیست اخیر حذف و پردازه کشته می‌شود تا هیچ رابط VPN (آرم کلید) نماند.
     *  اگر Kill Switch فعال باشد پردازه می‌ماند چون رابط مسدودکننده در همین پردازه است. */
    @JavascriptInterface fun exitApp() {
        pool.execute {
            val keep = IwanaVpnService.killArmed
            if (!keep) Thread { try { Thread.sleep(1300) } catch (_: Throwable) {}; android.os.Process.killProcess(android.os.Process.myPid()) }.apply { isDaemon = true }.start() // بستن قطعی حتی اگر توقف هسته گیر کند
            try { IwanaVpnService.instance?.stopTunnel() } catch (_: Throwable) {}
            IwanaVpnService.refreshTile(activity.applicationContext)
            activity.runOnUiThread {
                try { activity.finishAndRemoveTask() } catch (_: Throwable) { try { activity.finish() } catch (_: Throwable) {} }
            }
            if (!keep) {
                try { activity.stopService(android.content.Intent(activity, IwanaVpnService::class.java)) } catch (_: Throwable) {}
                android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ android.os.Process.killProcess(android.os.Process.myPid()) }, 700)
            }
        }
    }
    @JavascriptInterface fun isTv(): Boolean = isTelevision(activity)

    /** قطع فوری تونل (بدون انتظار برای پاک‌سازی‌های JS)؛ بازگشت بلافاصله */
    @JavascriptInterface fun vpnStopNow(): String {
        Thread { IwanaVpnService.instance?.stopTunnel(); killOrphans() }.start()
        return "1"
    }
    @JavascriptInterface fun vpnStop(id: Int) {
        pool.execute { IwanaVpnService.instance?.stopTunnel(); killOrphans(); ok(id) }
    }
    @JavascriptInterface fun killArm(id: Int, v: String) {
        pool.execute { IwanaVpnService.setKill(activity, v == "1"); ok(id) }
    }

    // ───────── انتخاب برنامه‌ها (فهرست کامل با آیکن و جستجو) ─────────
    private class AppRow(val pkg: String, val label: String, val system: Boolean)

    @Volatile private var appRows: List<AppRow>? = null
    private val iconCache = ConcurrentHashMap<String, android.graphics.drawable.Drawable>()

    /** فهرست برنامه‌ها (بدون آیکن) هنگام ورود در پس‌زمینه ساخته می‌شود تا انتخاب برنامه فوری باز شود */
    private fun loadRows(): List<AppRow> {
        appRows?.let { return it }
        synchronized(this) {
            appRows?.let { return it }
            val pm = activity.packageManager
            val rows = try {
                pm.getInstalledApplications(0).filter { it.packageName != activity.packageName }.map {
                    AppRow(it.packageName, pm.getApplicationLabel(it).toString(),
                        pm.getLaunchIntentForPackage(it.packageName) == null) // system=true یعنی بدون آیکن اجرا (اورلی/سرویس سیستمی): نشان داده نمی‌شود
                }.sortedWith(compareBy({ it.system }, { it.label.lowercase() }))
            } catch (_: Throwable) { emptyList() }
            appRows = rows
            return rows
        }
    }

    init {
        pool.execute { loadRows() }
        // برنامه تازه باز شده و تونل برقرار نیست: هسته‌های کمکی مانده از قبل را بکش
        if (!IwanaVpnService.active && !IwanaVpnService.connecting) pool.execute { try { java.io.File(activity.applicationInfo.nativeLibraryDir).listFiles()?.filter { it.name.startsWith("lib") && it.name.endsWith(".so") }?.forEach { killStale(it.path) } } catch (_: Throwable) {} }
    }

    @JavascriptInterface fun pickApps(id: Int, currentJson: String) {
        val cur = HashSet<String>()
        try { val a = JSONArray(currentJson); for (i in 0 until a.length()) cur.add(a.getString(i)) } catch (_: Throwable) {}
        pool.execute {
            val base = loadRows()
            val rows = base.filter { !it.system || it.pkg in cur }.sortedWith(compareBy({ !(it.pkg in cur) }, { it.system }, { it.label.lowercase() }))
            activity.runOnUiThread { showPicker(id, rows, cur) }
        }
    }

    private fun showPicker(id: Int, all: List<AppRow>, selected: HashSet<String>) {
        val a = activity
        val dp = a.resources.displayMetrics.density
        fun px(v: Int) = (v * dp).toInt()
        val root = android.widget.LinearLayout(a).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            setBackgroundColor(0xFF070520.toInt()); layoutDirection = android.view.View.LAYOUT_DIRECTION_RTL
            setPadding(0, px(28), 0, 0)
        }
        val title = android.widget.TextView(a).apply {
            text = "انتخاب برنامه‌ها"; setTextColor(0xFFFFFFFF.toInt()); textSize = 18f; setPadding(px(16), px(10), px(16), px(6))
        }
        val search = android.widget.EditText(a).apply {
            hint = "جستجوی برنامه…"; setHintTextColor(0x99FFFFFF.toInt()); setTextColor(0xFFFFFFFF.toInt()); setSingleLine()
        }
        var shown: List<AppRow> = all
        val list = android.widget.ListView(a).apply { divider = null }
        val adapter = object : android.widget.BaseAdapter() {
            override fun getCount() = shown.size
            override fun getItem(i: Int) = shown[i]
            override fun getItemId(i: Int) = i.toLong()
            override fun getView(i: Int, v: android.view.View?, parent: android.view.ViewGroup?): android.view.View {
                val r = shown[i]
                val row = android.widget.LinearLayout(a).apply {
                    orientation = android.widget.LinearLayout.HORIZONTAL; gravity = android.view.Gravity.CENTER_VERTICAL
                    setPadding(px(16), px(8), px(16), px(8))
                }
                val ic = android.widget.ImageView(a).apply { layoutParams = android.widget.LinearLayout.LayoutParams(px(44), px(44)); tag = r.pkg }
                val cached = iconCache[r.pkg]
                if (cached != null) ic.setImageDrawable(cached) else pool.execute {
                    val d = try { a.packageManager.getApplicationIcon(r.pkg) } catch (_: Throwable) { null }
                    if (d != null) { iconCache[r.pkg] = d; a.runOnUiThread { if (ic.tag == r.pkg) ic.setImageDrawable(d) } }
                }
                val col = android.widget.LinearLayout(a).apply {
                    orientation = android.widget.LinearLayout.VERTICAL; setPadding(px(12), 0, px(12), 0)
                    layoutParams = android.widget.LinearLayout.LayoutParams(0, android.view.ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                    addView(android.widget.TextView(a).apply { text = r.label; setTextColor(0xFFFFFFFF.toInt()); textSize = 15f; setSingleLine() })
                }
                val cb = android.widget.CheckBox(a).apply { isChecked = r.pkg in selected; isClickable = false; isFocusable = false }
                row.addView(ic); row.addView(col); row.addView(cb)
                return row
            }
        }
        list.adapter = adapter
        list.setOnItemClickListener { _, _, i, _ ->
            val p = shown[i].pkg
            if (!selected.add(p)) selected.remove(p)
            adapter.notifyDataSetChanged()
        }
        search.addTextChangedListener(object : android.text.TextWatcher {
            override fun afterTextChanged(e: android.text.Editable?) {
                val q = e?.toString()?.trim()?.lowercase() ?: ""
                shown = if (q.isEmpty()) all else all.filter { it.label.lowercase().contains(q) }
                adapter.notifyDataSetChanged()
            }
            override fun beforeTextChanged(s: CharSequence?, st: Int, c: Int, af: Int) {}
            override fun onTextChanged(s: CharSequence?, st: Int, b: Int, c: Int) {}
        })
        val bar = android.widget.LinearLayout(a).apply { orientation = android.widget.LinearLayout.HORIZONTAL; setPadding(px(12), px(8), px(12), px(12)) }
        val dlg = android.app.Dialog(a, android.R.style.Theme_Black_NoTitleBar_Fullscreen)
        var done = false
        fun finish(apply: Boolean) {
            if (done) return; done = true
            val arr = JSONArray(); if (apply) selected.forEach { arr.put(it) }
            if (apply) ok(id) { put("apps", arr) } else ok(id) { put("apps", JSONArray()); put("cancelled", true) }
            dlg.dismiss()
        }
        val okB = android.widget.Button(a).apply { text = "تأیید"; setOnClickListener { finish(true) }; layoutParams = android.widget.LinearLayout.LayoutParams(0, android.view.ViewGroup.LayoutParams.WRAP_CONTENT, 1f) }
        val noB = android.widget.Button(a).apply { text = "لغو"; setOnClickListener { finish(false) }; layoutParams = android.widget.LinearLayout.LayoutParams(0, android.view.ViewGroup.LayoutParams.WRAP_CONTENT, 1f) }
        bar.addView(okB); bar.addView(noB)
        root.addView(title); root.addView(search)
        root.addView(list, android.widget.LinearLayout.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        root.addView(bar)
        dlg.setContentView(root)
        dlg.setOnCancelListener { finish(false) }
        dlg.show()
    }
}
