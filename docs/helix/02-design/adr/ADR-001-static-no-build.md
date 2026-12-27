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

- Plain HTML, CSS and JavaScript. No framework, no bundler, no dependencies.
- Three scripts loaded in order: `js/engine.js` (rules; no DOM), `js/klamath.js`
  (the river as data), `js/ui.js` (drawing and input). The first two also load
  in Node, where `npm test` runs the acceptance tests against them.
- Map and cutaway are SVG generated from state.
- A game is one JSON object, saved to browser local storage after every action
  and every advance.
- `tools/bundle.js` writes the whole game as one HTML file for sending around;
  the hosted site does not need it.

## Consequences

- Nothing to install to work on or host the game.
- Adding a river means adding a data file like `klamath.js` and a way to choose
  it; the engine does not change.
- No offline cache yet: the app is installable from its manifest but needs the
  network to load.
