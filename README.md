# Grand Command: Zero

A phone-first, daily-play grand strategy game. Play it at
[nbaldwin098.github.io/grand-command-zero](https://nbaldwin098.github.io/grand-command-zero/).

This is a sister game to [Grand Command](https://nbaldwin098.github.io/grand-command/).
Everyone starts at the **lowest level** — a few hundred people and a few hundred
dollars — and keeps their land. You build the country up in real time, like a
Clash of Clans village: check in, start jobs, come back later.

This is a static site. There is no build step: open `index.html` over HTTP
(GitHub Pages, or any local server). ES modules and `data/world.json` will not
load from a `file://` URL.

Saves use `gczero_save_v7`. Older Zero saves will not load.

## How daily play works

- Every build, development, fort, infrastructure project, research, recruit,
  ship, air wing, missile job and nuclear program has a **real-time timer**.
  The first levels take a few seconds. The top levels take up to **one week**.
- Timers use the wall clock and are saved as timestamps. They keep running
  while the game is closed. On load, finished jobs complete in full.
- You start with **two builders**. Develop and fortify land, or unlock more
  huts (up to five) under **More › Builders**. Research and training have
  their own queues.
- The world and the AI also move in real time: **one game day is one real hour**.
  Coming back after a break catches up at most **48 hours** of world time, so
  a long absence does not fast-forward the whole map. Job timers are not capped
  that way — a week-long upgrade started a week ago will be done.
- Growth has no hard cap. It comes from policy, trade and low unrest. Faster
  growth does not add inflation or debt.
- **More › World rankings** lists countries by GDP.

## Layout

```
index.html              page shell
css/style.css           all styles
data/world.json         public-domain country borders
js/main.js              boot, frame loop, test hooks
js/config.js            Zero flags, storage prefix, day/catch-up lengths
js/timers.js            wall-clock jobs, builders, offline catch-up
js/state.js             shared mutable state (S)
js/catalog.js           static data
js/util.js              helpers, sound, money formatting (dollars through Qa)
js/map.js               rasterize borders into provinces
js/economy.js           budget and unclamped growth
js/sim.js               new game (tiny start) and the daily tick
js/research.js          tech tree (finishes on the wall clock)
js/military.js          armies and combat
js/navy.js              ships
js/airforce.js          wings
js/missiles.js          conventional missiles
js/nuclear.js           nuclear programs
js/diplomacy.js         war, peace, alliances
js/ai.js                nation AI (uses the same job queues)
js/save.js              local saves with job timestamps
js/render.js            the map
js/ui/                  HUD, panels, province sheet
```

## Controls

- Pinch to zoom, drag to pan, tap a country or a unit.
- Bottom bar: treasury, political power, the date, and a live jobs strip
  (free builders and the next countdown).
- Tap your land to develop, fortify or recruit. Tap foreign land for
  **Naval invasion** or **Push towards here** (you'll be asked to declare
  war first if you are not already at war).
- Sound and save live in Settings. Time itself is real; there is no 8× speed.
