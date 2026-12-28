/* simRiver monitoring. The engine holds what is true; this file holds what the
 * player has found out. It never changes the river. It keeps monitoring
 * programs, takes readings (with error) from the engine's state, and turns
 * them into estimated scores and an evidence-based yearly report.
 * No DOM access. Rules are written down in
 * docs/helix/01-frame/features/FEAT-002-monitoring.md.
 */
(function (root, factory) {
  var api = factory(typeof module === 'object' && module.exports ? require('./engine.js') : root.SimRiver);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SimRiverMonitor = api;
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  var clamp = E.clamp;
  var DEFAULT_BUDGET = 4; // $M a year; what is not used is lost
  var REVIEW_YEARS = 5;   // a rough basin-wide review arrives free this often

  /* season: null = instruments that report every season; otherwise the season
     the crew goes out. cost in $M a year. */
  var METHODS = {
    flow: { name: 'Flow gauge', icon: '🌊', season: null, pro: 0.3, vol: null, parts: ['flow'],
      desc: 'A stream gauge. A hydrologist wades across with a rod, measuring depth and speed at each step, to work out how much water is passing.' },
    temp: { name: 'Water temperature', icon: '🌡️', season: null, pro: 0.2, vol: 0.1, parts: ['temp'],
      desc: 'Loggers fixed to the river bed record the temperature day and night. Shows when the water gets too warm for salmon.' },
    chem: { name: 'Water chemistry', icon: '🧪', season: null, pro: 0.8, vol: 0.35, parts: ['oxygen', 'algae', 'turb'],
      desc: 'Bottled samples and a probe: oxygen, phosphorus, algae and clarity.' },
    macro: { name: 'Macroinvertebrates', icon: '🪲', season: 3, pro: 0.6, vol: 0.25, parts: ['insects'],
      desc: 'Kick up the river bed, catch what drifts into a net, then sort and count it. Which insects live here shows how healthy the water has been for months.' },
    edna: { name: 'eDNA samples', icon: '🧬', season: 3, pro: 0.5, vol: 0.25, parts: ['insects'],
      desc: 'Fish, insects and other river animals shed DNA into the water. Filter a few litres and a lab can say which are here, even rare ones. It cannot count them, so it is a rougher guide to stream health than a hand-sorted sample.' },
    fish: { name: 'Fish survey', icon: '🐟', season: 2, pro: 1.5, vol: null, parts: ['fish'],
      desc: 'A licensed crew sweeps a net through the reach, then identifies, measures and releases every fish. The only way to know how many there are.' }
  };
  /* Parts of the score nobody can see from the bank, and what measures them. */
  var HIDDEN = { flow: 'flow', temp: 'temp', oxygen: 'chem', algae: 'chem', turb: 'chem', insects: 'macro', fish: 'fish' };
  // half-width of the likely error on a 0-1 scale
  var ERR = { flow: { pro: 0.05 }, temp: { pro: 0.05, vol: 0.11 }, chem: { pro: 0.06, vol: 0.14 }, macro: { pro: 0.1, vol: 0.18 }, edna: { pro: 0.15, vol: 0.2 }, fish: { pro: 0.12 } };
  var REVIEW_ERR = 0.2;

  /* Macroinvertebrates. tol: pollution tolerance, 0 (needs clean water) to 10.
     clean / poor: share of the sample in the healthiest and the worst water. */
  var TAXA = {
    stonefly: { name: 'Stonefly nymph', tol: 1, clean: 0.18, poor: 0, like: 'mayfly' },
    mayfly: { name: 'Mayfly nymph', tol: 3, clean: 0.3, poor: 0.02, like: 'stonefly' },
    caddis: { name: 'Caddisfly larva', tol: 4, clean: 0.24, poor: 0, like: 'midge' },
    beetle: { name: 'Riffle beetle', tol: 4, clean: 0.1, poor: 0, like: 'dragonfly' },
    dragonfly: { name: 'Dragonfly nymph', tol: 5, clean: 0.05, poor: 0.02, like: 'beetle' },
    blackfly: { name: 'Black fly larva', tol: 6, clean: 0.05, poor: 0.05, like: 'scud' },
    scud: { name: 'Scud', tol: 6, clean: 0.02, poor: 0.1, like: 'blackfly' },
    snail: { name: 'Pouch snail', tol: 7, clean: 0.01, poor: 0.09, like: 'scud' },
    midge: { name: 'Midge larva', tol: 7, clean: 0.05, poor: 0.34, like: 'caddis' },
    leech: { name: 'Leech', tol: 8, clean: 0, poor: 0.1, like: 'worm' },
    worm: { name: 'Aquatic worm', tol: 9, clean: 0, poor: 0.28, like: 'leech' }
  };
  var TX = Object.keys(TAXA), MEAN_CLEAN = 0, MEAN_POOR = 0;
  TX.forEach(function (k) { var s = (10 - TAXA[k].tol) / 10; MEAN_CLEAN += s * TAXA[k].clean; MEAN_POOR += s * TAXA[k].poor; });
  var MISLABEL = 0.14; // share of organisms volunteers put in the wrong group

  /* eDNA filters several bottles; a group can turn up in some and not others. */
  var BOTTLES = { pro: 6, vol: 3 }, CATCH = 14;
  function bugChance(k, q) { return 1 - Math.exp(-((1 - q) * TAXA[k].poor + q * TAXA[k].clean) * CATCH); }
  /* The insect score that best explains how many bottles each group was in. */
  function fromBottles(hits, n) {
    var best = 0.5, top = -Infinity;
    for (var i = 0; i <= 50; i++) { var q = i / 50, L = 0; TX.forEach(function (k) { var p = clamp(bugChance(k, q), 0.004, 0.996); L += hits[k] * Math.log(p) + (n - hits[k]) * Math.log(1 - p); }); if (L > top) { top = L; best = q; } }
    return best;
  }

  /* Repeatable randomness, so a saved game replays the same readings. */
  function rng(seed) {
    var s = seed >>> 0;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  }
  function seedFor(st, river, node, method, crew) {
    var n = river.nodes.map(function (x) { return x.id; }).indexOf(node), m = Object.keys(METHODS).indexOf(method);
    return (Math.imul(st.seed ^ 0x51ED270B, 31) + st.t * 7919 + n * 104729 + (m + 1) * 1299709 + (crew === 'vol' ? 15485863 : 0)) >>> 0;
  }
  function gauss(r) { return (r() + r() + r() + r() - 2) * 1.732; } // about sd 1, never beyond 3.5
  function poisson(r, m) { if (m <= 0) return 0; if (m > 30) return Math.max(0, Math.round(m + gauss(r) * Math.sqrt(m))); var L = Math.exp(-m), k = 0, p = 1; do { k++; p *= r(); } while (p > L); return k - 1; }

  function yearly(river) { return river.monitoringBudget || DEFAULT_BUDGET; }
  function cost(method, crew) { return METHODS[method][crew]; }

  function ensure(st, river) {
    if (st.mon) return st.mon;
    st.mon = { budget: yearly(river), programs: [], nextId: 1, obs: {}, lastReview: st.t };
    river.nodes.forEach(function (n) { st.mon.obs[n.id] = { parts: {}, gauges: {}, pop: {}, first: { gauges: {}, pop: {} }, reads: {} }; });
    review(st, river);
    st.mon.est0 = estimate(st, river);
    return st.mon;
  }

  /* The free basin-wide review: every hidden part, everywhere, roughly. */
  function review(st, river) {
    var M = st.mon; M.lastReview = st.t;
    river.nodes.forEach(function (n, i) {
      var r = rng(st.seed + st.t * 613 + i * 7927), s = E.nodeScore(st, river, n.id), o = M.obs[n.id];
      Object.keys(HIDDEN).forEach(function (part) {
        var cur = o.parts[part], noise = gauss(r);
        if (cur && errorOf(cur, st.t) < REVIEW_ERR) return; // own data is better
        o.parts[part] = { v: clamp(s.parts[part] + noise * REVIEW_ERR / 2), e: REVIEW_ERR, t: st.t, src: 'review' };
      });
    });
  }
  function errorOf(o, t) { return Math.min(0.4, o.e + 0.03 * Math.max(0, t - o.t - 1) / 4); } // readings go stale

  /* ---------- programs ---------- */
  function find(st, node, method) { return st.mon.programs.filter(function (p) { return p.node === node && p.method === method; })[0]; }
  function canStart(st, river, node, method, crew) {
    ensure(st, river);
    var c = cost(method, crew);
    if (st.over) return { ok: false, why: 'The game is over.' };
    if (c === null || c === undefined) return { ok: false, why: 'This needs a professional crew.' };
    if (find(st, node, method)) return { ok: false, why: 'Already running here.' };
    if (c > st.mon.budget + 1e-9) return { ok: false, why: 'Not enough monitoring money left this year.' };
    return { ok: true, cost: c };
  }
  /* Start a program. The first reading is taken straight away: a baseline. */
  function start(st, river, node, method, crew) {
    var c = canStart(st, river, node, method, crew);
    if (!c.ok) return c;
    st.mon.budget -= c.cost;
    var p = { id: st.mon.nextId++, node: node, method: method, crew: crew, cost: c.cost, since: st.t, trend: [], last: null };
    var past = st.mon.past && st.mon.past[node + ':' + method]; // carry on an earlier record of the same thing
    if (past) { p.trend = past.trend; p.since = past.since; p.last = past.last; delete st.mon.past[node + ':' + method]; }
    st.mon.programs.push(p);
    return { ok: true, cost: c.cost, program: p, result: run(st, river, p) };
  }
  /* Stopping ends the work and its cost, never the record it built up. */
  function stop(st, id) {
    var p = st.mon.programs.filter(function (q) { return q.id === id; })[0]; if (!p) return null;
    st.mon.programs = st.mon.programs.filter(function (q) { return q !== p; });
    (st.mon.past = st.mon.past || {})[p.node + ':' + p.method] = p;
    return p;
  }
  function resume(st, p) { // undo a stop
    if (find(st, p.node, p.method)) return false;
    if (st.mon.past) delete st.mon.past[p.node + ':' + p.method];
    st.mon.programs.push(p); return true;
  }
  function past(st, node, method) { return (st.mon.past || {})[node + ':' + method] || null; }

  /* Call after every engine step. Returns the results that came in. */
  function step(st, river) {
    var M = ensure(st, river), W = E.when(river, st.t), out = [], reviewed = false;
    if (W.season === 0) {
      M.budget = yearly(river) - M.programs.reduce(function (s, p) { return s + p.cost; }, 0);
      if (st.t - M.lastReview >= REVIEW_YEARS * 4 - 2) { review(st, river); reviewed = true; }
    }
    M.programs.forEach(function (p) {
      var s = METHODS[p.method].season;
      if (s === null || (s === W.season && st.t - p.last.t >= 3)) out.push(run(st, river, p));
    });
    return { results: out, reviewed: reviewed };
  }

  /* ---------- taking a reading ---------- */
  function run(st, river, p) {
    var r = rng(seedFor(st, river, p.node, p.method, p.crew)), W = E.when(river, st.t), n = E.prepare(river).byId[p.node];
    var res = { id: p.id, node: p.node, nodeName: n.name, method: p.method, crew: p.crew, t: st.t, year: W.year, season: W.season, seasonName: W.seasonName, first: !p.last };
    var x = st.nodes[p.node], s = E.nodeScore(st, river, p.node), o = st.mon.obs[p.node], found = [];
    READ[p.method]({ st: st, river: river, n: n, x: x, w: x.w, s: s, o: o, r: r, res: res, vol: p.crew === 'vol', found: found });
    res.found = found;
    METHODS[p.method].parts.concat(p.method === 'edna' ? ['edna'] : []).forEach(function (part) { (o.reads[part] = o.reads[part] || []).push(st.t); });
    p.trend.push([st.t, Math.round(res.value * 1000) / 1000]); if (p.trend.length > 60) p.trend.shift();
    res.trend = p.trend.slice();
    p.last = res;
    return res;
  }
  function noted(c, part, v, e) { c.o.parts[part] = { v: clamp(v), e: e, t: c.st.t, src: c.res.method, crew: c.res.crew }; }
  function gauge(c, key, v, e) { var g = { v: v, e: e, t: c.st.t }; c.o.gauges[key] = g; if (!c.o.first.gauges[key]) c.o.first.gauges[key] = g; return v; }
  function direct(c, part, e) { noted(c, part, c.s.parts[part] + gauss(c.r) * e / 2, e); }
  function sawFish(c, sp, v, how, count) {
    var was = c.o.pop[sp], g = { v: v, t: c.st.t, how: how, n: count };
    if (v > 0 && (!was || was.v <= 0)) c.found.push(sp);
    c.o.pop[sp] = g; if (!c.o.first.pop[sp]) c.o.first.pop[sp] = g;
  }
  function pct(v) { return Math.round(v * 100); }
  function grade(v) { return v < 0.25 ? 'poor' : v < 0.5 ? 'fair' : v < 0.75 ? 'good' : 'excellent'; }

  var READ = {
    flow: function (c) {
      var e = ERR.flow.pro, q = Math.max(0.02, c.w.flowRel * (1 + gauss(c.r) * 0.025));
      gauge(c, 'Q', q, 0.05); direct(c, 'flow', e);
      c.res.value = clamp(q, 0, 1.6); c.res.flowRel = q;
      // speeds measured at stations across the channel, for the picture
      c.res.stations = []; for (var i = 0; i < 9; i++) { var u = (i + 0.5) / 9, d = Math.pow(Math.sin(u * Math.PI), 0.7); c.res.stations.push([d * (0.55 + 0.45 * clamp(q)), d * clamp(q, 0.05, 1.5) * (0.85 + 0.3 * c.r())]); }
      c.res.headline = pct(q) + '% of natural flow';
    },
    temp: function (c) {
      var e = c.vol ? ERR.temp.vol : ERR.temp.pro, T = c.w.T + gauss(c.r) * (c.vol ? 0.4 : 0.12);
      gauge(c, 'T', T, c.vol ? 0.8 : 0.3); direct(c, 'temp', e);
      c.res.value = T; c.res.T = T; c.res.limit = c.n.tNat + 3; c.res.wobble = c.x.riparian < 0.5 ? 2.2 : 1.3;
      c.res.headline = 'averaged ' + T.toFixed(1) + ' °C' + (T > c.res.limit ? ', too warm for salmon' : '');
    },
    chem: function (c) {
      var k = c.vol ? 2.4 : 1, e = c.vol ? ERR.chem.vol : ERR.chem.pro, w = c.w;
      var DO = Math.max(0, w.DO + gauss(c.r) * 0.15 * k), N = Math.max(0, w.N + gauss(c.r) * 0.02 * k), A = clamp(w.A + gauss(c.r) * 0.02 * k), Tb = Math.max(0, w.Tb + gauss(c.r) * 0.02 * k);
      gauge(c, 'DO', DO, 0.3 * k); gauge(c, 'N', N, 0.04 * k); gauge(c, 'A', A, 0.04 * k); gauge(c, 'Tb', Tb, 0.04 * k);
      direct(c, 'oxygen', e); direct(c, 'algae', e); direct(c, 'turb', e);
      c.res.chem = { DO: DO, N: N, A: A, Tb: Tb }; c.res.value = DO;
      c.res.headline = 'oxygen ' + DO.toFixed(1) + ' mg/L, ' + (N > 0.6 ? 'very high' : N > 0.3 ? 'high' : N > 0.12 ? 'moderate' : 'low') + ' nutrients';
    },
    macro: function (c) {
      var N = c.vol ? 60 : 100, q = clamp(c.x.insects), sample = [], counts = {}, sum = 0, i, k;
      for (i = 0; i < N; i++) {
        var u = c.r(), pick = TX[0];
        for (k = 0; k < TX.length; k++) { u -= (1 - q) * TAXA[TX[k]].poor + q * TAXA[TX[k]].clean; if (u <= 0) { pick = TX[k]; break; } }
        if (c.vol && c.r() < MISLABEL) pick = TAXA[pick].like;
        sample.push(pick); counts[pick] = (counts[pick] || 0) + 1; sum += (10 - TAXA[pick].tol) / 10;
      }
      // the index is worked out from the counts, not from the hidden truth
      var idx = clamp((sum / N - MEAN_POOR) / (MEAN_CLEAN - MEAN_POOR)), e = c.vol ? ERR.macro.vol : ERR.macro.pro;
      noted(c, 'insects', idx, e);
      c.res.sample = sample; c.res.counts = counts; c.res.value = idx; c.res.err = e;
      c.res.ept = pct(((counts.mayfly || 0) + (counts.stonefly || 0) + (counts.caddis || 0)) / N);
      c.res.headline = 'stream health ' + pct(idx) + ' out of 100, ' + grade(idx);
    },
    edna: function (c) {
      var k = c.vol ? 28 : 55, hits = [], list = [];
      c.n.species.forEach(function (sp) {
        var p = c.x.pop[sp] || 0, hit = p > 0 && c.r() < 1 - Math.exp(-p * k);
        list.push({ sp: sp, name: E.SPECIES[sp].name, hit: hit, ct: hit ? 34 - 9 * clamp(p) + gauss(c.r) * 0.7 : 0 });
        var was = c.o.pop[sp];
        if (hit) { hits.push(sp); sawFish(c, sp, was && was.v > 0 ? was.v : 0.1, was && was.how === 'count' && c.st.t - was.t < 8 ? 'count' : 'dna', was && was.n); }
        else if (!was || was.how !== 'count' || c.st.t - was.t >= 8) sawFish(c, sp, 0, 'dna');
      });
      list.push({ sp: 'perch', name: 'Yellow perch (non-native)', hit: c.x.invasive > 0.12, ct: 32 - 8 * c.x.invasive });
      var q = clamp(c.x.insects), bugs = [], got = {}, nb = 0, nB = BOTTLES[c.vol ? 'vol' : 'pro'];
      TX.forEach(function (t) {
        var p = bugChance(t, q), m = 0; for (var i = 0; i < nB; i++) if (c.r() < p) m++; got[t] = m; var hit = m > 0; if (hit) nb++;
        bugs.push({ k: t, name: TAXA[t].name, tol: TAXA[t].tol, hit: hit, bottles: m, ct: hit ? 35 - 9 * p + gauss(c.r) * 0.7 : 0 });
      });
      var e = c.vol ? ERR.edna.vol : ERR.edna.pro, idx = fromBottles(got, nB), cur = c.o.parts.insects;
      if (errorOf(cur, c.st.t) > e || cur.src === 'edna' || cur.src === 'review') noted(c, 'insects', idx, e); // a recent hand count is better
      c.res.bugs = bugs; c.res.bottles = nB; c.res.index = idx; c.res.err = e;
      c.res.species = list; c.res.value = (hits.length + nb) / (c.n.species.length + TX.length);
      c.res.headline = hits.length + ' of ' + c.n.species.length + ' native fish and ' + nb + ' of ' + TX.length + ' invertebrate groups detected';
    },
    fish: function (c) {
      var list = [], total = 0, est = 0;
      c.n.species.forEach(function (sp) {
        var k = poisson(c.r, (c.x.pop[sp] || 0) * 60), v = clamp(k / 60); total += k; est += v;
        list.push({ sp: sp, name: E.SPECIES[sp].name, n: k }); sawFish(c, sp, v, 'count', k);
      });
      var bad = poisson(c.r, clamp(c.x.invasive - 0.08) * 60); list.push({ sp: 'perch', name: 'Yellow perch (non-native)', n: bad });
      noted(c, 'fish', est / c.n.species.length / 0.85, ERR.fish.pro);
      c.res.species = list; c.res.total = total; c.res.value = total;
      c.res.headline = total + ' native fish counted' + (bad ? ', ' + bad + ' non-native' : '');
    }
  };

  /* Releasing hatchery fish is the one time you know what is there without looking. */
  function noteRelease(st, river, node) {
    var o = ensure(st, river).obs[node];
    E.prepare(river).byId[node].species.forEach(function (sp) { if (E.SPECIES[sp].sea && sp !== 'lamprey') { var w = o.pop[sp]; o.pop[sp] = { v: Math.max(0.12, w ? w.v : 0), t: st.t, how: 'released' }; } });
  }

  /* ---------- what the player can say about the river ---------- */
  function estimateNode(st, river, id) {
    var s = E.nodeScore(st, river, id), o = st.mon.obs[id], out = { parts: {}, lost: [] };
    ['form', 'water', 'life'].forEach(function (k) {
      var v = 0, e2 = 0, W = E.WEIGHTS[k];
      Object.keys(W).forEach(function (part) {
        var q = HIDDEN[part] ? { v: o.parts[part].v, e: errorOf(o.parts[part], st.t), t: o.parts[part].t, src: o.parts[part].src } : { v: s.parts[part], e: 0, t: st.t, src: 'seen' };
        out.parts[part] = q; v += W[part] * q.v; e2 += Math.pow(W[part] * q.e, 2);
        out.lost.push({ pillar: k, part: part, name: E.PART_NAMES[part], lost: W[part] * (1 - q.v), src: q.src });
      });
      out[k] = { v: v, e: Math.sqrt(e2) };
    });
    s.lost.forEach(function (l) { // penalties that can be seen from the bank
      if (l.part === 'fixed' || l.part === 'invasive' || l.part === 'hatch') { out[l.pillar].v -= l.lost; out.lost.push({ pillar: l.pillar, part: l.part, name: l.name, lost: l.lost, src: 'seen' }); }
    });
    ['form', 'water', 'life'].forEach(function (k) { var q = out[k]; q.v = clamp(q.v, 0, 100); q.lo = clamp(q.v - q.e, 0, 100); q.hi = clamp(q.v + q.e, 0, 100); });
    out.overall = (out.form.v + out.water.v + out.life.v) / 3;
    return out;
  }
  function estimate(st, river) {
    var nodes = {}, b = {}, w = 0;
    ['form', 'water', 'life'].forEach(function (k) { b[k] = { v: 0, e: 0 }; });
    river.nodes.forEach(function (n) {
      var q = nodes[n.id] = estimateNode(st, river, n.id); w += n.w;
      ['form', 'water', 'life'].forEach(function (k) { b[k].v += n.w * q[k].v; b[k].e += n.w * q[k].e; });
    });
    ['form', 'water', 'life'].forEach(function (k) { var q = b[k]; q.v /= w; q.e /= w; q.lo = clamp(q.v - q.e, 0, 100); q.hi = clamp(q.v + q.e, 0, 100); });
    return { nodes: nodes, basin: b };
  }

  /* ---------- the yearly report, limited to what was seen or measured ---------- */
  function measured(st, id, part, b, a) {
    var rd = st.mon.obs[id].reads[part] || [];
    return { before: rd.some(function (t) { return t <= b.t && t >= b.t - 4; }), after: rd.some(function (t) { return t > b.t && t <= a.t; }) };
  }
  function untouched(st, river, id) { // no work here, or anywhere upstream
    var up = [id].concat(E.prepare(river).allUps[id]);
    return !st.log.some(function (l) { return up.indexOf(l.node) >= 0; });
  }
  function comparison(st, river, id, part, b, a) {
    return river.nodes.filter(function (n) { var m = measured(st, n.id, part, b, a); return n.id !== id && m.before && m.after && untouched(st, river, n.id); })[0] || null;
  }
  function report(st, river, b, a, max) {
    ensure(st, river);
    var all = E.report(river, b, a, 999).items, items = [], unseen = 0, noBase = 0;
    all.forEach(function (i) {
      if (HIDDEN[i.part]) {
        var m = measured(st, i.node, i.part, b, a);
        if (!m.after) { unseen++; return; }
        if (!m.before) { noBase++; return; }
        i.evidence = 'measured';
        if (!untouched(st, river, i.node)) {
          var cmp = comparison(st, river, i.node, i.part, b, a);
          if (cmp) i.compared = cmp.name;
          else { i.reason = 'You worked here or upstream, but the weather changed too. Measure the same thing on a reach you have not touched to tell them apart.'; i.unsure = true; }
        }
      } else i.evidence = 'seen';
      items.push(i);
    });
    return { items: items.slice(0, max || 5), unseen: unseen, noBase: noBase };
  }

  return { METHODS: METHODS, HIDDEN: HIDDEN, TAXA: TAXA, ERR: ERR, ensure: ensure, cost: cost, yearly: yearly, find: find, canStart: canStart, start: start, stop: stop, resume: resume, past: past, step: step,
    noteRelease: noteRelease, estimate: estimate, estimateNode: estimateNode, errorOf: errorOf, report: report, grade: grade };
});
