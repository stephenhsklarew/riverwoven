/* RiverWoven sound. Everything is made here from noise and tones; there are no
 * audio files. One river sound starts with the first click and then never
 * stops: changing reach, season or speed only eases its level. Short sounds
 * (birds, fieldwork, a dam coming out) play on top of it.
 * Rules are written down in docs/helix/01-frame/features/FEAT-006-sound.md.
 */
(function (root) {
  'use strict';
  var AC = root.AudioContext || root.webkitAudioContext, LOOP = 11, FADE = 1.2;

  function create() {
    var ctx = null, master, bed, noise, water, gurgle, still, works = null, volume = 0.6, muted = false, birdTimer = 0;
    var place = { flow: 0.7, slack: false, wild: 0.3, season: 2 };
    function rnd(a, b) { return a + Math.random() * (b - a); }

    /* Noise whose end is blended into its start, so the loop has no seam. */
    function noiseLoop() {
      var n = Math.floor(LOOP * ctx.sampleRate), x = Math.floor(0.5 * ctx.sampleRate), buf = ctx.createBuffer(2, n, ctx.sampleRate);
      for (var c = 0; c < 2; c++) {
        var raw = new Float32Array(n + x), a = 0, b = 0, d = 0, out = buf.getChannelData(c), i;
        for (i = -4000; i < n + x; i++) { var w = Math.random() * 2 - 1; a = 0.997 * a + 0.03 * w; b = 0.96 * b + 0.12 * w; d = 0.7 * d + 0.18 * w; if (i >= 0) raw[i] = a * 1.6 + b * 0.55 + d * 0.3; }
        for (i = 0; i < n; i++) out[i] = raw[i];
        for (i = 0; i < x; i++) { var k = i / x * Math.PI / 2; out[i] = raw[i] * Math.sin(k) + raw[n + i] * Math.cos(k); }
      }
      return buf;
    }
    function filter(type, f, q) { var b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || 0.7; return b; }
    function gain(v, to) { var g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
    function layer(type, f, q, rate) { var s = ctx.createBufferSource(), g = gain(0, bed), b = filter(type, f, q); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.connect(b); b.connect(g); s.start(0, rnd(0, LOOP / 2)); return g; }

    /* Browsers only allow sound after a click, a tap or a key. */
    function wake() {
      if (!AC) return;
      if (!ctx) {
        try { ctx = new AC(); } catch (e) { AC = null; return; }
        var limit = ctx.createDynamicsCompressor(); limit.threshold.value = -12; limit.connect(ctx.destination);
        master = gain(0, limit); bed = gain(1, master); noise = noiseLoop();
        water = layer('lowpass', 900, 0.5, 1); gurgle = layer('bandpass', 1700, 0.8, 0.83); still = layer('lowpass', 320, 0.5, 0.7);
        ease(0.01); level(); birds();
      }
      if (ctx.state !== 'running' && !document.hidden) ctx.resume();
    }
    function to(param, v, s) { param.cancelScheduledValues(ctx.currentTime); param.setTargetAtTime(v, ctx.currentTime, s); }
    function level() { if (ctx) to(master.gain, muted ? 0 : volume * volume * 1.5, 0.08); }
    function ease(s) {
      if (!ctx) return;
      var f = Math.max(0.35, Math.min(1.2, place.flow));
      to(water.gain, place.slack ? 0.2 : 0.26 + 0.24 * f, s); to(gurgle.gain, place.slack ? 0.03 : 0.1 + 0.2 * f, s); to(still.gain, place.slack ? 0.5 : 0.15, s);
    }
    function river(p) { place = p; ease(FADE); }

    /* ----- small sounds. at: seconds from now; out: where it plays ----- */
    function tone(out, at, f, len, vol, o) {
      o = o || {}; var t = ctx.currentTime + at, s = ctx.createOscillator(), g = gain(0, out);
      s.type = o.type || 'sine'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + len);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + (o.attack || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      s.connect(g); s.start(t); s.stop(t + len + 0.03);
    }
    function hiss(out, at, len, vol, f, o) {
      o = o || {}; var t = ctx.currentTime + at, s = ctx.createBufferSource(), b = filter(o.type || 'bandpass', f, o.q || 0.9), g = gain(0, out);
      s.buffer = noise; if (o.to) { b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(o.to, t + len); }
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + len * (o.attack || 0.15)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      s.connect(b); b.connect(g); s.start(t, rnd(0, LOOP - len - 0.1), len + 0.05);
    }
    function splash(out, at, v) { hiss(out, at, 0.45, 1.1 * v, 900, { to: 2600, attack: 0.08 }); hiss(out, at, 0.25, 0.8 * v, 300, { type: 'lowpass', attack: 0.05 }); drops(out, at + 0.2, 3, v * 0.3); }
    function drops(out, at, n, v) { for (var i = 0; i < n; i++) { var f = rnd(700, 1500); tone(out, at + i * rnd(0.05, 0.12), f, 0.07, 0.25 * v, { to: f * 1.7 }); } }
    function glass(out, at, v) { var f = rnd(2300, 3000); tone(out, at, f, 0.5, 0.12 * v); tone(out, at, f * 2.7, 0.25, 0.05 * v); }
    function tick(out, at, v, f) { tone(out, at, f || 1500, 0.05, 0.3 * v, { type: 'triangle', attack: 0.002 }); }
    function pour(out, at, len, v) { hiss(out, at, len, 1.1 * v, 700, { to: 1500, attack: 0.25 }); for (var t = 0.1; t < len; t += 0.13) drops(out, at + t, 1, v * 0.45); }

    /* ----- fieldwork: what is heard matches what is shown ----- */
    var DESK = {
      macro: function (o, s) { for (var t = 0.3; t < s; t += 0.21) tick(o, t, 0.8, rnd(900, 1700)); drops(o, 0.1, 3, 0.4); },
      fish: function (o, s) { for (var t = 0.2; t < s; t += rnd(0.7, 1.1)) { hiss(o, t, 0.12, 0.8, 500, { attack: 0.05 }); hiss(o, t + 0.13, 0.1, 0.5, 700, { attack: 0.05 }); drops(o, t + 0.2, 2, 0.4); } },
      edna: function (o, s) { tone(o, 0, 110, s, 0.09, { attack: 0.5 }); tone(o, 0, 165, s, 0.045, { attack: 0.5 }); for (var t = 0.6; t < s; t += 0.8) tone(o, t, 880, 0.1, 0.07); },
      chem: function (o, s) { for (var t = 0.2; t < s; t += 0.9) { glass(o, t, 0.9); drops(o, t + 0.35, 3, 0.6); } },
      temp: function (o, s) { for (var t = 0.2, i = 0; t < s; t += 0.3, i++) tone(o, t, 520 + 140 * Math.sin(i * 0.7), 0.16, 0.13, { type: 'triangle' }); },
      flow: function (o, s) { for (var t = 0.2; t < s; t += 0.24) tick(o, t, 0.9, 1100); }
    };
    function endWork() { if (!works) return; var g = works; works = null; to(g.gain, 0, 0.05); setTimeout(function () { g.disconnect(); }, 500); }
    /* phase 0: in the river, 1: emptying the net or bottles, 2: at the bench */
    function work(method, phase, secs, small) {
      if (!ctx) return; endWork(); var o = works = gain(small ? 1.4 : 3.4, master), t, net = method === 'macro' || method === 'fish';
      if (phase === 0) {
        for (t = 0.15; t < secs - 0.4; t += rnd(0.55, 0.75)) splash(o, t, 0.42); // wading
        if (net) for (t = 1.2; t < secs - 0.8; t += 1.5) hiss(o, t, 0.8, 0.9, 500, { to: 1300, attack: 0.5 });
        else if (method === 'edna' || method === 'chem') { pour(o, secs * 0.45, Math.min(1.6, secs * 0.35), 1.1); glass(o, secs * 0.8, 0.8); }
        else if (method === 'temp') for (t = 1.4; t < secs - 1; t += 0.6) { tick(o, t, 1.4, 420); tick(o, t + 0.02, 0.8, 900); }
        else for (t = 1; t < secs - 0.4; t += 0.24) tick(o, t, 0.9, 1100); // the current meter clicks as it turns
      } else if (phase === 1) { if (net) { splash(o, 0.35, 1); pour(o, 0.4, Math.max(0.6, secs - 0.9), 0.8); } else { glass(o, 0.2, 1); glass(o, 0.6, 0.8); drops(o, 0.8, 4, 0.7); } }
      else DESK[method](o, secs);
    }
    function result(small) { if (!ctx) return; endWork(); var v = small ? 0.05 : 0.11; tone(master, 0.05, 523, 0.5, v); tone(master, 0.2, 784, 0.8, v); }

    function event(name) {
      if (!ctx) return;
      if (name === 'act') { hiss(master, 0, 0.3, 0.9, 260, { type: 'lowpass', attack: 0.04 }); hiss(master, 0.12, 0.5, 0.35, 2600, { attack: 0.3 }); }
      if (name === 'undo') { tone(master, 0, 440, 0.12, 0.08); tone(master, 0.1, 330, 0.18, 0.08); }
      if (name === 'blast' || name === 'blast-now') {
        var a = name === 'blast' ? 1.15 : 0; // the charge goes off a moment after the view swings round
        tone(master, a, 95, 1.8, 1.1, { to: 28, attack: 0.01 }); hiss(master, a, 1.1, 3, 1400, { type: 'lowpass', to: 120, attack: 0.02 }); hiss(master, a + 0.35, 5.5, 1.7, 700, { type: 'lowpass', to: 300, attack: 0.2 });
      }
    }
    /* Birds are heard more in spring, and where the wildlife is doing well. */
    function birds() {
      clearTimeout(birdTimer);
      birdTimer = setTimeout(function () {
        if (ctx && ctx.state === 'running' && !muted) { var n = 2 + Math.floor(rnd(0, 4)), f = rnd(2300, 3600), v = rnd(0.02, 0.045); for (var i = 0; i < n; i++) tone(master, i * 0.16, f * rnd(0.95, 1.08), 0.11, v, { to: f * rnd(1.1, 1.35), attack: 0.02 }); }
        birds();
      }, 1000 * rnd(5, 11) * (place.season === 1 ? 0.7 : place.season === 0 ? 2.2 : 1) / (0.6 + place.wild));
    }

    if (AC) {
      ['pointerup', 'touchend', 'keydown'].forEach(function (e) { document.addEventListener(e, wake, true); });
      document.addEventListener('visibilitychange', function () { if (!ctx) return; if (document.hidden) ctx.suspend(); else ctx.resume(); });
    }
    return { river: river, work: work, endWork: endWork, result: result, event: event, wake: wake,
      set: function (v, m) { volume = Math.max(0, Math.min(1, v)); muted = !!m; level(); },
      _debug: function () { return { ctx: ctx, master: master, working: !!works, works: works, bed: bed }; } };
  }
  root.RiverWovenSound = { create: create };
})(window);
