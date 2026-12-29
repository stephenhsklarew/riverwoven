/* simRiver animated river view. Draws one reach on a canvas from a plain
   "view" object the screen code builds out of engine state, and keeps it
   moving between simulation steps. Knows nothing about the rules. */
(function () {
  'use strict';
  var W = 1000, H0 = 500, TAU = Math.PI * 2;
  var VALLEY = [[0, 150], [130, 168], [225, 248], [300, 330], [365, 392], [555, 392], [620, 330], [680, 262], [705, 256], [750, 254], [775, 254], [835, 254], [860, 250], [890, 248], [1000, 185]];
  var LAKE = [[0, 205], [90, 225], [220, 300], [420, 345], [600, 345], [780, 300], [910, 225], [1000, 205]];
  var RES_LEVEL = 190, LAKE_LEVEL = 245, DAM_X = 880, LOW_X = 965;

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function mix(a, b, t) { t = clamp(t, 0, 1); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function rgb(c, al) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (al === undefined ? 1 : al) + ')'; }
  function rnd(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function rr(a, b) { return a + Math.random() * (b - a); }

  var SEASON = [
    { sky: [[196, 208, 218], [228, 234, 238]], grass: [150, 158, 138], leaf: [150, 140, 120], bare: 0.85, hill: [176, 186, 192], snow: 1 },
    { sky: [[150, 196, 228], [222, 238, 240]], grass: [124, 172, 92], leaf: [128, 186, 96], bare: 0, hill: [150, 176, 170], snow: 0.35 },
    { sky: [[112, 178, 226], [214, 234, 240]], grass: [110, 152, 84], leaf: [84, 142, 78], bare: 0, hill: [146, 168, 160], snow: 0 },
    { sky: [[168, 190, 214], [240, 226, 204]], grass: [150, 150, 88], leaf: [212, 142, 52], bare: 0.2, hill: [160, 166, 156], snow: 0 }
  ];
  var NUM = ['level', 'A', 'turb', 'pulse', 'riparian', 'flood', 'marsh', 'invasive', 'insects', 'dam', 'mud', 'flow'];

  function create(canvas) {
    var ctx = canvas.getContext('2d'), cw = 0, ch = 0, H = H0, yo = 0, dpr = 1, viewW = W, camX = 0;
    var v = null, c = null, key = null, t = 0, last = 0, running = true, still = false, seen = '', settle = 0;
    var fish = [], trees = [], reeds = [], weeds = [], bugs = [], motes = [], mats = [], clouds = [], flock = [], rings = [], splashes = [], flakes = [];
    var osprey = { mode: 'off', x: 500, y: 80, a: 0, t: 8, tx: 0, ty: 0, fishHeld: false }, beaver = { on: 0, x: 400, dir: 1 }, heron = 0, jump = null, nextJump = 5, nextFlock = 6;
    var skyC = SEASON[2].sky, grassC = SEASON[2].grass, leafC = SEASON[2].leaf, hillC = SEASON[2].hill, bareK = 0, snowK = 0, waterC = [70, 140, 180];

    for (var i = 0; i < 5; i++) clouds.push({ x: rnd(i) * W, y: 30 + rnd(i + 9) * 70, s: 0.7 + rnd(i + 3) * 0.8, v: 4 + rnd(i + 5) * 6 });

    function prof() { return v && v.lake ? LAKE : VALLEY; }
    function ground(x) {
      var p = prof(), y = p[p.length - 1][1];
      for (var i = 1; i < p.length; i++) if (x <= p[i][0]) { var a = p[i - 1], b = p[i]; y = lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0] || 1)); break; }
      if (!v.lake && c.flood > 0.3 && x > 755 && x < 855) y += Math.sin((x - 755) / 100 * Math.PI) * 44 * clamp((c.flood - 0.3) / 0.5, 0, 1);
      return y + yo;
    }
    function surf() { return c.level + yo; }
    function wave(x) { var k = blast && blast.t > 1.1 ? 1 + 7 * Math.max(0, 1 - (blast.t - 1.1) / 4) : 1; return (Math.sin(x * 0.03 + t * 1.6 * (k > 1 ? 3 : 1)) * 1.6 + Math.sin(x * 0.011 - t * 0.9) * 1.4) * k; }
    function wetRange() {
      var s = surf(), a = null, b = null;
      for (var x = 0; x <= (c.dam > 0.5 ? DAM_X - 12 : W); x += 10) if (ground(x) > s + 30) { if (a === null) a = x; b = x; }
      return a === null ? null : [a + 12, b - 12];
    }

    function targetLevel() { return v.lake ? LAKE_LEVEL + 62 * (v.lakeLow || 0) : v.res ? RES_LEVEL : 302 + (1 - clamp(v.flowRel, 0, 1)) * 40; }

    function build() {
      trees = []; reeds = []; weeds = []; fish = []; mats = []; motes = []; bugs = []; rings = []; splashes = []; flock = [];
      var n = 30, i, x;
      for (i = 0; i < n; i++) {
        var left = i % 2 === 0, r = rnd(i * 3 + v.seedN);
        x = v.lake ? (left ? 6 + r * 215 : 790 + r * 204) : (left ? 8 + r * 300 : 628 + r * 366);
        trees.push({ x: x, pr: rnd(i * 7 + v.seedN + 2), g: 0, s: 0.75 + rnd(i + 40) * 0.6, ph: rnd(i + 11) * TAU, con: rnd(i + 70) < 0.3 });
      }
      for (i = 0; i < 46; i++) {
        var l2 = i % 2 === 0, q = rnd(i * 5 + 1);
        x = v.lake ? (l2 ? 150 + q * 190 : 660 + q * 190) : (l2 ? 236 + q * 78 : 606 + q * 80);
        reeds.push({ x: x, pr: rnd(i * 9 + 4), h: 26 + rnd(i + 21) * 22, ph: rnd(i) * TAU, g: 0 });
      }
      for (i = 0; i < 26; i++) weeds.push({ x: rnd(i * 13 + 5) * W, pr: rnd(i * 17 + 8), g: 0 });
      for (i = 0; i < 26; i++) bugs.push({ x: rnd(i) * W, y: 0, ph: rnd(i + 3) * TAU, pr: rnd(i * 3 + 1) });
      osprey.mode = 'off'; osprey.t = rr(3, 7); beaver.on = 0; jump = null;
    }

    function set(view, snap) {
      var sig = JSON.stringify(view), fresh = !v || view.key !== key || snap || (still && sig !== seen); seen = sig;
      v = view; key = view.key;
      if (fresh) {
        if (still) settle = 20;
        blast = null; chunks = []; flames = []; smoke = []; // a demolition belongs to the reach it happened on
        c = {};
        NUM.forEach(function (k) { c[k] = k === 'level' ? targetLevel() : k === 'dam' ? (v.res || v.lakeDam ? 1 : 0) : k === 'mud' ? (v.drained || v.lakeLow > 0.2 ? 1 : 0) : k === 'flow' ? (v.slack ? 0.05 : 0.4 + 0.6 * clamp(v.flowRel, 0, 1)) : (v[k] || 0); });
        build();
        trees.forEach(function (tr) { tr.g = wantTree(tr); });
        reeds.forEach(function (r) { r.g = r.pr < c.marsh ? 1 : 0; });
        var s = SEASON[v.season]; skyC = s.sky; grassC = s.grass; leafC = s.leaf; hillC = s.hill; bareK = s.bare; snowK = s.snow;
        waterC = waterTarget(); camX = camTarget();
        syncFish(true);
      }
    }
    function wantTree(tr) {
      var gy = ground(tr.x), under = gy > surf() - 8 || (v.lakeLow > 0.1 && gy > yo + LAKE_LEVEL - 8) || (c.dam > 0.5 && tr.x > DAM_X - 30 && tr.x < DAM_X + 80);
      if (under) return 0;
      return tr.pr < v.riparian ? 1 : tr.pr < v.ripT ? 0.3 : 0;
    }
    function waterTarget() {
      var base = [70, 140, 180];
      return mix(mix(base, [104, 146, 50], v.A * (v.slack ? 0.95 : 0.55)), [150, 108, 62], clamp(v.turb + v.pulse * 0.8, 0, 1));
    }

    /* ----- fish ----- */
    var KINDS = {
      salmon: { len: 46, sp: [34, 58], col: [196, 92, 72], n: 11 },
      trout: { len: 26, sp: [18, 46], col: [128, 146, 96], n: 7 },
      sucker: { len: 32, sp: [8, 18], col: [112, 94, 74], n: 6 },
      lamprey: { len: 40, sp: [14, 24], col: [86, 80, 92], n: 3 },
      perch: { len: 20, sp: [10, 26], col: [214, 182, 52], n: 9 }
    };
    function wanted(k) {
      if (k === 'salmon') return Math.round(v.salmon * 11 + (v.salmon > 0.015 ? 0.5 : 0));
      if (k === 'trout') return Math.round(v.trout * 7 + (v.trout > 0.03 ? 0.4 : 0));
      if (k === 'sucker') return Math.round(v.sucker * 6 + (v.sucker > 0.03 ? 0.5 : 0));
      if (k === 'lamprey') return Math.round(v.lamprey * 3);
      return Math.round(clamp(v.invasive - 0.12, 0, 1) * (v.slack ? 11 : 5));
    }
    function addFish(k, anywhere) {
      var K = KINDS[k], wr = wetRange(); if (!wr) return;
      var dir = k === 'salmon' || k === 'lamprey' ? -1 : (Math.random() < 0.5 ? -1 : 1);
      fish.push({ k: k, x: anywhere ? rr(wr[0], wr[1]) : (dir < 0 ? wr[1] : wr[0]), y: 0, d: Math.random(), dir: dir, sp: rr(K.sp[0], K.sp[1]), ph: rr(0, TAU), s: rr(0.85, 1.2), al: anywhere ? 1 : 0, dead: 0, flee: 0 });
    }
    function syncFish(instant) {
      Object.keys(KINDS).forEach(function (k) {
        var have = fish.filter(function (f) { return f.k === k && !f.dead && !f.out; }), want = wanted(k), i;
        for (i = have.length; i < want; i++) addFish(k, instant);
        for (i = want; i < have.length; i++) have[i].out = true;
      });
    }

    /* dam demolition: charges blink, then flash, fireball, flying concrete, smoke, spray and a draining lake */
    var blast = null, chunks = [], flames = [], smoke = [];
    function detonate() {
      var i, low = blast.small, bx = low ? LOW_X : DAM_X + 14, top = yo + (low ? 180 : 160), sy = low ? yo + 240 : surf(), K = low ? 0.5 : 1;
      for (i = 0; i < 54 * K; i++) { var hy = lerp(top, yo + (low ? 245 : 390), Math.random()), a = rr(-Math.PI * 0.95, -Math.PI * 0.05), sp = rr(180, 620) * (low ? 0.7 : 1); chunks.push({ x: bx + rr(-22, 30), y: hy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, rot: rr(0, TAU), vr: rr(-9, 9), s: rr(5, 19), sh: rnd(i) * 0.25, life: rr(2.4, 4.2), wet: false }); }
      for (i = 0; i < 70 * K; i++) { var a2 = rr(0, TAU), sp2 = rr(40, 420); flames.push({ x: bx, y: lerp(top + (low ? 5 : 30), yo + (low ? 245 : 330), Math.random()), vx: Math.cos(a2) * sp2, vy: Math.sin(a2) * sp2 - 90, r: rr(8, 30), life: rr(0.35, 1.1), max: 1.1 }); }
      for (i = 0; i < 34 * K; i++) smoke.push({ x: bx + rr(-60, 60), y: lerp(top, yo + (low ? 245 : 360), Math.random()), vx: rr(-34, 34), vy: rr(-95, -30), r: rr(18, 46), life: rr(2.5, 6), max: 6 });
      for (i = 0; i < 90 * K; i++) splashes.push({ x: bx - rr(0, 150), y: sy, vx: rr(-260, 120), vy: rr(-520, -120), life: rr(0.6, 1.6), r: rr(2, 5) });
      for (i = 0; i < 4; i++) rings.push({ x: bx - 60 - i * 110, y: sy, r: 6 + i * 4, life: 1 + i * 0.15 });
      fish.forEach(function (f) { f.flee = 2.5; if (f.k !== 'salmon' && f.k !== 'lamprey') f.dir = -1; });
      if (!low) c.dam = 0;
    }
    function updateBlast(dt) {
      if (blast) {
        var before = blast.t; blast.t += dt;
        if (blast.t < 1.1 && !blast.small) { c.dam = 1; c.level = v.lake ? LAKE_LEVEL : RES_LEVEL; }
        if (before < 1.1 && blast.t >= 1.1) detonate();
        if (!blast.small && blast.t > 1.1 && blast.t < 4.5) { c.level += (targetLevel() - c.level) * (1 - Math.exp(-dt * 1.1)); if (Math.random() < dt * 30) splashes.push({ x: DAM_X - rr(0, 260), y: surf(), vx: rr(-80, 80), vy: rr(-200, -60), life: rr(0.4, 0.9), r: rr(1.5, 3.5) }); if (Math.random() < dt * 7) smoke.push({ x: DAM_X + rr(-40, 60), y: yo + rr(250, 380), vx: rr(-20, 20), vy: rr(-70, -30), r: rr(16, 34), life: rr(2, 4), max: 4 }); }
        if (blast.t > 9) blast = null;
      }
      chunks.forEach(function (k) {
        k.life -= dt; if (k.rest) return;
        k.vy += 760 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.rot += k.vr * dt;
        var gx = clamp(k.x, 0, W), gy = ground(gx), sy = surf();
        if (!k.wet && k.y > sy && gy > sy + 6 && k.vy > 0) { k.wet = true; splash(k.x, sy, 7); rings.push({ x: k.x, y: sy, r: 3, life: 0.9 }); k.vx *= 0.3; k.vy *= 0.25; }
        if (k.wet) { k.vx *= 1 - 3 * dt; k.vy = Math.min(k.vy, 90); }
        if (k.y > gy - 2) { k.y = gy - 2; k.rest = true; k.life = Math.min(k.life, 1.6); }
      });
      chunks = chunks.filter(function (k) { return k.life > 0 && k.x > -80 && k.x < W + 80; });
      flames.forEach(function (f) { f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 1 - 2.2 * dt; f.vy = f.vy * (1 - 2.2 * dt) - 60 * dt; f.r += 26 * dt; });
      flames = flames.filter(function (f) { return f.life > 0; });
      smoke.forEach(function (p) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += 20 * dt; p.vy *= 1 - 0.5 * dt; });
      smoke = smoke.filter(function (p) { return p.life > 0; });
    }
    function drawBlast() {
      var i;
      if (blast && blast.t < 1.1) { // blinking charges on the dam face
        var on = Math.floor(blast.t * (4 + blast.t * 8)) % 2 === 0;
        for (i = 0; i < (blast.small ? 2 : 4); i++) { var cy = blast.small ? yo + 196 + i * 28 : yo + 200 + i * 52, cx = blast.small ? LOW_X - 12 : DAM_X - 6 - i * 6; ctx.fillStyle = '#2a2a28'; ctx.fillRect(cx - 5, cy - 4, 10, 8); ctx.fillStyle = on ? '#ff3b2f' : '#5a1512'; ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, TAU); ctx.fill(); if (on) { ctx.fillStyle = 'rgba(255,60,40,.28)'; ctx.beginPath(); ctx.arc(cx, cy, 11, 0, TAU); ctx.fill(); } }
      }
      smoke.forEach(function (p) { var al = clamp(p.life / p.max * 1.6, 0, 0.62); ctx.fillStyle = 'rgba(74,70,66,' + al + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(150,144,136,' + al * 0.6 + ')'; ctx.beginPath(); ctx.arc(p.x - p.r * 0.25, p.y - p.r * 0.25, p.r * 0.62, 0, TAU); ctx.fill(); });
      chunks.forEach(function (k) {
        ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(k.rot); ctx.globalAlpha = clamp(k.life * 1.5, 0, 1);
        var gcol = 128 + k.sh * 120 | 0; ctx.fillStyle = 'rgb(' + gcol + ',' + (gcol + 2) + ',' + (gcol + 5) + ')';
        ctx.beginPath(); ctx.moveTo(-k.s, -k.s * 0.6); ctx.lineTo(k.s * 0.7, -k.s * 0.8); ctx.lineTo(k.s, k.s * 0.3); ctx.lineTo(-k.s * 0.2, k.s * 0.8); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.moveTo(-k.s, -k.s * 0.6); ctx.lineTo(-k.s * 0.2, k.s * 0.8); ctx.lineTo(k.s, k.s * 0.3); ctx.closePath(); ctx.fill();
        ctx.restore();
      });
      ctx.globalCompositeOperation = 'lighter';
      flames.forEach(function (f) { var q = clamp(f.life / f.max, 0, 1), g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r); g.addColorStop(0, 'rgba(255,246,190,' + q + ')'); g.addColorStop(0.4, 'rgba(255,150,40,' + q * 0.85 + ')'); g.addColorStop(1, 'rgba(190,40,10,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill(); });
      ctx.globalCompositeOperation = 'source-over';
      if (blast && blast.t >= 1.1) {
        var bt = blast.t - 1.1;
        if (bt < 0.9) { ctx.strokeStyle = 'rgba(255,255,255,' + (0.8 - bt * 0.88) + ')'; ctx.lineWidth = 10 * (1 - bt); ctx.beginPath(); ctx.arc(blast.small ? LOW_X : DAM_X + 14, yo + (blast.small ? 215 : 280), 30 + bt * 760, 0, TAU); ctx.stroke(); }
        if (bt < 0.55) { ctx.fillStyle = 'rgba(255,250,230,' + (0.92 * (1 - bt / 0.55)) + ')'; ctx.fillRect(-50, -50, W + 100, H + 100); }
      }
    }
    function shake() { if (!blast || blast.t < 1.1) return [0, 0]; var q = Math.max(0, 1 - (blast.t - 1.1) / 1.5); return [Math.sin(t * 71) * 20 * q * q, Math.cos(t * 83) * 15 * q * q]; }

    function event(name, o) {
      if (!v || (still && !(o && o.freeze))) return;
      if (name === 'blast' && (!v.lake || (o && o.lake))) { blast = { t: 0, small: !!(o && o.small) }; chunks = []; flames = []; smoke = []; if (!blast.small) { c.dam = 1; c.level = v.lake ? LAKE_LEVEL : RES_LEVEL; } camX = camTarget(); if (still) settle = 36; }
      if (name === 'fishkill') fish.forEach(function (f) { if (f.k === 'salmon' && Math.random() < 0.6) f.dead = 0.01; });
      if (name === 'act') for (var i = 0; i < 26; i++) splashes.push({ x: rr(0, W), y: rr(yo + 120, yo + 300), vx: rr(-10, 10), vy: rr(-40, -10), life: rr(0.6, 1.4), col: [240, 214, 120], r: rr(1.5, 3.2) });
    }
    function poke(px, py) {
      var x = camX + px / cw * viewW, y = py / ch * H;
      fish.forEach(function (f) { if (Math.abs(f.x - x) < 130 && Math.abs(f.y - y) < 90) { f.flee = 1.2; if (f.k !== 'salmon' && f.k !== 'lamprey') f.dir = f.x < x ? -1 : 1; } });
      if (y > surf() - 6) rings.push({ x: x, y: surf(), r: 3, life: 1 });
    }

    /* ----- step ----- */
    function update(dt) {
      t += dt; camX += (camTarget() - camX) * Math.min(1, dt * 2);
      var e = 1 - Math.exp(-dt * 1.3), eSlow = 1 - Math.exp(-dt * 0.45), i, f;
      var tg = { level: targetLevel(), A: v.A, turb: v.turb, pulse: v.pulse, riparian: v.riparian, flood: v.flood || 0, marsh: v.marsh || 0, invasive: v.invasive, insects: v.insects,
        dam: v.res ? 1 : 0, mud: v.drained ? 1 : 0, flow: v.slack ? 0.05 : 0.4 + 0.6 * clamp(v.flowRel, 0, 1) };
      NUM.forEach(function (k) { c[k] += (tg[k] - c[k]) * (k === 'level' || k === 'dam' ? eSlow : e); });
      updateBlast(dt);
      var s = SEASON[v.season];
      skyC = [mix(skyC[0], s.sky[0], e * 0.6), mix(skyC[1], s.sky[1], e * 0.6)];
      grassC = mix(grassC, s.grass, e * 0.6); leafC = mix(leafC, s.leaf, e * 0.6); hillC = mix(hillC, s.hill, e * 0.6);
      bareK += (s.bare - bareK) * e * 0.6; snowK += (s.snow - snowK) * e * 0.6;
      waterC = mix(waterC, waterTarget(), e);
      trees.forEach(function (tr) { tr.g += (wantTree(tr) - tr.g) * (1 - Math.exp(-dt * 0.5)); });
      reeds.forEach(function (r) { r.g += ((r.pr < c.marsh && ground(r.x) < surf() + 26 ? 1 : 0) - r.g) * e * 0.5; });
      weeds.forEach(function (w) { var gy = ground(w.x); w.g += ((w.pr < clamp(v.invasive - 0.1, 0, 1) * (v.drained ? 1.5 : 0.7) * (1 - 0.6 * v.riparian) && gy < surf() - 10 ? 1 : 0) - w.g) * e * 0.5; });
      clouds.forEach(function (cl) { cl.x += cl.v * dt; if (cl.x > W + 160) cl.x = -160; });
      if (Math.random() < dt * 0.5) syncFish(false);

      var wr = wetRange(), sy = surf();
      fish = fish.filter(function (f) { return !(f.gone); });
      fish.forEach(function (f) {
        if (!wr) { f.gone = true; return; }
        var K = KINDS[f.k];
        if (f.dead) { f.dead = Math.min(1, f.dead + dt * 0.5); f.y += (sy + 6 - f.y) * dt * 0.8; f.x += c.flow * 26 * dt; f.al -= dt * 0.11; if (f.al <= 0 || f.x > wr[1] + 60) f.gone = true; return; }
        f.al = Math.min(1, f.al + dt * 1.5); f.flee = Math.max(0, f.flee - dt); f.ph += dt * (5 + f.sp * 0.12) * (1 + f.flee * 2);
        var sp = f.sp * (1 + f.flee * 2.4) * (f.k === 'salmon' ? 0.7 + 0.5 * c.flow : 1);
        f.x += f.dir * sp * dt;
        if (f.k === 'salmon' || f.k === 'lamprey' || f.out) {
          if (f.out && f.dir > 0 ? f.x > wr[1] + 30 : f.x < wr[0] - 30) { if (f.out) f.gone = true; else { f.x = wr[1] + 20; f.d = Math.random(); f.al = 0; } }
        } else if (f.x < wr[0]) { f.x = wr[0]; f.dir = 1; } else if (f.x > wr[1]) { f.x = wr[1]; f.dir = -1; }
        else if (Math.random() < dt * 0.12) f.dir = -f.dir;
        var top = sy + 16, bot = ground(clamp(f.x, 0, W)) - 10, band = f.k === 'sucker' || f.k === 'lamprey' ? 0.86 + 0.12 * f.d : 0.08 + 0.8 * f.d;
        var ty = lerp(top, Math.max(top + 4, bot), band) + Math.sin(f.ph * 0.25 + f.d * 9) * 5;
        f.y = f.y ? f.y + (ty - f.y) * Math.min(1, dt * 2) : ty;
        if (!f.dead && v.insects > 0.3 && Math.random() < dt * 0.012 && f.k !== 'sucker') rings.push({ x: f.x, y: sy, r: 2, life: 1 });
      });

      // salmon leaping
      nextJump -= dt;
      if (!jump && nextJump < 0) {
        nextJump = rr(4, 11);
        var sal = fish.filter(function (f) { return f.k === 'salmon' && !f.dead; });
        if (sal.length >= 2 && !v.slack && wr) { var jf = sal[(Math.random() * sal.length) | 0]; jump = { x: jf.x, t: 0, s: jf.s }; splash(jf.x, sy, 8); }
      }
      if (jump) { jump.t += dt * 1.5; if (jump.t >= 1) { splash(jump.x - 70, sy, 10); rings.push({ x: jump.x - 70, y: sy, r: 4, life: 1 }); jump = null; } }

      // drifting things
      var wantMats = v.slack && c.A > 0.25 ? Math.round(c.A * 26) : 0;
      while (mats.length < wantMats && wr) mats.push({ x: rr(wr[0] - 60, wr[1] + 60), r: rr(14, 46), ph: rr(0, TAU), al: 0 });
      mats.forEach(function (m, i) { m.x += (3 + c.flow * 20) * dt; m.al += ((i < wantMats ? 1 : 0) - m.al) * e; if (wr && m.x > wr[1] + 70) m.x = wr[0] - 60; });
      mats = mats.filter(function (m, i) { return i < wantMats || m.al > 0.03; });
      var wantMotes = Math.round(clamp(c.pulse * 1.4 + c.turb * 0.5, 0, 1) * 90) + (v.slack ? 0 : 14);
      while (motes.length < wantMotes && wr) motes.push({ x: rr(wr[0] - 40, wr[1] + 40), d: Math.random(), sp: rr(0.6, 1.4) });
      if (motes.length > wantMotes) motes.length = wantMotes;
      motes.forEach(function (m) { m.x += (10 + c.flow * 90) * m.sp * dt; if (wr && m.x > wr[1] + 50) { m.x = wr[0] - 40; m.d = Math.random(); } });
      rings.forEach(function (r) { r.r += dt * 26; r.life -= dt * 0.9; }); rings = rings.filter(function (r) { return r.life > 0; });
      splashes.forEach(function (p) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 240 * dt * (p.col ? 0.2 : 1); p.life -= dt; }); splashes = splashes.filter(function (p) { return p.life > 0; });
      if (snowK > 0.6 && flakes.length < 70) flakes.push({ x: rr(0, W), y: -5, v: rr(22, 50), ph: rr(0, TAU) });
      flakes.forEach(function (fl) { fl.y += fl.v * dt; fl.x += Math.sin(t + fl.ph) * 12 * dt; }); flakes = flakes.filter(function (fl) { return fl.y < ground(clamp(fl.x, 0, W)) && fl.y < surf() && snowK > 0.3; });

      // osprey: circles, then dives for a fish
      var prey = fish.filter(function (f) { return !f.dead && (f.k === 'salmon' || f.k === 'trout' || f.k === 'perch'); });
      var ospWanted = v.wild > 0.32 && prey.length >= 2;
      if (osprey.mode === 'off') { if (ospWanted) { osprey.mode = 'enter'; osprey.x = -60; osprey.y = yo * 0.3 + 70; osprey.t = rr(6, 14); } }
      else if (osprey.mode === 'enter') { osprey.x += 120 * dt; if (osprey.x > 380) { osprey.mode = 'circle'; osprey.a = Math.PI; osprey.cx = osprey.x + 150; } }
      else if (osprey.mode === 'circle') {
        osprey.a += dt * 0.55; osprey.x = osprey.cx + Math.cos(osprey.a) * 150; osprey.y = yo * 0.3 + 76 + Math.sin(osprey.a) * 26; osprey.face = -Math.sin(osprey.a) > 0 ? 1 : -1;
        osprey.t -= dt;
        if (!ospWanted) osprey.mode = 'leave';
        else if (osprey.t < 0 && prey.length) { var pf = prey[(Math.random() * prey.length) | 0]; osprey.mode = 'dive'; osprey.tx = pf.x; osprey.ty = sy; osprey.target = pf; osprey.sx = osprey.x; osprey.syy = osprey.y; osprey.p = 0; }
      } else if (osprey.mode === 'dive') {
        osprey.p += dt * 1.2; var p = clamp(osprey.p, 0, 1);
        osprey.x = lerp(osprey.sx, osprey.tx, p); osprey.y = lerp(osprey.syy, osprey.ty, p * p); osprey.face = osprey.tx > osprey.sx ? 1 : -1;
        if (p >= 1) { splash(osprey.x, sy, 14); rings.push({ x: osprey.x, y: sy, r: 5, life: 1 }); osprey.mode = 'rise'; osprey.fishHeld = Math.random() < 0.7; if (osprey.fishHeld && osprey.target) osprey.target.gone = true; osprey.p = 0; }
      } else if (osprey.mode === 'rise') {
        osprey.p += dt * 0.5; osprey.x += osprey.face * 90 * dt; osprey.y -= 70 * dt;
        if (osprey.y < yo * 0.3 + 60) { if (osprey.fishHeld) osprey.mode = 'leave'; else { osprey.mode = 'circle'; osprey.cx = clamp(osprey.x, 250, 750); osprey.a = osprey.face > 0 ? Math.PI : 0; osprey.t = rr(8, 16); } }
      } else if (osprey.mode === 'leave') { osprey.x += (osprey.face || 1) * 130 * dt; osprey.y -= 12 * dt; if (osprey.x < -80 || osprey.x > W + 80) { osprey.mode = 'off'; osprey.fishHeld = false; } }

      // small birds crossing
      nextFlock -= dt;
      if (nextFlock < 0 && (v.riparian > 0.35 || v.insects > 0.35)) {
        nextFlock = rr(7, 18) / (0.5 + v.insects); var n = 2 + ((Math.random() * (2 + v.insects * 7)) | 0), dir = Math.random() < 0.5 ? 1 : -1, by = yo * 0.5 + rr(70, 190);
        for (i = 0; i < n; i++) flock.push({ x: dir > 0 ? -20 - i * rr(14, 30) : W + 20 + i * rr(14, 30), y: by + rr(-22, 22), dir: dir, v: rr(110, 150), ph: rr(0, TAU) });
      }
      flock.forEach(function (b) { b.x += b.dir * b.v * dt; b.y += Math.sin(t * 2 + b.ph) * 10 * dt; b.ph += dt * 14; });
      flock = flock.filter(function (b) { return b.x > -80 && b.x < W + 80; });

      // beaver and heron
      var wet = v.lake ? (v.marsh || 0) : (v.flood || 0), bw = v.riparian > 0.55 && wet > 0.4 && !v.res ? 1 : 0;
      beaver.on += (bw - beaver.on) * e * 0.4;
      if (wr) { beaver.x += beaver.dir * 22 * dt; if (beaver.x > wr[1] - 10) beaver.dir = -1; if (beaver.x < wr[0] + 10) beaver.dir = 1; }
      heron += ((prey.length >= 3 && !v.res && v.riparian > 0.3 ? 1 : 0) - heron) * e * 0.4;
    }
    function splash(x, y, n) { for (var i = 0; i < n; i++) splashes.push({ x: x, y: y, vx: rr(-60, 60), vy: rr(-150, -50), life: rr(0.3, 0.7), r: rr(1.5, 3) }); }

    /* ----- draw ----- */
    function poly(pts, close) { ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); if (close) ctx.closePath(); }
    function drawFish(f, x, y, rot) {
      var K = KINDS[f.k], L = K.len * f.s, h = L * (f.k === 'lamprey' ? 0.07 : f.k === 'perch' ? 0.2 : 0.15), wag = Math.sin(f.ph) * (f.k === 'lamprey' ? 0.5 : 0.32);
      ctx.save(); ctx.translate(x, y); ctx.scale(f.dir, f.dead ? -1 : 1); if (rot) ctx.rotate(rot);
      ctx.globalAlpha = clamp(f.al, 0, 1) * (f.dead ? 0.75 : 1);
      var col = f.dead ? mix(K.col, [214, 208, 196], f.dead) : K.col, dark = mix(col, [30, 40, 40], 0.35);
      if (f.k === 'lamprey') {
        ctx.strokeStyle = rgb(col); ctx.lineWidth = h * 2.4; ctx.lineCap = 'round'; ctx.beginPath();
        for (var s = 0; s <= 8; s++) { var px = L / 2 - s * L / 8, py = Math.sin(f.ph + s * 0.9) * 3.2 * (s / 8); if (s) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
        ctx.stroke(); ctx.restore(); return;
      }
      ctx.fillStyle = rgb(dark);
      ctx.save(); ctx.translate(-L * 0.42, 0); ctx.rotate(wag); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-L * 0.24, -h * 1.25); ctx.lineTo(-L * 0.17, 0); ctx.lineTo(-L * 0.24, h * 1.25); ctx.closePath(); ctx.fill(); ctx.restore();
      ctx.beginPath(); ctx.moveTo(-L * 0.05, -h * 0.8); ctx.lineTo(L * 0.1, -h * 1.7); ctx.lineTo(L * 0.2, -h * 0.7); ctx.fill();
      ctx.fillStyle = rgb(col); ctx.beginPath(); ctx.ellipse(0, 0, L / 2, h, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgb(dark, 0.45); ctx.beginPath(); ctx.ellipse(0, -h * 0.45, L * 0.44, h * 0.5, 0, Math.PI, TAU); ctx.fill();
      if (f.k === 'salmon') { ctx.fillStyle = 'rgba(96,128,100,.9)'; ctx.beginPath(); ctx.ellipse(L * 0.36, 0, L * 0.15, h * 0.86, 0, 0, TAU); ctx.fill(); }
      if (f.k === 'trout') { ctx.strokeStyle = 'rgba(226,128,138,.9)'; ctx.lineWidth = h * 0.5; ctx.beginPath(); ctx.moveTo(-L * 0.36, 0); ctx.lineTo(L * 0.3, 0); ctx.stroke(); }
      if (f.k === 'perch') { ctx.strokeStyle = 'rgba(60,50,14,.8)'; ctx.lineWidth = 2; for (var b = -2; b <= 2; b++) { ctx.beginPath(); ctx.moveTo(b * L * 0.13, -h * 0.8); ctx.lineTo(b * L * 0.13, h * 0.6); ctx.stroke(); } }
      ctx.fillStyle = '#16201e'; ctx.beginPath(); ctx.arc(L * 0.36, -h * 0.2, Math.max(1.2, L * 0.03), 0, TAU); ctx.fill();
      ctx.restore();
    }
    function drawTree(tr, gy) {
      var g = tr.g; if (g < 0.03) return;
      var h = (tr.con ? 96 : 74) * tr.s * (0.25 + 0.75 * g), sway = Math.sin(t * 1.1 + tr.ph) * 2.2 * g;
      ctx.strokeStyle = '#5e4630'; ctx.lineWidth = 2 + 3 * g; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tr.x, gy + 2); ctx.lineTo(tr.x + sway * 0.4, gy - h * 0.55); ctx.stroke();
      if (tr.con) {
        var cc = mix([50, 96, 70], [226, 232, 232], snowK * 0.45);
        ctx.fillStyle = rgb(cc);
        for (var k = 0; k < 3; k++) { var yy = gy - h * (0.28 + k * 0.24), wd = h * (0.3 - k * 0.07); ctx.beginPath(); ctx.moveTo(tr.x - wd, yy); ctx.lineTo(tr.x + sway * (0.5 + k * 0.3), yy - h * 0.36); ctx.lineTo(tr.x + wd, yy); ctx.closePath(); ctx.fill(); }
      } else {
        var lc = mix(leafC, [60, 120, 70], rnd(tr.ph) * 0.25);
        if (bareK > 0.05) { ctx.lineWidth = 1.4; for (var q = -2; q <= 2; q++) { ctx.beginPath(); ctx.moveTo(tr.x + sway * 0.4, gy - h * 0.5); ctx.lineTo(tr.x + q * h * 0.14 + sway, gy - h * (0.92 - Math.abs(q) * 0.08)); ctx.stroke(); } }
        ctx.fillStyle = rgb(lc, 1 - bareK * 0.9);
        ctx.beginPath(); ctx.ellipse(tr.x + sway, gy - h * 0.72, h * 0.3, h * 0.34, 0, 0, TAU); ctx.ellipse(tr.x - h * 0.17 + sway * 0.7, gy - h * 0.58, h * 0.2, h * 0.22, 0, 0, TAU); ctx.ellipse(tr.x + h * 0.18 + sway * 0.7, gy - h * 0.6, h * 0.2, h * 0.22, 0, 0, TAU); ctx.fill();
      }
    }
    function drawBird(x, y, s, flap, col) {
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.4, s * 0.22); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      var up = Math.sin(flap) * s * 0.55;
      ctx.beginPath(); ctx.moveTo(x - s, y - up); ctx.quadraticCurveTo(x - s * 0.45, y - s * 0.3 - up * 0.3, x, y); ctx.quadraticCurveTo(x + s * 0.45, y - s * 0.3 - up * 0.3, x + s, y - up); ctx.stroke();
    }

    function draw() {
      var i, x, sy = surf();
      var sc = cw / viewW * dpr, sh = shake(); ctx.setTransform(sc, 0, 0, sc, (-camX + sh[0]) * sc, sh[1] * sc);
      if (sh[0] || sh[1]) { ctx.fillStyle = rgb(skyC[0]); ctx.fillRect(-60, -60, W + 120, H + 120); }
      var g = ctx.createLinearGradient(0, 0, 0, yo + 300); g.addColorStop(0, rgb(skyC[0])); g.addColorStop(1, rgb(skyC[1]));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,238,170,' + (0.9 - snowK * 0.4) + ')'; ctx.beginPath(); ctx.arc(830, yo * 0.35 + 62, 30, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      clouds.forEach(function (cl) { ctx.beginPath(); ctx.ellipse(cl.x, cl.y + yo * 0.3, 60 * cl.s, 16 * cl.s, 0, 0, TAU); ctx.ellipse(cl.x + 34 * cl.s, cl.y + yo * 0.3 - 9 * cl.s, 38 * cl.s, 15 * cl.s, 0, 0, TAU); ctx.ellipse(cl.x - 36 * cl.s, cl.y + yo * 0.3 - 5 * cl.s, 32 * cl.s, 12 * cl.s, 0, 0, TAU); ctx.fill(); });
      // far mountains and near hills
      var far = [[0, 150], [90, 96], [170, 128], [270, 70], [370, 124], [470, 88], [570, 132], [690, 78], [800, 122], [900, 92], [1000, 130], [1000, 260], [0, 260]].map(function (p) { return [p[0], p[1] + yo * 0.75]; });
      ctx.fillStyle = rgb(mix(hillC, skyC[1], 0.45)); poly(far, true); ctx.fill();
      if (snowK > 0.05) { ctx.fillStyle = 'rgba(255,255,255,' + snowK * 0.85 + ')'; [[270, 70], [470, 88], [690, 78], [90, 96], [900, 92]].forEach(function (p) { var py = p[1] + yo * 0.75; ctx.beginPath(); ctx.moveTo(p[0], py); ctx.lineTo(p[0] - 34, py + 28); ctx.lineTo(p[0] - 12, py + 20); ctx.lineTo(p[0] + 4, py + 30); ctx.lineTo(p[0] + 20, py + 19); ctx.lineTo(p[0] + 36, py + 28); ctx.closePath(); ctx.fill(); }); }
      var near = [[0, 172], [150, 132], [300, 168], [470, 140], [640, 170], [820, 134], [1000, 160], [1000, 300], [0, 300]].map(function (p) { return [p[0], p[1] + yo * 0.9]; });
      ctx.fillStyle = rgb(hillC); poly(near, true); ctx.fill();

      // water: fill behind the land, which is drawn over it
      var wl = c.dam > 0.5 ? DAM_X + 20 : W, deepC = mix(waterC, [20, 46, 60], 0.45);
      g = ctx.createLinearGradient(0, sy, 0, yo + 400); g.addColorStop(0, rgb(mix(waterC, [255, 255, 255], 0.12))); g.addColorStop(1, rgb(deepC));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, H);
      for (x = 0; x <= wl; x += 12) ctx.lineTo(x, sy + wave(x)); ctx.lineTo(wl, H); ctx.closePath(); ctx.fill();
      if (c.dam > 0.5) { ctx.fillStyle = rgb(waterC); ctx.fillRect(wl, yo + 322, W - wl, H); }
      // light and current in the water
      ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 1.2;
      motes.forEach(function (m, k) { var gy = ground(clamp(m.x, 0, W)), my = lerp(sy + 8, Math.max(sy + 10, gy - 6), m.d); if (k < 14 && !v.slack) { ctx.beginPath(); ctx.moveTo(m.x, my); ctx.lineTo(m.x + 16 + c.flow * 22, my); ctx.stroke(); } else { ctx.fillStyle = 'rgba(96,66,34,' + (0.35 + 0.4 * clamp(c.pulse, 0, 1)) + ')'; ctx.beginPath(); ctx.arc(m.x, my, 1.6 + m.sp, 0, TAU); ctx.fill(); } });
      // stored mud on a reservoir floor
      if (c.dam > 0.3 && !v.lake) { ctx.fillStyle = 'rgba(96,74,48,' + 0.9 * c.dam + ')'; ctx.beginPath(); ctx.moveTo(330, yo + 394); ctx.quadraticCurveTo(600, yo + 330, DAM_X, yo + 372); ctx.lineTo(DAM_X, yo + 400); ctx.lineTo(330, yo + 400); ctx.closePath(); ctx.fill(); }
      // fish
      fish.forEach(function (f) { if (f.y) drawFish(f, f.x, f.y, 0); });

      // land
      var P = [], step = 10; for (x = 0; x <= W; x += step) P.push([x, ground(x)]);
      ctx.fillStyle = rgb(mix([140, 122, 94], [120, 112, 100], snowK * 0.4)); poly(P.concat([[W, H], [0, H]]), true); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.08)'; poly(P.map(function (p) { return [p[0], p[1] + 26]; }).concat([[W, H], [0, H]]), true); ctx.fill();
      ctx.lineCap = 'round'; ctx.lineWidth = 15;
      for (i = 1; i < P.length; i++) {
        var a = P[i - 1], b = P[i], my2 = (a[1] + b[1]) / 2, under = my2 > sy + 4;
        var green = mix([176, 162, 124], grassC, clamp(0.25 + c.riparian * 0.9, 0, 1)), col;
        if (under) col = mix([112, 100, 78], waterC, 0.35);
        else if (c.mud > 0.3 && my2 > yo + RES_LEVEL + 6) col = mix([150, 126, 92], green, clamp(c.riparian * 1.15 - 0.1, 0, 1));
        else col = green;
        if (!under && snowK > 0.3) col = mix(col, [236, 240, 240], (snowK - 0.3) * 0.9);
        ctx.strokeStyle = rgb(col); ctx.beginPath(); ctx.moveTo(a[0], a[1] + 5); ctx.lineTo(b[0], b[1] + 5); ctx.stroke();
      }
      // side channel pond on a reconnected floodplain
      if (!v.lake && c.flood > 0.36 && c.dam < 0.5) { var fa = clamp((c.flood - 0.36) / 0.3, 0, 1); ctx.fillStyle = rgb(mix(waterC, [255, 255, 255], 0.1), fa); ctx.beginPath(); ctx.ellipse(805, yo + 276, 40, 9 + 9 * fa, 0, 0, TAU); ctx.fill(); }
      // the dam
      if (c.dam > 0.02) {
        ctx.save(); if (v.lake) ctx.translate(0, 62);
        ctx.globalAlpha = clamp(c.dam * 1.3, 0, 1);
        ctx.fillStyle = '#9b9d9f'; poly([[DAM_X - 4, yo + 160], [DAM_X + 22, yo + 160], [DAM_X + 62, yo + 400], [DAM_X - 30, yo + 400]], true); ctx.fill();
        ctx.fillStyle = '#7d7f82'; poly([[DAM_X + 22, yo + 160], [DAM_X + 62, yo + 400], [DAM_X + 44, yo + 400], [DAM_X + 12, yo + 160]], true); ctx.fill();
        ctx.fillStyle = '#86888b'; ctx.fillRect(DAM_X - 8, yo + 152, 34, 10);
        ctx.fillStyle = rgb(mix([140, 122, 94], [120, 112, 100], snowK * 0.4)); poly([[DAM_X + 40, yo + 262], [W, yo + 200], [W, H], [DAM_X + 40, H]], true); ctx.fill();
        ctx.globalAlpha = 1; ctx.restore();
      }
      if (blast && blast.small ? blast.t < 1.1 : v.dam2) { // the low dam just downstream
        ctx.fillStyle = '#8f9193'; poly([[LOW_X - 6, yo + 178], [LOW_X + 10, yo + 178], [LOW_X + 26, yo + 252], [LOW_X - 14, yo + 252]], true); ctx.fill(); ctx.fillStyle = '#7a7c7f'; ctx.fillRect(LOW_X - 9, yo + 172, 22, 7);
      }
      // plants
      weeds.forEach(function (w) { if (w.g < 0.05) return; var gy = ground(w.x); ctx.strokeStyle = 'rgba(190,160,36,' + w.g + ')'; ctx.lineWidth = 2; ctx.beginPath(); for (var k = -2; k <= 2; k++) { ctx.moveTo(w.x, gy + 3); ctx.lineTo(w.x + k * 5 + Math.sin(t + w.x) * 1.2, gy - 16 * w.g + Math.abs(k) * 3); } ctx.stroke(); ctx.fillStyle = 'rgba(226,196,60,' + w.g + ')'; ctx.beginPath(); ctx.arc(w.x, gy - 17 * w.g, 2.6, 0, TAU); ctx.fill(); });
      trees.slice().sort(function (a, b) { return ground(a.x) - ground(b.x); }).forEach(function (tr) { drawTree(tr, ground(tr.x)); });
      reeds.forEach(function (r) { if (r.g < 0.05) return; var gy = Math.min(ground(r.x), sy + 6), sw = Math.sin(t * 1.4 + r.ph) * 4; ctx.strokeStyle = rgb(mix([96, 146, 70], [176, 160, 96], bareK), r.g); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(r.x, gy); ctx.quadraticCurveTo(r.x, gy - r.h * 0.6, r.x + sw, gy - r.h * r.g); ctx.stroke(); ctx.fillStyle = 'rgba(104,72,42,' + r.g + ')'; ctx.beginPath(); ctx.ellipse(r.x + sw, gy - r.h * r.g - 2, 2.6, 7, 0, 0, TAU); ctx.fill(); });
      // surface: shine, algae, rings
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.6; ctx.beginPath(); var started = false;
      for (x = 0; x <= wl; x += 8) { if (ground(x) > sy + 3) { if (started) ctx.lineTo(x, sy + wave(x)); else { ctx.moveTo(x, sy + wave(x)); started = true; } } else started = false; }
      ctx.stroke();
      mats.forEach(function (m) { if (ground(clamp(m.x, 0, W)) < sy + 4 || m.x > wl - 6) return; ctx.fillStyle = 'rgba(120,170,44,' + 0.75 * m.al * clamp(c.A * 1.3, 0, 1) + ')'; ctx.beginPath(); ctx.ellipse(m.x, sy + wave(m.x) + 2, m.r, 4.5 + Math.sin(t + m.ph) * 1, 0, 0, TAU); ctx.fill(); });
      rings.forEach(function (r) { ctx.strokeStyle = 'rgba(255,255,255,' + r.life * 0.7 + ')'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(r.x, r.y + 1, r.r, r.r * 0.28, 0, 0, TAU); ctx.stroke(); });
      if (jump) { var jt = jump.t, jx = jump.x - 70 * jt, jy = sy - Math.sin(jt * Math.PI) * 58; drawFish({ k: 'salmon', s: jump.s, dir: -1, ph: t * 20, al: 1, dead: 0 }, jx, jy, (jt - 0.5) * -1.5); }
      splashes.forEach(function (p) { ctx.fillStyle = p.col ? rgb(p.col, clamp(p.life, 0, 1)) : 'rgba(255,255,255,' + clamp(p.life * 2, 0, 1) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); });
      // beaver, with lodge
      if (beaver.on > 0.05 && wetRange()) {
        ctx.globalAlpha = beaver.on; var wrr = wetRange(), lx = wrr[0] - 22;
        ctx.fillStyle = '#6e5238'; ctx.beginPath(); ctx.moveTo(lx - 30, sy + 4); ctx.quadraticCurveTo(lx, sy - 36, lx + 30, sy + 4); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#4a3624'; ctx.lineWidth = 1.6; for (i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(lx - 22 + i * 8, sy - 2 - rnd(i) * 8); ctx.lineTo(lx - 10 + i * 8, sy - 12 - rnd(i + 4) * 14); ctx.stroke(); }
        var bx = beaver.x, by = sy + wave(bx);
        ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - beaver.dir * 44, by - 3); ctx.moveTo(bx, by); ctx.lineTo(bx - beaver.dir * 44, by + 4); ctx.stroke();
        ctx.fillStyle = '#5a422c'; ctx.beginPath(); ctx.ellipse(bx, by - 1, 12, 5, 0, 0, TAU); ctx.ellipse(bx + beaver.dir * 11, by - 3, 6, 4.4, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
      // heron at the water's edge
      if (heron > 0.05 && wetRange()) {
        var hx = wetRange()[1] + 26, hy = Math.min(ground(hx), sy + 4), nb = Math.sin(t * 0.5) * 3;
        ctx.globalAlpha = heron; ctx.strokeStyle = '#6f7f8a'; ctx.lineCap = 'round';
        ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(hx - 2, hy); ctx.lineTo(hx - 2, hy - 30); ctx.moveTo(hx + 4, hy); ctx.lineTo(hx + 3, hy - 30); ctx.stroke();
        ctx.fillStyle = '#7f909c'; ctx.beginPath(); ctx.ellipse(hx + 2, hy - 38, 15, 9, -0.3, 0, TAU); ctx.fill();
        ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(hx - 8, hy - 42); ctx.quadraticCurveTo(hx - 18, hy - 56, hx - 12 + nb, hy - 68); ctx.stroke();
        ctx.fillStyle = '#7f909c'; ctx.beginPath(); ctx.arc(hx - 12 + nb, hy - 70, 4.4, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#d2a040'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(hx - 15 + nb, hy - 70); ctx.lineTo(hx - 30 + nb, hy - 66); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // insects over the water
      var nb2 = Math.round(c.insects * 26), wr2 = wetRange();
      if (wr2) for (i = 0; i < nb2; i++) { var bg = bugs[i], bx2 = lerp(wr2[0] - 30, wr2[1] + 30, bg.pr) + Math.sin(t * 1.3 + bg.ph) * 22, by2 = sy - 14 - 34 * rnd(i + 2) + Math.sin(t * 5 + bg.ph * 3) * 7; ctx.fillStyle = 'rgba(60,56,40,.75)'; ctx.beginPath(); ctx.arc(bx2, by2, 1.5, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(bx2 - 3, by2 - 2.5); ctx.lineTo(bx2 + 3, by2 - 2.5); ctx.stroke(); }
      // birds
      flock.forEach(function (b) { drawBird(b.x, b.y, 7, b.ph, 'rgba(40,44,48,.85)'); });
      if (osprey.mode !== 'off') {
        var diving = osprey.mode === 'dive';
        drawBird(osprey.x, osprey.y, diving ? 15 : 22, diving ? 1.2 : t * (osprey.mode === 'circle' ? 3 : 8), '#3c3a36');
        ctx.fillStyle = '#f1ede4'; ctx.beginPath(); ctx.ellipse(osprey.x, osprey.y + 2, 7, 4, 0, 0, TAU); ctx.fill();
        if (osprey.fishHeld && (osprey.mode === 'rise' || osprey.mode === 'leave')) drawFish({ k: 'trout', s: 0.8, dir: osprey.face || 1, ph: t * 14, al: 1, dead: 0 }, osprey.x, osprey.y + 11, 0);
      }
      drawBlast();
      ctx.fillStyle = 'rgba(255,255,255,.85)'; flakes.forEach(function (fl) { ctx.beginPath(); ctx.arc(fl.x, fl.y, 1.8, 0, TAU); ctx.fill(); });
    }

    function resize() {
      var r = canvas.getBoundingClientRect(); if (!r.width) return;
      dpr = Math.min(2, window.devicePixelRatio || 1); cw = r.width; ch = r.height;
      canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
      // wide screens show the whole valley; tall ones crop the sides and keep the river large
      var asp = cw / ch; H = Math.max(H0 * 0.84, W / asp); viewW = W;
      if (H > 620) { H = 620; viewW = Math.max(600, H * asp); H = viewW / asp; }
      yo = H - H0; camX = camTarget();
    }
    function camTarget() { return clamp((v && (v.res || v.lakeDam || (blast && blast.t < 6)) ? 640 : 480) - viewW / 2, 0, W - viewW); }
    function frame(now) {
      if (!running) return;
      var dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
      if (v && cw && !document.body.classList.contains('covered')) { if (still) { for (; settle > 0; settle--) update(0.05); update(0); } else update(dt); draw(); }
      requestAnimationFrame(frame);
    }
    window.addEventListener('resize', resize);
    resize(); requestAnimationFrame(frame);
    return { blastAge: function () { return blast ? blast.t : null; }, clear: function () { blast = null; chunks = []; flames = []; smoke = []; seen = ''; }, setStill: function (on) { still = !!on; if (still) blast = null; }, set: set, event: event, poke: poke, resize: resize, stop: function () { running = false; }, _debug: function () { return { fish: fish.length, trees: trees.filter(function (x) { return x.g > 0.5; }).length, osprey: osprey.mode, t: t, blast: blast ? blast.t : null, chunks: chunks.length }; } };
  }
  window.SimRiverScene = { create: create };
})();
