# The Clockwork Lighthouse

[![make.fun · best-point-and-click-game-20261206-2000](https://make.fun/badge/best-point-and-click-game-20261206-2000.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)
[![rank](https://make.fun/badge/best-point-and-click-game-20261206-2000/wisnugeraha/point-and-click-game-entry/rank.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)
[![reward](https://make.fun/badge/best-point-and-click-game-20261206-2000/wisnugeraha/point-and-click-game-entry/reward.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)

An original point-and-click adventure game, built for the
[make.fun "Make the best point and click game" bounty](https://make.fun/bounty/best-point-and-click-game-20261206-2000).

Wren, the new lighthouse keeper, arrives at dusk to find the great lamp dark and three
ships waiting offshore. Find the key, the oil and the matches — and light the lamp before
the storm makes landfall.

## Play

Open `game/index.html` in a desktop browser (or serve the folder with any static server:
`node serve.ts`, then http://localhost:8080). No network, no libraries, no build step —
just static files and synthesized WebAudio sound.

- **Click a hotspot** to examine it, pick something up, or walk somewhere. Hotspots glow
  when you hover them.
- **Click an inventory item** to hold it, then **click a hotspot** to use it there.
- **Three scenes**: the Cliff Path, the Keeper's Cottage, and the Lamp Room.
- **The puzzle chain**: lift the doormat (Brass Key) · open the desk drawer (Matches) ·
  take the Oil Can from the shelf · unlock the lighthouse door · fill the lamp · strike
  a match.
- **Win** by lighting the lamp. **Lose** if the dusk timer (4 minutes) runs out first.
  Your score is your finds plus the dusk you have left when the lamp is lit.
- **Keys**: `P` / `Esc` pause, `M` mute, `Space` / `Enter` start and restart.

## Layout

- `game/` — the playable game (static files): `index.html` + `src/` (config, world/state,
  input, render, audio, shots autopilot, main loop)
- `screenshots/` — real renders of the game's own code (start, play, detail, end)
- `main.ts` — the Node 22 hand-in program: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` with the vendored `vendor/makefun-game.ts`
- `test/playtest.mjs` — the autopilot playtest (`node test/playtest.mjs`): it clicks the
  full win path, the wrong-use hints, and the lose path in plain Node
- `tools/shots.mjs` — takes the screenshots with headless Chromium (`node tools/shots.mjs`)
- `serve.ts` — a tiny static server for local play

## Screenshots

The four shots stage the real world with `?shot=start|play|detail|end&seed=1`, so each
frame is what the game really looks like at that moment — the cliff at dusk, the cottage
mid-puzzle, the lamp room with the lamp filled, and the lamp lit with the beam turning.

## License

MIT — see `LICENSE`.
