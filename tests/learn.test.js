// The restoration guide must cover every action (PRD FR-42). Run with: npm test
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const M = require('../js/monitor.js');
const L = require('../js/learn.js');

test('every restoration action has a complete lesson and two pictures', () => {
  assert.deepStrictEqual(Object.keys(L.LESSONS).sort(), Object.keys(E.ACTIONS).sort());
  for (const [id, l] of Object.entries(L.LESSONS)) {
    for (const k of ['title', 'helps', 'time', 'watch', 'what', 'where', 'real']) assert.ok(l[k] && l[k].length > 5, id + ' ' + k);
    assert.ok(l.steps.length >= 3, id); assert.ok(l.measure.length && l.measure.every((m) => M.METHODS[m]), id);
    const a = L.picture(l.a), b = L.picture(l.b); assert.notStrictEqual(a, b); assert.ok(!/NaN|undefined/.test(a + b), id);
  }
});
