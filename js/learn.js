/* simRiver restoration guide: what each action is for and how it works.
 * Durations and effects describe the model (FEAT-001); "real" describes the
 * actual Klamath. No DOM access. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SimRiverLearn = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  /* helps: short list of what improves. steps: cause to effect. measure: the
     monitoring methods that would show it. a, b: the before and after picture. */
  var LESSONS = {
    remove_dam: {
      title: 'Removing a dam', helps: 'Fish passage, free flow, cooler fall water, fewer algae blooms', time: 'Fish can pass at once. Expect mud for months and fuller recovery over 10 years or more.', watch: 'The stored mud goes downstream first, and it can harm fish.',
      what: 'The reservoir is drawn down, the dam is taken out, and the river goes back to its old channel.',
      steps: ['The wall is gone, so salmon, steelhead and lamprey can swim further up from the sea.', 'Water no longer sits in the sun for weeks, so there is far less warm, still water for toxic algae.', 'Sand and gravel move again and rebuild the beds where salmon lay their eggs.', 'Bare mud is left where the lake was. Plant it, or weeds will take it.'],
      where: 'Fish can only go as far as the next dam, so removing them from the bottom up opens the river step by step. Winter drawdown is gentler: high, cold water dilutes the mud when fewer fish are there.',
      real: 'The four lower Klamath dams came out in 2023 and 2024, called the biggest dam removal project in the world. That October, fall-run Chinook were identified in the Oregon part of the basin for the first time since 1912, and more than 7,000 are estimated to have gone past the old dam sites that year.',
      measure: ['edna', 'fish', 'chem'], a: { dam: 1, level: 1.5, water: 'green', perch: 2, trees: 1 }, b: { level: 0.55, water: 'blue', salmon: 3, trees: 4, gravel: 1 }
    },
    env_flow: {
      title: 'Leaving more water in the river', helps: 'Natural flow, temperature, oxygen, native fish', time: 'Works from the first season, and matters most in summer.', watch: 'It costs $25M for each quarter of the water, and someone farming gives that water up.',
      what: 'Water rights are bought or leased, so water that would have gone to irrigation stays in the river.',
      steps: ['A deeper river takes longer to heat up on a hot day.', 'Cooler water holds more oxygen.', 'Fish have room to spread out, so disease passes less easily between them.', 'More water also dilutes the nutrients and mud that flow in.'],
      where: 'Go where the most is taken: the Shasta, Lost, Scott and Trinity. Water left in a stream also helps every reach below it.',
      real: 'In September 2002, low, warm water in the lower Klamath crowded a large salmon run together and disease spread. The official count was about 34,000 dead fish, and the state later said the true number may have been twice that.',
      measure: ['flow', 'temp'], a: { level: 0.25, water: 'warm', salmon: 1, trees: 2, sun: 1 }, b: { level: 0.85, water: 'blue', salmon: 3, trees: 2 }
    },
    plant: {
      title: 'Replanting the banks', helps: 'Temperature, clarity, native plants, insects, wildlife', time: 'Slow. About half grown in 3 years and nearly full in 10.', watch: 'Nothing much shows for years, so plant early.',
      what: 'Willow, cottonwood and alder are planted along the water, and across old reservoir beds.',
      steps: ['Leaves shade the water and keep the summer sun off it.', 'Roots hold the bank together, so less soil washes in.', 'Falling leaves and insects feed the stream, and so the young fish.', 'Beaver, birds and otter get food and cover.'],
      where: 'Small tributaries gain most, because trees can shade a narrow stream from bank to bank. On the wide lower river shade helps far less. A drained reservoir bed needs it urgently.',
      real: 'As the Klamath reservoirs drained, Yurok Tribe crews hand-sowed billions of native seeds on the bare mud. The stock began with seed gathered from wild plants nearby, which nurseries then multiplied.',
      measure: ['temp', 'macro'], a: { level: 0.5, water: 'warm', trees: 0, erode: 1, sun: 1, salmon: 1 }, b: { level: 0.5, water: 'blue', trees: 7, salmon: 2 }
    },
    floodplain: {
      title: 'Reconnecting the floodplain', helps: 'Natural form, temperature, nutrients, young coho', time: 'Most of the effect arrives within 2 to 4 years.', watch: 'Land that used to stay dry will flood again. That is the point.',
      what: 'Levees are set back and old side channels reopened, so high water can spread over the low ground beside the river.',
      steps: ['Floods spread out and slow down, and no longer tear at one narrow channel.', 'Water soaks into the ground and seeps back later, cool, when the river is low.', 'Mud and nutrients settle on the land and do not go downstream.', 'Quiet side channels shelter young fish from winter floods.'],
      where: 'Broad valleys such as the Scott, Shasta and Sprague. Under a reservoir you must remove the dam first. Young coho depend on side channels more than any other salmon here.',
      real: 'Since 2014 the Scott River Watershed Council has built low, leaky dams that copy beaver dams. More young coho survived almost at once, and within two years more adults were coming back.',
      measure: ['fish', 'temp'], a: { level: 0.6, water: 'blue', trees: 2, levee: 1, salmon: 1 }, b: { level: 0.6, water: 'blue', trees: 4, side: 1, salmon: 3 }
    },
    marsh: {
      title: 'Restoring fringe marsh', helps: 'Nutrients and algae, suckers, natural form', time: 'Builds over 2 to 7 years, then helps every reach downstream.', watch: 'At $28M a step it is the most expensive work on the land.',
      what: 'Dikes around drained lakeside fields are opened, and the lake is let back in until reeds and rushes return.',
      steps: ['Drained marsh soil rots and leaks phosphorus. Wet it again and it stops.', 'Reeds slow the water, and phosphorus settles and is taken up.', 'With less phosphorus, summer algae blooms are smaller, here and all the way down.', 'Newly hatched C\'waam and Koptu hide and feed among the stems.'],
      where: 'Upper Klamath Lake first: it feeds the whole main river. Then the Wood River wetlands and Keno.',
      real: 'At the mouth of the Williamson River, farmed land was returned to delta marsh, finished in 2008. Young suckers caught there were more likely to have full stomachs than those along the open lake shore.',
      measure: ['chem', 'edna'], a: { level: 0.9, water: 'green', levee: 1, field: 1, trees: 1 }, b: { level: 0.9, water: 'blue', reeds: 1, trees: 1, sucker: 2 }
    },
    runoff: {
      title: 'Reducing farm runoff', helps: 'Nutrients and algae, oxygen, clarity', time: 'Most of the effect arrives within 1 to 3 years.', watch: 'Nutrients already stored in the lake bed keep feeding blooms for a while.',
      what: 'Fences keep cattle out of the stream, and water draining off fields is caught and cleaned in ponds before it gets there.',
      steps: ['Manure and fertiliser carry phosphorus, which is food for algae.', 'Fewer nutrients mean smaller blooms.', 'When algae die, rotting uses up oxygen. Smaller blooms leave more for fish.', 'Banks that are not trampled stop crumbling into the water.'],
      where: 'High in the basin, on the Sprague, Wood and Lost rivers. What you stop there never reaches the lake or anything below it.',
      real: 'Upper Klamath Lake is the main source of phosphorus in the basin. On its shore, some farms now send water from their fields through treatment wetlands, where plants trap mud and take up phosphorus before it reaches the lake.',
      measure: ['chem', 'macro'], a: { level: 0.55, water: 'green', cows: 2, erode: 1, trees: 1 }, b: { level: 0.55, water: 'blue', cows: 2, fence: 1, trees: 3, salmon: 2 }
    },
    hatchery: {
      title: 'Releasing hatchery salmon', helps: 'Salmon numbers, quickly', time: 'Fish appear at once. The cost to wild fish fades over about 12 years.', watch: 'It lowers the native community score, because hatchery fish interbreed with wild ones.',
      what: 'Young salmon are raised in tanks and released, to start or boost a run without waiting for wild fish.',
      steps: ['Salmon return to where they were released, so a run starts sooner.', 'More adults leave more eggs, and their bodies feed the stream when they die.', 'But fish raised in tanks are chosen by tank life, not by the river.', 'When they breed with wild fish, their young tend to survive less well.'],
      where: 'Only where fish can reach the sea and back. It does not fix the river: in poor water the numbers fall again. Wild fish will find good, open water by themselves, more slowly.',
      real: 'Iron Gate Hatchery closed with the dam, and Fall Creek Hatchery took its place. It is funded for eight years, and then biologists will judge whether the river still needs it.',
      measure: ['fish'], a: { level: 0.6, water: 'blue', trees: 3 }, b: { level: 0.6, water: 'blue', trees: 3, salmon: 5, tank: 1 }
    },
    invasive: {
      title: 'Controlling non-native species', helps: 'Native fish, native plants', time: 'Works straight away, but wears off over a few years.', watch: 'They come back if the warm still water or bare ground that suits them is still there.',
      what: 'Crews net out fish such as yellow perch and bass, and pull or treat weeds such as star-thistle.',
      steps: ['Perch and bass eat young native fish and compete with them for food.', 'Weeds crowd out willow and native grasses, and hold soil poorly.', 'Knocking them back gives natives a chance to get established.', 'Once natives fill the space, there is less room for weeds to return.'],
      where: 'Use it together with a lasting fix: after a dam is out and the bed is planted, or where the water is already getting cooler. Alone, in a reservoir, you will be paying again and again.',
      real: 'Yellow perch were the most abundant fish in the Iron Gate and Copco reservoirs. Draining the reservoirs took away the still water they lived in, which no amount of netting could do.',
      measure: ['fish', 'edna'], a: { level: 0.7, water: 'warm', perch: 4, weeds: 1, trees: 1 }, b: { level: 0.7, water: 'blue', perch: 1, salmon: 2, trees: 4 }
    }
  };

  /* A small cross-section of the river, before or after. */
  function picture(o) {
    var W = 260, H = 150, wy = 118 - o.level * 44, col = { blue: ['#7fbcd6', '#3a7898'], green: ['#8fae4a', '#4f7434'], warm: ['#b9bf8e', '#7e8a5c'] }[o.water], s = '', i;
    // the ground: bank, channel, bank with a low bench on the right
    var bench = o.side ? 'L168 92 Q180 112 194 96 L206 82' : 'L172 84', ground = 'M0 62 L40 66 L70 86 L92 128 L140 128 ' + bench + ' L260 70 L260 150 L0 150 Z';
    s += '<rect width="260" height="150" fill="#dcebf2"/>' + (o.sun ? '<circle cx="226" cy="24" r="13" fill="#f2c14e"/>' : '');
    var id = 'w' + o.water + Math.round(o.level * 100);
    s += '<defs><linearGradient id="' + id + '" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="' + col[0] + '"/><stop offset="1" stop-color="' + col[1] + '"/></linearGradient></defs>';
    var fish = function (x, y, c, k) { return '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')"><path d="M-9 0L-15 -5V5Z" fill="' + c + '"/><ellipse rx="10" ry="4" fill="' + c + '"/><circle cx="6" cy="-1" r="1" fill="#1b2320"/></g>'; };
    var tree = function (x, y, h) { return '<path d="M' + x + ' ' + y + 'v-' + h + '" stroke="#5e4630" stroke-width="2.5"/><circle cx="' + x + '" cy="' + (y - h) + '" r="' + h * 0.5 + '" fill="#4f8a4c"/><circle cx="' + (x + h * 0.34) + '" cy="' + (y - h * 0.72) + '" r="' + h * 0.34 + '" fill="#639c58"/>'; };
    s += '<rect x="' + (o.level > 1 ? 0 : 60) + '" y="' + wy + '" width="' + (o.dam ? 176 : o.level > 1 ? 260 : 116) + '" height="' + (150 - wy) + '" fill="url(#' + id + ')"/>';
    if (o.side) s += '<ellipse cx="183" cy="97" rx="15" ry="7" fill="' + col[0] + '"/>';
    var spots = [[106, 0.5], [128, 0.28], [116, 0.78], [98, 0.25], [134, 0.66]], put = function (n, from, c, k) { for (var j = 0; j < n; j++) { var p = spots[(j + from) % 5]; s += fish(p[0], wy + 7 + (118 - wy) * p[1], c, k); } };
    put(o.salmon || 0, 0, '#c8604a', 0.95); put(o.perch || 0, o.salmon || 0, '#cfa62e', 0.7); put(o.sucker || 0, 1, '#7d6a4c', 0.95);
    s += '<path d="' + ground + '" fill="' + (o.erode ? '#b08a5c' : '#9c8157') + '"/><path d="M0 62 L40 66 L70 86" stroke="' + (o.erode ? '#c4a26e' : '#6f9a55') + '" stroke-width="5" fill="none"/><path d="M' + (o.side ? '206 82' : '172 84') + ' L260 70" stroke="' + (o.field ? '#d9bd5a' : o.erode ? '#c4a26e' : '#6f9a55') + '" stroke-width="5" fill="none"/>';
    if (o.water === 'green') for (i = 0; i < 6; i++) s += '<ellipse cx="' + (84 + i * 15) + '" cy="' + (wy + 1) + '" rx="8" ry="2.2" fill="#6f9427"/>';
    if (o.gravel) for (i = 0; i < 8; i++) s += '<circle cx="' + (95 + i * 6) + '" cy="126" r="3" fill="#cfc6b3"/>';
    if (o.dam) s += '<path d="M168 44h14l10 90h-30z" fill="#a4a6a8"/><path d="M182 44l10 90h-9z" fill="#7f8285"/>';
    if (o.levee) s += '<path d="M168 88l12 -20h12l12 14z" fill="#8a6f48"/>';
    if (o.field) for (i = 0; i < 5; i++) s += '<path d="M' + (212 + i * 10) + ' 76v-8" stroke="#c9a83c" stroke-width="3"/>';
    if (o.reeds) for (i = 0; i < 15; i++) s += '<path d="M' + (150 + i * 6) + ' ' + (102 - Math.min(i, 5) * 4) + 'v-' + (17 + i * 7 % 9) + '" stroke="#6d9a4a" stroke-width="2.4"/>';
    if (o.weeds) for (i = 0; i < 6; i++) s += '<path d="M' + (180 + i * 12) + ' ' + (82 - i * 2) + 'v-10" stroke="#8f9a68" stroke-width="2"/><circle cx="' + (180 + i * 12) + '" cy="' + (71 - i * 2) + '" r="3" fill="#e6c62e"/>';
    var tx = [[18, 63, 26], [214, 77, 28], [52, 73, 20], [240, 73, 24], [34, 65, 30], [192, 82, 22], [228, 75, 32]]; for (i = 0; i < Math.min(o.trees || 0, 7); i++) s += tree.apply(null, tx[i]);
    for (i = 0; i < (o.cows || 0); i++) { var cx = o.fence ? 236 - i * 22 : 184 + i * 26, cy = o.fence ? 66 + i * 2 : 74 - i * 2; s += '<g transform="translate(' + cx + ' ' + cy + ')"><rect x="-9" y="-9" width="17" height="9" rx="3" fill="#5a3d2b"/><rect x="-14" y="-11" width="7" height="6" rx="2" fill="#5a3d2b"/><path d="M-6 0v6M5 0v6" stroke="#5a3d2b" stroke-width="2"/><circle cx="1" cy="-5" r="2.4" fill="#efe6d6"/></g>'; }
    if (o.fence) s += '<path d="M182 84v-13M192 82v-13M202 81v-13M180 76h24M180 72h24" stroke="#4a3826" stroke-width="2" fill="none"/>';
    if (o.tank) s += '<rect x="196" y="58" width="40" height="17" rx="3" fill="#4d87a6"/><rect x="199" y="61" width="34" height="5" fill="#a9d6e6"/>' + fish(217, 69, '#c8604a', 0.5);
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + s + '</svg>';
  }
  return { LESSONS: LESSONS, picture: picture };
});
