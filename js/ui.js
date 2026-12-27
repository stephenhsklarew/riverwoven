/* simRiver screen. All game rules live in engine.js and the animated river
   view in scene.js; this file wires them to the page. */
(function () {
  'use strict';
  var E = window.SimRiver, R = window.SimRiverKlamath, P = E.prepare(R);
  var SAVE_KEY = 'simriver.' + R.id + '.v1';
  var G = { st: null, sel: 'irongate', news: [], report: null, view: 'now', tool: 'inspect', speed: 0, acc: 0, yearSnap: null, startOnClose: false };
  var $ = function (id) { return document.getElementById(id); };
  var PILLARS = [['form', 'Natural form'], ['water', 'Water quality'], ['life', 'Native community']];
  var DUR = [Infinity, 6, 2.2, 0.7]; // seconds per season at each speed
  var TOOLS = [
    { id: 'inspect', icon: '🔍', name: 'Look' },
    { id: 'remove_dam', icon: '⛏️', name: 'Remove dam', cost: '40–150' },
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
  function lerp(a, b, t) { return a + (b - a) * t; }
  function mix(c1, c2, t) { return [0, 1, 2].map(function (i) { return Math.round(lerp(c1[i], c2[i], t)); }); }
  function rgb(c) { return 'rgb(' + c.join(',') + ')'; }
  function health(v) {
    var lo = [163, 67, 47], mid = [216, 178, 74], hi = [31, 122, 112], t = E.clamp(v / 100);
    return rgb(t < 0.5 ? mix(lo, mid, t * 2) : mix(mid, hi, (t - 0.5) * 2));
  }

  /* ---------- explanations (PRD FR-23) ---------- */
  var INFO = {
    budget: ['Budget', 'Money for restoration, in millions of dollars. You start with ' + money(R.startBudget) + ' and receive ' + money(R.annualBudget) + ' every winter. What you do not spend carries over, so you can save for a dam.'],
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
    fixed: ['Dams that stay', 'Some dams upstream are not removable in this version, and they hold this score down.'],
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
      if (s && s.st && s.st.v === 1 && s.st.river === R.id) { G.st = s.st; G.sel = s.sel || G.sel; G.news = s.news || []; return true; }
    } catch (e) { /* no save */ }
    return false;
  }
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ st: G.st, sel: G.sel, news: G.news.slice(0, 40) })); } catch (e) { /* storage full or blocked */ } }
  function newGame() {
    G.st = E.newGame(R, (Date.now() ^ (Math.random() * 1e9)) >>> 0);
    G.news = []; G.report = null; G.view = 'now'; G.sel = 'irongate'; G.tool = 'inspect'; G.speed = 0; G.acc = 0;
    G.yearSnap = E.snapshot(G.st, R);
    save(); render(true);
  }
  function startSt() { return { dams: {}, nodes: G.st.start.nodes, seed: G.st.seed, t: 0 }; }
  function usable(type, id) {
    var list = E.actionsFor(G.st, R, id).filter(function (a) { return a.type === type; });
    return { list: list, ok: list.filter(function (a) { return a.enabled; }) };
  }

  /* ---------- top bar and clock ---------- */
  function renderTop(sc) {
    var W = E.when(R, G.st.t), yt = E.yearType(R, G.st.seed, W.year);
    $('when').textContent = W.seasonName + ' ' + W.year;
    $('yeartype').textContent = G.st.over ? 'Game over' : yt === 'normal' ? '' : E.YEAR_TYPES[yt].label.replace(/^an? /, '');
    $('yeartype').className = 'yt ' + yt;
    $('budget').textContent = money(G.st.budget);
    $('scores').innerHTML = PILLARS.map(function (p) {
      var v = sc.basin[p[0]], t = R.targets[p[0]];
      return '<button class="score" data-info="' + p[0] + '"><span class="k">' + p[1] + '</span>' +
        '<span class="bar"><i style="width:' + v.toFixed(1) + '%;background:' + health(v) + '"></i><em style="left:' + t + '%" title="Target ' + t + '"></em></span>' +
        '<b>' + Math.round(v) + '</b><span class="tg' + (v >= t ? ' met' : '') + '">' + (v >= t ? 'target met' : 'target ' + t) + '</span></button>';
    }).join('');
    renderSpeed();
  }
  function renderSpeed() {
    Array.prototype.forEach.call(document.querySelectorAll('#timebar [data-speed]'), function (b) {
      b.setAttribute('aria-pressed', String(+b.dataset.speed === G.speed)); b.disabled = G.st.over;
    });
  }
  function setSpeed(s) { if (G.st.over) s = 0; G.speed = s; if (s) G.lastSpeed = s; if (!s) G.acc = 0; renderSpeed(); }

  /* ---------- map: built once, then updated in place ---------- */
  function pathD(pts) { return pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ' ' + p[1]; }).join(' '); }
  function buildMap() {
    var m = R.map, h = '';
    h += '<rect x="0" y="-12" width="1080" height="712" class="land"/>';
    h += '<path class="sea" d="M0 -12 L60 -12 ' + m.coast.map(function (p) { return 'L' + p[0] + ' ' + p[1]; }).join(' ') + ' L0 700 Z"/>';
    h += '<line class="stateline" x1="60" x2="1080" y1="' + m.stateLine + '" y2="' + m.stateLine + '"/>';
    m.places.forEach(function (p) { h += '<text class="place ' + p.cls + '" x="' + p.x + '" y="' + p.y + '">' + p.name + '</text>'; });
    R.nodes.forEach(function (n, ni) {
      var d = pathD(n.path), wide = n.type === 'main' ? 15 : n.type === 'lake' ? 12 : 9;
      h += '<g class="node" data-node="' + n.id + '" tabindex="0" role="button">';
      if (n.lake) {
        h += '<ellipse class="halo" cx="' + n.lake[0] + '" cy="' + n.lake[1] + '" rx="' + (n.lake[2] + 8) + '" ry="' + (n.lake[3] + 8) + '" stroke-width="3"/>';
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
        var a = n.path[n.path.length - 2], b = n.path[n.path.length - 1], t = 1 - i * 0.45;
        var x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI + 90;
        h += '<g transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + ang.toFixed(0) + ')" class="dam' + (dm.removable ? '' : ' fixed') + '" data-dam="' + dm.id + '"><title>' + esc(dm.name) + '</title><rect x="-15" y="-4" width="30" height="8" rx="1.5"/></g>';
      });
    });
    R.nodes.forEach(function (n) {
      h += '<text class="lbl" data-lbl="' + n.id + '" x="' + n.label[0] + '" y="' + n.label[1] + '" text-anchor="' + (n.label[2] || 'start') + '">' + esc(n.name.replace(' and Klamath Project', '').replace(' and wetlands', '').replace(' and estuary', '')) + '</text>';
    });
    $('map').innerHTML = h;
    $('chips').innerHTML = P.order.map(function (id) { return '<button role="listitem" class="chip" data-node="' + id + '"><i></i>' + esc(P.byId[id].name) + '</button>'; }).join('');
  }
  function renderMap(sc) {
    var armed = G.tool !== 'inspect';
    $('mapbox').classList.toggle('armed', armed);
    R.nodes.forEach(function (n) {
      var g = $('map').querySelector('g.node[data-node="' + n.id + '"]'), s = sc.nodes[n.id], x = G.st.nodes[n.id], col = health(s.overall);
      var can = armed && usable(G.tool, n.id).ok.length > 0;
      g.setAttribute('class', 'node' + (n.id === G.sel ? ' sel' : '') + (armed ? (can ? ' can' : ' cant') : '') + (E.slack(G.st, R, n.id) ? ' still' : '') + (x.w.pulse > 0.15 ? ' muddy' : ''));
      g.setAttribute('aria-label', n.name + ', health ' + Math.round(s.overall));
      var f = g.querySelector('.fillc'), r = g.querySelector('.strokec');
      if (f) f.setAttribute('fill', col); if (r) r.setAttribute('stroke', col);
      var sea = ['chinook', 'coho', 'steelhead', 'lamprey'].filter(function (sp) { return n.species.indexOf(sp) >= 0; });
      var mean = sea.length ? sea.reduce(function (a, sp) { return a + (x.pop[sp] || 0); }, 0) / sea.length : 0;
      Array.prototype.forEach.call(g.querySelectorAll('.mfish'), function (c, i) { c.style.display = mean > [0.02, 0.2, 0.45][i] ? '' : 'none'; });
      $('map').querySelector('[data-lbl="' + n.id + '"]').setAttribute('class', 'lbl' + (n.id === G.sel ? ' sel' : ''));
      var chip = $('chips').querySelector('[data-node="' + n.id + '"]');
      chip.className = 'chip' + (n.id === G.sel ? ' sel' : '') + (armed ? (can ? ' can' : ' cant') : '');
      chip.firstChild.style.background = col;
      n.dams.forEach(function (dm) {
        var d = $('map').querySelector('[data-dam="' + dm.id + '"]'), gone = !!G.st.dams[dm.id];
        d.setAttribute('class', 'dam' + (gone ? ' gone' : '') + (dm.removable ? '' : ' fixed'));
        d.querySelector('title').textContent = dm.name + (gone ? ' (removed ' + G.st.dams[dm.id] + ')' : '');
      });
    });
  }

  /* ---------- the river view ---------- */
  function viewOf(n, st, mode) {
    var x = st.nodes[n.id], w = x.w, a = E.annual(x, n), res = E.reservoir(st, R, n.id), lake = n.type === 'lake';
    var sea = ['chinook', 'coho', 'steelhead'].filter(function (sp) { return n.species.indexOf(sp) >= 0; });
    var salmon = sea.length ? sea.reduce(function (s, sp) { return s + (x.pop[sp] || 0); }, 0) / sea.length : 0;
    var dam = n.dams.filter(function (d) { return d.reservoir && !st.dams[d.id]; })[0];
    var view = {
      key: n.id + ':' + mode, seedN: R.nodes.indexOf(n) * 13, lake: lake, res: res, drained: !!x.drained, slack: !!(lake || res),
      flowRel: w.flowRel, A: w.A, turb: E.clamp((w.Tb - 0.2) / 0.8), pulse: E.clamp(w.pulse), riparian: x.riparian, ripT: x.ripT,
      flood: x.flood, marsh: x.marsh, invasive: x.invasive, salmon: salmon, lamprey: x.pop.lamprey || 0, trout: x.pop.redband || 0, sucker: x.pop.sucker || 0,
      insects: x.insects, wild: x.wild, season: mode === 'start' ? (R.startSeason || 0) : E.when(R, G.st.t).season
    };
    var what = lake ? 'A shallow natural lake' : res ? 'Reservoir behind ' + dam.name : x.drained ? 'The river back in its old channel, crossing the drained reservoir bed' : 'Free-flowing river';
    var notes = [];
    if (w.pulse > 0.15) notes.push('brown with released mud');
    else if (view.slack && w.A > 0.6) notes.push('blue-green algae bloom');
    else if (w.A > 0.3) notes.push('green with algae');
    if (!lake && !res && w.flowRel < 0.55) notes.push('running low');
    if (x.drained && x.riparian < 0.4) notes.push('bare mud on the old lake bed');
    if (a.DOmin < 3) notes.push('too little oxygen for most fish');
    view.caption = what + (notes.length ? ': ' + notes.join(', ') : '') + '.';
    return view;
  }
  function renderScene(snap) {
    var n = P.byId[G.sel], old = G.view === 'start', v = viewOf(n, old ? startSt() : G.st, G.view);
    scene.set(v, snap);
    $('reachName').textContent = n.name;
    $('reachCap').textContent = v.caption;
    Array.prototype.forEach.call(document.querySelectorAll('#viewtoggle button'), function (b) { b.setAttribute('aria-selected', String(b.dataset.view === G.view)); });
  }

  /* ---------- tools ---------- */
  function renderTools() {
    $('tools').innerHTML = TOOLS.map(function (t) {
      var cost = t.cost || (E.ACTIONS[t.id] && E.ACTIONS[t.id].cost), short = E.ACTIONS[t.id] && cost && !t.cost && cost > G.st.budget;
      return '<button class="tool' + (short ? ' short' : '') + '" data-tool="' + t.id + '" aria-pressed="' + (G.tool === t.id) + '"><span class="ic" aria-hidden="true">' + t.icon + '</span><span class="nm">' + t.name + '</span>' + (cost ? '<span class="ct">$' + cost + 'M</span>' : '<span class="ct">&nbsp;</span>') + '</button>';
    }).join('');
    var n = P.byId[G.sel], h;
    if (G.tool === 'inspect') h = '<b>Pick a tool</b>, then pick a reach on the map and press Apply. Reaches where the tool can be used light up.';
    else {
      var u = usable(G.tool, G.sel), a = u.ok[0] || u.list[0], t = TOOLS.filter(function (x) { return x.id === G.tool; })[0];
      h = '<b>' + t.icon + ' ' + (a ? esc(a.label.replace(/^Remove .*/, 'Remove dam')) : t.name) + '.</b> ' + (a ? esc(a.desc) : '') + ' ';
      var cost = u.ok.length ? (G.tool === 'remove_dam' ? '' : ' · ' + money(u.ok[0].cost)) : '';
      h += '<span class="applyrow"><button class="apply" data-apply' + (u.ok.length && !G.st.over ? '' : ' disabled') + '>Apply to ' + esc(n.name) + cost + '</button>';
      if (u.ok.length) h += '<span class="yes">or pick another lit-up reach on the map.</span>';
      else h += '<span class="no">' + esc(a ? a.why : 'Nothing for this tool to do here.') + ' Pick a lit-up reach on the map.</span>';
      h += '</span>';
    }
    $('toolhint').innerHTML = h;
  }
  function toast(text, type, node) {
    var d = document.createElement(node ? 'button' : 'div');
    d.className = 'toast ' + (type || ''); d.textContent = text; if (node) d.dataset.node = node;
    $('toasts').appendChild(d);
    while ($('toasts').children.length > (window.innerWidth < 900 ? 2 : 3)) $('toasts').removeChild($('toasts').firstChild);
    setTimeout(function () { d.classList.add('out'); setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 500); }, 5200);
  }
  function useTool(id) {
    if (G.tool === 'inspect' || G.st.over) return;
    if (G.view === 'start') return;
    var u = usable(G.tool, id), n = P.byId[id];
    if (!u.ok.length) { toast(u.list[0] ? u.list[0].why : 'Nothing for this tool to do on ' + n.name + '.', 'warn'); return; }
    if (G.tool === 'remove_dam') {
      var h = '<h2>Remove a dam</h2><p>' + esc(u.ok[0].desc) + '</p>';
      u.ok.forEach(function (a) {
        h += '<div class="pick"><div class="ah"><b>' + esc(a.label.replace('Remove ', '')) + '</b><span class="cost">' + money(a.cost) + '</span></div><div class="btns"><button data-act="remove_dam" data-dam="' + a.dam + '" data-timing="winter">Draw down next winter</button><button class="alt" data-act="remove_dam" data-dam="' + a.dam + '" data-timing="now">Start now</button></div></div>';
      });
      return modal(h + '<div class="btns"><button class="alt" data-close>Cancel</button></div>');
    }
    doAct(G.tool);
  }
  function doAct(type, dam, timing) {
    var r = E.act(G.st, R, { type: type, node: G.sel, dam: dam || undefined, timing: timing || undefined });
    if (!r.ok) { toast(r.why, 'warn'); return; }
    var n = P.byId[G.sel], W = E.when(R, G.st.t), label = E.ACTIONS[type].label;
    if (type === 'remove_dam') label = 'Removal of ' + n.dams.filter(function (d) { return d.id === dam; })[0].name + ' ordered' + (timing === 'now' ? ', starting now' : ' for next winter');
    var text = label + (type === 'remove_dam' ? '.' : ' in ' + n.name + '.');
    G.news.unshift({ type: 'act', node: G.sel, when: W.year, text: text });
    toast(text + '  −' + money(r.cost), 'act');
    scene.event('act');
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

  function renderDetail(sc) {
    var n = P.byId[G.sel], old = G.view === 'start', st = old ? startSt() : G.st, x = st.nodes[n.id], w = x.w;
    var s = old ? E.nodeScore(st, R, n.id) : sc.nodes[n.id], h = '';
    h += '<p class="blurb">' + esc(n.blurb) + (old ? ' <b>Showing ' + R.startYear + '.</b>' : '') + '</p>';
    h += '<div class="pillars">';
    PILLARS.forEach(function (p) {
      var worst = s.lost.filter(function (l) { return l.pillar === p[0] && l.lost >= 2; }).sort(function (a, b) { return b.lost - a.lost; }).slice(0, 2);
      h += '<div class="pillar"><button class="phead" data-info="' + p[0] + '"><span class="k">' + p[1] + '</span>' + bar(s[p[0]] / 100) + '<b>' + Math.round(s[p[0]]) + '</b></button>';
      h += '<p class="hold">' + (worst.length ? 'Held down by ' + worst.map(function (l) { return '<button class="link" data-info="' + l.part + '">' + l.name.toLowerCase() + '</button> <span class="pts">&minus;' + Math.round(l.lost) + '</span>'; }).join(' and ') : 'Nothing is holding this down.') + '</p></div>';
    });
    h += '</div>';
    var tGood = 1 - E.clamp((w.T - n.tNat - SEASON_OFF[w.season] - 1) / 6);
    h += '<h3>The water this ' + E.SEASONS[w.season].toLowerCase() + '</h3><div class="gauges">' +
      gauge('gT', 'Temperature', w.T.toFixed(1) + ' °C', Math.round(w.T * 9 / 5 + 32) + ' °F', tGood) +
      gauge('gDO', 'Oxygen', w.DO.toFixed(1), 'mg/L', E.clamp((w.DO - 3) / 5)) +
      gauge('gN', 'Nutrients', word(w.N, [[0.12, 'Low'], [0.3, 'Moderate'], [0.6, 'High'], [9, 'Very high']]), 'phosphorus', 1 - E.clamp((w.N - 0.1) / 0.6)) +
      gauge('gA', 'Algae', word(w.A, [[0.1, 'Little'], [0.3, 'Some'], [0.6, 'Heavy'], [9, 'Bloom']]), w.A > 0.6 ? 'may be toxic' : 'in the water', 1 - E.clamp(w.A / 0.7)) +
      gauge('gTb', 'Clarity', word(w.Tb, [[0.3, 'Clear'], [0.55, 'Cloudy'], [9, 'Muddy']]), w.pulse > 0.15 ? 'sediment pulse' : 'suspended mud', 1 - E.clamp((w.Tb - 0.3) / 0.6)) +
      gauge('gQ', 'Flow', Math.round(w.flowRel * 100) + '%', 'of natural', E.clamp((w.flowRel - 0.3) / 0.6)) + '</div>';
    h += '<h3>Who lives here</h3><ul class="species">';
    n.species.forEach(function (sp) {
      var p = x.pop[sp] || 0, acc = E.SPECIES[sp].sea && E.access(st, R, n.id) === 0;
      h += '<li><button class="link" data-info="' + sp + '">' + esc(E.SPECIES[sp].name) + '</button>' + bar(p / 0.85) + '<span class="st">' + (acc ? 'blocked by dams' : popWord(p)) + '</span></li>';
    });
    h += '<li><button class="link" data-info="plants">Native plants</button>' + bar(s.parts.plants) + '<span class="st">' + word(s.parts.plants, [[0.25, 'sparse'], [0.55, 'patchy'], [0.8, 'growing in'], [9, 'established']]) + '</span></li>';
    h += '<li><button class="link" data-info="insects">Aquatic insects</button>' + bar(x.insects) + '<span class="st">' + word(x.insects, [[0.2, 'few'], [0.5, 'some'], [0.75, 'plenty'], [9, 'abundant']]) + '</span></li>';
    h += '<li><button class="link" data-info="wildlife">Beaver, otter, osprey</button>' + bar(x.wild) + '<span class="st">' + word(x.wild, [[0.2, 'rare'], [0.5, 'occasional'], [0.75, 'regular'], [9, 'at home']]) + '</span></li>';
    h += '<li class="bad"><button class="link" data-info="invasive">Non-native species</button>' + bar(x.invasive, '#b79a1e') + '<span class="st">' + word(x.invasive, [[0.12, 'few'], [0.3, 'present'], [0.55, 'widespread'], [9, 'dominant']]) + '</span></li>';
    h += '</ul>';
    var done = Object.keys(x.done || {}).filter(function (k) { return k !== 'remove_dam'; });
    if (!old && done.length) h += '<p class="note">Done here: ' + done.map(function (k) { return E.ACTIONS[k].label.toLowerCase() + (x.done[k] > 1 ? ' ×' + x.done[k] : ''); }).join(', ') + '.</p>';
    $('detail').innerHTML = h;
  }

  /* ---------- news ---------- */
  function renderNews() {
    var h = '';
    if (G.report && G.report.items.length) {
      h += '<div class="report"><h3>What changed ' + esc(G.report.span) + '</h3><ul>';
      G.report.items.forEach(function (i) {
        var up = i.delta > 0;
        h += '<li class="' + (up ? 'up' : 'down') + '"><button data-node="' + i.node + '" data-look><span class="d">' + (up ? '+' : '&minus;') + Math.abs(Math.round(i.delta)) + '</span><span class="t"><b>' + esc(i.nodeName) + '</b> ' + i.pillarName.toLowerCase() + ', ' + i.partName.toLowerCase() + '. ' + esc(i.reason) + '</span></button></li>';
      });
      h += '</ul></div>';
    }
    if (G.news.length) {
      h += '<div class="events"><h3>River news</h3><ul>';
      G.news.slice(0, 12).forEach(function (e) { h += '<li class="' + e.type + '">' + (e.node ? '<button data-node="' + e.node + '" data-look>' : '<span>') + '<span class="y">' + e.when + '</span> ' + esc(e.text) + (e.node ? '</button>' : '</span>') + '</li>'; });
      h += '</ul></div>';
    }
    $('news').innerHTML = h;
  }

  function render(snap) {
    var sc = E.score(G.st, R);
    renderTop(sc); renderMap(sc); renderScene(snap); renderTools(); renderDetail(sc); renderNews();
  }

  /* ---------- the clock ---------- */
  function tick() {
    var ev = E.step(G.st, R), W = E.when(R, G.st.t), win = false, boom = null;
    ev.forEach(function (x) {
      x.when = W.year; if (x.type === 'win') win = true;
      if (x.type !== 'end') { G.news.unshift(x); toast(x.text, x.type, x.node); }
      if (x.type === 'fishkill' && x.node === G.sel) scene.event('fishkill');
      if (x.type === 'dam' && x.node && !boom) boom = x.node;
    });
    G.news = G.news.slice(0, 40);
    if (W.season === 0) {
      var now = E.snapshot(G.st, R);
      if (G.yearSnap) { G.report = E.report(R, G.yearSnap, now, 5); G.report.span = 'in ' + (W.year - 1); }
      G.yearSnap = now;
    }
    // a dam coming out is the big moment: go and watch it
    var jump = boom && (boom !== G.sel || G.view !== 'now');
    if (boom) { G.sel = boom; G.view = 'now'; if (G.speed > 1) setSpeed(1); }
    save(); render(jump);
    if (boom) { if (window.matchMedia('(max-width: 899px)').matches) $('scenebox').scrollIntoView({ block: 'start' });
      scene.event('blast'); $('scenebox').classList.remove('boom'); void $('scenebox').offsetWidth; $('scenebox').classList.add('boom'); }
    if (win || G.st.over) { setSpeed(0); showSummary(); }
  }
  var lastT = 0;
  function loop(now) {
    var dt = Math.min(0.1, (now - lastT) / 1000 || 0); lastT = now;
    if (G.st && G.speed && $('modal').hidden && !document.hidden && !G.st.over) {
      G.acc += dt;
      if (G.acc >= DUR[G.speed]) { G.acc = 0; tick(); }
    }
    $('seasonbar').style.width = (G.speed ? Math.min(100, G.acc / DUR[G.speed] * 100) : 0) + '%';
    requestAnimationFrame(loop);
  }

  /* ---------- modals ---------- */
  function modal(html) { $('modalBody').innerHTML = html; $('modal').hidden = false; var b = $('modalBody').querySelector('.btns button'); if (b) b.focus(); }
  function closeModal() { $('modal').hidden = true; if (G.startOnClose) { G.startOnClose = false; setSpeed(1); } }
  function showInfo(key) { var i = INFO[key]; if (i) modal('<h2>' + esc(i[0]) + '</h2><p>' + esc(i[1]) + '</p><div class="btns"><button data-close>Close</button></div>'); }
  function showIntro() {
    modal('<h2>Restore the Klamath</h2>' +
      '<p>It is the summer of 2000. Four hydroelectric dams block the river, Upper Klamath Lake turns green every summer, and salmon have not been above Iron Gate since 1962.</p>' +
      '<p>You have ' + R.years + ' years and a budget. Bring back the river\'s <b>natural form</b>, its <b>water quality</b> and its <b>native community</b>.</p>' +
      '<ol><li><b>Pick a reach</b> on the map. The big view shows that stretch of river, alive: its water, its banks and what swims in it.</li><li><b>Pick a tool</b> from the toolbar, pick a lit-up reach, and press Apply. Drag the river view to spin it, or look at it from above.</li><li><b>Let time run.</b> Pause or change speed at any moment. News pops up as things happen, and each winter you get a report on what changed and why.</li></ol>' +
      '<p class="note">Water flows downhill: what you fix upstream reaches everything below it. And nothing is instant. Trees take years to give shade, and fish return over generations.</p>' +
      '<div class="btns"><button data-close>Start</button></div>');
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
    modal('<h2>simRiver</h2><div class="menu"><button data-open="intro">How to play</button><button data-open="real">How real is this?</button><button data-open="summary">Progress so far</button><button data-open="new">Start a new game</button></div><div class="btns"><button class="alt" data-close>Close</button></div>');
  }
  function showNewConfirm() {
    modal('<h2>Start a new game?</h2><p>Your current river will be lost.</p><div class="btns"><button data-open="newyes">Start over</button><button class="alt" data-close>Keep playing</button></div>');
  }
  function showSummary() {
    var st = G.st, sc = E.score(st, R).basin, c = E.contributions(st, R), W = E.when(R, st.t), h = '';
    h += '<h2>' + (st.won ? 'The Klamath is restored' : st.over ? 'The game is over' : 'Progress so far') + '</h2>';
    if (st.won) h += '<p>All three targets were met in <b>' + st.wonAt + '</b>, ' + (st.wonAt - R.startYear) + ' years in.' + (st.over ? '' : ' You can keep playing to ' + (R.startYear + R.years) + '.') + '</p>';
    else if (st.over) h += '<p>It is ' + W.year + ' and the river did not reach all three targets. Look at which score fell short, and what was holding it down.</p>';
    h += '<table class="sum"><tr><th></th><th>' + R.startYear + '</th><th>' + W.year + '</th><th>Target</th></tr>';
    PILLARS.forEach(function (p) {
      var a = st.start.basin[p[0]], b = sc[p[0]], t = R.targets[p[0]];
      h += '<tr><td>' + p[1] + '</td><td>' + Math.round(a) + '</td><td><b style="color:' + health(b) + '">' + Math.round(b) + '</b></td><td class="' + (b >= t ? 'met' : '') + '">' + t + (b >= t ? ' ✓' : '') + '</td></tr>';
    });
    h += '</table>';
    h += '<p>Overall health went from <b>' + Math.round(c.start) + '</b> to <b>' + Math.round(c.now) + '</b>. Left alone, the river would be at <b>' + Math.round(c.nothing) + '</b>: the climate is warming and nothing gets better by itself.</p>';
    if (st.log.length) {
      h += '<h3>What your actions added</h3><ul class="contrib">';
      c.groups.forEach(function (g) {
        h += '<li><span>' + g.name + '</span>' + bar(Math.max(0, g.points) / 25, '#1f7a70') + '<b>' + (g.used ? (g.points >= 0 ? '+' : '&minus;') + Math.abs(g.points).toFixed(1) : 'not used') + '</b></li>';
      });
      h += '</ul><p class="note">Points of overall health that would be missing without each group of actions. They overlap, because the actions help each other: cleaner water from upstream is worth more once fish can reach it.</p>';
    }
    h += '<div class="btns">' + (st.over ? '' : '<button data-close>Keep playing</button>') + '<button class="' + (st.over ? '' : 'alt') + '" data-open="' + (st.over ? 'newyes' : 'new') + '">New game</button>' + (st.over ? '<button class="alt" data-close>Look at the river</button>' : '') + '</div>';
    modal(h);
  }

  /* ---------- input ---------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-node],[data-act],[data-speed],[data-tool],[data-info],[data-open],[data-close],[data-view],[data-apply],[data-cam],#menuBtn,#scene');
    if (!t) return;
    if (t.id === 'menuBtn') return showMenu();
    if (t.id === 'scene') { var r = t.getBoundingClientRect(); if (!(scene.dragged && scene.dragged())) scene.poke(ev.clientX - r.left, ev.clientY - r.top); return; }
    if (t.dataset.apply !== undefined) return useTool(G.sel);
    if (t.dataset.cam) { if (scene.camera) scene.camera(t.dataset.cam); return; }
    if (t.dataset.close !== undefined) return closeModal();
    if (t.dataset.open) {
      var o = t.dataset.open;
      if (o === 'intro') return showIntro();
      if (o === 'real') return showReal();
      if (o === 'summary') return showSummary();
      if (o === 'new') return showNewConfirm();
      if (o === 'newyes') { $('modal').hidden = true; newGame(); G.startOnClose = true; return showIntro(); }
    }
    if (t.dataset.info) return showInfo(t.dataset.info);
    if (t.dataset.speed) return setSpeed(+t.dataset.speed);
    if (t.dataset.tool) { G.tool = G.tool === t.dataset.tool ? 'inspect' : t.dataset.tool; return render(); }
    if (t.dataset.view) { G.view = t.dataset.view; return render(true); }
    if (t.dataset.act) { closeModal(); return doAct(t.dataset.act, t.dataset.dam, t.dataset.timing); }
    if (t.dataset.node) {
      var same = G.sel === t.dataset.node, look = t.dataset.look !== undefined || t.classList.contains('toast');
      G.sel = t.dataset.node; G.view = 'now'; save(); render(!same);
      if (window.matchMedia('(max-width: 899px)').matches && !t.closest('#mapbox')) $('scenebox').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') { if (!$('modal').hidden) closeModal(); else if (G.tool !== 'inspect') { G.tool = 'inspect'; render(); } }
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('g.node')) { ev.preventDefault(); ev.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); return; }
    if (ev.key === ' ' && $('modal').hidden && (ev.target === document.body || ev.target.id === 'scene' || (ev.target.closest && ev.target.closest('#timebar')))) { ev.preventDefault(); setSpeed(G.speed ? 0 : (G.lastSpeed || 1)); }
    if ($('modal').hidden && ['1', '2', '3'].indexOf(ev.key) >= 0 && ev.target === document.body) setSpeed(+ev.key);
  });

  buildMap();
  if (load()) { G.yearSnap = E.snapshot(G.st, R); render(true); } else { newGame(); G.startOnClose = true; showIntro(); }
  requestAnimationFrame(loop);
  window.simRiverDebug = { G: G, tick: tick, scene: scene, setSpeed: setSpeed };
})();
