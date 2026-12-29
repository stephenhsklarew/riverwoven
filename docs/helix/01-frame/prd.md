---
ddx:
  id: prd
  authoring:
    home: repo
kind: product
---

# Product Requirements Document

Status: draft 2, 2026-12-27. Scope is v1, "playable core loop", which is now
built. Decisions the owner has made are listed in the Decision Log at the end.
"As built" below records where the build settled something this document left
open; those remain proposals until the owner confirms them.

## Summary

simRiver is a sandbox simulation game, played in a web browser on a phone or a
laptop, in which the player restores a river. The first river is the Klamath,
starting in the year 2000 with its dams in place.

The player sees a map of the whole basin, picks a reach or tributary, and sees
a side-view cutaway of it with its water, banks, plants and fish. They spend a
budget on restoration actions in four groups (dams and flow, land and habitat,
pollution sources, species), advance time by season, and watch a river health
score respond over 40 game years. The score has three parts, taken from the
owner's goal: natural form, water quality, and native community. The game is
won by bringing all three to target.

v1 is ecology only: no stakeholders or politics beyond a budget. The model is
plausible and directional, with real place and species names and illustrative
numbers, and is shaped so measured values from RiverSignal (the owner's river
data application) can replace the illustrative ones later. It is a static web
app with no server; progress is saved in the browser.

## Problem and Goals

### Problem

River restoration is hard to understand from reading. Causes are many and
interact, effects arrive years later, and they show up far from their source:
phosphorus leaving farmland above Upper Klamath Lake becomes a toxic algae
bloom in a reservoir 60 miles downstream and warm, low-oxygen water for salmon
further down still. Articles and documentaries describe this; none let the
reader change one thing and see what follows.

### Goals

1. A player who finishes a game can explain the main cause-and-effect chains
   of the Klamath's decline and recovery.
2. The sim is fun enough as a sandbox that players finish a game and start
   another.
3. The engine is river-independent, so a second river is data and art, not a
   rewrite.

### Success Metrics

All targets are hypotheses.

| Metric | Target | Measurement Method |
|--------|--------|--------------------|
| Game completion (reach final year) | 30% of games started | Anonymous event counts (see Open Questions) |
| Second game started | 25% of finishers | Same |
| Median session length | 10 to 20 minutes | Same |
| Understanding | 4 of 5 test players name an upstream cause of a downstream problem | Owner asks 5 people after they play |

### Non-Goals

- Stakeholders, politics, negotiation, permits. The real Klamath story is
  largely one of tribes, irrigators, a utility and agencies; v1 leaves that
  layer out by the owner's decision and models ecology and a budget only.
- Beating or replaying real history as a scoring mode.
- Accounts, cloud saves, leaderboards, multiplayer.
- A second river.
- Numbers accurate enough to plan real restoration. v1 values are
  illustrative and the game says so.
- Live RiverSignal data in v1. v1 is designed for it; wiring comes after.
- Classroom features (lesson plans, teacher mode).

Deferred items tracked in `docs/helix/parking-lot.md`.

## Users and Scope

### Primary Persona: Dana, the river person

**Role**: Adult who fishes, paddles or hikes; follows river news; not a scientist.
**Goals**: Understand what dam removal and restoration actually do. Enjoy a
well-made sim for 15 minutes at a time.
**Pain Points**: Has read that the Klamath dams came out and that "salmon are
back" but could not say why the dams hurt the river or what else needs fixing.

### Secondary Persona: Sam, the sim player

**Role**: Adult who likes city-builders and management sims; little river knowledge.
**Goals**: A system with real trade-offs to optimise. A score to beat.
**Pain Points**: Educational games are usually thin as games.

### User Needs

| Need | Importance | Evidence | Confidence | Status |
|------|------------|----------|------------|--------|
| "Show me what my action did, and why" | high | none | medium | assumed |
| "Let me try things without reading a manual first" | high | none | medium | assumed |
| "Use the real river and real species" | high | owner's direction | high | assumed |
| "Let me stop and come back later" | medium | none | medium | assumed |
| "Tell me how close this is to the real thing" | medium | owner's RiverSignal direction | medium | assumed |

## Requirements

### Must Have (P0)

1. The whole Klamath basin on a map, divided into reaches and tributaries,
   each with its own state.
2. A side-view cutaway of the selected reach that changes visibly as its state
   changes.
3. A simulation that advances by season from 2000 for 40 years, in which
   water moves downstream and carries temperature, nutrients, sediment and
   fish passage effects with it.
