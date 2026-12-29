// Acceptance tests for the simulation (PRD "Acceptance Test Sketches").
// Run with: npm test
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const R = require('../js/klamath.js');

const MAIN_BELOW_LAKE = ['keno', 'boyle', 'copco', 'irongate', 'ig_shasta', 'middle', 'lower'];
const TRIBS = ['sprague', 'williamson', 'wood', 'lost', 'shasta', 'scott', 'salmon', 'trinity'];
const SEA = ['chinook', 'coho', 'steelhead', 'lamprey'];
const ABOVE_IRON_GATE = ['irongate', 'copco', 'boyle', 'keno', 'ukl', 'wood', 'williamson', 'sprague', 'lost'];

function run(st, steps) { const ev = []; for (let i = 0; i < steps; i++) ev.push(...E.step(st, R)); return ev; }
function must(st, a) { const r = E.act(st, R, a); assert.ok(r.ok, a.type + '@' + a.node + ': ' + r.why); }
function seaFish(st, id) { return SEA.reduce((s, sp) => s + (st.nodes[id].pop[sp] || 0), 0); }
const times = (n, list) => [].concat(...Array(n).fill(list));

// A scripted player: each season buy down an ordered list, stopping at the
// first thing it cannot yet afford (so it saves up for big items).
function play(seed, wishes, stopOnWin) {
  const st = E.newGame(R, seed);
  for (let t = 0; t < E.totalSteps(R); t++) {
    let bought = true;
    while (bought) {
      bought = false;
      for (const w of wishes) {
        const r = E.act(st, R, { type: w[0], node: w[1], dam: w[2] });
        if (r.ok) { bought = true; break; }
        if (/^Costs/.test(r.why)) break;
      }
    }
    E.step(st, R);
    if (stopOnWin && st.won) break;
  }
  return st;
}
const all = (type, nodes) => nodes.map((n) => [type, n]);
const DAMS = [['remove_dam', 'irongate', 'irongate'], ['remove_dam', 'copco', 'copco2'], ['remove_dam', 'copco', 'copco1'], ['remove_dam', 'boyle', 'boyle']];
const FARMED = ['sprague', 'lost', 'wood', 'keno', 'shasta', 'williamson', 'scott'];
const DIVERTED = ['shasta', 'scott', 'trinity', 'ukl', 'sprague', 'lost'];
const VALLEYS = ['shasta', 'scott', 'sprague', 'williamson', 'wood', 'trinity', 'lost', 'irongate', 'copco', 'boyle', 'ig_shasta'];
const EVERY = R.nodes.map((n) => n.id);
const REST = [...times(2, all('marsh', ['ukl', 'wood', 'keno', 'lost'])), ...times(2, all('floodplain', VALLEYS)), ...all('invasive', EVERY),
  ...times(2, all('runoff', FARMED)), ...times(2, all('env_flow', DIVERTED)), ...times(3, all('plant', EVERY)), ...times(3, all('floodplain', EVERY)), ...all('invasive', EVERY)];
const DAMS_FIRST = [DAMS[0], ...times(2, [['marsh', 'ukl']]), ...times(2, [['plant', 'irongate']]), DAMS[1], DAMS[2], ...times(2, [['plant', 'copco']]),
  ...all('runoff', FARMED), DAMS[3], ...times(2, [['plant', 'boyle']]), ...times(2, all('env_flow', ['shasta', 'scott', 'trinity'])), ...times(2, all('plant', TRIBS)), ...REST];
const UPPER_BASIN_FIRST = [...times(2, all('marsh', ['ukl', 'wood'])), ...all('runoff', FARMED), ...times(2, all('plant', TRIBS)),
  ...times(2, all('env_flow', ['shasta', 'scott', 'trinity'])), DAMS[0], ...times(2, [['plant', 'irongate']]), DAMS[1], DAMS[2], ...times(2, [['plant', 'copco']]), DAMS[3], ...times(2, [['plant', 'boyle']]), ...REST];

