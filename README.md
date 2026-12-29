# RiverWoven

A river restoration sim. It is the summer of 2000 on the Klamath: four dams
block the river and the lake turns green every year. You have 40 years and a
budget to bring back its natural form, its water quality and its native
community.

## Play

Play [RiverWoven on GitHub Pages](https://stephenhsklarew.github.io/riverwoven/),
or serve `index.html` locally with `python3 -m http.server`. There is nothing to build.

`npm run bundle` writes `dist/simriver.html`, the whole game in one file.

## Test

`npm test` runs the simulation's acceptance tests. Needs Node 20 or later and
nothing else.

## Layout

- `js/engine.js`: the rules. River-independent, no screen code.
- `js/klamath.js`: the Klamath as data: reaches, dams, starting values.
- `js/monitor.js`: monitoring programs, readings and estimated scores.
- `js/learn.js`: the restoration guide, one lesson per action.
- `js/best.js`: finds the best plan for a finished game.
- `js/field.js`: the animated fieldwork scenes.
- `js/scene3d.js`: the 3D river view (three.js, vendored in `js/vendor/`).
  `js/scene.js` is the flat fallback where WebGL is missing.
- `js/ui.js`, `style.css`, `index.html`: the rest of the screen: map, tools,
  clock, panels.
- `tests/`: acceptance tests.
- `docs/helix/`: requirements and design, in the
  [HELIX](https://github.com/DocumentDrivenDX/helix) layout. Start with
  `01-frame/prd.md`; the model's rules are in
  `01-frame/features/FEAT-001-river-model.md`.

All numbers in the model are illustrative.

## Making a release

Change `version` in `package.json` and write what is new in
`docs/releases/v<version>.md`. When that is merged to `main`, GitHub runs the
tests, builds the offline file, and publishes the release by itself
(`.github/workflows/release.yml`). Merges that keep the same version publish
nothing.