4. A river health score with three parts: natural form, water quality, native
   community; per reach and for the basin.
5. A budget, and at least one working action from each of the four lever
   groups, two where listed below.
6. Feedback that explains what changed and why after the player acts.
7. A win state at target scores and an end-of-game summary.
8. Works on phone and desktop browsers; saves progress in the browser.

### Should Have (P1)

1. Random yearly conditions (wet year, drought, heat wave) that stress the
   river and reward resilience.
2. A before/after comparison of any reach against its year-2000 state.
3. A short first-game guide that points at the map, the cutaway, the gauges
   and the first action.
4. A species list per reach showing which native species are present, absent
   or recovering.
5. A "how real is this" page naming what is illustrative and what is measured.

### Nice to Have (P2)

1. Achievements (for example "first salmon above Iron Gate").
2. A chart of every score over the game's history.
3. Sound.
4. Sharing a result as an image.

## Functional Requirements

### Subsystem: Basin map

- **FR-1** — The map shows the Klamath basin from the headwaters above Upper
  Klamath Lake to the Pacific, as a connected network of reaches and
  tributaries. Proposed v1 network, 16 nodes: Williamson River, Sprague River,
  Wood River and lake-fringe wetlands, Upper Klamath Lake, Link River to Keno,
  Lost River and the Klamath Project, J.C. Boyle reach, Copco reach (Copco 1
  and 2), Iron Gate reach, Iron Gate to Shasta, Shasta River, Scott River,
  Middle Klamath, Salmon River, Trinity River, Lower Klamath and estuary.
- **FR-2** — Each node is coloured by its health so the state of the basin can
  be read at a glance, and dams and other barriers are marked.
- **FR-3** — Selecting a node shows it in the river view, with its gauges and
  species. The map itself moves: water flows along each reach, released mud
  travels downstream, and sea-run fish are seen in the reaches they have
  reached.

### Subsystem: River view

The river view is the largest thing on the screen.

- **FR-4** — The river view shows the selected reach as a block of valley in
  three dimensions, cut through at each end so the cross-section can be read: water
  surface and depth, bed, banks and floodplain, vegetation, and the animals
  present. It is animated continuously, whether or not the clock is running:
  fish swim, birds fly and hunt, insects hover, water and plants move, and
  the scene follows the seasons.
- **FR-5** — The river view reflects the reach's state: water colour for algae
  and sediment, a reservoir versus a flowing channel, bare versus vegetated
  banks, which species appear and in what numbers. Changes play out in front of the
  player: a reservoir drains, trees grow in, fish arrive or die.
- **FR-5a** — The player can spin the river view by dragging it, and jump to
  set views from the side, at an angle and from directly above.
- **FR-5b** — When a dam is removed the view goes to that reach and the
  demolition is shown: charges, blast, flying concrete, smoke, and the
  reservoir pouring out.
- **FR-6** — Gauges beside the river view show at least water temperature,
  dissolved oxygen, nutrients/algae, turbidity and flow, each with a
  good/poor indication.

### Subsystem: Simulation

- **FR-7** — Time starts in 2000 and runs by itself, one season per step, for
  40 years. The player can pause at any moment and choose between three
  speeds; actions can be taken while paused or running.
- **FR-8** — A node's water condition depends on what flows in from upstream,
  so an upstream change reaches downstream nodes in later steps.
- **FR-9** — Barriers block fish passage: species that migrate from the ocean
  are absent above an impassable dam and can recolonise after it is passable.
- **FR-10** — Responses have realistic delays: planted banks take years to
  shade water; a removed dam releases sediment that harms downstream reaches
  for a period before they improve; fish populations rebuild over generations.
- **FR-11** — The model is plausible and directional: the direction and rough
  size of each response match the understood behaviour of the real river,
  with illustrative numbers.
- **FR-12** — The same starting state and the same choices give the same
  result, apart from yearly conditions, which follow a seed.

### Subsystem: River health score

- **FR-13** — Every node has three scores from 0 to 100. Natural form: free
  flow and connectivity, a natural flow pattern, sediment movement, connected
  floodplain. Water quality: temperature, dissolved oxygen, nutrients and
  algae, turbidity. Native community: native plants, aquatic insects, fish and
  other wildlife present relative to what the reach naturally holds, with
  non-native species counting against it.
- **FR-14** — The basin has the same three scores and an overall score,
  combined from the nodes.
- **FR-15** — The player can see what is holding a score down in any node.

### Subsystem: Restoration actions