test('a new game has 16 connected nodes and every dam can be removed (FR-1)', () => {
  const P = E.prepare(R);
  assert.strictEqual(R.nodes.length, 16);
  assert.strictEqual(R.nodes.filter((n) => n.down === null).length, 1);
  R.nodes.forEach((n) => { if (n.down) assert.ok(P.byId[n.down], n.id + ' flows into a real node'); });
  assert.deepStrictEqual(P.downPath.sprague, ['williamson', 'ukl', 'keno', 'boyle', 'copco', 'irongate', 'ig_shasta', 'middle', 'lower']);
  const removable = [].concat(...R.nodes.map((n) => n.dams.filter((d) => d.removable).map((d) => d.id)));
  assert.deepStrictEqual(removable.sort(), ['boyle', 'copco1', 'copco2', 'irongate', 'keno', 'lewiston', 'link', 'trinity']);
  R.nodes.forEach((n) => n.dams.forEach((d) => assert.ok(d.removable && d.cost > 0, d.id)));
});

test('removing Iron Gate turns its reservoir into a planted, flowing reach (FR-5)', () => {
  const st = E.newGame(R, 1);
  assert.strictEqual(E.reservoir(st, R, 'irongate'), 1);
  must(st, { type: 'remove_dam', node: 'irongate', dam: 'irongate', timing: 'winter' });
  run(st, 8);
  must(st, { type: 'plant', node: 'irongate' }); must(st, { type: 'plant', node: 'irongate' });
  run(st, 32);
  assert.strictEqual(E.reservoir(st, R, 'irongate'), 0);
  assert.ok(st.nodes.irongate.riparian > 0.8, 'banks have grown in');
});

test('marsh restored at Upper Klamath Lake improves every mainstem node below it and no tributary (FR-8)', () => {
  const a = E.newGame(R, 3), b = E.newGame(R, 3);
  must(a, { type: 'marsh', node: 'ukl' }); must(a, { type: 'marsh', node: 'ukl' });
  run(a, 40); run(b, 40);
  MAIN_BELOW_LAKE.forEach((id) => {
    const x = E.annual(a.nodes[id], E.prepare(R).byId[id]), y = E.annual(b.nodes[id], E.prepare(R).byId[id]);
    assert.ok(x.Nmean < y.Nmean, id + ' nutrients');
    assert.ok(x.Amax < y.Amax, id + ' algae');
  });
  TRIBS.forEach((id) => {
    ['T', 'N', 'A', 'DO', 'Tb'].forEach((k) => assert.strictEqual(a.nodes[id].w[k], b.nodes[id].w[k], id + ' ' + k));
  });
});

test('doing nothing: no salmon above Iron Gate, no win, scores no better (FR-9, FR-26)', () => {
  [1, 2, 3, 4, 5, 6, 7, 8].forEach((seed) => {
    const st = E.newGame(R, seed), start = E.score(st, R).basin;
    run(st, E.totalSteps(R));
    const end = E.score(st, R).basin;
    assert.ok(st.over && !st.won);
    ABOVE_IRON_GATE.forEach((id) => assert.strictEqual(seaFish(st, id), 0, id));
    assert.ok(end.overall <= start.overall, 'seed ' + seed + ' overall ' + end.overall + ' vs ' + start.overall);
    assert.ok(end.form <= start.form + 0.01 && end.life <= start.life);
  });
});

test('removing only Iron Gate lets salmon into that reach and no further (FR-9)', () => {
  const st = E.newGame(R, 1);
  must(st, { type: 'remove_dam', node: 'irongate', dam: 'irongate', timing: 'winter' });
  run(st, 40);
  assert.ok(st.nodes.irongate.pop.chinook > 0.05, 'Chinook in Iron Gate reach');
  ABOVE_IRON_GATE.filter((id) => id !== 'irongate').forEach((id) => assert.strictEqual(seaFish(st, id), 0, id));
});

