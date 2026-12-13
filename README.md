[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/haofanjiuju/best-fishing-game-20261213-1200/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/haofanjiuju/best-fishing-game-20261213-1200/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

# The Last Light on Stillwater

One lake, one day, sixteen species. A complete fishing game that runs offline
in a desktop browser from its own files — no build step, no dependencies, no
network requests, no image or audio assets. Every fish, ripple, splash and
birdsong is drawn and synthesized in code.

You fish from dawn (05:30) to dusk (20:30) across three spots — Willow Dock,
the Reed Shallows and the Deep Channel — while the light, the weather and the
fish all change around you. Earn **500 coins before dusk** and fill the
logbook; then the lake grades your day.

## How to play

- **Aim** with the mouse. Rising rings mark where fish are feeding.
- **Cast**: hold mouse / Space to charge power, release to cast. Landing in a
  ring is a sweet cast — faster bites, better fish. Farther casts reach
  deeper species.
- **Wait**: watch the shadow circle your bobber. Nibbles dip the float, but
  pressing early spooks the fish.
- **Hook**: when the bobber plunges and the red **!** flashes, press fast.
  Rare fish give you a shorter window.
- **Reel**: hold to reel, release to ease off. Keep line tension in the green.
  The fish telegraphs, then **surges** — never reel against a surge.
  Sustained red tension snaps the line; long slack shakes the hook loose.
- **Spots**: `1` Willow Dock · `2` Reed Shallows · `3` Deep Channel. Species
  follow spot, hour (dawn / morning / midday / afternoon / golden hour /
  dusk) and weather (clear, breeze, drizzle, mist).
- **Shop** (`B`): sell your creel and buy gear that mechanically matters —
  rods that cast farther and forgive tension, line that raises the snap
  point, a bigger creel, honeyed bait, lures that skip small fry, and a dusk
  lantern that draws rare fish at first and last light.
- **Logbook** (`L`): sixteen species with counts and best weights; the ones
  you have not met yet wait as silhouettes.
- `H` help · `M` mute · `P` pause · `Esc` close. Touch works too.

## Features

- 16 original species across 5 rarity tiers, each with its own silhouette,
  colours, markings, habitat, hours, fight strength and market value — from
  the Ember Minnow to Old Mother Stillwater, the lake herself.
- A tension fight you read rather than mash: surge telegraphs, stamina,
  slack and snap failure modes, leaping fish.
- A living lake: layered ridges and pine shore, sun glitter path, wind lanes,
  lily pads, swaying reed banks, dragonflies, dusk fireflies, rain rings,
  mist bands, and a sky that melts from dawn to dusk.
- Synthesized WebAudio: water ambience, cast whoosh, splashes, bite alert,
  reel clicks, surge warning, catch fanfares, birdsong. Mutable.
- Seeded lake via `?seed=N`; deterministic screenshot poses via
  `?shot=cover|reel|catch|shop`.

## Run it

```sh
node serve.ts          # serves game/ at http://localhost:8080
```

Or open `game/index.html` through any static file server.

## Test it

```sh
node test/logic.test.mjs
```

The suite covers the species table, catch odds by spot/hour/gear, the tension
model (mashing snaps, idling slips, a reading bot lands fish, legendaries
stay hard on starter gear), the shop economy, the day cycle, seeded
determinism, and headless bot days proving the 500-coin goal is reachable
but not free — and that better gear earns more.

## Hand it in (make.fun)

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored `vendor/makefun-game.ts`.

## Layout

- `game/index.html` — the page; loads `game/src/main.js` as a module.
- `game/src/logic.js` — pure rules: species, spots, phases, weather, catch
  odds, casting, the tension fight, shop economy, day summary, bot days.
- `game/src/art.js` — all painting: light arc, sky, ridges, water, dock,
  angler, and the parametric fish painter.
- `game/src/hud.js` — top bar, prompts, tension meter, catch card,
  shop + logbook, help, title, day's end.
- `game/src/audio.js` — synthesized sound, no audio files.
- `game/src/main.js` — state machine, input, particles, screenshot poses.
- `test/logic.test.mjs` — the rules test suite.
- `screenshots/` — four real renders of the game (cover, reel, catch, shop).