- **FR-16** — The player has a budget that refills each year and every action
  has a cost. An action that cannot be afforded cannot be taken.
- **FR-17** — Dams and flow: remove a dam (J.C. Boyle, Copco 1, Copco 2, Iron
  Gate), with a choice of drawdown timing that changes the sediment harm; set
  how much water stays in the river versus being diverted for irrigation.
- **FR-18** — Land and habitat: replant riparian vegetation, including former
  reservoir beds; reconnect floodplain or wetland.
- **FR-19** — Pollution sources: restore lake-fringe marsh to cut the
  phosphorus leaving the upper basin; reduce farm runoff into a node.
- **FR-20** — Species: choose how salmon return above a removed dam (natural
  recolonisation or hatchery support, with different speed and effect on the
  native community score); control non-native species in a node.
- **FR-21** — Actions are tools: the player picks a tool, the reaches where it
  can be used light up, the player picks one, and a clearly labelled Apply
  button uses the tool on it. Actions take effect over time and remain visible on the map and
  in the river view.

### Subsystem: Monitoring

Rules in [FEAT-002](features/FEAT-002-monitoring.md).

- **FR-31** — Conditions that cannot be seen from the bank are unknown until
  the player pays to measure them.
- **FR-32** — The player can start monitoring programs at a reach: flow,
  temperature, water chemistry, macroinvertebrates, eDNA and fish surveys.
  Programs repeat by themselves until stopped.
- **FR-33** — Monitoring has its own yearly budget, separate from projects, and
  it does not carry over.
- **FR-34** — Where the work allows, citizen scientists can do it more cheaply,
  with more people and less accuracy.
- **FR-35** — The player sees the work happen: people on the river, the sample
  sorted, named and counted, and the result worked out from it.
- **FR-36** — Scores are shown as ranges that narrow with monitoring and widen
  as readings age.
- **FR-37** — The yearly report covers only what was seen or measured, and names
  a cause only where the evidence supports it.
- **FR-38** — A restoration tool that cannot be used on the selected reach is
  crossed out and cannot be pressed; pointing at it (or tapping it) says why.

### Subsystem: Feedback and learning

- **FR-22** — At the end of each year, the game reports the most significant
  changes and gives a one- or two-sentence plain-language reason for each.
- **FR-23** — Every gauge, score, species and action has a short explanation
  available on demand.
- **FR-24** — Notable events (an algae bloom, a fish kill in a hot low-water
  year, first salmon above a former dam) are announced when they happen, over the river view, without stopping the
  clock.
- **FR-25** — The game states that its numbers are illustrative.

### Subsystem: Game flow

- **FR-26** — The player wins when the basin's three scores all reach their
  targets before the final year; otherwise the game ends at the final year.
- **FR-27** — The end of a game shows final scores against the start, and
  what the player's actions contributed.
- **FR-28** — Progress saves automatically in the browser and resumes on
  return. The player can start a new game.
- **FR-42** — Every restoration action has a lesson
  ([FEAT-004](features/FEAT-004-restoration-guide.md)): what it is, a before and
  after picture, why it works, what it helps, how long it takes, its trade-off,
  where it works best, how to measure it, and what happened on the real
  Klamath. A summary shows when the tool is picked; the full guide opens from
  the toolbar or the menu, for any action, whether or not it can be used here.
- **FR-39** — When the game ends, a full-screen splash shows the player's results
  and offers a new game.
- **FR-40** — The splash shows the best result found for that same game, with the
  same weather and money ([FEAT-003](features/FEAT-003-game-over.md)).
- **FR-41** — The best result comes with its action plan: what was done, where
  and in which year.
- **FR-43** — The game follows the usability and access rules in
  [FEAT-005](features/FEAT-005-usability-and-access.md).
- **FR-44** — The game has steady river sound, fieldwork sounds and a volume
  control ([FEAT-006](features/FEAT-006-sound.md)).
- **FR-45** — A how-to-play film can be watched from the welcome, play and
  game-over screens ([FEAT-007](features/FEAT-007-how-to-play-film.md)).
- **FR-46** — Every dam that comes out has an explosion the player can see
  ([FEAT-008](features/FEAT-008-dam-explosions.md)).
- **FR-47** — The player can destroy the dam that holds up Upper Klamath Lake
  and see the harm it does ([FEAT-009](features/FEAT-009-destroying-the-lake-dam.md)).
- **FR-48** — Every dam in the game can be removed, each with its own result
  ([FEAT-010](features/FEAT-010-every-dam.md)).

### Subsystem: Data model and RiverSignal readiness

