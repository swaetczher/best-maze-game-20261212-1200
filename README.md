# best-maze-game-20261212-1200

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/swaetczher/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/swaetczher/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**LENTERA LABIRIN** — a lantern-lit maze game: 5 seeded levels (15×11 up to 25×17), a minimap that fills as you walk, a golden ★ KELUAR exit gate marked from the first second, lantern oil as health, 40 firefly coins, 8 locked doors with matching keys (BFS-validated so every key is reachable before its door), a 3-charge compass, Shift sprint, fog of war that thickens per level, and a purple wisp hunting you through the corridors on levels 4–5. Every run is timed and counted (timer, steps, coins, oil), scored (1000 + level×300) + coins×50 − seconds×10 − steps×2 with 1–3 stars per level. Keyboard (arrows/WASD, C, Shift, R, M, Esc) and mouse (click an adjacent cell, click HUD buttons, pick any of the 5 levels from the menu). All art is canvas-drawn and all sound is WebAudio-synthesized — zero libraries, zero network, zero asset files.

## Run it

```sh
# play in a desktop browser (static files, no build step)
python3 -m http.server 8080 --directory game
# then open the local page it prints; or deep-link a level with #level=3

# hand-in program: copies game/ + screenshots/ to the output dir + dossier.json
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=q2k92d3s&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
