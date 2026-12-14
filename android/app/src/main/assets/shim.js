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
    var s = { opts: opts, id: "", level: 0, done: false, connected: false };
    var conv = {
      endSession: function () { if (!s.done) { try { N.end() } catch (e) {} finish({ reason: "user" }) } return Promise.resolve() },
      getId: function () { return s.id },
      isOpen: function () { return s.connected && !s.done },
      setMicMuted: function (m) { try { N.setMuted(!!m) } catch (e) {} },
      setVolume: function (v) { try { N.setVolume(Number(v && typeof v === "object" ? v.volume : v) || 0) } catch (e) {} },
      sendContextualUpdate: function (t) { try { N.contextualUpdate(String(t)) } catch (e) {} },
      sendUserMessage: function (t) { try { N.userMessage(String(t)) } catch (e) {} },
      sendUserActivity: function () { try { N.userActivity() } catch (e) {} },
      sendFeedback: function () {},
      getOutputVolume: function () { return s.level },
      getInputVolume: function () { return 0 },
      getOutputByteFrequencyData: function () { var a = new Uint8Array(64), v = Math.min(255, Math.round(s.level * 255)); for (var i = 0; i < a.length; i++) a[i] = v; return a },
      getInputByteFrequencyData: function () { return new Uint8Array(64) },
      changeInputDevice: function () { return Promise.resolve() },
      changeOutputDevice: function () { return Promise.resolve() },
      input: fakeCtx(), output: fakeCtx(), native: true
    };
    function finish(d) { if (s.done) return; s.done = true; s.connected = false; if (cur === s) cur = null; call(opts.onStatusChange, { status: "disconnected" }); call(opts.onDisconnect, d || { reason: "user" }) }
    s.finish = finish; s.conv = conv; cur = s;
    call(opts.onConversationCreated, conv);
    call(opts.onStatusChange, { status: "connecting" });
    return new Promise(function (res, rej) {
      s.res = res; s.rej = rej;
      var send = { agentId: opts.agentId, textOnly: !!opts.textOnly, dynamicVariables: opts.dynamicVariables || {}, mediaStream: /[?&]loud=1/.test(location.search) };
      try { N.start(JSON.stringify(send)) } catch (e) { s.done = true; cur = null; rej(e) }
    });
  }

  window.__santaEvent = function (name, o) {
    var s = cur; if (!s || s.done) return; var opts = s.opts; o = o || {};
    switch (name) {
      case "connect": case "started":
        if (o.conversationId) s.id = o.conversationId;
        if (!s.connected) { s.connected = true; if (s.res) { s.res(s.conv); s.res = null } /* let the page store the call object before its onConnect runs */ setTimeout(function () { if (s.done) return; call(opts.onStatusChange, { status: "connected" }); call(opts.onConnect, { conversationId: s.id }) }, 40) }
        break;
      case "mode": call(opts.onModeChange, { mode: o.mode }); break;
      case "user": call(opts.onMessage, { source: "user", role: "user", message: o.message }); break;
      case "agent": call(opts.onMessage, { source: "ai", role: "agent", message: o.message }); break;
      case "part": call(opts.onAgentChatResponsePart, { type: o.type, text: o.text }); break;
      case "interruption": call(opts.onInterruption, {}); break;
      case "alignment": call(opts.onAudioAlignmentPlayback, { alignment: o.alignment }); call(opts.onAudioAlignment, { alignment: o.alignment }); break;
      case "level": s.level = Number(o.level) || 0; break;
      case "tool":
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
