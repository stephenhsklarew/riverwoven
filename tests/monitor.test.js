// Acceptance tests for monitoring (FEAT-002). Run with: npm test
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const M = require('../js/monitor.js');
const R = require('../js/klamath.js');

function game(seed) { const st = E.newGame(R, seed); M.ensure(st, R); return st; }
function run(st, steps) { const out = []; for (let i = 0; i < steps; i++) { E.step(st, R); out.push(...M.step(st, R).results); } return out; }
function must(r) { assert.ok(r.ok, r.why); return r; }

test('monitoring never changes the river', () => {
  const a = E.newGame(R, 5), b = game(5);
  for (const m of ['macro', 'chem', 'temp']) must(M.start(b, R, 'middle', m, 'pro'));
  for (let i = 0; i < 40; i++) { E.step(a, R); E.step(b, R); M.step(b, R); }
  assert.deepStrictEqual(a.nodes, b.nodes);
  assert.strictEqual(a.budget, b.budget);
});

test('monitoring has its own yearly budget, which does not build up', () => {
  const st = game(1), restore = st.budget;
  must(M.start(st, R, 'lower', 'fish', 'pro')); must(M.start(st, R, 'middle', 'fish', 'pro'));
  assert.strictEqual(st.budget, restore);
  assert.ok(!M.start(st, R, 'salmon', 'fish', 'pro').ok, 'third survey is over budget');
  run(st, 6);
  assert.ok(Math.abs(st.mon.budget - 1) < 1e-9, 'renewals are paid first, the rest is 1');
  M.stop(st, st.mon.programs[0].id); run(st, 8);
  assert.ok(Math.abs(st.mon.budget - 2.5) < 1e-9);
});

test('programs repeat by themselves: surveys once a year, instruments every season', () => {
  const st = game(2);
  must(M.start(st, R, 'middle', 'macro', 'vol')); must(M.start(st, R, 'middle', 'temp', 'pro'));
  const out = run(st, 40);
  assert.strictEqual(out.filter((r) => r.method === 'temp').length, 40);
  const m = out.filter((r) => r.method === 'macro');
  assert.ok(m.length >= 9 && m.length <= 10, String(m.length));
  assert.ok(m.every((r) => r.season === 3));
});

test('the macroinvertebrate index comes from the counts and tracks the truth; volunteers are less accurate', () => {
  const err = { pro: [], vol: [] };
  for (let seed = 1; seed <= 25; seed++) for (const n of R.nodes) for (const crew of ['pro', 'vol']) {
    const st = game(seed), r = must(M.start(st, R, n.id, 'macro', crew)).result;
    assert.strictEqual(r.sample.length, Object.values(r.counts).reduce((a, b) => a + b, 0));
    err[crew].push(Math.abs(r.value - st.nodes[n.id].insects));
  }
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length, within = (l, e) => l.filter((x) => x <= e).length / l.length;
  assert.ok(mean(err.pro) < mean(err.vol), mean(err.pro) + ' vs ' + mean(err.vol));
  assert.ok(within(err.pro, M.ERR.macro.pro) > 0.88, 'pro ' + within(err.pro, M.ERR.macro.pro));
  assert.ok(within(err.vol, M.ERR.macro.vol) > 0.88, 'vol ' + within(err.vol, M.ERR.macro.vol));
});

test('volunteers cost less wherever they can do the work', () => {
  for (const m of Object.values(M.METHODS)) if (m.vol !== null) assert.ok(m.vol < m.pro);
  assert.ok(!M.canStart(game(1), R, 'lower', 'fish', 'vol').ok);
});

test('no species is reported where there is none; blocked salmon are not detected above Iron Gate', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const st = game(seed), r = must(M.start(st, R, 'irongate', 'edna', 'pro')).result;
    assert.ok(!r.species.find((s) => s.sp === 'chinook').hit);
    const f = must(M.start(st, R, 'irongate', 'fish', 'pro')).result;
    assert.strictEqual(f.species.find((s) => s.sp === 'chinook').n, 0);
  }
});

test('salmon that return above a removed dam are news only when a survey finds them', () => {
  const st = game(3); assert.ok(E.act(st, R, { type: 'remove_dam', node: 'irongate', dam: R.nodes.find((n) => n.id === 'irongate').dams[0].id, timing: 'now' }).ok);
  run(st, 24);
  assert.strictEqual(st.mon.obs.irongate.pop.chinook, undefined);
  assert.ok(st.nodes.irongate.pop.chinook > 0);
  assert.ok(must(M.start(st, R, 'irongate', 'edna', 'pro')).result.found.includes('chinook'));
});

test('measuring a reach narrows its range, and unwatched ranges widen with time', () => {
  const st = game(4), before = M.estimateNode(st, R, 'middle').water.e;
  must(M.start(st, R, 'middle', 'chem', 'pro')); must(M.start(st, R, 'middle', 'temp', 'pro'));
  assert.ok(M.estimateNode(st, R, 'middle').water.e < before / 2);
  const other = M.estimateNode(st, R, 'trinity').water.e; run(st, 12);
  assert.ok(M.estimateNode(st, R, 'trinity').water.e > other);
});

