package app.cheekysanta

import android.content.Context
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import io.elevenlabs.ConversationClient
import io.elevenlabs.ConversationConfig
import io.elevenlabs.ConversationSession
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.nio.ByteOrder
import org.json.JSONArray
import org.json.JSONObject

/**
 * One live call to the ElevenLabs agent using Android's own microphone and speaker
 * (ElevenLabs Android SDK over LiveKit), so no browser audio is involved.
 * Every event is handed to [emit] on the main thread as (name, json).
 */
class SantaCall(context: Context, private val emit: (String, JSONObject) -> Unit) {
    companion object {
        const val SDK_VERSION = "0.13.1"
    }

    private val ctx = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var session: ConversationSession? = null
    private var job: Job? = null
    @Volatile private var lastLevel = 0L
    @Volatile private var frameSeen = 0L
    /* Voice loudness is measured on every 10 ms block of sound and sent to the page in small batches, each stamped with
       the monotonic time its first block reached the phone's audio output. The page turns that into the time it is heard. */
    private val batch = DoubleArray(8)
    private var batchN = 0
    private var batchT = 0.0
    private var batchStep = 10.0
    private var batchRate = 0
    private var batchCh = 0
    private var batchFrames = 0
    @Volatile private var route = "speaker"
    @Volatile private var latencyMs = 100
    @Volatile private var latencySource = "default"
    private var media = false
    private var alignSeen = 0
    private val audio = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private var deviceWatch: AudioDeviceCallback? = null

    /** Monotonic milliseconds, the one clock shared with the page (see Bridge.clock in MainActivity). */
    fun clock(): Double = SystemClock.elapsedRealtimeNanos() / 1e6

    /* Which output the voice is going to, and roughly how long the phone takes to turn written samples into sound.
       Android gives no playout timestamp for a call that LiveKit plays, so this is an estimate: the system's own
       reported output latency where it can be read, otherwise a typical figure for that kind of output, plus the
       small buffer the call keeps in front of the speaker. The page lets the user trim it per output. */
    private fun readRoute(gen: Int) {
        try {
            var type = -1
            if (!media && Build.VERSION.SDK_INT >= 31) type = audio.communicationDevice?.type ?: -1
            if (type == -1) {
                val outs = audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
                val bt = outs.firstOrNull { it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || it.type == 26 || it.type == 27 || it.type == 23 }
                val wired = outs.firstOrNull { it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET || it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || it.type == AudioDeviceInfo.TYPE_USB_HEADSET }
                type = when {
                    bt != null -> bt.type
                    wired != null -> wired.type
                    else -> AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
                }
            }
            val r = when (type) {
                AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_BLUETOOTH_SCO, 26, 27, 23 -> "bluetooth"
                AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_USB_HEADSET, AudioDeviceInfo.TYPE_USB_DEVICE -> "wired"
                AudioDeviceInfo.TYPE_BUILTIN_EARPIECE -> "earpiece"
                else -> "speaker"
            }
            var reported = -1
            try {
                val m = AudioManager::class.java.getMethod("getOutputLatency", Int::class.javaPrimitiveType)
                reported = (m.invoke(audio, if (media) AudioManager.STREAM_MUSIC else AudioManager.STREAM_VOICE_CALL) as Int)
            } catch (_: Throwable) {}
            val typical = when (r) { "bluetooth" -> 200; "wired" -> 50; "earpiece" -> 60; else -> 70 }
            val buffer = 30
            val ok = reported in 5..600
            val total = (if (ok) reported else typical) + buffer
            val src = if (ok) "reported" else "typical"
            if (r != route || total != latencyMs || src != latencySource) {
                route = r; latencyMs = total; latencySource = src
                send(gen, "route") { put("route", r); put("latency", total); put("reported", reported); put("buffer", buffer); put("source", src); put("type", type) }
            }
        } catch (_: Throwable) {}
    }

    private fun watchRoute(gen: Int) {
        unwatchRoute()
        val cb = object : AudioDeviceCallback() {
            override fun onAudioDevicesAdded(added: Array<out AudioDeviceInfo>?) { main.postDelayed({ readRoute(gen) }, 600) }
            override fun onAudioDevicesRemoved(removed: Array<out AudioDeviceInfo>?) { main.postDelayed({ readRoute(gen) }, 600) }
        }
        deviceWatch = cb
        try { audio.registerAudioDeviceCallback(cb, main) } catch (_: Throwable) {}
    }

