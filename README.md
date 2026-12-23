# Veilbreak

An original 3D **5v5 lane-pushing arena game** (MOBA) that runs in the browser. You control one hero; four AI teammates and five AI opponents fill the match. Destroy the enemy towers lane by lane, break into the base and shatter the **Heartstone**.

Everything — 20 heroes, 80 abilities, 47 items, the map, models, effects and sound — is original and generated in code. There are no external art or audio assets.

> **Engine note.** This is a WebGL game built on Three.js, not an Unreal Engine project. The simulation (`src/sim`, `src/data`) is engine-independent plain JavaScript with every balance number in data tables, so it can be ported to Unreal DataTables / C++ later without redesigning the game.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Then open the printed URL. `npm run build` writes a static site to `dist/` that can be hosted anywhere.

## Controls

| Input | Action |
|---|---|
| Right-click | Move · attack the unit under the cursor |
| Q W E R | Abilities (press again or Alt+key to self-cast ally spells) |
| Ctrl + Q/W/E/R | Spend a skill point (or click the **+** above an ability) |
| 1 – 6 | Use items · right-click an item to sell near the Wellspring |
| A then click | Attack-move |
| S / H | Stop / hold position |
| B | Shop (buy near your Wellspring, or anywhere while dead) |
| Tab | Scoreboard |
| Space / Y | Centre + lock camera / toggle camera lock |
| Arrows, screen edge, minimap | Pan camera |
| Mouse wheel | Zoom |
| Left-click a unit | Inspect its stats |
| F1 / P / M / Esc | Controls · pause · mute · menu |

## What is in the game

- **20 heroes** (7 strength, 7 agility, 6 intelligence), each with three basic abilities and an ultimate: stuns, roots, silences, hexes, sleeps, blinks, dashes, pulls, knockbacks, skillshots, chain lightning, ground zones, channels, summons, shields, auras, crits, cleave, lifesteal, multishot and more.
- **Full combat model**: base attack time, attack point (wind-up), attack speed, turn rate, projectile speed, armor curve, magic resistance, evasion, spell amplification, cooldown reduction.
- **Map**: rotationally symmetric three-lane battlefield with a river, forest (A* pathfinding around trees), 16 neutral camps, two rune spots, a river boss, tiered towers, Warhalls (barracks), Heart Spires and a Heartstone per side, plus fog of war and a day/night cycle that changes vision.
- **Economy**: last hits, passive gold, kill/assist bounties, streaks, tower gold, XP sharing, levels 1–25, respawn timers.
- **47 items** with recipes that consume components, actives (teleport, spell immunity, hex, invisibility, heals, nukes) and passives (crit, chain lightning, bash, auras).
- **Bot AI** for all nine other heroes: laning, last-hitting, harassing, tower safety, retreating, shopping trips, skill builds, item actives, team pushes and base defence. Three difficulty levels.
- **Presentation**: procedural terrain and water shader, instanced forest with wind, soft shadows, HDR bloom, colour grading, particles, dynamic lights, floating combat text, full HUD with minimap, shop, scoreboard and tooltips that show every number.

## Balancing workflow

All numbers live in four files:

| File | Contents |
|---|---|
| `src/data/constants.js` | Global formulas and tunables (attribute scaling, armor curve, gold, XP, timers) |
| `src/data/heroes.js` | Hero stats and ability definitions |
| `src/data/items.js` | Item costs, recipes, stats, actives |
| `src/data/units.js` | Creeps, towers, structures, neutrals, boss, runes |

After changing numbers:

```bash
npm run sim -- 20 60 1
```

runs 20 headless bot-vs-bot matches (max 60 game-minutes each, seed 1) in a few seconds each and prints win rate, K/D/A, GPM, last hits and hero damage per hero. Add `-v` for per-match detail.

```bash
npm run docs
```

regenerates [`docs/BALANCE.md`](docs/BALANCE.md), the full reference of every stat, formula, ability value and item.

## Project layout

```
src/data      balance data (heroes, items, units, map layout, constants)
src/sim       deterministic 30 Hz simulation: world rules, units, ability interpreter, pathfinding, bot AI
src/render    Three.js scene, procedural models, effects
src/ui        HUD, shop, minimap, styles
src/game.js   client: input, camera, mirrors the simulation into the scene
tools         headless simulator and documentation generator
```

Useful URL parameters for testing: `?auto=1&hero=krag` (skip the menu), `&autoplay=1` (a bot plays your hero), `&speed=4`, `&ff=300` (fast-forward seconds), `&q=low|medium|high|ultra`.

## Known limits

Single-player against bots only (no networking yet). Not yet implemented: denies, wards, couriers, buyback, talent trees, line-of-sight blocking by trees. Visuals are stylised low-poly generated from primitives rather than authored AAA assets.
