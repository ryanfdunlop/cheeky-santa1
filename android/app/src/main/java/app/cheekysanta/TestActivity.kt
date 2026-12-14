package app.cheekysanta

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.os.SystemClock
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject

/** One button: ring Santa with Android's own audio and show what happens. No painted page involved. */
class TestActivity : AppCompatActivity() {
    private lateinit var call: SantaCall
    private lateinit var log: TextView
    private lateinit var scroll: ScrollView
    private lateinit var button: Button
    private lateinit var loud: CheckBox
    private var t0 = 0L
    private var align = 0
    private var peak = 0.0
    private var lastSound = 0L
    private var loudAt = 0L

    private fun say(s: String) {
        val t = if (t0 == 0L) 0.0 else (SystemClock.uptimeMillis() - t0) / 1000.0
        log.append(String.format("%5.1f  %s\n", t, s))
        scroll.post { scroll.fullScroll(ScrollView.FOCUS_DOWN) }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val pad = (16 * resources.displayMetrics.density).toInt()
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(pad, pad * 3, pad, pad) }
        val title = TextView(this).apply {
            text = "Santa Line Test"; textSize = 26f; setTextColor(Color.rgb(246, 238, 220)); typeface = Typeface.DEFAULT_BOLD
        }
        val help = TextView(this).apply {
            text = "Tap Call Santa and listen. He should say one long greeting with no gaps, then you can talk to him."
            textSize = 16f; setTextColor(Color.rgb(220, 210, 190)); setPadding(0, pad / 2, 0, pad)
        }
        button = Button(this).apply {
            text = "Call Santa"; textSize = 22f; minHeight = pad * 5
            setOnClickListener { if (call.active) hangUp() else begin() }
        }
        loud = CheckBox(this).apply {
            text = "Music speaker mode (try this if the voice is too quiet)"; textSize = 15f
            setTextColor(Color.rgb(220, 210, 190)); setPadding(0, pad / 2, 0, pad / 2)
        }
        log = TextView(this).apply {
            textSize = 13f; typeface = Typeface.MONOSPACE; setTextColor(Color.rgb(200, 230, 200)); setTextIsSelectable(true)
        }
        scroll = ScrollView(this).apply { addView(log) }
        root.addView(title); root.addView(help); root.addView(button); root.addView(loud)
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        root.gravity = Gravity.TOP
        setContentView(root)

        call = SantaCall(this) { name, o -> onEvent(name, o) }
        say("Build " + BuildConfig.VERSION_NAME + ". Ready.")
    }

    private fun begin() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.RECORD_AUDIO), 7)
            return
        }
        t0 = SystemClock.uptimeMillis(); align = 0; peak = 0.0; lastSound = 0
        log.text = ""
        say("Calling...")
        button.text = "Hang up"
        val vars = JSONObject()
            .put("caller_name", "Ryan")
            .put("cheekiness", "set by the caller: match their tone.")
            .put("opening", "Ho ho ho! Santa here, on the brand new app line. If you can hear this whole sentence without it cutting out, then the app is working, the elves can stop panicking, and somebody owes Rusty a cookie. Now then, who am I speaking to?")
        call.start(JSONObject()
            .put("agentId", "agent_2901m9rz3ctjfc188h09969zsta1")
            .put("mediaStream", loud.isChecked)
            .put("dynamicVariables", vars))
    }

    private fun hangUp() { say("Hanging up"); call.end(); button.text = "Call Santa" }

    override fun onRequestPermissionsResult(code: Int, perms: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(code, perms, results)
        if (code == 7 && results.isNotEmpty() && results[0] == PackageManager.PERMISSION_GRANTED) begin()
        else say("Microphone was not allowed. Allow it in Settings, Apps, Santa Line Test, Permissions.")
    }

    private fun onEvent(name: String, o: JSONObject) {
        when (name) {
            "level" -> {
                val v = o.optDouble("level", 0.0)
                if (v > peak) peak = v
                if (v > 0.015) { if (SystemClock.uptimeMillis() - loudAt > 400) say("voice starts"); loudAt = SystemClock.uptimeMillis() }
            }
            "alignment" -> {
                align++
                if (align <= 12) {
                    val al = o.optJSONObject("alignment")
                    val st = al?.optJSONArray("char_start_times_ms"); val du = al?.optJSONArray("char_durations_ms")
                    val n = st?.length() ?: 0
                    val ms = if (n > 0) st!!.optDouble(n - 1, 0.0) + (du?.optDouble(n - 1, 0.0) ?: 0.0) else 0.0
                    val now = SystemClock.uptimeMillis()
                    say("lips #$align: $n letters, " + String.format("%.1f", ms / 1000) + " s of speech, voice " + (if (now - loudAt < 250) "sounding" else "silent"))
                }
            }
            "part" -> {}
            "user" -> say("YOU: " + o.optString("message"))
            "agent" -> say("CAST: " + o.optString("message"))
            "tool" -> {
                say("tool " + o.optString("name") + " " + o.optString("parameters"))
                if (o.optBoolean("expectsResponse")) call.toolResult(o.optString("id"), "done", false)
            }
            "disconnect", "ended", "startError" -> {
                say(name + " " + o.toString())
                say("lip sync pieces: $align, loudest voice level: " + String.format("%.2f", peak))
                button.text = "Call Santa"
            }
            else -> say(name + " " + o.toString())
        }
    }

    override fun onDestroy() { call.destroy(); super.onDestroy() }
}
