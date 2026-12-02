[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/LFYYYDSNB/ember-circuit/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/LFYYYDSNB/ember-circuit/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# EMBER CIRCUIT — top-down circuit racing

Three laps of the Ember Loop against three rivals: a long main straight,
a fast right-hander, an S-curve, and the tight Ember Hairpin where the race
is won by braking early and carrying speed out. You are Ember #7 (orange).
Beat Volt, Jade and Magenta — and watch the clock, because your best lap
is saved between visits.

An entry for the [make.fun bounty "Make the best racing game"](https://make.fun/bounty/best-racing-game-20261202-2000).

## Play

Open `game/index.html` in a desktop browser (or serve the folder with
`node serve.ts` and open http://localhost:8080). No network needed: the
game is plain static files, its sound is synthesized live with WebAudio,
and all art is drawn on canvas.

- **Drive:** W A S D or arrow keys — up accelerates, down brakes/reverses,
  left/right steer
- **Mouse:** hold the left button to steer toward the cursor and drive,
  hold the right button to brake; click the buttons on the menus
- **Pause:** P or Esc · **Mute:** M · **Restart:** R · **Start:** Enter

The HUD shows your lap (LAP 1/3) and position at the top-left, race time
with last and best lap at the top-centre, and a big speed readout in km/h
at the top-right. The bar at the bottom tracks all four cars' progress
around the three laps, and the minimap shows the whole Ember Loop.
A 3-2-1 light gantry starts the race, the chequered line ends it, and the
results screen reports your place, total time, every lap time and the
full classification.

## The racing

- **Corners reward braking early:** steering bites less the faster you
  go, so the hairpin punishes anyone who arrives flat out.
- **Drift and scrape read without sound:** push too hard and the car
  slides, lays skid marks and scrubs speed; run wide onto the grass and
  you bog down; kiss the barrier and sparks fly.
- **A field that stays close:** the rivals brake for corners, hold a
  racing lane, and stretch their pace toward yours so the pack never
  strings out — the lead changes hands more than once a lap.
- **No race is lost to a spin:** a car that stops making progress is
  put back on its racing line by a marshal after two seconds.

## Screenshots

The four screenshots under `screenshots/` are real renders of this code,
staged deterministically with `?shot=…&seed=7` (see `shots.json` for the
name-to-query mapping). Staging only drives the car with the same AI the
rivals use and steps the same fixed-timestep update the live game uses:

1. `1-start.jpg` — title screen, cars on the grid at the start line
2. `2-race.jpg` — lap 1, the pack bunched on the run to the S-curves
3. `3-corner.jpg` — lap 2, into the Ember Hairpin on the kerbs
4. `4-finish.jpg` — results screen after the chequered flag

## Files

- `game/` — the game: `index.html` plus ES modules under `game/src/`
  (`config.js`, `track.js`, `car.js`, `input.js`, `audio.js`,
  `render.js`, `shots.js`, `main.js`). `shots.js` holds the deterministic
  staging that sets up the screenshot scenes from the real rules.
- `main.ts` — the make.fun entry point: copies `game/` and `screenshots/`
  and writes `dossier.json` (run locally with
  `MAKEFUN_OUTPUT_DIR=out node main.ts`).
- `serve.ts` — a tiny static server for local play.
- `vendor/makefun-game.ts` — the make.fun library, copied unchanged from
  the bounty kit.
- `shots.json` — which query stages each screenshot.

MIT licensed. Original game, art, and sound — no assets from anywhere else.
