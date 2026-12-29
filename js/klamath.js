/* simRiver river definition: the Klamath basin in 2000.
 *
 * Everything the engine knows about the Klamath is in this file (PRD FR-29).
 * All numbers are ILLUSTRATIVE unless listed in `provenance` as measured
 * (PRD FR-30). Units are relative: flow in arbitrary units, nutrients, algae
 * and turbidity as 0..1 indexes, temperature in degrees C, oxygen in mg/L.
 *
 * Node fields
 *   type      'trib' | 'lake' | 'main'
 *   down      id of the node this one flows into (null = the ocean)
 *   q         natural local runoff joining in this node
 *   tNat      natural late-summer water temperature
 *   riparian  0..1 native bank vegetation
 *   flood     0..1 floodplain connected to the river (null: not applicable)
 *   marsh     0..1 fringe marsh present (null: not applicable)
 *   runoff    0..1 how much of the farm runoff reaches the water
 *   agLoad    nutrient strength of that runoff
 *   nNat      natural nutrient level of local water
 *   internal  nutrient released from lake-bed mud each summer (lakes)
 *   diversion 0..1 share of water taken out for irrigation or export
 *   invasive  0..1 non-native species pressure
 *   dams      barriers at the downstream end of the node. low: a small dam with no
 *             lake of its own. upper: stands at the head of the node, so it does not
 *             bar the way in, but takes `impair` off natural form while it stands.
 *             exports: its tunnel takes the diverted water. stands: still there today
 *   sluggish  0..1 how still the water stays with no dam: flat ground
 *   species   native fish that belong here
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SimRiverKlamath = api;
})(typeof self !== 'undefined' ? self : this, function () {
  var ALL = ['chinook', 'coho', 'steelhead', 'lamprey'];
  var nodes = [
    {
      id: 'sprague', name: 'Sprague River', type: 'trib', down: 'williamson', q: 6, tNat: 17, w: 1,
      riparian: 0.3, flood: 0.25, marsh: null, runoff: 0.9, agLoad: 0.5, nNat: 0.12, diversion: 0.35, invasive: 0.25,
      dams: [], species: ['redband', 'sucker', 'chinook', 'steelhead'],
      blurb: 'Ranch country. Straightened, grazed to the bank, and the main source of phosphorus reaching Upper Klamath Lake.',
      path: [[985, 92], [940, 70], [900, 62], [868, 50]], label: [948, 114]
    },
    {
      id: 'williamson', name: 'Williamson River', type: 'trib', down: 'ukl', q: 5, tNat: 15, w: 1,
      riparian: 0.45, flood: 0.35, marsh: null, runoff: 0.6, agLoad: 0.3, nNat: 0.1, diversion: 0.2, invasive: 0.2,
      dams: [], species: ['redband', 'sucker', 'chinook', 'steelhead'],
      blurb: 'Spring-fed and cold. Its delta, once marsh where young suckers grew, was diked and farmed.',
      path: [[905, 14], [880, 34], [868, 50], [846, 70]], label: [920, 24]
    },
    {
      id: 'wood', name: 'Wood River and wetlands', type: 'trib', down: 'ukl', q: 3, tNat: 13, w: 1,
      riparian: 0.4, flood: 0.3, marsh: 0.25, runoff: 0.8, agLoad: 0.45, nNat: 0.12, diversion: 0.3, invasive: 0.25,
      dams: [], species: ['redband', 'sucker', 'chinook'],
      blurb: 'Cold springs feeding the north end of the lake through drained pasture that used to be marsh.',
      path: [[800, 8], [806, 30], [812, 52]], label: [788, 18, 'end']
    },
    {
      id: 'ukl', name: 'Upper Klamath Lake', type: 'lake', down: 'keno', q: 2, tNat: 22, w: 1.5,
      riparian: 0.5, flood: null, marsh: 0.2, runoff: 0.5, agLoad: 0.2, nNat: 0.15, internal: 0.9, diversion: 0.25, divThrough: true, invasive: 0.5,
      dams: [{ id: 'link', name: 'Link River Dam', pass: 0.85, removable: true, holdsLake: true, stands: true, reservoir: false, traps: false, cost: 30, sediment: 0.5 }],
      species: ['sucker', 'redband', 'chinook', 'steelhead'],
      blurb: 'Large, shallow and naturally rich. With its marshes drained it turns green every summer, and the bloom feeds the whole river below.',
      lake: [826, 86, 30, 40], path: [[812, 52], [826, 86], [846, 70], [826, 86], [818, 128]], label: [786, 92, 'end']
    },
    {
      id: 'lost', name: 'Lost River and Klamath Project', type: 'trib', down: 'keno', q: 3, tNat: 21, w: 1,
      riparian: 0.2, flood: 0.1, marsh: 0.15, runoff: 1, agLoad: 0.9, nNat: 0.2, diversion: 0.6, invasive: 0.5,
      dams: [], species: ['sucker', 'redband'],
      blurb: 'Irrigated farmland on drained lake beds. Warm, nutrient-heavy water returns to the Klamath through canals and drains.',
      path: [[960, 170], [925, 205], [875, 190], [822, 152]], label: [905, 232]
    },
    {
      id: 'keno', name: 'Link River to Keno', type: 'main', down: 'boyle', q: 0.5, tNat: 21, w: 1,
      riparian: 0.35, flood: 0.15, marsh: 0.1, runoff: 0.9, agLoad: 0.5, nNat: 0.15, diversion: 0, invasive: 0.5,
      dams: [{ id: 'keno', name: 'Keno Dam', pass: 0.85, removable: true, stands: true, reservoir: true, traps: false, cost: 60, sediment: 0.3 }],
      species: ['sucker', 'redband', 'chinook', 'steelhead'], sluggish: 0.6,
      blurb: 'A slow impounded reach below the lake, held level by Keno Dam for the farm canals. In summer its oxygen can fall close to zero.',
      path: [[818, 128], [822, 152], [800, 176], [776, 196]], label: [792, 154, 'end']
    },
    {
      id: 'boyle', name: 'J.C. Boyle reach', type: 'main', down: 'copco', q: 2.5, tNat: 18, w: 1,
      riparian: 0.5, flood: 0.3, marsh: null, runoff: 0, agLoad: 0, nNat: 0.05, diversion: 0, invasive: 0.45,
      dams: [{ id: 'boyle', name: 'J.C. Boyle Dam', pass: 0.3, removable: true, reservoir: true, traps: true, cost: 90, sediment: 0.3 }],
      species: ['redband', 'chinook', 'coho', 'steelhead', 'lamprey'],
      blurb: 'A canyon fed by big cold springs, behind the uppermost hydroelectric dam. Its fish ladder passes few fish.',
      path: [[776, 196], [752, 220], [726, 240]], label: [748, 190, 'end']
    },
    {
      id: 'copco', name: 'Copco reach', type: 'main', down: 'irongate', q: 1, tNat: 19, w: 1,
      riparian: 0.45, flood: 0.2, marsh: null, runoff: 0, agLoad: 0, nNat: 0.05, diversion: 0, invasive: 0.55,
      dams: [
        { id: 'copco1', name: 'Copco No. 1 Dam', pass: 0, removable: true, reservoir: true, traps: true, cost: 110, sediment: 0.8 },
        { id: 'copco2', name: 'Copco No. 2 Dam', pass: 0, removable: true, low: true, reservoir: false, traps: false, cost: 40, sediment: 0.05 }
      ],
      species: ['redband', 'chinook', 'coho', 'steelhead', 'lamprey'],
      blurb: 'Two dams, neither with a fish ladder. The reservoir behind Copco No. 1 has been collecting mud since 1918.',
      path: [[726, 240], [700, 252], [672, 258]], label: [716, 228, 'end']
    },
    {
      id: 'irongate', name: 'Iron Gate reach', type: 'main', down: 'ig_shasta', q: 1.5, tNat: 20, w: 1,
      riparian: 0.45, flood: 0.2, marsh: null, runoff: 0, agLoad: 0, nNat: 0.05, diversion: 0, invasive: 0.55,
      dams: [{ id: 'irongate', name: 'Iron Gate Dam', pass: 0, removable: true, reservoir: true, traps: true, cost: 150, sediment: 0.7 }],
      species: ['redband', 'chinook', 'coho', 'steelhead', 'lamprey'],
      blurb: 'The lowest dam, and the end of the road for every salmon since 1962. Its warm reservoir grows toxic blue-green algae.',
      path: [[672, 258], [646, 264], [622, 272]], label: [640, 302]
    },
    {
      id: 'ig_shasta', name: 'Below Iron Gate', type: 'main', down: 'middle', q: 0.5, tNat: 20, w: 1,
      riparian: 0.5, flood: 0.3, marsh: null, runoff: 0.2, agLoad: 0.1, nNat: 0.06, diversion: 0, invasive: 0.2,
      dams: [], species: ALL,
      blurb: 'The first free-flowing miles. Whatever the reservoirs release, this reach receives: warm water, algae, and no new gravel.',
      path: [[622, 272], [590, 286], [560, 300]], label: [600, 268, 'end']
    },
    {
      id: 'shasta', name: 'Shasta River', type: 'trib', down: 'middle', q: 3, tNat: 15, w: 1,
      riparian: 0.25, flood: 0.2, marsh: null, runoff: 0.9, agLoad: 0.45, nNat: 0.15, diversion: 0.6, invasive: 0.25,
      dams: [], species: ALL,
      blurb: 'Fed by cold springs off Mount Shasta and once the most productive salmon stream in the basin. Now diverted, unshaded and too warm.',
      path: [[618, 430], [600, 380], [576, 336], [560, 300]], label: [640, 392]
    },
    {
      id: 'scott', name: 'Scott River', type: 'trib', down: 'middle', q: 7, tNat: 17, w: 1,
      riparian: 0.35, flood: 0.2, marsh: null, runoff: 0.6, agLoad: 0.25, nNat: 0.08, diversion: 0.55, invasive: 0.15,
      dams: [], species: ALL,
      blurb: 'A farmed valley with a leveed, mined channel. In dry summers stretches of it stop flowing.',
      path: [[492, 440], [480, 390], [472, 340], [468, 302]], label: [512, 420]
    },
    {
      id: 'middle', name: 'Middle Klamath', type: 'main', down: 'lower', q: 45, tNat: 20, w: 1.5,
      riparian: 0.7, flood: 0.5, marsh: null, runoff: 0.1, agLoad: 0.05, nNat: 0.06, diversion: 0, invasive: 0.1,
      dams: [], species: ALL,
      blurb: 'A long forested canyon. Cold side creeks dilute what comes from upstream and give salmon places to wait out the heat.',
      path: [[560, 300], [468, 302], [400, 280], [330, 272], [278, 320], [246, 418], [192, 470]], label: [352, 248]
    },
    {
      id: 'salmon', name: 'Salmon River', type: 'trib', down: 'middle', q: 18, tNat: 18, w: 1,
      riparian: 0.8, flood: 0.6, marsh: null, runoff: 0, agLoad: 0, nNat: 0.04, diversion: 0, invasive: 0.05,
      dams: [], species: ALL,
      blurb: 'Mostly wilderness and undammed. The healthiest water in the basin, and a stronghold for spring Chinook.',
      path: [[372, 478], [320, 452], [246, 418]], label: [360, 506]
    },
    {
      id: 'trinity', name: 'Trinity River', type: 'trib', down: 'lower', q: 50, tNat: 17, w: 1,
      riparian: 0.55, flood: 0.35, marsh: null, runoff: 0.15, agLoad: 0.05, nNat: 0.05, diversion: 0.5, invasive: 0.2,
      dams: [
        { id: 'lewiston', name: 'Lewiston Dam', pass: 0, upper: true, impair: 0.05, exports: true, removable: true, low: true, stands: true, reservoir: false, traps: false, cost: 70, sediment: 0.1 },
        { id: 'trinity', name: 'Trinity Dam', pass: 0, upper: true, impair: 0.07, flood: true, removable: true, stands: true, reservoir: false, traps: false, cost: 400, sediment: 6 }
      ], species: ALL,
      blurb: 'The largest tributary. Trinity and Lewiston dams cut off its upper reaches, and a tunnel at Lewiston sends much of its water to the Sacramento valley.',
      path: [[340, 668], [300, 610], [252, 548], [192, 470]], label: [352, 628]
    },
    {
      id: 'lower', name: 'Lower Klamath and estuary', type: 'main', down: null, q: 25, tNat: 19, w: 1.5,
      riparian: 0.65, flood: 0.45, marsh: null, runoff: 0.1, agLoad: 0.05, nNat: 0.05, diversion: 0, invasive: 0.1,
      dams: [], species: ALL,
      blurb: 'The doorway. Every salmon in the basin passes through here twice, so warm low water here hurts runs everywhere upstream.',
      path: [[192, 470], [150, 420], [110, 370], [70, 328]], label: [86, 492]
    }
  ];

  return {
    id: 'klamath',
    name: 'Klamath River',
    startYear: 2000,
    startSeason: 2, // the game opens in summer, when the river's troubles show
    years: 40,
    startBudget: 160,
    annualBudget: 55,
    monitoringBudget: 4,
    targets: { form: 78, water: 88, life: 60 },
    warmingPerYear: 0.02,
    nodes: nodes,
    /* Map furniture (viewBox 0 0 1000 700). */
    map: {
      coast: [[60, 0], [48, 120], [66, 250], [62, 330], [80, 430], [70, 560], [96, 700]],
      stateLine: 212,
      places: [
        { name: 'Pacific Ocean', x: 34, y: 406, cls: 'sea', rotate: -90 },
        { name: 'OREGON', x: 150, y: 198, cls: 'state' },
        { name: 'CALIFORNIA', x: 150, y: 236, cls: 'state' }
      ]
    },
    /* PRD FR-30: every value is illustrative unless overridden here, keyed
       'nodeId.field'. RiverSignal values will be recorded in this table. */
    provenance: {
      _default: { status: 'illustrative', source: 'Set by hand so that directions and rough sizes match published descriptions of the Klamath.' }
    }
  };
});
