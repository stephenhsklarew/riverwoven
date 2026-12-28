/* simRiver fieldwork scenes. Plays one monitoring result (from monitor.js) as
   people at work: out on the river, then the sorting, counting or lab work,
   then the result. Everything counted on screen is the actual sample. */
(function () {
  'use strict';
  var TAU = Math.PI * 2, M = window.SimRiverMonitor, FONT = 'system-ui, sans-serif';
  function clamp(x, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = clamp(t); return t * t * (3 - 2 * t); }
  function rnd(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function mix(a, b, t) { return 'rgb(' + [0, 1, 2].map(function (i) { return Math.round(lerp(a[i], b[i], clamp(t))); }) + ')'; }
  function health(t) { return t < 0.5 ? mix([163, 67, 47], [216, 178, 74], t * 2) : mix([216, 178, 74], [31, 122, 112], (t - 0.5) * 2); }

  var LINES = {
    macro: ['Kicking up the river bed so the insects drift into the net', 'Emptying the net into a sorting bin', 'Sorting, naming and counting every animal'],
    fish: ['Sweeping a net through the reach', 'Tipping the catch into a holding tank', 'Naming, measuring and releasing each fish'],
    edna: ['Filling sterile bottles with river water', 'Pushing the water through a fine filter', 'In the lab: copying the DNA until it shows'],
    chem: ['Taking bottled samples in mid-river', 'Labelling the bottles for the lab', 'Testing each sample'],
    temp: ['Fixing a logger to the river bed', 'Reading the logger', 'Plotting the season, day and night'],
    flow: ['Wading across, measuring depth and speed', 'Noting each station', 'Adding up the water passing each station']
  };
  var SHIRTS = ['#c8553d', '#3d6fa8', '#d9a441', '#6b8f4e', '#8a5a9e', '#d97b8f', '#3f9188'], SKIN = ['#e8c39e', '#b07d56', '#7a4f33', '#d9a77c', '#96643f'];
  var T_RIVER = 5.6, T_BIN = 2.2;

  function create(canvas) {
    var ctx = canvas.getContext('2d'), W = 0, H = 0, dpr = 1, job = null, last = 0, t = 0, raf = 0;

    function size() { var r = canvas.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    function play(res, o) {
      job = { r: res, o: o || {}, rate: o && o.mini ? 2.1 : 1, done: false }; t = 0; last = 0; setup(job); size(); if (job.o.still) skip(); // no moving pictures: go straight to the result
      cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    }
    function stop() { job = null; cancelAnimationFrame(raf); }
    function skip() { if (job) t = Math.max(t, T_RIVER + T_BIN + job.work); }

    /* ----- how long the desk work takes, and what is shown when ----- */
    function setup(j) {
      var r = j.r, m = r.method, i, at = 0;
      j.items = [];
      if (m === 'macro') r.sample.forEach(function (k, n) { j.items.push({ k: k, at: at, dur: n < 4 ? 1.15 : n < 9 ? 0.6 : 0.09 }); at += n < 4 ? 1.15 : n < 9 ? 0.6 : 0.09; });
      if (m === 'fish') {
        var pool = []; r.species.forEach(function (s) { for (var q = 0; q < s.n; q++) pool.push(s.sp); });
        for (i = pool.length - 1; i > 0; i--) { var z = Math.floor(rnd(i * 3 + r.t) * (i + 1)), tmp = pool[i]; pool[i] = pool[z]; pool[z] = tmp; }
        var quick = Math.max(0.03, Math.min(0.12, 6 / Math.max(1, pool.length)));
        pool.forEach(function (k, n) { var d = n < 3 ? 1.2 : n < 7 ? 0.6 : quick; j.items.push({ k: k, at: at, dur: d, len: Math.round(LEN[k][0] + rnd(n * 7 + r.t) * LEN[k][1]) }); at += d; });
        at = Math.max(at, 2);
      }
      j.work = (m === 'macro' || m === 'fish' ? at : m === 'chem' ? 7 : m === 'flow' ? 6 : 7) + 0.8;
      if (m === 'macro') { j.bugs = r.sample.map(function (k, n) { return { k: k, x: 0.08 + 0.84 * rnd(n * 5 + 1), y: 0.1 + 0.8 * rnd(n * 5 + 2), a: rnd(n * 5 + 3) * TAU, s: 0.75 + rnd(n * 5 + 4) * 0.5 }; }); }
    }
    var LEN = { chinook: [62, 34], coho: [48, 22], steelhead: [50, 26], lamprey: [44, 24], sucker: [38, 36], redband: [18, 30], perch: [12, 14] };

    /* ----- small drawing helpers ----- */
    function line(pts, w, col) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke(); }
    function disc(x, y, r, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.fill(); }
    function oval(x, y, a, b, rot, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); ctx.fill(); }
    function box(x, y, w, h, r, col) { ctx.fillStyle = col; ctx.beginPath(); r = Math.min(r, w / 2, h / 2); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.fill(); }
    function text(s, x, y, px, col, align, weight, max) { ctx.fillStyle = col; ctx.font = (weight || 400) + ' ' + px + 'px ' + FONT; ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic'; if (max) ctx.fillText(s, x, y, max); else ctx.fillText(s, x, y); }

    /* A person in waders. o: shirt, skin, vest, hat, hands [[x,y],[x,y]] relative to the shoulders, step, lean */
    function person(x, y, s, o) {
      ctx.save(); ctx.translate(x, y); ctx.scale(s * (o.flip ? -1 : 1), s);
      var st = Math.sin(o.step || 0) * 9, ln = o.lean || 0, sx = ln * 34, sy = -88;
      line([[0, -50], [-7 - st * 0.4, -26], [-8 - st, 0]], 13, '#4d5a4a'); line([[0, -50], [7 + st * 0.4, -26], [8 + st, 0]], 13, '#5b6a57');
      line([[-8 - st, 0], [-2 - st, 0]], 9, '#38423a'); line([[8 + st, 0], [15 + st, 0]], 9, '#38423a');
      line([[0, -52], [sx * 0.5, -70], [sx, sy + 6]], 25, o.shirt); line([[0, -50], [sx * 0.4, -66]], 24, '#5b6a57');
      if (o.vest) { line([[sx * 0.55, -70], [sx, sy + 8]], 21, '#e07b2a'); line([[sx * 0.55 - 9, -74], [sx * 0.6 + 10, -74]], 3, '#f5efc0'); }
      (o.hands || [[16, 30], [18, 26]]).forEach(function (h, i) { var hx = sx + h[0], hy = sy + 6 + h[1], ex = sx + h[0] * 0.45 - 4, ey = sy + 6 + h[1] * 0.6 + 7; line([[sx + (i ? 6 : -6), sy + 8], [ex, ey], [hx, hy]], 8, o.shirt); disc(hx, hy, 5, o.skin); });
      disc(sx * 1.2 + 1, sy - 13, 11.5, o.skin);
      if (o.hat === 0) { ctx.fillStyle = '#c9b483'; ctx.beginPath(); ctx.ellipse(sx * 1.2 + 1, sy - 18, 20, 4.5, 0, 0, TAU); ctx.fill(); box(sx * 1.2 - 9, sy - 31, 20, 14, 6, '#d8c596'); }
      else if (o.hat === 1) { ctx.fillStyle = o.vest ? '#e07b2a' : '#3b4a63'; ctx.beginPath(); ctx.arc(sx * 1.2 + 1, sy - 16, 12, Math.PI, 0); ctx.fill(); line([[sx * 1.2 + 6, sy - 16], [sx * 1.2 + 21, sy - 15]], 4, o.vest ? '#c4661c' : '#2c384c'); }
      else { ctx.fillStyle = ['#3a2a1e', '#6b4a2c', '#1f1a18'][o.hat % 3]; ctx.beginPath(); ctx.arc(sx * 1.2, sy - 15, 13, Math.PI * 0.85, TAU * 1.02); ctx.fill(); }
      ctx.restore();
      return function (hx, hy) { return [x + (o.flip ? -1 : 1) * s * (sx + hx), y + s * (sy + 6 + hy)]; }; // hand position in the scene
    }
    function look(i, vol) { return { shirt: vol ? SHIRTS[(i * 3 + job.r.t) % SHIRTS.length] : '#2f5d73', skin: SKIN[(i * 2 + job.r.id) % SKIN.length], vest: !vol, hat: vol ? (i + job.r.id) % 5 : 1 }; }
    function net(hand, hx, hy, tilt) { // a D-shaped kick net on a pole; hx, hy is the mouth
      line([hand, [hx, hy - 30]], 5, '#b58a55');
      ctx.fillStyle = 'rgba(245,240,215,.8)'; ctx.beginPath(); ctx.moveTo(hx - 26, hy + 6); ctx.quadraticCurveTo(hx + tilt * 30, hy - 60, hx + 26, hy + 6); ctx.lineTo(hx + 44 + tilt * 20, hy + 2); ctx.quadraticCurveTo(hx + 30 + tilt * 30, hy - 30, hx, hy - 32); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#6a6458'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(hx - 26, hy + 6); ctx.quadraticCurveTo(hx, hy - 66, hx + 26, hy + 6); ctx.closePath(); ctx.stroke();
    }

    /* ----- part 1: out on the river ----- */
    function river(q, sec) { // q: 0..1 through the scene
      var r = job.r, v = job.o.view || {}, vol = r.crew === 'vol', s = Math.max(W / 1000, H / 560), cx = W / 2 - 500 * s, cy = H - 560 * s;
      var gr = [[214, 218, 214], [128, 172, 98], [122, 158, 92], [176, 158, 92]][r.season], bank = mix(gr, [172, 150, 110], 1 - clamp((v.riparian || 0.4) + 0.2)), wc = [lerp(lerp(84, 116, v.A || 0), 150, v.turb || 0), lerp(lerp(146, 150, v.A || 0), 112, v.turb || 0), lerp(lerp(176, 70, v.A || 0), 68, v.turb || 0)];
      ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
      var g = ctx.createLinearGradient(0, -400, 0, 250); g.addColorStop(0, r.season === 0 ? '#b9c6d2' : '#8fc0e2'); g.addColorStop(1, '#eef4f1'); ctx.fillStyle = g; ctx.fillRect(-900, -900, 2800, 1200);
      ctx.fillStyle = '#a9bdb8'; ctx.beginPath(); ctx.moveTo(-900, 260); [[-300, 150], [-60, 190], [120, 96], [330, 178], [520, 104], [720, 184], [900, 110], [1200, 190], [1900, 150]].forEach(function (p) { ctx.lineTo(p[0], p[1]); }); ctx.lineTo(1900, 300); ctx.lineTo(-900, 300); ctx.fill();
      ctx.fillStyle = bank; ctx.beginPath(); ctx.moveTo(-900, 250); ctx.quadraticCurveTo(300, 206, 1900, 248); ctx.lineTo(1900, 330); ctx.lineTo(-900, 330); ctx.fill();
      for (var i = 0; i < 34; i++) { // far-bank trees
        if (rnd(i * 3) > (v.riparian === undefined ? 0.5 : v.riparian) + 0.08) continue; var tx = -250 + i * 45 + rnd(i) * 26, ty = 250 - rnd(i + 5) * 10, th = 60 + rnd(i + 9) * 60;
        line([[tx, ty + 6], [tx, ty - th * 0.5]], 6, '#5e4630');
        if (i % 3 === 0) { ctx.fillStyle = '#3d6b52'; for (var k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(tx - 26 + k * 6, ty - 14 - k * th * 0.26); ctx.lineTo(tx, ty - th * 0.6 - k * th * 0.26); ctx.lineTo(tx + 26 - k * 6, ty - 14 - k * th * 0.26); ctx.fill(); } }
        else if (r.season !== 0) { var lc = r.season === 3 ? ['#d08f35', '#c0702c'] : ['#5f9a58', '#74ab62']; disc(tx, ty - th * 0.7, 27, lc[i % 2]); disc(tx - 18, ty - th * 0.5, 18, lc[1]); disc(tx + 18, ty - th * 0.52, 19, lc[0]); }
        else line([[tx - 14, ty - th * 0.9], [tx, ty - th * 0.45], [tx + 14, ty - th * 0.95]], 3, '#5e4630');
      }
      // river
      var wy = 292; g = ctx.createLinearGradient(0, wy, 0, 560); g.addColorStop(0, mix(wc, [255, 255, 255], 0.35)); g.addColorStop(1, mix(wc, [26, 58, 70], 0.45)); ctx.fillStyle = g; ctx.fillRect(-900, wy, 2800, 700);
      ctx.fillStyle = 'rgba(80,72,60,.35)'; for (i = 0; i < 34; i++) { ctx.beginPath(); ctx.ellipse(-300 + i * 48 + rnd(i) * 20, 380 + rnd(i + 3) * 170, 16 + rnd(i + 7) * 20, 7 + rnd(i + 8) * 7, 0, 0, TAU); ctx.fill(); }
      crew(r, vol, q, sec, wc);
      // current over everyone's legs
      for (i = 0; i < 46; i++) { var spd = 50 + 60 * rnd(i + 2), lx = ((rnd(i) * 1700 + sec * spd) % 1700) - 350, ly = 306 + rnd(i + 4) * 240; ctx.fillStyle = 'rgba(255,255,255,' + (0.18 + 0.25 * rnd(i + 6)) + ')'; ctx.beginPath(); ctx.ellipse(lx, ly, 20 + rnd(i + 1) * 30, 1.6, 0, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
    function wade(x, y, wc, w) { var c = 'rgba(' + wc.map(function (v) { return Math.round(v * 0.82); }) + ','; ctx.save(); ctx.beginPath(); ctx.rect(x - w * 1.6, y - 34, w * 3.2, 70); ctx.clip(); ctx.translate(x, y - 14); ctx.scale(w * 1.35, 34); var g = ctx.createRadialGradient(0, 0, 0.35, 0, 0, 1); g.addColorStop(0, c + '.78)'); g.addColorStop(1, c + '0)'); ctx.fillStyle = g; ctx.fillRect(-1.2, -1, 2.4, 2.4); ctx.restore(); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y - 34, w * 0.8, 5, 0, 0, TAU); ctx.stroke(); }
    function crew(r, vol, q, sec, wc) {
      var walk = ease(q / 0.3), m = r.method, list = [], i, o, hand;
      function at(i, x, y, extra) { var o = look(i, vol), from = x < 500 ? -160 : 1160; o.step = walk < 1 ? sec * 8 + i : 0; for (var k in extra) o[k] = extra[k]; return { o: o, x: lerp(from, x, walk), y: y }; }
      function put(p, s) { var h = person(p.x, p.y, s, p.o); return h; }
      if (m === 'macro') {
        var nets = vol ? [[380, 432], [590, 470]] : [[470, 452]], lift = ease((q - 0.78) / 0.18), kick = q > 0.3 && q < 0.78;
        if (vol) { list = [at(4, 262, 372, { hands: [[20, 22], [24, 26]] }), at(5, 742, 380, { flip: true, hands: [[20, 22], [24, 26]] })]; list.forEach(function (p, i) { hand = put(p, 1.05); wade(p.x, p.y, wc, 30); var c = hand(24, 24); box(c[0] - 15, c[1] - 6, 30, 20, 2, i ? '#e8e2cf' : '#f3efe3'); line([[c[0] - 8, c[1]], [c[0] + 8, c[1]]], 2, '#8a8474'); }); }
        nets.forEach(function (n, k) {
          var a = at(k * 2, n[0] - 66, n[1] - 26, {}); if (kick) { a.o.step = sec * 11; a.o.lean = 0.15; } a.o.hands = [[26, 18 + Math.sin(sec * 9) * (kick ? 6 : 0)], [-18, 22]]; put(a, 1.3); wade(a.x, a.y, wc, 36);
          if (kick) for (i = 0; i < 26; i++) { var u = (sec * 0.9 + rnd(i + k * 40)) % 1, px = lerp(a.x + 8, n[0] + 28, u), py = n[1] - 26 + Math.sin(u * 6 + i) * 9 + rnd(i) * 16; if (i % 4 === 0) { ctx.save(); ctx.translate(px, py); ctx.rotate(i + sec * 3); bug(['mayfly', 'caddis', 'midge', 'stonefly'][(i / 4 | 0) % 4], 0.45, sec + i); ctx.restore(); } else disc(px, py, 2 + rnd(i + 3) * 3, 'rgba(96,72,44,.6)'); }
          var b = at(k * 2 + 1, n[0] + 96, n[1], { flip: true }); b.o.hands = [[22, 14 - lift * 30], [36, 30 - lift * 34]]; b.o.lean = 0.12; hand = put(b, 1.38); wade(b.x, b.y, wc, 38);
          var mx = lerp(b.x - 46, n[0] + 30, clamp(walk * 1.2)), my = n[1] - 6 - lift * 118; net(hand(36, 30 - lift * 34), mx, my, 0.3);
          if (lift > 0.2) for (i = 0; i < 9; i++) { var f = (sec * 1.7 + rnd(i)) % 1; disc(mx - 14 + i * 5, my + 10 + f * 80, 2.4 * (1 - f * 0.5), 'rgba(190,225,238,.9)'); }
        });
      } else if (m === 'fish') {
        var pull = ease((q - 0.35) / 0.5), xa = lerp(300, 390, pull), xb = lerp(720, 622, pull);
        var p1 = at(0, xa, 412, { hands: [[34, 22], [30, 40]], lean: -0.25 * pull }), p2 = at(1, xb, 436, { flip: true, hands: [[34, 22], [30, 40]], lean: -0.25 * pull }), p3 = at(2, 190, 470, { hands: [[18, 30], [26, 30]] });
        var h1 = put(p1, 1.25), h2 = put(p2, 1.35); wade(p1.x, p1.y, wc, 36); wade(p2.x, p2.y, wc, 38);
        var A = h1(32, 30), B = h2(32, 30), sag = lerp(60, 150, pull);
        ctx.strokeStyle = '#e9e2c8'; ctx.lineWidth = 1.6; for (i = 0; i <= 14; i++) { var u1 = i / 14, bx = lerp(A[0], B[0], u1), by = lerp(A[1], B[1], u1) + Math.sin(u1 * Math.PI) * sag * 0.5; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 6, by + 66); ctx.stroke(); if (i % 2 === 0) disc(bx, by, 5, '#d8552f'); }
        [0, 22, 44, 66].forEach(function (d) { ctx.beginPath(); ctx.moveTo(A[0], A[1] + d); ctx.quadraticCurveTo((A[0] + B[0]) / 2, (A[1] + B[1]) / 2 + sag + d, B[0], B[1] + d); ctx.stroke(); });
        var nf = Math.min(9, job.items.length); for (i = 0; i < nf; i++) { var jp = pull > 0.35 ? Math.abs(Math.sin(sec * 3 + i * 1.7)) : 0, fx = lerp(A[0] + 50, B[0] - 50, (i + 0.5) / nf), fy = (A[1] + B[1]) / 2 + sag * 0.62 - jp * 52 * (i % 3 === 0 ? 1 : 0.3); ctx.save(); ctx.translate(fx, fy); ctx.rotate(Math.sin(sec * 8 + i) * 0.5 - jp * 0.6); ctx.globalAlpha = clamp((q - 0.4) * 4); fishBody(job.items[i].k, 48, sec * 9 + i); ctx.restore(); ctx.globalAlpha = 1; }
        put(p3, 1.45); wade(p3.x, p3.y, wc, 40); box(p3.x + 8, p3.y - 60, 52, 44, 4, '#3f78a0'); oval(p3.x + 34, p3.y - 58, 26, 7, 0, '#8cc3da');
      } else if (m === 'flow') {
        var prog = clamp((q - 0.25) / 0.7), stn = Math.min(8, Math.floor(prog * 9)), fr = prog * 9 - stn, x0 = lerp(250, 730, (stn + ease((fr - 0.55) / 0.45)) / 9);
        line([[150, 330], [860, 330]], 2.5, '#f2d14a'); for (i = 0; i <= 9; i++) line([[lerp(250, 730, i / 9), 322], [lerp(250, 730, i / 9), 338]], 3, i <= stn ? '#d8552f' : '#fff');
        var pf = at(0, 0, 440, { hands: [[30, 16], [28, 40]], step: fr > 0.55 ? sec * 8 : 0 }); pf.x = lerp(-160, x0, clamp(q / 0.25)); hand = put(pf, 1.45); wade(pf.x, pf.y, wc, 40);
        var hp = hand(30, 16); line([[hp[0], hp[1] - 90], [hp[0], 432]], 5, '#c9ced2'); for (i = 0; i < 9; i++) line([[hp[0] - 4, hp[1] - 80 + i * 20], [hp[0] + 4, hp[1] - 80 + i * 20]], 2, '#8d3c2a');
        ctx.save(); ctx.translate(hp[0], 412); ctx.rotate(sec * 9); for (i = 0; i < 4; i++) { ctx.rotate(TAU / 4); disc(9, 0, 4, '#f0b93a'); } ctx.restore();
        var pn = at(1, 820, 372, { flip: true, hands: [[20, 24], [26, 28]] }); hand = put(pn, 1.1); wade(pn.x, pn.y, wc, 32); var cb = hand(25, 26); box(cb[0] - 15, cb[1] - 6, 30, 20, 2, '#f3efe3');
      } else if (m === 'temp') {
        var bend = ease((q - 0.35) / 0.2) - ease((q - 0.85) / 0.12), pt = at(0, 470, 446, { lean: 0.95 * bend, hands: [[lerp(20, 34, bend), lerp(28, 62, bend)], [lerp(24, 44, bend), lerp(30, 58, bend)]] });
        oval(560, 470, 60, 26, 0, '#6f6a5f'); oval(556, 463, 46, 17, 0, '#8d877a'); hand = put(pt, 1.5); wade(pt.x, pt.y, wc, 42);
        var lp = bend > 0.02 || q < 0.5 ? hand(lerp(24, 44, bend), lerp(34, 62, bend)) : [548, 446]; if (q > 0.7) lp = [548, 446]; box(lp[0] - 10, lp[1] - 7, 24, 14, 4, '#f0b93a'); disc(lp[0] + 8, lp[1], 2.6, Math.sin(sec * 8) > 0 ? '#ff3b2f' : '#6a1a14');
        if (vol) { [1, 2].forEach(function (i) { var pv = at(i, i === 1 ? 300 : 730, 400 + i * 8, { flip: i === 2, hands: [[20, 24], [26, 26]] }); put(pv, 1.18); wade(pv.x, pv.y, wc, 34); }); }
      } else { // chem and edna: bottles
        var dip = ease((q - 0.32) / 0.14) - ease((q - 0.58) / 0.14), team = vol ? [[430, 448, 1.4], [640, 430, 1.28], [270, 404, 1.15]] : [[455, 448, 1.45], [660, 424, 1.25]];
        team.forEach(function (d, i) {
          var pb = at(i, d[0], d[1], { flip: i === 1, lean: 0.8 * dip, hands: [[lerp(26, 40, dip), lerp(6, 62, dip)], [lerp(18, 22, dip), 34]] }); hand = put(pb, d[2]); wade(pb.x, pb.y, wc, 40);
          var bp = hand(lerp(28, 42, dip), lerp(2, 62, dip)), fill = clamp((q - 0.42) / 0.14); box(bp[0] - 8, bp[1] - 26, 16, 30, 4, 'rgba(255,255,255,.75)'); if (fill > 0) { ctx.fillStyle = mix(wc, [40, 80, 80], 0.1); ctx.fillRect(bp[0] - 6, bp[1] + 2 - 22 * fill, 12, 22 * fill); } box(bp[0] - 6, bp[1] - 32, 12, 7, 2, m === 'edna' ? '#8a4fb0' : '#2f7fb8');
        });
      }
    }

    /* ----- animals, drawn from above, for the bin ----- */
    function legs(n, len, spread, sec, col) { for (var i = 0; i < n; i++) { var x = 7 - i * 6, w = Math.sin(sec * 9 + i * 2) * 2.5; line([[x, -3], [x + 3 + w, -len * 0.6], [x + spread + w, -len]], 1.5, col); line([[x, 3], [x + 3 - w, len * 0.6], [x + spread - w, len]], 1.5, col); } }
    function bug(k, s, sec) { // head points along +x
      ctx.save(); ctx.scale(s, s); var w = Math.sin(sec * 6), i;
      if (k === 'mayfly') { [-7, 0, 7].forEach(function (d) { line([[-14, d * 0.2], [-34, d + w * 3]], 1.3, '#6d5a34'); }); legs(3, 14, -2, sec, '#7a6438'); oval(-6, 0, 12, 4.5, 0, '#8d7440'); for (i = 0; i < 4; i++) { oval(-3 - i * 4, -5.5, 3.5, 2, 0.7 + w * 0.2, '#c3ab72'); oval(-3 - i * 4, 5.5, 3.5, 2, -0.7 - w * 0.2, '#c3ab72'); } oval(6, 0, 7, 5.5, 0, '#7a6234'); oval(14, 0, 5, 5.5, 0, '#6a5329'); disc(15, -4, 1.6, '#1c1712'); disc(15, 4, 1.6, '#1c1712'); }
      else if (k === 'stonefly') { line([[-18, -2], [-40, -9 + w * 2]], 1.6, '#4c3a1e'); line([[-18, 2], [-40, 9 + w * 2]], 1.6, '#4c3a1e'); legs(3, 17, 0, sec, '#59431f'); oval(-8, 0, 13, 5.5, 0, '#a77f34'); for (i = 0; i < 5; i++) line([[-17 + i * 4, -4.5], [-17 + i * 4, 4.5]], 1.4, '#5b4319'); oval(6, 0, 9, 7, 0, '#7d5c22'); oval(16, 0, 6, 6, 0, '#5b4319'); line([[20, -3], [32, -9 + w]], 1.3, '#4c3a1e'); line([[20, 3], [32, 9 + w]], 1.3, '#4c3a1e'); }
      else if (k === 'caddis') { for (i = 0; i < 8; i++) { ctx.fillStyle = ['#9b8f78', '#7c725f', '#b6a98d', '#645b4b'][i % 4]; ctx.fillRect(-26 + i * 4.4, -8 + (i % 2) * 1.5, 6, 14 - (i % 3)); disc(-22 + i * 4.4, -5 + (i * 5) % 10, 3, ['#c2b597', '#6f6656'][i % 2]); } legs(3, 9, 3, sec, '#5a3f22'); oval(13 + w * 1.5, 0, 6, 4.5, 0, '#cfa960'); oval(20 + w * 1.5, 0, 4.5, 4, 0, '#6b3f1c'); }
      else if (k === 'beetle') { legs(3, 10, 0, sec, '#1f1a16'); oval(0, 0, 12, 7, 0, '#2c2520'); line([[-11, 0], [6, 0]], 1, '#6b5b4a'); oval(11, 0, 4.5, 4.5, 0, '#1d1815'); }
      else if (k === 'dragonfly') { legs(3, 18, 2, sec, '#4f5a2c'); oval(-9, 0, 15, 8.5, 0, '#75813f'); for (i = 0; i < 5; i++) line([[-20 + i * 5, -6], [-20 + i * 5, 6]], 1.3, '#4b5526'); oval(7, 0, 7, 6.5, 0, '#667235'); oval(16, 0, 6, 8, 0, '#58632c'); disc(18, -6, 3, '#20240f'); disc(18, 6, 3, '#20240f'); }
      else if (k === 'blackfly') { oval(-9, 0, 9, 6 + w * 0.5, 0, '#5d6157'); oval(3, 0, 10, 3.8, 0, '#777b6e'); oval(13, 0, 4.5, 4, 0, '#33352f'); line([[16, -2], [22, -8]], 1.4, '#33352f'); line([[16, 2], [22, 8]], 1.4, '#33352f'); }
      else if (k === 'scud') { ctx.strokeStyle = '#b4a47e'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 9, 14, Math.PI * 1.12, Math.PI * (1.88 + w * 0.02)); ctx.stroke(); for (i = 0; i < 6; i++) line([[-9 + i * 4, 0], [-10 + i * 4 + w * 2, 10]], 1.3, '#8a7b58'); line([[13, 2], [27, -5 + w]], 1.2, '#8a7b58'); line([[13, 3], [26, 4 + w]], 1.2, '#8a7b58'); disc(12, 2, 1.6, '#1b1712'); }
      else if (k === 'snail') { oval(5, 5, 14, 4.5, 0, '#8d7e62'); disc(-2, -2, 10.5, '#7a5a30'); ctx.strokeStyle = '#4f381b'; ctx.lineWidth = 1.8; ctx.beginPath(); for (i = 0; i < 26; i++) { var a = i * 0.5, rr = 10 - i * 0.36; ctx.lineTo(-2 + Math.cos(a) * rr, -2 + Math.sin(a) * rr); } ctx.stroke(); line([[17, 3], [23, -2 + w]], 1.5, '#8d7e62'); }
      else { // midge, leech, worm: soft bodies that wriggle
        var c = { midge: ['#c23b2c', 5, 34, 6], leech: ['#4a3b2c', 9, 40, 5], worm: ['#c98a7c', 4, 58, 9] }[k], pts = []; for (i = 0; i <= 12; i++) pts.push([c[2] / 2 - i * c[2] / 12, Math.sin(sec * 5 + i * 0.75) * c[3]]); line(pts, c[1], c[0]); if (k === 'midge') { for (i = 1; i < 12; i += 2) disc(pts[i][0], pts[i][1], 0.9, '#7d1f15'); disc(pts[0][0], pts[0][1], 3.2, '#5a1c10'); } if (k === 'leech') disc(pts[12][0], pts[12][1], 5.5, '#3a2e22');
      }
      ctx.restore();
    }
    var FC = { chinook: ['#8f9f97', '#5d7068', '#d9ddd4'], coho: ['#a9685a', '#6a4a42', '#e0c9bd'], steelhead: ['#9fb0b4', '#5f747b', '#e6e9e6'], lamprey: ['#5a5560', '#3d3942', '#8a8590'], sucker: ['#8a7758', '#5d4f39', '#dcd0b4'], redband: ['#9a9a62', '#666a3c', '#e2dcb6'], perch: ['#d3ae3a', '#4d4418', '#f0e2a8'] };
    function fishBody(k, L, ph) { // head points along +x
      var c = FC[k], h = L * (k === 'lamprey' ? 0.045 : k === 'perch' ? 0.17 : 0.13), w = Math.sin(ph) * 0.2, i;
      if (k === 'lamprey') { var p = []; for (i = 0; i <= 14; i++) p.push([L / 2 - i * L / 14, Math.sin(ph + i * 0.6) * L * 0.035]); line(p, h * 2.2, c[0]); for (i = 0; i < 7; i++) disc(L * 0.4 - i * L * 0.025, 0, L * 0.007 + 0.6, '#1c1a20'); return; }
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.moveTo(-L * 0.4, 0); ctx.lineTo(-L * 0.55, -h * 1.3 + w * h * 3); ctx.lineTo(-L * 0.49, w * h * 2); ctx.lineTo(-L * 0.55, h * 1.3 + w * h * 3); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-L * 0.08, -h * 0.8); ctx.lineTo(L * 0.03, -h * 1.65); ctx.lineTo(L * 0.14, -h * 0.8); ctx.fill(); ctx.beginPath(); ctx.moveTo(-L * 0.12, h * 0.7); ctx.lineTo(-L * 0.17, h * 1.4); ctx.lineTo(-L * 0.03, h * 0.8); ctx.fill();
      var g = ctx.createLinearGradient(0, -h, 0, h); g.addColorStop(0, c[1]); g.addColorStop(0.45, c[0]); g.addColorStop(1, c[2]); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(L * 0.5, h * 0.1); ctx.bezierCurveTo(L * 0.36, -h * 1.15, -L * 0.05, -h * 1.25, -L * 0.42, -h * 0.28); ctx.lineTo(-L * 0.42, h * 0.28); ctx.bezierCurveTo(-L * 0.05, h * 1.2, L * 0.36, h * 1.05, L * 0.5, h * 0.1); ctx.fill();
      if (k === 'redband' || k === 'steelhead') { ctx.globalAlpha *= 0.75; line([[-L * 0.38, 0], [L * 0.32, 0]], h * 0.42, '#cf6f6a'); ctx.globalAlpha = Math.min(1, ctx.globalAlpha / 0.75); }
      if (k === 'perch') for (i = 0; i < 5; i++) line([[-L * 0.22 + i * L * 0.11, -h * 0.9], [-L * 0.22 + i * L * 0.11, h * 0.3]], L * 0.026, c[1]);
      if (k !== 'sucker' && k !== 'perch') for (i = 0; i < 12; i++) disc(-L * 0.3 + rnd(i) * L * 0.55, -h * (0.25 + 0.5 * rnd(i + 9)), L * 0.008 + 0.4, 'rgba(25,30,28,.65)');
      line([[L * 0.3, -h * 0.6], [L * 0.27, h * 0.05], [L * 0.31, h * 0.6]], 1.2, 'rgba(0,0,0,.3)'); disc(L * 0.39, -h * 0.15, L * 0.018 + 0.8, '#fff'); disc(L * 0.393, -h * 0.15, L * 0.011 + 0.5, '#111');
    }

    /* ----- part 2: tipping into the bin ----- */
    function areas() { var wide = W > H * 1.15 && W > 460, top = job.o.mini ? 26 : 50, pad = job.o.mini ? 7 : Math.min(18, W * 0.03); return wide ? { a: [pad, top, W * 0.56 - pad, H - top - pad], b: [W * 0.56 + pad, top, W * 0.44 - pad * 2, H - top - pad], wide: true } : { a: [pad, top, W - pad * 2, (H - top) * 0.46], b: [pad, top + (H - top) * 0.46 + pad, W - pad * 2, (H - top) * 0.54 - pad * 2], wide: false }; }
    function desk() { var g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#c4a678'); g.addColorStop(1, '#a98a5e'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = 'rgba(90,64,34,.18)'; ctx.lineWidth = 1.5; for (var i = 1; i < 7; i++) { ctx.beginPath(); ctx.moveTo(0, H * i / 7); ctx.bezierCurveTo(W * 0.3, H * i / 7 + 6, W * 0.6, H * i / 7 - 7, W, H * i / 7 + 2); ctx.stroke(); } }
    function bin(A, tank) { box(A[0], A[1], A[2], A[3], 16, tank ? '#2c5f80' : '#dcdcd6'); box(A[0] + 8, A[1] + 8, A[2] - 16, A[3] - 16, 11, tank ? '#6fb0cc' : '#f8f8f4'); ctx.fillStyle = tank ? 'rgba(255,255,255,.12)' : 'rgba(150,200,215,.28)'; ctx.fillRect(A[0] + 14, A[1] + 14, A[2] - 28, A[3] - 28); }
    function bugAt(b, A) { return [A[0] + 22 + b.x * (A[2] - 44), A[1] + 22 + b.y * (A[3] - 44)]; }
    function bugScale(A) { return clamp(Math.sqrt(A[2] * A[3]) / 430, 0.32, 1.05); }
    function tip(q, sec) {
      var A = areas(), m = job.r.method, a = [A.a[0], A.a[1], W - A.a[0] * 2, H - A.a[1] - A.a[0]], i;
      desk();
      if (m === 'macro') {
        bin(a); job.bugs.forEach(function (b, i) { var f = clamp((q - 0.15 - rnd(i) * 0.45) / 0.3), p = bugAt(b, a); if (f <= 0) return; ctx.save(); ctx.translate(p[0], lerp(-30, p[1], ease(f))); ctx.rotate(b.a + (1 - f) * 5); bug(b.k, b.s * bugScale(a), sec + i); ctx.restore(); if (f > 0.9 && q < 0.95) { ctx.strokeStyle = 'rgba(120,170,190,.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p[0], p[1], 8 + (q * 40 + i * 3) % 18, 0, TAU); ctx.stroke(); } });
        ctx.save(); ctx.translate(W / 2, -10 - ease((q - 0.75) / 0.2) * 150); ctx.rotate(Math.sin(sec * 10) * 0.08); ctx.fillStyle = 'rgba(240,234,205,.95)'; ctx.beginPath(); ctx.moveTo(-W * 0.16, 0); ctx.quadraticCurveTo(0, H * 0.34, W * 0.16, 0); ctx.fill(); line([[-W * 0.17, 0], [W * 0.17, 0]], 6, '#6a6458'); ctx.restore();
      } else if (m === 'fish') {
        bin(a, true); var n = Math.min(26, job.items.length); for (i = 0; i < n; i++) { var f = clamp((q - 0.1 - rnd(i) * 0.4) / 0.3), px = a[0] + 50 + rnd(i * 2 + 1) * (a[2] - 100) + Math.sin(sec + i) * 14, py = a[1] + 34 + rnd(i * 2 + 2) * (a[3] - 68); if (f <= 0) continue; ctx.save(); ctx.translate(px, lerp(-40, py, ease(f))); ctx.scale(i % 2 ? -1 : 1, 1); fishBody(job.items[i].k, clamp(a[2] / 8, 30, 88), sec * 7 + i); ctx.restore(); }
        if (!n) text('The net came up empty', W / 2, H / 2, 20, '#fff', 'center', 600);
      } else {
        var cx = W / 2, cy = H / 2, S = Math.min(W, H) / 420; ctx.save(); ctx.translate(cx, cy); ctx.scale(S, S);
        if (m === 'edna') { var pr = ease((q - 0.1) / 0.8); box(-150, -26, 190, 52, 8, 'rgba(255,255,255,.75)'); box(-150 + 190 * pr * 0.85, -22, 190 * (1 - pr * 0.85), 44, 6, '#8fbccb'); box(-150 + 190 * pr * 0.85 - 10, -24, 10, 48, 2, '#444'); line([[-190 + 160 * pr, 0], [-150 + 190 * pr * 0.85 - 6, 0]], 12, '#cfd3d6'); box(40, -40, 24, 80, 6, '#8a4fb0'); line([[64, 0], [92, 0]], 8, '#cfd3d6'); for (i = 0; i < 4; i++) { var fd = (sec * 1.3 + i / 4) % 1; if (pr < 1) disc(96, 6 + fd * 120, 5 * (1 - fd * 0.4), '#bfe0ea'); } disc(52, 0, 17, mix([255, 255, 255], [150, 120, 70], pr)); text('DNA stays on the filter', -50, 90, 17, '#3d2c14', 'center', 600); }
        else if (m === 'temp') { box(-90, -48, 180, 96, 20, '#f0b93a'); box(-62, -26, 124, 52, 6, '#24302c'); text((job.r.T + Math.sin(sec * 3) * 0.2).toFixed(1) + ' °C', 0, 12, 30, '#8ff0b4', 'center', 700); disc(76, -34, 5, Math.sin(sec * 9) > 0 ? '#ff3b2f' : '#6a1a14'); text(Math.round(ease(q) * 2160) + ' readings downloaded', 0, 88, 17, '#3d2c14', 'center', 600); }
        else if (m === 'flow') { box(-150, -110, 300, 220, 6, '#f6f1e2'); text('Station   Depth   Speed', -128, -78, 17, '#6a5c3c', 'left', 600); job.r.stations.forEach(function (s, i) { if (q * 10 < i) return; text((i + 1) + '              ' + (s[0] * 1.6).toFixed(2) + ' m    ' + (s[1] * 1.3).toFixed(2) + ' m/s', -122, -56 + i * 18, 15, '#2b2a22'); }); }
        else { ['Oxygen', 'Nutrients', 'Algae', 'Clarity'].forEach(function (nm, i) { if (q < i * 0.18) return; var bx = -150 + i * 80, dr = (1 - ease((q - i * 0.18) / 0.15)) * -160; box(bx, -70 + dr, 58, 130, 10, 'rgba(255,255,255,.85)'); box(bx + 5, -40 + dr, 48, 95, 7, '#8fbccb'); box(bx + 12, -86 + dr, 34, 18, 4, '#2f7fb8'); box(bx + 5, -10 + dr, 48, 30, 2, '#fffdf4'); text(nm, bx + 29, 9 + dr, 10.5, '#333', 'center', 600); }); }
        ctx.restore();
      }
    }

    /* ----- part 3: sorting, counting, lab work ----- */
    function panel(B) { ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.fillRect(B[0] + 4, B[1] + 5, B[2], B[3]); box(B[0], B[1], B[2], B[3], 5, '#fffdf4'); }
    function rows(B, list, big) { // list: [label, count, colour, active]
      var n = list.length, rh = Math.min(34, (B[3] - (big ? 40 : 12)) / n), px = clamp(rh * 0.5, 7.5, 15), y0 = B[1] + (big ? 34 : 8), mx = Math.max.apply(null, list.map(function (l) { return l[1]; }).concat([10]));
      list.forEach(function (l, i) { var y = y0 + i * rh; if (l[3]) box(B[0] + 5, y, B[2] - 10, rh - 1, 4, 'rgba(216,178,74,.35)'); disc(B[0] + 16, y + rh / 2, px * 0.34, l[2]); var lw = Math.min(B[2] * 0.52, px * 13); text(l[0], B[0] + 26, y + rh / 2 + px * 0.36, px, '#2b3431', 'left', l[3] ? 700 : 400, lw); var bx = B[0] + 30 + lw, bw = B[2] - lw - 40 - px * 2.6; if (bw > 10) { box(bx, y + rh * 0.3, bw, rh * 0.4, 3, '#ece6d6'); if (l[1] > 0) box(bx, y + rh * 0.3, Math.max(3, bw * l[1] / mx), rh * 0.4, 3, l[2]); } text(String(l[1]), B[0] + B[2] - 10, y + rh / 2 + px * 0.36, px * 1.08, '#2b3431', 'right', 700); });
    }
    function tolCol(tol) { return tol <= 4 ? '#1f7a70' : tol <= 6 ? '#d8b24a' : '#a3432f'; }
    function tolWord(tol) { return tol <= 4 ? 'needs clean water' : tol <= 6 ? 'copes with some pollution' : 'tolerates poor water'; }
    function current(sec) { var its = job.items, i = 0; while (i < its.length && its[i].at + its[i].dur <= sec) i++; return i; }
    function work(sec, clock) {
      var AR = areas(), A = AR.a, B = AR.b, r = job.r, m = r.method, i, idx = current(sec), it = job.items[idx], u = it ? clamp((sec - it.at) / it.dur) : 1, counts = {}, mini = job.o.mini;
      desk();
      if (m === 'macro') {
        bin(A); panel(B); var sc = bugScale(A);
        for (i = 0; i < idx; i++) counts[r.sample[i]] = (counts[r.sample[i]] || 0) + 1; if (it && u > 0.75) counts[it.k] = (counts[it.k] || 0) + 1;
        job.bugs.forEach(function (b, i) { if (i < idx || i === idx) return; var p = bugAt(b, A); ctx.save(); ctx.translate(p[0] + Math.sin(clock * 0.8 + i) * 4, p[1] + Math.cos(clock * 0.7 + i * 2) * 4); ctx.rotate(b.a + Math.sin(clock + i) * 0.3); bug(b.k, b.s * sc, clock + i); ctx.restore(); });
        var order = Object.keys(M.TAXA); if (!mini) text((idx + (it ? 0 : 0)) + ' of ' + r.sample.length + ' sorted', B[0] + 12, B[1] + 22, 14, '#6a6458', 'left', 600);
        rows(B, order.map(function (k) { return [M.TAXA[k].name, counts[k] || 0, tolCol(M.TAXA[k].tol), it && it.k === k && it.dur > 0.2]; }), !mini);
        if (it) {
          var b = job.bugs[idx], p0 = bugAt(b, A), c = [A[0] + A[2] / 2, A[1] + A[3] / 2], R0 = Math.min(A[2], A[3]) * 0.36;
          if (it.dur > 0.2) { var o1 = ease(u / 0.22), out = ease((u - 0.78) / 0.22), px = lerp(lerp(p0[0], c[0], o1), B[0] + 20, out), py = lerp(lerp(p0[1], c[1], o1), B[1] + 30 + order.indexOf(it.k) * 24, out), rad = R0 * o1 * (1 - out); disc(px, py, rad + 7, '#4d4a44'); disc(px, py, rad, '#fbfaf2'); ctx.save(); ctx.translate(px, py - rad * 0.12); ctx.rotate(-0.15); bug(it.k, Math.max(sc * 0.8, rad / 46), clock); ctx.restore(); if (rad > R0 * 0.8 && !mini) { var tx = M.TAXA[it.k]; text(tx.name + (r.crew === 'vol' && rnd(idx * 9 + r.t) < 0.4 ? '?' : ''), px, py + rad * 0.62, clamp(rad * 0.17, 11, 20), '#22302c', 'center', 700, rad * 1.5); text(tolWord(tx.tol), px, py + rad * 0.8, clamp(rad * 0.115, 9, 14), tolCol(tx.tol), 'center', 600, rad * 1.2); } }
          else { ctx.save(); var y1 = B[1] + 34 + order.indexOf(it.k) * 24; ctx.translate(lerp(p0[0], B[0] + 16, ease(u)), lerp(p0[1], y1, ease(u)) - Math.sin(u * Math.PI) * 30); ctx.rotate(u * 6); bug(it.k, b.s * sc, clock); ctx.restore(); }
        }
      } else if (m === 'fish') {
        bin(A, true); panel(B); for (i = 0; i < idx; i++) counts[job.items[i].k] = (counts[job.items[i].k] || 0) + 1; if (it && u > 0.7) counts[it.k] = (counts[it.k] || 0) + 1;
        for (i = idx + 1; i < Math.min(job.items.length, idx + 13); i++) { ctx.save(); ctx.translate(A[0] + 45 + rnd(i * 2 + 1) * (A[2] - 90) + Math.sin(clock + i) * 12, A[1] + 26 + rnd(i * 2 + 2) * (A[3] * 0.36)); ctx.scale(i % 2 ? -1 : 1, 1); fishBody(job.items[i].k, clamp(A[2] / 8, 22, 70), clock * 6 + i); ctx.restore(); }
        var bw = A[2] - 44, by = A[1] + A[3] * 0.56, bh = A[3] * 0.36; box(A[0] + 22, by, bw, bh, 6, '#efe4c6'); for (i = 0; i <= 20; i++) line([[A[0] + 32 + i * (bw - 20) / 20, by + bh - 4], [A[0] + 32 + i * (bw - 20) / 20, by + bh - (i % 5 ? 10 : 18)]], 1.2, '#6a5c3c');
        if (it) { var slow = it.dur > 0.2, FL = clamp(it.len / 100, 0.16, 1) * (bw - 30) * 0.95, inn = ease(u / 0.25), ot = ease((u - 0.8) / 0.2); ctx.save(); ctx.translate(A[0] + 32 + FL / 2 + ot * W * 0.5, lerp(A[1] + 30, by + bh * 0.4, slow ? inn : 1) - ot * 20); fishBody(it.k, FL, slow ? clock * 4 : 0); ctx.restore(); if (slow && !mini && u > 0.2 && u < 0.85) text(nameOf(r, it.k) + ', ' + it.len + ' cm', A[0] + A[2] / 2, by - 10, 16, '#fff', 'center', 700, bw); }
        if (!job.items.length) text('No fish in the net', A[0] + A[2] / 2, A[1] + A[3] * 0.35, mini ? 12 : 19, '#fff', 'center', 700);
        if (!mini) text(Math.min(idx, job.items.length) + ' of ' + job.items.length + ' measured and released', B[0] + 12, B[1] + 22, 14, '#6a6458', 'left', 600, B[2] - 20);
        rows(B, r.species.map(function (s) { return [s.name, counts[s.sp] || 0, FC[s.sp][0], it && it.k === s.sp && it.dur > 0.2]; }), !mini);
      } else {
        var F = [A[0], A[1], W - A[0] * 2, H - A[1] - A[0]]; panel(F); var q = clamp(sec / (job.work - 0.8)), L = F[0] + (mini ? 14 : 48), Rr = F[0] + F[2] - (mini ? 8 : 20), T = F[1] + (mini ? 12 : 34), Bt = F[1] + F[3] - (mini ? 10 : 40), f = mini ? 9 : 13;
        if (m === 'edna') chartDna(L, Rr, T, Bt, q, f, mini); else if (m === 'temp') chartTemp(L, Rr, T, Bt, q, f, mini); else if (m === 'flow') chartFlow(L, Rr, T, Bt, q, f, mini); else chartChem(F, q, clock, mini);
      }
    }
    function nameOf(r, k) { var n = k; r.species.forEach(function (s) { if (s.sp === k) n = s.name; }); return n; }
    function axes(L, R, T, B) { line([[L, T], [L, B], [R, B]], 1.6, '#6a6458'); }
    function chartDna(L, R, T, B, q, f, mini) { // fish on one chart, invertebrates on the other
      var r = job.r, fish = r.species.map(function (s) { return { name: s.name, hit: s.hit, ct: s.ct, col: FC[s.sp][s.sp === 'lamprey' ? 1 : 0] }; }), bugs = (r.bugs || []).map(function (b, i) { return { name: b.name, hit: b.hit, ct: b.ct, col: tolCol(b.tol), n: b.bottles, dash: i % 3 }; });
      if (!bugs.length) return dna(L, R, T, B, q, f, mini, fish, 'Fish DNA');
      if (R - L > 440 || mini) { var mid = (L + R) / 2, g = mini ? 8 : 24; dna(L, mid - g, T, B, q, f, mini, fish, 'Fish DNA'); dna(mid + g, R, T, B, q, f, mini, bugs, 'Invertebrate DNA'); }
      else { var h = (B - T - 44) / 2; dna(L, R, T, T + h * 0.82, q, f, mini, fish, 'Fish DNA'); dna(L, R, T + h * 0.82 + 44, B, q, f, mini, bugs, 'Invertebrate DNA'); }
    }
    function dna(L, R, T, B, q, f, mini, list, title) {
      axes(L, R, T, B); var th = lerp(B, T, 0.3), cyc = q * 40; ctx.setLineDash([6, 5]); line([[L, th], [R, th]], 1.5, '#a3432f'); ctx.setLineDash([]);
      if (!mini) { text(title, L, T - 8, 14, '#2b3431', 'left', 700); text('detection line', R, th - 5, 11, '#a3432f', 'right'); if (B - T > 190) text('copying cycle ' + Math.round(cyc) + ' of 40', (L + R) / 2, B + 24, 12.5, '#6a6458', 'center'); }
      var gap = Math.min(21, (B - T - 4) / list.length), px = Math.min(f, gap * 0.78);
      list.forEach(function (s, i) {
        var pts = []; for (var c = 0; c <= cyc; c += 0.5) { var y = s.hit && c > s.ct - 14 ? Math.max(0.02, 0.92 / (1 + Math.exp(-(c - s.ct) * 0.55))) : 0; pts.push([lerp(L, R, c / 40), lerp(B, T, Math.max(0.012 + 0.008 * Math.sin(c * 2 + i * 3), y))]); }
        if (s.dash) ctx.setLineDash(s.dash === 1 ? [7, 4] : [2, 5]); if (pts.length > 1) line(pts, mini ? 1.4 : 2.4, s.col); ctx.setLineDash([]);
      });
      if (!mini) list.forEach(function (s, i) { var up = s.hit && cyc > s.ct - 1.2, ky = T + gap * (i + 0.5), end = cyc >= 39.9; disc(L + 12, ky, Math.min(4.5, gap * 0.28), s.col); text(s.name + (up ? ': found' + (s.n ? ' in ' + s.n + ' of ' + job.r.bottles : '') : end ? ': not found' : ''), L + 22, ky + px * 0.36, px, up ? '#1f5e56' : '#8a8474', 'left', up ? 700 : 400, (R - L) * 0.66); });
    }
    function chartTemp(L, R, T, B, q, f, mini) {
      var r = job.r, lo = Math.min(r.T, r.limit) - 6, hi = Math.max(r.T, r.limit) + 6, Y = function (v) { return lerp(B, T, (v - lo) / (hi - lo)); }; axes(L, R, T, B);
      ctx.fillStyle = 'rgba(163,67,47,.1)'; ctx.fillRect(L, T, R - L, Y(r.limit) - T); ctx.setLineDash([6, 5]); line([[L, Y(r.limit)], [R, Y(r.limit)]], 1.5, '#a3432f'); ctx.setLineDash([]);
      var pts = [], n = Math.floor(q * 480), warm = 0; for (var i = 0; i <= n; i++) { var d = i / 480, v = r.T + Math.sin(d * 5.1 + r.t) * 1.1 + Math.sin(d * 13 + r.id) * 0.6 + Math.sin(d * 34 * TAU) * r.wobble; if (v > r.limit) warm++; pts.push([lerp(L, R, d), Y(v)]); } if (pts.length > 1) line(pts, mini ? 1.2 : 1.8, '#2f7fb8');
      if (!mini) { text('too warm for salmon above ' + r.limit.toFixed(0) + ' °C', L + 8, Y(r.limit) - 7, 13, '#a3432f', 'left', 600); [lo + 2, (lo + hi) / 2, hi - 2].forEach(function (v) { text(v.toFixed(0) + '°', L - 8, Y(v) + 4, 13, '#6a6458', 'right'); }); text('one ' + r.seasonName.toLowerCase() + ', day and night', (L + R) / 2, B + 26, 13, '#6a6458', 'center'); text(n ? Math.round(warm / (n + 1) * 100) + '% of the time too warm' : '', R, T - 10, 14, '#2b3431', 'right', 700); }
    }
    function chartFlow(L, R, T, B, q, f, mini) {
      var st = job.r.stations, n = st.length, w = (R - L) / n, dmax = (B - T) * 0.85, shown = q * (n + 1), sum = 0, all = 0, i; ctx.fillStyle = '#a98a5e'; ctx.fillRect(L, T, R - L, B - T);
      st.forEach(function (s, i) { all += s[0] * s[1]; var x = L + i * w, d = s[0] * dmax, on = clamp(shown - i); ctx.fillStyle = '#cfe4ea'; ctx.fillRect(x, T, w + 0.5, d); if (on > 0) { sum += s[0] * s[1] * on; ctx.fillStyle = mix([170, 210, 224], [32, 92, 134], s[1] / 1.2); ctx.fillRect(x + 1, T, w - 2, d * on); if (on >= 1) { var ln = clamp(s[1], 0.1, 1.3) * w * 0.55, y = T + d * 0.5; line([[x + w / 2 - ln / 2, y], [x + w / 2 + ln / 2, y]], mini ? 2 : 4, '#fff'); if (!mini) { line([[x + w / 2 + ln / 2 - 6, y - 5], [x + w / 2 + ln / 2, y], [x + w / 2 + ln / 2 - 6, y + 5]], 3, '#fff'); if (w > 44) text((s[1] * 1.3).toFixed(1) + ' m/s', x + w / 2, y + 22, 12, '#fff', 'center'); } } } });
      if (!mini) { text('depth × speed, added up across the channel', L, T - 12, 13, '#6a6458', 'left', 400, (R - L) * 0.6); text(Math.round(sum / (all || 1) * job.r.flowRel * 100) + '% of natural flow', R, B + 27, 17, '#2b3431', 'right', 700); }
    }
    function chartChem(F, q, clock, mini) {
      var c = job.r.chem, L = [['Oxygen', c.DO, 12, 'mg/L', clamp((c.DO - 3) / 5), [180, 200, 220], [46, 110, 190]], ['Phosphorus', c.N, 1, '', 1 - clamp((c.N - 0.1) / 0.6), [225, 232, 240], [30, 70, 170]], ['Algae', c.A, 1, '', 1 - clamp(c.A / 0.7), [220, 235, 215], [70, 130, 30]], ['Mud', c.Tb, 1.2, '', 1 - clamp((c.Tb - 0.3) / 0.6), [225, 235, 238], [130, 92, 50]]], w = F[2] / 4;
      L.forEach(function (d, i) {
        var on = ease((q - i * 0.2) / 0.3), x = F[0] + w * (i + 0.5), bw = Math.min(w * 0.42, 70), top = F[1] + F[3] * 0.16, bh = F[3] * 0.44; box(x - bw / 2, top, bw, bh, bw * 0.3, '#e4e9ea'); box(x - bw / 2 + 4, top + bh * 0.2, bw - 8, bh * 0.8 - 4, bw * 0.24, mix(d[5], d[6], on * clamp(d[1] / d[2])));
        if (on > 0 && on < 1) for (var k = 0; k < 5; k++) disc(x + Math.sin(clock * 5 + k * 2) * bw * 0.25, top + bh * (0.9 - ((clock * 0.8 + k / 5) % 1) * 0.6), 2.5, 'rgba(255,255,255,.8)');
        if (mini) return; text(d[0], x, top + bh + 28, clamp(w * 0.13, 11, 16), '#2b3431', 'center', 600, w - 6); if (on > 0) { text(d[3] ? (d[1] * on).toFixed(1) : (on < 1 ? '…' : [['Low', 'Moderate', 'High', 'Very high'], ['Little', 'Some', 'Heavy', 'Bloom'], ['Clear', 'Cloudy', 'Muddy', 'Muddy']][i - 1][[[0.12, 0.3, 0.6], [0.1, 0.3, 0.6], [0.3, 0.55, 9]][i - 1].filter(function (z) { return d[1] > z; }).length]), x, top + bh + 58, clamp(w * 0.17, 13, 23), '#22302c', 'center', 700, w - 6); if (d[3]) text(d[3], x, top + bh + 76, 12, '#6a6458', 'center'); disc(x, top + bh + (d[3] ? 92 : 80), 6, on < 1 ? '#d8d2c2' : health(d[4])); }
      });
    }

    /* ----- the frame loop ----- */
    function frame(now) {
      if (!job) return; if (!last) last = now;
      var dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt * job.rate;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      var ph = t < T_RIVER ? 0 : t < T_RIVER + T_BIN ? 1 : 2;
      if (ph === 0) river(t / T_RIVER, t); else if (ph === 1) tip((t - T_RIVER) / T_BIN, t); else work(Math.min(t - T_RIVER - T_BIN, job.work), t);
      if (ph !== job.ph) { job.ph = ph; if (job.o.onPhase) job.o.onPhase(LINES[job.r.method][ph], ph, [T_RIVER, T_BIN, job.work][ph] / job.rate); }
      var edge = Math.min(Math.abs(t - T_RIVER), Math.abs(t - T_RIVER - T_BIN)); if (edge < 0.18) { ctx.fillStyle = 'rgba(255,253,248,' + (1 - edge / 0.18) + ')'; ctx.fillRect(0, 0, W, H); }
      if (!job.done && t >= T_RIVER + T_BIN + job.work) { job.done = true; if (job.o.onDone) job.o.onDone(job.r); if (!job) return; }
      if (job.done && job.o.still) return;
      raf = requestAnimationFrame(frame);
    }
    window.addEventListener('resize', function () { if (!job) return; size(); if (job.done && job.o.still) raf = requestAnimationFrame(frame); });
    return { play: play, stop: stop, skip: skip, active: function () { return !!job; }, _seek: function (s) { t = s; } };
  }
  window.SimRiverField = { create: create };
})();
