---
ddx:
  id: FEAT-003
  authoring:
    home: repo
---

# FEAT-003: Game over

Covers PRD FR-39 to FR-41. Code: `js/best.js` (search, no DOM) and the splash
in `js/ui.js`.

- **G1** When time runs out a full-screen splash opens with the player's true
  scores against the targets and the 2000 start, and a button to start a new
  game. It can be closed to look at the river and reopened from the menu.
- **G2** The same game (same seed, so the same wet, dry and drought years, and
  the same project money) is replayed with other plans to find the best result.
  The splash says it is generating the plan while this runs.
- **G3** A plan is an ordered list of actions. Each season it buys down the list
  and saves for the first thing it cannot yet afford. The search starts from
  three standard plans and the player's own order, then makes 500 tries, keeping
  a change only when it raises overall health in the final year. It stops after
  25 seconds on slow devices.
- **G4** The result is the best plan **found**, not a proven optimum, and the
  splash says so. In trials 500 tries came within about half a point of 2,500.
  It is never worse than the player's own result; if nothing beats it, the
  splash says so.
- **G5** The splash shows how far the player got between doing nothing and the
  best plan, both rivers' health year by year, how the work differed, and every
  action of the best plan by year.
- **G6** Monitoring is not part of the comparison: the best plan is judged on
  the river, and assumes nothing about what the player could have known.
