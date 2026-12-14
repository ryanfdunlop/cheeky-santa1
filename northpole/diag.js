/* North Pole call diagnostics. Loaded only by phone-test.html and by index.html?diag=1.
   It watches the call's sound path and says, in plain words, where the voice stopped:
   the speaker context, the audio player, the microphone, the network, or the page itself.
   Nothing is sent anywhere. The report stays on the phone until it is copied.

   window.NPDiag: install() wraps the ElevenLabs client; report() returns the text; ui() shows the panel;
   opts: rescue (try to restart stalled sound), direct (play straight to the speaker, skipping the audio player). */
(function () {
  "use strict";
  var T0 = Date.now(), LOG = [], CTX = [], D = { opts: { rescue: true, direct: false, keep: false, hold: 0, prime: false }, verdict: "", conv: null, timer: null, s: null, onVerdict: null };
  function t() { return ((Date.now() - T0) / 1000).toFixed(1); }
  function log(m) { var line = t() + " " + m; LOG.push(line); if (LOG.length > 400) LOG.splice(0, 50); try { console.log("[diag] " + line); } catch (e) {} paint(); }
  function safe(f, d) { try { var v = f(); return v === undefined ? d : v; } catch (e) { return d; } }

  /* every AudioContext the page makes, with its state changes */
  function track(c, label) {
    try {
      var id = CTX.length + 1; CTX.push({ id: id, c: c, label: label || "" });
      log("ctx" + id + " new " + c.sampleRate + "Hz " + c.state + (label ? " (" + label + ")" : ""));
      c.addEventListener("statechange", function () { log("ctx" + id + " -> " + c.state); });
    } catch (e) {}
  }
  function ctxId(c) { for (var i = 0; i < CTX.length; i++) if (CTX[i].c === c) return "ctx" + CTX[i].id; return "ctx?"; }
  function patchContexts() {
    ["AudioContext", "webkitAudioContext"].forEach(function (k) {
      var O = window[k]; if (!O || O.__np) return;
      var W = function (o) { var c = o === undefined ? new O() : new O(o); track(c, o && o.sampleRate ? "asked " + o.sampleRate : ""); return c; };
      W.prototype = O.prototype; W.__np = true; window[k] = W;
    });
  }
  function patchMic() {
    var md = navigator.mediaDevices; if (!md || !md.getUserMedia || md.__np) return; md.__np = true;
    var real = md.getUserMedia.bind(md);
    md.getUserMedia = function (c) {
      var n = (D.gum = (D.gum || 0) + 1);
      log("mic" + n + " asked " + safe(function () { return JSON.stringify(c.audio); }, "?"));
      return real(c).then(function (s) {
        s.getAudioTracks().forEach(function (tr) {
          var st = safe(function () { return tr.getSettings(); }, {});
          log("mic" + n + " ok " + (st.sampleRate || "?") + "Hz ec=" + st.echoCancellation + " ns=" + st.noiseSuppression + " agc=" + st.autoGainControl + " '" + String(tr.label).slice(0, 30) + "'");
          ["mute", "unmute", "ended"].forEach(function (ev) { tr.addEventListener(ev, function () { log("mic" + n + " track " + ev); }); });
          var stop = tr.stop.bind(tr); tr.stop = function () { log("mic" + n + " track stopped by page"); return stop(); };
        });
        return s;
      }, function (e) { log("mic" + n + " FAILED " + (e && e.name) + " " + (e && e.message)); throw e; });
    };
  }
  function pageEvents() {
    document.addEventListener("visibilitychange", function () { log("page " + document.visibilityState); });
    ["pagehide", "freeze", "resume", "blur", "focus"].forEach(function (ev) { window.addEventListener(ev, function () { log("window " + ev); }); document.addEventListener(ev, function () { if (ev === "freeze" || ev === "resume") log("document " + ev); }); });
    window.addEventListener("error", function (e) { log("ERROR " + (e.message || "") + " @" + String(e.filename || "").split("/").pop() + ":" + e.lineno); });
    window.addEventListener("unhandledrejection", function (e) { log("REJECTION " + safe(function () { return e.reason && (e.reason.message || String(e.reason)); }, "?")); });
  }

  function verdict(v) { if (D.verdict === v) return; D.verdict = v; log("VERDICT: " + v); try { if (D.onVerdict) D.onVerdict(v); } catch (e) {} }

  /* wrap startSession: count what the server sends, then watch what the phone plays */
  function install() {
    patchContexts(); patchMic();
    var EL = window.ElevenLabsClient; if (!EL || !EL.Conversation || EL.Conversation.__np) return !!EL;
    var real = EL.Conversation.startSession.bind(EL.Conversation); EL.Conversation.__np = true;
    EL.Conversation.startSession = function (o) {
      o = Object.assign({}, o || {});
      var s = D.s = { chunks: 0, bytes: 0, lastChunk: 0, mode: "", spoke: 0, speakStart: 0, type: o.connectionType || "default", stalls: 0, rescued: "", lagMax: 0, wakes: 0, kicks: 0, lastWake: 0 };
      D.verdict = ""; D.direct = false; log("call start type=" + s.type + (D.opts.direct ? " direct" : "") + (D.opts.keep ? " keep" : "") + (D.opts.hold ? " hold" + D.opts.hold : "") + (D.opts.prime ? " prime" : "") + (o.textOnly ? " textOnly" : ""));
      function wrap(name, fn) { var u = o[name]; o[name] = function (a, b) { try { fn(a, b); } catch (e) {} if (u) return u.apply(this, arguments); }; }
      wrap("onAudio", function (b64) { s.chunks++; s.bytes += Math.floor(String(b64).length * 3 / 4); s.lastChunk = Date.now(); if (s.chunks === 1) log("first sound data arrived"); });
      wrap("onModeChange", function (m) { var mode = m && m.mode; if (mode === s.mode) return; if (s.mode === "speaking" && s.speakStart) s.spoke += Date.now() - s.speakStart; s.mode = mode; s.speakStart = mode === "speaking" ? Date.now() : 0; log("mode " + mode); });
      wrap("onStatusChange", function (x) { log("status " + (x && x.status)); });
      wrap("onError", function (m, x) { log("SDK error " + String(m).slice(0, 160) + (x ? " " + safe(function () { return JSON.stringify(x).slice(0, 120); }, "") : "")); });
      wrap("onDisconnect", function (d) { log("disconnect " + safe(function () { return JSON.stringify(d).slice(0, 160); }, "")); stopWatch(); });
      wrap("onInterruption", function () { log("server interruption"); });
      wrap("onConnect", function (c) { log("connected " + safe(function () { return c.conversationId; }, "")); });
      var u = o.onConversationCreated; o.onConversationCreated = function (c) { try { attach(c); } catch (e) { log("attach failed " + e.message); } if (u) return u.apply(this, arguments); };
      return real(o).then(function (c) { if (D.conv !== c) { try { attach(c); } catch (e) {} } return c; }, function (e) { log("call FAILED " + (e && (e.message || e.name || String(e)))); throw e; });
    };
    return true;
  }

  function attach(c) {
    D.conv = c; var out = c.output, inp = c.input, s = D.s;
    var oc = safe(function () { return out.context; }), el = safe(function () { return out.audioElement; }), ic = safe(function () { return inp.context; });
    var fmt = safe(function () { return c.connection.outputFormat; }, null);
    s.rate = fmt && fmt.sampleRate || 16000; s.bps = fmt && fmt.format === "ulaw" ? 1 : 2;
    if (oc && ctxId(oc) === "ctx?") track(oc, "speaker"); if (ic && ctxId(ic) === "ctx?") track(ic, "mic");
    log("speaker=" + (oc ? ctxId(oc) + " " + oc.sampleRate + "Hz " + oc.state : "none") + " mic=" + (ic ? ctxId(ic) + " " + ic.sampleRate + "Hz " + ic.state : "none") + " player=" + (el ? "audio element" : "none") + " data=" + s.rate + "Hz");
    if (el) ["play", "playing", "pause", "waiting", "stalled", "suspend", "ended", "error", "emptied"].forEach(function (ev) { el.addEventListener(ev, function () { log("player " + ev + (ev === "error" && el.error ? " " + el.error.code + " " + el.error.message : "")); }); });
    if (D.opts.direct && oc && el) direct("asked");
    /* hold: park the speaker for the first seconds so the greeting waits (nothing is lost) while the phone settles */
    s.holding = false;
    if (D.opts.prime && oc) prime(c, oc, ic, s);
    else if (D.opts.hold && oc) { s.holding = true; log("hold: speaker parked for " + D.opts.hold + " ms"); oc.suspend().catch(function () {});
      setTimeout(function () { if (D.s !== s) return; s.holding = false; s.speakStart = s.mode === "speaking" ? Date.now() : 0; s.spoke = 0;
        oc.resume().then(function () { log("hold: speaker released, now " + oc.state); }, function (e) { log("hold: release refused " + (e && e.message)); }); }, D.opts.hold); }
    var last = { ot: safe(function () { return oc.currentTime; }, 0), et: safe(function () { return el.currentTime; }, 0), it: safe(function () { return ic.currentTime; }, 0), at: Date.now() }, quiet = 0, bad = 0;
    stopWatch();
    D.timer = setInterval(function () {
      var now = Date.now(), lag = now - last.at - 500; if (lag > s.lagMax) s.lagMax = lag; if (lag > 700) log("page stalled for " + (lag / 1000).toFixed(1) + "s");
      var ot = safe(function () { return oc.currentTime; }, 0), et = safe(function () { return el.currentTime; }, 0), it = safe(function () { return ic.currentTime; }, 0);
      var oMove = ot - last.ot > 0.2, eMove = et - last.et > 0.2, iMove = it - last.it > 0.2;
      var vol = safe(function () { return c.getOutputVolume(); }, 0), speaking = s.mode === "speaking";
      var got = s.bytes / s.bps / s.rate, played = (s.spoke + (s.speakStart ? now - s.speakStart : 0)) / 1000;
      s.got = got; s.played = played; s.vol = vol;
      if (D.opts.keep) keep(s.holding ? [["mic", ic, iMove]] : [["speaker", oc, oMove], ["mic", ic, iMove]], s);
      if (s.holding) { last = { ot: ot, et: et, it: it, at: now }; paint(); return; }
      var why = "";
      if (speaking) {
        if (oc && oc.state !== "running") why = "speaker context is " + oc.state;
        else if (oc && !oMove) why = "speaker context clock stopped";
        else if (el && !D.direct && el.paused) why = "audio player is paused";
        else if (el && !D.direct && !eMove) why = "audio player is not advancing";
        else if (vol < 0.002) { quiet++; if (quiet >= 4) why = "sound data is playing as silence"; } else quiet = 0;
      } else if (s.chunks && got - played > 1.5 && now - s.lastChunk > 1500 && s.mode === "listening" && played < got * 0.5) why = "speaker stopped early with sound left over";
      if (ic && ic.state !== "running" && !D.opts.keep && !s.micSaid) { s.micSaid = true; log("mic context is " + ic.state + " (and stays so unless a later line says otherwise)"); }
      if (why) {
        bad++; if (bad === 2 || (D.opts.keep && bad % 8 === 0)) { s.stalls++; verdict("voice stalled: " + why + " (heard " + played.toFixed(1) + "s of " + got.toFixed(1) + "s)"); if (D.opts.rescue) rescue(oc, el, why); }
      } else { if (bad >= 2 && speaking) log("sound is moving again"); bad = 0; }
      last = { ot: ot, et: et, it: it, at: now }; paint();
    }, 500);
  }
  /* wake-up guard: every half second, resume any context the phone put to sleep; restart one whose clock has frozen */
  function keep(list, s) {
    list.forEach(function (x) {
      var name = x[0], c = x[1], moving = x[2]; if (!c || c.state === "closed") return;
      c.__still = moving ? 0 : (c.__still || 0) + 1;
      if (c.state !== "running") {
        s.wakes++; s.lastWake = Date.now(); var was = c.state;
        if (s.wakes % 6 === 1 && s.wakes > 1) log("keep: " + name + " still " + was + ", resume not answered yet (try " + s.wakes + ")");
        c.resume().then(function () { log("keep: " + name + " woke from " + was + ", now " + c.state); }, function (e) { log("keep: " + name + " resume refused " + (e && e.message)); });
      } else if (c.__still >= 3 && !c.__kick) {
        s.kicks++; s.lastWake = Date.now(); c.__kick = true; c.__still = 0; log("keep: " + name + " clock frozen while running, restarting it");
        c.suspend().then(function () { return c.resume(); }).then(function () { c.__kick = false; log("keep: " + name + " restarted, now " + c.state); }, function (e) { c.__kick = false; log("keep: " + name + " restart failed " + (e && e.message)); });
      }
    });
  }
  /* prime: park the real speaker, let a throwaway speaker (same kind: 16 kHz context into an audio player) take the
     phone's freeze and get restarted, and only then release the greeting */
  function prime(c, oc, ic, s) {
    s.holding = true; var t0 = Date.now(), A = window.AudioContext || window.webkitAudioContext, pc, pel, still = 0, lastT = 0, restarts = 0, busy = false, goodSince = 0, done = false;
    oc.suspend().catch(function () {});
    try {
      pc = new A({ sampleRate: 16000 }); var o = pc.createOscillator(), g = pc.createGain(), d = pc.createMediaStreamDestination();
      o.frequency.value = 180; g.gain.value = 0.015; o.connect(g); g.connect(d); o.start();
      pel = new Audio(); pel.autoplay = true; pel.srcObject = d.stream; pel.play().catch(function () {}); pc.resume().catch(function () {});
      log("prime: warm-up speaker started, greeting parked");
    } catch (e) { log("prime: could not build warm-up " + e.message); }
    function finish(why) {
      if (done) return; done = true; clearInterval(iv);
      try { if (pel) { pel.pause(); pel.srcObject = null; } if (pc) pc.close(); } catch (e) {}
      if (D.s !== s) return;
      s.holding = false; s.spoke = 0; s.speakStart = s.mode === "speaking" ? Date.now() : 0; s.primeMs = Date.now() - t0; s.primeRestarts = restarts;
      oc.resume().then(function () { log("prime: released after " + s.primeMs + " ms (" + why + "), warm-up restarts " + restarts + ", speaker " + oc.state); }, function (e) { log("prime: release refused " + (e && e.message)); });
    }
    var iv = setInterval(function () {
      var now = Date.now(), el = now - t0; if (D.s !== s) { finish("call ended"); return; }
      if (!pc) { if (el > 3000) finish("no warm-up, waited 3 s"); return; }
      var ct = pc.currentTime, moving = ct - lastT > 0.05; lastT = ct;
      if (pc.state !== "running" && !busy) { busy = true; pc.resume().then(function () { busy = false; }, function () { busy = false; }); goodSince = 0; still = 0; }
      else if (!moving && !busy) { still++; if (still >= 3) { busy = true; still = 0; restarts++; goodSince = 0; log("prime: warm-up froze, restarting it");
        pc.suspend().then(function () { return pc.resume(); }).then(function () { busy = false; log("prime: warm-up restarted"); }, function () { busy = false; }); } }
      else if (moving) { still = 0; if (!goodSince) goodSince = now; }
      if (restarts >= 1 && goodSince && now - goodSince > 1200) finish("warm-up recovered and held");
      else if (restarts === 0 && goodSince && now - goodSince > 3500) finish("warm-up never froze");
      else if (el > 7000) finish("gave up waiting");
    }, 200);
  }
  function stopWatch() { if (D.timer) { clearInterval(D.timer); D.timer = null; } }
  /* play straight from the speaker context, bypassing the hidden audio player the SDK uses */
  function direct(why) {
    var out = D.conv && D.conv.output; if (!out || D.direct) return;
    try { out.analyser.connect(out.context.destination); out.audioElement.muted = true; D.direct = true; log("direct speaker path on (" + why + ")"); } catch (e) { log("direct path failed " + e.message); }
  }
  function rescue(oc, el, why) {
    var s = D.s; log("rescue: trying to restart the sound");
    try { if (oc && oc.state !== "running") oc.resume().then(function () { log("rescue: context resume ok, now " + oc.state); s.rescued += " resume"; }, function (e) { log("rescue: context resume refused " + e.message); }); } catch (e) {}
    try { if (el && el.paused) el.play().then(function () { log("rescue: player play ok"); s.rescued += " play"; }, function (e) { log("rescue: player play refused " + e.name); }); } catch (e) {}
    if (/player/.test(why)) setTimeout(function () { if (D.conv && D.s === s && s.mode === "speaking" && el && (el.paused || D.verdict)) { direct("rescue"); s.rescued += " direct"; } }, 1500);
  }

  function report() {
    var s = D.s || {}, n = navigator, head = [
      "NORTH POLE CALL REPORT " + new Date().toISOString(),
      "page " + location.pathname.split("/").pop() + location.search,
      "ua " + n.userAgent,
      "screen " + screen.width + "x" + screen.height + " dpr " + window.devicePixelRatio + " mem " + (n.deviceMemory || "?") + " cores " + (n.hardwareConcurrency || "?"),
      "verdict " + (D.verdict || "none"),
      "last call: type " + s.type + ", sound received " + (s.got || 0).toFixed(1) + "s in " + (s.chunks || 0) + " pieces, played " + (s.played || 0).toFixed(1) + "s, stalls " + (s.stalls || 0) + ", rescue" + (s.rescued || " none") + ", wake-ups " + (s.wakes || 0) + ", restarts " + (s.kicks || 0) + (s.lastWake ? ", last one " + ((s.lastWake - T0) / 1000).toFixed(1) : "") + ", worst page stall " + ((s.lagMax || 0) / 1000).toFixed(1) + "s",
      "contexts " + CTX.map(function (x) { return "ctx" + x.id + ":" + x.c.sampleRate + ":" + x.c.state; }).join(" "),
      "--- log ---"];
    return head.concat(LOG.slice(-220)).join("\n");
  }

  /* a small panel: one status line, and a button that copies the report */
  var box = null, line = null;
  function ui() {
    if (box || !document.body) return;
    box = document.createElement("div");
    box.style.cssText = "position:fixed;left:6px;right:6px;top:6px;z-index:99999;background:rgba(10,20,14,.92);color:#fff;font:600 12px/1.35 system-ui,sans-serif;padding:8px 10px;border-radius:10px;border:1px solid #c9a24a;display:flex;gap:8px;align-items:center";
    line = document.createElement("div"); line.style.cssText = "flex:1;min-width:0;word-break:break-word"; line.textContent = "Test mode: start a call.";
    var b = document.createElement("button"); b.textContent = "Copy report"; b.style.cssText = "font:700 13px system-ui;padding:9px 10px;border-radius:8px;border:0;background:#c9a24a;color:#1a1208";
    b.addEventListener("click", function () { copy(report(), b); });
    box.appendChild(line); box.appendChild(b); document.body.appendChild(box); paint();
  }
  function copy(text, b) {
    function done(ok) { if (b) { var o = b.textContent; b.textContent = ok ? "Copied" : "Copy failed"; setTimeout(function () { b.textContent = o; }, 1500); } }
    try { navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallback()); }); } catch (e) { done(fallback()); }
    function fallback() { try { var ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); var ok = document.execCommand("copy"); ta.remove(); return ok; } catch (e) { return false; } }
  }
  function paint() {
    if (!line) return; var s = D.s;
    line.textContent = D.verdict ? D.verdict : s ? (s.mode === "speaking" ? "Voice playing: " : "Call: ") + (s.played || 0).toFixed(1) + "s heard of " + (s.got || 0).toFixed(1) + "s sent" : "Test mode: start a call.";
    line.style.color = D.verdict ? "#ffb4a8" : "#fff";
  }

  pageEvents(); patchContexts(); patchMic();
  log("diag loaded");
  window.NPDiag = { install: install, report: report, ui: ui, log: log, copy: copy, opts: D.opts, state: D, direct: direct };
})();
