/* simRiver screen. All game rules live in engine.js and the animated river
   view in scene.js; this file wires them to the page. */
(function () {
  'use strict';
  var E = window.SimRiver, M = window.SimRiverMonitor, B = window.SimRiverBest, L = window.SimRiverLearn, R = window.SimRiverKlamath, P = E.prepare(R);
  var SAVE_KEY = 'simriver.' + R.id + '.v1';
  var G = { st: null, sel: 'irongate', news: [], report: null, view: 'now', tool: 'inspect', mode: 'restore', method: null, speed: 0, acc: 0, yearSnap: null, reports: {}, openYears: {}, refused: null, coach: 0, undo: [] };
  var $ = function (id) { return document.getElementById(id); };
  var PILLARS = [['form', 'Natural form'], ['water', 'Water quality'], ['life', 'Native community']];
  var DUR = [Infinity, 6, 2.2, 0.7]; // seconds per season at each speed
  var TOOLS = [
    { id: 'inspect', icon: '🔍', name: 'Look' },
    { id: 'remove_dam', icon: '⛏️', name: 'Remove dam', cost: '30–400' },
    { id: 'env_flow', icon: '💧', name: 'Return water' },
    { id: 'plant', icon: '🌳', name: 'Plant banks' },
    { id: 'floodplain', icon: '🏞️', name: 'Floodplain' },
    { id: 'marsh', icon: '🌾', name: 'Marsh' },
    { id: 'runoff', icon: '🚜', name: 'Farm runoff' },
    { id: 'hatchery', icon: '🐟', name: 'Hatchery' },
    { id: 'invasive', icon: '🎣', name: 'Non-natives' }
  ];
  var scene = null;
  if (window.SimRiverScene3D && window.SimRiverScene3D.ok()) { try { scene = window.SimRiverScene3D.create($('scene')); } catch (e) { scene = null; var fresh = $('scene').cloneNode(false); $('scene').parentNode.replaceChild(fresh, $('scene')); } }
  if (!scene) scene = window.SimRiverScene.create($('scene')); // flat side view where 3D drawing is not available
  document.body.classList.toggle('flat', !scene.is3d);

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function money(v) { return '$' + Math.floor(v) + 'M'; }
  function small(v) { return v < 0.95 ? '$' + Math.round(v * 1000) + 'k' : '$' + (Math.round(v * 10) / 10).toFixed(1) + 'M'; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function mix(c1, c2, t) { return [0, 1, 2].map(function (i) { return Math.round(lerp(c1[i], c2[i], t)); }); }
  function rgb(c) { return 'rgb(' + c.join(',') + ')'; }
  function health(v) {
    var lo = [163, 67, 47], mid = [216, 178, 74], hi = [31, 122, 112], t = E.clamp(v / 100);
    return rgb(t < 0.5 ? mix(lo, mid, t * 2) : mix(mid, hi, (t - 0.5) * 2));
  }

  function band(v) { return v < 40 ? 'low' : v < 60 ? 'medium' : 'high'; }
  function bandOf(q) { var a = band(Math.round(q.lo)), b = band(Math.round(q.hi)); return a === b ? a : a + ' to ' + b; }

  /* Settings kept on this device, apart from the saved game. */
  var SET_KEY = 'riverwoven.settings', S = { still: window.matchMedia('(prefers-reduced-motion: reduce)').matches, keys: true, mute: false, vol: 60 };
  try { var kept = JSON.parse(localStorage.getItem(SET_KEY)) || {}; ['still', 'keys', 'mute'].forEach(function (k) { if (typeof kept[k] === 'boolean') S[k] = kept[k]; }); if (kept.vol >= 0 && kept.vol <= 100) S.vol = +kept.vol; } catch (e) { /* defaults */ }
  var NOISE = window.RiverWovenSound ? window.RiverWovenSound.create() : { river: Function(), work: Function(), endWork: Function(), result: Function(), event: Function(), set: Function() };
  function applySound() {
    var off = S.mute || !S.vol; NOISE.set(S.vol / 100, S.mute);
    $('soundBtn').classList.toggle('off', off); $('soundBtn').setAttribute('aria-label', 'Sound, ' + (off ? 'off' : S.vol + '%'));
    document.querySelectorAll('.volume').forEach(function (v) { v.querySelector('input').value = S.vol; v.querySelector('output').textContent = off ? 'Off' : S.vol + '%'; var b = v.querySelector('[data-mute]'); b.textContent = S.mute ? 'Unmute' : 'Mute'; b.setAttribute('aria-pressed', String(S.mute)); });
  }
  function volumeHtml(id) { return '<div class="volume"><label for="' + id + '">Volume</label><input type="range" id="' + id + '" min="0" max="100" step="5" data-vol><output for="' + id + '"></output><button data-mute>Mute</button></div>'; }
  function applyStill() { scene.setStill(S.still); document.body.classList.toggle('still', S.still); $('stillBtn').setAttribute('aria-pressed', String(S.still)); }
  function setSetting(k, v) { S[k] = v; try { localStorage.setItem(SET_KEY, JSON.stringify(S)); } catch (e) { /* this visit only */ } applyStill(); applySound(); }
  function phone() { return window.matchMedia('(max-width: 899px)').matches; }

  /* ---------- explanations (PRD FR-23) ---------- */
  var INFO = {
    form: ['Natural form', 'How close the river is to the shape and behaviour it had before it was re-engineered: open to fish from the ocean, flowing and not impounded, rising and falling with the seasons, moving its sand and gravel, and connected to its floodplain and marshes.'],
    water: ['Water quality', 'Scored on the worst conditions of the past year, because that is what living things have to survive: the warmest water, the lowest oxygen, the heaviest algae and the muddiest flow.'],
    life: ['Native community', 'How much of what belongs here is here: native fish, native plants, aquatic insects and wildlife, each compared with what this reach would naturally hold. Non-native species and hatchery fish count against it.'],
    conn: ['Fish passage', 'Whether fish coming up from the ocean can get into this water. A dam without a working ladder blocks everything above it. Salmon, steelhead and lamprey must reach the sea and return to complete their lives.'],
    free: ['Free-flowing water', 'A reservoir is a different habitat from a river: still, deep, warm at the surface. Most native river species cannot use it; many non-native ones thrive in it.'],
    flow: ['Natural flow', 'The share of the river\'s natural flow left in the channel at the driest time of year. Water taken for irrigation leaves a shallower river that warms faster.'],
    sed: ['Sediment movement', 'A river carries sand and gravel downstream and uses it to build bars and spawning beds. A dam traps all of it, and the river below slowly loses its gravel.'],
    flood: ['Floodplain and marsh', 'Low ground the river can spread onto in high water, and the marshes at the edge of lakes. They cool and filter water, hold phosphorus, and are nurseries for young fish.'],
    temp: ['Temperature', 'Cold water is everything to salmon and trout. Shade, more flow, cold springs and connected floodplains keep water cool; reservoirs, bare banks and low flow warm it. Each reach is judged against its own natural summer temperature.'],
    oxygen: ['Dissolved oxygen', 'Fish breathe oxygen dissolved in water. Cold moving water holds plenty. When algae blooms die and rot, the oxygen is used up; below about 3 mg/L most fish die.'],
    algae: ['Nutrients and algae', 'Phosphorus from farm runoff and drained marsh soils feeds algae. In warm still water, a lake or reservoir, it becomes a blue-green algae bloom that can be toxic. The bloom and the nutrients are carried downstream.'],
    turb: ['Clarity', 'Mud in the water smothers eggs in the gravel and clogs gills. Bare banks leak soil all the time; removing a dam releases decades of stored mud in one pulse that then passes.'],
    fish: ['Native fish', 'The fish that belong in this reach, each compared with its natural abundance. Populations rebuild over generations, so fish respond years after the water improves.'],
    plants: ['Native plants', 'Willow, cottonwood, alder and marsh plants. They shade the water, hold banks together, drop the leaves and insects that feed the stream, and give beaver something to work with.'],
    insects: ['Aquatic insects', 'Mayflies, stoneflies and caddisflies live on the stream bed and are what young fish eat. They need cool, clean, moving, oxygen-rich water, so they are a quick sign of its condition.'],
    wildlife: ['Wildlife', 'Beaver, river otter and osprey. Beaver need streamside trees and wet ground; otter and osprey need fish.'],
    invasive: ['Non-native species', 'Yellow perch, bass and fathead minnow in the water; weeds on bare ground. They eat or crowd out natives, and they do best in the warm still water and disturbed soil that dams and clearing create.'],
    hatch: ['Hatchery fish', 'Hatchery salmon fill a river quickly, but they interbreed with wild fish and weaken the traits that let wild fish survive here. The effect fades over about 12 years after releases stop.'],
    fixed: ['Dams at the head of the river', 'Trinity and Lewiston dams stand near the top of the Trinity River. Fish cannot pass them, they hold back gravel and natural floods, and Lewiston sends water out of the basin.'],
    gT: ['Water temperature', 'This season\'s water temperature. Salmon and trout are stressed above about 20 °C (68 °F) and begin to die above about 24 °C (75 °F).'],
    gDO: ['Dissolved oxygen', 'This season\'s oxygen in the water. Above 7 mg/L is healthy; below 5 is stressful; below 3 kills fish.'],
    gN: ['Nutrients', 'Phosphorus in the water this season. It is not harmful by itself, but it is what algae feed on.'],
    gA: ['Algae', 'How much algae is in the water this season. Heavy growth in still water is a blue-green algae bloom.'],
    gTb: ['Clarity', 'How much mud is suspended in the water this season.'],
    gQ: ['Flow', 'This season\'s flow as a share of what the river would carry in an average year with nothing taken out.'],
    chinook: ['Chinook salmon', 'The largest Pacific salmon and the heart of the Klamath run. Adults return from the ocean in spring and fall to spawn in gravel; they once reached the rivers above Upper Klamath Lake.'],
    coho: ['Coho salmon', 'Smaller than Chinook and more sensitive to warm water. Young coho spend a full year in fresh water and depend on side channels, beaver ponds and cool creeks. Listed as threatened here.'],
    steelhead: ['Steelhead', 'Rainbow trout that go to sea. Strong swimmers that use small, steep tributaries, and often the first to explore reopened water.'],
    lamprey: ['Pacific lamprey', 'An ancient jawless fish that also migrates to the ocean and back. Young lamprey live for years buried in fine sediment. An important food fish for the tribes of the river.'],
    sucker: ["C'waam and Koptu", "Lost River sucker and shortnose sucker, called C'waam and Koptu by the Klamath Tribes. They live for decades in Upper Klamath Lake and are found nowhere else. Adults still spawn, but with the marshes gone and the lake turning toxic each summer, almost no young survive. Both are endangered."],
    redband: ['Redband trout', 'The native rainbow trout of the upper basin, adapted to warmer water than most trout. They move between the lake, the rivers and cold spring creeks.']
  };

  /* ---------- game state ---------- */
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (s && s.st && s.st.v === 1 && s.st.river === R.id) { G.st = s.st; G.sel = s.sel || G.sel; G.news = s.news || []; G.reports = s.reports || {}; G.coach = s.coach || 0; M.ensure(G.st, R); return true; }
    } catch (e) { /* no save */ }
    return false;
  }
  var saved = false;
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ st: G.st, sel: G.sel, news: G.news.slice(0, 40), reports: G.reports, coach: G.coach })); saved = true; } catch (e) { saved = false; /* storage full or blocked */ } }
  function newGame() {
    G.st = E.newGame(R, (Date.now() ^ (Math.random() * 1e9)) >>> 0);
    M.ensure(G.st, R);
    G.news = []; G.reports = {}; G.openYears = {}; G.refused = null; G.undo = []; G.coach = 1; G.nudge = false; G.view = 'now'; G.sel = 'irongate'; G.tool = 'inspect'; G.mode = 'restore'; G.method = null; G.speed = 0; G.acc = 0; closeField();
    G.yearSnap = E.snapshot(G.st, R);
    save(); render(true);
  }
  function startSt() { return { dams: {}, nodes: G.st.start.nodes, seed: G.st.seed, t: 0 }; }
  function usable(type, id) {
    var list = E.actionsFor(G.st, R, id).filter(function (a) { return a.type === type; });
    return { list: list, ok: list.filter(function (a) { return a.enabled; }) };
  }

  /* ---------- top bar and clock ---------- */
  function budgetAmount(value) {
    var thousands = Math.round(Math.max(0, value) * 1000);
    return thousands === 0 ? '$0' : thousands < 1000 ? '$' + thousands + 'k' : '$' + thousands / 1000 + 'M';
  }
  function budgetSummary(name, total, left) {
    var spent = Math.max(0, total - left), percent = total > 0 ? E.clamp(spent / total) * 100 : 0;
    return '<div class="budget-summary"><div class="budget-heading"><b>' + name + '</b><span>' + budgetAmount(total) + ' total</span></div>' +
      '<div class="budget-track" aria-hidden="true"><span style="width:' + percent.toFixed(2) + '%"></span></div>' +
      '<div class="budget-amounts"><span>Spent <b>' + budgetAmount(spent) + '</b></span><span>Left <b>' + budgetAmount(left) + '</b></span></div></div>';
  }
  function renderTop(sc) {
    var W = E.when(R, G.st.t), yt = E.yearType(R, G.st.seed, W.year);
    $('when').textContent = W.seasonName + ' ' + W.year;
    $('yeartype').textContent = G.st.over ? 'Game over' : yt === 'normal' ? '' : E.YEAR_TYPES[yt].label.replace(/^an? /, '');
    $('yeartype').className = 'yt ' + yt;
    var projectsTotal = R.startBudget + (W.year - R.startYear) * R.annualBudget;
    $('budgetBox').innerHTML = budgetSummary('Projects', projectsTotal, G.st.budget) + budgetSummary('Monitoring', M.yearly(R), G.st.mon.budget);
    var scores = $('scores');
    PILLARS.forEach(function (p, index) {
      var score = scores.children[index];
      if (!score) {
        score = document.createElement('div');
        score.className = 'score';
        score.tabIndex = 0;
        score.setAttribute('role', 'group');
        score.setAttribute('aria-label', p[1]);
        score.dataset.tip = INFO[p[0]][1];
        score.setAttribute('aria-description', score.dataset.tip);
        scores.appendChild(score);
      }
      var q = sc.basin[p[0]], v = q.v, t = R.targets[p[0]], lo = Math.round(q.lo), hi = Math.round(q.hi), st = bandOf(q) + ', ' + (q.lo >= t ? 'target met' : q.hi >= t ? 'may meet target ' + t : 'target ' + t);
      score.innerHTML = '<span class="k">' + p[1] + '</span><b>' + (hi - lo < 2 ? Math.round(v) : lo + '–' + hi) + '</b>' + range(q, t) +
        '<span class="tg' + (q.lo >= t ? ' met' : '') + '">' + st + '</span>';
    });
    renderSpeed();
  }
  // a likely range: solid up to the low end, hatched to the high end
  function range(q, t) {
    return '<span class="bar"><i style="width:' + q.lo.toFixed(1) + '%;background:' + health(q.v) + '"></i><i class="maybe" style="left:' + q.lo.toFixed(1) + '%;width:' + (q.hi - q.lo).toFixed(1) + '%;color:' + health(q.v) + '"></i>' + (t ? '<em style="left:' + t + '%" title="Target ' + t + '"></em>' : '') + '</span>';
  }
  function renderSpeed() {
    Array.prototype.forEach.call(document.querySelectorAll('#timebar [data-speed]'), function (b) {
      b.setAttribute('aria-pressed', String(+b.dataset.speed === G.speed)); b.disabled = G.st.over;
    });
  }
  function setSpeed(s) { if (G.st.over) s = 0; G.speed = s; if (s) G.lastSpeed = s; if (!s) G.acc = 0; renderSpeed(); if (s) G.nudge = false; renderNudge(); }
  /* Work done while time is stopped changes nothing yet: say so, beside Play. */
  function renderNudge() {
    var on = !!G.nudge && !G.speed && !G.holding && !demo && !G.st.over, el = $('nudge'), had = el.contains(document.activeElement);
    document.body.classList.toggle('nudging', on);
    if (on === !!el.firstChild) return;
    el.innerHTML = on ? '<div><span><b>Time is paused.</b> Press Play to see what your work does.</span><button class="nudge-play" data-speed="1">▶ Play</button><button class="nudge-close" data-nudgeclose aria-label="Dismiss">×</button></div>' : '';
    if (had && !on) $('timebar').querySelector('[data-speed="' + (G.speed || 1) + '"]').focus({ preventScroll: true });
  }

  /* ---------- map: built once, then updated in place ---------- */
  var MAP_LANDMARKS = ['sprague', 'ukl', 'shasta', 'middle', 'trinity', 'lower'];
  var MAP_LABELS = { sprague: 'Sprague', williamson: 'Williamson', boyle: 'J.C. Boyle', copco: 'Copco', irongate: 'Iron Gate' };
  function pathD(points) {
    return points.reduce(function (path, end, index) {
      if (!index) return 'M' + end.join(' ');
      var start = points[index - 1], prior = points[Math.max(0, index - 2)], next = points[Math.min(points.length - 1, index + 1)];
      var control = [start[0] + (end[0] - prior[0]) / 8, start[1] + (end[1] - prior[1]) / 8,
        end[0] - (next[0] - start[0]) / 8, end[1] - (next[1] - start[1]) / 8];
      return path + ' C' + control.concat(end).join(' ');
    }, '');
  }
  function buildMap() {
    var m = R.map, coast = m.coast.map(function (p) { return 'L' + p.join(' '); }).join(' '), h = '';
    h += '<defs><linearGradient id="map-land-wash" x2="0" y2="1"><stop stop-color="#edf0df"/><stop offset="1" stop-color="#dce8dc"/></linearGradient>' +
      '<linearGradient id="map-water-wash"><stop stop-color="#a8c6d0"/><stop offset="1" stop-color="#c8dce0"/></linearGradient></defs>';
    h += '<rect x="0" y="-12" width="1080" height="712" fill="url(#map-land-wash)"/>';
    h += '<path fill="url(#map-water-wash)" d="M0 -12 L60 -12 ' + coast + ' L0 700 Z"/>';
    h += '<path class="map-coast" d="M60 -12 ' + coast + '"/>';
    h += '<line class="stateline" x1="60" x2="1080" y1="' + m.stateLine + '" y2="' + m.stateLine + '"/>';
    m.places.forEach(function (p) {
      var rotation = p.rotate ? ' text-anchor="middle" transform="rotate(' + p.rotate + ' ' + p.x + ' ' + p.y + ')"' : '';
      h += '<text class="place ' + p.cls + '" x="' + p.x + '" y="' + p.y + '"' + rotation + '>' + esc(p.name) + '</text>';
    });
    h += '<g class="map-north" transform="translate(127 30)" aria-hidden="true"><text x="0" y="17" text-anchor="middle">N</text><path d="M0 29 L-10 56 L0 50 L10 56 Z"/></g>';
    R.nodes.forEach(function (n, ni) {
      var d = pathD(n.path), wide = n.type === 'main' ? 15 : n.type === 'lake' ? 12 : 9;
      h += '<g class="node" data-node="' + n.id + '" tabindex="0" role="button"><title>' + esc(n.name) + '</title>';
      if (n.lake) {
        h += '<ellipse class="halo" cx="' + n.lake[0] + '" cy="' + n.lake[1] + '" rx="' + (n.lake[2] + 8) + '" ry="' + (n.lake[3] + 8) + '" stroke-width="3"/>';
        h += '<ellipse class="lakebed" cx="' + n.lake[0] + '" cy="' + n.lake[1] + '" rx="' + n.lake[2] + '" ry="' + n.lake[3] + '"/>';
        h += '<ellipse class="lakefill fillc" cx="' + n.lake[0] + '" cy="' + n.lake[1] + '" rx="' + n.lake[2] + '" ry="' + n.lake[3] + '"/>';
      } else {
        h += '<path class="halo" d="' + d + '" stroke-width="' + (wide + 14) + '"/>';
        h += '<path class="edge" d="' + d + '" stroke-width="' + (wide + 4) + '"/>';
        h += '<path class="riv strokec" d="' + d + '" stroke-width="' + wide + '"/>';
        h += '<path class="flowdash" d="' + d + '" stroke-width="' + Math.max(2, wide - 9) + '"/>';
        h += '<path class="mud" d="' + d + '" stroke-width="' + (wide - 4) + '"/>';
        var rev = pathD(n.path.slice().reverse()), dur = (n.type === 'main' ? 9 : 7) + ni % 3;
        for (var k = 0; k < 3; k++) h += '<circle class="mfish" r="' + (n.type === 'main' ? 5 : 4) + '"><animateMotion dur="' + dur + 's" begin="-' + (k * dur / 3).toFixed(1) + 's" repeatCount="indefinite" path="' + rev + '"/></circle>';
      }
      h += '<path class="hit" d="' + d + '" stroke-width="46"/>';
      h += '</g>';
    });
    R.nodes.forEach(function (n) {
      n.dams.forEach(function (dm, i) {
        var a = n.path[dm.upper ? 0 : n.path.length - 2], b = n.path[dm.upper ? 1 : n.path.length - 1], t = dm.upper ? (dm.low ? 0.5 : 0.12) : 1 - i * 0.45;
        var x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI + 90;
        h += '<g transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + ang.toFixed(0) + ')" class="dam' + (dm.removable ? '' : ' fixed') + '" data-dam="' + dm.id + '"><title>' + esc(dm.name) + '</title><rect x="-15" y="-4" width="30" height="8" rx="1.5"/></g>';
      });
    });
    R.nodes.forEach(function (n) {
      var label = MAP_LABELS[n.id] || n.name.replace(' and Klamath Project', '').replace(' and wetlands', '').replace(' and estuary', '');
      h += '<text class="lbl" data-lbl="' + n.id + '" data-node="' + n.id + '" aria-hidden="true" x="' + n.label[0] + '" y="' + n.label[1] + '" text-anchor="' + (n.label[2] || 'start') + '">' + esc(label) + '</text>';
    });
    R.nodes.forEach(function (n) { // how many monitoring programs run here
      var c = n.lake ? [n.lake[0], n.lake[1]] : n.path[Math.floor((n.path.length - 1) / 2)], d = n.lake ? c : n.path[Math.floor((n.path.length - 1) / 2) + 1], x = (c[0] + d[0]) / 2, y = (c[1] + d[1]) / 2;
      h += '<g class="eye" data-eye="' + n.id + '" transform="translate(' + x + ' ' + y + ')"><circle r="12"/><text y="5" text-anchor="middle"></text></g>';
    });
    $('map').innerHTML = h;
    $('chips').innerHTML = P.order.map(function (id) { return '<span role="listitem"><button class="chip" data-node="' + id + '"><i></i>' + esc(P.byId[id].name) + '</button></span>'; }).join('');
  }
  function fitLabels() { // keep every name inside the map, whatever size it is drawn at
    $('map').querySelectorAll('.lbl').forEach(function (t) {
      t.removeAttribute('transform'); var b = t.getBBox(), dx = Math.min(0, 1072 - b.x - b.width) || Math.max(0, 8 - b.x);
      if (b.width && dx) t.setAttribute('transform', 'translate(' + dx.toFixed(1) + ' 0)');
    });
  }
  window.addEventListener('resize', fitLabels);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitLabels);
  function renderMap(sc) {
    var mon = G.mode === 'monitor' && G.method, armed = mon || (G.mode === 'restore' && G.tool !== 'inspect');
    $('mapbox').classList.toggle('armed', armed);
    R.nodes.forEach(function (n) {
      var g = $('map').querySelector('g.node[data-node="' + n.id + '"]'), s = sc.nodes[n.id], x = G.st.nodes[n.id], col = health(s.overall);
      var selected = n.id === G.sel;
      var can = armed && (mon ? !M.find(G.st, n.id, G.method) : usable(G.tool, n.id).ok.length > 0);
      g.setAttribute('class', 'node' + (selected ? ' sel' : '') + (armed ? (can ? ' can' : ' cant') : '') + (E.slack(G.st, R, n.id) ? ' still' : '') + (x.w.pulse > 0.15 ? ' muddy' : ''));
      g.setAttribute('aria-label', n.name + ', health ' + Math.round(s.overall) + ', ' + band(Math.round(s.overall)));
      g.setAttribute('aria-pressed', String(selected));
      var f = g.querySelector('.fillc'), r = g.querySelector('.strokec');
      if (f) { f.setAttribute('fill', col); var lv = 0.5 + 0.5 * E.lakeLevel(x); f.setAttribute('rx', n.lake[2] * lv); f.setAttribute('ry', n.lake[3] * lv); } if (r) r.setAttribute('stroke', col);
      var sea = ['chinook', 'coho', 'steelhead', 'lamprey'].filter(function (sp) { return n.species.indexOf(sp) >= 0; });
      var mean = sea.length ? sea.reduce(function (a, sp) { return a + known(n.id, sp); }, 0) / sea.length : 0;
      var eye = $('map').querySelector('[data-eye="' + n.id + '"]'), np = G.st.mon.programs.filter(function (p) { return p.node === n.id; }).length;
      eye.style.display = np ? '' : 'none'; eye.querySelector('text').textContent = np;
      Array.prototype.forEach.call(g.querySelectorAll('.mfish'), function (c, i) { c.style.display = mean > [0.02, 0.2, 0.45][i] ? '' : 'none'; });
      $('map').querySelector('[data-lbl="' + n.id + '"]').setAttribute('class', 'lbl' + (MAP_LANDMARKS.indexOf(n.id) >= 0 ? ' landmark' : '') + (selected ? ' sel' : ''));
      var chip = $('chips').querySelector('[data-node="' + n.id + '"]');
      chip.className = 'chip' + (n.id === G.sel ? ' sel' : '') + (armed ? (can ? ' can' : ' cant') : '');
      chip.setAttribute('aria-pressed', String(selected)); chip.firstChild.style.background = col;
      n.dams.forEach(function (dm) {
        var d = $('map').querySelector('[data-dam="' + dm.id + '"]'), gone = !!G.st.dams[dm.id];
        d.setAttribute('class', 'dam' + (gone ? ' gone' : '') + (dm.removable ? '' : ' fixed'));
        d.querySelector('title').textContent = dm.name + (gone ? ' (removed ' + G.st.dams[dm.id] + ')' : '');
      });
    });
    fitLabels();
  }

  /* What the player knows about a species: nothing until something finds it. */
  function known(id, sp, first) { var o = G.st.mon.obs[id], p = (first ? o.first.pop : o.pop)[sp]; return p ? p.v : 0; }

  /* ---------- the river view ---------- */
  function viewOf(n, st, mode) {
    var x = st.nodes[n.id], w = x.w, a = E.annual(x, n), res = E.reservoir(st, R, n.id), lake = n.type === 'lake';
    var sea = ['chinook', 'coho', 'steelhead'].filter(function (sp) { return n.species.indexOf(sp) >= 0; });
    var salmon = sea.length ? sea.reduce(function (s, sp) { return s + known(n.id, sp, mode === 'start'); }, 0) / sea.length : 0;
    var dam = n.dams.filter(function (d) { return d.reservoir && !st.dams[d.id]; })[0];
    var view = {
      key: n.id + ':' + mode, seedN: R.nodes.indexOf(n) * 13, lake: lake, res: res, drained: !!x.drained, slack: !!(lake || res),
      flowRel: w.flowRel, A: w.A, turb: E.clamp((w.Tb - 0.2) / 0.8), pulse: E.clamp(w.pulse), riparian: x.riparian, ripT: x.ripT,
      flood: x.flood, marsh: x.marsh, invasive: x.invasive, salmon: salmon, lamprey: known(n.id, 'lamprey', mode === 'start'), trout: known(n.id, 'redband', mode === 'start'), sucker: known(n.id, 'sucker', mode === 'start'),
      insects: x.insects, wild: x.wild, season: mode === 'start' ? (R.startSeason || 0) : E.when(R, G.st.t).season
    };
    var low = n.dams.filter(function (d) { return d.low && !d.upper; })[0]; // a dam with no lake of its own
    view.dam2 = !!low && (!st.dams[low.id] || (mode !== 'start' && !!demo && demo.list.slice(demo.i + 1).some(function (b) { return b.dam === low.id; })));
    view.lakeDam = n.dams.some(function (d) { return d.holdsLake && !st.dams[d.id]; }); view.lakeLow = Math.round((1 - E.lakeLevel(x)) * 100) / 100;
    var looked = Object.keys(mode === 'start' ? G.st.mon.obs[n.id].first.pop : G.st.mon.obs[n.id].pop).length > 0;
    var what = lake ? (view.lakeLow ? 'What is left of the lake, with no dam or rock sill to hold it' : 'A shallow natural lake, held up by Link River Dam') : res ? 'Reservoir behind ' + dam.name : x.drained ? 'The river back in its old channel, crossing the drained reservoir bed' : 'Free-flowing river';
    var notes = [];
    if (w.pulse > 0.15) notes.push('brown with released mud');
    else if (view.slack && w.A > 0.6) notes.push('blue-green algae bloom');
    else if (w.A > 0.3) notes.push('green with algae');
    if (!lake && !res && w.flowRel < 0.55) notes.push('running low');
    if (x.drained && x.riparian < 0.4) notes.push('bare mud on the old lake bed');
    var ox = G.st.mon.obs[n.id].gauges.DO; if (mode !== 'start' && ox && ox.v < 3.5) notes.push('too little oxygen for most fish');
    if (!looked) notes.push('no one has looked for fish here yet');
    view.caption = what + (notes.length ? ': ' + notes.join(', ') : '') + '.';
    return view;
  }
  function renderScene(snap) {
    var n = P.byId[G.sel], old = G.view === 'start', v = viewOf(n, old ? startSt() : G.st, G.view);
    scene.set(v, snap); NOISE.river({ flow: v.flowRel, slack: v.slack, wild: v.wild, season: v.season });
    $('reachName').textContent = n.name;
    $('reachCap').textContent = v.caption;
    Array.prototype.forEach.call(document.querySelectorAll('#viewtoggle button'), function (b) { tabState(b, b.dataset.view === G.view); });
  }

  function tabState(b, on) { b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }

  /* ---------- tools ---------- */
  var NOPE = { remove_dam: 'There is no dam on this reach.', env_flow: 'No water is taken out of this reach.', floodplain: 'This reach has no floodplain to reconnect.', marsh: 'There is no fringe marsh here to restore.', runoff: 'Little farm runoff enters here.', hatchery: 'Salmon do not belong in this reach.', plant: 'Nothing to plant here.', invasive: 'Few non-native species here.' };
  /* Why a tool cannot be used on the selected reach. poor: only the money is missing. */
  function blocked(type) {
    if (type === 'inspect') return null;
    var u = usable(type, G.sel); if (u.ok.length) return null;
    var a = u.list.filter(function (x) { return x.dam && !x.done; })[0] || u.list[0], why = a ? a.why : NOPE[type];
    return { why: why, poor: /^Costs/.test(why) };
  }
  function restoreTip(id) {
    var lesson = L.LESSONS[id];
    return lesson ? lesson.what + '\n\nHelps: ' + lesson.helps + '\nTiming: ' + lesson.time + '\nWatch out: ' + lesson.watch : 'Inspect a reach and its available readings.';
  }
  function monitorDescription(method) {
    return method.desc + ' ' + (method.season === null ? 'Reports every season.' : 'Goes out every ' + E.SEASONS[method.season].toLowerCase() + '.');
  }
  function toolButton(attr, id, t, cost, on, cls, tip, reason) {
    var description = esc(reason ? reason + '\n\n' + tip : tip);
    return '<button class="tool ' + cls + '" ' + attr + '="' + id + '" aria-pressed="' + on + '"' + (cls === 'xed' ? ' aria-disabled="true"' : '') +
      ' data-tip="' + description + '" aria-description="' + description + '"' + (reason ? ' data-blocked-reason="' + esc(reason) + '"' : '') +
      '><span class="ic" aria-hidden="true">' + t.icon + '</span><span class="nm">' + t.name + '</span><span class="ct">' + (cost || '&nbsp;') + '</span></button>';
  }
  function renderTools() {
    var n = P.byId[G.sel], h, mon = G.mode === 'monitor';
    Array.prototype.forEach.call(document.querySelectorAll('#modes [data-mode]'), function (b) { tabState(b, b.dataset.mode === G.mode); });
    if (mon) {
      $('tools').innerHTML = Object.keys(M.METHODS).map(function (id) { var t = M.METHODS[id], run = M.find(G.st, G.sel, id); return toolButton('data-method', id, t, run ? 'running' : small(t.vol || t.pro) + (t.vol ? '+' : '') + '/yr', G.method === id, run ? 'running' : '', monitorDescription(t)); }).join('');
      $('toolhint').innerHTML = refusedNote() + undoNote() + monitorHint(n); return renderSheet(monitorSheet(n));
    }
    $('tools').innerHTML = TOOLS.map(function (t) {
      var cost = t.cost || (E.ACTIONS[t.id] && E.ACTIONS[t.id].cost), no = blocked(t.id);
      return toolButton('data-tool', t.id, t, cost ? '$' + cost + 'M' : '', G.tool === t.id, no ? (no.poor ? 'short' : 'xed') : '', restoreTip(t.id), no && no.why);
    }).join('');
    var touch = !window.matchMedia('(hover: hover)').matches;
    h = refusedNote() + undoNote() + (G.tool !== 'inspect' ? '' : '<span class="pickline"><b>Pick a tool</b> to use on ' + esc(n.name) + '. ' + (touch ? 'Tap' : 'Hover over') + ' a tool to see what it does and whether it can be used here.</span>');
    $('toolhint').innerHTML = h + (G.tool === 'inspect' ? pendingDams(n) : '');
    renderSheet(G.tool === 'inspect' ? '' : restoreSheet(n));
  }
  /* The chosen tool, or the chosen measurement, over the river it will act on. */
  function sheetHead(icon, title) { return '<div class="sheet-head"><h3 id="sheetTitle" tabindex="-1"><span aria-hidden="true">' + icon + '</span> ' + esc(title) + '</h3><button class="sheet-close" data-untool aria-label="Close ' + esc(title) + '">×</button></div>'; }
  function restoreSheet(n) {
    var u = usable(G.tool, G.sel), a = u.ok[0] || u.list[0], t = TOOLS.filter(function (x) { return x.id === G.tool; })[0], les = L.LESSONS[G.tool], old = G.view === 'start', can = u.ok.length && !G.st.over && !old;
    var h = sheetHead(t.icon, a ? a.label.replace(/^Remove .*/, 'Remove dam') : t.name) + '<div class="sheet-body" tabindex="0" role="group" aria-label="What it does"><p>' + (a ? esc(u.ok.length > 1 && u.ok[0].desc !== u.ok[1].desc ? u.ok.map(function (x) { return x.label.replace('Remove ', ''); }).join(' and ') + ' both stand here. Press Apply to see what each would do, and choose.' : a.desc) : '') + '</p>' +
      '<div class="facts" id="facts"' + (more() ? '' : ' hidden') + '><div><b>Helps</b> ' + esc(les.helps) + '</div><div><b>How long</b> ' + esc(les.time) + '</div><div><b>Watch out</b> ' + esc(les.watch) + '</div></div>' + pendingDams(n) + '</div>';
    var why = old ? 'Switch to Now to work on the river.' : u.ok.length ? '' : (blocked(G.tool) || {}).why || '', last = topUndo();
    return h + '<div class="sheet-foot">' + coachHtml(3) + '<button class="undo more" data-more aria-expanded="' + more() + '" aria-controls="facts">' + (more() ? 'Less' : 'More') + '</button>' + (why ? '<span class="no">' + esc(why) + '</span>' : '') + (last ? '<button class="undo" data-undo>Undo ' + esc(last.short) + '</button>' : '') +
      '<button class="apply" data-apply' + (can ? '' : ' disabled') + '>Apply to ' + esc(n.name) + (u.ok.length && G.tool !== 'remove_dam' ? ' · ' + money(u.ok[0].cost) : '') + '</button></div>';
  }
  function more() { return G.more === undefined ? phone() : G.more; } // a phone's sheet has the room
  function pendingDams(n) {
    return G.st.over ? '' : G.st.pending.filter(function (p) { return p.node === n.id; }).map(function (p) {
      var d = n.dams.filter(function (x) { return x.id === p.dam; })[0], W = E.when(R, p.at);
      return '<p class="pending"><span>' + esc(d.name) + ' comes out in ' + W.seasonName.toLowerCase() + ' ' + W.year + '.</span> <button class="undo" data-canceldam="' + d.id + '">Cancel removal, get ' + money(d.cost) + ' back</button></p>';
    }).join('');
  }
  function renderSheet(html) {
    var el = $('sheet'), body = el.querySelector('.sheet-body'), top = body ? body.scrollTop : 0, was = el.dataset.key, key = G.mode + ':' + (G.mode === 'monitor' ? G.method : G.tool);
    el.innerHTML = html; el.hidden = !html; el.dataset.key = html ? key : ''; document.body.classList.toggle('sheet-open', !!html);
    body = el.querySelector('.sheet-body'); if (body && was === key) body.scrollTop = top;
    document.documentElement.style.setProperty('--sheet-h', (html ? el.offsetHeight : 0) + 'px');
    placeCoach();
  }
  function refusedNote() {
    if (!G.refused || G.refused.node !== G.sel) return '';
    var t = TOOLS.filter(function (x) { return x.id === G.refused.tool; })[0], no = blocked(t.id);
    return no ? '<p class="refused"><b>' + t.name + ':</b> ' + esc(no.why) + '</p>' : '';
  }

  /* ---------- taking things back ---------- */
  function topUndo() { var u = G.undo[G.undo.length - 1]; return u && u.t === G.st.t && !G.st.over ? u : null; }
  function undoNote() { var u = topUndo(); return u && (G.mode === 'monitor' ? !G.method : G.tool === 'inspect') ? '<p class="undoline"><button class="undo" data-undo>Undo ' + esc(u.short) + '</button> <span>until the season ends</span></p>' : ''; }
  function undoLast() {
    var u = topUndo(); if (!u) return;
    G.undo.pop(); NOISE.event('undo'); if (!topUndo()) G.nudge = false;
    if (u.stopped) { M.resume(G.st, u.stopped); toast(M.METHODS[u.stopped.method].name + ' is running again.', 'mon'); }
    else {
      var r = E.unact(G.st, u.mark, u.cost); if (!r.ok) return toast(r.why, 'warn');
      if (u.pop) { var pop = G.st.mon.obs[u.mark.node].pop; Object.keys(pop).forEach(function (sp) { if (pop[sp].how !== 'released') return; if (u.pop[sp]) pop[sp] = u.pop[sp]; else delete pop[sp]; }); }
      G.news = G.news.filter(function (x) { return x.uid !== u.uid; });
      toast('Undone. ' + money(r.refund) + ' is back in the budget.', 'act');
    }
    save(); render();
  }
  function cancelDam(id) {
    var r = E.cancelDam(G.st, R, id); if (!r.ok) return toast(r.why, 'warn');
    G.undo = G.undo.filter(function (u) { return !(u.mark && u.mark.dam === id); });
    G.news.unshift({ type: 'act', action: 'remove_dam', node: r.node, when: E.when(R, G.st.t).year, text: 'Removal of ' + r.name + ' cancelled.' });
    toast('Removal of ' + r.name + ' cancelled. ' + money(r.refund) + ' is back in the budget.', 'act');
    save(); render();
  }

  /* ---------- first-game hints: one at a time, beside the thing they name ---------- */
  var COACH = { 1: ['coachMap', 'Pick a reach to begin.', 'Click a river or lake on the map.'], 2: ['coachTools', 'Now pick a tool.', 'Or open Monitor to measure the water first.'], 3: ['', 'Use the green button.', 'It does the work on this reach.'] };
  function coachHtml(step) {
    if (G.coach !== step || G.st.over) return '';
    var c = COACH[step], small1 = step === 1 && phone();
    return '<div class="coach" role="note"><span><b>' + c[1] + '</b> ' + (small1 ? 'The map is further down the page.' : c[2]) + '</span>' + (small1 ? '<button data-showmap>Show map</button>' : '') + '<button data-coachskip>Skip tips</button></div>';
  }
  function placeCoach() {
    var at = COACH[G.coach] && (G.coach === 1 && phone() ? 'coachTop' : COACH[G.coach][0]);
    ['coachMap', 'coachTools', 'coachTop'].forEach(function (id) { var h = id === at ? coachHtml(G.coach) : ''; if ($(id).dataset.on !== h) { $(id).innerHTML = h; $(id).dataset.on = h; } });
    document.body.dataset.coach = G.coach || '';
  }
  function coach(step) { G.coach = step; save(); render(); }

  /* ---------- monitoring ---------- */
  function ago(t) { var y = Math.round((G.st.t - t) / 4 * 2) / 2; return y < 0.5 ? (G.st.t === t ? 'now' : 'last season') : y < 1 ? 'half a year ago' : Math.floor(y) + (Math.floor(y) === 1 ? ' year ago' : ' years ago'); }
  function spark(p) {
    var a = p.trend; if (a.length < 2) return '<span class="spark none">first reading</span>';
    var lo = Math.min.apply(null, a.map(function (d) { return d[1]; })), hi = Math.max.apply(null, a.map(function (d) { return d[1]; })), t0 = a[0][0], t1 = a[a.length - 1][0];
    if (hi - lo < 0.02) { hi += 0.05; lo -= 0.05; }
    var pt = function (d) { return ((d[0] - t0) / (t1 - t0) * 76 + 2).toFixed(1) + ' ' + (20 - (d[1] - lo) / (hi - lo) * 16).toFixed(1); };
    return '<svg class="spark" viewBox="0 0 80 24" aria-label="Trend since the first reading"><path d="M' + a.map(pt).join(' L') + '"/><circle cx="' + pt(a[a.length - 1]).split(' ')[0] + '" cy="' + pt(a[a.length - 1]).split(' ')[1] + '" r="2.6"/></svg>';
  }
  function progRow(p, withNode) {
    return '<li><span class="ic">' + M.METHODS[p.method].icon + '</span><span class="pt"><b>' + M.METHODS[p.method].name + (withNode ? ', <button class="link" data-node="' + p.node + '" data-look>' + esc(P.byId[p.node].name) + '</button>' : '') + '</b><small>' + (p.crew === 'vol' ? 'Volunteers' : 'Professionals') + ', ' + small(p.cost) + ' a year. ' + esc(p.last.seasonName + ' ' + p.last.year + ': ' + p.last.headline) + '</small></span>' + spark(p) + '<span class="pb"><button class="alt" data-stop="' + p.id + '" aria-label="Stop ' + M.METHODS[p.method].name + ' in ' + esc(P.byId[p.node].name) + '">Stop</button><button data-watch="' + p.id + '" aria-label="Watch ' + M.METHODS[p.method].name + ' in ' + esc(P.byId[p.node].name) + '">Watch</button></span></li>';
  }
  function monitorHint(n) {
    var all = G.st.mon.programs, id = G.method, h = id ? '' : '<span class="pickline"><b>Pick something to measure</b> on ' + esc(n.name) + '. It starts with a reading straight away, then repeats by itself every year. Measure <b>before</b> you change the river, or you cannot show what the change did.</span>';
    var others = all.filter(function (p) { return !(id && p.node === n.id && p.method === id); });
    if (others.length) h += '<h4>Running programs</h4><ul class="progs">' + others.map(function (p) { return progRow(p, true); }).join('') + '</ul>';
    return h;
  }
  function monitorSheet(n) {
    var id = G.method; if (!id) return '';
    var m = M.METHODS[id], run = M.find(G.st, n.id, id), past = M.past(G.st, n.id, id), last = topUndo();
    var h = sheetHead(m.icon, m.name) + '<div class="sheet-body" tabindex="0" role="group" aria-label="What it measures"><p>' + esc(monitorDescription(m)) + '</p>';
    if (past) h += '<p class="pastline">Stopped, but its ' + past.trend.length + (past.trend.length === 1 ? ' reading is' : ' readings are') + ' kept. Start again to add to them. ' + spark(past) + '</p>';
    if (run) h += '<ul class="progs">' + progRow(run) + '</ul>';
    h += '</div><div class="sheet-foot">' + coachHtml(3);
    if (last) h += '<button class="undo" data-undo>Undo ' + esc(last.short) + '</button>';
    if (!run) {
      h += '<div class="crews">';
      ['vol', 'pro'].forEach(function (c) {
        var k = M.cost(id, c), can = M.canStart(G.st, R, n.id, id, c), err = M.ERR[id] && M.ERR[id][c];
        if (c === 'vol' && k === null) { h += '<span class="crew off"><b>Citizen scientists</b><small>' + (id === 'fish' ? 'Handling protected fish needs a licensed crew.' : 'Setting up a gauge needs a hydrologist.') + '</small></span>'; return; }
        h += '<button class="crew" data-start="' + c + '"' + (can.ok ? '' : ' disabled') + '><b>' + (c === 'pro' ? '🧑‍🔬 Professional crew' : '🧑‍🤝‍🧑 Citizen scientists') + '</b><span>' + small(k) + ' a year</span><small>' + (can.ok ? (id === 'edna' ? (c === 'pro' ? 'Finds even rare animals. ' : 'Can miss rare animals. ') : '') + 'Accurate to about ±' + Math.round(err * 100) + ' points' : esc(can.why)) + '</small></button>';
      });
      h += '</div>';
    }
    return h + '</div>';
  }
  function startProgram(crew) {
    var r = M.start(G.st, R, G.sel, G.method, crew);
    if (!r.ok) return toast(r.why, 'warn');
    G.view = 'now'; G.coach = 0; G.nudge = !G.speed;
    file(r.result, true); save(); render(); showField(r.result, false);
  }
  function file(res, quiet) { // put a result in the news
    var m = M.METHODS[res.method], text = m.name + ' in ' + res.nodeName + ': ' + res.headline + '.';
    G.news.unshift({ type: 'mon', method: res.method, node: res.node, when: res.year, text: text, watch: res.id });
    res.found.forEach(function (sp) { if (!E.SPECIES[sp]) return; var above = E.SPECIES[sp].sea && G.st.blocked[res.node]; var s = 'First ' + E.SPECIES[sp].name + ' found in ' + res.nodeName + (above ? ', above where a dam stood!' : '.'); G.news.unshift({ type: 'return', node: res.node, when: res.year, text: s }); if (above) toast(s, 'return', res.node); });
    if (!quiet) toast(m.icon + ' ' + text, 'mon', res.node);
  }

  /* The fieldwork window. Full size it holds the clock; small it plays in the corner. */
  var field = null, fieldRes = null, fieldFrom = null;
  function fieldView(res) { var x = G.st.nodes[res.node], w = x.w; return { riparian: x.riparian, A: w.A, turb: E.clamp((w.Tb - 0.2) / 0.8 + w.pulse) }; }
  function showField(res, mini) {
    if (!field) field = window.SimRiverField.create($('fieldCanvas'));
    var m = M.METHODS[res.method]; fieldRes = res;
    $('field').hidden = false; $('field').className = mini ? 'mini' : ''; $('fieldResult').hidden = true; $('fieldSkip').hidden = mini; G.holding = !mini; renderNudge(); document.body.classList.toggle('fieldwork', !mini);
    $('fieldTitle').textContent = m.name + ', ' + res.nodeName + ', ' + res.seasonName.toLowerCase() + ' ' + res.year;
    field.play(res, { mini: mini, still: S.still, view: fieldView(res), onPhase: function (s, ph, secs) { if (!S.still) NOISE.work(res.method, ph, secs, mini); $('fieldStep').textContent = (res.crew === 'vol' ? 'Citizen scientists: ' : '') + s; }, onDone: function () { NOISE.result(mini); if (mini) closeField(); else fieldDone(res); } }); fieldFrom = document.activeElement;
    if (!mini && phone()) $('scenebox').scrollIntoView({ block: 'start' });
  }
  function closeField() { NOISE.endWork(); document.body.classList.remove('fieldwork'); if (field) field.stop(); if ($('field').contains(document.activeElement)) (fieldFrom && fieldFrom.isConnected && fieldFrom !== document.body ? fieldFrom : $('sheet').hidden ? $('menuBtn') : $('sheetTitle')).focus({ preventScroll: true }); fieldRes = null; G.holding = false; if (G.st) renderNudge(); $('field').hidden = true; $('fieldResult').hidden = true; }
  function meter(v, e, words) { var lo = E.clamp(v - e) * 100, hi = E.clamp(v + e) * 100; return '<div class="meter"><span class="track"><i class="band" style="left:' + lo + '%;width:' + (hi - lo) + '%"></i><i class="pin" style="left:' + E.clamp(v) * 100 + '%"></i></span><span class="ends"><span>' + words[0] + '</span><span>' + words[1] + '</span></span></div>'; }
  function fieldDone(res) {
    var h = '', m = M.METHODS[res.method], p = G.st.mon.programs.filter(function (q) { return q.id === res.id; })[0], vol = res.crew === 'vol';
    if (res.method === 'macro') {
      var g = { clean: 0, mid: 0, poor: 0 }; Object.keys(res.counts).forEach(function (k) { var t = M.TAXA[k].tol; g[t <= 4 ? 'clean' : t <= 6 ? 'mid' : 'poor'] += res.counts[k]; });
      h = '<h3>Stream health: ' + Math.round(res.value * 100) + ' out of 100, ' + M.grade(res.value) + '</h3>' + meter(res.value, res.err, ['poor', 'excellent']) +
        '<p>Of ' + res.sample.length + ' animals, <b class="c1">' + g.clean + ' need clean water</b>, <b class="c2">' + g.mid + ' cope with some pollution</b> and <b class="c3">' + g.poor + ' tolerate poor water</b>. ' + (g.clean > g.poor ? 'Sensitive insects can only live here if the water has been good for months.' : 'When worms and midges outnumber mayflies and stoneflies, something is wrong with the water or the river bed.') + '</p>' +
        (vol ? '<p class="note">About 1 in 7 may be put in the wrong group, so read this as somewhere in the shaded band.</p>' : '');
    } else if (res.method === 'fish') h = '<h3>' + res.total + ' native fish</h3><p>' + res.species.map(function (s) { return esc(s.name) + ': <b>' + s.n + '</b>'; }).join('. ') + '.</p><p class="note">A net catches a share of what is there. None caught does not always mean none present.</p>';
    else if (res.method === 'edna') {
      var names = function (list, hit) { var a = list.filter(function (s) { return !!s.hit === hit; }).map(function (s) { return esc(s.name); }); return a.length ? a.join(', ') : 'none'; };
      var miss = function (list) { var m = names(list, false); return m === 'none' ? '' : ' Not found: ' + m + '.'; };
      h = '<h3>' + res.headline.charAt(0).toUpperCase() + res.headline.slice(1) + '</h3><p><b>Fish.</b> <b class="c1">Found:</b> ' + names(res.species, true) + '.' + miss(res.species) + '</p>';
      if (res.bugs) h += '<p><b>Invertebrates.</b> <b class="c1">Found:</b> ' + names(res.bugs, true) + '.' + miss(res.bugs) + '</p><p>Judging by which groups turned up in how many of the ' + res.bottles + ' bottles, stream health is about <b>' + Math.round(res.index * 100) + ' out of 100, ' + M.grade(res.index) + '</b>.</p>' + meter(res.index, res.err, ['poor', 'excellent']);
      h += '<p class="note">eDNA says who is here, not how many. A hand-sorted sample is more accurate for insects.' + (vol ? ' With fewer bottles, volunteer samples can miss rare animals.' : '') + '</p>';
    }
    else if (res.method === 'chem') h = '<h3>Oxygen ' + res.chem.DO.toFixed(1) + ' mg/L</h3><p>' + (res.chem.DO < 3.5 ? 'Too little for salmon to survive.' : res.chem.DO < 6 ? 'Stressful for salmon.' : 'Enough for salmon.') + ' ' + (res.chem.N > 0.3 ? 'Nutrients are high, which feeds algae.' : 'Nutrients are not excessive.') + ' ' + (res.chem.A > 0.6 ? 'Algae are at bloom level.' : '') + '</p>' + (vol ? '<p class="note">Test kits are coarser than a lab.</p>' : '');
    else if (res.method === 'temp') h = '<h3>Averaged ' + res.T.toFixed(1) + ' °C (' + Math.round(res.T * 1.8 + 32) + ' °F)</h3><p>' + (res.T > res.limit ? 'Above the ' + res.limit.toFixed(0) + ' °C where salmon here begin to suffer.' : 'Below the ' + res.limit.toFixed(0) + ' °C where salmon here begin to suffer.') + ' Summer is the test: that is when the river is lowest and hottest.</p>';
    else h = '<h3>' + Math.round(res.flowRel * 100) + '% of natural flow</h3><p>' + (res.flowRel < 0.6 ? 'Much of the river is missing. Shallow water warms fast and crowds fish.' : 'Compared with an average year for this season with nothing taken out.') + '</p>';
    if (p && p.trend.length > 1) h += '<p class="trend">Since the first reading ' + spark(p) + '</p>'; else if (res.first) h += '<p class="note">This is your baseline. It will be measured again every ' + (m.season === null ? 'season' : E.SEASONS[m.season].toLowerCase()) + '.</p>';
    $('fieldSkip').hidden = true; $('fieldStep').textContent = 'Result'; $('fieldResult').innerHTML = h + '<div class="btns"><button data-fieldclose>Back to the river</button></div>'; $('fieldResult').hidden = false;
    $('fieldResult').querySelector('[data-fieldclose]').focus({ preventScroll: true });
  }
  function toast(text, type, node) {
    var d = document.createElement(node ? 'button' : 'div');
    d.className = 'toast ' + (type || ''); d.textContent = text; if (node) d.dataset.node = node;
    $('toasts').appendChild(d);
    while ($('toasts').children.length > (window.innerWidth < 900 ? 2 : 3)) $('toasts').removeChild($('toasts').firstChild);
    // a message waits while it is being read: pointed at, or focused
    var timer, go = function (ms) { clearTimeout(timer); timer = setTimeout(function () { d.classList.add('out'); timer = setTimeout(function () { d.remove(); }, 500); }, ms); };
    var hold = function () { clearTimeout(timer); d.classList.remove('out'); }, free = function () { if (!d.matches(':hover') && document.activeElement !== d) go(2500); };
    d.addEventListener('mouseenter', hold); d.addEventListener('focus', hold); d.addEventListener('mouseleave', free); d.addEventListener('blur', free);
    go(5200);
  }
  function useTool(id) {
    if (G.tool === 'inspect' || G.st.over) return;
    var u = usable(G.tool, id), n = P.byId[id];
    if (!u.ok.length) { toast(u.list[0] ? u.list[0].why : 'Nothing for this tool to do on ' + n.name + '.', 'warn'); return; }
    if (G.tool === 'remove_dam') {
      var wrecks = u.ok[0].wrecks, h = '<h2>' + (wrecks ? 'Blow up Link River Dam?' : u.ok.length > 1 ? 'Remove a dam' : 'Remove ' + u.ok[0].label.replace('Remove ', '')) + '</h2>' + (wrecks ? '<p class="warnbox"><b>This will wreck the lake, and it cannot be put back.</b></p><p>Before 1921 a natural rock sill held Upper Klamath Lake up. It was cut away when this dam was built, so now only the dam holds the water.</p><ul><li>The lake falls below its natural level, and its marshes dry out.</li><li>What is left turns hot, green and short of oxygen, and that water flows on down the river.</li><li>The lake\'s two endangered suckers lose their spawning shores.</li><li>Farms lose the water the lake stored for them.</li></ul><p>You can cancel until the season it goes.</p>' : u.ok.every(function (a) { return a.desc === u.ok[0].desc; }) ? '<p>' + esc(u.ok[0].desc) + '</p>' : '') + (u.ok.some(function (a) { return a.stands; }) ? '<p class="note">In real life ' + (u.ok.length > 1 ? 'these dams are' : 'this dam is') + ' still standing.</p>' : '');
      var nextT = G.st.t + 1, winT = nextT; while (E.when(R, winT).season !== 0) winT++;
      var name = function (at) { var w = E.when(R, at); return w.seasonName.toLowerCase() + ' ' + w.year; }, soon = name(nextT), winter = name(winT);
      u.ok.forEach(function (a) {
        h += '<div class="pick"><div class="ah"><b>' + esc(a.label.replace('Remove ', '')) + '</b><span class="cost">' + money(a.cost) + '</span></div>' + (u.ok.length > 1 && a.desc !== u.ok[u.ok[0] === a ? 1 : 0].desc ? '<p>' + esc(a.desc) + '</p>' : '') + '<div class="btns">' + (winT === nextT ? '' : '<button class="' + (wrecks ? 'danger' : 'alt') + '" data-act="remove_dam" data-dam="' + a.dam + '" data-timing="now">' + (wrecks ? 'Blow it up' : 'Start now') + ' <small>out in ' + soon + '</small></button>') + '' + (wrecks ? '<button class="danger" ' : '<button ') + 'data-act="remove_dam" data-dam="' + a.dam + '" data-timing="winter">' + (wrecks ? 'Blow it up next winter' : 'Draw down next winter') + ' <small>out in ' + winter + '</small></button></div></div>';
      });
      return modal(h + '<div class="btns"><button class="alt" data-close>Cancel</button></div>');
    }
    doAct(G.tool);
  }
  var lastBuy = -1e9;
  function doAct(type, dam, timing) {
    if (performance.now() - lastBuy < 700) return; // the second half of a double-click
    var m = E.mark(G.st, { type: type, node: G.sel, dam: dam }), pop = type === 'hatchery' ? JSON.parse(JSON.stringify(G.st.mon.obs[G.sel].pop)) : null;
    var r = E.act(G.st, R, { type: type, node: G.sel, dam: dam || undefined, timing: timing || undefined });
    if (!r.ok) { toast(r.why, 'warn'); return; }
    var n = P.byId[G.sel], W = E.when(R, G.st.t), label = E.ACTIONS[type].label, due = type === 'remove_dam' && E.when(R, G.st.pending.filter(function (p) { return p.dam === dam; })[0].at);
    if (type === 'remove_dam') label = 'Removal of ' + n.dams.filter(function (d) { return d.id === dam; })[0].name + ' ordered. It comes out in ' + due.seasonName.toLowerCase() + ' ' + due.year;
    lastBuy = performance.now();
    if (type === 'hatchery') M.noteRelease(G.st, R, G.sel);
    var text = label + (type === 'remove_dam' ? '.' : ' in ' + n.name + '.');
    var uid = Date.now() + '-' + G.undo.length;
    G.news.unshift({ type: 'act', action: type, node: G.sel, when: W.year, text: text, uid: uid });
    G.undo = G.undo.filter(function (u) { return u.t === G.st.t; }); G.undo.push({ t: G.st.t, mark: m, cost: r.cost, pop: pop, uid: uid, short: (type === 'remove_dam' ? 'dam removal' : E.ACTIONS[type].label.toLowerCase()) + ', ' + money(r.cost) + ' back' });
    G.coach = 0; G.nudge = !G.speed;
    toast(text + '  −' + money(r.cost), 'act');
    scene.event('act'); NOISE.event('act');
    save(); render();
  }

  /* ---------- detail panel ---------- */
  var SEASON_OFF = [-12, -6, 0, -5];
  function word(v, list) { for (var i = 0; i < list.length; i++) if (v <= list[i][0]) return list[i][1]; return list[list.length - 1][1]; }
  function gauge(key, label, value, sub, good) {
    return '<button class="gauge" data-info="' + key + '"><span class="k">' + label + '</span><b>' + value + '</b><span class="s"><i class="dot" style="background:' + health(good * 100) + '"></i>' + sub + '</span></button>';
  }
  function popWord(p) { return p <= 0 ? 'absent' : p < 0.05 ? 'a few' : p < 0.2 ? 'scarce' : p < 0.45 ? 'recovering' : p < 0.7 ? 'common' : 'thriving'; }
  function bar(v, color) { return '<span class="bar"><i style="width:' + (E.clamp(v) * 100).toFixed(0) + '%;background:' + (color || health(v * 100)) + '"></i></span>'; }

  var ORGANISM_PHOTOS = {
    chinook: ['images/organisms/chinook.webp', ''],
    coho: ['images/organisms/coho.webp', ''],
    steelhead: ['images/organisms/steelhead.webp', ''],
    lamprey: ['images/organisms/lamprey.webp', ''],
    sucker: ['images/organisms/sucker.webp', "Photo: Lost River sucker (C'waam)"],
    redband: ['images/organisms/redband.webp', ''],
    plants: ['images/organisms/plants.webp', 'Example: willow'],
    insects: ['images/organisms/insects.webp', 'Example: mayfly'],
    wildlife: ['images/organisms/wildlife.webp', 'Example: beaver'],
    invasive: ['images/organisms/invasive.webp', 'Example: largemouth bass']
  };
  function organismName(key, label) {
    var photo = ORGANISM_PHOTOS[key], description = esc(INFO[key][1]);
    return '<div class="organism-name" tabindex="0" data-organism="' + esc(key) + '" data-tip="' + description + '" aria-description="' + description + '">' +
      (photo ? '<img src="' + photo[0] + '" alt="' + esc(photo[1]) + '" width="48" height="36" loading="lazy" decoding="async">' : '') +
      '<span>' + esc(label) + '</span></div>';
  }

  function renderDetail(sc) {
    var n = P.byId[G.sel], old = G.view === 'start', st = old ? startSt() : G.st, x = st.nodes[n.id];
    var s = old ? G.st.mon.est0.nodes[n.id] : sc.nodes[n.id], obs = G.st.mon.obs[n.id], src = old ? obs.first : obs;
    var h = '<h2>' + esc(n.name) + '</h2>';
    h += '<p class="blurb">' + esc(n.blurb) + (old ? ' <b>Showing ' + R.startYear + ', from the review done then and your first readings.</b>' : '') + '</p>';
    h += '<div class="pillars" role="group" aria-label="Reach health">';
    PILLARS.forEach(function (p) {
      var q = s[p[0]], worst = s.lost.filter(function (l) { return l.pillar === p[0] && l.lost >= 2; }).sort(function (a, b) { return b.lost - a.lost; }).slice(0, 2), sure = Math.round(q.hi) - Math.round(q.lo) < 2;
      var status = worst.length ? 'Held down by ' + worst.map(function (l) {
        return l.name.toLowerCase() + ' −' + Math.round(l.lost) + (l.src === 'review' ? ' (rough guess)' : '');
      }).join(' and ') : 'Nothing is holding this down.';
      h += '<button class="phead" data-info="' + p[0] + '" data-why="' + esc(status) + '"><span class="k">' + p[1] + '</span><b>' +
        (sure ? Math.round(q.v) : Math.round(q.lo) + '–' + Math.round(q.hi)) + ', ' + bandOf(q) + '</b>' + range(q) + '<span class="why">' + esc(status) + '</span></button>';
    });
    h += '</div>' + (old ? '' : pendingDams(n));
    var GV = function (key, info, label, method, f) {
      var r = src.gauges[key]; if (!r) return '<button class="gauge unk" data-measure="' + method + '"><span class="k">' + label + '</span><b>?</b><span class="s">Not measured</span></button>';
      var a = f(r.v, E.when(R, r.t).season), old2 = !old && G.st.t - r.t > 1; return '<button class="gauge' + (old2 ? ' stale' : '') + '" data-info="' + info + '"><span class="k">' + label + '</span><b>' + a[0] + '</b><span class="s"><i class="dot" style="background:' + health(a[2] * 100) + '"></i>' + (old2 ? ago(r.t) : a[1]) + '</span></button>';
    };
    h += '<h3>' + (old ? 'First readings' : 'Latest readings') + '</h3><div class="gauges">' +
      GV('T', 'gT', 'Temperature', 'temp', function (v, ss) { return [v.toFixed(1) + ' °C', Math.round(v * 9 / 5 + 32) + ' °F', 1 - E.clamp((v - n.tNat - SEASON_OFF[ss] - 1) / 6)]; }) +
      GV('DO', 'gDO', 'Oxygen', 'chem', function (v) { return [v.toFixed(1), 'mg/L', E.clamp((v - 3) / 5)]; }) +
      GV('N', 'gN', 'Nutrients', 'chem', function (v) { return [word(v, [[0.12, 'Low'], [0.3, 'Moderate'], [0.6, 'High'], [9, 'Very high']]), 'phosphorus', 1 - E.clamp((v - 0.1) / 0.6)]; }) +
      GV('A', 'gA', 'Algae', 'chem', function (v) { return [word(v, [[0.1, 'Little'], [0.3, 'Some'], [0.6, 'Heavy'], [9, 'Bloom']]), v > 0.6 ? 'may be toxic' : 'in the water', 1 - E.clamp(v / 0.7)]; }) +
      GV('Tb', 'gTb', 'Clarity', 'chem', function (v) { return [word(v, [[0.3, 'Clear'], [0.55, 'Cloudy'], [9, 'Muddy']]), 'suspended mud', 1 - E.clamp((v - 0.3) / 0.6)]; }) +
      GV('Q', 'gQ', 'Flow', 'flow', function (v) { return [Math.round(v * 100) + '%', 'of natural', E.clamp((v - 0.3) / 0.6)]; }) + '</div>';
    h += '<h3>Who lives here</h3><ul class="species">';
    n.species.forEach(function (sp) {
      var p = src.pop[sp], acc = E.SPECIES[sp].sea && E.access(st, R, n.id) === 0, nm = '<li>' + organismName(sp, E.SPECIES[sp].name);
      if (acc) h += nm + bar(0) + '<span class="st">blocked by dams</span></li>';
      else if (!p) h += nm + '<span class="bar unk"></span><span class="st"><button class="link" data-measure="edna">not surveyed</button></span></li>';
      else h += nm + (p.how === 'count' ? bar(p.v / 0.85) : '<span class="bar unk"></span>') + '<span class="st">' + (p.how === 'count' ? (p.v > 0 ? popWord(p.v) : 'none caught') : p.how === 'released' ? 'released' : p.v > 0 ? 'present' : 'not detected') + (!old && G.st.t - p.t > 4 ? ', ' + ago(p.t) : '') + '</span></li>';
    });
    h += '<li>' + organismName('plants', 'Native plants') + bar(s.parts.plants.v) + '<span class="st">' + word(s.parts.plants.v, [[0.25, 'sparse'], [0.55, 'patchy'], [0.8, 'growing in'], [9, 'established']]) + '</span></li>';
    var ins = s.parts.insects;
    h += '<li>' + organismName('insects', 'Aquatic insects') + (ins.src === 'review' ? '<span class="bar unk"></span><span class="st"><button class="link" data-measure="macro">not surveyed</button></span>' : bar(ins.v) + '<span class="st">' + word(ins.v, [[0.2, 'few'], [0.5, 'some'], [0.75, 'plenty'], [9, 'abundant']]) + '</span>') + '</li>';
    h += '<li>' + organismName('wildlife', 'Beaver, otter, osprey') + bar(x.wild) + '<span class="st">' + word(x.wild, [[0.2, 'rare'], [0.5, 'occasional'], [0.75, 'regular'], [9, 'at home']]) + '</span></li>';
    h += '<li class="bad">' + organismName('invasive', 'Non-native species') + bar(x.invasive, '#b79a1e') + '<span class="st">' + word(x.invasive, [[0.12, 'few'], [0.3, 'present'], [0.55, 'widespread'], [9, 'dominant']]) + '</span></li>';
    h += '</ul>';
    var done = Object.keys(x.done || {}).filter(function (k) { return k !== 'remove_dam'; });
    if (!old && done.length) h += '<p class="note">Done here: ' + done.map(function (k) { return E.ACTIONS[k].label.toLowerCase() + (x.done[k] > 1 ? ' ×' + x.done[k] : ''); }).join(', ') + '.</p>';
    $('detail').innerHTML = h;
  }

  /* ---------- news ---------- */
  var lastNewsMarkup;
  var NEWS_ART = {
    win: { rank: 90, file: 'images/news/recovery.webp', title: 'River recovery', alt: 'A flowing river with planted banks and returning fish' },
    dam: { rank: 80, file: 'images/news/dam-removal.webp', title: 'Dam removal', alt: 'Sediment and debris in the river as a dam comes out' },
    fishkill: { rank: 70, file: 'images/news/fishkill.webp', title: 'Fish kill', alt: 'Fish in a shallow river under a hot summer sky' },
    bloom: { rank: 60, file: 'images/news/bloom.webp', title: 'Algae bloom', alt: 'Green algae in the still water of a lake' },
    return: { rank: 50, file: 'images/news/fish-return.webp', title: 'Native fish return', alt: 'A close-up of fish swimming upstream and jumping out of the water' },
    good: { rank: 40, file: 'images/news/clear-lake.webp', title: 'Summer without an algae bloom', alt: 'A calm lake with clear water and marsh plants along its banks' },
    dry: { rank: 35, file: 'images/news/dry-year.webp', title: 'Low water', alt: 'Low river levels exposing the banks' },
    act: { rank: 30, file: 'images/news/restoration.webp', title: 'Restoration work', alt: 'A restored channel with patches of riverbank vegetation' },
    wet: { rank: 25, file: 'images/news/wet-year.webp', title: 'Wet year', alt: 'High river flow in a green valley' },
    mon: { rank: 10, file: 'images/news/monitoring.webp', title: 'Field monitoring', alt: 'A monitoring crew collecting water samples in the river' }
  };
  var MONITORING_ART = {
    chem: [NEWS_ART.mon.file, NEWS_ART.mon.alt],
    edna: ['images/news/monitor-edna.webp', 'A water sample with a filter for collecting environmental DNA'],
    fish: ['images/news/monitor-fish.webp', 'Fish in a holding tank during a survey'],
    flow: ['images/news/monitor-flow.webp', 'A crew measuring river flow along a marked transect'],
    macro: ['images/news/monitor-macro.webp', 'Aquatic insects on a sorting tray'],
    temp: ['images/news/monitor-temp.webp', 'A technician placing a temperature logger in the river']
  };
  var restorationArt = Object.create(null);
  function newsArtwork(event) {
    if (event.type === 'year') {
      var weather = E.yearType(R, G.st.seed, event.when);
      return NEWS_ART[weather === 'drought' ? 'dry' : weather];
    }
    if (event.type === 'mon') {
      var method = event.method || Object.keys(M.METHODS).find(function (id) {
        return event.text.indexOf(M.METHODS[id].name + ' in ') === 0;
      });
      var photo = MONITORING_ART[method];
      if (photo && M.METHODS[method]) return { rank: NEWS_ART.mon.rank, file: photo[0], title: M.METHODS[method].name, alt: photo[1] };
    }
    if (event.type === 'act') {
      var action = event.action || (event.text.indexOf('Removal of ') === 0 ? 'remove_dam' : Object.keys(E.ACTIONS).find(function (id) {
        return event.text.indexOf(E.ACTIONS[id].label + ' in ') === 0;
      }));
      var lesson = L.LESSONS[action];
      if (lesson && lesson.a && lesson.b) {
        if (!restorationArt[action]) {
          var picture = L.picture(action === 'remove_dam' ? lesson.a : lesson.b).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
          restorationArt[action] = { rank: NEWS_ART.act.rank, file: 'data:image/svg+xml,' + encodeURIComponent(picture),
            title: action === 'remove_dam' ? 'Dam removal planned' : lesson.title, alt: lesson.what };
        }
        return restorationArt[action];
      }
    }
    return NEWS_ART[event.type];
  }
  function newsByYear(events, reports) {
    var years = new Map();
    reports.forEach(function (report) { years.set(report.year, { when: report.year, entries: [], choices: [], report: report }); });
    events.forEach(function (event, index) {
      var year = years.get(event.when);
      if (!year) {
        if (index >= 12) return;
        year = { when: event.when, entries: [], choices: [] };
        years.set(event.when, year);
      }
      if (index < 12) year.entries.push(event);
      var art = newsArtwork(event), lead = year.choices[0];
      if (!art) return;
      if (!lead || art.rank > lead.rank) year.choices = [art];
      else if (art.rank === lead.rank && !year.choices.some(function (choice) { return choice.file === art.file; })) year.choices.push(art);
    });
    var previous;
    return Array.from(years.values()).sort(function (first, second) { return second.when - first.when; }).map(function (year) {
      year.art = year.choices.find(function (choice) { return choice.file !== previous; }) || year.choices[0];
      previous = year.art && year.art.file;
      return year;
    });
  }
  function newsYear(year, index) {
    var when = esc(year.when), art = year.art;
    var heading = '<h3><time datetime="' + when + '">' + when + '</time></h3>';
    if (art) heading += '<figure class="news-scene"><img src="' + esc(art.file) + '" alt="' + esc(art.alt) + '" width="720" height="352" loading="lazy" decoding="async">' +
      '<figcaption><b>' + esc(art.title) + '</b> <span>Simulation illustration</span></figcaption></figure>';
    var entries = year.entries.map(function (entry) {
      var tag = entry.node ? 'button' : 'div';
      return '<li class="' + esc(entry.type) + '"><' + tag + ' class="entry"' + (entry.node ? ' data-node="' + esc(entry.node) + '" data-look' : '') + '><span class="t">' + esc(entry.text) + '</span></' + tag + '></li>';
    }).join('');
    return '<section class="news-year' + (index === 0 ? ' featured' : '') + '"><div class="news-year-heading">' + heading + '</div>' +
      (entries ? '<ul>' + entries + '</ul>' : '') + (year.report ? (index < 2 ? newsReport(year.report) : '<details class="past-report" data-year="' + when + '"' + (G.openYears[year.when] ? ' open' : '') + '><summary data-sum="' + when + '">What changed in ' + when + '</summary>' + newsReport(year.report) + '</details>') : '') + '</section>';
  }
  function newsReport(report) {
    var h = '<div class="report"><h4>What changed</h4>';
    if (report.items.length) {
      h += '<ul>' + report.items.map(function (i) {
        var up = i.delta > 0;
        return '<li class="' + (up ? 'up' : 'down') + '"><button data-node="' + esc(i.node) + '" data-look><span class="d">' + (up ? '+' : '&minus;') + Math.abs(Math.round(i.delta)) + '</span><span class="t"><b>' + esc(i.nodeName) + '</b> ' + i.pillarName.toLowerCase() + ', ' + i.partName.toLowerCase() + '. ' + esc(i.reason) + (i.compared ? ' <em>Compared with untouched ' + esc(i.compared) + '.</em>' : '') + ' <span class="ev ' + (i.unsure ? 'unsure' : i.evidence) + '">' + (i.unsure ? 'cause unclear' : i.evidence === 'seen' ? 'seen from the bank' : 'measured') + '</span></span></button></li>';
      }).join('') + '</ul>';
    } else h += '<p class="note">Nothing you could see or had measured changed much.</p>';
    if (report.noBase) h += '<p class="note">' + report.noBase + ' more ' + (report.noBase === 1 ? 'reading has' : 'readings have') + ' no earlier one to compare with. Next year you will be able to say.</p>';
    if (report.unseen) h += '<p class="note"><b>' + report.unseen + ' other ' + (report.unseen === 1 ? 'change' : 'changes') + '</b> happened in the basin that nobody was measuring.</p>';
    return h + '</div>';
  }
  function renderNews() {
    var reports = Object.keys(G.reports).map(function (y) { return G.reports[y]; }).filter(function (r) { return r.items.length || r.unseen || r.noBase; });
    var years = newsByYear(G.news, reports).map(newsYear), older = years.splice(4);
    var h = years.length ? years.join('') + (older.length ? '<details class="older" data-year="older"' + (G.openYears.older ? ' open' : '') + '><summary data-sum="older">Earlier years (' + older.length + ')</summary>' + older.join('') + '</details>' : '') : '<p class="note">No river updates yet.</p>';
    if (h !== lastNewsMarkup) {
      $('news-content').innerHTML = h;
      lastNewsMarkup = h;
    }
  }

  /* The panels are rebuilt when something changes. Whoever had focus inside one
     gets it back on the same control, so a passing season never moves them. */
  var PANELS = ['tools', 'sheet', 'toolhint', 'detail', 'news-content', 'coachTop', 'coachTools', 'coachMap'], quiet = false;
  function signature(el) { var d = {}; Object.keys(el.dataset).forEach(function (k) { if (['tip', 'blockedReason', 'why'].indexOf(k) < 0) d[k] = el.dataset[k]; }); return el.tagName + el.id + JSON.stringify(d); }
  function focusable(box) { return Array.prototype.slice.call(box.querySelectorAll('button, summary, a[href], [tabindex]')); }
  function render(snap) {
    var sc = M.estimate(G.st, R), a = document.activeElement, box = a && PANELS.map($).filter(function (p) { return p.contains(a); })[0], sig, nth, tipOn = !$('tip').hidden;
    if (box) { sig = signature(a); nth = focusable(box).filter(function (x) { return signature(x) === sig; }).indexOf(a); }
    renderNudge(); renderTop(sc); renderMap(sc); renderScene(snap); renderTools(); renderDetail(sc); renderNews();
    if (!box || a.isConnected) return;
    var same = focusable(box).filter(function (x) { return signature(x) === sig && !x.disabled; }), to = same[nth] || same[0];
    if (!to) to = !$('sheet').hidden ? $('sheetTitle') : $('tools').querySelector('[aria-pressed="true"]') || $('modes').querySelector('[aria-selected="true"]');
    quiet = !tipOn; to.focus({ preventScroll: true }); quiet = false;
  }

  /* ---------- the clock ---------- */
  /* A dam coming out is the big moment. Every dam that goes this season gets its
     own explosion, one after another, and time waits until they are over. In
     Still view each is a still picture, with a button to play it. */
  var demo = null, BLAST_SECS = 5, BLAST_MAX = 12000; // a slow device draws it slowly; never hold the game longer than this
  function startBlasts(ids, after) {
    var list = ids.map(function (id) { var n = R.nodes.filter(function (x) { return x.dams.some(function (d) { return d.id === id; }); })[0], d = n.dams.filter(function (x) { return x.id === id; })[0]; return { node: n.id, dam: id, name: d.name, small: !!d.low, lake: !!d.holdsLake }; });
    list.sort(function (a, b) { return P.order.indexOf(b.node) - P.order.indexOf(a.node) || a.small - b.small; }); // downstream first
    var here = list.filter(function (b) { return b.node === G.sel; }); // starting where the player is looking
    demo = { list: here.concat(list.filter(function (b) { return b.node !== G.sel; })), i: -1, after: after, wait: false };
    if (G.speed > 1) setSpeed(1);
    closeField(); G.tool = 'inspect'; G.method = null; $('volume').hidden = true;
    nextBlast();
  }
  function nextBlast() {
    demo.i++; demo.wait = S.still;
    if (demo.i >= demo.list.length) return endBlasts();
    var b = demo.list[demo.i]; G.sel = b.node; G.view = 'now';
    scene.setStill(S.still); render(true); showRiver();
    fireBlast(b, S.still); blastCard();
  }
  function fireBlast(b, freeze) {
    NOISE.event(freeze ? 'blast-now' : 'blast'); scene.event('blast', { small: b.small, lake: b.lake, freeze: freeze });
    demo.from = performance.now();
    if (freeze) return;
    $('scenebox').classList.remove('boom'); void $('scenebox').offsetWidth; $('scenebox').classList.add('boom');
  }
  function showRiver() { // bring the river view on screen if it is not
    var r = $('scenebox').getBoundingClientRect(), top = $('top').getBoundingClientRect().bottom;
    if (r.top < top - 4 || r.bottom > window.innerHeight + 4) $('scenebox').scrollIntoView({ block: 'start' });
  }
  function blastCard() {
    var b = demo.list[demo.i], n = demo.list.length, last = demo.i === n - 1, el = $('blastcard'), had = el.contains(document.activeElement);
    el.innerHTML = '<span><b>' + esc(b.name) + ' comes out</b>' + (n > 1 ? ' <small>' + (demo.i + 1) + ' of ' + n + '</small>' : '') + '</span>' +
      (demo.wait ? '<button data-boomplay class="alt">Play the explosion</button><button data-boomnext>' + (last ? 'Continue' : 'Next dam') + '</button>' : n > 1 ? '<button data-boomskip class="alt">Skip</button>' : '');
    el.hidden = !demo.wait && n < 2; document.body.classList.toggle('blasting', !el.hidden);
    if (had && el.querySelector('button')) el.querySelector('button').focus({ preventScroll: true });
  }
  /* quiet: something else is taking over, so do not bring up what was to follow */
  function endBlasts(quiet) {
    if (!demo) return;
    var after = demo.after, played = demo.i >= 0 && !S.still, el = $('blastcard'), had = el.contains(document.activeElement);
    demo = null; el.hidden = true; el.innerHTML = ''; document.body.classList.remove('blasting');
    if (S.still) { scene.setStill(true); scene.clear(); }
    G.acc = 0; save(); render(S.still);
    if (played && scene.camera && G.view === 'now') scene.camera('angle');
    if (had) $('timebar').querySelector('[data-speed="' + (G.speed || 1) + '"]').focus({ preventScroll: true });
    if (after && !quiet) after();
  }
  function watchBlast() {
    if (!demo || demo.wait || !$('modal').hidden) return;
    var age = scene.blastAge(); if (age !== null && age < BLAST_SECS && performance.now() - demo.from < BLAST_MAX) return;
    if (S.still) { demo.wait = true; scene.setStill(true); fireStill(); blastCard(); } else nextBlast();
  }
  function fireStill() { scene.clear(); render(true); scene.event('blast', { small: demo.list[demo.i].small, lake: demo.list[demo.i].lake, freeze: true }); }

  function tick() {
    endBlasts(true); G.undo = [];
    var was = Object.keys(G.st.dams), ev = E.step(G.st, R), W = E.when(R, G.st.t), win = false, out = [];
    ev = ev.filter(function (x) { return x.type !== 'return' && (x.type !== 'lost' || E.lakeLost(G.st, R, x.node)); }); // found out by monitoring, not by magic
    var got = M.step(G.st, R);
    ev.forEach(function (x) {
      x.when = W.year; if (x.type === 'win') win = true;
      if (x.type !== 'end') { G.news.unshift(x); toast(x.text, x.type, x.node); }
      if (x.type === 'fishkill' && x.node === G.sel) scene.event('fishkill');
    });
    if (got.reviewed) { var rv = 'The five-year basin review is out: rough estimates for every reach.'; G.news.unshift({ type: 'mon', when: W.year, text: rv }); toast(rv, 'mon'); }
    // surveys are news each time; instruments only once a year, in summer
    var shown = got.results.filter(function (r) { return M.METHODS[r.method].season !== null || r.season === 2; }), mini = null;
    shown.forEach(function (r) { file(r, shown.length > 3); if (r.node === G.sel || !mini) mini = r; });
    G.news = G.news.slice(0, 40);
    if (W.season === 0) {
      var now = E.snapshot(G.st, R);
      if (G.yearSnap) { var rep = M.report(G.st, R, G.yearSnap, now, 5); rep.year = W.year - 1; G.reports[rep.year] = rep; }
      G.yearSnap = now;
    }
    out = Object.keys(G.st.dams).filter(function (id) { return was.indexOf(id) < 0; });
    save();
    if (out.length) { if (win || G.st.over) setSpeed(0); return startBlasts(out, win || G.st.over ? showSummary : null); }
    render();
    if (mini && !S.still && !win && !G.st.over && G.speed === 1 && $('field').hidden) showField(mini, true);
    if (win || G.st.over) { closeField(); setSpeed(0); showSummary(); }
  }
  var lastT = 0;
  function loop(now) {
    var dt = Math.min(0.1, (now - lastT) / 1000 || 0); lastT = now;
    watchBlast();
    if (G.st && G.speed && !G.holding && !demo && $('modal').hidden && !document.hidden && !G.st.over) {
      G.acc += dt;
      if (G.acc >= DUR[G.speed]) { G.acc = 0; tick(); }
    }
    $('seasonbar').style.width = (G.speed ? Math.min(100, G.acc / DUR[G.speed] * 100) : 0) + '%';
    requestAnimationFrame(loop);
  }

  /* ---------- modals ---------- */
  var inMenu = false, modalTrigger;
  function modal(html, variant) {
    endFilm();
    var card = $('modalCard'), body = $('modalBody');
    if ($('modal').hidden) modalTrigger = document.activeElement;
    var menuHome = variant === 'menu';
    card.classList.toggle('menu-home', menuHome);
    card.classList.toggle('dialog-compact', variant === 'compact'); card.classList.toggle('dialog-film', variant === 'film');
    body.innerHTML = menuHome ? html : '<header class="dialog-header"><div class="dialog-heading">' +
      (inMenu ? '<button class="menu-back" data-open="menu">← Back to menu</button>' : '') +
      '</div><button class="menu-close" data-close aria-label="Close dialog">×</button></header><div class="dialog-content">' + html + '</div>';
    var title = body.querySelector('h2');
    if (!menuHome) {
      body.querySelector('.dialog-heading').appendChild(title);
      var actions = body.querySelector('.dialog-content > .btns:last-child');
      if (actions) { actions.classList.add('dialog-actions'); body.appendChild(actions); }
    }
    title.id = 'modalTitle'; title.tabIndex = -1;
    $('modal').hidden = false; $('tip').hidden = true; behind(true); card.scrollTop = 0;
    var initialFocus = body.querySelector('[data-initial-focus]') || title;
    initialFocus.focus({ preventScroll: true });
  }
  /* While a dialog is open nothing behind it can be reached. */
  function behind(off) { ['top', 'stage', 'side'].forEach(function (id) { $(id).inert = off; }); $('splash').inert = !$('modal').hidden; document.querySelector('.foot').inert = off; }
  function closeModal() {
    endFilm();
    $('modal').hidden = true; behind(!$('splash').hidden);
    if (inMenu) { inMenu = false; $('menuBtn').focus({ preventScroll: true }); }
    else if (modalTrigger && modalTrigger.isConnected) modalTrigger.focus({ preventScroll: true });
    modalTrigger = null;
  }
  function showInfo(key, why) { var i = INFO[key]; if (i) modal('<h2>' + esc(i[0]) + '</h2>' + (why ? '<p class="dialog-notice"><b>' + esc(P.byId[G.sel].name) + ':</b> ' + esc(why) + '</p>' : '') + '<p>' + esc(i[1]) + '</p><div class="btns"><button data-close>Done</button></div>', 'compact'); }
  /* The restoration guide: one lesson per tool. */
  function showLesson(id) {
    var l = L.LESSONS[id], t = TOOLS.filter(function (x) { return x.id === id; })[0], list = TOOLS.filter(function (x) { return L.LESSONS[x.id]; }), i = list.indexOf(t), next = list[(i + 1) % list.length];
    var h = '<div class="ltabs" role="tablist" aria-label="Restoration actions">' + list.map(function (x) { return '<button role="tab" aria-selected="' + (x === t) + '" tabindex="' + (x === t ? 0 : -1) + '" data-learn="' + x.id + '"><span aria-hidden="true">' + x.icon + '</span>' + esc(x.name) + '</button>'; }).join('') + '</div>';
    h += '<h2>' + esc(l.title) + '</h2><p>' + esc(l.what) + '</p><div class="ba"><figure>' + L.picture(l.a) + '<figcaption>Before</figcaption></figure><figure>' + L.picture(l.b) + '<figcaption>After</figcaption></figure></div>';
    h += '<h3>Why it works</h3><ol class="steps">' + l.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>';
    h += '<dl class="lfacts"><dt>Helps</dt><dd>' + esc(l.helps) + '</dd><dt>How long</dt><dd>' + esc(l.time) + '</dd><dt>Watch out</dt><dd>' + esc(l.watch) + '</dd><dt>Where</dt><dd>' + esc(l.where) + '</dd><dt>Check it with</dt><dd>' + l.measure.map(function (m) { return M.METHODS[m].icon + ' ' + M.METHODS[m].name; }).join(', ') + ', starting before you act</dd></dl>';
    h += '<div class="real"><b>On the real Klamath</b><p>' + esc(l.real) + '</p></div>';
    modal(h + '<div class="btns"><button class="alt" data-learn="' + next.id + '">Next: ' + esc(next.name) + '</button><button data-close>Back to the river</button></div>');
  }
  /* The how-to-play film, made from the real game by tools/howto. */
  var FILM = 'video/how-to-play.mp4', FILM_POSTER = 'video/how-to-play.webp';
  function filmHtml(auto) {
    return '<div class="filmbox"><video class="film"' + (auto ? ' controls' : '') + ' playsinline preload="none" poster="' + FILM_POSTER + '" src="' + FILM + '"' + (auto ? ' data-auto' : '') + ' aria-label="How to play, a video of about a minute and a half with captions"></video>' + (auto ? '' : '<button class="filmplay" data-playfilm><svg viewBox="0 0 12 12" width="18" height="18" aria-hidden="true"><path d="M2 1l9 5-9 5z" fill="currentColor"/></svg>Watch how to play <small>1½ min</small></button>') + '</div>';
  }
  /* The game's own river goes quiet while the film plays; the film uses the player's volume. */
  function wireFilm() {
    var v = $('modalBody').querySelector('.film'); if (!v) return;
    v.volume = S.vol / 100; v.muted = S.mute || !S.vol;
    v.addEventListener('play', function () { NOISE.set(0, true); v.controls = true; var b = v.parentNode.querySelector('.filmplay'); if (b) { if (document.activeElement === b) v.focus({ preventScroll: true }); b.remove(); } });
    ['pause', 'ended'].forEach(function (e) { v.addEventListener(e, applySound); });
    v.addEventListener('error', function () { var p = document.createElement('p'); p.className = 'note'; p.textContent = 'The video could not be played here. The steps are written below.'; v.parentNode.replaceWith(p); applySound(); });
    if (v.dataset.auto !== undefined) { var go = v.play(); if (go) go.catch(function () { /* the player can press play */ }); }
  }
  function endFilm() { var v = $('modalBody').querySelector('.film'); if (v && !v.paused) { v.pause(); applySound(); } }
  function showFilm() {
    modal('<h2>How to play</h2>' + filmHtml(true) +
      '<details class="steps-text"><summary>Read the steps instead</summary><ol><li>Pick a stretch of river on the map. See its scores, and what holds each one down.</li><li>Monitor first. Send a crew to find out what lives here, so you have a result to compare with later ones.</li><li>Restore. Pick a tool, then press Apply. Save up for the big jobs, like removing a dam.</li><li>Press Play to let time run. Trees and fish take years. Compare with ' + R.startYear + ' any time.</li><li>Each winter, River News says what changed and why.</li><li>Reach all three targets by ' + (R.startYear + R.years) + '. At the end, see how close you came to the best plan.</li></ol></details>' +
      '<div class="btns"><button data-close>Done</button></div>', 'film');
    wireFilm();
  }
  function showIntro() {
    modal('<h2>Restore the Klamath</h2>' + filmHtml(false) +
      '<p>It is the summer of 2000. Four hydroelectric dams block the river, Upper Klamath Lake turns green every summer, and salmon have not been above Iron Gate since 1962.</p>' +
      '<p>You have ' + R.years + ' years. Bring back the river\'s <b>natural form</b>, its <b>water quality</b> and its <b>native community</b>.</p>' +
      '<ol><li><b>Pick a reach</b> on the map. Drag the river view to spin it, or look from above.</li><li><b>Monitor.</b> You can see mud, algae and trees from the bank, but not the oxygen or who swims below. Send a crew to find out. Each program has its own yearly cost, repeats by itself, and is paid from a separate monitoring budget.</li><li><b>Restore.</b> Pick a tool and press Apply. Measure first, so you can show what your work did.</li><li><b>Let time run.</b> Scores are shown as a likely range that narrows as you measure more. Each winter you get a report on what the evidence shows.</li></ol>' +
      '<p class="note">Water flows downhill: what you fix upstream reaches everything below it. And nothing is instant. Trees take years to give shade, and fish return over generations.</p>' +
      '<div class="btns"><button data-close>' + (G.coach === 1 ? 'Start' : 'Back to the river') + '</button></div>');
    wireFilm();
  }
  function showReal() {
    modal('<h2>How real is this?</h2>' +
      '<p><b>Real:</b> the places, the dams, the species, and the direction of every cause and effect. Reservoirs do warm the water and grow toxic algae. Phosphorus from the upper basin does drive blooms far downstream. Removing a dam does release a pulse of mud that harms the river before it helps.</p>' +
      '<p><b>Illustrative:</b> every number. Flows, temperatures, costs, scores and how fast things recover were set by hand so that the directions and rough sizes are right. They are not measurements and should not be used to plan real work.</p>' +
      '<p><b>Left out:</b> people. The real restoration was led for decades by the Yurok, Karuk, Hoopa Valley and Klamath Tribes, working with fishermen, farmers, agencies and the dams\' owner, and the four lower dams came out in 2023 and 2024. This version models the river\'s ecology only.</p>' +
      '<p class="note">Measured values from RiverSignal are planned to replace the illustrative ones.</p>' +
      '<div class="btns"><button data-close>Close</button></div>');
  }
  function showMenu() {
    inMenu = true;
    var logo = $('top').querySelector('.brand img').getAttribute('src');
    modal('<header class="menu-brand"><h2><img src="' + esc(logo) + '" alt="RiverWoven" width="160" height="48"></h2>' +
      '<button class="menu-close" data-close aria-label="Close menu">×</button></header>' +
      '<nav class="menu" aria-label="Game menu"><button data-open="summary">Progress so far</button>' +
      '<button data-open="intro">How to play</button><button data-learn="remove_dam">Restoration guide</button>' +
      '<button data-open="real">How real is this?</button><button data-open="settings">Sound and settings</button><button id="releaseBtn" data-open="releases">Release notes</button></nav>' +
      '<div class="menu-footer"><p class="savedline">' + (saved ? '✓ Saved on this device, ' + E.when(R, G.st.t).seasonName.toLowerCase() + ' ' + E.when(R, G.st.t).year : 'Not saved: this browser is blocking storage.') + '</p><button class="danger" data-open="new">Start a new game</button></div>', 'menu');
    initReleaseBadge();
  }
  function showSettings(focusOn) {
    var row = function (k, name, note) { return '<div class="setting"><span><b id="set-' + k + '">' + name + '</b><small>' + note + '</small></span><button role="switch" data-setting="' + k + '" aria-checked="' + S[k] + '" aria-labelledby="set-' + k + '"' + (focusOn === k ? ' data-initial-focus' : '') + '>' + (S[k] ? 'On' : 'Off') + '</button></div>'; };
    modal('<h2>Sound and settings</h2>' + '<div class="setting">' + volumeHtml('volSet') + '</div>' + row('still', 'Still view', 'Stops the river, the map and the fieldwork from moving.') + row('keys', 'Keyboard shortcuts', 'Space plays and pauses. 1, 2 and 3 set the speed.') + '<div class="btns"><button data-close>Done</button></div>', 'compact');
    applySound();
  }
  function showNewConfirm() {
    modal('<h2>Start a new game?</h2><p class="dialog-notice">Starting over replaces your current save and clears your progress on this river.</p>' +
      '<div class="btns"><button class="alt" data-close data-initial-focus>Keep playing</button><button class="danger" data-open="newyes">Start new game</button></div>', 'compact');
  }
  var releasesUrl = 'https://github.com/stephenhsklarew/riverwoven/releases';
  var releasesApi = 'https://api.github.com/repos/stephenhsklarew/riverwoven/releases?per_page=100';
  var releaseRequest, latestRelease;
  function fetchReleasePage(page, releases) {
    return fetch(releasesApi + '&page=' + page).then(function (response) {
      if (!response.ok) throw new Error('Could not load GitHub releases.');
      return response.json();
    }).then(function (items) {
      items.forEach(function (release) {
        if (!release.draft && release.tag_name && release.published_at) releases.push(release);
      });
      if (items.length === 100) return fetchReleasePage(page + 1, releases);
      return releases.sort(function (first, second) { return Date.parse(second.published_at) - Date.parse(first.published_at); });
    });
  }
  function setReleaseBadge(version, description) {
    var button = $('releaseBtn'); if (!button) return;
    button.textContent = 'Release notes · ' + version;
    button.setAttribute('aria-label', 'Release notes · ' + version + ', ' + description.toLowerCase());
  }
  function loadReleases() {
    if (!releaseRequest) {
      releaseRequest = fetchReleasePage(1, []).then(function (releases) {
        if (releases.length) {
          latestRelease = releases[0];
          setReleaseBadge(latestRelease.tag_name, 'Latest GitHub release');
        }
        return releases;
      }).catch(function (error) { releaseRequest = null; throw error; });
    }
    return releaseRequest;
  }
  function initReleaseBadge() {
    var localVersion = document.body.dataset.localVersion;
    if (localVersion) setReleaseBadge(localVersion, 'Local build');
    else fetch('package.json').then(function (response) {
      if (response.ok) return response.json();
    }).then(function (app) {
      if (!latestRelease && app && app.version) setReleaseBadge('v' + app.version, 'Local build');
    }).catch(function () {});
    loadReleases().then(function (list) { if (list.length) setReleaseBadge(list[0].tag_name, 'Latest GitHub release'); }).catch(function () {});
  }
  var releaseMarkdown = window.markdownit ? window.markdownit({ html: false }).disable('image') : null; // the game runs without it
  if (releaseMarkdown) releaseMarkdown.core.ruler.push('release_heading_levels', function (state) {
    state.tokens.forEach(function (token) {
      if (token.type === 'heading_open' || token.type === 'heading_close') {
        token.tag = 'h' + Math.min(6, Math.max(4, Number(token.tag[1]) + 2));
      }
    });
  });
  function showReleaseNotes() {
    modal('<h2>Release notes</h2><div id="releaseNotes"><p role="status">Loading GitHub releases…</p></div>' +
      '<div class="btns"><a class="dialog-link" href="' + releasesUrl + '" target="_blank" rel="noopener noreferrer">View on GitHub</a><button data-close>Done</button></div>');
    var notes = $('releaseNotes');
    loadReleases().then(function (releases) {
      if (!notes.isConnected) return;
      notes.innerHTML = releases.length ? releases.map(function (release) {
        var name = release.name || release.tag_name;
        var title = name === release.tag_name || name.endsWith(' ' + release.tag_name) ? name : release.tag_name + ' · ' + name;
        var date = new Date(release.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
        var copy = releaseMarkdown ? releaseMarkdown.render((release.body || '').trim() || 'No notes were provided for this release.') : '<p>' + esc(release.body || '') + '</p>';
        return '<article class="release-entry"><h3>' + esc(title) + '</h3><time datetime="' + esc(release.published_at) + '">' + date + '</time>' +
          '<div class="release-copy">' + copy + '</div></article>';
      }).join('') : '<p role="status">No GitHub releases have been published yet.</p>';
    }).catch(function () {
      if (notes.isConnected) notes.innerHTML = '<p role="status">Couldn’t load the release notes.</p><p><button class="undo" data-open="releases">Try again</button></p>';
    });
  }
  /* ---------- the game-over splash ---------- */
  var PLANS = 500, MAX_MS = 25000, searching = 0;
  var WORK = [['remove_dam', 'Dams removed'], ['env_flow', 'Water returned'], ['plant', 'Banks planted'], ['floodplain', 'Floodplain reopened'], ['marsh', 'Marsh restored'], ['runoff', 'Farm runoff cut'], ['invasive', 'Non-natives controlled'], ['hatchery', 'Hatchery releases']];
  function closeSplash() { var was = !$('splash').hidden; $('splash').hidden = true; document.body.classList.remove('covered'); if (was) { behind(false); $('menuBtn').focus({ preventScroll: true }); } }
  function showSplash() {
    var st = G.st, me = B.describe(st, R), c = E.contributions(st, R), kinds = { wet: 0, normal: 0, dry: 0, drought: 0 }, y, h = '';
    for (y = R.startYear + 1; y <= R.startYear + R.years; y++) kinds[E.yearType(R, st.seed, y)]++;
    var up = me.basin.overall - st.start.basin.overall, met = PILLARS.filter(function (p) { return me.basin[p[0]] >= R.targets[p[0]]; }).length;
    var title = st.won ? 'The Klamath is restored' : met === 2 ? 'So close' : up > 8 ? 'A healthier river' : up > 0 ? 'A start, not a recovery' : 'The river is still waiting';
    h += '<p class="over">Game over, ' + E.when(R, st.t).year + '</p><h2>' + title + '</h2><p class="lead">' + (st.won ? 'You met all three targets in <b>' + st.wonAt + '</b>, ' + (st.wonAt - R.startYear) + ' years in.' : met ? 'You met ' + met + ' of the 3 targets.' : 'None of the 3 targets was met.') + '</p>';
    h += '<div class="versus"><div class="vs you"><span>Your river</span><b style="color:' + bright(me.basin.overall) + '">' + Math.round(me.basin.overall) + '</b><small>overall health in ' + (R.startYear + R.years) + '</small></div><div class="vs best" id="bestBox"></div></div>';
    h += '<div id="verdict"></div><div id="splashRows"></div>';
    h += '<div class="btns"><button class="alt" data-open="film">How to play</button><button class="alt" data-splashclose>Look at the river</button><button class="big" data-open="newyes">Start a new game</button></div>';
    h += '<div id="splashPlan"></div>';
    h += '<p class="fine">Your game had ' + kinds.wet + ' wet, ' + kinds.normal + ' average, ' + kinds.dry + ' dry and ' + kinds.drought + ' drought years. Left alone, the river would have ended at ' + Math.round(c.nothing) + '. These are the true scores, from a survey of every reach.</p>';
    $('splashBody').innerHTML = h; inMenu = false; $('modal').hidden = true; $('splash').hidden = false; behind(true); document.body.classList.add('covered'); $('splash').scrollTop = 0; $('splashBody').querySelector('.big').focus({ preventScroll: true });
    splashRows(me, null);
    if (st.best) return splashBest(me, st.best, c.nothing);
    $('bestBox').innerHTML = '<span>Best plan found</span><b class="wait">…</b><small id="tries">Generating the optimal plan…</small><i class="prog"><i id="triesBar"></i></i>';
    var job = B.search(st, R), id = ++searching, t0 = Date.now();
    (function slice() {
      if (id !== searching || G.st !== st) return;
      var s0 = Date.now(); do job.next(); while (Date.now() - s0 < 28 && job.tried() < PLANS);
      var el = $('tries'); if (el) { el.textContent = 'Generating the optimal plan… ' + job.tried() + ' tried with your weather and money'; $('triesBar').style.width = Math.max(job.tried() / PLANS, (Date.now() - t0) / MAX_MS) * 100 + '%'; }
      if (job.tried() < PLANS && Date.now() - t0 < MAX_MS) return void setTimeout(slice, 0);
      st.best = job.result(); save(); if (el) splashBest(me, st.best, c.nothing);
    })();
  }
  function bright(v) { return v < 40 ? '#f0907a' : v < 65 ? '#f0cf7a' : '#7fdcb9'; }
  function splashRows(me, best) {
    var s0 = G.st.start.basin;
    $('splashRows').innerHTML = PILLARS.map(function (p) {
      var k = p[0], v = me.basin[k], t = R.targets[k];
      return '<div class="srow"><span class="k">' + p[1] + '</span><span class="nums"><b>' + Math.round(v) + '</b>' + (best ? ' <span>best ' + Math.round(best.basin[k]) + '</span>' : '') + ' <small class="' + (v >= t ? 'met' : '') + '">' + (v >= t ? 'target ' + t + ' met' : 'target ' + t + ' missed') + '</small></span>' +
        '<span class="sbar">' + (best ? '<i class="b" style="width:' + best.basin[k] + '%"></i>' : '') + '<i class="m" style="width:' + v + '%;background:' + bright(v) + '"></i><em class="t" style="left:' + t + '%"></em><em class="s" style="left:' + s0[k] + '%"></em></span></div>';
    }).join('') + '<p class="key"><i class="kt"></i>target <i class="ks"></i>where it stood in ' + R.startYear + (best ? ' <i class="kb"></i>best plan found' : '') + '</p>';
  }
  function splashBest(me, best, nothing) {
    var gap = best.basin.overall - nothing, share = gap > 0 ? E.clamp((me.basin.overall - nothing) / gap) : 1, bestOut = best.moves.filter(function (m) { return m.type === 'remove_dam'; }), left = Math.floor(G.st.budget);
    $('bestBox').innerHTML = '<span>Best plan found</span><b style="color:' + bright(best.basin.overall) + '">' + Math.round(best.basin.overall) + '</b><small>' + (best.won ? 'all targets met in ' + best.wonAt : 'could not meet every target either') + '</small>';
    splashRows(me, best);
    $('verdict').innerHTML = best.yours ? '<p class="verdict"><b>Yours is the best plan found.</b> None of ' + best.tried + ' other plans beat it.</p>' : '<p class="verdict">You got <b>' + Math.round(share * 100) + '%</b> of the way from doing nothing to the best plan found.</p>';
    if (best.yours) { $('splashPlan').innerHTML = chart(me, null); return; }
    var use = function (d, type) { var m = d.moves.filter(function (x) { return x.type === type; }); if (!m.length) return '<span class="none">none</span>'; var a = m.map(function (x) { return x.year; }), mid = a[Math.floor(a.length / 2)]; return '<b>' + m.length + '</b> <small>' + (type === 'remove_dam' ? 'ordered ' : a.length === 1 ? 'in ' + a[0] : 'half by ') + (type === 'remove_dam' ? (a[0] === a[a.length - 1] ? a[0] : a[0] + '–' + a[a.length - 1]) : a.length === 1 ? '' : mid) + '</small>'; };
    var h = chart(me, best) + '<h3>What the best plan did differently</h3><table><tr><th></th><th>You</th><th>Best plan</th></tr>';
    WORK.forEach(function (w) { var a = use(me, w[0]), b = use(best, w[0]); if (a === b && a.indexOf('none') > 0) return; h += '<tr><td>' + w[1] + '</td><td>' + a + '</td><td>' + b + '</td></tr>'; });
    h += '<tr><td>Spent on projects</td><td><b>$' + me.spent + 'M</b>' + (left >= 1 ? ' <small>$' + left + 'M unused</small>' : '') + '</td><td><b>$' + best.spent + 'M</b></td></tr></table>';
    h += timeline(best) + '<p class="fine">Found by replaying your game ' + best.tried + ' times with different plans, looking for the highest overall health in ' + (R.startYear + R.years) + '. There are far too many plans to try them all, so a better one may exist.</p>';
    $('splashPlan').innerHTML = h;
  }

  /* Overall health year by year, the player's river against the best plan. */
  function chart(me, best) {
    var y0 = R.startYear, y1 = y0 + R.years, X = function (y) { return 34 + (y - y0) / (y1 - y0) * 552; }, Y = function (v) { return 190 - v / 100 * 176; }, h = '<h3>How it unfolded</h3><svg class="chart" viewBox="0 0 600 216" role="img" aria-label="Overall health by year"><g class="grid">';
    [0, 25, 50, 75, 100].forEach(function (v) { h += '<path d="M34 ' + Y(v) + 'H586"/><text x="28" y="' + (Y(v) + 4) + '" text-anchor="end">' + v + '</text>'; });
    for (var y = y0; y <= y1; y += 10) h += '<text x="' + X(y) + '" y="210" text-anchor="' + (y === y1 ? 'end' : 'middle') + '">' + y + '</text>';
    h += '</g>';
    [[best, 'b', 'Best plan'], [me, 'y', 'You']].forEach(function (d) {
      if (!d[0]) return; var at = {}; d[0].path.forEach(function (q) { at[q[0]] = q[1]; });
      h += '<path class="' + d[1] + '" d="M' + d[0].path.map(function (q) { return X(q[0]).toFixed(1) + ' ' + Y(q[1]).toFixed(1); }).join(' L') + '"/>';
      d[0].moves.forEach(function (m) { if (m.out && at[m.out] !== undefined) h += '<rect class="' + d[1] + '" x="' + (X(m.out) - 5) + '" y="' + (Y(at[m.out]) - 5) + '" width="10" height="10"><title>' + esc(m.dam) + ' out, ' + m.out + '</title></rect>'; });
    });
    return h + '</svg><p class="key left"><i class="ly"></i>you' + (best ? ' <i class="lb"></i>best plan' : '') + ' <i class="sq"></i>a dam comes out</p>';
  }
  /* Every move of the best plan, in the order it was made. */
  function timeline(best) {
    var years = [], by = {}, health = {}; best.path.forEach(function (q) { health[q[0]] = q[1]; });
    best.moves.forEach(function (m) { if (!by[m.year]) { by[m.year] = {}; years.push(m.year); } var g = by[m.year]; if (m.dam) { (g.dams = g.dams || []).push(m); return; } var k = g[m.type] = g[m.type] || {}; k[m.node] = (k[m.node] || 0) + 1; });
    var row = function (y) {
      var g = by[y], o = '<li><b>' + y + (health[y] !== undefined ? '<small>health ' + Math.round(health[y]) + '</small>' : '') + '</b><div>';
      (g.dams || []).forEach(function (m) { o += '<p class="dm">⛏️ Remove ' + esc(m.dam) + ' <small>ordered in ' + E.SEASONS[m.season].toLowerCase() + (m.out ? ', out in ' + m.out : '') + '</small></p>'; });
      TOOLS.forEach(function (t) { if (!g[t.id] || t.id === 'dams') return; o += '<p>' + t.icon + ' ' + t.name + ': ' + P.order.filter(function (id) { return g[t.id][id]; }).map(function (id) { return esc(P.byId[id].name) + (g[t.id][id] > 1 ? ' ×' + g[t.id][id] : ''); }).join(', ') + '</p>'; });
      return o + '</div></li>';
    }, cut = R.startYear + 12, early = years.filter(function (y) { return y <= cut; }), late = years.filter(function (y) { return y > cut; });
    return '<h3>The best plan, year by year</h3><ol class="plan">' + early.map(row).join('') + '</ol>' + (late.length ? '<details><summary>Show ' + late[0] + ' to ' + late[late.length - 1] + '</summary><ol class="plan">' + late.map(row).join('') + '</ol></details>' : '');
  }

  function showSummary() {
    if (G.st.over) return showSplash();
    var st = G.st, end = st.over || st.won, sc = E.score(st, R).basin, est = M.estimate(st, R).basin, c = end ? E.contributions(st, R) : null, W = E.when(R, st.t), h = '';
    h += '<h2>' + (st.won ? 'The Klamath is restored' : st.over ? 'The game is over' : 'Progress so far') + '</h2>';
    if (st.won) h += '<p>All three targets were met in <b>' + st.wonAt + '</b>, ' + (st.wonAt - R.startYear) + ' years in.' + (st.over ? '' : ' You can keep playing to ' + (R.startYear + R.years) + '.') + '</p>';
    else if (st.over) h += '<p>It is ' + W.year + ' and the river did not reach all three targets. Look at which score fell short, and what was holding it down.</p>';
    h += '<table class="sum"><tr><th>Score</th><th>' + R.startYear + '</th><th>' + W.year + '</th><th>Target</th></tr>';
    PILLARS.forEach(function (p) {
      var q = est[p[0]], a = end ? st.start.basin[p[0]] : st.mon.est0.basin[p[0]].v, b = end ? sc[p[0]] : q.v, t = R.targets[p[0]];
      if (!end) { h += '<tr><td>' + p[1] + '</td><td>about ' + Math.round(a) + '</td><td><b>' + Math.round(q.lo) + '–' + Math.round(q.hi) + '</b> ' + bandOf(q) + range(q, t) + '</td><td>' + t + '</td></tr>'; return; }
      h += '<tr><td>' + p[1] + '</td><td>' + Math.round(a) + '</td><td><b>' + Math.round(b) + '</b> ' + band(Math.round(b)) + bar(b / 100) + '</td><td class="' + (b >= t ? 'met' : '') + '">' + t + (b >= t ? ' ✓' : '') + '</td></tr>';
    });
    h += '</table>';
    if (!end) h += '<p>These are estimates from what you have measured and the five-year reviews. The true scores are revealed when the river is restored or time runs out.</p>';
    else h += '<p class="note">An independent panel surveyed every reach. These are the true scores; you had them at ' + PILLARS.map(function (p) { return Math.round(est[p[0]].lo) + '–' + Math.round(est[p[0]].hi); }).join(', ') + '.</p>';
    if (end) h += '<p>Overall health went from <b>' + Math.round(c.start) + '</b> to <b>' + Math.round(c.now) + '</b>. Left alone, the river would be at <b>' + Math.round(c.nothing) + '</b>: the climate is warming and nothing gets better by itself.</p>';
    if (end && st.log.length) {
      h += '<h3>What your actions added</h3><ul class="contrib">';
      c.groups.forEach(function (g) {
        h += '<li><span>' + g.name + '</span>' + bar(Math.max(0, g.points) / 25, '#1f7a70') + '<b>' + (g.used ? (g.points >= 0 ? '+' : '&minus;') + Math.abs(g.points).toFixed(1) : 'not used') + '</b></li>';
      });
      h += '</ul><p class="note">Points of overall health that would be missing without each group of actions. They overlap, because the actions help each other: cleaner water from upstream is worth more once fish can reach it.</p>';
    }
    h += '<div class="btns">' + '<button class="alt" data-open="new">New game</button><button data-close>Keep playing</button>' + '</div>';
    modal(h);
  }

  /* ---------- input ---------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-node],[data-act],[data-speed],[data-tool],[data-info],[data-open],[data-close],[data-view],[data-apply],[data-cam],[data-mode],[data-method],[data-start],[data-watch],[data-stop],[data-measure],[data-fieldskip],[data-fieldclose],[data-splashclose],[data-learn],[data-boomplay],[data-boomnext],[data-boomskip],[data-nudgeclose],[data-playfilm],[data-undo],[data-more],[data-untool],[data-canceldam],[data-still],[data-sound],[data-mute],[data-setting],[data-showmap],[data-coachskip],#menuBtn,#scene');
    if (!t && ev.target.closest('#map')) t = nearestReach(ev);
    if (!t) return;
    if (t.matches('g.node') && ev.detail) t = nearestReach(ev) || t;
    var byKey = ev.detail === 0; // pressed from the keyboard or by assistive technology
    if (t.dataset.boomnext !== undefined) return nextBlast();
    if (t.dataset.boomskip !== undefined) return endBlasts();
    if (t.dataset.boomplay !== undefined) { demo.wait = false; scene.setStill(false); scene.clear(); render(true); fireBlast(demo.list[demo.i], false); return blastCard(); }
    if (demo && !t.matches('[data-speed],[data-cam],[data-sound],[data-mute],[data-boomplay],#scene')) endBlasts(true); // the player has moved on
    if (t.dataset.nudgeclose !== undefined) { G.nudge = false; return renderNudge(); }
    if (t.dataset.playfilm !== undefined) { var pf = $('modalBody').querySelector('.film').play(); if (pf) pf.catch(function () { /* the error message covers it */ }); return; }
    if (t.dataset.undo !== undefined) return undoLast();
    if (t.dataset.more !== undefined) { G.more = !more(); return render(); }
    if (t.dataset.untool !== undefined) { var from = G.mode === 'monitor' ? '[data-method="' + G.method + '"]' : '[data-tool="' + G.tool + '"]'; if (G.mode === 'monitor') G.method = null; else G.tool = 'inspect'; render(); quiet = true; $('tools').querySelector(from).focus({ preventScroll: true }); quiet = false; return; }
    if (t.dataset.canceldam) return cancelDam(t.dataset.canceldam);
    if (t.dataset.still !== undefined) return setSetting('still', !S.still);
    if (t.dataset.sound !== undefined) { var vb = $('volume'); vb.hidden = !vb.hidden; t.setAttribute('aria-expanded', String(!vb.hidden)); return; }
    if (t.dataset.mute !== undefined) return setSetting('mute', !S.mute);
    if (t.dataset.setting) { setSetting(t.dataset.setting, !S[t.dataset.setting]); return showSettings(t.dataset.setting); }
    if (t.dataset.showmap !== undefined) return $('mapbox').scrollIntoView({ behavior: S.still ? 'auto' : 'smooth', block: 'start' });
    if (t.dataset.coachskip !== undefined) return coach(0);
    if (t.id === 'menuBtn') return showMenu();
    if (t.id === 'scene') { var r = t.getBoundingClientRect(); if (!(scene.dragged && scene.dragged())) scene.poke(ev.clientX - r.left, ev.clientY - r.top); return; }
    if (t.dataset.apply !== undefined) return useTool(G.sel);
    if (t.dataset.cam) { if (scene.camera) scene.camera(t.dataset.cam); return; }
    if (t.dataset.close !== undefined) return closeModal();
    if (t.dataset.open) {
      var o = t.dataset.open;
      if (o === 'menu') return showMenu();
      if (o === 'releases') return showReleaseNotes();
      if (o === 'intro') return showIntro();
      if (o === 'film') return showFilm();
      if (o === 'real') return showReal();
      if (o === 'settings') return showSettings();
      if (o === 'summary') return showSummary();
      if (o === 'new') return showNewConfirm();
      if (o === 'newyes') { searching++; inMenu = false; $('modal').hidden = true; endFilm(); closeSplash(); modalTrigger = null; newGame(); return showIntro(); }
    }
    if (t.dataset.info) return showInfo(t.dataset.info, t.dataset.why);
    if (t.dataset.speed) return setSpeed(+t.dataset.speed);
    if (t.dataset.mode) { G.mode = t.dataset.mode; G.refused = null; return render(); }
    if (t.dataset.method) { G.method = G.method === t.dataset.method ? null : t.dataset.method; return picked(G.method, byKey); }
    if (t.dataset.measure) { G.mode = 'monitor'; G.method = t.dataset.measure; return picked(true, byKey, true); }
    if (t.dataset.start) return startProgram(t.dataset.start);
    if (t.dataset.watch) { var pr = G.st.mon.programs.filter(function (p) { return p.id === +t.dataset.watch; })[0]; if (pr) { G.sel = pr.node; G.view = 'now'; render(); showField(pr.last, false); } return; }
    if (t.dataset.stop) { var off = M.stop(G.st, +t.dataset.stop); if (off) { G.undo.push({ t: G.st.t, stopped: off, short: 'stopping ' + M.METHODS[off.method].name.toLowerCase() }); toast(M.METHODS[off.method].name + ' stopped. Its readings are kept.', 'mon'); } save(); return render(); }
    if (t.dataset.learn) return showLesson(t.dataset.learn);
    if (t.dataset.splashclose !== undefined) return closeSplash();
    if (t.dataset.fieldskip !== undefined) return field.skip();
    if (t.dataset.fieldclose !== undefined) return closeField();
    if (t.dataset.tool && t.getAttribute('aria-disabled')) { G.refused = { node: G.sel, tool: t.dataset.tool }; if (G.tool === t.dataset.tool) G.tool = 'inspect'; return render(); }
    if (t.dataset.tool) { G.tool = G.tool === t.dataset.tool ? 'inspect' : t.dataset.tool; return picked(G.tool !== 'inspect', byKey); }
    if (t.dataset.view) { G.view = t.dataset.view; return render(true); }
    if (t.dataset.act) { closeModal(); return doAct(t.dataset.act, t.dataset.dam, t.dataset.timing); }
    if (t.dataset.node) {
      var same = G.sel === t.dataset.node, look = t.dataset.look !== undefined || t.classList.contains('toast');
      G.sel = t.dataset.node; G.view = 'now'; if (!same && fieldRes) closeField(); var no = blocked(G.tool); if (no && !no.poor) G.tool = 'inspect'; G.refused = null; if (G.coach === 1) G.coach = G.tool === 'inspect' ? 2 : 3; save(); render(!same);
      if (phone() && !t.closest('#mapbox') && !t.closest('#chips')) $('scenebox').scrollIntoView({ behavior: S.still ? 'auto' : 'smooth', block: 'start' });
    }
  });
  /* A tool or a measurement was picked: back to the present, details over the river. */
  function picked(on, byKey, jump) {
    G.refused = null; if (on) { G.view = 'now'; if (G.coach === 1 || G.coach === 2) G.coach = 3; } else if (G.coach === 3) G.coach = 2;
    render();
    if (!on) return;
    if (byKey || jump) { quiet = true; $('sheetTitle').focus({ preventScroll: true }); quiet = false; }
    var box = $('scenebox').getBoundingClientRect(), bar = phone() ? 60 : 80;
    if (jump || box.top < bar - 4 || (phone() && box.top > bar + 40) || box.bottom > window.innerHeight + 4) $('scenebox').scrollIntoView({ behavior: S.still ? 'auto' : 'smooth', block: 'start' });
  }
  /* A finger is wider than a river: take the reach nearest to the touch. */
  var reachPoints = null;
  function nearestReach(ev) {
    var map = $('map'), label = ev.target.closest('.lbl'), scale = map.getBoundingClientRect().width / map.viewBox.baseVal.width, best = null, at = 30; // pixels
    if (label) return label;
    if (!reachPoints) { reachPoints = []; map.querySelectorAll('g.node').forEach(function (g) { var p = g.querySelector('.hit'), n = p.getTotalLength(), k = Math.ceil(n / 12); for (var i = 0; i <= k; i++) { var q = p.getPointAtLength(n * i / k); reachPoints.push([g, q.x, q.y]); } var lake = P.byId[g.dataset.node].lake; if (lake) reachPoints.push([g, lake[0], lake[1]]); }); }
    var m = map.getScreenCTM().inverse(), x = m.a * ev.clientX + m.e, y = m.d * ev.clientY + m.f;
    reachPoints.forEach(function (q) { var d = Math.hypot(q[1] - x, q[2] - y) * scale; if (d < at) { at = d; best = q[0]; } });
    return best;
  }
  document.addEventListener('toggle', function (ev) { var d = ev.target; if (d.matches && d.matches('details[data-year]')) { if (d.open) G.openYears[d.dataset.year] = 1; else delete G.openYears[d.dataset.year]; } }, true);
  document.addEventListener('input', function (ev) { if (ev.target.dataset.vol === undefined) return; S.mute = false; setSetting('vol', +ev.target.value); });
  document.addEventListener('click', function (ev) { if (!$('volume').hidden && !ev.target.closest('#volume, #soundBtn')) { $('volume').hidden = true; $('soundBtn').setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && !$('volume').hidden) { $('volume').hidden = true; $('soundBtn').setAttribute('aria-expanded', 'false'); $('soundBtn').focus(); return; }
    var dialog = !$('modal').hidden ? $('modalCard') : !$('splash').hidden ? $('splash') : null;
    if (ev.key === 'Tab' && dialog) {
      var controls = dialog.querySelectorAll('button:not(:disabled):not([tabindex="-1"]), a[href], summary, input, video');
      var current = Array.prototype.indexOf.call(controls, document.activeElement);
      if (controls.length && (current === -1 || current === (ev.shiftKey ? 0 : controls.length - 1))) {
        ev.preventDefault(); controls[ev.shiftKey ? controls.length - 1 : 0].focus();
      }
    }
    var tab = ev.target.closest && ev.target.closest('[role="tab"]');
    if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(ev.key) >= 0) {
      ev.preventDefault();
      var list = tab.closest('[role="tablist"]'), tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]')), i = tabs.indexOf(tab), id = list.id;
      i = ev.key === 'Home' ? 0 : ev.key === 'End' ? tabs.length - 1 : (i + (ev.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[i].click();
      (id ? $(id) : $('modalCard')).querySelector('[role="tab"][aria-selected="true"]').focus();
      return;
    }
    if (ev.key === 'Escape' && !$('tip').hidden) { $('tip').hidden = true; return; }
    if (ev.key === 'Escape') { if (!$('modal').hidden) closeModal(); else if (!$('splash').hidden) closeSplash(); else if (demo) endBlasts(); else if (!$('field').hidden) closeField(); else if (!$('sheet').hidden) $('sheet').querySelector('[data-untool]').click(); }
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('g.node')) { ev.preventDefault(); ev.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); return; }
    if (S.keys && ev.key === ' ' && !dialog && (ev.target === document.body || ev.target.id === 'scene' || (ev.target.closest && ev.target.closest('#timebar')))) { ev.preventDefault(); setSpeed(G.speed ? 0 : (G.lastSpeed || 1)); }
    if (S.keys && !dialog && ['1', '2', '3'].indexOf(ev.key) >= 0 && ev.target === document.body) setSpeed(+ev.key);
  });

  var budgetTip = 'Projects: you start with ' + money(R.startBudget) + ' and receive ' + money(R.annualBudget) + ' every winter. What you do not spend carries over, so you can save for a dam.\n\nMonitoring: ' + small(M.yearly(R)) + ' a year, kept separate. Running programs are paid from it each winter, and whatever is left at the end of the year is lost.';
  $('budgetBox').dataset.tip = budgetTip;
  $('budgetBox').setAttribute('aria-description', budgetTip);
  function tipFor(el) {
    var t = el && el.closest && el.closest('[data-tip]'), b = $('tip');
    if (quiet) return;
    // a chosen tool shows its details over the river; on touch the line under the tools does the job
    if (!t || (t.matches('.tool') && (t.getAttribute('aria-pressed') === 'true' || !window.matchMedia('(hover: hover)').matches))) { b.hidden = true; return; }
    b.textContent = t.dataset.tip;
    var photo = ORGANISM_PHOTOS[t.dataset.organism];
    if (photo) {
      var image = document.createElement('img');
      image.src = photo[0];
      image.alt = photo[1] || t.textContent.trim();
      b.prepend(image);
    }
    b.hidden = false;
    var r = t.getBoundingClientRect(), w = b.offsetWidth, height = b.offsetHeight;
    var above = r.top - height - 8, below = r.bottom + 8;
    var top = above >= 6 || (below + height > window.innerHeight - 6 && r.top > window.innerHeight - r.bottom) ? above : below;
    b.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px';
    b.style.top = Math.max(6, Math.min(window.innerHeight - height - 6, top)) + 'px';
  }
  function hideTipOnLeave(ev) {
    var trigger = ev.target.closest && ev.target.closest('[data-tip]');
    if (trigger && !trigger.contains(ev.relatedTarget)) $('tip').hidden = true;
  }
  document.addEventListener('mouseover', function (e) { tipFor(e.target); });
  document.addEventListener('mouseout', hideTipOnLeave);
  document.addEventListener('focusin', function (e) { tipFor(e.target); });
  document.addEventListener('focusout', hideTipOnLeave);
  document.addEventListener('scroll', function () { $('tip').hidden = true; }, true);

  document.querySelector('.skip').addEventListener('click', function (ev) { ev.preventDefault(); $('stage').focus(); $('stage').scrollIntoView(); });
  $('volume').innerHTML = volumeHtml('volView'); applyStill(); applySound();
  buildMap();
  if (load()) {
    G.yearSnap = E.snapshot(G.st, R); save(); render(true);
    if (G.st.over) showSplash(); else if (G.st.t || G.st.log.length) toast('Welcome back. It is ' + E.when(R, G.st.t).seasonName.toLowerCase() + ' ' + E.when(R, G.st.t).year + ', and time is paused.', 'good');
  } else { newGame(); showIntro(); }
  window.riverWovenReady = true;
  requestAnimationFrame(loop);
  window.simRiverDebug = { G: G, tick: tick, scene: scene, setSpeed: setSpeed, sound: NOISE, field: function () { return field; } };
})();