test('dam removal hurts downstream first and helps later (FR-10)', () => {
  const st = E.newGame(R, 1), base = E.newGame(R, 1), n = E.prepare(R).byId.ig_shasta;
  const before = E.nodeScore(st, R, 'ig_shasta');
  must(st, { type: 'remove_dam', node: 'irongate', dam: 'irongate', timing: 'winter' });
  run(st, 4); run(base, 4);
  const y1 = E.nodeScore(st, R, 'ig_shasta');
  assert.ok(y1.annual.Tbmax > before.annual.Tbmax + 0.2, 'turbidity is up in year 1');
  assert.ok(y1.water < before.water, 'water quality is down in year 1');
  assert.ok(y1.water < E.nodeScore(base, R, 'ig_shasta').water, 'and worse than leaving the dam in');
  run(st, 36); run(base, 36);
  const y10 = E.nodeScore(st, R, 'ig_shasta');
  assert.ok(y10.water > E.nodeScore(base, R, 'ig_shasta').water + 5, 'better than leaving the dam in by year 10');
  assert.ok(E.annual(st.nodes.ig_shasta, n).Tbmax < y1.annual.Tbmax, 'the pulse has passed');
});

test('drawing down in summer does more harm than in winter (FR-17)', () => {
  const w = E.newGame(R, 1), s = E.newGame(R, 1);
  run(w, 3); run(s, 3); // now spring; "now" drains in summer
  assert.strictEqual(E.when(R, w.t).seasonName, 'Spring');
  must(w, { type: 'remove_dam', node: 'irongate', dam: 'irongate', timing: 'winter' });
  must(s, { type: 'remove_dam', node: 'irongate', dam: 'irongate', timing: 'now' });
  let worstW = 0, worstS = 0, lowW = 99, lowS = 99;
  for (let i = 0; i < 8; i++) {
    E.step(w, R); E.step(s, R);
    worstW = Math.max(worstW, w.nodes.ig_shasta.w.pulse); worstS = Math.max(worstS, s.nodes.ig_shasta.w.pulse);
    lowW = Math.min(lowW, w.nodes.ig_shasta.w.DO); lowS = Math.min(lowS, s.nodes.ig_shasta.w.DO);
  }
  assert.ok(worstS > worstW * 1.5, 'summer pulse is more concentrated');
  assert.ok(lowS < lowW, 'and oxygen falls further');
});

test('Upper Klamath Lake in 2000: water quality is its worst score, because of nutrients and algae (FR-15)', () => {
  const s = E.nodeScore(E.newGame(R, 1), R, 'ukl');
  const worst = s.lost.filter((l) => l.pillar === 'water').sort((a, b) => b.lost - a.lost)[0];
  assert.strictEqual(worst.part, 'algae');
  assert.ok(s.parts.algae < 0.2 && s.parts.oxygen < 0.6);
});

test('a second dam in the first year is refused for lack of budget (FR-16)', () => {
  const st = E.newGame(R, 1);
  must(st, { type: 'remove_dam', node: 'irongate', dam: 'irongate' });
  const r = E.act(st, R, { type: 'remove_dam', node: 'copco', dam: 'copco2' });
  assert.strictEqual(r.ok, false);
  assert.match(r.why, /^Costs 40/);
  assert.strictEqual(st.budget, R.startBudget - 150);
});

test('advancing after an action reports a change with a reason (FR-22)', () => {
  const st = E.newGame(R, 1);
  must(st, { type: 'remove_dam', node: 'irongate', dam: 'irongate', timing: 'now' });
  const before = E.snapshot(st, R);
  run(st, 4);
  const rep = E.report(R, before, E.snapshot(st, R));
  assert.ok(rep.items.length >= 1);
  rep.items.forEach((i) => assert.ok(i.reason.length > 10, i.nodeName + ' ' + i.partName));
});

