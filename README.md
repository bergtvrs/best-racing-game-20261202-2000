# KRAKATAU RING GP — Volcano Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/bergtvrs/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/bergtvrs/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**6-car grid, 3 laps, 8 corners, drift boost, slipstream, 5 AI rivals, live timing tower** — top-down 2D volcano-circuit racing in vanilla JS (no libraries, no network, no copyrighted assets).

Entry for the [best-racing-game-20261202-2000 bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

## The track

Krakatau Ring is a closed volcanic caldera loop (Catmull-Rom centerline): 2 hairpins, 1 S-curve, 1 long straight, glowing lava edges, drifting volcanic ash, grandstands and trees in the infield. The shape is readable from a single screenshot.

## How to play

| Key | Action |
| --- | --- |
| ↑ / W | Throttle |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| Space | Drift (fills the boost meter, leaves tyre marks) |
| Shift | Boost (spends meter, needs 25%+) |
| P | Pause |
| R | Instant restart |
| Enter / click | Start |

## Rules & depth

- **Early braking pays:** enter a corner too fast and grip drops — the car runs wide and scrubs speed.
- **Drift** (Space) charges the boost meter; **boost** (Shift) is a speed burst.
- **Slipstream** behind a rival for +speed.
- **Off-track** is slow and dusty.
- 8 sector checkpoints per lap — cutting the course never counts a lap.
- 5 AI rivals with rubber-banding keep the field close all race; finish 3 laps for the final standings, best lap and total time.
- Live timing tower (6 cars), big LAP / SPEED / POSITION HUD, track minimap, boost meter.
- Sound: tiny WebAudio bleeps — engine pitch follows speed, plus drift, overtake, lap and finish cues.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

## Files

- `game/index.html` — the page (canvas 1280×800)
- `game/src/config.js` — tuning, track points, car roster, palette
- `game/src/random.js` — seeded RNG (mulberry32)
- `game/src/input.js` — keyboard + mouse
- `game/src/world.js` — track, cars, physics, AI, laps/checkpoints
- `game/src/render.js` — track, cars, HUD, screens
- `game/src/shots.js` — deterministic screenshot scenes (?shot=title|play|drift|finish)
- `game/src/main.js` — loop, state machine, sound
- `main.ts` — hand-in: copies game/ + screenshots/ to /output, writes dossier.json
