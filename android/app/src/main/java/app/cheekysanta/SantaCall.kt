package app.cheekysanta

import android.content.Context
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
    private var framePeak = 0.0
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
                    onConnect = { id -> send(gen, "connect") { put("conversationId", id) } },
                    onStatusChange = { s -> send(gen, "status") { put("status", s.name.lowercase()) } },
                    onModeChange = { m -> send(gen, "mode") { put("mode", m.name.lowercase()) } },
                    onUserTranscriptEvent = { text, _ -> send(gen, "user") { put("message", text) } },
                    onAgentResponseEvent = { text, _ -> send(gen, "agent") { put("message", text) } },
                    onAgentResponsePartEvent = { type, text, _ ->
                        send(gen, "part") { put("type", type.name.lowercase()); put("text", text) }
                    },
                    onAgentResponseCorrectionEvent = { text, _ -> send(gen, "correction") { put("message", text) } },
                    onInterruption = { _ -> send(gen, "interruption") },
                    onAudioAlignment = { a -> send(gen, "alignment") { put("alignment", toJson(a)) } },
                    /* Real loudness of the voice as it plays, about 30 times a second, so the mouth moves smoothly. */
                    onAudioFrame = { f ->
                        try {
                            if (f.bitsPerSample == 16) {
                                val sb = f.audioData.duplicate().order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
                                val n = sb.remaining()
                                if (n > 0) {
                                    var sum = 0.0
                                    var i = 0
                                    while (i < n) { val v = sb.get(i) / 32768.0; sum += v * v; i += 2 }
                                    val rms = Math.sqrt(sum / ((n + 1) / 2))
                                    if (rms > framePeak) framePeak = rms
                                    val now = SystemClock.uptimeMillis()
                                    frameSeen = now
                                    if (now - lastLevel >= 33) {
                                        lastLevel = now
                                        val out = Math.min(1.0, framePeak * 2.5)
                                        framePeak = 0.0
                                        send(gen, "level") { put("level", out) }
                                    }
                                }
                            }
                        } catch (_: Throwable) {}
                    },
                    /* Coarse fallback, only used if raw voice frames are not arriving. */
                    onAudioLevelChanged = { level ->
                        val now = SystemClock.uptimeMillis()
                        if (now - frameSeen > 1000 && now - lastLevel >= 60) { lastLevel = now; send(gen, "level") { put("level", level.toDouble()) } }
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
        generation++
        val s = session
        session = null
        if (s != null) scope.launch { try { s.endSession() } catch (_: Throwable) {}; scope.cancel() } else scope.cancel()
    }
}