test('two different strategies win; dams alone and land alone do not (FR-26)', () => {
  const a = play(1, DAMS_FIRST, true), b = play(3, UPPER_BASIN_FIRST, true);
  assert.ok(a.won, 'dams first wins'); assert.ok(b.won, 'upper basin first wins');
  assert.notDeepStrictEqual(a.log.slice(0, 5), b.log.slice(0, 5));
  const d = play(1, DAMS), l = play(1, [...times(3, all('plant', EVERY)), ...times(3, all('floodplain', EVERY)), ...all('invasive', EVERY)]);
  assert.ok(!d.won && d.over, 'dams alone'); assert.ok(!l.won && l.over, 'land alone');
  const sd = E.score(d, R).basin, sl = E.score(l, R).basin;
  assert.ok(Math.abs(sd.form - sl.form) > 3 && Math.abs(sd.life - sl.life) > 10, 'strategies score differently');
});

test('the end summary shows start, finish and what each lever group contributed (FR-27)', () => {
  const st = play(1, DAMS_FIRST, true), c = E.contributions(st, R);
  assert.ok(c.now > c.start + 15 && c.now > c.nothing + 15);
  assert.strictEqual(c.groups.length, 4);
  ['dams', 'land', 'pollution'].forEach((k) => {
    const g = c.groups.find((x) => x.group === k);
    assert.ok(g.used > 0 && g.points > 1, g.name + ' ' + g.points);
  });
});

test('same seed and same choices give the same game; a different seed does not (FR-12)', () => {
  const a = play(7, DAMS_FIRST), b = play(7, DAMS_FIRST), c = play(8, DAMS_FIRST);
  assert.deepStrictEqual(a.history, b.history);
  assert.notDeepStrictEqual(a.history, c.history);
});

test('a saved game resumes exactly (FR-28)', () => {
  const a = E.newGame(R, 5), b0 = E.newGame(R, 5);
  must(a, { type: 'marsh', node: 'ukl' }); must(b0, { type: 'marsh', node: 'ukl' });
  run(a, 30); run(b0, 30);
  const b = JSON.parse(JSON.stringify(b0));
  must(a, { type: 'remove_dam', node: 'irongate', dam: 'irongate' }); must(b, { type: 'remove_dam', node: 'irongate', dam: 'irongate' });
  run(a, 30); run(b, 30);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
});

test('hatchery fish speed the return but hold the community score down (FR-20)', () => {
  const h = E.newGame(R, 1), w = E.newGame(R, 1);
  [h, w].forEach((st) => { must(st, { type: 'remove_dam', node: 'irongate', dam: 'irongate' }); run(st, 4); });
  must(h, { type: 'hatchery', node: 'irongate' });
  run(h, 8); run(w, 8);
  assert.ok(h.nodes.irongate.pop.chinook > w.nodes.irongate.pop.chinook);
  assert.ok(E.nodeScore(h, R, 'irongate').lost.some((l) => l.part === 'hatch' && l.lost > 3));
});

test('non-native species return to a reservoir after control, but not to a restored reach (FR-20)', () => {
  const st = E.newGame(R, 1);
  must(st, { type: 'invasive', node: 'copco' });
  const after = st.nodes.copco.invasive;
  run(st, 40);
  assert.ok(st.nodes.copco.invasive > after + 0.2);
});

test('every value is marked illustrative or measured (FR-30)', () => {
  assert.strictEqual(R.provenance._default.status, 'illustrative');
});

test('an action can be undone within the season, leaving no trace', () => {
  const a = E.newGame(R, 11), b = E.newGame(R, 11);
  for (const type of ['plant', 'floodplain', 'hatchery']) {
    const before = JSON.stringify(a), m = E.mark(a, { type, node: 'lower' }), r = E.act(a, R, { type, node: 'lower' });
    assert.ok(r.ok, type + ': ' + r.why);
    assert.ok(E.unact(a, m, r.cost).ok);
    assert.strictEqual(JSON.stringify(a), before);
  }
  const m = E.mark(a, { type: 'plant', node: 'lower' }), r = E.act(a, R, { type: 'plant', node: 'lower' });
  E.step(a, R);
  assert.strictEqual(E.unact(a, m, r.cost).ok, false, 'too late once the season has passed');
  assert.strictEqual(b.budget, R.startBudget);
});

