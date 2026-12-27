// Acceptance tests for the game-over comparison (FEAT-003). Run with: npm test
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const B = require('../js/best.js');
const R = require('../js/klamath.js');
const idle = (seed) => { const st = E.newGame(R, seed); while (!st.over) E.step(st, R); return st; };
const overall = (st) => E.score(st, R).basin.overall;

test('a quick replay ends in the same river as a full one', () => {
  const plan = [['remove_dam', 'irongate', 'irongate', 'now'], ['marsh', 'ukl', '', ''], ['plant', 'irongate', '', '']];
  assert.deepStrictEqual(B.play(R, 4, plan, true).nodes, B.play(R, 4, plan, false).nodes);
});

test('the best plan found meets every target within the same money and weather', () => {
  for (const seed of [1, 2]) {
    const st = idle(seed), s = B.search(st, R); for (let i = 0; i < 40; i++) s.next();
    const r = s.result();
    assert.ok(r.won && !r.yours); assert.ok(r.basin.overall > overall(st) + 20);
    assert.ok(r.spent <= R.startBudget + R.annualBudget * R.years);
  }
});

test('the best plan is never worse than what the player did', () => {
  const first = B.search(idle(3), R); for (let i = 0; i < 60; i++) first.next();
  // replay that good plan as if a player had done it, then search only briefly
  const good = first.result(), st = E.newGame(R, 3); let k = 0;
  while (!st.over) { while (k < good.moves.length && good.moves[k].year <= E.when(R, st.t).year) { const m = good.moves[k++]; E.act(st, R, { type: m.type, node: m.node, dam: m.dam && R.nodes.find((n) => n.id === m.node).dams.find((d) => d.name === m.dam).id }); } E.step(st, R); }
  const s = B.search(st, R); s.next(); assert.ok(s.result().basin.overall >= overall(st) - 1e-9);
});

test('the search leaves the finished game alone and is repeatable', () => {
  const st = idle(5), before = JSON.stringify(st), go = () => { const s = B.search(st, R); for (let i = 0; i < 25; i++) s.next(); return s.result(); };
  assert.deepStrictEqual(go(), go()); assert.strictEqual(JSON.stringify(st), before);
});
