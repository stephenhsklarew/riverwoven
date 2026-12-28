---
ddx:
  id: FEAT-002
  authoring:
    home: repo
---

# FEAT-002: Monitoring

Covers PRD FR-31 to FR-37. The player pays to find out how the river is doing,
and watches the work being done. `js/engine.js` holds what is true;
`js/monitor.js` holds what the player has found out and never changes the
river; `js/field.js` draws the fieldwork. All costs and error sizes are
illustrative.

## What can be seen for free

Dams, reservoirs, mud, algae colour, trees, weeds, floodplain, and beaver,
otter and osprey. Fish, aquatic insects, temperature, oxygen, nutrients and
measured flow are hidden until measured. The river view and map show only fish
that have been found.

## Methods

| Method | Measures | When | Professional | Volunteer |
|--------|----------|------|--------------|-----------|
| Flow gauge | Flow | Every season | $0.3M/yr | no |
| Water temperature | Temperature | Every season | $0.2M/yr | $0.1M/yr |
| Water chemistry | Oxygen, nutrients, algae, clarity | Every season | $0.8M/yr | $0.35M/yr |
| Macroinvertebrates | Aquatic insects | Fall | $0.6M/yr | $0.25M/yr |
| eDNA samples | Which fish and invertebrate groups are present; rough stream health | Fall | $0.5M/yr | $0.25M/yr |
| Fish survey | Species and numbers | Summer | $1.5M/yr | no |

- **M1** A program takes a baseline reading when it starts, then repeats by
  itself until stopped.
- **M2** The monitoring budget is $4M a year, separate from projects. Running
  programs are paid first each winter; what is left is lost at year end.
- **M3** Every reading has error. Volunteers are cheaper, with more people and
  larger error; for eDNA they miss rare fish more often.
- **M4** Macroinvertebrates: 100 animals (60 for volunteers) are drawn from a
  mix that shifts from tolerant to sensitive groups as the true insect score
  rises. Volunteers put about 1 in 7 in the wrong group. The index is worked
  out from the counts by pollution tolerance, not read from the model.
- **M5** eDNA covers native fish, yellow perch and the 11 invertebrate groups.
  Detection chance rises with abundance. It reports presence, never numbers.
  Invertebrates are looked for in 6 replicate bottles (3 for volunteers); how
  many bottles each group turns up in gives a stream health estimate good to
  about 15 points (20 for volunteers), against 10 for a professional hand count.
  It does not replace a recent, more accurate hand count. The model has no false detections (a simplification).
- **M6** Every five years a free basin-wide review gives a rough estimate of
  every hidden part, so an unmonitored basin is vague, not blank.
- **M7** Readings go stale: their error grows each year without a new one.

## Scores and evidence

- **M8** Scores show as a likely range. Winning is judged on the true scores,
  which are revealed when the river is restored or time runs out.
- **M9** The yearly report lists a hidden change only if it was measured both
  before and during that year. Others are counted but not described.
- **M10** Where the player has worked at a reach or upstream, the cause is given
  only if the same thing was measured on an untouched reach. Otherwise the
  report says the cause is unclear.

## Fieldwork scenes

Each method plays in three parts: people on the river, handling the sample, and
analysis. Organisms and fish are sorted, named and counted from the actual
sample behind the result. The clock waits during a full-size scene; it can be
skipped. At normal speed later visits play in a corner without stopping the
clock, and any program's latest visit can be watched again.
