/* simRiver best plan. Replays a finished game (same weather, same money) with
 * different plans and keeps the best one it finds. The number of possible
 * plans is far too large to try them all, so this is the best plan FOUND, not
 * a proven optimum. It is never worse than what the player did.
 * No DOM access. Rules: docs/helix/01-frame/features/FEAT-003-game-over.md.
 */
(function (root, factory) {
  var api = factory(typeof module === 'object' && module.exports ? require('./engine.js') : root.SimRiver);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SimRiverBest = api;
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  function key(w) { return w.join(':'); }

  /* A plan is an ordered wish list. Every season, buy down the list; stop at
     the first thing that cannot be paid for yet, so money is saved for it. */
  function play(river, seed, plan, quick) {
    var st = E.newGame(river, seed), T = E.totalSteps(river), cache = {}, t, i, w, a;
    for (t = 0; t < T; t++) {
      cache = {};
      for (i = 0; i < plan.length; i++) {
        w = plan[i];
        var list = cache[w[1]] || (cache[w[1]] = E.actionsFor(st, river, w[1]));
        a = null; for (var k = 0; k < list.length; k++) if (list[k].type === w[0] && (!w[2] || list[k].dam === w[2])) { a = list[k]; break; }
        if (!a) continue;
        if (!a.enabled) { if (/^Costs/.test(a.why)) break; continue; }
        if (a.cost > st.budget) break;
        E.act(st, river, { type: w[0], node: w[1], dam: w[2] || undefined, timing: w[3] || undefined }); cache = {};
      }
      E.step(st, river, quick);
    }
    return st;
  }
  function value(st, river) { return E.score(st, river).basin.overall; }

  function starters(river, log) {
    var P = E.prepare(river), ids = P.order, dams = [], each = function (type, times) { var o = []; for (var k = 0; k < times; k++) ids.forEach(function (id) { o.push([type, id, '', '']); }); return o; };
    P.down.forEach(function (id) { P.byId[id].dams.forEach(function (d) { if (d.removable && !d.holdsLake && !d.flood) dams.push(['remove_dam', id, d.id, 'winter']); }); });
    var water = each('marsh', 2).concat(each('runoff', 2)), land = each('plant', 3), flow = each('env_flow', 3), flood = each('floodplain', 3), weeds = each('invasive', 1);
    var out = [dams.concat(water, flow, land, flood, weeds), water.concat(dams, land, flow, flood, weeds), dams.concat(land, flood, water, flow, weeds)];
    if (log && log.length) out.push(log.map(function (l) { return [l.type, l.node, l.dam || '', l.timing || '']; }).concat(out[0]));
    return out.map(function (p) { return p.filter(function (w) { return usable(P.byId[w[1]], w[0]); }); });
  }
  function usable(n, type) {
    return type === 'marsh' ? n.marsh !== null : type === 'floodplain' ? n.flood !== null : type === 'env_flow' ? n.diversion > 0 : type === 'runoff' ? n.agLoad > 0.08 : true;
  }

  function mutate(plan, r) {
    var p = plan.slice(), n = p.length, i = Math.floor(r() * n), j, k = r(), w;
    if (k < 0.5) { w = p.splice(i, 1)[0]; p.splice(Math.floor(r() * r() * n), 0, w); }           // do something sooner (or later)
    else if (k < 0.7) { j = Math.min(n - 1, i + 1 + Math.floor(r() * 12)); var part = p.splice(i, 1 + Math.floor(r() * 5)); p.splice.apply(p, [Math.min(j, p.length), 0].concat(part)); }
    else if (k < 0.85) { var type = p[i][0], a = p.filter(function (x) { return x[0] === type; }), b = p.filter(function (x) { return x[0] !== type; }); j = Math.floor(r() * b.length); p = b.slice(0, j).concat(a, b.slice(j)); } // move one kind of work together
    else if (k < 0.93) { var nd = p[i][1], c = p.filter(function (x) { return x[1] === nd; }), d = p.filter(function (x) { return x[1] !== nd; }); j = Math.floor(r() * r() * d.length); p = d.slice(0, j).concat(c, d.slice(j)); } // finish one reach
    else { p = p.map(function (x, q) { return x[0] === 'remove_dam' && (q === i || r() < 0.4) ? [x[0], x[1], x[2], x[3] === 'now' ? 'winter' : 'now'] : x; }); }
    return p;
  }

  /* A search that can be run a slice at a time. */
  function search(st, river) {
    var seed = st.seed, s = 987654321 ^ seed, tried = 0, starts = starters(river, st.log), best = null, mine = value(st, river);
    function r() { s = (s + 0x6D2B79F5) | 0; var x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }
    function next() {
      var plan = tried < starts.length ? starts[tried] : mutate(best.plan, r); tried++;
      var v = value(play(river, seed, plan, true), river);
      if (!best || v > best.value) best = { plan: plan, value: v };
      return best.value;
    }
    function result() {
      if (!best || mine >= best.value) return describe(st, river, tried, true);
      return describe(play(river, seed, best.plan, false), river, tried, false);
    }
    return { next: next, result: result, tried: function () { return tried; }, best: function () { return Math.max(mine, best ? best.value : 0); } };
  }

  /* What a game came to: scores, the year it was won, and its big moves. */
  function describe(st, river, tried, yours) {
    var b = E.score(st, river).basin, spent = 0, P = E.prepare(river), moves = [];
    st.log.forEach(function (l) {
      var W = E.when(river, l.t), dam = l.type === 'remove_dam' ? P.byId[l.node].dams.filter(function (d) { return d.id === l.dam; })[0] : null;
      spent += dam ? dam.cost : E.ACTIONS[l.type].cost;
      moves.push({ type: l.type, node: l.node, year: W.year, season: W.season, dam: dam ? dam.name : '', out: dam ? st.dams[dam.id] : 0 });
    });
    return { basin: { form: b.form, water: b.water, life: b.life, overall: b.overall }, won: st.won, wonAt: st.wonAt, spent: spent, moves: moves, path: st.history.map(function (h) { return [h.year, Math.round(h.basin.overall * 10) / 10]; }), tried: tried || 0, yours: !!yours };
  }
  return { play: play, search: search, describe: describe };
});
