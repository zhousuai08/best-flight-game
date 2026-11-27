# Skyline Courier

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/zhousuai08/best-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/zhousuai08/best-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A small courier plane, three valleys, one very patient sky. Fly the plane
through the rings and land it at the destination airfield — a complete flight
game that plays offline in a desktop browser from its own files.

## How to fly

- **W / S** — throttle up and down
- **↑ / ↓** — pitch up and down: hold **↑** to climb once you are flying
  fast, **↓** to descend
- **← / →** or **A / D** — bank left and right; the plane turns by banking
- **Mouse** — hold the left button and steer toward the pointer
- **Space** — start, restart · **P** — pause · **N** — next mission

## Missions

1. **First Flight** — take off from Home Field, thread three rings over the
   valley, land at North Field.
2. **Courier Run** — two parcels, two towns: fly the river valley, drop
   through four rings, land at Lakeside.
3. **Storm Ridge** — high country, thin air, low fuel: thread the ridge rings
   and get home before the tank runs dry.

The HUD shows speed, altitude, vertical speed, a compass tape with heading,
throttle, fuel and the current objective with its distance. Landings count
only on the runway, gentle and slow; anything else is a crash. Fuel runs out,
the clock runs out, and the mountains do not forgive a steep dive.

## Play it

Serve `game/` with any static server and open `index.html` in a desktop
browser — no build step, no network requests, no libraries.

## Screenshots

The four screenshots in `screenshots/` are real renders of the game's own
code, staged deterministically with `?shot=flight|takeoff|landing|complete`
and `&seed=1`: the flight through a ring, the takeoff climb, the final
approach, and a mission complete.
