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
| Right-click | Move · attack an enemy · deny an allied creep below half health |
| Shift + any order | Queue it after the current action |
| Q W E R | Abilities (press again or Alt+key to self-cast ally spells) |
| O then Q/W/E/R | Spend a skill point (or click the **+** above an ability). Ctrl+key also works, but Ctrl+W closes a browser tab |
| 1 – 6 | Use items · right-click an item to sell near the Wellspring |
| A then click | Attack-move |
| S / H | Stop / hold position |
| B | Shop. Away from base, purchases go to the stash and your courier delivers |
| J / N | Fortify your structures · buy back while dead |
| Tab | Scoreboard |
| Space / Y | Centre + lock camera / toggle camera lock |
| Arrows, screen edge, minimap | Pan camera |
| Mouse wheel | Zoom |
| Left-click a unit | Inspect its stats |
| F1 / P / M / Esc | Controls · pause · mute · menu (key bindings, auto-attack mode, quick cast and camera options live in the pause menu) |

## What is in the game

- **20 heroes** (7 strength, 7 agility, 6 intelligence), each with three basic abilities and an ultimate: stuns, roots, silences, hexes, sleeps, blinks, dashes, pulls, knockbacks, skillshots, chain lightning, ground zones, channels, summons, shields, auras, crits, cleave, lifesteal, multishot and more.
- **Full combat model**: base attack time, attack point (wind-up), attack speed, turn rate, projectile speed, armor curve, magic resistance, evasion, spell amplification, cooldown reduction.
- **Map**: rotationally symmetric three-lane battlefield with a river, forest (A* pathfinding around trees), 16 neutral camps, two rune spots, a river boss, tiered towers, Warhalls (barracks), Heart Spires and a Heartstone per side, plus fog of war and a day/night cycle that changes vision.
- **Economy**: last hits, passive gold, kill/assist bounties, streaks, tower gold, XP sharing, levels 1–25, respawn timers.
- **51 items** with recipes that consume components, actives (teleport, spell immunity, hex, invisibility, heals, nukes) and passives (crit, chain lightning, bash, auras).
- **Bot AI** for all nine other heroes: laning, last-hitting, harassing, tower safety, retreating, shopping trips, skill builds, item actives, team pushes and base defence. Three difficulty levels.
- **Presentation**: procedural terrain and water shader, instanced forest with wind, soft shadows, HDR bloom, colour grading, particles, dynamic lights, floating combat text, full HUD with minimap, shop, scoreboard and tooltips that show every number.

## Mechanics model

The simulation follows the conventions of the genre's reference games as closely as the rules can be written down:

- **30 Hz authoritative fixed-step simulation**, separate from rendering; the client only sends orders and interpolates.
- **Attack animation**: base attack time, attack point (wind-up) and backswing, all scaled by attack speed. A new order cancels the backswing (animation cancelling, orb-walking).
- **Orders**: move, attack, attack-move, stop, hold, cast; **shift-queue** for all of them.
- **Turn rates**: units must face their target before moving, attacking or casting.
- **Laning**: last hits, **denies**, creep aggro, tower target priority and de-aggro, backdoor protection, fortify.
- **Vision**: fog of war with **tree line-of-sight** and **high ground** (no vision uphill, 25% uphill miss for ranged attacks), day/night ranges, invisibility, true sight, **observer and sentry totems**.
- **Chance**: pseudo-random distribution for crits, procs and evasion.
- **Debuffs**: status resistance, basic and strong dispels, spell immunity.
- **Projectiles**: tracking and linear; teleports disjoint tracking projectiles.
- **Logistics**: stash and **couriers**, teleport scrolls to structures, **buyback**, neutral camp **stacking and pulling**, runes, a river boss that grants an extra life.

`npm test` runs 47 checks that pin each of these rules down.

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

Single-player against bots only (no networking yet). Not yet implemented: talent trees, illusions and multi-unit control groups, neutral items, and impassable cliffs (high ground affects vision and accuracy, but slopes are walkable). Bots do not place totems or fight the river boss. Visuals are stylised low-poly generated from primitives rather than authored AAA assets.
