# FEAT-007: How-to-play film

A short captioned film of the real game, with the game's own sound. Files: `video/how-to-play.mp4` and its cover `video/how-to-play.webp`.

| ID | Rule |
|---|---|
| FILM-1 | It can be opened from the welcome dialog, from "How to play" in the top bar (and the menu) during play, and from the game-over screen. |
| FILM-2 | It downloads only when someone plays it. In the welcome dialog it waits to be started. |
| FILM-3 | Every step is written on screen, so it works without sound. The same steps are available as text. |
| FILM-4 | Time stops and the game's river goes quiet while it plays. It uses the player's volume and mute. |
| FILM-5 | If it cannot be played, the written steps still can be read. |

## Making it again

Do this when the screens it shows have changed. It needs Node with Playwright, ffmpeg, and Python with Pillow.

1. Put `geist-latin.ttf` and `source-serif-4-latin.ttf` (the fonts in `fonts/`, converted from woff2 with fontTools) in `work/fonts/`.
2. `node tools/howto/film.js work` films every scene in `tools/howto/scenes.js`. Name scenes at the end to film only those.
3. `node tools/howto/film.js work sound` plays the game's sounds at the moments they happened.
4. `python3 tools/howto/cut.py work video/how-to-play.mp4` adds captions and joins it all.
