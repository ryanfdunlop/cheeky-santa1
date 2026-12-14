/* North Pole sound design. Everything here is made in the browser with WebAudio:
   no sound files, no samples, nothing borrowed. window.NPSound is the whole API:

   init(getCtx)        getCtx returns the page's shared AudioContext (call after a tap)
   volume(0..1)        effects volume; mute(bool); settings() -> {vol, muted}
   ring(from)          one phrase of the incoming-call ringtone (call it every 3 s); ringStop()
   dial()              outgoing call to the switchboard: rotary pulses, then ringback until answer()
   answer(operator)    the line picks up
   room(index, operator)  start the room's background sound (0..8, see ROOMS in index.html);
                       operator=true starts at Twinkle's switchboard instead
   speaker(who)        tell it who is talking, so the switchboard patches the call through
   duck(bool)          true while a voice is speaking: the background drops under it
   end()               hang up: click, and everything fades out
   preview(index)      settings test: one ring, then 6 seconds of a room */
(function () {
  "use strict";
  var getCtx = null, ctx = null, master = null, duckG = null, fxBus = null, white = null;
  var S = { vol: 0.6, muted: false, duck: false, amb: null, ambId: -1, room: 0, onCall: false,
            timer: null, ringG: null, dialG: null, dialT: null, bufs: {} };
  var SWITCHBOARD = 9;

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function level() { return S.muted ? 0 : Math.pow(S.vol, 1.6) * 1.5; }

  function boot() {
    var c = getCtx ? getCtx() : null;
    if (!c) return null;
    if (c !== ctx) {
      ctx = c; S.bufs = {};
      var lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -14; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = 0.004; lim.release.value = 0.2;
      master = ctx.createGain(); master.gain.value = level();
      duckG = ctx.createGain(); fxBus = ctx.createGain();
      duckG.connect(master); fxBus.connect(master); master.connect(lim); lim.connect(ctx.destination);
      var n = Math.floor(ctx.sampleRate * 2); white = ctx.createBuffer(1, n, ctx.sampleRate);
      var d = white.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    return ctx;
  }

  /* ---------- small voices ---------- */
  /* a pitched blip with a fast attack and an exponential tail */
  function blip(o) {
    var t = o.at, osc = ctx.createOscillator(), g = ctx.createGain(), dur = o.dur || 0.2;
    osc.type = o.type || "sine"; osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + (o.glide || dur));
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol, t + (o.atk || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(o.dest); osc.start(t); osc.stop(t + dur + 0.03);
  }
  /* a burst of filtered noise: clicks, rustles, whooshes */
  function hit(o) {
    var t = o.at, dur = o.dur || 0.03, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = white; f.type = o.type || "bandpass"; f.frequency.setValueAtTime(o.f, t); f.Q.value = o.q || 1;
    if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    if (o.atk) { g.gain.linearRampToValueAtTime(o.vol, t + o.atk); } else { g.gain.exponentialRampToValueAtTime(o.vol, t + 0.002); }
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(o.dest); src.start(t, rnd(0, 1.5)); src.stop(t + dur + 0.03);
  }
  /* a small struck bell (glockenspiel family): bar partials with shorter tails up top */
  function bell(f, at, vol, dur, dest) {
    blip({ f0: f, at: at, vol: vol, dur: dur, dest: dest });
    blip({ f0: f * 2.76, at: at, vol: vol * 0.32, dur: dur * 0.45, dest: dest });
    if (f * 5.4 < 12000) blip({ f0: f * 5.4, at: at, vol: vol * 0.12, dur: dur * 0.2, dest: dest });
  }
  /* one shake of sleigh bells: a handful of tiny bright bells that do not agree on a pitch */
  function shake(at, vol, dest) {
    for (var i = 0; i < 4; i++) blip({ f0: rnd(2700, 5600), at: at + rnd(0, 0.018), vol: vol * rnd(0.35, 1), dur: rnd(0.06, 0.16), dest: dest });
    hit({ f: 7000, q: 0.8, at: at, dur: 0.05, vol: vol * 0.7, dest: dest });
  }
  function knock(at, vol, dest, f) { blip({ f0: f || 190, f1: (f || 190) * 0.5, at: at, vol: vol, dur: 0.09, dest: dest }); hit({ f: 1400, q: 0.7, at: at, dur: 0.02, vol: vol * 0.5, dest: dest }); }
  function click(at, vol, dest, f) { hit({ f: f || 2200, q: 1.4, at: at, dur: 0.012, vol: vol, dest: dest }); }

  /* ---------- background events: each takes a start time and where to play ---------- */
  var PENT = [1047, 1175, 1319, 1568, 1760, 2093, 2349];
  var EV = {
    tick: function (t, d, st) { st.n = (st.n || 0) + 1; click(t, 0.05, d, st.n % 2 ? 2400 : 1800); },
    hammer: function (t, d) { var n = Math.floor(rnd(2, 5)), gap = rnd(0.2, 0.3);
      for (var i = 0; i < n; i++) { blip({ f0: 820, f1: 430, at: t + i * gap, vol: 0.1, dur: 0.05, type: "triangle", dest: d }); click(t + i * gap, 0.12, d, 3200); } },
    ratchet: function (t, d) { var n = Math.floor(rnd(6, 12)); for (var i = 0; i < n; i++) click(t + i * 0.045, 0.07, d, 2700); },
    saw: function (t, d) { for (var i = 0; i < 4; i++) hit({ f: i % 2 ? 1500 : 1100, q: 2.5, at: t + i * 0.27, dur: 0.24, atk: 0.08, vol: 0.06, dest: d }); },
    musicbox: function (t, d) { var n = Math.floor(rnd(3, 6)), i, k = Math.floor(rnd(0, PENT.length));
      for (i = 0; i < n; i++) { k = Math.max(0, Math.min(PENT.length - 1, k + pick([-2, -1, 1, 1, 2]))); bell(PENT[k], t + i * 0.28, 0.035, 0.9, d); } },
    toot: function (t, d) { [0, 0.22].forEach(function (a, i) { blip({ f0: 880, at: t + a, vol: 0.025, dur: i ? 0.4 : 0.16, atk: 0.03, type: "triangle", dest: d });
      blip({ f0: 1109, at: t + a, vol: 0.02, dur: i ? 0.4 : 0.16, atk: 0.03, type: "triangle", dest: d }); }); },
    bubble: function (t, d) { var n = Math.floor(rnd(1, 4)); for (var i = 0; i < n; i++) { var f = rnd(240, 420); blip({ f0: f, f1: f * 2.1, at: t + i * rnd(0.05, 0.11), vol: 0.035, dur: 0.07, atk: 0.012, dest: d }); } },
    clink: function (t, d) { var f = rnd(2300, 3400); blip({ f0: f, at: t, vol: 0.035, dur: 0.35, dest: d }); blip({ f0: f * 1.51, at: t, vol: 0.015, dur: 0.2, dest: d }); },
    whisk: function (t, d) { for (var i = 0; i < 9; i++) hit({ f: 4200, q: 1.2, at: t + i * 0.075, dur: 0.05, atk: 0.015, vol: 0.035, dest: d }); },
    ding: function (t, d) { bell(1760, t, 0.05, 1.8, d); },
    rustle: function (t, d) { hit({ f: rnd(2800, 5200), q: 0.7, at: t, dur: rnd(0.18, 0.5), atk: 0.07, vol: 0.035, dest: d }); },
    paper: function (t, d) { hit({ f: rnd(3500, 6500), q: 0.6, at: t, dur: rnd(0.1, 0.3), atk: 0.03, vol: 0.04, dest: d }); if (Math.random() < 0.4) hit({ f: 5000, q: 0.6, at: t + 0.2, dur: 0.15, atk: 0.03, vol: 0.03, dest: d }); },
    hoof: function (t, d) { knock(t, 0.09, d, 130); if (Math.random() < 0.5) knock(t + 0.24, 0.06, d, 120); },
    harness: function (t, d) { var n = Math.floor(rnd(2, 5)); for (var i = 0; i < n; i++) shake(t + i * rnd(0.09, 0.16), 0.02, d); },
    sleigh: function (t, d) { var n = Math.floor(rnd(5, 10)); for (var i = 0; i < n; i++) shake(t + i * 0.17, 0.028 * (i % 2 ? 0.7 : 1), d); },
    farSleigh: function (t, d) { var n = Math.floor(rnd(6, 12)); for (var i = 0; i < n; i++) shake(t + i * 0.17, 0.01 * Math.sin(Math.PI * (i + 0.5) / n), d); },
    church: function (t, d) { var n = Math.floor(rnd(1, 4)); for (var i = 0; i < n; i++) { blip({ f0: 392, at: t + i * 1.9, vol: 0.03, dur: 3, dest: d }); blip({ f0: 392 * 2.4, at: t + i * 1.9, vol: 0.008, dur: 1.4, dest: d }); blip({ f0: 196, at: t + i * 1.9, vol: 0.02, dur: 2.4, dest: d }); } },
    stamp: function (t, d) { knock(t, 0.11, d, 160); if (Math.random() < 0.5) knock(t + 0.38, 0.09, d, 150); },
    tube: function (t, d) { hit({ f: 500, f1: 2600, q: 3, at: t, dur: 0.8, atk: 0.3, vol: 0.05, dest: d }); knock(t + 0.8, 0.05, d, 240); },
    ice: function (t, d) { var f = pick([1865, 2093, 2489, 2794, 3136, 3729]); blip({ f0: f, at: t, vol: 0.022, dur: 1.8, dest: d }); blip({ f0: f * 1.004, at: t, vol: 0.016, dur: 1.6, dest: d });
      if (Math.random() < 0.5) blip({ f0: f * 1.498, at: t + 0.14, vol: 0.014, dur: 1.4, dest: d }); },
    ornament: function (t, d) { var n = Math.floor(rnd(2, 4)); for (var i = 0; i < n; i++) blip({ f0: rnd(2600, 4200), at: t + i * rnd(0.06, 0.14), vol: 0.018, dur: 0.5, dest: d }); },
    relay: function (t, d) { click(t, 0.06, d, 1900); click(t + rnd(0.05, 0.09), 0.045, d, 1500); },
    plug: function (t, d) { knock(t, 0.07, d, 230); click(t + 0.06, 0.06, d, 2600); },
    farRing: function (t, d) { for (var k = 0; k < 2; k++) for (var i = 0; i < 7; i++) bell(i % 2 ? 1397 : 1175, t + k * 0.7 + i * 0.055, 0.008, 0.12, d); }
  };

  /* ---------- looping beds, written straight into a buffer (22 kHz, a few seconds, seam crossfaded) ---------- */
  function makeLoop(name, sec, fill) {
    if (S.bufs[name]) return S.bufs[name];
    var sr = 22050, n = Math.floor(sec * sr), fade = Math.floor(0.4 * sr), raw = new Float32Array(n + fade), i;
    fill(raw, sr);
    var b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    for (i = 0; i < n; i++) d[i] = raw[i];
    for (i = 0; i < fade; i++) { var k = i / fade; d[i] = raw[i] * k + raw[n + i] * (1 - k); }
    S.bufs[name] = b; return b;
  }
  /* fire: a low flutter, a steady hiss of small crackles, and a few bigger pops */
  function fillFire(d, sr) {
    var n = d.length, i, brown = 0, lp = 0, env = 0, pop = 0, popDecay = 0.99, prev = 0;
    for (i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      brown = (brown + 0.02 * w) / 1.02; lp += 0.12 * (brown - lp);
      var flutter = 0.75 + 0.25 * Math.sin(i / sr * 2 * Math.PI * 0.7) * Math.sin(i / sr * 2 * Math.PI * 0.23);
      if (Math.random() < 9 / sr) { var a = Math.random(); env = Math.max(env, a * a * a * 0.9 + 0.05); }
      if (Math.random() < 0.55 / sr) { pop = rnd(0.5, 1); popDecay = Math.exp(-1 / (sr * rnd(0.008, 0.03))); }
      env *= 0.9965; pop *= popDecay;
      var hp = w - prev; prev = w;
      d[i] = lp * 1.8 * flutter + hp * env * 0.22 + w * pop * 0.3;
    }
  }
  /* a soft room tone for indoor rooms without a fire */
  function fillRoom(d, sr) { var b = 0, lp = 0; for (var i = 0; i < d.length; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; lp += 0.05 * (b - lp); d[i] = lp * 1.5; } }

  function loopSrc(buf, vol, dest) { var s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.loop = true; g.gain.value = vol; s.connect(g); g.connect(dest); s.start(); return { stop: function () { try { s.stop(); } catch (e) {} } }; }
  function fire(vol, dest) { return loopSrc(makeLoop("fire", 7, fillFire), vol, dest); }
  function roomTone(vol, dest) { return loopSrc(makeLoop("room", 4, fillRoom), vol, dest); }
  /* wind: filtered noise whose pitch and loudness wander, with a thin whistle on top */
  function wind(vol, dest) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), f2 = ctx.createBiquadFilter(), g2 = ctx.createGain();
    s.buffer = white; s.loop = true; f.type = "bandpass"; f.frequency.value = 420; f.Q.value = 0.9; g.gain.value = vol * 0.5;
    f2.type = "bandpass"; f2.frequency.value = 1100; f2.Q.value = 9; g2.gain.value = vol * 0.05;
    s.connect(f); f.connect(g); g.connect(dest); s.connect(f2); f2.connect(g2); g2.connect(dest); s.start();
    return { stop: function () { try { s.stop(); } catch (e) {} },
      every: 1.6, tick: function (t) { var gust = Math.random();
        f.frequency.setTargetAtTime(280 + gust * 520, t, 0.9); g.gain.setTargetAtTime(vol * (0.3 + gust * 0.9), t, 0.8);
        f2.frequency.setTargetAtTime(850 + gust * 700, t, 1.1); g2.gain.setTargetAtTime(vol * gust * gust * 0.14, t, 0.9); } };
  }
  /* a slow glassy shimmer for the northern lights and the ice palace */
  function shimmer(vol, dest) {
    var notes = [523.25, 783.99, 1046.5, 1318.5, 1568], v = notes.map(function (fr) {
      var o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = fr; g.gain.value = 0.0001; o.connect(g); g.connect(dest); o.start(); return { o: o, g: g }; });
    return { stop: function () { v.forEach(function (x) { try { x.o.stop(); } catch (e) {} }); },
      every: 2.2, tick: function (t) { v.forEach(function (x, i) { x.g.gain.setTargetAtTime(Math.random() < 0.45 ? vol * rnd(0.3, 1) / (1 + i * 0.5) : 0.0001, t, 1.4); }); } };
  }
  /* the faint line hum and static of an old switchboard */
  function lineHum(vol, dest) {
    var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gs = ctx.createGain();
    o.frequency.value = 120; o2.frequency.value = 240; g.gain.value = vol; o.connect(g); o2.connect(g); g.connect(dest); o.start(); o2.start();
    s.buffer = white; s.loop = true; f.type = "highpass"; f.frequency.value = 5000; gs.gain.value = vol * 0.25; s.connect(f); f.connect(gs); gs.connect(dest); s.start();
    return { stop: function () { [o, o2, s].forEach(function (x) { try { x.stop(); } catch (e) {} }); } };
  }

  /* ---------- the rooms: beds that loop, plus events with an average number per second ---------- */
  var ROOM = [
    /* 0 Fireside */       { beds: [[fire, 0.42]], ev: [["tick", 1, true]] },
    /* 1 Toy workshop */   { beds: [[roomTone, 0.3]], ev: [["hammer", 0.2], ["ratchet", 0.11], ["saw", 0.06], ["musicbox", 0.07], ["toot", 0.03]] },
    /* 2 Bakery */         { beds: [[roomTone, 0.25], [fire, 0.14]], ev: [["bubble", 1.6], ["clink", 0.22], ["whisk", 0.07], ["ding", 0.025]] },
    /* 3 Stable */         { beds: [[wind, 0.22]], ev: [["rustle", 0.45], ["harness", 0.13], ["hoof", 0.1]] },
    /* 4 Sleigh rooftop */ { beds: [[wind, 0.4]], ev: [["sleigh", 0.16], ["church", 0.04]] },
    /* 5 Northern lights */{ beds: [[wind, 0.2], [shimmer, 0.014]], ev: [["farSleigh", 0.07]] },
    /* 6 Mailroom */       { beds: [[roomTone, 0.25]], ev: [["paper", 0.6], ["stamp", 0.18], ["tube", 0.05], ["tick", 1, true]] },
    /* 7 Christmas tree */ { beds: [[fire, 0.3]], ev: [["musicbox", 0.14], ["ornament", 0.1]] },
    /* 8 Ice palace */     { beds: [[wind, 0.3], [shimmer, 0.008]], ev: [["ice", 0.3]] },
    /* 9 Switchboard */    { beds: [[lineHum, 0.012]], ev: [["relay", 0.9], ["plug", 0.1], ["farRing", 0.05]] }
  ];

  function ambStop(a, fade) {
    if (!a) return; var t = ctx.currentTime; a.dead = true;
    try { a.g.gain.cancelScheduledValues(t); a.g.gain.setTargetAtTime(0, t, fade / 4); } catch (e) {}
    setTimeout(function () { a.beds.forEach(function (b) { b.stop(); }); try { a.g.disconnect(); } catch (e) {} }, fade * 1000 + 400);
  }
  function ambStart(id, fade) {
    if (!boot()) return;
    if (S.amb && S.ambId === id) return;
    ambStop(S.amb, 0.8); S.amb = null; S.ambId = id;
    var def = ROOM[id]; if (!def) return;
    var now = ctx.currentTime, g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(1, now, (fade || 1.2) / 3); g.connect(duckG);
    var a = { g: g, beds: [], ev: [], dead: false };
    def.beds.forEach(function (b) { var bed = b[0](b[1], g); if (bed.tick) bed.next = now; a.beds.push(bed); });
    def.ev.forEach(function (e) { a.ev.push({ fn: EV[e[0]], rate: e[1], steady: !!e[2], next: now + (e[2] ? 0.5 : rnd(0.5, 1 / e[1])), st: {} }); });
    S.amb = a;
    if (!S.timer) S.timer = setInterval(pump, 200);
  }
  function pump() {
    var a = S.amb;
    if (!a || a.dead || !ctx) { clearInterval(S.timer); S.timer = null; return; }
    var now = ctx.currentTime, until = now + 0.45;
    a.beds.forEach(function (b) { if (b.tick && b.next < until) { b.tick(Math.max(now, b.next)); b.next = Math.max(now, b.next) + b.every * rnd(0.7, 1.3); } });
    a.ev.forEach(function (e) {
      if (e.next < now - 1) e.next = now; /* the page was in the background: do not replay what was missed */
      while (e.next < until) { try { e.fn(Math.max(now, e.next), a.g, e.st); } catch (x) {}
        e.next += e.steady ? 1 / e.rate : -Math.log(1 - Math.random() * 0.98) / e.rate + 0.25; }
    });
  }

  /* ---------- the ringtone: an original bell phrase over sleigh bells ---------- */
  var KEY = { santa: 0, mrs: 5, rusty: -5, rudolph: 2, operator: 0 };
  var TUNE = [[0, 0], [1, 4], [2, 7], [3, 12], [4, 9], [5, 7], [6, 4], [7, 7], [8, 5], [9, 9], [10, 12], [11, 9], [12, 7]]; /* [eighth, semitones above G5] */
  function ringStop() { var g = S.ringG; S.ringG = null; if (g && ctx) { var t = ctx.currentTime; try { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.02); } catch (e) {} setTimeout(function () { try { g.disconnect(); } catch (e) {} }, 300); } }
  function ring(from) {
    if (!boot()) return; ringStop();
    var g = ctx.createGain(); g.gain.value = 1; g.connect(fxBus); S.ringG = g;
    var t0 = ctx.currentTime + 0.03, e = 0.15, base = 783.99 * Math.pow(2, (KEY[from] || 0) / 12);
    TUNE.forEach(function (n) { bell(base * Math.pow(2, n[1] / 12), t0 + n[0] * e, n[0] % 4 ? 0.1 : 0.14, n[0] === 12 ? 1.1 : 0.5, g); });
    [0, 8, 12].forEach(function (k) { bell(base / 2, t0 + k * e, 0.07, 0.9, g); });
    for (var i = 0; i < 14; i++) shake(t0 + i * e, i % 2 ? 0.035 : 0.06, g);
    if (from === "rusty") for (i = 0; i < 6; i++) click(t0 + 12 * e + 0.25 + i * 0.045, 0.1, g, 2700);
    if (from === "rudolph") blip({ f0: 330, f1: 990, glide: 0.3, at: t0 + 12 * e + 0.2, vol: 0.07, dur: 0.6, dest: g });
  }

  /* ---------- calling the switchboard: rotary pulses, then an old ringback tone ---------- */
  function dialStop() { clearInterval(S.dialT); S.dialT = null; var g = S.dialG; S.dialG = null; if (g && ctx) { var t = ctx.currentTime; try { g.gain.setTargetAtTime(0, t, 0.02); } catch (e) {} setTimeout(function () { try { g.disconnect(); } catch (e) {} }, 300); } }
  function purr(at, g) { [0, 0.55].forEach(function (a) {
    var o = ctx.createOscillator(), o2 = ctx.createOscillator(), v = ctx.createGain(), t = at + a;
    o.frequency.value = 400; o2.frequency.value = 450; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.05, t + 0.02); v.gain.setValueAtTime(0.05, t + 0.38); v.gain.linearRampToValueAtTime(0, t + 0.42);
    o.connect(v); o2.connect(v); v.connect(g); o.start(t); o2.start(t); o.stop(t + 0.45); o2.stop(t + 0.45); }); }
  function dial() {
    if (!boot() || S.dialG) return; ringStop();
    var g = ctx.createGain(); g.gain.value = 1; g.connect(fxBus); S.dialG = g;
    var t = ctx.currentTime + 0.05, i;
    knock(t, 0.08, g, 210);
    for (i = 0; i < 7; i++) click(t + 0.3 + i * 0.1, 0.09, g, 1700);
    for (i = 0; i < 4; i++) click(t + 1.25 + i * 0.1, 0.09, g, 1700);
    purr(t + 2, g);
    S.dialT = setInterval(function () { if (S.dialG === g) purr(ctx.currentTime + 0.05, g); }, 3000);
  }

  /* ---------- one-shot call sounds ---------- */
  function pickup() { var t = ctx.currentTime + 0.02; knock(t, 0.09, fxBus, 260); click(t + 0.05, 0.08, fxBus, 2400); }
  function patch() { var t = ctx.currentTime + 0.02; EV.plug(t, fxBus); click(t + 0.2, 0.08, fxBus, 1900); click(t + 0.27, 0.07, fxBus, 1500);
    hit({ f: 3000, q: 0.6, at: t + 0.3, dur: 0.35, atk: 0.05, vol: 0.02, dest: fxBus });
    bell(1568, t + 0.42, 0.05, 0.5, fxBus); bell(2093, t + 0.54, 0.05, 0.7, fxBus); }
  function hangClick() { var t = ctx.currentTime + 0.02; click(t, 0.09, fxBus, 2000); knock(t + 0.04, 0.1, fxBus, 200); }

  /* ---------- public ---------- */
  function setDuck(on) { S.duck = !!on; if (!ctx || !duckG) return; duckG.gain.setTargetAtTime(S.duck ? 0.3 : 1, ctx.currentTime, S.duck ? 0.08 : 0.5); }
  var API = {
    init: function (fn) { getCtx = fn; },
    volume: function (v) { S.vol = Math.max(0, Math.min(1, +v || 0)); if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.05); },
    mute: function (m) { S.muted = !!m; if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.05); },
    settings: function () { return { vol: S.vol, muted: S.muted }; },
    ring: ring, ringStop: ringStop, dial: dial,
    answer: function () { if (!boot()) return; var was = !!S.dialG; dialStop(); ringStop(); if (was) EV.plug(ctx.currentTime + 0.02, fxBus); else pickup(); },
    room: function (i, operator) { if (!boot()) return; S.room = Math.max(0, Math.min(8, i | 0)); S.onCall = true; setDuck(false); ambStart(operator ? SWITCHBOARD : S.room, 1.5); },
    speaker: function (who) { if (!S.onCall || !ctx || who === "rudolph" || who === "none") return;
      if (who === "operator") { if (S.ambId !== SWITCHBOARD) { patch(); ambStart(SWITCHBOARD, 1); } }
      else if (S.ambId === SWITCHBOARD) { patch(); ambStart(S.room, 1.6); } },
    duck: setDuck,
    end: function () { var live = S.onCall || S.dialG; dialStop(); ringStop(); if (!ctx) return; if (live) hangClick(); S.onCall = false; ambStop(S.amb, 0.6); S.amb = null; S.ambId = -1; },
    preview: function (i) { if (!boot()) return; var id = Math.max(0, Math.min(9, i | 0)); ring("santa");
      setTimeout(function () { if (S.onCall) return; ambStart(id, 0.6); setTimeout(function () { if (!S.onCall && S.ambId === id) { ambStop(S.amb, 0.6); S.amb = null; S.ambId = -1; } }, 6000); }, 2400); },
    _state: S
  };
  window.NPSound = API;
})();
