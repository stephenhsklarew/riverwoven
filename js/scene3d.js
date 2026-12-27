/* simRiver 3D river view. A block of valley with the river running through
   it, drawn with three.js so it can be spun round and seen from above.
   Takes the same plain "view" object as scene.js and knows nothing about
   the rules. Units: x across the valley (-50..50), z along the river
   (-35 upstream .. 35 downstream), y up. */
(function () {
  'use strict';
  var T = window.THREE, TAU = Math.PI * 2;
  var VALLEY = [[0, 150], [130, 168], [225, 248], [300, 330], [365, 392], [555, 392], [620, 330], [680, 262], [705, 256], [750, 254], [775, 254], [835, 254], [860, 250], [890, 248], [1000, 185]];
  var LAKE = [[0, 205], [90, 225], [220, 300], [420, 345], [600, 345], [780, 300], [910, 225], [1000, 205]];
  var RES = 11, LAKE_L = 5.5, ZD = 16, HX = 50, HZ = 35, BASE = -15;
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function mix(a, b, t) { t = clamp(t, 0, 1); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function rnd(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function rr(a, b) { return a + Math.random() * (b - a); }
  function col(c) { return new T.Color(c[0] / 255, c[1] / 255, c[2] / 255); }
  var SEASON = [
    { sky: [205, 216, 224], grass: [156, 164, 146], leaf: [150, 140, 120], bare: 0.85, snow: 1 },
    { sky: [170, 208, 234], grass: [124, 172, 92], leaf: [128, 186, 96], bare: 0, snow: 0.3 },
    { sky: [138, 194, 232], grass: [110, 152, 84], leaf: [84, 142, 78], bare: 0, snow: 0 },
    { sky: [196, 204, 214], grass: [150, 150, 88], leaf: [212, 142, 52], bare: 0.2, snow: 0 }
  ];
  var KINDS = {
    salmon: { len: 4.4, sp: [3.5, 6], col: [200, 88, 68], n: 11 },
    trout: { len: 2.6, sp: [2, 4.5], col: [128, 146, 96], n: 7 },
    sucker: { len: 3.1, sp: [0.8, 1.8], col: [112, 94, 74], n: 6 },
    lamprey: { len: 3.6, sp: [1.4, 2.4], col: [86, 80, 92], n: 3 },
    perch: { len: 2.0, sp: [1, 2.6], col: [214, 182, 52], n: 9 }
  };

  function create(canvas) {
    var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true });
    var scene = new T.Scene(), cam = new T.PerspectiveCamera(34, 1.6, 1, 900);
    var v = null, c = null, key = null, t = 0, last = 0, running = true, cw = 0, ch = 0;
    var sky = [138, 194, 232], grassC = [110, 152, 84], leafC = [84, 142, 78], bareK = 0, snowK = 0, waterC = [70, 140, 180];
    var NUM = ['level', 'down', 'A', 'turb', 'pulse', 'riparian', 'flood', 'marsh', 'invasive', 'insects', 'dam', 'mud', 'flow'];

    scene.add(new T.HemisphereLight(0xffffff, 0x8a7a60, 0.78));
    var sun = new T.DirectionalLight(0xfff2d8, 0.75); sun.position.set(40, 80, 30); scene.add(sun);
    var flashLight = new T.PointLight(0xffb060, 0, 260); flashLight.position.set(0, 14, ZD); scene.add(flashLight);

    /* ----- camera: drag to spin, buttons for set views ----- */
    var cs = { th: 0.62, ph: 0.5, tth: 0.62, tph: 0.5, zoom: 1 }, drag = null, wasDrag = false, userMoved = false;
    function base() { return v && v.res ? Math.PI : 0; } // look at a reservoir from its upstream end, so the dam does not hide it
    function camera(name) {
      var b = base();
      if (name === 'side') { cs.tth = b; cs.tph = 0.07; }
      else if (name === 'above') { cs.tth = b; cs.tph = 1.52; }
      else { cs.tth = b + 0.62; cs.tph = 0.5; }
      while (cs.tth - cs.th > Math.PI) cs.tth -= TAU; while (cs.th - cs.tth > Math.PI) cs.tth += TAU;
    }
    canvas.style.touchAction = 'pan-y';
    canvas.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, th: cs.tth, ph: cs.tph, moved: 0 }; wasDrag = false; try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
      if (drag.moved > 6) { wasDrag = true; userMoved = true; cs.tth = drag.th - dx * 0.008; cs.tph = clamp(drag.ph + dy * 0.006, 0.04, 1.53); cs.th = cs.tth; cs.ph = cs.tph; }
    });
    function end() { drag = null; }
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', function (e) { if (!e.ctrlKey && !e.shiftKey) return; e.preventDefault(); cs.zoom = clamp(cs.zoom * (e.deltaY > 0 ? 1.08 : 0.92), 0.45, 1.5); }, { passive: false });

    /* ----- ground ----- */
    function profile(xp) {
      var p = v.lake ? LAKE : VALLEY, y = p[p.length - 1][1];
      for (var i = 1; i < p.length; i++) if (xp <= p[i][0]) { var a = p[i - 1], b = p[i]; y = lerp(a[1], b[1], (xp - a[0]) / (b[0] - a[0] || 1)); break; }
      if (!v.lake && c.flood > 0.3 && xp > 755 && xp < 855) y += Math.sin((xp - 755) / 100 * Math.PI) * 44 * clamp((c.flood - 0.3) / 0.5, 0, 1);
      return y;
    }
    function meander(z) { return v.lake ? 0 : 6 * Math.sin(z * 0.075 + v.seedN); }
    function ground(x, z) {
      var y = (300 - profile(clamp(500 + (x - meander(z)) * 10, 0, 1000))) / 10;
      return y + clamp((y - 1) / 6, 0, 1) * (Math.sin(x * 0.31 + z * 0.2 + v.seedN) * Math.sin(z * 0.17 + x * 0.05) * 1.3);
    }
    function levelAt(z) { return z < ZD ? c.level : c.down; }
    function riverLevel() { return -0.2 - (1 - clamp(v.flowRel, 0, 1)) * 4; }
    function targets() {
      var rl = riverLevel();
      return { level: v.lake ? LAKE_L : v.res ? RES : rl, down: v.lake ? LAKE_L : rl, A: v.A, turb: v.turb, pulse: v.pulse, riparian: v.riparian, flood: v.flood || 0, marsh: v.marsh || 0,
        invasive: v.invasive, insects: v.insects, dam: v.res ? 1 : 0, mud: v.drained ? 1 : 0, flow: v.slack ? 0.05 : 0.4 + 0.6 * clamp(v.flowRel, 0, 1) };
    }
    function wet(level) { // wet span of the channel, before the meander shifts it
      var a = null, b = null;
      for (var x = -HX; x <= HX; x += 0.5) { var y = (300 - profile(500 + x * 10)) / 10; if (y < level - 1.6) { if (a === null) a = x; b = x; } }
      return a === null ? null : [a + 0.8, b - 0.8];
    }
    var wetUp = null, wetDown = null;

    var NX = 100, NZ = 35, tgeo = new T.BufferGeometry(), tpos = new Float32Array((NX + 1) * (NZ + 1) * 3), tcol = new Float32Array((NX + 1) * (NZ + 1) * 3);
    (function () {
      var idx = [], i, j;
      for (j = 0; j < NZ; j++) for (i = 0; i < NX; i++) { var a = j * (NX + 1) + i, b = a + 1, d = a + NX + 1, e = d + 1; idx.push(a, d, b, b, d, e); }
      tgeo.setIndex(idx); tgeo.setAttribute('position', new T.BufferAttribute(tpos, 3)); tgeo.setAttribute('color', new T.BufferAttribute(tcol, 3));
    })();
    var terrain = new T.Mesh(tgeo, new T.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 4 })); scene.add(terrain);
    var sides = new T.Mesh(new T.BufferGeometry(), new T.MeshPhongMaterial({ color: 0x8a7458, flatShading: true, shininess: 2, side: T.DoubleSide })); scene.add(sides);
    var floor = new T.Mesh(new T.PlaneGeometry(HX * 2, HZ * 2), new T.MeshBasicMaterial({ color: 0x5e4e3a })); floor.rotation.x = Math.PI / 2; floor.position.y = BASE; scene.add(floor);
    function buildGround() {
      var i, j, k = 0, x, z;
      for (j = 0; j <= NZ; j++) for (i = 0; i <= NX; i++) { x = -HX + i; z = -HZ + j * 2; tpos[k++] = x; tpos[k++] = ground(x, z); tpos[k++] = z; }
      tgeo.attributes.position.needsUpdate = true; tgeo.computeVertexNormals(); tgeo.computeBoundingSphere();
      var p = [], q = function (x1, z1, x2, z2) { var y1 = ground(x1, z1), y2 = ground(x2, z2); p.push(x1, y1, z1, x1, BASE, z1, x2, y2, z2, x2, y2, z2, x1, BASE, z1, x2, BASE, z2); };
      for (i = 0; i < NX; i++) { q(-HX + i, HZ, -HX + i + 1, HZ); q(-HX + i + 1, -HZ, -HX + i, -HZ); }
      for (j = 0; j < NZ; j++) { q(HX, -HZ + j * 2 + 2, HX, -HZ + j * 2); q(-HX, -HZ + j * 2, -HX, -HZ + j * 2 + 2); }
      sides.geometry.dispose(); sides.geometry = new T.BufferGeometry(); sides.geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3)); sides.geometry.computeVertexNormals();
      wetUp = wet(c.level); wetDown = wet(c.down);
    }
    function paintGround() {
      var k = 0, n = (NX + 1) * (NZ + 1), bed = mix([112, 100, 78], waterC, 0.45), dry = [178, 164, 126], mud = [150, 124, 90];
      var green = mix(dry, grassC, clamp(0.25 + c.riparian * 0.9, 0, 1)), mudG = mix(mud, grassC, clamp(c.riparian * 1.15 - 0.1, 0, 1));
      for (var i = 0; i < n; i++) {
        var y = tpos[i * 3 + 1], z = tpos[i * 3 + 2], lv = levelAt(z), cc;
        if (y < lv + 0.15) cc = bed;
        else { cc = c.mud > 0.3 && y < RES + 0.6 && z < ZD ? mudG : green; cc = mix(cc, [196, 184, 150], clamp(1 - (y - lv) / 1.4, 0, 0.6)); if (snowK > 0.3) cc = mix(cc, [238, 242, 242], (snowK - 0.3) * 1.1); cc = mix(cc, [0, 0, 0], rnd(i) * 0.05); }
        tcol[k++] = cc[0] / 255; tcol[k++] = cc[1] / 255; tcol[k++] = cc[2] / 255;
      }
      tgeo.attributes.color.needsUpdate = true;
    }

    /* ----- water ----- */
    var wmat = new T.MeshPhongMaterial({ color: 0x468cb4, transparent: true, opacity: 0.5, shininess: 40, specular: 0x33444c, side: T.DoubleSide, depthWrite: false });
    var fmat = new T.MeshBasicMaterial({ color: 0x468cb4, transparent: true, opacity: 0.5, side: T.DoubleSide, depthWrite: false });
    var wUp = new T.Mesh(new T.PlaneGeometry(1, 1), wmat), wDown = new T.Mesh(new T.PlaneGeometry(1, 1), wmat), wFall = new T.Mesh(new T.PlaneGeometry(1, 1), wmat);
    wUp.rotation.x = wDown.rotation.x = -Math.PI / 2; wUp.renderOrder = wDown.renderOrder = wFall.renderOrder = 2; scene.add(wUp, wDown, wFall);
    var faces = new T.Mesh(new T.BufferGeometry(), fmat); faces.renderOrder = 1; scene.add(faces);
    var faceKey = '';
    function placeWater() {
      wUp.scale.set(HX * 2, HZ + ZD, 1); wUp.position.set(0, c.level + Math.sin(t * 1.3) * 0.05, (ZD - HZ) / 2);
      wDown.scale.set(HX * 2, HZ - ZD, 1); wDown.position.set(0, c.down + Math.sin(t * 1.3 + 1) * 0.05, (ZD + HZ) / 2);
      var gap = c.level - c.down; wFall.visible = gap > 0.3 && c.dam < 0.5; // the lake pouring out where the dam stood
      if (wFall.visible) { wFall.scale.set(HX * 2, gap, 1); wFall.position.set(0, (c.level + c.down) / 2, ZD); }
      var k = c.level.toFixed(1) + '|' + c.down.toFixed(1) + '|' + c.flood.toFixed(1);
      if (k === faceKey) return; faceKey = k;
      var p = [], strip = function (z, lv) { for (var x = -HX; x < HX; x += 1) { var g1 = ground(x, z), g2 = ground(x + 1, z); if (g1 >= lv && g2 >= lv) continue; g1 = Math.min(g1, lv); g2 = Math.min(g2, lv); p.push(x, lv, z, x, g1, z, x + 1, lv, z, x + 1, lv, z, x, g1, z, x + 1, g2, z); } };
      strip(-HZ - 0.02, c.level); strip(HZ + 0.02, c.down);
      faces.geometry.dispose(); faces.geometry = new T.BufferGeometry(); faces.geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      wetUp = wet(c.level); wetDown = wet(c.down);
    }

    /* ----- dam ----- */
    var dam = new T.Group(), concrete = new T.MeshPhongMaterial({ color: 0xa2a4a6, flatShading: true, shininess: 6 });
    (function () {
      var body = new T.Mesh(new T.BoxGeometry(HX * 2 - 2, 27, 4), concrete); body.position.y = -1.6; dam.add(body);
      var toe = new T.Mesh(new T.BoxGeometry(HX * 2 - 2, 14, 5), concrete); toe.position.set(0, -8, 3); toe.rotation.x = -0.35; dam.add(toe);
      var rail = new T.Mesh(new T.BoxGeometry(HX * 2 - 2, 0.8, 5), new T.MeshPhongMaterial({ color: 0x86888b })); rail.position.y = 12.2; dam.add(rail);
      for (var i = 0; i < 5; i++) { var g = new T.Mesh(new T.BoxGeometry(3, 7, 0.6), new T.MeshPhongMaterial({ color: 0x5c6064 })); g.position.set(-12 + i * 6, 6, 2.1); dam.add(g); }
      dam.position.z = ZD; scene.add(dam);
    })();
    var charges = [];
    for (var ci = 0; ci < 6; ci++) { var ch1 = new T.Mesh(new T.SphereGeometry(0.9, 8, 6), new T.MeshBasicMaterial({ color: 0xff3020 })); ch1.position.set(-30 + ci * 12, 2 + (ci % 2) * 5, ZD - 2.4); ch1.visible = false; scene.add(ch1); charges.push(ch1); }

    /* ----- plants ----- */
    var trunkG = new T.CylinderGeometry(0.3, 0.45, 1, 5), coneG = new T.ConeGeometry(1, 1, 6), ballG = new T.IcosahedronGeometry(1, 0);
    var trunkM = new T.MeshPhongMaterial({ color: 0x5e4630, flatShading: true }), firM = new T.MeshPhongMaterial({ color: 0x32604a, flatShading: true }), leafM = new T.MeshPhongMaterial({ color: 0x548e4e, flatShading: true }), leafM2 = new T.MeshPhongMaterial({ color: 0x4a8246, flatShading: true });
    var reedM = new T.MeshPhongMaterial({ color: 0x60924a, flatShading: true }), weedM = new T.MeshPhongMaterial({ color: 0xd6bc3c, flatShading: true });
    var trees = [], reeds = [], weeds = [], plantRoot = new T.Group(); scene.add(plantRoot);
    function buildPlants() {
      while (plantRoot.children.length) plantRoot.remove(plantRoot.children[0]);
      trees = []; reeds = []; weeds = []; var i, x, z, g;
      for (i = 0; i < 90; i++) {
        x = -HX + 2 + rnd(i * 3 + v.seedN) * (HX * 2 - 4); z = -HZ + 2 + rnd(i * 5 + v.seedN + 1) * (HZ * 2 - 4);
        if (ground(x, z) < -6) continue;
        var con = rnd(i + 70) < 0.32, s = 0.8 + rnd(i + 40) * 0.6; g = new T.Group();
        var tr = new T.Mesh(trunkG, trunkM); tr.scale.set(1, con ? 3 : 4, 1); tr.position.y = con ? 1.5 : 2; g.add(tr);
        if (con) { for (var k = 0; k < 3; k++) { var cn = new T.Mesh(coneG, firM); cn.scale.set(2.6 - k * 0.6, 3.4, 2.6 - k * 0.6); cn.position.y = 3.4 + k * 2; g.add(cn); } }
        else { var b = new T.Mesh(ballG, i % 2 ? leafM : leafM2); b.scale.set(2.7, 2.9, 2.7); b.position.y = 5.6; b.rotation.y = rnd(i) * 6; g.add(b); var b2 = new T.Mesh(ballG, i % 2 ? leafM2 : leafM); b2.scale.set(1.8, 1.8, 1.8); b2.position.set(1.6, 4.3, 0.6); g.add(b2); }
        g.position.set(x, 0, z); g.scale.setScalar(0.001); plantRoot.add(g);
        trees.push({ m: g, x: x, z: z, pr: rnd(i * 7 + v.seedN + 2), s: s, g: 0, ph: rnd(i + 11) * TAU, con: con, leaf: con ? null : g.children.slice(1) });
      }
      for (i = 0; i < 110; i++) {
        z = -HZ + 1 + rnd(i * 5 + 1) * (HZ * 2 - 2); g = new T.Mesh(coneG, reedM); g.scale.set(0.22, 3.2, 0.22); plantRoot.add(g);
        reeds.push({ m: g, z: z, side: i % 2 ? 1 : -1, off: rnd(i * 9 + 4) * 5, pr: rnd(i * 9 + 5), g: 0, ph: rnd(i) * TAU });
      }
      for (i = 0; i < 60; i++) { x = -HX + 2 + rnd(i * 13 + 5) * (HX * 2 - 4); z = -HZ + 2 + rnd(i * 11 + 3) * (HZ * 2 - 4); g = new T.Mesh(coneG, weedM); g.scale.set(0.7, 1.3, 0.7); g.rotation.x = Math.PI; plantRoot.add(g); weeds.push({ m: g, x: x, z: z, pr: rnd(i * 17 + 8), g: 0 }); }
    }
    function wantTree(tr) {
      var gy = ground(tr.x, tr.z);
      if (gy < levelAt(tr.z) + 0.5 || (c.dam > 0.5 && Math.abs(tr.z - ZD) < 5)) return 0;
      return tr.pr < v.riparian ? 1 : tr.pr < v.ripT ? 0.3 : 0;
    }

    /* ----- animals ----- */
    var fishRoot = new T.Group(); scene.add(fishRoot); var fish = [];
    var bodyG = new T.SphereGeometry(1, 10, 6), tailG = new T.ConeGeometry(1, 1, 4), fishMat = {};
    Object.keys(KINDS).forEach(function (k) { var cc = KINDS[k].col; fishMat[k] = [new T.MeshPhongMaterial({ color: col(mix(cc, [255, 60, 40], k === 'salmon' ? 0.35 : 0)), emissive: col(cc), emissiveIntensity: 0.45, shininess: 30 }), new T.MeshPhongMaterial({ color: col(mix(cc, [30, 40, 40], 0.4)) }), new T.MeshPhongMaterial({ color: col(mix(cc, [220, 214, 200], 0.8)) })]; });
    function makeFish(k) {
      var K = KINDS[k], g = new T.Group(), L = K.len, thin = k === 'lamprey';
      var b = new T.Mesh(bodyG, fishMat[k][0]); b.scale.set(thin ? 0.16 : L * 0.11, thin ? 0.16 : L * (k === 'perch' ? 0.19 : 0.15), L / 2); g.add(b);
      var tl = new T.Mesh(tailG, fishMat[k][1]); tl.scale.set(0.12, L * 0.3, L * 0.22); tl.rotation.x = -Math.PI / 2; tl.position.z = L * 0.58; g.add(tl);
      if (!thin) { var fin = new T.Mesh(tailG, fishMat[k][1]); fin.scale.set(0.08, L * 0.16, L * 0.16); fin.position.set(0, L * 0.17, -L * 0.02); g.add(fin); }
      if (k === 'salmon') { var hd = new T.Mesh(bodyG, new T.MeshPhongMaterial({ color: 0x607e64 })); hd.scale.set(L * 0.1, L * 0.13, L * 0.16); hd.position.z = -L * 0.36; g.add(hd); }
      return { m: g, tail: tl, body: b };
    }
    function wanted(k) {
      if (k === 'salmon') return Math.round(v.salmon * 11 + (v.salmon > 0.015 ? 0.5 : 0));
      if (k === 'trout') return Math.round(v.trout * 7 + (v.trout > 0.03 ? 0.4 : 0));
      if (k === 'sucker') return Math.round(v.sucker * 6 + (v.sucker > 0.03 ? 0.5 : 0));
      if (k === 'lamprey') return Math.round(v.lamprey * 3);
      return Math.round(clamp(v.invasive - 0.12, 0, 1) * (v.slack ? 11 : 5));
    }
    function span() { return c.dam > 0.5 ? [-HZ + 2, ZD - 5] : [-HZ + 2, HZ - 2]; }
    function addFish(k, anywhere) {
      var K = KINDS[k], sp = span(), dir = k === 'salmon' || k === 'lamprey' ? -1 : (Math.random() < 0.5 ? -1 : 1), o = makeFish(k);
      o.k = k; o.z = anywhere ? rr(sp[0], sp[1]) : (dir < 0 ? sp[1] : sp[0]); o.u = rr(-1, 1); o.d = Math.random(); o.dir = dir; o.sp = rr(K.sp[0], K.sp[1]); o.ph = rr(0, TAU); o.s = rr(0.85, 1.2); o.dead = 0; o.flee = 0; o.y = null; o.al = anywhere ? 1 : 0;
      o.m.scale.setScalar(o.s); fishRoot.add(o.m); fish.push(o);
    }
    function syncFish(instant) {
      Object.keys(KINDS).forEach(function (k) {
        var have = fish.filter(function (f) { return f.k === k && !f.dead && !f.out; }), want = wanted(k), i;
        for (i = have.length; i < want; i++) addFish(k, instant);
        for (i = want; i < have.length; i++) have[i].out = true;
      });
    }
    function fishXY(f) {
      var up = f.z < ZD, w = up ? wetUp : wetDown; if (!w) return null;
      var x = meander(f.z) + lerp(w[0], w[1], (f.u + 1) / 2), lv = levelAt(f.z), bot = ground(x, f.z) + 0.7, top = lv - 0.9;
      var band = f.k === 'sucker' || f.k === 'lamprey' ? 0.9 : 0.1 + 0.75 * f.d;
      return [x, lerp(top, Math.min(top, bot), band), lv];
    }

    var birdM = new T.MeshBasicMaterial({ color: 0x33363a, side: T.DoubleSide }), wingG = new T.BufferGeometry();
    wingG.setAttribute('position', new T.Float32BufferAttribute([0, 0, -0.5, 1, 0, 0, 0, 0, 0.5], 3));
    function makeBird(s, light) {
      var g = new T.Group(), l = new T.Mesh(wingG, birdM), r = new T.Mesh(wingG, birdM); r.scale.x = -1; g.add(l, r);
      var b = new T.Mesh(bodyG, light ? new T.MeshBasicMaterial({ color: 0xf1ede4 }) : birdM); b.scale.set(0.16, 0.14, 0.5); g.add(b);
      g.scale.setScalar(s); return { m: g, l: l, r: r };
    }
    function flap(b, a) { b.l.rotation.z = a; b.r.rotation.z = -a; }
    var osprey = makeBird(3.4, true); osprey.mode = 'off'; osprey.m.visible = false; scene.add(osprey.m);
    var flock = [], nextFlock = 5;
    var lodge = new T.Mesh(new T.ConeGeometry(3.4, 2.6, 7), new T.MeshPhongMaterial({ color: 0x6e5238, flatShading: true })); scene.add(lodge);
    var beaver = new T.Mesh(bodyG, new T.MeshPhongMaterial({ color: 0x5a422c })); beaver.scale.set(0.7, 0.45, 1.5); scene.add(beaver); var bv = { on: 0, z: 0, dir: 1 };
    var heron = new T.Group(), heronOn = 0;
    (function () {
      var m = new T.MeshPhongMaterial({ color: 0x7f909c, flatShading: true }), leg = new T.CylinderGeometry(0.08, 0.08, 3, 4);
      var l1 = new T.Mesh(leg, m), l2 = new T.Mesh(leg, m); l1.position.set(-0.3, 1.5, 0); l2.position.set(0.3, 1.5, 0); heron.add(l1, l2);
      var b = new T.Mesh(bodyG, m); b.scale.set(0.8, 0.9, 1.6); b.position.y = 3.6; heron.add(b);
      var nk = new T.Mesh(new T.CylinderGeometry(0.14, 0.2, 2.6, 5), m); nk.position.set(0, 5.2, -1.1); nk.rotation.x = -0.3; heron.add(nk);
      var hd = new T.Mesh(bodyG, m); hd.scale.set(0.3, 0.3, 0.45); hd.position.set(0, 6.5, -1.6); heron.add(hd);
      var bk = new T.Mesh(coneG, new T.MeshPhongMaterial({ color: 0xd2a040 })); bk.scale.set(0.12, 1.3, 0.12); bk.rotation.x = -Math.PI / 2; bk.position.set(0, 6.45, -2.6); heron.add(bk);
      scene.add(heron);
    })();

    /* ----- particles: insects, snow, spray, drift on the surface ----- */
    function points(n, color, size, opacity) { var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); var m = new T.Points(g, new T.PointsMaterial({ color: color, size: size, transparent: true, opacity: opacity, depthWrite: false })); m.frustumCulled = false; scene.add(m); return m; }
    var bugs = points(60, 0x3c3828, 0.55, 0.9), snow = points(260, 0xffffff, 0.7, 0.9), spray = points(260, 0xffffff, 0.9, 0.95), sprayP = [];
    var snowP = []; for (var si = 0; si < 260; si++) snowP.push([rr(-HX, HX), rr(-5, 45), rr(-HZ, HZ), rr(4, 9)]);
    var streakG = new T.PlaneGeometry(1, 1), streakM = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false }), matM = new T.MeshBasicMaterial({ color: 0x78aa2c, transparent: true, opacity: 0.8, depthWrite: false }), mudM = new T.MeshBasicMaterial({ color: 0x6a4a26, transparent: true, opacity: 0.55, depthWrite: false });
    var circG = new T.CircleGeometry(1, 9), drift = [];
    for (var di = 0; di < 70; di++) { var dm = new T.Mesh(di < 26 ? streakG : circG, di < 26 ? streakM : di < 52 ? matM : mudM); dm.rotation.x = -Math.PI / 2; dm.renderOrder = 3; scene.add(dm); drift.push({ m: dm, kind: di < 26 ? 0 : di < 52 ? 1 : 2, z: rr(-HZ, HZ), u: rr(-1, 1), r: rr(0.8, 2.6), sp: rr(0.6, 1.4) }); }
    var clouds = []; for (var cl = 0; cl < 6; cl++) { var cm = new T.Mesh(ballG, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })); cm.scale.set(9 + rnd(cl) * 8, 2.6, 5 + rnd(cl + 2) * 4); cm.position.set(rr(-90, 90), 44 + rnd(cl + 5) * 12, -50 + rnd(cl + 9) * 70); scene.add(cm); clouds.push(cm); }

    /* ----- demolition ----- */
    var blast = null, chunks = [], puffs = [], chunkG = new T.DodecahedronGeometry(1, 0), puffG = new T.IcosahedronGeometry(1, 1);
    function detonate() {
      var i, m;
      for (i = 0; i < 80; i++) { m = new T.Mesh(chunkG, concrete); var s = rr(0.6, 2.4); m.scale.set(s, s * rr(0.5, 1), s * rr(0.6, 1.2)); m.position.set(rr(-HX + 4, HX - 4), rr(-8, 11), ZD + rr(-2, 2)); scene.add(m); var a = rr(0, TAU), up = rr(14, 46), out = rr(4, 26); chunks.push({ m: m, vx: Math.cos(a) * out * 0.6 + m.position.x * 0.12, vy: up, vz: Math.sin(a) * out, r: [rr(-6, 6), rr(-6, 6), rr(-6, 6)], life: rr(3, 5.5), wet: false }); }
      for (i = 0; i < 46; i++) { m = new T.Mesh(puffG, new T.MeshBasicMaterial({ color: i % 3 ? 0xffa030 : 0xfff0b0, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false })); m.position.set(rr(-36, 36), rr(-4, 12), ZD + rr(-3, 3)); m.scale.setScalar(rr(2, 5)); scene.add(m); puffs.push({ m: m, fire: true, vx: rr(-10, 10), vy: rr(4, 26), vz: rr(-12, 12), grow: rr(5, 12), life: rr(0.5, 1.3), max: 1.3 }); }
      for (i = 0; i < 40; i++) { m = new T.Mesh(puffG, new T.MeshPhongMaterial({ color: i % 2 ? 0x55514c : 0x8a857c, transparent: true, opacity: 0.8, flatShading: true, depthWrite: false })); m.position.set(rr(-40, 40), rr(-6, 12), ZD + rr(-5, 5)); m.scale.setScalar(rr(2.5, 5)); scene.add(m); puffs.push({ m: m, vx: rr(-3, 3), vy: rr(5, 13), vz: rr(-4, 4), grow: rr(1.5, 3.2), life: rr(3, 6.5), max: 6.5 }); }
      for (i = 0; i < 200; i++) sprayP.push({ x: rr(-HX + 4, HX - 4), y: c.level, z: ZD + rr(-6, 3), vx: rr(-6, 6), vy: rr(10, 44), vz: rr(-14, 22), life: rr(0.8, 2.2) });
      fish.forEach(function (f) { f.flee = 3; });
      c.dam = 0; flashLight.intensity = 9;
    }
    function updateBlast(dt) {
      var i;
      if (blast) {
        var before = blast.t; blast.t += dt;
        if (blast.t < 1.2) { c.dam = 1; c.level = RES; var on = Math.floor(blast.t * (4 + blast.t * 9)) % 2 === 0; charges.forEach(function (m) { m.visible = true; m.scale.setScalar(on ? 1.5 : 0.7); }); }
        else charges.forEach(function (m) { m.visible = false; });
        if (before < 1.2 && blast.t >= 1.2) detonate();
        if (blast.t > 1.2 && blast.t < 5.5) { c.level += (c.down - c.level) * (1 - Math.exp(-dt * 0.9)); for (i = 0; i < 3; i++) if (sprayP.length < 250) sprayP.push({ x: rr(-18, 18) + meander(ZD), y: c.level, z: ZD + rr(-1, 6), vx: rr(-4, 4), vy: rr(4, 16), vz: rr(4, 20), life: rr(0.5, 1.2) }); }
        if (blast.t > 10) blast = null;
      }
      flashLight.intensity *= Math.exp(-dt * 3.5);
      chunks.forEach(function (k) {
        k.life -= dt; var p = k.m.position; if (k.rest) return;
        k.vy -= 52 * dt; p.x += k.vx * dt; p.y += k.vy * dt; p.z += k.vz * dt; k.m.rotation.x += k.r[0] * dt; k.m.rotation.y += k.r[1] * dt; k.m.rotation.z += k.r[2] * dt;
        var inside = Math.abs(p.x) < HX && Math.abs(p.z) < HZ, gy = inside ? ground(p.x, p.z) : -200, lv = levelAt(p.z);
        if (inside && !k.wet && p.y < lv && gy < lv - 0.5 && k.vy < 0) { k.wet = true; k.vx *= 0.3; k.vz *= 0.3; k.vy *= 0.2; for (var j = 0; j < 5; j++) if (sprayP.length < 250) sprayP.push({ x: p.x, y: lv, z: p.z, vx: rr(-5, 5), vy: rr(6, 16), vz: rr(-5, 5), life: rr(0.4, 0.9) }); }
        if (k.wet) k.vy = Math.max(k.vy, -7);
        if (inside && p.y < gy + 0.4) { p.y = gy + 0.4; k.rest = true; k.life = Math.min(k.life, 2.5); }
      });
      chunks = chunks.filter(function (k) { if (k.life > 0 && k.m.position.y > -120) return true; scene.remove(k.m); return false; });
      puffs.forEach(function (p) { p.life -= dt; p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; p.m.scale.addScalar(p.grow * dt); p.m.material.opacity = clamp(p.life / p.max * (p.fire ? 1.6 : 1.3), 0, p.fire ? 0.95 : 0.8); });
      puffs = puffs.filter(function (p) { if (p.life > 0) return true; scene.remove(p.m); p.m.material.dispose(); return false; });
      var a = spray.geometry.attributes.position.array, n = 0;
      sprayP.forEach(function (s) { s.life -= dt; s.vy -= 40 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; });
      sprayP = sprayP.filter(function (s) { return s.life > 0; });
      for (i = 0; i < 260; i++) { var s = sprayP[i]; a[n++] = s ? s.x : 0; a[n++] = s ? s.y : -999; a[n++] = s ? s.z : 0; }
      spray.geometry.attributes.position.needsUpdate = true;
    }

    /* ----- state in ----- */
    function set(view, snap) {
      var fresh = !v || view.key !== key || snap, wasRes = v && v.res;
      v = view; key = view.key;
      if (!fresh) return;
      c = {}; var tg = targets(); NUM.forEach(function (k) { c[k] = tg[k]; });
      var s = SEASON[v.season]; sky = s.sky.slice(); grassC = s.grass.slice(); leafC = s.leaf.slice(); bareK = s.bare; snowK = s.snow; waterC = waterTarget();
      fish.forEach(function (f) { fishRoot.remove(f.m); }); fish = []; flock.forEach(function (b) { scene.remove(b.m); }); flock = [];
      buildGround(); buildPlants(); faceKey = ''; placeWater(); paintGround();
      trees.forEach(function (tr) { tr.g = wantTree(tr); });
      syncFish(true); osprey.mode = 'off'; osprey.m.visible = false; bv.on = 0; heronOn = 0; lastFlood = c.flood;
      if (!userMoved || wasRes !== v.res) { camera('angle'); cs.th = cs.tth; cs.ph = cs.tph; }
    }
    function waterTarget() { return mix(mix([70, 140, 180], [104, 146, 50], v.A * (v.slack ? 0.95 : 0.55)), [150, 108, 62], clamp(v.turb + v.pulse * 0.8, 0, 1)); }
    function event(name) {
      if (!v) return;
      if (name === 'fishkill') fish.forEach(function (f) { if (f.k === 'salmon' && Math.random() < 0.6) f.dead = 0.01; });
      if (name === 'blast' && !v.lake) { blast = { t: 0 }; c.dam = 1; c.level = RES; faceKey = ''; camera('angle'); cs.tth = Math.PI + 0.75; cs.tph = 0.42; cs.th = cs.tth; cs.ph = cs.tph; }
    }
    function poke() { fish.forEach(function (f) { f.flee = 1.4; if (f.k !== 'salmon' && f.k !== 'lamprey') f.dir = -f.dir; }); }

    /* ----- every frame ----- */
    var lastFlood = 0, paintT = 0;
    function update(dt) {
      t += dt;
      var e = 1 - Math.exp(-dt * 1.3), eSlow = 1 - Math.exp(-dt * 0.45), tg = targets(), i;
      NUM.forEach(function (k) { c[k] += (tg[k] - c[k]) * (k === 'level' || k === 'dam' ? eSlow : e); });
      updateBlast(dt);
      var s = SEASON[v.season]; sky = mix(sky, s.sky, e * 0.6); grassC = mix(grassC, s.grass, e * 0.6); leafC = mix(leafC, s.leaf, e * 0.6); bareK += (s.bare - bareK) * e * 0.6; snowK += (s.snow - snowK) * e * 0.6;
      waterC = mix(waterC, waterTarget(), e);
      if (Math.abs(c.flood - lastFlood) > 0.04) { lastFlood = c.flood; buildGround(); faceKey = ''; }
      placeWater();
      paintT -= dt; if (paintT < 0) { paintT = 0.2; paintGround(); }
      renderer.setClearColor(col(sky)); wmat.color.copy(col(waterC)); fmat.color.copy(col(mix(waterC, [20, 46, 60], 0.3)));
      wmat.opacity = 0.46 + 0.46 * clamp(c.turb + c.pulse + c.A * 0.8, 0, 1); fmat.opacity = 0.42 + 0.4 * clamp(c.turb + c.pulse + c.A * 0.8, 0, 1);
      dam.visible = c.dam > 0.5 && !v.lake;
      leafM.color.copy(col(leafC)); leafM2.color.copy(col(mix(leafC, [60, 120, 70], 0.25))); firM.color.copy(col(mix([50, 96, 74], [226, 232, 232], snowK * 0.4))); reedM.color.copy(col(mix([96, 146, 70], [176, 160, 96], bareK)));

      trees.forEach(function (tr) {
        tr.g += (wantTree(tr) - tr.g) * (1 - Math.exp(-dt * 0.5)); tr.m.visible = tr.g > 0.03; if (!tr.m.visible) return;
        tr.m.position.y = ground(tr.x, tr.z) - 0.2; tr.m.scale.setScalar(tr.s * (0.25 + 0.75 * tr.g)); tr.m.rotation.z = Math.sin(t * 1.1 + tr.ph) * 0.03;
        if (tr.leaf) tr.leaf.forEach(function (l, li) { var q = 1 - bareK * 0.85; l.scale.setScalar((li ? 1.8 : 2.8) * q); });
      });
      reeds.forEach(function (r) {
        var w = r.z < ZD ? wetUp : wetDown, on = r.pr < c.marsh && w ? 1 : 0; r.g += (on - r.g) * e * 0.5; r.m.visible = r.g > 0.05; if (!r.m.visible || !w) return;
        var x = meander(r.z) + (r.side < 0 ? w[0] - 2.5 + r.off * 0.5 : w[1] + 2.5 - r.off * 0.5), lv = levelAt(r.z);
        r.m.position.set(x, Math.min(ground(x, r.z), lv) + 1.5 * r.g, r.z); r.m.scale.y = 3.2 * r.g; r.m.rotation.z = Math.sin(t * 1.4 + r.ph) * 0.1;
      });
      weeds.forEach(function (w) { var gy = ground(w.x, w.z), on = w.pr < clamp(v.invasive - 0.1, 0, 1) * (v.drained ? 1.5 : 0.7) * (1 - 0.6 * v.riparian) && gy > levelAt(w.z) + 0.6 ? 1 : 0; w.g += (on - w.g) * e * 0.5; w.m.visible = w.g > 0.05; w.m.position.set(w.x, gy + 0.6 * w.g, w.z); w.m.scale.y = 1.3 * w.g; });

      if (Math.random() < dt * 0.5) syncFish(false);
      var sp = span();
      fish.forEach(function (f) {
        var K = KINDS[f.k], p = fishXY(f); if (!p) { f.gone = true; return; }
        if (f.dead) { f.dead = Math.min(1, f.dead + dt * 0.5); f.z += c.flow * 3 * dt; f.al -= dt * 0.1; f.y += (p[2] - 0.2 - f.y) * dt; f.m.rotation.z = Math.PI * f.dead; f.body.material = fishMat[f.k][2]; if (f.al <= 0 || f.z > sp[1] + 2) f.gone = true; }
        else {
          f.flee = Math.max(0, f.flee - dt); f.ph += dt * (6 + f.sp) * (1 + f.flee * 2); f.al = Math.min(1, f.al + dt);
          f.z += f.dir * f.sp * (1 + f.flee * 2.2) * dt;
          if (f.k === 'salmon' || f.k === 'lamprey' || f.out) { if (f.dir < 0 ? f.z < sp[0] - 1 : f.z > sp[1] + 1) { if (f.out) f.gone = true; else { f.z = sp[1]; f.u = rr(-1, 1); f.d = Math.random(); } } }
          else if (f.z < sp[0]) { f.z = sp[0]; f.dir = 1; } else if (f.z > sp[1]) { f.z = sp[1]; f.dir = -1; } else if (Math.random() < dt * 0.1) f.dir = -f.dir;
          f.u = clamp(f.u + Math.sin(f.ph * 0.13 + f.d * 7) * dt * 0.25, -1, 1);
          f.y = f.y === null ? p[1] : f.y + (p[1] - f.y) * Math.min(1, dt * 2);
          f.m.rotation.y = (f.dir < 0 ? 0 : Math.PI) + Math.sin(f.ph) * 0.12; f.tail.rotation.z = Math.sin(f.ph) * 0.5;
        }
        f.m.position.set(p[0], f.y, f.z); f.m.visible = f.al > 0.2;
      });
      // salmon leaping
      fish.forEach(function (f) { if (f.jump !== undefined) { f.jump += dt * 1.4; f.m.position.y = levelAt(f.z) + Math.sin(f.jump * Math.PI) * 5; f.m.rotation.x = (f.jump - 0.5) * 1.6; if (f.jump >= 1) { f.m.rotation.x = 0; delete f.jump; f.y = levelAt(f.z) - 1; for (var j = 0; j < 8; j++) if (sprayP.length < 250) sprayP.push({ x: f.m.position.x, y: levelAt(f.z), z: f.z, vx: rr(-3, 3), vy: rr(4, 10), vz: rr(-3, 3), life: rr(0.3, 0.7) }); } } });
      if (!v.slack && Math.random() < dt * 0.14) { var sal = fish.filter(function (f) { return f.k === 'salmon' && !f.dead && f.jump === undefined; }); if (sal.length >= 2) sal[(Math.random() * sal.length) | 0].jump = 0; }
      fish = fish.filter(function (f) { if (!f.gone) return true; fishRoot.remove(f.m); return false; });

      // osprey circles, then dives
      var prey = fish.filter(function (f) { return !f.dead && (f.k === 'salmon' || f.k === 'trout' || f.k === 'perch'); }), want = v.wild > 0.32 && prey.length >= 2, o = osprey, op = o.m.position;
      if (o.mode === 'off') { if (want) { o.mode = 'circle'; o.a = 0; o.t = rr(6, 13); o.m.visible = true; } }
      else if (o.mode === 'circle') { o.a += dt * 0.5; op.set(Math.cos(o.a) * 22, 27 + Math.sin(o.a * 2) * 2, Math.sin(o.a) * 16); o.m.rotation.set(0, -o.a + Math.PI, -0.35); flap(o, Math.sin(t * 3) * 0.25 + 0.1); o.t -= dt; if (!want) { o.mode = 'off'; o.m.visible = false; } else if (o.t < 0 && prey.length) { o.target = prey[(Math.random() * prey.length) | 0]; o.mode = 'dive'; o.p = 0; o.from = op.clone(); } }
      else if (o.mode === 'dive') { o.p += dt * 1.1; var tp = o.target.m.position, q = clamp(o.p, 0, 1); op.set(lerp(o.from.x, tp.x, q), lerp(o.from.y, levelAt(tp.z), q * q), lerp(o.from.z, tp.z, q)); flap(o, 0.9); o.m.lookAt(tp.x, levelAt(tp.z), tp.z); if (q >= 1) { for (i = 0; i < 16; i++) if (sprayP.length < 250) sprayP.push({ x: op.x, y: op.y, z: op.z, vx: rr(-5, 5), vy: rr(5, 14), vz: rr(-5, 5), life: rr(0.4, 0.9) }); if (Math.random() < 0.7) o.target.gone = true; o.mode = 'rise'; } }
      else if (o.mode === 'rise') { op.y += 11 * dt; op.x += 9 * dt; o.m.rotation.set(0, -Math.PI / 2, 0); flap(o, Math.sin(t * 9) * 0.7); if (op.y > 27) { o.mode = 'circle'; o.a = Math.atan2(op.z / 16, op.x / 22); o.t = rr(8, 16); } }
      nextFlock -= dt;
      if (nextFlock < 0 && (v.riparian > 0.35 || v.insects > 0.35)) { nextFlock = rr(7, 16) / (0.5 + v.insects); var n = 2 + ((Math.random() * (2 + v.insects * 7)) | 0), dir = Math.random() < 0.5 ? 1 : -1, by = rr(14, 24), bz = rr(-20, 20); for (i = 0; i < n; i++) { var b = makeBird(1.6); b.m.position.set(-dir * (70 + i * rr(2, 4)), by + rr(-2, 2), bz + rr(-6, 6)); b.dir = dir; b.ph = rr(0, TAU); b.m.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; scene.add(b.m); flock.push(b); } }
      flock.forEach(function (b) { b.m.position.x += b.dir * 15 * dt; b.m.position.y += Math.sin(t * 2 + b.ph) * dt; flap(b, Math.sin(t * 14 + b.ph) * 0.8); });
      flock = flock.filter(function (b) { if (Math.abs(b.m.position.x) < 95) return true; scene.remove(b.m); return false; });

      // beaver, lodge, heron
      var w = wetDown, wetness = v.lake ? (v.marsh || 0) : (v.flood || 0);
      bv.on += ((v.riparian > 0.55 && wetness > 0.4 && !v.res && w ? 1 : 0) - bv.on) * e * 0.4; lodge.visible = beaver.visible = bv.on > 0.3;
      if (w && lodge.visible) { var lz = -12; lodge.position.set(meander(lz) + w[0] - 0.5, c.level + 0.6, lz); bv.z += bv.dir * 2.4 * dt; if (bv.z > 26) bv.dir = -1; if (bv.z < -26) bv.dir = 1; beaver.position.set(meander(bv.z) + w[0] + 3, levelAt(bv.z), bv.z); beaver.rotation.y = bv.dir > 0 ? Math.PI : 0; }
      heronOn += ((prey.length >= 3 && !v.res && v.riparian > 0.3 && w ? 1 : 0) - heronOn) * e * 0.4; heron.visible = heronOn > 0.3;
      if (w && heron.visible) { var hz = 24, hx = meander(hz) + w[1] + 1.2; heron.position.set(hx, Math.min(ground(hx, hz), c.down) - 0.4, hz); heron.rotation.y = Math.PI / 2 + Math.sin(t * 0.3) * 0.2; }

      // insects, snow
      var a = bugs.geometry.attributes.position.array, nb = Math.round(c.insects * 60), k = 0;
      for (i = 0; i < 60; i++) { var bz2 = -HZ + rnd(i) * HZ * 2, ww = bz2 < ZD ? wetUp : wetDown, on = i < nb && ww; a[k++] = on ? meander(bz2) + lerp(ww[0], ww[1], rnd(i + 3)) + Math.sin(t * 1.3 + i) * 1.5 : 0; a[k++] = on ? levelAt(bz2) + 1 + rnd(i + 7) * 3 + Math.sin(t * 5 + i * 3) * 0.5 : -999; a[k++] = bz2 + Math.cos(t + i) * 1.2; }
      bugs.geometry.attributes.position.needsUpdate = true;
      a = snow.geometry.attributes.position.array; k = 0; snow.visible = snowK > 0.5;
      if (snow.visible) { snowP.forEach(function (p) { p[1] -= p[3] * dt; p[0] += Math.sin(t + p[2]) * dt; if (p[1] < -4) { p[1] = 45; p[0] = rr(-HX, HX); } a[k++] = p[0]; a[k++] = p[1]; a[k++] = p[2]; }); snow.geometry.attributes.position.needsUpdate = true; }

      // things drifting on the surface: current streaks, algae mats, mud
      var nMat = v.slack && c.A > 0.25 ? Math.round(c.A * 26) : 0, nMud = Math.round(clamp(c.pulse * 1.4 + c.turb * 0.4, 0, 1) * 18), cnt = [0, 0, 0];
      drift.forEach(function (d) {
        var idx = cnt[d.kind]++, show = d.kind === 0 ? !v.slack : d.kind === 1 ? idx < nMat : idx < nMud, ww = d.z < ZD ? wetUp : wetDown;
        d.m.visible = !!(show && ww); if (!d.m.visible) return;
        d.z += (0.6 + c.flow * (d.kind === 0 ? 14 : 6)) * d.sp * dt; if (d.z > HZ - 1) { d.z = -HZ + 1; d.u = rr(-1, 1); }
        var hw = (ww[1] - ww[0]) / 2 + 0.6, x = meander(d.z) + (ww[0] + ww[1]) / 2 + d.u * Math.max(0.2, hw - (d.kind ? d.r : 0.3));
        d.m.position.set(x, levelAt(d.z) + 0.12 + d.kind * 0.03, d.z);
        if (d.kind === 0) d.m.scale.set(0.16, 1.5 + c.flow * 3, 1); else d.m.scale.set(Math.min(d.r, hw), Math.min(d.r, hw) * 1.3, 1);
        d.m.visible = !(c.dam > 0.5 && Math.abs(d.z - ZD) < 3);
      });
      clouds.forEach(function (m) { m.position.x += dt * 1.6; if (m.position.x > 100) m.position.x = -100; m.material.opacity = 0.85 * clamp(1 - (cs.ph - 0.55) / 0.35, 0, 1); m.visible = m.material.opacity > 0.02; });

      // camera
      cs.th += (cs.tth - cs.th) * Math.min(1, dt * 4); cs.ph += (cs.tph - cs.ph) * Math.min(1, dt * 4);
      var asp = cw / ch, half = (asp > 1.3 ? 1 : 0.93) * lerp(54, 72, clamp(Math.sin(cs.ph * 2), 0, 1)), dist = half / (Math.tan(17 * Math.PI / 180) * Math.min(asp, 1.9)) * cs.zoom, sh = blast && blast.t > 1.2 ? Math.max(0, 1 - (blast.t - 1.2) / 1.6) : 0;
      cam.position.set(Math.cos(cs.ph) * Math.sin(cs.th) * dist + Math.sin(t * 70) * 2.4 * sh * sh, 1 + Math.sin(cs.ph) * dist + Math.cos(t * 83) * 2 * sh * sh, Math.cos(cs.ph) * Math.cos(cs.th) * dist);
      cam.lookAt(0, -1 - 3 * Math.sin(cs.ph * 2), 0);
    }

    function resize() {
      var r = canvas.getBoundingClientRect(); if (!r.width) return;
      cw = r.width; ch = r.height; renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(cw, ch, false); cam.aspect = cw / ch; cam.updateProjectionMatrix();
    }
    function frame(now) {
      if (!running) return;
      var dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
      if (v && cw) { update(dt); renderer.render(scene, cam); }
      requestAnimationFrame(frame);
    }
    window.addEventListener('resize', resize); resize(); requestAnimationFrame(frame);
    return { is3d: true, set: set, event: event, poke: poke, resize: resize, camera: camera, dragged: function () { var d = wasDrag; wasDrag = false; return d; }, stop: function () { running = false; },
      _debug: function () { return { fish: fish.length, trees: trees.filter(function (x) { return x.g > 0.5; }).length, osprey: osprey.mode, t: t, blast: blast ? blast.t : null, chunks: chunks.length, th: cs.th, ph: cs.ph }; } };
  }
  window.SimRiverScene3D = { create: create, ok: function () { try { var cv = document.createElement('canvas'); return !!(T && (cv.getContext('webgl2') || cv.getContext('webgl'))); } catch (e) { return false; } } };
})();