test('basin ranges usually hold the true score', () => {
  let hit = 0, all = 0;
  for (let seed = 1; seed <= 12; seed++) { const st = game(seed); for (let y = 0; y < 20; y++) { run(st, 4); const q = M.estimate(st, R).basin, s = E.score(st, R).basin; for (const k of ['form', 'water', 'life']) { all++; if (s[k] >= q[k].lo - 0.5 && s[k] <= q[k].hi + 0.5) hit++; } } }
  assert.ok(hit / all > 0.9, String(hit / all));
});

test('the yearly report leaves out what nobody measured, and needs a baseline', () => {
  const go = (setup) => { const st = game(6); setup(st, 0); run(st, 6); const b = E.snapshot(st, R); setup(st, 1); run(st, 4); return { st, rep: M.report(st, R, b, E.snapshot(st, R), 99) }; };
  const none = go(() => {}).rep;
  assert.ok(none.unseen > 0); assert.ok(none.items.every((i) => i.evidence === 'seen'));
  const late = go((st, k) => { if (k === 1) for (const n of ['ukl', 'middle']) { must(M.start(st, R, n, 'chem', 'pro')); must(M.start(st, R, n, 'temp', 'pro')); } }).rep;
  assert.ok(late.items.length >= none.items.length);
  const early = go((st, k) => { if (k === 0) for (const n of ['ukl', 'middle', 'irongate']) { must(M.start(st, R, n, 'chem', 'pro')); must(M.start(st, R, n, 'temp', 'pro')); } }).rep;
  assert.ok(early.unseen < none.unseen);
  assert.ok(early.items.some((i) => i.evidence === 'measured'));
});

test('a saved game carries its monitoring and takes the same readings', () => {
  const a = game(8); must(M.start(a, R, 'lower', 'macro', 'vol')); run(a, 9);
  const b = JSON.parse(JSON.stringify(a)); run(a, 12); run(b, 12);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
});

test('eDNA covers invertebrates too: presence only, never false, and rougher than a hand count', () => {
  const err = { pro: [], vol: [], macro: [] };
  for (let seed = 1; seed <= 15; seed++) for (const n of R.nodes) for (const q of [0.1, 0.35, 0.6, 0.85]) for (const crew of ['pro', 'vol']) {
    const st = game(seed); st.nodes[n.id].insects = q;
    const r = must(M.start(st, R, n.id, 'edna', crew)).result;
    assert.strictEqual(r.bugs.length, Object.keys(M.TAXA).length);
    assert.ok(r.bugs.every((b) => !('n' in b)));
    err[crew].push(Math.abs(r.index - q));
    if (crew === 'pro') err.macro.push(Math.abs(must(M.start(st, R, n.id, 'macro', 'pro')).result.value - q));
  }
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length, within = (l, e) => l.filter((x) => x <= e).length / l.length;
  assert.ok(mean(err.macro) < mean(err.pro) && mean(err.pro) < mean(err.vol), [mean(err.macro), mean(err.pro), mean(err.vol)].join());
  for (const c of ['pro', 'vol']) assert.ok(within(err[c], M.ERR.edna[c]) > 0.88, c + ' ' + within(err[c], M.ERR.edna[c]));
  const clean = game(1); clean.nodes.salmon.insects = 1;
  assert.ok(!must(M.start(clean, R, 'salmon', 'edna', 'pro')).result.bugs.find((b) => b.k === 'worm').hit);
});

test('eDNA does not overwrite a recent hand count of insects', () => {
  const st = game(2); must(M.start(st, R, 'lower', 'macro', 'pro')); const v = st.mon.obs.lower.parts.insects.v;
  must(M.start(st, R, 'lower', 'edna', 'pro')); assert.strictEqual(st.mon.obs.lower.parts.insects.v, v);
});

test('stopping a program keeps its readings, and starting again adds to them', () => {
  const st = game(9), p = must(M.start(st, R, 'middle', 'temp', 'pro')).program;
  run(st, 5);
  const n = p.trend.length; assert.ok(n >= 5);
  M.stop(st, p.id);
  assert.strictEqual(M.find(st, 'middle', 'temp'), undefined);
  assert.strictEqual(M.past(st, 'middle', 'temp').trend.length, n);
  const copy = JSON.parse(JSON.stringify(st)); // survives saving
  const q = must(M.start(copy, R, 'middle', 'temp', 'vol'));
  assert.strictEqual(q.program.trend.length, n + 1);
  assert.strictEqual(q.result.first, false);
  assert.ok(M.resume(st, M.past(st, 'middle', 'temp')));
  assert.strictEqual(M.find(st, 'middle', 'temp').trend.length, n);
  assert.strictEqual(M.past(st, 'middle', 'temp'), null);
});