- **FR-29** — The river (nodes, connections, barriers, starting values,
  species, action costs and effects) is defined as data separate from the
  engine, so another river can be added without changing the engine.
- **FR-30** — Every starting value and response rate records whether it is
  illustrative or measured, and its source, so RiverSignal values can replace
  illustrative ones one at a time.

## Acceptance Test Sketches

| Requirement | Scenario | Input | Expected Output |
|-------------|----------|-------|-----------------|
| P0-1, FR-1 | Open a new game | None | Map shows all 16 nodes connected in the right order; all eight dams marked |
| P0-2, FR-5 | Remove Iron Gate, run 10 years | Select Iron Gate reach before and after | River view changes from reservoir to flowing channel with vegetated banks |
| P0-3, FR-8 | Restore marsh at Upper Klamath Lake only, run 10 years | Compare with a game where nothing is done | Nutrient and algae gauges are better in every mainstem node below the lake; tributary nodes unchanged |
| FR-9 | Do nothing for 40 years | None | No ocean-migrating salmon in any node above Iron Gate |
| FR-9, FR-20 | Remove Iron Gate only | Run 10 years | Salmon appear in the Iron Gate reach and no further than the next dam upstream |
| FR-10 | Remove a dam | Run 1 year, then 10 | Downstream turbidity is worse and scores lower in year 1 than before removal, and better than before removal by year 10 |
| P0-4, FR-15 | Open Upper Klamath Lake in 2000 | None | Water quality is the lowest of its three scores and nutrients/algae is named as the cause |
| P0-5, FR-16 | Try to remove two dams in the first year | Starting budget | Second removal is refused for lack of budget |
| P0-6, FR-22 | Advance one year after any action | None | A report lists at least one change with a reason |
| P0-7, FR-26 | Play a known winning sequence | Scripted choices | Win is declared; summary shows start and final scores |
| FR-26 | Do nothing for 40 years | None | Game ends without a win; scores are no better than at the start |
| FR-12 | Play the same scripted choices twice with the same seed | Fixed seed | Identical scores every year |
| P0-8, FR-28 | Close the browser mid-game and reopen | None | Game resumes at the same year with the same state |
| P0-8 | Open on a phone-width screen (390 px) and a laptop | None | Map, cutaway, gauges and actions are all reachable and readable on both |

## Technical Context

Current intent, to be confirmed by ADRs in the Design activity.

- **Language/Runtime**: HTML, CSS and JavaScript in the browser. No server.
- **Key Libraries**: None required. Map and cutaway drawn with SVG or Canvas.
- **Data/Storage**: River definition as data files shipped with the app;
  saved games in browser local storage.
- **APIs**: None in v1. RiverSignal later.
- **Platform Targets**: Current Safari, Chrome, Firefox and Edge on phone and
  desktop; installable; hosted on GitHub Pages, as Oregon Fly Fishing is.

## Constraints, Assumptions, Dependencies

### Constraints

- **Technical**: Static hosting only. Must be usable at phone width with touch.
- **Business**: One owner, no budget stated; built by an AI agent with the
  owner reviewing.
- **Legal/Compliance**: No personal data collected. Any map or art must be
  original or licensed for use.

### Assumptions

- A 16-node network is enough to show basin-scale cause and effect and small
  enough to read on a phone.
- A seasonal step over 40 years (160 steps) gives a game of 10 to 20 minutes
  when the player can run several seasons at once.
- A directional model with invented numbers can still teach correctly, if the
  directions and delays are right.

### Dependencies

- A home for the code: `stephenhsklarew/simriver`.
- RiverSignal's data and how it is exposed, for the step after v1.
- Public Klamath science (dam removal studies, water quality and fish
  reports) to set directions and rough sizes of responses.

## Risks

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Whole-basin scope makes v1 too large | Med | High | Fix the network at 16 nodes and one cutaway template per node type (lake, reservoir, mainstem, tributary, estuary), not 16 bespoke illustrations |
| The model teaches something false | Med | High | Write down each cause-and-effect rule with its real-world basis in a feature spec before coding; acceptance tests check directions; "how real is this" page |
| One strategy always wins, so there is nothing to explore | Med | Med | Budget pressure, yearly conditions, and delays; scripted playthroughs in tests to check several strategies score differently |
| Cutaway art takes longer than the sim | High | Med | Draw the cutaway from state with simple layered shapes first; richer art is a later pass |
| Leaving people out misrepresents the Klamath, where tribes led the restoration | Med | Med | Open question on acknowledging this in explanatory text without modelling politics |
| RiverSignal's data does not fit the model's variables | Med | Med | FR-30 keeps values swappable one at a time; review RiverSignal's fields before the feature spec for the data model is final |

