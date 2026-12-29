/* The how-to-play film, scene by scene. steps: [seconds, what, target].
 * look: move the camera to a part of the page. point: move the pointer there.
 * press: click it. run: do something in the page. */
const SCENE = '#scenebox', restore = () => { // a well-played game, for the later scenes
  const R = SimRiverKlamath, P = SimRiver.prepare(R), order = ['irongate', 'copco', 'boyle'];
  for (let y = 0; y < 24; y++) {
    order.forEach((id) => P.byId[id].dams.forEach((d) => d.removable && buy(id, 'remove_dam', d.id)));
    if (order.every((id) => P.byId[id].dams.every((d) => !d.removable || G.st.dams[d.id]))) ['ukl', 'sprague', 'irongate', 'copco', 'below', 'shasta', 'williamson', 'middle'].forEach((id) => P.byId[id] && ['runoff', 'marsh', 'env_flow', 'plant', 'floodplain'].forEach((t) => buy(id, t)));
    years(1);
  }
  document.querySelectorAll('.toast').forEach((x) => x.remove());
};
const finish = 'while (!G.st.over) D.tick(); for (let i = 0; i < 4000 && !G.st.best; i++) advance(1)';
module.exports = [
  { id: 'title', secs: 4.5, title: 'How to play', text: 'Bring the Klamath River back to life.', from: SCENE, pointer: false, setup: () => go('middle'), steps: [] },
  { id: 'map', secs: 6.5, step: 1, text: 'Pick a stretch of river on the map.', ptr: [700, 640], setup: () => go('lower'), steps: [[0.6, 'look', '#mapbox'], [1.6, 'point', 'g.node[data-node="irongate"] .hit'], [2.6, 'press', 'g.node[data-node="irongate"]'], [3.8, 'look', SCENE]] },
  { id: 'why', secs: 6, step: 1, text: 'See its scores, and what holds each one down.', from: '#detail .pillars', ptr: [1000, 780], setup: () => { go('irongate'); scrollTo(0, 420); }, steps: [[1, 'point', '.phead:nth-child(1) .why'], [2.6, 'point', '.phead:nth-child(2) .why'], [4.2, 'point', '.phead:nth-child(3) .why']] },
  { id: 'crew', secs: 9.5, step: 2, text: 'Monitor first. Send a crew to find out what lives here.', ptr: [500, 500], setup: () => { go('middle'); scrollTo(0, 150); }, steps: [[0.3, 'point', '[data-mode="monitor"]'], [1.1, 'press', '[data-mode="monitor"]'], [1.4, 'point', '[data-method="macro"]'], [2.2, 'press', '[data-method="macro"]'], [2.4, 'look', SCENE, 0.8], [2.6, 'point', '[data-start="vol"]'], [3.6, 'press', '[data-start="vol"]'], [3.8, 'run', () => D.field()._seek(2)], [4, 'point', '#top'], [7, 'run', () => D.field()._seek(5.5)]] },
  { id: 'count', secs: 6.5, step: 2, text: 'You get a result to compare with later ones.', from: SCENE, pointer: false, setup: () => { go('middle'); scrollTo(0, 150); press('[data-mode="monitor"]'); press('[data-method="macro"]'); press('[data-start="vol"]'); D.field()._seek(9); }, steps: [[2.8, 'run', () => D.field().skip()]] },
  { id: 'plant', secs: 7, step: 3, text: 'Restore. Pick a tool, then press Apply.', ptr: [700, 520], setup: () => { years(3); go('irongate'); scrollTo(0, 150); document.querySelectorAll('.toast').forEach((x) => x.remove()); }, steps: [[0.6, 'point', '[data-tool="plant"]'], [1.6, 'press', '[data-tool="plant"]'], [2, 'look', SCENE], [2.8, 'point', '[data-apply]'], [4, 'press', '[data-apply]']] },
  { id: 'dam', secs: 6, step: 3, text: 'Save up for the big jobs, like removing a dam.', ptr: [700, 520], setup: () => { years(3); go('irongate'); scrollTo(0, 150); press('[data-tool="remove_dam"]'); document.querySelectorAll('.toast').forEach((x) => x.remove()); }, from: SCENE, steps: [[0.5, 'point', '[data-apply]'], [1.5, 'press', '[data-apply]'], [1.7, 'look', '#modalCard'], [2.6, 'point', '[data-timing="winter"]'], [3.9, 'press', '[data-timing="winter"]'], [4.2, 'look', SCENE]] },
  { id: 'play', secs: 9.5, step: 4, text: 'Press Play to let time run.', ptr: [700, 420], setup: () => { years(3); go('irongate'); while (SimRiver.when(SimRiverKlamath, G.st.t).season !== 3) D.tick(); const d = SimRiver.prepare(SimRiverKlamath).byId.irongate.dams[0]; G.st.budget = Math.max(G.st.budget, d.cost); buy('irongate', 'remove_dam', d.id); go('irongate'); document.querySelectorAll('.toast').forEach((x) => x.remove()); }, steps: [[0.2, 'look', '.time-controls', 0.9], [0.5, 'point', '#timebar [data-speed="1"]'], [1.7, 'press', '#timebar [data-speed="1"]'], [1.8, 'run', () => { G.acc = 4; }], [2.6, 'look', SCENE, 0.9]] },
  { id: 'after', secs: 7.5, step: 4, text: 'Trees and fish take years. Compare with 2000 any time.', from: SCENE, ptr: [500, 480], setup: '(' + restore + ')(); go("irongate"); scrollTo(0, 150)', steps: [[0.8, 'point', '[data-view="start"]'], [2, 'press', '[data-view="start"]'], [4, 'point', '[data-view="now"]'], [4.6, 'press', '[data-view="now"]']] },
  { id: 'news', secs: 6, step: 5, text: 'Each winter, River News says what changed and why.', pointer: false, setup: '(' + restore + ')(); document.querySelector("#news .report").scrollIntoView({ block: "center" })', from: '#news', steps: [[1.2, 'look', '#news .report', 1.4]] },
  { id: 'goal', secs: 6, step: 6, text: 'Reach all three targets by 2040.', pointer: false, setup: '(' + restore + ')(); go("irongate"); scrollTo(0, 0)', from: 'page', steps: [[0.8, 'look', '.river-overview', 1.4]] },
  { id: 'end', secs: 3.5, step: 6, text: 'At the end, see how close you came to the best plan.', pointer: false, setup: '(' + restore + ')(); ' + finish, from: '#splashBody .versus', steps: [] },
  { id: 'plan', secs: 4.5, step: 6, text: 'At the end, see how close you came to the best plan.', pointer: false, setup: '(' + restore + ')(); ' + finish + '; document.querySelector("#splashPlan .chart").scrollIntoView({ block: "center" })', from: '#splashPlan .chart', steps: [] },
];
