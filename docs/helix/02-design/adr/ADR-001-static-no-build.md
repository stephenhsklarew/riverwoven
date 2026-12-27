---
ddx:
  id: ADR-001
  authoring:
    home: repo
---

# ADR-001: Static web app, no build step, engine separate from screen

## Status

Accepted, 2026-12-27.

## Context

simRiver must run on phones and laptops, be hosted on GitHub Pages, need no
server, and have a simulation that can be tested without a browser (PRD
Technical Context and Success Criteria).

## Decision

- Plain HTML, CSS and JavaScript. No framework, no bundler, nothing to
  install. One library is vendored in the repository: three.js r149
  (`js/vendor/three.min.js`, MIT), added when the owner asked for a river view
  that can be spun and seen from above.
- `js/monitor.js` (what the player has measured; no DOM, tested in Node) and
  `js/field.js` (fieldwork scenes on a 2D canvas) sit beside the scripts below.
- Four scripts loaded in order: `js/engine.js` (rules; no DOM), `js/klamath.js`
  (the river as data), `js/scene3d.js` (the 3D river view; knows nothing about the rules) with
  `js/scene.js` (a flat side view on a 2D canvas) used where WebGL is not
  available, `js/ui.js` (map, panels, clock and input). The first two also load
  in Node, where `npm test` runs the acceptance tests against them.
- The map is SVG, built once and updated in place, animated with CSS and SVG
  motion. The river view is redrawn every frame from a plain view
  object the screen code derives from state; it eases towards new values, so
  a change in the simulation plays out visibly. The clock is a timer that
  calls the engine's `step`.
- A game is one JSON object, saved to browser local storage after every action
  and every season.
- `tools/bundle.js` writes the whole game as one HTML file for sending around;
  the hosted site does not need it.

## Consequences

- Nothing to install to work on or host the game.
- Adding a river means adding a data file like `klamath.js` and a way to choose
  it; the engine does not change.
- No offline cache yet: the app is installable from its manifest but needs the
  network to load.
