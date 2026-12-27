---
ddx:
  id: FEAT-001
  authoring:
    home: repo
---

# FEAT-001: River model

Covers PRD subsystems Simulation, River health score and Restoration actions
(FR-7 to FR-21). This is the written record of every cause-and-effect rule in
`js/engine.js`, with its real-world basis, as the PRD's Success Criteria
require. The numbers that set the size of each effect are in the code and in
`js/klamath.js`; all are illustrative.

## Structure

The river is a tree of 16 nodes. Each season the engine works from the
headwaters down: a node's water is the flow-weighted mix of what its upstream
neighbours release and its own local runoff, then changed by what happens in
the reach. This is the only way one node affects another's water, so effects
travel downstream only (FR-8). Fish are the exception: they travel upstream
from the ocean, and are stopped by dams (FR-9).

Time runs in seasons from summer 2000 for 40 years. Each year is wet, average,
dry or drought, drawn from the game's seed (FR-12), and the climate warms by
0.02 °C a year.

## Water rules

| # | Rule in the model | Real-world basis |
|---|---|---|
| W1 | Flow is local runoff plus inflow, less water diverted, mostly in spring and summer. | Irrigation withdrawals on the Klamath Project, Shasta, Scott and upper tributaries peak in the growing season; much of the Trinity is exported to the Sacramento basin. |
| W2 | Water moves toward a local temperature set by the reach: warmer with bare banks (strongly in small streams, weakly in the wide mainstem), with low flow, and in hot dry years; cooler with connected floodplain. | Shade controls small-stream temperature; shallow water heats faster; floodplain and gravel exchange cool water. |
| W3 | A reservoir warms summer water and shifts the seasons: cooler in spring, about 3 °C warmer in fall. | The thermal lag below Iron Gate, which kept fall water warm when Chinook were spawning, was a central finding of the dam removal studies. |
| W4 | Nutrients come from natural background, farm runoff, and, in Upper Klamath Lake, release from the lake bed each summer. Marsh and floodplain retain a share. | The lake is naturally rich in phosphorus; draining its fringe wetlands and upstream grazing and farming raised the load. Internal loading from sediments drives the summer bloom. |
| W5 | Algae grow where water is still, warm and nutrient-rich (lakes and reservoirs). Flowing reaches grow far less, but receive 60% of the algae arriving from upstream. | Blue-green algae blooms in Upper Klamath Lake, Copco and Iron Gate reservoirs; toxic algae measured for many miles below Iron Gate. |
| W6 | Dissolved oxygen falls with warmth, with algae (most in still water), with nutrients, and with a sediment pulse; part of an upstream deficit is carried down. | Bloom decay strips oxygen in the lake and the Keno reach, which approaches zero in summer; reservoir mud has a high oxygen demand. |
| W7 | Turbidity rises with bare banks and farm runoff, and with a sediment pulse. | Bank erosion and tailwater returns. |
| W8 | Removing a dam releases its stored sediment, 60% of what remains each season. The pulse is diluted by flow and by tributaries as it moves down, and uses up oxygen. So a summer drawdown, at low flow, is far more concentrated than a winter one. | The 2024 drawdowns were timed for winter for these reasons; oxygen fell sharply below Iron Gate for a short period and the river cleared within months. |

## Life rules

| # | Rule in the model | Real-world basis |
|---|---|---|
| L1 | Each native fish has a suitability for a reach from the worst conditions of the past year: temperature above the reach's natural level, low oxygen, sediment, reduced flow, habitat (banks, floodplain or marsh), still water, and non-native predators. | Standard limiting-factor reasoning for salmonids and suckers. |
| L2 | Salmon, steelhead and lamprey need a passable route from the ocean, and their numbers everywhere depend on conditions in the reaches they migrate through. | Anadromy. Iron Gate blocked all passage from 1962; warm low water in the lower river affects every run in the basin. |
| L3 | Populations move toward what the habitat supports slowly when rising (fastest for trout, slowest for suckers) and decline over several years when it falls. | Salmon generations are 3 to 5 years; suckers live for decades and recruit rarely. |
| L4 | In a hot summer with flow below 45% of natural and water being diverted, salmon in a mainstem reach suffer a kill. Returning water to the river prevents it. | The September 2002 fish kill in the lower Klamath, in a dry year with low releases. |
| L5 | Coho depend more on floodplain habitat; suckers depend on marsh. | Juvenile coho overwinter in off-channel habitat; larval C'waam and Koptu rear in lake-fringe marsh. |
| L6 | Hatchery releases speed salmon recovery about 2.5 times and hold the native community score down, fading over 12 years. | Documented fitness costs of hatchery introgression; the choice between hatchery and natural recolonisation was debated for the reopened Klamath. |
| L7 | Non-native species drift toward a level set by still water, warmth and bare ground. Control knocks them back; they return if those conditions remain. A drained reservoir bed is taken by weeds unless planted. | Yellow perch and bass in the reservoirs; star thistle and other weeds on the exposed reservoir beds, which were seeded and planted with natives. |
| L8 | Aquatic insects respond within a year to water quality and flow; wildlife follows streamside cover and fish. | Macroinvertebrates as indicators; beaver need woody riparian plants, otter and osprey need fish. |
| L9 | Planted banks grow in over about 10 years; floodplain and marsh work takes a few years to fill in. | Riparian restoration timelines. |

## Scores (FR-13 to FR-15)

Each node has three scores from 0 to 100; the basin score is their weighted
mean, with the lake, the middle and the lower river weighted 1.5.

- **Natural form**: fish passage 30, free-flowing 20, natural flow 20,
  sediment movement 10, floodplain and marsh 20.
- **Water quality**, on the worst of the past year: temperature 30, oxygen 25,
  nutrients and algae 30, clarity 15.
- **Native community**: native fish 50, native plants 20, aquatic insects 15,
  wildlife 15; less up to 10 for non-native species and 8 for hatchery fish.

The game is won when the basin reaches natural form 78, water quality 88 and
native community 60 (FR-26). The targets differ because the pillars do not
recover at the same pace: life comes back last, and in 40 years it cannot come
back fully.

## Known simplifications

- Keno and Link River dams, and the Trinity's dams, cannot be changed.
- One node per tributary; no cold-water refuges within a reach.
- No ocean conditions, no fish disease (C. shasta), no lake-level management.
- Lake Ewauna, Lower Klamath Lake and Tule Lake are folded into two nodes.
- Budget and costs are loosely scaled to the real removal cost and are not
  estimates.