    private fun unwatchRoute() {
        val cb = deviceWatch ?: return
        deviceWatch = null
        try { audio.unregisterAudioDeviceCallback(cb) } catch (_: Throwable) {}
    }
    @Volatile private var generation = 0

    val active: Boolean get() = session != null || job?.isActive == true

    private fun send(gen: Int, name: String, build: JSONObject.() -> Unit = {}) {
        val o = JSONObject()
        try { o.build() } catch (_: Throwable) {}
        main.post { if (gen == generation) emit(name, o) }
    }

    private fun toMap(o: JSONObject?): Map<String, Any>? {
        if (o == null) return null
        val m = HashMap<String, Any>()
        val it = o.keys()
        while (it.hasNext()) {
            val k = it.next()
            val v = o.opt(k) ?: continue
            if (v == JSONObject.NULL) continue
            m[k] = if (v is JSONObject || v is JSONArray) v.toString() else v
        }
        return m
    }

    private fun toJson(v: Any?): Any? = when (v) {
        null -> JSONObject.NULL
        is Map<*, *> -> JSONObject().also { o -> v.forEach { (k, x) -> o.put(k.toString(), toJson(x)) } }
        is Iterable<*> -> JSONArray().also { a -> v.forEach { x -> a.put(toJson(x)) } }
        is Array<*> -> JSONArray().also { a -> v.forEach { x -> a.put(toJson(x)) } }
        is Number, is Boolean, is String -> v
        else -> v.toString()
    }

    fun start(opts: JSONObject) {
        if (active) return
        val gen = ++generation
        job = scope.launch {
            try {
                val agentId = opts.getString("agentId")
                val textOnly = opts.optBoolean("textOnly", false)
                media = opts.optBoolean("mediaStream", false)
                route = ""; alignSeen = 0; batchN = 0
                watchRoute(gen)
                val cfg = ConversationConfig(
                    agentId = agentId,
                    textOnly = textOnly,
                    dynamicVariables = toMap(opts.optJSONObject("dynamicVariables")),
                    useMediaStream = opts.optBoolean("mediaStream", false),
                    /* every raw line message: used for the "who is speaking now" announcements, which the SDK does not surface itself */
                    onMessage = { _, raw ->
                        if (raw.contains("\"agent_speaker\"")) {
                            try {
                                val ev = JSONObject(raw).optJSONObject("agent_speaker_event")
                                val voice = ev?.optString("voice_id").orEmpty()
                                if (voice.isNotEmpty()) send(gen, "speaker") { put("voice_id", voice) }
                            } catch (_: Throwable) {}
                        }
                    },
                    onConnect = { id ->
                        send(gen, "connect") { put("conversationId", id) }
                        main.post { readRoute(gen) }
                        main.postDelayed({ if (gen == generation) readRoute(gen) }, 1500)
                        main.postDelayed({ if (gen == generation) readRoute(gen) }, 6000)
                    },
                    onStatusChange = { s -> send(gen, "status") { put("status", s.name.lowercase()) } },
                    onModeChange = { m -> send(gen, "mode") { put("mode", m.name.lowercase()) } },
                    onUserTranscriptEvent = { text, _ -> send(gen, "user") { put("message", text) } },
                    onAgentResponseEvent = { text, _ -> send(gen, "agent") { put("message", text) } },
                    onAgentResponsePartEvent = { type, text, _ ->
                        send(gen, "part") { put("type", type.name.lowercase()); put("text", text) }
                    },
                    onAgentResponseCorrectionEvent = { text, _ -> send(gen, "correction") { put("message", text) } },
                    onInterruption = { _ -> send(gen, "interruption") },
                    /* Letter timings, when ElevenLabs sends them on this kind of connection. Passed on whole, with the time they
                       arrived; only the shape of the first few (key names and lengths, never the words) goes in the debug trace. */
                    onAudioAlignment = { a ->
                        val at = clock()
                        val n = ++alignSeen
                        send(gen, "alignment") {
                            put("alignment", toJson(a)); put("t", at); put("n", n)
                            if (n <= 6) put("shape", a.entries.joinToString(",") { e -> e.key + ":" + ((e.value as? Collection<*>)?.size ?: (e.value as? Map<*, *>)?.size ?: 1) })
                        }
                    },
                    /* Real loudness of the voice as it plays, about 30 times a second, so the mouth moves smoothly. */
                    onAudioFrame = { f ->
                        try {
                            if (f.bitsPerSample == 16) {
                                val t = clock()
                                val sb = f.audioData.duplicate().order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
                                val n = sb.remaining()
                                if (n > 0) {
                                    var sum = 0.0
                                    var i = 0
                                    while (i < n) { val v = sb.get(i) / 32768.0; sum += v * v; i += 2 }
                                    val level = Math.min(1.0, Math.sqrt(sum / ((n + 1) / 2)) * 2.5)
                                    val step = if (f.sampleRate > 0) f.numberOfFrames * 1000.0 / f.sampleRate else 10.0
                                    frameSeen = SystemClock.uptimeMillis()
                                    if (batchN == 0) { batchT = t; batchStep = step; batchRate = f.sampleRate; batchCh = f.channelCount; batchFrames = f.numberOfFrames }
                                    batch[batchN++] = level
                                    /* four blocks (about 40 ms) to a batch: 25 small messages a second instead of 100 */
                                    if (batchN >= 4 || batchN >= batch.size) {
                                        val arr = JSONArray()
                                        for (k in 0 until batchN) arr.put(Math.round(batch[k] * 1000.0) / 1000.0)
                                        val t0 = batchT; val st = batchStep; val sr = batchRate; val ch = batchCh; val nf = batchFrames; val lat = latencyMs
                                        batchN = 0
                                        send(gen, "pcm") { put("t", t0); put("d", st); put("l", arr); put("sr", sr); put("ch", ch); put("nf", nf); put("lat", lat) }
                                    }
                                }
                            }
                        } catch (_: Throwable) {}
                    },
                    /* Coarse fallback, only used if raw voice frames are not arriving. */
                    onAudioLevelChanged = { level ->
                        val now = SystemClock.uptimeMillis()
                        if (now - frameSeen > 1000 && now - lastLevel >= 60) { lastLevel = now; val t = clock(); send(gen, "level") { put("level", level.toDouble()); put("t", t) } }
                    },
                    onUnhandledClientToolCall = { call ->
                        send(gen, "tool") {
                            put("name", call.toolName)
                            put("id", call.toolCallId)
                            put("expectsResponse", call.expectsResponse)
                            put("parameters", toJson(call.parameters))
                        }
                    },
                    onError = { code, message -> send(gen, "error") { put("code", code); put("message", message ?: "") } },
                    onDisconnect = { d ->
                        session = null
                        unwatchRoute()
                        send(gen, "disconnect") { put("reason", d.reason); put("message", d.toString().take(300)) }
                    },
                )
                val s = ConversationClient.startSession(cfg, ctx)
                if (gen != generation) { try { s.endSession() } catch (_: Throwable) {}; return@launch }
                session = s
                send(gen, "started") { put("conversationId", s.getId() ?: "") }
            } catch (e: Throwable) {
                session = null
                send(gen, "startError") { put("message", "${e.javaClass.simpleName}: ${e.message}") }
            }
        }
    }

