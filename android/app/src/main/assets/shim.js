/* Cheeky Santa app bridge. Runs before the page's own scripts.
   The page thinks it is talking to the ElevenLabs web SDK; the call audio really runs in the Android app. */
(function () {
  if (window.__santaShim || !window.SantaNative) return;
  window.__santaShim = 1;
  var N = window.SantaNative, cur = null;

  function call(f, a) { if (typeof f === "function") { try { return f(a) } catch (e) { try { console.error("santa shim", e) } catch (x) {} } } }
  function fakeCtx() {
    return { context: { state: "running", sampleRate: 48000, get currentTime() { return performance.now() / 1000 },
      resume: function () { return Promise.resolve() }, suspend: function () { return Promise.resolve() }, close: function () { return Promise.resolve() },
      addEventListener: function () {}, removeEventListener: function () {} } };
  }

  function startSession(opts) {
    opts = opts || {};
    if (cur && !cur.done) { try { N.end() } catch (e) {} cur.done = true }
    var s = { opts: opts, id: "", level: 0, levelAt: 0, done: false, connected: false };
    var conv = {
      endSession: function () { if (!s.done) { try { if (N.endWithNote) N.endWithNote(traceText()); else N.end() } catch (e) {} finish({ reason: "user" }) } return Promise.resolve() },
      getId: function () { return s.id },
      isOpen: function () { return s.connected && !s.done },
      setMicMuted: function (m) { try { N.setMuted(!!m) } catch (e) {} },
      setVolume: function (v) { try { N.setVolume(Number(v && typeof v === "object" ? v.volume : v) || 0) } catch (e) {} },
      sendContextualUpdate: function (t) { try { N.contextualUpdate(String(t)) } catch (e) {} },
      sendUserMessage: function (t) { try { N.userMessage(String(t)) } catch (e) {} },
      sendUserActivity: function () { try { N.userActivity() } catch (e) {} },
      sendFeedback: function () {},
      getOutputVolume: function () { return performance.now() - s.levelAt <= 160 ? s.level : 0 },
      getInputVolume: function () { return 0 },
      getOutputByteFrequencyData: function () { var a = new Uint8Array(64), v = Math.min(255, Math.round(s.level * 255)); for (var i = 0; i < a.length; i++) a[i] = v; return a },
      getInputByteFrequencyData: function () { return new Uint8Array(64) },
      changeInputDevice: function () { return Promise.resolve() },
      changeOutputDevice: function () { return Promise.resolve() },
      input: fakeCtx(), output: fakeCtx(), native: true
    };
    flushQ(); needText = true; needSince = 0; gotStart = false; loudOn = false; everLoud = false; t0 = performance.now(); trace = [];
    function finish(d) { if (s.done) return; flushQ(); s.done = true; s.connected = false; if (cur === s) cur = null; call(opts.onStatusChange, { status: "disconnected" }); call(opts.onDisconnect, d || { reason: "user" }) }
    s.finish = finish; s.conv = conv; cur = s;
    call(opts.onConversationCreated, conv);
    call(opts.onStatusChange, { status: "connecting" });
    return new Promise(function (res, rej) {
      s.res = res; s.rej = rej;
      var send = { agentId: opts.agentId, textOnly: !!opts.textOnly, dynamicVariables: opts.dynamicVariables || {}, mediaStream: /[?&]loud=1/.test(location.search) };
      try { N.start(JSON.stringify(send)) } catch (e) { s.done = true; cur = null; rej(e) }
    });
  }

  /* Lip sync. Over this kind of connection the letter timings for a sentence can arrive well before its sound.
     Hold each piece until the moment its sound plays: pieces play back to back, and a piece never starts while the voice is silent. */
  var q = [], playHead = 0, lastLoud = 0, everLoud = false, pumpT = null;
  /* needText: a new reply is starting and its words have not arrived yet, so the page cannot know whose face goes with the sound */
  var needText = true, needSince = 0, gotStart = false, loudOn = false, t0 = 0, trace = [];
  function tr(code, x) { if (trace.length < 420) trace.push(Math.round(performance.now() - t0) + code + (x == null ? "" : x)) }
  function short(t, n) { return String(t || "").replace(/\s+/g, " ").slice(0, n) }
  function traceText() { var out = "APPDIAG v2 " + trace.join("|"); return out.length > 7000 ? out.slice(0, 7000) : out }
  window.__santaTrace = traceText;
  function pieceMs(a) { var st = a.char_start_times_ms || a.charStartTimesMs || [], du = a.char_durations_ms || a.charDurationsMs || [], n = st.length; return n ? (Number(st[n - 1]) || 0) + (Number(du[n - 1]) || 0) : 0 }
  function flushQ() { q = []; playHead = 0; lastLoud = 0; if (pumpT) { clearTimeout(pumpT); pumpT = null } }
  function pump() {
    if (pumpT) { clearTimeout(pumpT); pumpT = null }
    var s = cur; if (!s || s.done) { q = []; return }
    while (q.length) {
      var now = performance.now(), it = q[0];
      if (needText && now - (needSince || it.at) < 900) { if (!needSince) needSince = it.at; pumpT = setTimeout(pump, 25); return }
      if (now < playHead) { pumpT = setTimeout(pump, Math.min(40, playHead - now)); return }
      /* never start a piece while the voice is silent, the first one included; skip this only if no loudness readings are arriving at all */
      if (now - lastLoud > 70 && now - it.at < 2500 && (now - s.levelAt < 500 || now - it.at < 600)) { pumpT = setTimeout(pump, 20); return }
      q.shift(); playHead = now + pieceMs(it.a);
      tr("D", Math.round(now - it.at) + (needText ? "!" : ""));
      call(s.opts.onAudioAlignmentPlayback, { alignment: it.a }); call(s.opts.onAudioAlignment, { alignment: it.a });
    }
  }

  window.__santaEvent = function (name, o) {
    var s = cur; if (!s || s.done) return; var opts = s.opts; o = o || {};
    switch (name) {
      case "connect": case "started":
        if (o.conversationId) s.id = o.conversationId;
        if (!s.connected) { s.connected = true; if (s.res) { s.res(s.conv); s.res = null } /* let the page store the call object before its onConnect runs */ setTimeout(function () { if (s.done) return; call(opts.onStatusChange, { status: "connected" }); call(opts.onConnect, { conversationId: s.id }) }, 40) }
        break;
      case "mode": tr("M", String(o.mode).charAt(0)); call(opts.onModeChange, { mode: o.mode }); break;
      case "user": tr("U", short(o.message, 16)); needText = true; needSince = 0; gotStart = false; call(opts.onMessage, { source: "user", role: "user", message: o.message }); break;
      case "agent":
        tr("A", String(o.message || "").length + ":" + (String(o.message || "").match(/<[A-Za-z]+>/g) || []).join("") + short(String(o.message || "").replace(/<[^>]*>/g, ""), 14));
        /* the page only forgets the last reply when it is told a new one started: say so if the line did not */
        if (!gotStart) call(opts.onAgentChatResponsePart, { type: "start", text: "" });
        gotStart = false; needText = false;
        call(opts.onMessage, { source: "ai", role: "agent", message: o.message }); if (q.length) pump(); break;
      case "part":
        if (o.type === "start") { tr("Ps"); gotStart = true } else if (o.type === "delta" && needText) tr("Pd");
        if (o.type !== "stop" && (o.type === "start" || gotStart)) call(opts.onAgentChatResponsePart, { type: o.type, text: o.text });
        if (o.type === "delta" && gotStart && o.text) { needText = false; if (q.length) pump() }
        break;
      case "interruption": tr("I"); flushQ(); needText = true; needSince = 0; gotStart = false; call(opts.onInterruption, {}); break;
      case "alignment": if (o.alignment && o.alignment.chars) { tr("Q", Math.round(pieceMs(o.alignment)) + ":" + short(o.alignment.chars.join(""), 10)); q.push({ a: o.alignment, at: performance.now() }); pump() } break;
      case "level":
        var nowL = performance.now();
        s.level = Number(o.level) || 0; s.levelAt = nowL;
        if (s.level > 0.015) { if (!loudOn) { loudOn = true; tr("+") } lastLoud = nowL; everLoud = true; if (q.length) pump() }
        else if (loudOn && nowL - lastLoud > 120) { loudOn = false; tr("-", Math.round(nowL - lastLoud)) }
        break;
      case "tool":
        tr("T", o.name);
        var f = opts.clientTools && opts.clientTools[o.name];
        var back = function (r, bad) { if (o.expectsResponse) { try { N.toolResult(o.id, String(r == null ? "done" : r), !!bad) } catch (e) {} } };
        if (typeof f !== "function") { call(opts.onUnhandledClientToolCall, { tool_name: o.name, tool_call_id: o.id, parameters: o.parameters }); back("Tool not available: " + o.name, true); break }
        try { Promise.resolve(f(o.parameters || {})).then(function (r) { back(r, false) }, function (e) { back(String(e && e.message || e), true) }) } catch (e) { back(String(e && e.message || e), true) }
        break;
      case "error": call(opts.onError, o.message || "error"); break;
      case "startError":
        if (!s.connected && s.rej) { s.done = true; cur = null; var r = s.rej; s.rej = null; r(new Error(o.message || "The call could not start")) }
        else s.finish({ reason: "error", message: o.message });
        break;
      case "disconnect":
        if (!s.connected && s.rej) { s.done = true; cur = null; var rj = s.rej; s.rej = null; rj(new Error(o.message || "disconnected")) }
        else s.finish({ reason: o.reason || "agent", message: o.message });
        break;
      case "ended": s.finish({ reason: "user" }); break;
    }
  };

  var fake = { Conversation: { startSession: startSession }, native: true };
  try { Object.defineProperty(window, "ElevenLabsClient", { configurable: true, get: function () { return fake }, set: function () {} }) }
  catch (e) { window.ElevenLabsClient = fake }
  try { document.documentElement.classList.add("santa-app") } catch (e) {}
})();