## Open Questions

- [ ] What does RiverSignal hold for the Klamath, and how is it read (API,
  export, fields, time span)? — blocks the data model feature spec, ask owner
- [ ] Is the 16-node network right? In particular: is the Lost River and
  Klamath Project one node, and is the Trinity one node with its own dams
  left as fixed background? — blocks FR-1, ask owner
- [ ] Which species does v1 track? Proposed: Chinook salmon, coho salmon,
  steelhead, Pacific lamprey, Lost River and shortnose suckers (C'waam and
  Koptu), redband trout, plus riparian plants, aquatic insects, and a few
  visible animals (beaver, otter, osprey); blue-green algae and one
  non-native fish as the villains. — blocks FR-13 and the cutaway, ask owner
- [ ] Should explanatory text acknowledge the Klamath tribes and their role,
  even though v1 models no stakeholders? — blocks FR-23 text, ask owner
- [ ] Is anonymous play counting (via PostHog, which Oregon Fly Fishing's
  environment already reaches) wanted, or no analytics? — blocks Success
  Metrics measurement, ask owner
- [ ] Should a game have difficulty levels (budget size), or one setting?
  — blocks FR-16 tuning, ask owner
- [ ] Is "simRiver" the public name? — blocks title and address, ask owner

## Success Criteria

v1 is delivered when:

- Every scenario in Acceptance Test Sketches passes, the simulation ones as
  automated tests run against the engine without a browser.
- A scripted do-nothing game and at least two different scripted winning
  games run to the final year with the expected outcomes.
- The game has been played start to finish on a phone and on a laptop with
  no step that cannot be completed.
- Every cause-and-effect rule in the model is written down with its
  real-world basis.

## As Built (v1)

Settled during the build, on the stated basis that the proposals stand unless
the owner says otherwise.

| Topic | As built |
|-------|----------|
| Network | The 16 nodes proposed in FR-1 |
| Species | Chinook, coho, steelhead, Pacific lamprey, C'waam and Koptu (as one), redband trout; native plants, aquatic insects and wildlife as indexes; non-native species as one pressure |
| Screen (revised after owner feedback: "feel more like SimCity and SimAnt; water view much larger and animated") | Running clock with pause and three speeds; large animated 3D river view that can be spun and seen from above (`js/scene3d.js`, with the flat view `js/scene.js` as a fallback); dam demolitions; toolbar of tools with an Apply button; pop-up news. Replaces step buttons, the small static cutaway and action cards. The rules did not change |
| Monitoring (owner request) | Paid, repeating programs with visible fieldwork; separate budget; professional or volunteer crews; scores as ranges. The river model did not change |
| Clock | Starts in summer 2000, so the bloom is the first thing seen; 160 seasonal steps to summer 2040 |
| Targets | One per pillar, not one number: natural form 78, water quality 88, native community 60 |
| Budget | $160M to start, $55M each winter, unspent money carries over |
| Tribes | Named in "How real is this?" and in the sucker and lamprey notes; not modelled |
| Analytics | None |
| Difficulty | One setting |
| FR-20 hatchery choice | Offered per reach, not per dam |
| P1 items included | Yearly conditions, before/after view, first-game guide, species list, "How real is this?" |
| Not yet verified | Play on a physical phone; the browser checks used emulated phone and laptop sizes |

## Decision Log

Owner's answers, 2026-12-27.

| Topic | Decision |
|-------|----------|
| Audience | Curious adults |
| Play style | Sim sandbox: budget, clock, actions, watch the response |
| River scope | Whole basin: mainstem and major tributaries |
| Home | `stephenhsklarew/simriver` (private) |
| Levers | All four groups: dams and flow, land and habitat, pollution sources, species |
| Stakeholders | Ecology only; no people layer beyond a budget |
| Fidelity | Start plausible and directional, then move to real data from RiverSignal (riversignal.liquidmarble.org), which the owner built and owns |
| Start and goal | Start around 2000, all dams in; 30 to 50 years; win on a river health score for water quality, native biodiversity and salmon returns |
| Main view | Basin map plus side-view cutaway of the selected reach |
| Platform | Static web app, phone and desktop, progress saved in the browser |
| v1 size | Playable core loop: whole basin, clock, health model, one or two actions per lever group |
| RiverSignal in v1 | Design for it, wire it later |
