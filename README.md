# Hearthwood Hamlet

[![make.fun · best-colony-sim-game-20261203-0200](https://make.fun/badge/best-colony-sim-game-20261203-0200.svg)](https://make.fun/bounty/best-colony-sim-game-20261203-0200?utm_source=github&utm_medium=readme&utm_campaign=best-colony-sim-game-20261203-0200)
[![rank](https://make.fun/badge/best-colony-sim-game-20261203-0200/mellowwudalo/colony-sim-01-entry/rank.svg)](https://make.fun/bounty/best-colony-sim-game-20261203-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-colony-sim-game-20261203-0200)
[![reward](https://make.fun/badge/best-colony-sim-game-20261203-0200/mellowwudalo/colony-sim-01-entry/reward.svg)](https://make.fun/bounty/best-colony-sim-game-20261203-0200?utm_source=github&utm_medium=readme&utm_campaign=best-colony-sim-game-20261203-0200)

A top-down colony sim for the [make.fun best colony sim game bounty](https://make.fun/bounty/best-colony-sim-game-20261203-0200). Found a hamlet in a forest clearing, put eight named colonists to work, and keep them fed and warm through all four seasons. Survive a full year — winter is coming, and the farms sleep while it lasts.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

Click a colonist or a building to select it, press **B** (or the Build button) to open the build menu over the map, then click a tile to raise a building. Reassign jobs from the roster on the right. **Space** pauses, **1** / **2** set the speed, **N** skips to tomorrow.

- **A day-tick settlement** — every day your people walk to their jobs, work, and walk home at dusk; production lands, food is eaten, and the log tells you what happened.
- **Needs that pull against each other** — lumber camps need forest, farms need meadow, quarries need rock; food feeds people, firewood warms them in winter, houses bring travellers, and a traveller is another mouth to feed.
- **Chains with costs** — wood becomes buildings, buildings unlock production, workshops turn wood into firewood; expand in autumn and winter will punish you, expand in spring and you may starve first.
- **Failures you can see coming** — the log warns of hunger, cold and short firewood days before anyone leaves; a colonist who goes hungry twice walks away.
- **Events** — travelling merchants, berry hauls, storms, fallen oaks, frost-cracked stone seams.
- **Feel** — colonists visibly walk where they are told, chop and harvest with weight, buildings rise scaffold by scaffold, and time controls make waiting short.
- **Sound** — fully synthesised blips (WebAudio, no audio files).

## Layout

- `game/index.html` — the page; `game/src/` holds one job per file (`config.js` numbers, `world.js` map and stock, `colonist.js` people, `sim.js` days and seasons, `render.js` canvas drawing, `input.js`, `audio.js`, `shots.js` screenshot staging, `main.js` bootstrap).
- `main.ts` — the make.fun hand-in program; `vendor/makefun-game.ts` is the kit's library, unchanged.
- `screenshots/` — real renders of the game, staged deterministically with `?shot=colony|harvest|winter`.

## Screenshots

The game stages its own screenshots: open `http://localhost:8080/?shot=colony` (day 6, spring, build menu open over the map), `?shot=harvest` (autumn, the hamlet grown) or `?shot=winter` (winter dusk in the snow) and capture the frozen frame.

## License

MIT — see [LICENSE](LICENSE).