    fun end() {
        unwatchRoute()
        val s = session
        session = null
        val gen = generation
        scope.launch {
            try { job?.cancel() } catch (_: Throwable) {}
            try { s?.endSession() } catch (_: Throwable) {}
            send(gen, "ended")
        }
    }

    /** Test builds only: leave a short timing note on the call record (the caller's own ElevenLabs account), then hang up. */
    fun endWithNote(note: String) {
        val s = session
        if (s == null) { end(); return }
        try { s.sendContextualUpdate(note.take(7000)) } catch (_: Throwable) {}
        main.postDelayed({ end() }, 450)
    }

    fun contextualUpdate(text: String) { try { session?.sendContextualUpdate(text) } catch (_: Throwable) {} }
    fun userMessage(text: String) { try { session?.sendUserMessage(text) } catch (_: Throwable) {} }
    fun userActivity() { try { session?.sendUserActivity() } catch (_: Throwable) {} }
    fun toolResult(id: String, result: String, isError: Boolean) {
        try { session?.sendToolResult(id, result, isError) } catch (_: Throwable) {}
    }
    fun setMuted(muted: Boolean) { val s = session ?: return; scope.launch { try { s.setMicMuted(muted) } catch (_: Throwable) {} } }
    fun setVolume(v: Float) { try { session?.setVolume(v.coerceIn(0f, 1f)) } catch (_: Throwable) {} }

    fun destroy() {
        unwatchRoute()
        generation++
        val s = session
        session = null
        if (s != null) scope.launch { try { s.endSession() } catch (_: Throwable) {}; scope.cancel() } else scope.cancel()
    }
}
