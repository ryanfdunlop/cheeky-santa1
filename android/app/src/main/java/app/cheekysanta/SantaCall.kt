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
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject

/**
 * One live call to the ElevenLabs agent using Android's own microphone and speaker
 * (ElevenLabs Android SDK over LiveKit), so no browser audio is involved.
 * Every event is handed to [emit] on the main thread as (name, json).
 */
class SantaCall(context: Context, private val emit: (String, JSONObject) -> Unit) {
    companion object {
        const val SITE = "https://ryanfdunlop.github.io"
        const val SDK_VERSION = "0.13.1"
    }

    private val ctx = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val http = OkHttpClient()
    private var session: ConversationSession? = null
    private var job: Job? = null
    private var lastLevel = 0L
    @Volatile private var generation = 0

    val active: Boolean get() = session != null || job?.isActive == true

    private fun send(gen: Int, name: String, build: JSONObject.() -> Unit = {}) {
        val o = JSONObject()
        try { o.build() } catch (_: Throwable) {}
        main.post { if (gen == generation) emit(name, o) }
    }

    /** The agent only accepts calls from Ryan's own site, so the app asks for its call token as that site. */
    private fun fetchToken(agentId: String): Pair<String?, String> {
        return try {
            val req = Request.Builder()
                .url("https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=$agentId&source=android_sdk&version=$SDK_VERSION")
                .header("Accept", "application/json")
                .header("Origin", SITE)
                .header("Referer", "$SITE/cheeky-santa1/")
                .build()
            http.newCall(req).execute().use { r ->
                val body = r.body?.string().orEmpty()
                if (!r.isSuccessful) return null to "token HTTP ${r.code} ${body.take(200)}"
                val t = JSONObject(body).optString("token")
                if (t.isBlank()) null to "token reply had no token" else t to "token ok"
            }
        } catch (e: Throwable) {
            null to "token error ${e.javaClass.simpleName} ${e.message}"
        }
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
                var token: String? = null
                if (!textOnly) {
                    val (t, note) = withContext(Dispatchers.IO) { fetchToken(agentId) }
                    token = t
                    send(gen, "log") { put("text", note) }
                }
                val cfg = ConversationConfig(
                    agentId = if (token == null) agentId else null,
                    conversationToken = token,
                    textOnly = textOnly,
                    dynamicVariables = toMap(opts.optJSONObject("dynamicVariables")),
                    useMediaStream = opts.optBoolean("mediaStream", false),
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
                    onAudioLevelChanged = { level ->
                        val now = SystemClock.uptimeMillis()
                        if (now - lastLevel >= 60) { lastLevel = now; send(gen, "level") { put("level", level.toDouble()) } }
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
