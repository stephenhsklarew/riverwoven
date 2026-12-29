/* simRiver engine. River-independent: it reads a river definition (see
 * klamath.js) and knows nothing about any particular river.
 * No DOM access; runs in a browser and in Node (for tests).
 * The rules and their real-world basis are written down in
 * docs/helix/01-frame/features/FEAT-001-river-model.md.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SimRiver = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SEASONS = ['Winter', 'Spring', 'Summer', 'Fall'];
  var SEAS_FLOW = [1.25, 1.45, 0.5, 0.8];
  var SEAS_TEMP = [-12, -6, 0, -5];
  var SEAS_DIV = [0.1, 0.7, 1, 0.5];
  var SEAS_INTERNAL = [0.3, 0.6, 1, 0.6];
  var LOW_LAKE_FLOW = [0.1, 0.1, -0.5, -0.4]; // change in outflow when a lake has lost its storage
  var SEAS_TURB = [0.15, 0.12, 0.05, 0.08];
  var RES_TEMP = [0, -1, 2, 3]; // reservoirs lag the seasons: cooler springs, warmer falls
  var YEAR_TYPES = {
    wet: { label: 'a wet year', flow: 1.3, temp: -0.8 },
    normal: { label: 'an average year', flow: 1, temp: 0 },
    dry: { label: 'a dry year', flow: 0.75, temp: 0.8 },
    drought: { label: 'a drought year with a hot summer', flow: 0.55, temp: 1.8 }
  };
  var SPECIES = {
    chinook: { name: 'Chinook salmon', sea: true, tol: 5, doLo: 3, doHi: 7, g: 0.08 },
    coho: { name: 'Coho salmon', sea: true, tol: 4, doLo: 3, doHi: 7, g: 0.08 },
    steelhead: { name: 'Steelhead', sea: true, tol: 5.5, doLo: 3, doHi: 7, g: 0.09 },
    lamprey: { name: 'Pacific lamprey', sea: true, tol: 7, doLo: 2.5, doHi: 6, g: 0.05 },
    sucker: { name: "C'waam and Koptu (suckers)", sea: false, tol: 8, doLo: 1.5, doHi: 5, g: 0.035 },
    redband: { name: 'Redband trout', sea: false, tol: 7, doLo: 2.5, doHi: 6.5, g: 0.1 }
  };
  var ACTIONS = {
    remove_dam: { group: 'dams', label: 'Remove dam' },
    env_flow: { group: 'dams', label: 'Leave more water in the river', cost: 25 },
    plant: { group: 'land', label: 'Replant the banks', cost: 12 },
    floodplain: { group: 'land', label: 'Reconnect the floodplain', cost: 22 },
    marsh: { group: 'pollution', label: 'Restore fringe marsh', cost: 28 },
    runoff: { group: 'pollution', label: 'Reduce farm runoff', cost: 18 },
    hatchery: { group: 'species', label: 'Release hatchery salmon', cost: 10 },
    invasive: { group: 'species', label: 'Control non-native species', cost: 8 }
  };
  var GROUPS = { dams: 'Dams and flow', land: 'Land and habitat', pollution: 'Pollution sources', species: 'Species' };

  function clamp(x, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return x < a ? a : x > b ? b : x; }
  function round1(x) { return Math.round(x * 10) / 10; }

  /* ---------- river preparation ---------- */

  function prepare(river) {
    if (river._prep) return river._prep;
    var byId = {}, ups = {};
    river.nodes.forEach(function (n) { byId[n.id] = n; ups[n.id] = []; });
    river.nodes.forEach(function (n) { if (n.down) ups[n.down].push(n.id); });
    var depth = {};
    function d(id) { if (depth[id] !== undefined) return depth[id]; var n = byId[id]; return (depth[id] = n.down ? d(n.down) + 1 : 0); }
    river.nodes.forEach(function (n) { d(n.id); });
    var order = river.nodes.map(function (n) { return n.id; }).sort(function (a, b) { return depth[b] - depth[a]; });
    var downPath = {}, allUps = {};
    river.nodes.forEach(function (n) {
      var p = [], c = n.down; while (c) { p.push(c); c = byId[c].down; } downPath[n.id] = p;
    });
    order.forEach(function (id) {
      var s = []; ups[id].forEach(function (u) { s.push(u); s = s.concat(allUps[u]); }); allUps[id] = s;
    });
    var qNat = {};
    order.forEach(function (id) { qNat[id] = byId[id].q + ups[id].reduce(function (a, u) { return a + qNat[u]; }, 0); });
    var prep = { byId: byId, ups: ups, order: order, down: order.slice().reverse(), downPath: downPath, allUps: allUps, qNat: qNat };
    Object.defineProperty(river, '_prep', { value: prep, enumerable: false });
    return prep;
  }

  function hash(seed, k) {
    var h = (seed ^ (k * 0x9E3779B1)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B); h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function yearType(river, seed, year) {
    if (year <= river.startYear) return 'normal';
    var r = hash(seed, year);
    return r < 0.2 ? 'wet' : r < 0.62 ? 'normal' : r < 0.88 ? 'dry' : 'drought';
  }
  function when(river, t) {
    var u = t + (river.startSeason || 0), s = ((u % 4) + 4) % 4;
    return { season: s, seasonName: SEASONS[s], year: river.startYear + Math.floor(u / 4) };
  }

  /* ---------- derived structure ---------- */

  function damOpen(st, dam) { return !!st.dams[dam.id]; }
  /* How full a natural lake is, 1 to 0. Only falls if the dam that holds it up
     is destroyed: its natural rock sill was cut away when the dam was built. */
  var LAKE_FLOOR = 0.25;
  function lakeLevel(x) { return x.level === undefined ? 1 : x.level; }
  function lakeLost(st, river, id) { return prepare(river).byId[id].dams.some(function (d) { return d.holdsLake && damOpen(st, d); }); }
  function slack(st, river, id) {
    var n = prepare(river).byId[id];
    if (n.type === 'lake') return 1;
    return n.dams.some(function (dm) { return dm.reservoir && !damOpen(st, dm); }) ? 1 : n.sluggish || 0;
  }
  function reservoir(st, river, id) {
    var n = prepare(river).byId[id];
    return n.dams.some(function (dm) { return dm.reservoir && !damOpen(st, dm); }) ? 1 : 0;
  }
  /* Share of ocean fish that can get into this node. */
  function access(st, river, id) {
    var P = prepare(river), a = 1;
    [id].concat(P.downPath[id]).forEach(function (nid) {
      P.byId[nid].dams.forEach(function (dm) { if (!dm.upper && !damOpen(st, dm)) a *= dm.pass; });
    });
    return a;
  }
  /* Share of this node's water that has passed a sediment-trapping dam. */
  function trapped(st, river, id) {
    var P = prepare(river), worst = 0;
    [id].concat(P.allUps[id]).forEach(function (nid) {
      if (P.byId[nid].dams.some(function (dm) { return dm.traps && !damOpen(st, dm); }))
        worst = Math.max(worst, P.qNat[nid] / P.qNat[id]);
    });
    return worst;
  }

  /* ---------- water ---------- */

  function doSat(T) { return 14.6 - 0.39 * T + 0.007 * T * T; }

  function computeWater(st, river, t) {
    var P = prepare(river), W = when(river, t), s = W.season;
    var yt = YEAR_TYPES[yearType(river, st.seed, W.year)];
    var warm = Math.max(0, (W.year - river.startYear) + s / 4) * river.warmingPerYear;
    var out = {};
    P.order.forEach(function (id) {
      var n = P.byId[id], x = st.nodes[id], up = P.ups[id];
      var sl = slack(st, river, id), res = reservoir(st, river, id);
      var div = x.diversion * SEAS_DIV[s];
      var ql = n.q * SEAS_FLOW[s] * yt.flow;
      var qlAct = n.divThrough ? ql : ql * (1 - div);
      var Qin = qlAct, QnSame = ql, sumT = 0, sumN = 0, sumA = 0, sumD = 0, sumM = 0;
      up.forEach(function (u) {
        var w = out[u]; Qin += w.Q; QnSame += w.QnSame;
        sumT += w.Q * w.T; sumN += w.Q * w.N; sumA += w.Q * w.A; sumD += w.Q * w.d; sumM += w.M * 0.85;
      });
      var low = 1 - lakeLevel(x);
      var Q = (n.divThrough ? Qin * (1 - div) : Qin) * (low ? 1 + low * LOW_LAKE_FLOW[s] : 1) * (x.flush ? 1.8 : 1); // no storage: more in winter, little left by late summer
      var flowAlt = clamp(Q / QnSame), flowRel = Q / (P.qNat[id] * SEAS_FLOW[s]);
      var shadeK = n.type === 'trib' ? 4 : n.type === 'lake' ? 0.5 : 1.2;
      var Teq = n.tNat + SEAS_TEMP[s] + yt.temp + warm + (1 - x.riparian) * shadeK - (x.flood || 0) * 0.8 + low * 3 + // shallow water heats faster
        (1 - Math.min(1, flowRel)) * 2.5;
      var T;
      if (!up.length) T = Teq + res * RES_TEMP[s];
      else {
        var Tin = (sumT + qlAct * Teq) / Qin;
        T = Tin + (Teq + res * RES_TEMP[s] - Tin) * (sl ? 0.8 : 0.45);
      }
      T = Math.max(1, T);
      var cL = n.nNat + n.agLoad * x.runoff;
      var Nin = (sumN + qlAct * cL) / Qin;
      var ret = 0.03 + 0.12 * (x.flood || 0) + 0.25 * (x.marsh || 0);
      var N = Nin * (1 - ret) + (n.internal || 0) * (1 - 0.7 * (x.marsh || 0)) * (1 + 0.8 * low) * SEAS_INTERNAL[s] + res * 0.08 * SEAS_INTERNAL[s];
      var sat = clamp((N - 0.15) / 0.9), tf = clamp((T - 13) / 8);
      var Ain = sumA / Qin, din = sumD / Qin;
      var A = clamp(Math.max(sl * sat * tf, 0.25 * sat * tf * (1 - 0.5 * x.riparian), 0.6 * Ain));
      var release = x.sedPending * 0.6; x.sedPending -= release;
      var M = release + sumM, pulse = 40 * M / Q;
      var d = clamp((n.type === 'lake' ? 0.45 + 0.3 * low : sl ? 0.5 : 0.25) * A + 0.12 * Math.min(1, N) + 0.5 * Math.min(1.5, pulse) + 0.15 * din, 0, 0.95);
      var DO = doSat(T) * (1 - d);
      var Tb = SEAS_TURB[s] + (1 - x.riparian) * 0.12 + x.runoff * n.agLoad * 0.1 + pulse;
      out[id] = { Q: Q, QnSame: QnSame, flowAlt: flowAlt, flowRel: flowRel, T: T, N: N, A: A, DO: DO, Tb: Tb, pulse: pulse, d: d, M: M, season: s };
    });
    P.order.forEach(function (id) {
      var x = st.nodes[id]; x.w = out[id]; x.hist.push(out[id]); if (x.hist.length > 4) x.hist.shift();
    });
  }

  /* Worst conditions over the past year: what living things have to survive. */
  function annual(x, n) {
    var h = x.hist, a = { Tmax: -99, DOmin: 99, Tbmax: 0, Amax: 0, Nmean: 0, flowMin: 9, pulseMax: 0 };
    h.forEach(function (w) {
      a.Tmax = Math.max(a.Tmax, w.T); a.DOmin = Math.min(a.DOmin, w.DO); a.Tbmax = Math.max(a.Tbmax, w.Tb);
      a.Amax = Math.max(a.Amax, w.A); a.Nmean += w.N / h.length; a.flowMin = Math.min(a.flowMin, w.flowAlt);
      a.pulseMax = Math.max(a.pulseMax, w.pulse);
    });
    a.excess = a.Tmax - (n.tNat + 1);
    return a;
  }

  /* ---------- life ---------- */

  function suitability(st, river, id, sp, an) {
    var n = prepare(river).byId[id], x = st.nodes[id], S = SPECIES[sp];
    var sT = 1 - clamp(an.excess / S.tol);
    var sDO = clamp((an.DOmin - S.doLo) / (S.doHi - S.doLo));
    var sTb = 1 - clamp((an.Tbmax - 0.3) / 1) * 0.8;
    var sFlow = 0.5 + 0.5 * an.flowMin;
    var H;
    if (sp === 'sucker') H = x.marsh !== null ? 0.3 + 0.7 * x.marsh : 0.5 + 0.25 * x.riparian + 0.25 * (x.flood || 0);
    else if (sp === 'coho') H = 0.35 + 0.25 * x.riparian + 0.4 * (x.flood === null ? x.marsh || 0 : x.flood);
    else H = 0.5 + 0.25 * x.riparian + 0.25 * (x.flood === null ? x.marsh || 0 : x.flood);
    if (n.type === 'lake') H *= sp === 'sucker' ? lakeLevel(x) : 0.4 + 0.6 * lakeLevel(x); // suckers lose their shoreline spawning beds
    var still = sp === 'sucker' ? 1 : 1 - 0.6 * reservoir(st, river, id);
    var pred = 1 - (sp === 'sucker' ? 0.5 : 0.4) * x.invasive;
    var parts = { temperature: sT, oxygen: sDO, sediment: sTb, flow: sFlow, habitat: H, 'still water': still, 'non-native species': pred };
    return { v: Math.min(sT, sDO) * sTb * sFlow * H * still * pred, parts: parts };
  }
  function corridor(st, river, id, ann) {
    var P = prepare(river), c = 1;
    P.downPath[id].forEach(function (d) {
      var a = ann[d];
      c = Math.min(c, 0.4 + 0.6 * Math.min(1 - clamp(a.excess / 7), clamp((a.DOmin - 3) / 4)));
    });
    return c;
  }

  function updateLife(st, river, ev, instant) {
    var P = prepare(river), W = when(river, st.t), ann = {};
    P.order.forEach(function (id) { ann[id] = annual(st.nodes[id], P.byId[id]); });
    P.down.forEach(function (id) {
      var n = P.byId[id], x = st.nodes[id], a = ann[id], acc = access(st, river, id);
      // an acute kill: hot, low water in a salmon corridor
      if (!instant && W.season === 2 && x.w.T >= n.tNat + 3.3 && x.w.flowRel < 0.45 && x.w.flowAlt < 0.88 && n.type === 'main' && !slack(st, river, id)) {
        var hit = false;
        ['chinook', 'coho', 'steelhead'].forEach(function (sp) { if (x.pop[sp] > 0.05) { x.pop[sp] *= 0.65; hit = true; } });
        if (hit) ev.push({ type: 'fishkill', node: id, text: 'Fish kill in ' + n.name + '. Low, warm water crowded the returning salmon together and disease spread through them.' });
      }
      n.species.forEach(function (sp) {
        var S = SPECIES[sp], su = suitability(st, river, id, sp, a);
        var target = su.v * (S.sea ? acc * corridor(st, river, id, ann) : 1);
        var p = x.pop[sp] || 0;
        if (instant) { x.pop[sp] = target; return; }
        if (p < 0.01 && target > 0.05) {
          var src = 0;
          if (S.sea) src = 1; // strays from the ocean explore any water they can reach
          else [n.down].concat(P.ups[id]).forEach(function (o) { if (o && st.nodes[o].pop[sp]) src = Math.max(src, st.nodes[o].pop[sp]); });
          if (src > 0.05) {
            p = 0.01;
            var key = 'first:' + id + ':' + sp;
            if (!st.flags[key]) {
              st.flags[key] = W.year;
              ev.push({ type: 'return', node: id, text: 'First ' + S.name + ' seen in ' + n.name + (S.sea && st.blocked[id] ? ', above where a dam stood.' : '.') });
            }
          }
        }
        if (target > p) p += (target - p) * S.g * (S.sea ? 1 + 1.5 * x.hatch : 1) * (p > 0 ? 1 : 0);
        else p += (target - p) * 0.07;
        if (p < 0.004) {
          if ((x.pop[sp] || 0) >= 0.004 && !st.flags['lost:' + id + ':' + sp]) {
            st.flags['lost:' + id + ':' + sp] = W.year;
            ev.push({ type: 'lost', node: id, text: S.name + ' have disappeared from ' + n.name + '.' });
          }
          p = 0;
        }
        x.pop[sp] = p;
      });
      var iT = Math.min(1 - clamp(a.excess / 8), clamp((a.DOmin - 2) / 5)) * (1 - clamp((a.Tbmax - 0.3) / 1) * 0.6) *
        (0.5 + 0.5 * a.flowMin) * (1 - 0.6 * reservoir(st, river, id)) * (0.6 + 0.4 * x.riparian);
      var fish = fishMean(x, n), wet = x.flood === null ? (x.marsh || 0) : x.marsh === null ? x.flood : (x.flood + x.marsh) / 2;
      var wT = 0.5 * clamp((x.riparian - 0.3) / 0.5) * (0.5 + 0.5 * wet) + 0.5 * clamp(fish * 1.3);
      if (instant) { x.insects = iT; x.wild = wT; }
      else { x.insects += (iT - x.insects) * 0.3; x.wild += (wT - x.wild) * 0.1; }
    });
  }
  function fishMean(x, n) {
    return n.species.reduce(function (s, sp) { return s + (x.pop[sp] || 0); }, 0) / n.species.length;
  }

  /* ---------- scores ---------- */

  var WEIGHTS = {
    form: { conn: 30, free: 20, flow: 20, sed: 10, flood: 20 },
    water: { temp: 30, oxygen: 25, algae: 30, turb: 15 },
    life: { fish: 50, plants: 20, insects: 15, wildlife: 15 }
  };
  var PART_NAMES = {
    conn: 'Fish passage', free: 'Free-flowing water', flow: 'Natural flow', sed: 'Sediment movement', flood: 'Floodplain and marsh',
    temp: 'Temperature', oxygen: 'Dissolved oxygen', algae: 'Nutrients and algae', turb: 'Clarity',
    fish: 'Native fish', plants: 'Native plants', insects: 'Aquatic insects', wildlife: 'Wildlife',
    invasive: 'Non-native species', hatch: 'Hatchery fish', fixed: 'Dams at the head of the river'
  };

  function nodeScore(st, river, id) {
    var n = prepare(river).byId[id], x = st.nodes[id], a = annual(x, n);
    var wet = x.flood === null ? (x.marsh || 0) : x.marsh === null ? x.flood : (x.flood + x.marsh) / 2;
    var p = {
      conn: access(st, river, id), free: 1 - reservoir(st, river, id), flow: clamp(a.flowMin), sed: 1 - trapped(st, river, id), flood: wet,
      temp: 1 - clamp(a.excess / 6), oxygen: clamp((a.DOmin - 3) / 5), algae: 1 - clamp(0.6 * a.Amax + 0.4 * Math.min(1, a.Nmean)),
      turb: 1 - clamp((a.Tbmax - 0.3) / 0.6),
      fish: clamp(fishMean(x, n) / 0.85), plants: (x.marsh !== null && n.type === 'lake' ? 0.4 * x.riparian + 0.6 * x.marsh : x.riparian) * (1 - 0.5 * x.invasive),
      insects: x.insects, wildlife: x.wild
    };
    var lost = [], sc = {};
    ['form', 'water', 'life'].forEach(function (k) {
      var tot = 0;
      Object.keys(WEIGHTS[k]).forEach(function (part) {
        var w = WEIGHTS[k][part]; tot += w * p[part];
        lost.push({ pillar: k, part: part, name: PART_NAMES[part], lost: w * (1 - p[part]), value: p[part] });
      });
      sc[k] = tot;
    });
    var up = n.dams.reduce(function (s, d) { return s + (d.upper && !damOpen(st, d) ? d.impair : 0); }, 0);
    if (up) { sc.form -= up * 100; lost.push({ pillar: 'form', part: 'fixed', name: PART_NAMES.fixed, lost: up * 100, value: 0 }); }
    else if (n.dams.some(function (d) { return d.upper; })) lost.push({ pillar: 'form', part: 'fixed', name: PART_NAMES.fixed, lost: 0, value: 1 });
    sc.life -= 10 * x.invasive + 8 * x.hatch;
    lost.push({ pillar: 'life', part: 'invasive', name: PART_NAMES.invasive, lost: 10 * x.invasive, value: 1 - x.invasive });
    if (x.hatch > 0.02) lost.push({ pillar: 'life', part: 'hatch', name: PART_NAMES.hatch, lost: 8 * x.hatch, value: 1 - x.hatch });
    ['form', 'water', 'life'].forEach(function (k) { sc[k] = clamp(sc[k], 0, 100); });
    sc.overall = (sc.form + sc.water + sc.life) / 3;
    sc.parts = p; sc.lost = lost; sc.annual = a;
    return sc;
  }

  function score(st, river) {
    var P = prepare(river), nodes = {}, b = { form: 0, water: 0, life: 0 }, wsum = 0;
    river.nodes.forEach(function (n) {
      var s = nodeScore(st, river, n.id); nodes[n.id] = s; wsum += n.w;
      b.form += n.w * s.form; b.water += n.w * s.water; b.life += n.w * s.life;
    });
    b.form /= wsum; b.water /= wsum; b.life /= wsum; b.overall = (b.form + b.water + b.life) / 3;
    return { nodes: nodes, basin: b, P: P };
  }

  /* ---------- game ---------- */

  function newGame(river, seed) {
    var P = prepare(river);
    var st = { v: 1, river: river.id, seed: seed >>> 0, t: 0, budget: river.startBudget, log: [], dams: {}, pending: [], flags: {}, blocked: {}, nodes: {}, history: [], won: false, wonAt: null, over: false };
    river.nodes.forEach(function (n) {
      st.nodes[n.id] = {
        riparian: n.riparian, ripT: n.riparian, flood: n.flood, floodT: n.flood, marsh: n.marsh, marshT: n.marsh,
        runoff: n.runoff, runoffT: n.runoff, diversion: n.diversion, invasive: n.invasive, hatch: 0, drained: 0,
        sedPending: 0, pop: {}, insects: 0, wild: 0, hist: [], w: null, done: {}
      };
    });
    for (var t = -3; t <= 0; t++) computeWater(st, river, t);
    for (var i = 0; i < 3; i++) updateLife(st, river, [], true);
    river.nodes.forEach(function (n) { if (access(st, river, n.id) === 0) st.blocked[n.id] = 1; });
    var sc = score(st, river);
    st.start = { basin: sc.basin, nodes: JSON.parse(JSON.stringify(st.nodes)), scores: slim(sc) };
    st.history.push({ year: river.startYear, basin: sc.basin });
    return st;
  }
  function slim(sc) {
    var o = {};
    Object.keys(sc.nodes).forEach(function (id) { var s = sc.nodes[id]; o[id] = { form: s.form, water: s.water, life: s.life, overall: s.overall }; });
    return o;
  }

  function totalSteps(river) { return river.years * 4; }

  /* quick: leave out scoring and the win check (used when trying many plans). */
  function step(st, river, quick) {
    var ev = [];
    if (st.over) return ev;
    var P = prepare(river);
    st.t++;
    var W = when(river, st.t);
    if (W.season === 0) {
      st.budget += river.annualBudget;
      var yt = yearType(river, st.seed, W.year);
      if (yt !== 'normal') ev.push({ type: 'year', text: W.year + ' is ' + YEAR_TYPES[yt].label + '.' });
    }
    // dam removals that were waiting for this season
    st.pending = st.pending.filter(function (pd) {
      if (pd.at > st.t) return true;
      var n = P.byId[pd.node], dam = n.dams.filter(function (d) { return d.id === pd.dam; })[0], x = st.nodes[pd.node];
      st.dams[dam.id] = W.year;
      x.sedPending += dam.sediment || 0;
      if (dam.holdsLake) {
        x.level = 1; x.flush = 1; x.marshT = 0.03; x.diversion *= 0.2; // the irrigation canal is left above the water
        ev.push({ type: 'dam', node: pd.node, dam: dam.id, text: dam.name + ' is gone, and nothing holds ' + n.name + ' any more. A wave of green, muddy water is heading down the river.' });
        return false;
      }
      if (dam.upper) {
        if (dam.exports) x.diversion = Math.min(x.diversion, n.diversion * 0.15);
        if (dam.flood) x.flush = 2;
        ev.push({ type: 'dam', node: pd.node, dam: dam.id, text: dam.name + ' is out. ' + (dam.flood ? 'The great lake behind it is pouring down the ' + n.name + ' in one long, muddy flood.' : 'The tunnel to the Sacramento valley is dry, and that water stays in the ' + n.name + '.') });
        return false;
      }
      if (n.sluggish && x.marsh !== null) x.marsh *= 0.6; // the lower water leaves some of the fringe dry
      if (dam.reservoir) {
        x.drained = 1; x.riparian *= 0.3; x.ripT = Math.max(0.35, x.riparian);
        x.invasive = Math.max(x.invasive, 0.6);
      }
      ev.push({ type: 'dam', node: pd.node, text: dam.name + ' is out.' + (dam.reservoir ? ' The reservoir has drained and the mud stored behind it is moving downstream.' : '') });
      return false;
    });
    // slow changes on the land
    river.nodes.forEach(function (n) {
      var x = st.nodes[n.id];
      if (x.flush && !lakeLost(st, river, n.id)) x.flush--;
      if (lakeLost(st, river, n.id)) {
        var was = lakeLevel(x); x.level = was + (LAKE_FLOOR - was) * 0.45; x.flush = was > 0.6 ? 1 : 0; x.marsh += (x.marshT - x.marsh) * 0.25;
        if (was >= 0.45 && x.level < 0.45) ev.push({ type: 'bloom', node: n.id, text: n.name + ' has shrunk back from its shore. The marshes and the spawning beds of the suckers are dry mud, and what water is left is shallow and hot.' });
      }
      x.riparian += (x.ripT - x.riparian) * 0.06;
      if (x.flood !== null) x.flood += (x.floodT - x.flood) * 0.15;
      if (x.marsh !== null) x.marsh += (x.marshT - x.marsh) * 0.08;
      x.runoff += (x.runoffT - x.runoff) * 0.2;
      x.hatch = Math.max(0, x.hatch - 1 / 48);
    });
    computeWater(st, river, st.t);
    river.nodes.forEach(function (n) {
      var x = st.nodes[n.id], a = annual(x, n);
      var eq = 0.08 + 0.45 * reservoir(st, river, n.id) + (n.type === 'lake' ? 0.25 : 0) + 0.15 * clamp(a.excess / 4) + 0.3 * Math.pow(1 - x.riparian, 2);
      x.invasive += (clamp(eq) - x.invasive) * 0.04;
    });
    updateLife(st, river, ev, false);
    // blooms, once a summer
    if (W.season === 2) {
      var worst = null;
      river.nodes.forEach(function (n) {
        var x = st.nodes[n.id], k = 'bloom:' + n.id;
        if (x.w.A > 0.6 && slack(st, river, n.id)) {
          if (!st.flags[k]) worst = worst && st.nodes[worst.id].w.A >= x.w.A ? worst : n;
          st.flags[k] = W.year;
        } else if (st.flags[k]) {
          delete st.flags[k];
          ev.push({ type: 'good', node: n.id, text: 'No algae bloom in ' + n.name + ' this summer.' });
        }
      });
      if (worst) ev.push({ type: 'bloom', node: worst.id, text: 'Blue-green algae bloom in ' + worst.name + '. The water is warm, still and full of nutrients.' });
    }
    if (quick) { if (st.t >= totalSteps(river)) st.over = true; return ev; }
    var sc = score(st, river);
    if (W.season === (river.startSeason || 0)) st.history.push({ year: W.year, basin: sc.basin });
    var T = river.targets;
    if (!st.won && sc.basin.form >= T.form && sc.basin.water >= T.water && sc.basin.life >= T.life) {
      st.won = true; st.wonAt = W.year;
      ev.push({ type: 'win', text: 'The ' + river.name + ' is restored: natural form, water quality and native community have all reached their targets.' });
    }
    if (st.t >= totalSteps(river)) { st.over = true; ev.push({ type: 'end', text: 'It is ' + W.year + '. The game is over.' }); }
    return ev;
  }

  /* ---------- actions ---------- */

  function actionsFor(st, river, id) {
    var P = prepare(river), n = P.byId[id], x = st.nodes[id], list = [], W = when(river, st.t);
    function add(type, o) {
      var A = ACTIONS[type], a = { type: type, node: id, group: A.group, label: A.label, cost: A.cost, enabled: true, why: '' };
      for (var k in o) a[k] = o[k];
      if (a.enabled && a.cost > st.budget) { a.enabled = false; a.why = 'Costs ' + a.cost + ', you have ' + Math.floor(st.budget) + '.'; }
      if (st.over) { a.enabled = false; a.why = 'The game is over.'; }
      list.push(a);
    }
    n.dams.forEach(function (dm) {
      if (!dm.removable) return;
      var gone = damOpen(st, dm), queued = st.pending.some(function (p) { return p.dam === dm.id; });
      add('remove_dam', {
        dam: dm.id, label: 'Remove ' + dm.name, cost: dm.cost, timing: true, wrecks: !!dm.holdsLake, stands: !!dm.stands,
        enabled: !gone && !queued, why: gone ? 'Removed in ' + st.dams[dm.id] + '.' : queued ? 'Drawdown is scheduled.' : '',
        done: gone,
        desc: dm.holdsLake ? 'This dam is all that holds Upper Klamath Lake up. Blow it up and the lake falls, its marshes dry out, and hot green water runs down the river. It cannot be put back.' : dm.flood ? 'One of the tallest dams in California, holding a very large lake. Taking it out sends a flood of water and mud down the river, then gives back its gravel and its natural floods. Fish still cannot get past while Lewiston Dam stands below it.' : dm.exports ? 'Opens the upper river to fish and ends the tunnel that sends its water to the Sacramento valley. Farms and cities there lose that water.' : n.sluggish ? 'Lets this reach run lower and faster. The ground is flat and the green water still arrives from the lake, so the gain is modest, and the farm canals lose the level they draw from.' : 'Opens the river to fish and ends the reservoir. The mud behind the dam goes downstream first. Draw down in winter, when flows are high and few fish are in the river, or start now.'
      });
    });
    if (n.diversion > 0 && !lakeLost(st, river, id)) {
      var steps = Math.round((n.diversion - x.diversion) / (n.diversion * 0.25));
      add('env_flow', { enabled: steps < 3, why: steps >= 3 ? 'No more water can be bought back.' : '', level: steps, max: 3,
        desc: 'Buy back a quarter of the water now taken out. More water is cooler water, and a river that rises and falls as it should.' });
    }
    add('plant', { enabled: x.ripT < 0.94, why: x.ripT >= 0.94 ? 'The banks are fully planted.' : '', level: x.done.plant || 0,
      desc: 'Willow, cottonwood and alder along the banks' + (x.drained ? ' and across the old reservoir bed' : '') + '. They take years to shade the water and hold the soil.' });
    if (x.flood !== null) {
      var under = reservoir(st, river, id) && n.dams.some(function (d) { return d.removable && d.reservoir && !damOpen(st, d); });
      add('floodplain', { enabled: x.floodT < 0.89 && !under, why: under ? 'The valley floor is under the reservoir.' : x.floodT >= 0.89 ? 'The floodplain is reconnected.' : '', level: x.done.floodplain || 0,
        desc: 'Set back levees and reopen side channels so high water spreads out. Cools the water, traps nutrients, and gives young fish somewhere to grow.' });
    }
    var dry = lakeLost(st, river, id);
    if (x.marsh !== null) add('marsh', { enabled: x.marshT < 0.89 && !dry, why: dry ? 'The water has drawn back from the marshes. Nothing can be restored here until something holds the lake up.' : x.marshT >= 0.89 ? 'The marsh is restored.' : '', level: x.done.marsh || 0,
      desc: 'Breach dikes and let drained land become marsh again. Marsh holds phosphorus, and it is where young suckers grow.' });
    if (n.agLoad > 0.08) add('runoff', { enabled: x.runoffT > 0.16, why: x.runoffT <= 0.16 ? 'Runoff is as low as it will go.' : '', level: x.done.runoff || 0,
      desc: 'Fence stock out of the water, catch irrigation tailwater and treat it in ponds. Less phosphorus reaches the river and everything below it.' });
    var hasSea = n.species.some(function (sp) { return SPECIES[sp].sea; });
    if (hasSea) {
      var acc = access(st, river, id);
      add('hatchery', { enabled: acc > 0 && x.hatch < 0.5, why: acc === 0 ? 'Fish released here could not return past the dams.' : x.hatch >= 0.5 ? 'Hatchery fish are already being released.' : '',
        desc: 'Salmon numbers rise much faster than by waiting for wild fish to find their way. Hatchery fish dilute the wild stock, so the native community score is held down for about 12 years.' });
    }
    add('invasive', { enabled: x.invasive > 0.12, why: x.invasive <= 0.12 ? 'Few non-native species here.' : '',
      desc: 'Remove non-native fish and weeds. They come back if the conditions that suit them, such as warm still water or bare ground, are still there.' });
    return list;
  }

  function act(st, river, a) {
    var P = prepare(river), list = actionsFor(st, river, a.node);
    var m = list.filter(function (o) { return o.type === a.type && (a.type !== 'remove_dam' || o.dam === a.dam); })[0];
    if (!m) return { ok: false, why: 'That action is not available here.' };
    if (!m.enabled) return { ok: false, why: m.why };
    var x = st.nodes[a.node], n = P.byId[a.node];
    st.budget -= m.cost;
    x.done[a.type] = (x.done[a.type] || 0) + 1;
    if (a.type === 'remove_dam') {
      var at = st.t + 1;
      if (a.timing !== 'now') while (when(river, at).season !== 0) at++;
      st.pending.push({ dam: a.dam, node: a.node, at: at });
    } else if (a.type === 'env_flow') x.diversion = Math.max(n.diversion * 0.25, x.diversion - n.diversion * 0.25);
    else if (a.type === 'plant') x.ripT = Math.min(0.95, x.ripT + 0.3);
    else if (a.type === 'floodplain') x.floodT = Math.min(0.9, x.floodT + 0.3);
    else if (a.type === 'marsh') x.marshT = Math.min(0.9, x.marshT + 0.3);
    else if (a.type === 'runoff') x.runoffT = Math.max(0.15, x.runoffT - 0.3);
    else if (a.type === 'invasive') x.invasive *= 0.4;
    else if (a.type === 'hatchery') {
      x.hatch = 1;
      n.species.forEach(function (sp) { if (SPECIES[sp].sea && sp !== 'lamprey') x.pop[sp] = Math.max(x.pop[sp] || 0, 0.12); });
    }
    st.log.push({ t: st.t, type: a.type, node: a.node, dam: a.dam, timing: a.timing });
    return { ok: true, cost: m.cost };
  }

  /* Taking an action back. Call mark() just before act(); unact() puts the
     money and the reach back as they were. Only good until the next step, and
     marks on one reach must be taken back newest first. */
  function mark(st, a) { return { t: st.t, type: a.type, node: a.node, dam: a.dam, budget: st.budget, x: JSON.stringify(st.nodes[a.node]) }; }
  function dropLog(st, m) {
    for (var i = st.log.length - 1; i >= 0; i--) if (st.log[i].type === m.type && st.log[i].node === m.node && (st.log[i].dam || null) === (m.dam || null)) return st.log.splice(i, 1)[0];
  }
  function unact(st, m, cost) {
    if (st.over || st.t !== m.t) return { ok: false, why: 'The season has moved on, so this can no longer be undone.' };
    st.budget += cost; st.nodes[m.node] = JSON.parse(m.x);
    if (m.dam) st.pending = st.pending.filter(function (p) { return p.dam !== m.dam; });
    dropLog(st, m);
    return { ok: true, refund: cost };
  }
  /* A dam removal can be called off, for a full refund, until the drawdown starts. */
  function cancelDam(st, river, id) {
    var pd = st.pending.filter(function (p) { return p.dam === id; })[0];
    if (!pd || st.over) return { ok: false, why: 'This removal can no longer be cancelled.' };
    var dm = prepare(river).byId[pd.node].dams.filter(function (d) { return d.id === id; })[0], done = st.nodes[pd.node].done;
    st.pending = st.pending.filter(function (p) { return p !== pd; });
    st.budget += dm.cost; if (!--done.remove_dam) delete done.remove_dam;
    dropLog(st, { type: 'remove_dam', node: pd.node, dam: id });
    return { ok: true, refund: dm.cost, name: dm.name, node: pd.node };
  }

  /* Play a list of actions from a fresh game; used for "what did my actions
     contribute" and by tests. keep(action) may drop actions. */
  function replay(river, seed, log, steps, keep) {
    var st = newGame(river, seed), i = 0;
    log = log.filter(function (a) { return !keep || keep(a); });
    for (var t = 0; t <= steps; t++) {
      while (i < log.length && log[i].t <= t) { act(st, river, log[i]); i++; }
      if (t < steps) step(st, river);
    }
    return st;
  }

  function contributions(st, river) {
    var now = score(st, river).basin.overall;
    var none = score(replay(river, st.seed, [], st.t), river).basin.overall;
    var out = { start: st.start.basin.overall, now: now, nothing: none, groups: [] };
    Object.keys(GROUPS).forEach(function (g) {
      var used = st.log.filter(function (a) { return ACTIONS[a.type].group === g; }).length;
      if (!used) { out.groups.push({ group: g, name: GROUPS[g], used: 0, points: 0 }); return; }
      var without = score(replay(river, st.seed, st.log, st.t, function (a) { return ACTIONS[a.type].group !== g; }), river).basin.overall;
      out.groups.push({ group: g, name: GROUPS[g], used: used, points: now - without });
    });
    return out;
  }

  /* ---------- explaining what changed ---------- */

  function snapshot(st, river) {
    var sc = score(st, river), raw = {};
    river.nodes.forEach(function (n) {
      var x = st.nodes[n.id];
      raw[n.id] = { level: lakeLevel(x), riparian: x.riparian, flood: x.flood, marsh: x.marsh, runoff: x.runoff, diversion: x.diversion, invasive: x.invasive,
        hatch: x.hatch, res: reservoir(st, river, n.id), pop: JSON.parse(JSON.stringify(x.pop)), a: sc.nodes[n.id].annual };
    });
    // conditions are scored on the past year, so name the year the last summer fell in
    return { t: st.t, sc: sc, raw: raw, year: yearType(river, st.seed, when(river, st.t - 2).year) };
  }

  function cause(river, id, part, up, b, a, B, A) {
    var n = prepare(river).byId[id], rb = b.raw[id], ra = a.raw[id];
    var hotter = YEAR_TYPES[a.year].temp > YEAR_TYPES[b.year].temp, drier = YEAR_TYPES[a.year].flow < YEAR_TYPES[b.year].flow;
    switch (part) {
      case 'conn': return up ? 'A dam that blocked the way is gone, so fish coming up from the ocean can reach this water.' : 'Fish passage got worse.';
      case 'free': return 'The reservoir has drained and the river is flowing in its own channel again.';
      case 'flow': return ra.diversion < rb.diversion - 0.01 ? 'More water is being left in the river.' : up ? 'A wetter year: less of the river was taken for irrigation.' : 'In a dry year a bigger share of the river is taken for irrigation.';
      case 'fixed': return 'With the dam at its head gone, the river has its upper reaches, gravel and floods back.';
      case 'sed': return 'With the dam gone, sand and gravel move down the river again and rebuild bars and spawning beds.';
      case 'flood': if (!up && ra.level < rb.level) return 'With no dam to hold it, the lake has drawn back and left its marshes dry.'; return 'Reconnected floodplain and marsh are filling in.';
      case 'temp':
        if (!up && ra.level < rb.level - 0.02) return 'The lake is a fraction of its depth, and shallow water heats up fast.';
        if (!up) return hotter ? 'A hotter year warmed the water.' : ra.riparian < rb.riparian - 0.05 ? 'The drained reservoir bed is bare, with nothing to shade the water.' : drier ? 'Less water in the channel heats up faster.' : 'The climate is slowly warming, and nothing here is offsetting it.';
        if (ra.riparian > rb.riparian + 0.04) return 'The planted banks are growing up and shading the water.';
        if (ra.res < rb.res) return 'Without a reservoir sitting in the sun, the water stays cooler.';
        if (ra.diversion < rb.diversion - 0.01) return 'More water in the channel warms more slowly.';
        if (YEAR_TYPES[a.year].temp < YEAR_TYPES[b.year].temp) return 'A cooler, wetter year than the one before.';
        return prepare(river).ups[id].length ? 'Cooler water is arriving from upstream.' : 'The water ran cooler than the year before.';
      case 'oxygen':
        if (!up) return ra.a.pulseMax > rb.a.pulseMax + 0.05 ? 'Mud from the drained reservoir used up oxygen as it passed.' : ra.a.Amax > rb.a.Amax ? 'More algae grew, and when algae die and rot they use up the oxygen.' : 'Warmer water holds less oxygen.';
        return ra.a.pulseMax < rb.a.pulseMax - 0.05 ? 'The sediment pulse has passed.' : ra.res < rb.res ? 'Moving water mixes with air; the still reservoir did not.' : 'Less algae is rotting in the water, so less oxygen is used up.';
      case 'algae':
        if (!up && ra.level < rb.level - 0.02) return 'A shallow lake is hot, and wind stirs phosphorus up from its bed: perfect for algae.';
        if (!up) return 'Warm water and plenty of nutrients fed more algae.';
        if (ra.res < rb.res) return 'Blue-green algae need warm, still water. The reservoir that gave them that is gone.';
        if (ra.runoff < rb.runoff - 0.03 || (ra.marsh || 0) > (rb.marsh || 0) + 0.03) return 'Less phosphorus is reaching the water here, so there is less to feed algae.';
        return 'Less phosphorus and algae are arriving from upstream.';
      case 'turb':
        if (!up) return ra.a.pulseMax > rb.a.pulseMax + 0.02 ? 'Mud released by dam removal is passing through.' : 'Bare banks are washing into the river.';
        return rb.a.pulseMax > ra.a.pulseMax + 0.02 ? 'The sediment released by dam removal has moved through and the water has cleared.' : 'Rooted banks are holding their soil.';
      case 'fish':
        var best = null, bd = 0;
        n.species.forEach(function (sp) { var d = (ra.pop[sp] || 0) - (rb.pop[sp] || 0); if (Math.abs(d) > Math.abs(bd)) { bd = d; best = sp; } });
        if (!best) return '';
        var nm = SPECIES[best].name;
        if (up) return nm + ' are increasing' + (A.conn > B.conn + 0.05 ? ' now that they can reach this water.' : ra.hatch > rb.hatch ? ' with hatchery releases.' : ' as conditions improve. Fish numbers build over generations, so this takes years.');
        return nm + ' are declining' + (ra.a.pulseMax > 0.25 && ra.a.pulseMax > rb.a.pulseMax ? ': the sediment pulse smothered eggs and stressed fish.' : A.oxygen < B.oxygen - 0.05 ? ': there is too little oxygen in the water.' : A.temp < B.temp - 0.05 ? ': the water is too warm.' : drier ? ' in low water.' : '.');
      case 'plants': return up ? 'Native trees and shrubs are growing in.' : ra.riparian < rb.riparian - 0.05 ? 'The drained reservoir left a wide bed of bare mud. Weeds get there first unless it is planted.' : 'Non-native weeds are spreading.';
      case 'insects': return up ? 'Mayflies, stoneflies and caddis are back in cleaner, cooler, moving water. They are what young fish eat.' : 'Aquatic insects are struggling in poorer water.';
      case 'wildlife': return up ? 'More fish and more streamside cover are bringing back beaver, otter and osprey.' : 'With fewer fish and less cover, there is less here for wildlife.';
      case 'invasive': return up ? 'Non-native species were knocked back.' : ra.res ? 'Warm, still reservoir water suits perch and bass, which eat young native fish.' : 'Non-native species are spreading where the ground is bare and the water warm.';
      case 'hatch': return up ? 'Hatchery influence on the wild stock is fading.' : 'Hatchery fish now make up part of the run.';
    }
    return '';
  }

  /* The most significant changes between two snapshots, each with a reason. */
  function report(river, b, a, max) {
    var items = [], names = { form: 'Natural form', water: 'Water quality', life: 'Native community' };
    river.nodes.forEach(function (n) {
      var sb = b.sc.nodes[n.id], sa = a.sc.nodes[n.id];
      ['form', 'water', 'life'].forEach(function (k) {
        var d = sa[k] - sb[k];
        if (Math.abs(d) < 1.5) return;
        var lb = {}, top = null, td = 0;
        sb.lost.forEach(function (l) { if (l.pillar === k) lb[l.part] = l.lost; });
        sa.lost.forEach(function (l) {
          if (l.pillar !== k) return;
          var pd = (lb[l.part] || 0) - l.lost; // points gained on this part
          if (pd * d > 0 && Math.abs(pd) > Math.abs(td)) { td = pd; top = l.part; }
        });
        if (!top) return;
        items.push({ node: n.id, nodeName: n.name, pillar: k, pillarName: names[k], delta: d, part: top, partName: PART_NAMES[top],
          reason: cause(river, n.id, top, d > 0, b, a, sb.parts, sa.parts) });
      });
    });
    items.sort(function (p, q) { return Math.abs(q.delta) - Math.abs(p.delta); });
    return { basinBefore: b.sc.basin, basinAfter: a.sc.basin, items: items.slice(0, max || 5), total: items.length };
  }

  return {
    SEASONS: SEASONS, SPECIES: SPECIES, ACTIONS: ACTIONS, GROUPS: GROUPS, YEAR_TYPES: YEAR_TYPES, PART_NAMES: PART_NAMES, WEIGHTS: WEIGHTS,
    prepare: prepare, newGame: newGame, step: step, act: act, mark: mark, unact: unact, cancelDam: cancelDam, actionsFor: actionsFor, score: score, nodeScore: nodeScore,
    snapshot: snapshot, report: report, replay: replay, contributions: contributions, when: when, yearType: yearType,
    access: access, lakeLevel: lakeLevel, lakeLost: lakeLost, reservoir: reservoir, slack: slack, annual: annual, suitability: suitability, totalSteps: totalSteps, clamp: clamp, round1: round1
  };
});
