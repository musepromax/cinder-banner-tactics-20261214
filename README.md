# 🔥 Cinder Banner Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/musepromax/cinder-banner-tactics-20261214/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/musepromax/cinder-banner-tactics-20261214/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Four heroes. Three maps. One banner worth dying under.

**Cinder Banner Tactics** is an original ash-and-ember turn-based tactics game for the desktop browser. Command Bram the Vanguard, Sella the Ranger, Ione the Pyromancer and Maud the Warden across a three-map campaign: rout the husks at the Ashen Ford, seize the Banner of Cinders from its cult guard, then face the Ashlord on his Throne of Embers.

## Features

- **Real tactics, honest numbers** — every attack shows a damage preview with the exact hit chance and a line-by-line breakdown (base, forest cover, high ground, flanking) *before* you commit. Misses explain themselves: "Missed — emberwood cover".
- **Terrain that changes plans** — emberwood and ruins grant cover, hills extend ranged reach and accuracy, walls block line of sight, marsh spoils aim, rivers and lava funnel the fight.
- **Four distinct heroes, three abilities each** — shield-bash stuns, arrow volleys, burning fireballs (friendly fire is real), healing, wards and overwatch reaction shots, with energy and cooldowns.
- **Status & combos** — burn over time, slows, stuns, shields, flanking bonuses when an ally engages from the far side, and Bram's guard aura (adjacent heroes take 2 less damage).
- **An enemy that thinks** — the AI pathfinds, grabs cover and hills, focus-fires your wounded, heals its own, defends the banner tile, and never blasts its own side.
- **Campaign structure** — rout / seize / boss objectives, survivors carry on between maps (healed a little), three difficulties, seeded battles (`?seed=N`) that replay deterministically.
- **Polish** — animated movement, arcing projectiles, blast particles, floating damage numbers, combat log, turn-order strip, synthesized WebAudio sound effects, full keyboard play. Zero dependencies, zero network requests, works offline.

## How to play

Each hero may move once and use one ability per turn, in any order. Click a hero, move on the teal tiles (hover shows the path and its cost), then pick an ability and click a red-highlighted target. Undo a move with **U** before acting. End the turn with **Space** when everyone has acted — then watch the enemy phase resolve.

## Controls

| Input | Action |
|---|---|
| Mouse | Select, move, target, buttons |
| `1`–`3` | Choose ability |
| `Tab` | Next ready hero |
| Arrows / `WASD` + `Enter` | Keyboard cursor |
| `Space` | End turn |
| `E` / `U` | Wait / undo move |
| `Esc` | Cancel targeting |
| `M` / `H` | Mute / help |

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Any static file server pointed at `game/` works too; there is no build step.

## Layout

- `game/` — the game itself: `index.html` plus clearly-split ES modules in `game/src/` (`data`, `rules`, `ai`, `render`, `hud`, `fx`, `audio`, `state`, `shots`, `main`).
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json`.
- `serve.ts` — tiny local static server.
- `screenshots/` — real renders of the game (`?shot=cover|ability|boss|victory&seed=7`).

MIT licensed. All art is drawn in code; all sound is synthesized.
