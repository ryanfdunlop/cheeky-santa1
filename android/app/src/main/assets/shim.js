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
      setMicMuted: function (m) { tr("m", m ? 1 : 0); try { N.setMuted(!!m) } catch (e) {} },
      setVolume: function (v) { try { N.setVolume(Number(v && typeof v === "object" ? v.volume : v) || 0) } catch (e) {} },
      sendContextualUpdate: function (t) { tr("c"); try { N.contextualUpdate(String(t)) } catch (e) {} },
      sendUserMessage: function (t) { try { N.userMessage(String(t)) } catch (e) {} },
      sendUserActivity: function () { tr("ua"); try { N.userActivity() } catch (e) {} },
      sendFeedback: function () {},
      getOutputVolume: function () { return performance.now() - s.levelAt <= 160 ? s.level : 0 },
      getInputVolume: function () { return 0 },
      getOutputByteFrequencyData: function () { var a = new Uint8Array(64), v = Math.min(255, Math.round(s.level * 255)); for (var i = 0; i < a.length; i++) a[i] = v; return a },
      getInputByteFrequencyData: function () { return new Uint8Array(64) },
      changeInputDevice: function () { return Promise.resolve() },
      changeOutputDevice: function () { return Promise.resolve() },
      input: fakeCtx(), output: fakeCtx(), native: true
    };
    resetSync(); spkSeen = false; rate = {}; t0 = performance.now(); trace = []; lastTick = 0;
    if (tickT) clearInterval(tickT); tickT = setInterval(tick, 40);
    function finish(d) { if (s.done) return; if (tickT) { clearInterval(tickT); tickT = null } s.done = true; s.connected = false; if (cur === s) cur = null; call(opts.onStatusChange, { status: "disconnected" }); call(opts.onDisconnect, d || { reason: "user" }) }
    s.finish = finish; s.conv = conv; cur = s;
    call(opts.onConversationCreated, conv);
    call(opts.onStatusChange, { status: "connecting" });
    return new Promise(function (res, rej) {
      s.res = res; s.rej = rej;
      var send = { agentId: opts.agentId, textOnly: !!opts.textOnly, dynamicVariables: opts.dynamicVariables || {}, mediaStream: /[?&]loud=1/.test(location.search) };
      try { N.start(JSON.stringify(send)) } catch (e) { s.done = true; cur = null; rej(e) }
    });
  }

  /* Who is talking, and where in the reply.
     Over this kind of connection ElevenLabs sends no letter timings. The app builds them itself:
     - the reply's script arrives as text, with a tag around each character's lines;
     - the server announces each change of voice just before that voice's sound ("speaker" events);
     - the app measures the real sound about 30 times a second.
     From those it feeds the page small timed pieces of the script, so its own face, caption and mouth code runs as on the web. */
  var MS = 66;                       /* voiced milliseconds per letter, a starting guess; learned per voice as the call goes on */
  var VOICES = { K2MQONlpJQznawziKuWo: "santa", oziQoZpSgDi5vLkJazOA: "mrsclaus", Iw4KWgUfWFXGpTYoe1rf: "operator", dUcL4DScwPcskBKlSFYE: "rusty", oU6B2ayNaxkNVzjhzslA: "rudolph" };
  var rate = {}, text = "", segs = [], segIdx = 0, fed = 0, voiced = 0, lastTick = 0, lastLoud = 0, quietFrom = 0, loudOn = false;
  var mode = "listening", gotStart = false, spkSeen = false, spkCount = 0, learned = false, pendingSpk = null, started = false, tickT = null, t0 = 0, trace = [];
  function tr(code, x) { if (trace.length < 420) trace.push(Math.round(performance.now() - t0) + code + (x == null ? "" : x)) }
  function short(t, n) { return String(t || "").replace(/\s+/g, " ").slice(0, n) }
  function traceText() { var out = "APPDIAG v4 " + trace.join("|"); return out.length > 7000 ? out.slice(0, 7000) : out }
  window.__santaTrace = traceText;
  function clean(t) { return String(t).replace(/\[[^\]]*\]/g, " ").replace(/<[^>]*>/g, " ").replace(/\s*[—–]\s*/g, ", ").replace(/\s+/g, " ").trim() }
  function parse(raw) {
    var out = [], re = /<\s*([A-Za-z_]+)\s*>([\s\S]*?)(<\s*\/\s*\1\s*>|$)/g, last = 0, m;
    function push(who, t) { t = clean(t); if (!t) return; var o = out[out.length - 1]; if (o && o.who === who) o.text += " " + t; else out.push({ who: who, text: t }) }
    raw = String(raw || "");
    while ((m = re.exec(raw))) { if (m.index > last) push("santa", raw.slice(last, m.index)); push(m[1].toLowerCase(), m[2]); last = re.lastIndex }
    if (last < raw.length) push("santa", raw.slice(last));
    return out;
  }
  /* where in a part's lines a pause is likely: after each comma or sentence end, as a share of the lines */
  function marks(t) { var out = [], re = /[,.!?;:]+["')]*\s+/g, m; while ((m = re.exec(t))) out.push((m.index + m[0].length) / t.length); return out }
  function setText(raw) {
    var old = segs; text = raw; segs = parse(raw);
    for (var i = 0; i < segs.length; i++) { segs[i].b = marks(segs[i].text); if (old[i] && old[i].step && old[i].who === segs[i].who) segs[i].step = old[i].step }
  }
  function newReply() { text = ""; segs = []; segIdx = 0; fed = 0; voiced = 0; spkCount = 0; pendingSpk = null; started = false; learned = false }
  function resetSync() { newReply(); lastLoud = 0; quietFrom = 0; loudOn = false; gotStart = false; mode = "listening" }
  function give(s, str, step) {
    var chars = str.split(""), st = [], du = [], i;
    for (i = 0; i < chars.length; i++) { st.push(Math.round(i * step)); du.push(Math.round(step)) }
    var a = { chars: chars, char_start_times_ms: st, char_durations_ms: du };
    call(s.opts.onAudioAlignmentPlayback, { alignment: a }); call(s.opts.onAudioAlignment, { alignment: a });
  }
  function msOf(seg) {
    if (seg.step) return seg.step; if (rate[seg.who]) return rate[seg.who];
    var n = 0, sum = 0, k; for (k in rate) { n++; sum += rate[k] } return n ? sum / n : MS;
  }
  /* move to the next character's lines: finish the old lines at once so the page's place in the script is exact, then start the new ones */
  function nextSeg(s, why) {
    var old = segs[segIdx]; if (!old || segIdx + 1 >= segs.length) return false;
    learn(old);
    if (fed < old.text.length) give(s, old.text.slice(fed), 0);
    segIdx++; fed = 0; voiced = 0; pendingSpk = null;
    tr("S", why + segs[segIdx].who.slice(0, 3));
    return true;
  }
  /* how fast this voice really speaks: its voiced time over the letters it just said */
  function learn(seg) {
    if (!seg || seg.text.length < 25 || voiced < 1200) return;
    var r = Math.min(90, Math.max(45, voiced / seg.text.length));
    rate[seg.who] = rate[seg.who] ? (rate[seg.who] + r) / 2 : r; tr("R", seg.who.slice(0, 3) + Math.round(rate[seg.who]));
  }
  function feed(s) {
    var seg = segs[segIdx]; if (!seg) return;
    var step = msOf(seg), want = Math.min(seg.text.length, Math.floor(voiced / step) + 1);
    if (fed >= want && !(fed === 0 && seg.text.length)) return;
    /* hand over about a second of letters at a time, ending on a word */
    var end = Math.min(seg.text.length, fed + 14), sp = seg.text.indexOf(" ", end);
    end = sp < 0 || sp - fed > 26 ? (seg.text.length - end < 8 ? seg.text.length : end) : sp + 1;
    if (seg.text.length - end < 6) end = seg.text.length;
    give(s, seg.text.slice(fed, end), step); fed = end;
  }
  function tick() {
    var s = cur; if (!s || s.done) return;
    var now = performance.now(), dt = Math.min(120, now - (lastTick || now)); lastTick = now;
    var loud = now - lastLoud < 110;
    if (loudOn && now - lastLoud > 130) { loudOn = false; quietFrom = lastLoud; tr("-") }
    if (mode === "speaking" && now - lastLoud > 1800) { mode = "listening"; tr("Ml"); if (started && segIdx === segs.length - 1 && !learned) { learned = true; learn(segs[segIdx]) } call(s.opts.onModeChange, { mode: "listening" }) }
    if (!started || !segs.length) return;
    if (loud) voiced += dt;
    var seg = segs[segIdx], more = segIdx + 1 < segs.length;
    if (more && seg) {
      var prog = voiced / (seg.text.length * msOf(seg));
      if (prog > 1.35) nextSeg(s, "x");
    }
    if (loud) feed(s);
  }
  function onLoud(s, now) {
    var gap = quietFrom ? now - quietFrom : 0, wasQuiet = !loudOn;
    if (wasQuiet) { loudOn = true; tr("+", Math.round(gap)) }
    lastLoud = now;
    if (!wasQuiet) return;
    if (mode !== "speaking") { mode = "speaking"; tr("Ms"); call(s.opts.onModeChange, { mode: "speaking" }) }
    if (!started) { started = true; voiced = 0; fed = 0; segIdx = 0; feed(s); return }
    var seg = segs[segIdx], more = segIdx + 1 < segs.length;
    if (!seg) return;
    /* The server's voice change signal comes seconds before that voice is heard, so it cannot time the change.
       The change is the first pause after nearly all of these lines have been said, at this voice's own speed. */
    if (gap >= 100 && pauseAt(seg, more) && more) { nextSeg(s, "g"); feed(s) }
  }
  /* A pause just ended. Match it to the nearest likely pause in the lines. True when that is the end of this part.
     Otherwise the match shows this voice's real speed so far, and the place in the lines is corrected to it. */
  function pauseAt(seg, more) {
    var len = seg.text.length, p = voiced / (len * msOf(seg)), best = more ? 1 : -1, d = more ? Math.abs(1 - p) : 9, i;
    for (i = 0; i < seg.b.length; i++) if (seg.b[i] < 0.995 && Math.abs(seg.b[i] - p) < d) { d = Math.abs(seg.b[i] - p); best = seg.b[i] }
    if (best === 1) return true;
    if (best > 0 && best * len >= 18 && d < 0.3) { seg.step = Math.min(92, Math.max(42, voiced / (best * len))); tr("P", Math.round(best * 100) + "/" + Math.round(seg.step)) }
    return false;
  }

  window.__santaEvent = function (name, o) {
    var s = cur; if (!s || s.done) return; var opts = s.opts; o = o || {};
    switch (name) {
      case "connect": case "started":
        if (o.conversationId) s.id = o.conversationId;
        if (!s.connected) { s.connected = true; if (s.res) { s.res(s.conv); s.res = null } /* let the page store the call object before its onConnect runs */ setTimeout(function () { if (s.done) return; call(opts.onStatusChange, { status: "connected" }); call(opts.onConnect, { conversationId: s.id }) }, 40) }
        break;
      case "mode": break; /* the line's own speaking flag flickers; the app decides from the real sound instead */
      case "user": tr("U", short(o.message, 16)); gotStart = false; call(opts.onMessage, { source: "user", role: "user", message: o.message }); break;
      case "agent":
        tr("A", String(o.message || "").length + ":" + (String(o.message || "").match(/<[A-Za-z]+>/g) || []).join(""));
        /* the page only forgets the last reply when it is told a new one started: say so if the line did not */
        if (!gotStart) { newReply(); call(opts.onAgentChatResponsePart, { type: "start", text: "" }) }
        gotStart = false;
        if (String(o.message || "").length >= text.length) setText(o.message);
        call(opts.onMessage, { source: "ai", role: "agent", message: o.message }); break;
      case "part":
        if (o.type === "start") { tr("Ps"); gotStart = true; newReply(); call(opts.onAgentChatResponsePart, { type: "start", text: "" }) }
        else if (o.type === "delta" && gotStart && o.text) { setText(text + o.text); call(opts.onAgentChatResponsePart, { type: "delta", text: o.text }) }
        break;
      case "speaker":
        spkSeen = true; spkCount++;
        tr("V", (VOICES[o.voice_id] || String(o.voice_id || "?")).slice(0, 4));
        /* the first announcement of a reply is its first voice; each later one is a change of voice */
        break;
      case "interruption": tr("I"); newReply(); gotStart = false; call(opts.onInterruption, {}); break;
      case "alignment": break;
      case "level":
        var nowL = performance.now();
        s.level = Number(o.level) || 0; s.levelAt = nowL;
        if (s.level > 0.015) onLoud(s, nowL);
        else if (loudOn && nowL - lastLoud > 100) { loudOn = false; quietFrom = lastLoud; tr("-") }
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
