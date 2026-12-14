package app.cheekysanta

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject

/** The painted Santa page as the picture, with the call audio handled by Android (SantaCall). */
class MainActivity : AppCompatActivity() {
    companion object {
        /* A bundled build carries its own copy of the page (assets/www), so a test version can be tried without touching the live site. */
        val HOST = if (BuildConfig.BUNDLED) "appassets.androidplatform.net" else "ryanfdunlop.github.io"
        val HOME = if (BuildConfig.BUNDLED) "https://appassets.androidplatform.net/assets/www/index.html?app=1&calib=1" else "https://ryanfdunlop.github.io/cheeky-santa1/?app=1"
    }

    private lateinit var web: WebView
    private lateinit var call: SantaCall
    private var pending: JSONObject? = null
    private var shimAtStart = false
    private var shim = ""

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        volumeControlStream = android.media.AudioManager.STREAM_MUSIC
        try { android.widget.Toast.makeText(this, (if (BuildConfig.BUNDLED) "Cheeky Santa V8 test, build " else "Cheeky Santa app, build ") + packageManager.getPackageInfo(packageName, 0).versionName, android.widget.Toast.LENGTH_LONG).show() } catch (e: Exception) {}
        shim = assets.open("shim.js").bufferedReader().use { it.readText() }
        call = SantaCall(this) { name, o -> toPage(name, o) }

        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)
        web = WebView(this)
        web.setBackgroundColor(Color.rgb(14, 42, 32))
        setContentView(web)
        hideBars()

        val s = web.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.databaseEnabled = true
        s.mediaPlaybackRequiresUserGesture = false
        s.userAgentString = s.userAgentString.replace("; wv", "") + " CheekySantaApp/" + BuildConfig.VERSION_NAME
        web.addJavascriptInterface(Bridge(), "SantaNative")
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(web, shim, setOf("https://$HOST"))
            shimAtStart = true
        }
        web.webChromeClient = object : WebChromeClient() {
            /* The page never needs the browser microphone here: the app owns the mic. */
            override fun onPermissionRequest(request: PermissionRequest) { request.deny() }
        }
        val assetLoader = androidx.webkit.WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", androidx.webkit.WebViewAssetLoader.AssetsPathHandler(this)).build()
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): android.webkit.WebResourceResponse? =
                if (BuildConfig.BUNDLED) assetLoader.shouldInterceptRequest(request.url) else null
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val u = request.url
                if (u.host == HOST) return false
                try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (_: Throwable) {}
                return true
            }
            override fun onPageFinished(view: WebView, url: String?) {
                if (!shimAtStart) view.evaluateJavascript(shim, null)
            }
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (!request.isForMainFrame) return
                val html = "<html><body style='background:#0E2A20;color:#F6EEDC;font:20px sans-serif;padding:15vh 8vw;text-align:center'>" +
                    "<h2>The North Pole line is not answering</h2><p>Check your Wi-Fi or signal, then tap below.</p>" +
                    "<p><a style='display:inline-block;background:#C4212B;color:#fff;padding:18px 34px;border-radius:14px;text-decoration:none' href='$HOME'>Try again</a></p></body></html>"
                view.loadDataWithBaseURL("https://$HOST/offline", html, "text/html", "utf-8", null)
            }
        }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (call.active) return
                if (web.canGoBack()) web.goBack() else { isEnabled = false; onBackPressedDispatcher.onBackPressed() }
            }
        })
        if (savedInstanceState == null) web.loadUrl(HOME)
    }

    private fun hideBars() {
        WindowCompat.setDecorFitsSystemWindows(window, true)
        val c = WindowInsetsControllerCompat(window, window.decorView)
        c.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        c.hide(WindowInsetsCompat.Type.statusBars())
    }

    private var levelBusy = false
    private var latestLevel: JSONObject? = null
    private var destroyed = false

    private fun toPage(name: String, o: JSONObject) {
        if (destroyed) return
        /* Loudness readings are frequent: never let them queue up behind a busy page, only the newest one matters. */
        if (name == "pcm") {
            /* timed loudness batches carry their own timestamps, so they are simply handed over in order */
            web.evaluateJavascript("window.__santaEvent&&window.__santaEvent('pcm'," + o.toString() + ")", null)
            return
        }
        if (name == "level") {
            if (levelBusy) { latestLevel = o; return }
            levelBusy = true
            web.evaluateJavascript("window.__santaEvent&&window.__santaEvent('level'," + o.toString() + ")") {
                levelBusy = false
                val next = latestLevel
                latestLevel = null
                if (next != null && !destroyed) toPage("level", next)
            }
            return
        }
        web.evaluateJavascript("window.__santaEvent&&window.__santaEvent(" + JSONObject.quote(name) + "," + o.toString() + ")", null)
    }

    private fun hasMic() = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    private fun startCall(opts: JSONObject) {
        if (opts.optBoolean("textOnly") || hasMic()) { call.start(opts); return }
        pending = opts
        ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.RECORD_AUDIO), 7)
    }

    override fun onRequestPermissionsResult(code: Int, perms: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(code, perms, results)
        if (code != 7) return
        val opts = pending ?: return
        pending = null
        if (results.isNotEmpty() && results[0] == PackageManager.PERMISSION_GRANTED) call.start(opts)
        else toPage("startError", JSONObject().put("message", "microphone permission denied"))
    }

    /** Called by the page (through shim.js) on a background thread. */
    inner class Bridge {
        @JavascriptInterface fun start(json: String) { val o = JSONObject(json); runOnUiThread { startCall(o) } }
        @JavascriptInterface fun end() { runOnUiThread { call.end() } }
        @JavascriptInterface fun endWithNote(note: String) { runOnUiThread { call.endWithNote(note) } }
        @JavascriptInterface fun setMuted(muted: Boolean) { runOnUiThread { call.setMuted(muted) } }
        @JavascriptInterface fun setVolume(v: Double) { runOnUiThread { call.setVolume(v.toFloat()) } }
        @JavascriptInterface fun contextualUpdate(text: String) { runOnUiThread { call.contextualUpdate(text) } }
        @JavascriptInterface fun userMessage(text: String) { runOnUiThread { call.userMessage(text) } }
        @JavascriptInterface fun userActivity() { runOnUiThread { call.userActivity() } }
        @JavascriptInterface fun toolResult(id: String, result: String, isError: Boolean) { runOnUiThread { call.toolResult(id, result, isError) } }
        @JavascriptInterface fun version(): String = BuildConfig.VERSION_NAME
        /** The app's monotonic clock in milliseconds. The page reads it a few times to line its own clock up with it. */
        @JavascriptInterface fun clock(): Double = call.clock()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) { super.onWindowFocusChanged(hasFocus); if (hasFocus) hideBars() }
    override fun onResume() { super.onResume(); web.onResume() }
    override fun onPause() { web.onPause(); super.onPause() }
    /* Never leave the microphone live while the app is out of sight. */
    override fun onStop() { if (!isChangingConfigurations && call.active) call.end(); super.onStop() }
    override fun onDestroy() { destroyed = true; call.destroy(); web.destroy(); super.onDestroy() }
}