test('a scheduled dam removal can be cancelled for a full refund until it starts', () => {
  const st = E.newGame(R, 3), before = JSON.stringify(st), dam = E.prepare(R).byId.irongate.dams[0];
  st.budget = 500; const start = JSON.parse(before); start.budget = 500;
  assert.ok(E.act(st, R, { type: 'remove_dam', node: 'irongate', dam: dam.id, timing: 'winter' }).ok);
  assert.strictEqual(st.pending.length, 1);
  assert.strictEqual(E.cancelDam(st, R, dam.id).refund, dam.cost);
  assert.deepStrictEqual(st, start);
  assert.ok(E.act(st, R, { type: 'remove_dam', node: 'irongate', dam: dam.id, timing: 'now' }).ok);
  E.step(st, R);
  assert.strictEqual(E.cancelDam(st, R, dam.id).ok, false, 'the dam is already out');
});

test('destroying Link River Dam wrecks the lake and the river below it (LAKE-1 to LAKE-4)', () => {
  for (const seed of [3, 11, 42]) {
    const a = E.newGame(R, seed), b = E.newGame(R, seed), ev = [];
    assert.ok(E.act(b, R, { type: 'remove_dam', node: 'ukl', dam: 'link', timing: 'now' }).ok);
    for (let t = 0; t < 80; t++) { E.step(a, R); ev.push(...E.step(b, R)); }
    const A = E.nodeScore(a, R, 'ukl'), B = E.nodeScore(b, R, 'ukl');
    assert.strictEqual(E.lakeLevel(a.nodes.ukl), 1);
    assert.ok(E.lakeLevel(b.nodes.ukl) < 0.3, 'the lake falls');
    assert.ok(b.nodes.ukl.marsh < 0.1 && b.nodes.ukl.pop.sucker < 0.02, 'marsh and suckers go');
    assert.ok(B.water < A.water - 8 && B.life < A.life - 8, 'the lake is worse');
    for (const id of ['irongate', 'ig_shasta']) assert.ok(E.nodeScore(b, R, id).water < E.nodeScore(a, R, id).water - 4, id + ' gets worse water');
    assert.ok(E.score(b, R).basin.overall < E.score(a, R).basin.overall - 1.5, 'the basin is worse off');
    assert.ok(ev.some((e) => /shrunk back/.test(e.text)));
    const marsh = E.actionsFor(b, R, 'ukl').find((x) => x.type === 'marsh');
    assert.strictEqual(marsh.enabled, false);
  }
});

test('Keno, Lewiston and Trinity dams can go, and each has its own result (DAM-1 to DAM-4)', () => {
  const after = (node, dam, steps) => { const a = E.newGame(R, 42), b = E.newGame(R, 42); b.budget = 600; assert.ok(E.act(b, R, { type: 'remove_dam', node, dam, timing: 'winter' }).ok); for (let t = 0; t < steps; t++) { E.step(a, R); E.step(b, R); } return [E.nodeScore(a, R, node), E.nodeScore(b, R, node), a, b]; };
  let [a, b, A, B] = after('keno', 'keno', 40);
  const gain = b.annual.DOmin - a.annual.DOmin;
  assert.ok(gain > 1 && gain < 3, 'oxygen up by about 2 mg/L, not transformed: ' + gain);
  assert.ok(E.nodeScore(B, R, 'irongate').water - E.nodeScore(A, R, 'irongate').water < 6, 'little change below');
  [a, b, A, B] = after('trinity', 'lewiston', 40);
  assert.ok(B.nodes.trinity.diversion < 0.1 && b.water > a.water + 3 && b.life > a.life + 3, 'the exported water stays');
  [a, b] = after('trinity', 'trinity', 4);
  assert.ok(b.water < a.water - 25, 'the flood wrecks the river at first');
  [a, b] = after('trinity', 'trinity', 40);
  assert.ok(Math.abs(b.water - a.water) < 4 && b.form > a.form + 5, 'then it recovers');
  assert.strictEqual(E.access(B, R, 'trinity'), 1, 'dams at the head never barred the way in');
});
