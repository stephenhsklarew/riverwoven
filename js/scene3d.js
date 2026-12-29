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
  var RES = 11, LAKE_L = 5.5, ZD = 16, Z2 = 28, HX = 50, HZ = 35, BASE = -15;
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
    var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    var scene = new T.Scene(), cam = new T.PerspectiveCamera(34, 1.6, 1, 900);
    var v = null, c = null, key = null, t = 0, last = 0, running = true, cw = 0, ch = 0, still = false, settle = 0, seen = '';
    var sky = [138, 194, 232], grassC = [110, 152, 84], leafC = [84, 142, 78], bareK = 0, snowK = 0, waterC = [70, 140, 180];
    var NUM = ['level', 'down', 'A', 'turb', 'pulse', 'riparian', 'flood', 'marsh', 'invasive', 'insects', 'dam', 'mud', 'flow'];

    var hemi = new T.HemisphereLight(0xdfeeff, 0x8a7a60, 0.72); scene.add(hemi);
    var sun = new T.DirectionalLight(0xfff0d2, 0.85); sun.position.set(48, 78, 36); scene.add(sun);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.5;
    var shc = sun.shadow.camera; shc.left = -78; shc.right = 78; shc.top = 78; shc.bottom = -78; shc.near = 1; shc.far = 260; shc.updateProjectionMatrix();
    var flashLight = new T.PointLight(0xffb060, 0, 260); flashLight.position.set(0, 14, ZD); scene.add(flashLight);

    /* ----- camera: drag to spin, buttons for set views ----- */
    var cs = { th: 0.62, ph: 0.5, tth: 0.62, tph: 0.5, zoom: 1 }, drag = null, wasDrag = false, userMoved = false;
    function base() { return v && (v.res || v.lakeDam) ? Math.PI : 0; } // look at a reservoir from its upstream end, so the dam does not hide it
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
    function brim() { return v.lake ? LAKE_L : RES; } // how high the water stands behind the dam
    function targets() {
      var rl = riverLevel(), lk = LAKE_L - 10.4 * (v.lakeLow || 0);
      return { level: v.lake ? lk : v.res ? RES : rl, down: v.lake ? (v.lakeDam ? -3 : lk) : rl, A: v.A, turb: v.turb, pulse: v.pulse, riparian: v.riparian, flood: v.flood || 0, marsh: v.marsh || 0,
        invasive: v.invasive, insects: v.insects, dam: v.res || v.lakeDam ? 1 : 0, mud: v.drained || v.lakeLow > 0.2 ? 1 : 0, flow: v.slack ? 0.05 : 0.4 + 0.6 * clamp(v.flowRel, 0, 1) };
    }
    function wet(level) { // wet span of the channel, before the meander shifts it
      var a = null, b = null;
      for (var x = -HX; x <= HX; x += 0.5) { var y = (300 - profile(500 + x * 10)) / 10; if (y < level - 1.6) { if (a === null) a = x; b = x; } }
      return a === null ? null : [a + 0.8, b - 0.8];
    }
    var wetUp = null, wetDown = null;

    var NX = 100, NZ = 70, tgeo = new T.BufferGeometry(), tpos = new Float32Array((NX + 1) * (NZ + 1) * 3), tcol = new Float32Array((NX + 1) * (NZ + 1) * 3);
    (function () {
      var idx = [], i, j;
      for (j = 0; j < NZ; j++) for (i = 0; i < NX; i++) { var a = j * (NX + 1) + i, b = a + 1, d = a + NX + 1, e = d + 1; idx.push(a, d, b, b, d, e); }
      tgeo.setIndex(idx); tgeo.setAttribute('position', new T.BufferAttribute(tpos, 3)); tgeo.setAttribute('color', new T.BufferAttribute(tcol, 3));
    })();
    var terrain = new T.Mesh(tgeo, new T.MeshPhongMaterial({ vertexColors: true, shininess: 3 })); terrain.receiveShadow = true; scene.add(terrain);
    var sides = new T.Mesh(new T.BufferGeometry(), new T.MeshPhongMaterial({ vertexColors: true, shininess: 2, side: T.DoubleSide })); scene.add(sides);
    var floor = new T.Mesh(new T.PlaneGeometry(HX * 2, HZ * 2), new T.MeshBasicMaterial({ color: 0x4e443a })); floor.rotation.x = Math.PI / 2; floor.position.y = BASE; scene.add(floor);
    // rocks and grass, drawn as instances
    var NROCK = 150, NTUFT = 620, dummy = new T.Object3D();
    var rocks = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0), new T.MeshPhongMaterial({ color: 0x8f8a80, flatShading: true, shininess: 8 }), NROCK); rocks.castShadow = rocks.receiveShadow = true; scene.add(rocks);
    var tuftG = new T.ConeGeometry(0.34, 1, 4); tuftG.translate(0, 0.5, 0);
    var tuftM = new T.MeshPhongMaterial({ color: 0x6e9850, flatShading: true, shininess: 2 }), tufts = new T.InstancedMesh(tuftG, tuftM, NTUFT), tuftP = []; scene.add(tufts);
    function buildGround() {
      var i, j, k = 0, x, z, dz = HZ * 2 / NZ;
      for (j = 0; j <= NZ; j++) for (i = 0; i <= NX; i++) { x = -HX + i; z = -HZ + j * dz; tpos[k++] = x; tpos[k++] = ground(x, z); tpos[k++] = z; }
      tgeo.attributes.position.needsUpdate = true; tgeo.computeVertexNormals(); tgeo.computeBoundingSphere();
      // cut faces of the block, coloured in layers: dark topsoil, pale subsoil, bedrock
      var p = [], cl = [], L = [[0, [92, 70, 48]], [1.1, [104, 80, 54]], [1.5, [158, 132, 96]], [5, [146, 120, 90]], [5.6, [112, 104, 96]], [99, [84, 80, 78]]];
      var q = function (x1, z1, x2, z2) {
        var y1 = ground(x1, z1), y2 = ground(x2, z2);
        for (var r = 0; r < L.length - 1; r++) {
          var a1 = Math.max(BASE, y1 - L[r][0]), b1 = Math.max(BASE, y1 - L[r + 1][0]), a2 = Math.max(BASE, y2 - L[r][0]), b2 = Math.max(BASE, y2 - L[r + 1][0]), ca = L[r][1], cb = L[r + 1][1];
          p.push(x1, a1, z1, x1, b1, z1, x2, a2, z2, x2, a2, z2, x1, b1, z1, x2, b2, z2);
          [ca, cb, ca, ca, cb, cb].forEach(function (cc, n) { var w = 0.92 + 0.14 * rnd((n % 2 ? x1 : x2) * 3.1 + z1 * 1.7 + r); cl.push(cc[0] / 255 * w, cc[1] / 255 * w, cc[2] / 255 * w); });
        }
      };
      for (i = 0; i < NX; i++) { q(-HX + i, HZ, -HX + i + 1, HZ); q(-HX + i + 1, -HZ, -HX + i, -HZ); }
      for (j = 0; j < NZ; j++) { q(HX, -HZ + j * dz + dz, HX, -HZ + j * dz); q(-HX, -HZ + j * dz, -HX, -HZ + j * dz + dz); }
      sides.geometry.dispose(); sides.geometry = new T.BufferGeometry(); sides.geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3)); sides.geometry.setAttribute('color', new T.Float32BufferAttribute(cl, 3)); sides.geometry.computeVertexNormals();
      wetUp = wet(c.level); wetDown = wet(c.down);
      for (i = 0; i < NROCK; i++) {
        z = -HZ + 1.5 + rnd(i * 3.3 + v.seedN) * (HZ * 2 - 3);
        var w = wet(riverLevel() + 3) || [-10, 10], near = i < NROCK * 0.7; // most rocks lie in and beside the channel
        x = near ? meander(z) + lerp(w[0] - 3, w[1] + 3, rnd(i * 7.7 + 2)) : -HX + 2 + rnd(i * 5.1 + 9) * (HX * 2 - 4);
        var sz = (near ? 0.35 : 0.5) + rnd(i + 31) * rnd(i + 32) * 1.5;
        dummy.position.set(x, ground(x, z) + sz * 0.15, z); dummy.rotation.set(rnd(i) * 6, rnd(i + 1) * 6, rnd(i + 2) * 6); dummy.scale.set(sz * 1.3, sz * 0.7, sz); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
      }
      rocks.instanceMatrix.needsUpdate = true;
      tuftP = []; for (i = 0; i < NTUFT; i++) { x = -HX + 1 + rnd(i * 2.3 + v.seedN) * (HX * 2 - 2); z = -HZ + 1 + rnd(i * 4.1 + 5) * (HZ * 2 - 2); tuftP.push([x, ground(x, z), z, 0.6 + rnd(i + 3) * 1.1, rnd(i + 8)]); }
    }
    function paintGround() {
      var k = 0, n = (NX + 1) * (NZ + 1), bed = mix([118, 108, 88], waterC, 0.4), dry = [182, 166, 124], mud = [146, 120, 88], gravel = [178, 170, 152];
      var lush = clamp(0.25 + c.riparian * 0.9, 0, 1), green = mix(dry, grassC, lush), deep = mix(green, [44, 84, 46], 0.4 * lush), mudG = mix(mud, grassC, clamp(c.riparian * 1.15 - 0.1, 0, 1));
      for (var i = 0; i < n; i++) {
        var x = tpos[i * 3], y = tpos[i * 3 + 1], z = tpos[i * 3 + 2], lv = levelAt(z), cc, g = rnd(i) - 0.5;
        var n1 = 0.5 + 0.5 * Math.sin(x * 0.21 + z * 0.13 + v.seedN) * Math.sin(z * 0.19 - x * 0.07), n2 = 0.5 + 0.5 * Math.sin(x * 0.53 - z * 0.41) * Math.sin(z * 0.37 + x * 0.29);
        if (y < lv + 0.1) cc = mix(bed, [70, 66, 60], clamp((lv - y) / 9, 0, 0.5) + g * 0.12);
        else {
          cc = c.mud > 0.3 && v.lake && y < brim() + 0.6 ? mix([150, 122, 84], [112, 88, 60], n2) : c.mud > 0.3 && y < brim() + 0.6 && z < ZD ? mix(mudG, mud, n2 * 0.3 * (1 - c.riparian)) : mix(mix(green, deep, n1 * 0.8), dry, n2 * 0.45 * (1 - lush));
          cc = mix(cc, gravel, clamp(1 - (y - lv - 0.1) / 1.5, 0, 0.85) * (0.6 + 0.4 * n2));
          if (y - lv < 0.5) cc = mix(cc, [120, 110, 92], 0.35); // damp edge
          if (snowK > 0.3) cc = mix(cc, [240, 244, 246], clamp((snowK - 0.3) * 1.2 * (0.75 + n1 * 0.4), 0, 1));
          cc = mix(cc, g > 0 ? [255, 255, 255] : [0, 0, 0], Math.abs(g) * 0.1);
        }
        tcol[k++] = cc[0] / 255; tcol[k++] = cc[1] / 255; tcol[k++] = cc[2] / 255;
      }
      tgeo.attributes.color.needsUpdate = true;
      tuftM.color.copy(col(mix(mix(grassC, [60, 110, 56], 0.3), dry, 0.5 * (1 - lush))));
      for (i = 0; i < NTUFT; i++) {
        var tp = tuftP[i], show = tp[1] > levelAt(tp[2]) + 0.5 && tp[4] < 0.25 + lush * 0.75 && !(c.mud > 0.3 && tp[1] < brim() + 0.6 && (v.lake || (tp[2] < ZD && tp[4] > c.riparian))) && snowK < 0.75;
        dummy.position.set(tp[0], tp[1] - 0.05, tp[2]); dummy.rotation.set(0, tp[4] * 6, (tp[4] - 0.5) * 0.3); dummy.scale.setScalar(show ? tp[3] : 0.0001); dummy.updateMatrix(); tufts.setMatrixAt(i, dummy.matrix);
      }
      tufts.instanceMatrix.needsUpdate = true;
      var box = canvas.parentNode; if (box) box.style.background = 'linear-gradient(rgb(' + mix(sky, [70, 120, 180], 0.3).map(Math.round) + '), rgb(' + mix(sky, [255, 255, 255], 0.6).map(Math.round) + ') 78%, rgb(' + mix(sky, [236, 226, 204], 0.7).map(Math.round) + '))';
    }

    /* ----- water ----- */
    var ripple = (function () { // a tiling ripple pattern, used as the water's surface relief
      var N = 128, cv = document.createElement('canvas'); cv.width = cv.height = N; var cx = cv.getContext('2d'), im = cx.createImageData(N, N), k = TAU / N;
      var hgt = function (x, y) { return Math.sin(y * k * 2 + Math.sin(x * k) * 2.2) + 0.5 * Math.sin(y * k * 5 + x * k * 2 + Math.sin(x * k * 3) * 1.3) + 0.3 * Math.sin(x * k * 4 - y * k * 3 + Math.sin(y * k * 2) * 2); };
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) { var dx = hgt(x + 1, y) - hgt(x - 1, y), dy = hgt(x, y + 1) - hgt(x, y - 1), i = (y * N + x) * 4; im.data[i] = 128 + dx * 150; im.data[i + 1] = 128 + dy * 150; im.data[i + 2] = 255; im.data[i + 3] = 255; }
      cx.putImageData(im, 0, 0); var tx = new T.CanvasTexture(cv); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(3, 2.2); return tx;
    })();
    var wmat = new T.MeshPhongMaterial({ color: 0x468cb4, transparent: true, opacity: 0.5, shininess: 26, specular: 0x232b30, normalMap: ripple, normalScale: new T.Vector2(0.3, 0.3), side: T.DoubleSide, depthWrite: false });
    var fmat = new T.MeshBasicMaterial({ color: 0x468cb4, transparent: true, opacity: 0.5, side: T.DoubleSide, depthWrite: false });
    var wUp = new T.Mesh(new T.PlaneGeometry(1, 1), wmat), wDown = new T.Mesh(new T.PlaneGeometry(1, 1), wmat), wFall = new T.Mesh(new T.PlaneGeometry(1, 1), wmat);
    wUp.rotation.x = wDown.rotation.x = -Math.PI / 2; wUp.renderOrder = wDown.renderOrder = wFall.renderOrder = 2; scene.add(wUp, wDown, wFall);
    var faces = new T.Mesh(new T.BufferGeometry(), fmat); faces.renderOrder = 1; scene.add(faces);
    var faceKey = '';
    function placeWater() {
      ripple.offset.y = (ripple.offset.y + (0.01 + c.flow * 0.14) * 0.016) % 1; ripple.offset.x = Math.sin(t * 0.2) * 0.02; wmat.normalScale.setScalar(v.slack ? 0.1 : 0.16 + 0.16 * c.flow);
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
      dam.children.forEach(function (m) { m.castShadow = m.receiveShadow = true; }); dam.position.z = ZD; scene.add(dam);
    })();
    /* A second, lower dam just downstream, with no lake of its own (Copco No. 2). */
    var dam2 = new T.Mesh(new T.BoxGeometry(HX * 2 - 2, 14, 2.6), concrete); dam2.position.set(0, -4.6, Z2); dam2.castShadow = dam2.receiveShadow = true; dam2.visible = false; scene.add(dam2);
    var charges = [];
    for (var ci = 0; ci < 6; ci++) { var ch1 = new T.Mesh(new T.SphereGeometry(0.9, 8, 6), new T.MeshBasicMaterial({ color: 0xff3020 })); ch1.position.set(-30 + ci * 12, 2 + (ci % 2) * 5, ZD - 2.4); ch1.visible = false; scene.add(ch1); charges.push(ch1); }

    /* ----- plants ----- */
    function blob(seed) { // a lumpy ball: one clump of leaves
      var g = new T.SphereGeometry(1, 10, 8), p = g.attributes.position;
      for (var i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.2 * Math.sin(x * 3.1 + seed) * Math.sin(y * 2.7 + seed * 2) + 0.14 * Math.sin(z * 4.3 + seed * 3) + 0.08 * Math.sin((x + y + z) * 7 + seed); p.setXYZ(i, x * k, y * k * 0.92, z * k); }
      g.computeVertexNormals(); return g;
    }
    var trunkG = new T.CylinderGeometry(0.22, 0.5, 1, 7), coneG = new T.ConeGeometry(1, 1, 6), firG = new T.ConeGeometry(1, 1, 10), ballG = new T.IcosahedronGeometry(1, 0), blobs = [blob(1), blob(4.2), blob(8.7)];
    var trunkM = new T.MeshPhongMaterial({ color: 0x5a4532, shininess: 2 }), firM = new T.MeshPhongMaterial({ color: 0x32604a, flatShading: true, shininess: 2 }), leafM = new T.MeshPhongMaterial({ color: 0x548e4e, shininess: 4 }), leafM2 = new T.MeshPhongMaterial({ color: 0x4a8246, shininess: 4 }), willowM = new T.MeshPhongMaterial({ color: 0x7c9a5c, shininess: 4 });
    var reedM = new T.MeshPhongMaterial({ color: 0x60924a, flatShading: true }), stalkM = new T.MeshPhongMaterial({ color: 0x9aa070, flatShading: true }), weedM = new T.MeshPhongMaterial({ color: 0xe6c62e, emissive: 0x4a3a00, flatShading: true });
    var stalkG = new T.CylinderGeometry(0.035, 0.05, 1, 4); stalkG.translate(0, 0.5, 0); var headG = new T.IcosahedronGeometry(0.16, 0);
    var trees = [], reeds = [], weeds = [], plantRoot = new T.Group(); scene.add(plantRoot);
    function leafBall(g, mat, sx, sy, sz, x, y, z, n) { var b = new T.Mesh(blobs[n % 3], mat); b.userData.s = new T.Vector3(sx, sy, sz); b.scale.copy(b.userData.s); b.position.set(x, y, z); b.rotation.y = n * 2.1; b.castShadow = true; g.add(b); return b; }
    function buildPlants() {
      while (plantRoot.children.length) plantRoot.remove(plantRoot.children[0]);
      trees = []; reeds = []; weeds = []; var i, x, z, g, k;
      for (i = 0; i < 140; i++) {
        x = -HX + 2 + rnd(i * 3 + v.seedN) * (HX * 2 - 4); z = -HZ + 2 + rnd(i * 5 + v.seedN + 1) * (HZ * 2 - 4);
        var gy = ground(x, z); if (gy < -6) continue;
        var shrub = i >= 95, con = !shrub && rnd(i + 70) < 0.34, s = (shrub ? 0.7 : 0.75) + rnd(i + 40) * (con ? 0.9 : 0.65), leaf = []; g = new T.Group();
        if (shrub) { // willow and alder thickets
          for (k = 0; k < 3; k++) leaf.push(leafBall(g, willowM, 1.5 - k * 0.2, 1.1, 1.4, (k - 1) * 1.1, 0.9 + (k % 2) * 0.5, (k % 2) * 0.8, i + k));
        } else {
          var tr = new T.Mesh(trunkG, trunkM); tr.scale.set(con ? 1.1 : 1.3, con ? 4 : 4.6, con ? 1.1 : 1.3); tr.position.y = con ? 2 : 2.3; tr.castShadow = true; g.add(tr);
          if (con) { for (k = 0; k < 6; k++) { var cn = new T.Mesh(firG, firM); var r = 2.7 - k * 0.42; cn.scale.set(r, 2.6, r); cn.position.y = 3 + k * 1.45; cn.rotation.y = k * 0.6; cn.castShadow = true; g.add(cn); } }
          else {
            var m1 = i % 2 ? leafM : leafM2, m2 = i % 2 ? leafM2 : leafM;
            leaf.push(leafBall(g, m1, 2.6, 2.5, 2.6, 0, 6.1, 0, i)); leaf.push(leafBall(g, m2, 1.9, 1.7, 1.9, 1.7, 4.9, 0.7, i + 1)); leaf.push(leafBall(g, m2, 1.8, 1.6, 1.8, -1.5, 5.1, -0.8, i + 2)); leaf.push(leafBall(g, m1, 1.6, 1.5, 1.6, 0.2, 5, -1.6, i + 3));
            for (k = 0; k < 2; k++) { var br = new T.Mesh(trunkG, trunkM); br.scale.set(0.5, 2.4, 0.5); br.position.set(k ? 0.8 : -0.7, 4.3, k ? 0.3 : -0.4); br.rotation.z = k ? -0.6 : 0.55; g.add(br); }
          }
        }
        g.position.set(x, 0, z); g.rotation.y = rnd(i + 5) * 6; g.scale.setScalar(0.001); plantRoot.add(g);
        trees.push({ m: g, x: x, z: z, pr: rnd(i * 7 + v.seedN + 2), s: s, g: 0, ph: rnd(i + 11) * TAU, con: con, leaf: leaf.length ? leaf : null });
      }
      for (i = 0; i < 110; i++) {
        z = -HZ + 1 + rnd(i * 5 + 1) * (HZ * 2 - 2); g = new T.Mesh(coneG, reedM); g.scale.set(0.22, 3.2, 0.22); plantRoot.add(g);
        reeds.push({ m: g, z: z, side: i % 2 ? 1 : -1, off: rnd(i * 9 + 4) * 5, pr: rnd(i * 9 + 5), g: 0, ph: rnd(i) * TAU });
      }
      for (i = 0; i < 60; i++) { // yellow star-thistle: a spray of grey-green stalks with yellow flower heads
        x = -HX + 2 + rnd(i * 13 + 5) * (HX * 2 - 4); z = -HZ + 2 + rnd(i * 11 + 3) * (HZ * 2 - 4); g = new T.Group();
        for (k = 0; k < 5; k++) { var st = new T.Mesh(stalkG, stalkM), a = k * 1.26 + i, lean = 0.25 + rnd(i + k) * 0.4, hgt = 1.1 + rnd(i * 3 + k) * 0.9; st.scale.y = hgt; st.rotation.set(Math.cos(a) * lean, 0, Math.sin(a) * lean); g.add(st); var hd = new T.Mesh(headG, weedM); hd.position.set(-Math.sin(Math.sin(a) * lean) * hgt, Math.cos(lean) * hgt, Math.sin(Math.cos(a) * lean) * hgt); g.add(hd); }
        plantRoot.add(g); weeds.push({ m: g, x: x, z: z, pr: rnd(i * 17 + 8), g: 0 });
      }
    }
    function wantTree(tr) {
      var gy = ground(tr.x, tr.z);
      if (gy < levelAt(tr.z) + 0.5 || (v.lakeLow > 0.1 && gy < LAKE_L + 0.5) || (c.dam > 0.5 && Math.abs(tr.z - ZD) < 5)) return 0;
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

    function featherGeometry(outline, depth) {
      var geometry = new T.ExtrudeGeometry(outline, { depth: depth, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 4 });
      return geometry.rotateX(Math.PI / 2).translate(0, depth / 2, 0);
    }
    var shoulderShape = new T.Shape();
    shoulderShape.moveTo(0, 0.16);
    shoulderShape.quadraticCurveTo(0.32, 0.27, 0.62, 0.09);
    shoulderShape.quadraticCurveTo(0.71, -0.04, 0.62, -0.23);
    shoulderShape.quadraticCurveTo(0.52, -0.27, 0.42, -0.24);
    shoulderShape.quadraticCurveTo(0.35, -0.32, 0.23, -0.28);
    shoulderShape.quadraticCurveTo(0.15, -0.34, 0, -0.23);
    var tipShape = new T.Shape();
    tipShape.moveTo(-0.06, 0.09);
    tipShape.quadraticCurveTo(0.37, 0.17, 0.66, 0.015);
    tipShape.quadraticCurveTo(0.76, -0.06, 0.48, -0.05);
    tipShape.quadraticCurveTo(0.79, -0.17, 0.45, -0.13);
    tipShape.quadraticCurveTo(0.68, -0.29, 0.35, -0.21);
    tipShape.quadraticCurveTo(0.50, -0.35, 0.24, -0.26);
    tipShape.quadraticCurveTo(0.26, -0.33, -0.06, -0.23);
    var fanShape = new T.Shape();
    fanShape.moveTo(-0.08, 0.05);
    fanShape.lineTo(-0.22, -0.34);
    fanShape.quadraticCurveTo(0, -0.49, 0.22, -0.34);
    fanShape.lineTo(0.08, 0.05);
    var shoulderGeo = featherGeometry(shoulderShape, 0.055), tipGeo = featherGeometry(tipShape, 0.028), fanGeo = featherGeometry(fanShape, 0.025);
    var beakGeo = new T.ConeGeometry(1, 1, 6);
    function plumage(color) { return new T.MeshPhongMaterial({ color: color, shininess: 6 }); }
    var birdDark = plumage(0x343230), ospreyBack = plumage(0x594434), ospreyPale = plumage(0xf0e8d8), flockBack = plumage(0x4e5559), flockPale = plumage(0x8b8276);
    function birdPart(parent, geometry, material, scale, position) {
      var part = new T.Mesh(geometry, material);
      part.scale.fromArray(scale); part.position.fromArray(position); parent.add(part);
      return part;
    }
    function makeBird(size, isOsprey) {
      var root = new T.Group(), back = isOsprey ? ospreyBack : flockBack, pale = isOsprey ? ospreyPale : flockPale;
      birdPart(root, bodyG, pale, [0.15, 0.14, 0.37], [0, -0.03, -0.04]);
      birdPart(root, bodyG, back, [0.152, 0.10, 0.32], [0, 0.06, -0.08]);
      birdPart(root, bodyG, isOsprey ? pale : back, [0.105, 0.11, 0.15], [0, 0.045, 0.27]);
      var beak = birdPart(root, beakGeo, birdDark, [0.043, 0.12, 0.05], [0, 0.035, 0.43]);
      beak.rotation.x = Math.PI / 2 + (isOsprey ? 0.2 : 0);
      var tail = new T.Group(); tail.position.z = -0.33; root.add(tail);
      birdPart(tail, fanGeo, back, [1, 1, isOsprey ? 1 : 0.75], [0, 0, 0]);
      var wings = [-1, 1].map(function (side) {
        var mirror = new T.Group(), shoulder = new T.Group(), wrist = new T.Group();
        mirror.position.x = side * 0.12; mirror.scale.set(side * (isOsprey ? 1 : 0.87), 1, isOsprey ? 1 : 0.8);
        root.add(mirror); mirror.add(shoulder); shoulder.add(wrist);
        wrist.position.set(0.60, 0, 0.01);
        birdPart(shoulder, shoulderGeo, back, [1, 1, 1], [0, 0, 0]);
        birdPart(wrist, tipGeo, birdDark, [1, 1, 1], [0, 0, 0]);
        if (isOsprey) birdPart(root, bodyG, birdDark, [0.025, 0.035, 0.11], [side * 0.088, 0.075, 0.25]);
        return { shoulder: shoulder, wrist: wrist };
      });
      root.scale.setScalar(size);
      return { m: root, wings: wings, tail: tail };
    }
    function birdPose(bird, lift, flex, sweep, tailPitch) {
      bird.wings.forEach(function (wing) {
        wing.shoulder.rotation.z = lift;
        wing.wrist.rotation.set(0, sweep, flex, 'ZYX');
      });
      bird.tail.rotation.x = tailPitch;
    }
    function wingbeat(bird, phase, effort) {
      var stroke = Math.sin(phase);
      birdPose(bird, 0.11 + effort * stroke * 0.75, -0.09 + effort * Math.sin(phase - 0.8) * 0.55,
        0.12 + effort * (1 - stroke) * 0.16, 0.08 + effort * Math.cos(phase - 0.5) * 0.14);
    }
    function birdHeading(bird, across, rise, along, bank) {
      bird.m.rotation.set(-Math.atan2(rise, Math.hypot(across, along)), Math.atan2(across, along), bank, 'YXZ');
    }
    function orbitPoint(angle, position) {
      return position.set(Math.cos(angle) * 22, 27 + Math.sin(angle * 2) * 2, Math.sin(angle) * 16);
    }
    function orbitTangent(angle, direction) {
      return direction.set(-Math.sin(angle) * 22, Math.cos(angle * 2) * 4, Math.cos(angle) * 16);
    }
    var osprey = makeBird(3.4, true); osprey.mode = 'off'; osprey.m.visible = false; scene.add(osprey.m);
    var ospreyHeading = new T.Vector3();
    var flock = [], nextFlock = 5;
    function updateOsprey(dt, prey) {
      var bird = osprey, position = bird.m.position, want = v.wild > 0.32 && prey.length >= 2;
      if (bird.mode === 'off') {
        if (!want) return;
        bird.mode = 'circle'; bird.a = rr(0, TAU); bird.t = rr(6, 13); bird.m.visible = true;
      }
      if (bird.mode === 'circle') {
        if (!want) { bird.mode = 'off'; bird.m.visible = false; return; }
        bird.a += dt * 0.5;
        orbitPoint(bird.a, position);
        orbitTangent(bird.a, ospreyHeading);
        birdHeading(bird, ospreyHeading.x, ospreyHeading.y, ospreyHeading.z, 0.32);
        wingbeat(bird, t * 9, clamp((Math.sin(t * 1.4) - 0.4) * 0.5, 0, 0.3));
        bird.t -= dt;
        if (bird.t < 0) { bird.target = prey[(Math.random() * prey.length) | 0]; bird.mode = 'dive'; bird.p = 0; bird.from = position.clone(); }
        return;
      }
      if (bird.mode === 'dive') {
        var target = bird.target.m.position, surface = levelAt(target.z);
        var dive = bird.p = Math.min(1, bird.p + dt * 1.1), tuck = clamp(dive * 4, 0, 1);
        var across = target.x - bird.from.x, along = target.z - bird.from.z, drop = surface + 0.45 - bird.from.y;
        position.set(bird.from.x + across * dive, bird.from.y + drop * dive * dive, bird.from.z + along * dive);
        birdHeading(bird, across, drop * 2 * dive, along, 0.32 * (1 - tuck));
        birdPose(bird, lerp(0.11, 0.95, tuck), lerp(-0.09, -0.60, tuck), lerp(0.12, 0.92, tuck), -0.1 * tuck);
        if (dive < 1) return;
        for (var index = 0; index < 16 && sprayP.length < 250; index++) {
          sprayP.push({ x: position.x, y: surface, z: position.z, vx: rr(-5, 5), vy: rr(5, 14), vz: rr(-5, 5), life: rr(0.4, 0.9) });
        }
        if (Math.random() < 0.7) bird.target.gone = true;
        bird.a = Math.atan2(position.z / 16, position.x / 22) + 0.75;
        var returnPoint = orbitPoint(bird.a, new T.Vector3());
        var liftOff = position.clone().addScaledVector(ospreyHeading.set(across, 0, along).normalize(), 6);
        liftOff.y += 10;
        var join = returnPoint.clone().addScaledVector(orbitTangent(bird.a, ospreyHeading).normalize(), -8);
        bird.path = new T.CubicBezierCurve3(position.clone(), liftOff, join, returnPoint);
        bird.mode = 'rise'; bird.p = 0;
        return;
      }
      var rise = bird.p = Math.min(1, bird.p + dt * 0.52);
      bird.path.getPoint(rise, position);
      bird.path.getTangent(rise, ospreyHeading);
      birdHeading(bird, ospreyHeading.x, ospreyHeading.y, ospreyHeading.z, rise * 0.32);
      wingbeat(bird, rise * 26 + Math.PI / 2, clamp((1 - rise) * 2.6, 0, 1));
      if (rise >= 1) { bird.mode = 'circle'; bird.t = rr(8, 16); }
    }
    function updateFlock(dt) {
      nextFlock -= dt;
      if (nextFlock < 0 && (v.riparian > 0.35 || v.insects > 0.35)) {
        nextFlock = rr(7, 16) / (0.5 + v.insects);
        var count = 2 + Math.floor(Math.random() * (2 + v.insects * 7));
        var direction = Math.random() < 0.5 ? 1 : -1, altitude = rr(14, 24), lane = rr(-20, 20);
        for (var index = 0; index < count; index++) {
          var bird = makeBird(rr(1.35, 1.65), false);
          bird.dir = direction; bird.speed = rr(13, 16); bird.altitude = altitude + rr(-2, 2); bird.lane = lane + rr(-6, 6);
          bird.phase = rr(0, TAU); bird.rate = rr(16, 24);
          bird.m.position.x = -direction * (70 + index * rr(2, 4));
          scene.add(bird.m); flock.push(bird);
        }
      }
      flock = flock.filter(function (bird) {
        var position = bird.m.position, across = bird.dir * bird.speed, drift = t * 0.8 + bird.phase;
        position.set(position.x + across * dt, bird.altitude + Math.sin(drift) * 0.8, bird.lane + Math.sin(drift * 1.3) * 1.5);
        if (Math.abs(position.x) >= 95) { scene.remove(bird.m); return false; }
        birdHeading(bird, across, Math.cos(drift) * 0.64, Math.cos(drift * 1.3) * 1.56, Math.sin(drift * 1.3) * 0.15);
        wingbeat(bird, t * bird.rate + bird.phase, clamp(0.6 + Math.cos(t * 2.2 + bird.phase) * 0.7, 0, 1));
        return true;
      });
    }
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
      var i, m, low = blast.small, Z = low ? Z2 : ZD, K = low ? 0.5 : v.lake ? 0.8 : 1; // Z: which dam, K: how big
      for (i = 0; i < 80 * K; i++) { m = new T.Mesh(chunkG, concrete); var s = rr(0.6, 2.4); m.scale.set(s, s * rr(0.5, 1), s * rr(0.6, 1.2)); m.position.set(rr(-HX + 4, HX - 4), rr(-8, low ? 2 : 11), Z + rr(-2, 2)); m.castShadow = true; scene.add(m); var a = rr(0, TAU), up = rr(14, 46) * (low ? 0.72 : 1), out = rr(4, 26); chunks.push({ m: m, vx: Math.cos(a) * out * 0.6 + m.position.x * 0.12, vy: up, vz: Math.sin(a) * out, r: [rr(-6, 6), rr(-6, 6), rr(-6, 6)], life: rr(3, 5.5), wet: false }); }
      for (i = 0; i < 46 * K; i++) { m = new T.Mesh(puffG, new T.MeshBasicMaterial({ color: i % 3 ? 0xffa030 : 0xfff0b0, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false })); m.position.set(rr(-36, 36), rr(-6, low ? 3 : 12), Z + rr(-3, 3)); m.scale.setScalar(rr(2, 5)); scene.add(m); puffs.push({ m: m, fire: true, vx: rr(-10, 10), vy: rr(4, 26), vz: rr(-12, 12), grow: rr(5, 12), life: rr(0.5, 1.3), max: 1.3 }); }
      for (i = 0; i < 40 * K; i++) { m = new T.Mesh(puffG, new T.MeshPhongMaterial({ color: i % 2 ? 0x55514c : 0x8a857c, transparent: true, opacity: 0.8, flatShading: true, depthWrite: false })); m.position.set(rr(-40, 40), rr(-6, low ? 3 : 12), Z + rr(-5, 5)); m.scale.setScalar(rr(2.5, 5)); scene.add(m); puffs.push({ m: m, vx: rr(-3, 3), vy: rr(5, 13), vz: rr(-4, 4), grow: rr(1.5, 3.2), life: rr(3, 6.5), max: 6.5 }); }
      for (i = 0; i < 200 * K; i++) sprayP.push({ x: rr(-HX + 4, HX - 4), y: low ? c.down : c.level, z: Z + rr(-6, 3), vx: rr(-6, 6), vy: rr(10, 44), vz: rr(-14, 22), life: rr(0.8, 2.2) });
      fish.forEach(function (f) { f.flee = 3; });
      if (!low) c.dam = 0;
      flashLight.position.z = Z; flashLight.intensity = low ? 5 : 9;
    }
    function endBlast() {
      blast = null; charges.forEach(function (m) { m.visible = false; }); flashLight.intensity = 0; sprayP = [];
      chunks.forEach(function (k) { scene.remove(k.m); }); puffs.forEach(function (p) { scene.remove(p.m); p.m.material.dispose(); }); chunks = []; puffs = [];
    }
    function updateBlast(dt) {
      var i;
      if (blast) {
        var before = blast.t; blast.t += dt;
        if (blast.t < 1.2) { if (!blast.small) { c.dam = 1; c.level = brim(); } var on = Math.floor(blast.t * (4 + blast.t * 9)) % 2 === 0; charges.forEach(function (m) { m.visible = true; m.scale.setScalar(on ? 1.5 : 0.7); }); }
        else charges.forEach(function (m) { m.visible = false; });
        if (before < 1.2 && blast.t >= 1.2) detonate();
        if (!blast.small && blast.t > 1.2 && blast.t < 5.5) { c.level += (c.down - c.level) * (1 - Math.exp(-dt * 0.9)); for (i = 0; i < 3; i++) if (sprayP.length < 250) sprayP.push({ x: rr(-18, 18) + meander(ZD), y: c.level, z: ZD + rr(-1, 6), vx: rr(-4, 4), vy: rr(4, 16), vz: rr(4, 20), life: rr(0.5, 1.2) }); }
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
      var sig = JSON.stringify(view), fresh = !v || view.key !== key || snap || (still && sig !== seen), wasRes = v && v.res; seen = sig;
      v = view; key = view.key;
      if (!fresh) return;
      if (still) settle = 20; // nothing eases in while the view is still, so let it settle at once
      endBlast(); // a demolition belongs to the reach it happened on
      c = {}; var tg = targets(); NUM.forEach(function (k) { c[k] = tg[k]; });
      var s = SEASON[v.season]; sky = s.sky.slice(); grassC = s.grass.slice(); leafC = s.leaf.slice(); bareK = s.bare; snowK = s.snow; waterC = waterTarget();
      fish.forEach(function (f) { fishRoot.remove(f.m); }); fish = []; flock.forEach(function (b) { scene.remove(b.m); }); flock = [];
      buildGround(); buildPlants(); faceKey = ''; placeWater(); paintGround();
      trees.forEach(function (tr) { tr.g = wantTree(tr); });
      syncFish(true); osprey.mode = 'off'; osprey.m.visible = false; bv.on = 0; heronOn = 0; lastFlood = c.flood;
      if (!userMoved || wasRes !== v.res) { camera('angle'); cs.th = cs.tth; cs.ph = cs.tph; }
    }
    function waterTarget() { return mix(mix([70, 140, 180], [104, 146, 50], v.A * (v.slack ? 0.95 : 0.55)), [150, 108, 62], clamp(v.turb + v.pulse * 0.8, 0, 1)); }
    function event(name, o) {
      if (!v || (still && !(o && o.freeze))) return;
      if (name === 'fishkill') fish.forEach(function (f) { if (f.k === 'salmon' && Math.random() < 0.6) f.dead = 0.01; });
      if (name === 'blast' && (!v.lake || (o && o.lake))) {
        var low = !!(o && o.small); endBlast(); blast = { t: 0, small: low }; if (!low) { c.dam = 1; c.level = brim(); } if (v.lake) c.down = -3; faceKey = '';
        charges.forEach(function (m, k) { m.position.y = low ? -2 + k % 2 * 2.6 : (v.lake ? -2.5 : 2) + k % 2 * 5; m.position.z = low ? Z2 + 1.6 : ZD - 2.4; });
        if (still) settle = 34; // the picture stops just after the charge goes off
        camera('angle'); cs.tth = low ? 0.62 : Math.PI + 0.75; cs.tph = 0.42; cs.th = cs.tth; cs.ph = cs.tph;
      }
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
      wmat.color.copy(col(waterC)); fmat.color.copy(col(mix(waterC, [20, 46, 60], 0.3)));
      wmat.opacity = 0.46 + 0.46 * clamp(c.turb + c.pulse + c.A * 0.8, 0, 1); fmat.opacity = 0.42 + 0.4 * clamp(c.turb + c.pulse + c.A * 0.8, 0, 1);
      dam.visible = c.dam > 0.5; dam.position.y = v.lake ? -5 : 0; dam2.visible = blast && blast.small ? blast.t < 1.2 : !!v.dam2;
      leafM.color.copy(col(leafC)); leafM2.color.copy(col(mix(leafC, [60, 120, 70], 0.25))); firM.color.copy(col(mix([50, 96, 74], [226, 232, 232], snowK * 0.4))); reedM.color.copy(col(mix([96, 146, 70], [176, 160, 96], bareK))); willowM.color.copy(col(mix(mix([124, 154, 92], leafC, 0.35), [150, 130, 100], bareK * 0.5)));
      sun.intensity = 0.85 - snowK * 0.2; hemi.intensity = 0.72 + snowK * 0.1;

      trees.forEach(function (tr) {
        tr.g += (wantTree(tr) - tr.g) * (1 - Math.exp(-dt * 0.5)); tr.m.visible = tr.g > 0.03; if (!tr.m.visible) return;
        tr.m.position.y = ground(tr.x, tr.z) - 0.2; tr.m.scale.setScalar(tr.s * (0.25 + 0.75 * tr.g)); tr.m.rotation.z = Math.sin(t * 1.1 + tr.ph) * 0.03;
        if (tr.leaf) { var q = 1 - bareK * 0.8; tr.leaf.forEach(function (l) { l.scale.copy(l.userData.s).multiplyScalar(q); }); }
      });
      reeds.forEach(function (r) {
        var w = r.z < ZD ? wetUp : wetDown, on = r.pr < c.marsh && w ? 1 : 0; r.g += (on - r.g) * e * 0.5; r.m.visible = r.g > 0.05; if (!r.m.visible || !w) return;
        var x = meander(r.z) + (r.side < 0 ? w[0] - 2.5 + r.off * 0.5 : w[1] + 2.5 - r.off * 0.5), lv = levelAt(r.z);
        r.m.position.set(x, Math.min(ground(x, r.z), lv) + 1.5 * r.g, r.z); r.m.scale.y = 3.2 * r.g; r.m.rotation.z = Math.sin(t * 1.4 + r.ph) * 0.1;
      });
      weeds.forEach(function (w) { var gy = ground(w.x, w.z), on = w.pr < clamp(v.invasive - 0.1, 0, 1) * (v.drained ? 1.5 : 0.7) * (1 - 0.6 * v.riparian) && gy > levelAt(w.z) + 0.6 ? 1 : 0; w.g += (on - w.g) * e * 0.5; w.m.visible = w.g > 0.05; w.m.position.set(w.x, gy - 0.05, w.z); w.m.scale.setScalar(Math.max(0.001, w.g)); });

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

      var prey = fish.filter(function (f) { return !f.dead && (f.k === 'salmon' || f.k === 'trout' || f.k === 'perch'); });
      updateOsprey(dt, prey);
      updateFlock(dt);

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
      clouds.forEach(function (m) { m.position.x += dt * 1.6; if (m.position.x > 100) m.position.x = -100; m.material.opacity = 0.85 * clamp(1 - (cs.ph - 0.3) / 0.3, 0, 1); m.visible = m.material.opacity > 0.02; });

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
      if (v && cw && !document.body.classList.contains('covered')) { if (still) { for (; settle > 0; settle--) update(0.05); cs.th = cs.tth; cs.ph = cs.tph; update(0); } else update(dt); renderer.render(scene, cam); }
      requestAnimationFrame(frame);
    }
    window.addEventListener('resize', resize); resize(); requestAnimationFrame(frame);
    return { is3d: true, blastAge: function () { return blast ? blast.t : null; }, clear: function () { endBlast(); seen = ''; }, setStill: function (on) { still = !!on; if (still) endBlast(); }, set: set, event: event, poke: poke, resize: resize, camera: camera, dragged: function () { var d = wasDrag; wasDrag = false; return d; }, stop: function () { running = false; },
      _debug: function () { return { fish: fish.length, trees: trees.filter(function (x) { return x.g > 0.5; }).length, osprey: osprey.mode, t: t, blast: blast ? blast.t : null, chunks: chunks.length, th: cs.th, ph: cs.ph }; } };
  }
  window.SimRiverScene3D = { create: create, ok: function () { try { var cv = document.createElement('canvas'); return !!(T && (cv.getContext('webgl2') || cv.getContext('webgl'))); } catch (e) { return false; } } };
})();
