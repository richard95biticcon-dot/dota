// Headless bot-vs-bot simulator for balance work:  node tools/sim.mjs [matches=1] [maxMinutes=60] [seed=1] [-v]
import { World } from '../src/sim/world.js';
import { HEROES } from '../src/data/heroes.js';
import { makeRng } from '../src/data/constants.js';

const args = process.argv.slice(2).filter(a => !a.startsWith('-')), verbose = process.argv.includes('-v');
const N = +(args[0] || 1), MAXMIN = +(args[1] || 60), SEED = +(args[2] || 1);
const agg = {};
let dawnWins = 0, total = 0, totalTime = 0;
for (let m = 0; m < N; m++) {
  const rng = makeRng(SEED * 1000 + m), pool = [...HEROES].sort(() => rng() - 0.5).slice(0, 10), lanes = ['top', 'top', 'mid', 'bot', 'bot'];
  const heroes = pool.map((h, i) => ({ id: h.id, team: i < 5 ? 0 : 1, lane: lanes[i % 5] }));
  const w = new World({ seed: SEED * 77 + m, heroes, headless: true, difficulty: 1 });
  const t0 = Date.now();
  while (!w.over && w.time < MAXMIN * 60) {
    w.step();
    if (verbose && w.tick % (30 * 300) === 0) console.log(`  t=${(w.time / 60).toFixed(0)}m score ${w.score.join('-')} units ${w.units.length} towers ${w.structs[0].towers.filter(t => !t.dead).length}/${w.structs[1].towers.filter(t => !t.dead).length} lvl ${w.heroes.map(h => h.level).join(',')}`);
  }
  total++; totalTime += w.time; if (w.winner === 0) dawnWins++;
  console.log(`match ${m + 1}: winner=${['Dawn', 'Dusk', 'none'][w.winner < 0 ? 2 : w.winner]} time=${(w.time / 60).toFixed(1)}m score=${w.score.join('-')} (${Date.now() - t0}ms real)`);
  for (const h of w.heroes) {
    const a = (agg[h.def.id] ||= { g: 0, w: 0, k: 0, d: 0, a: 0, gpm: 0, lh: 0, lvl: 0, dmg: 0 });
    a.g++; if (h.team === w.winner) a.w++; a.k += h.kills; a.d += h.deaths; a.a += h.assists; a.gpm += h.goldEarned / (w.time / 60); a.lh += h.lastHits; a.lvl += h.level; a.dmg += h.heroDmg;
    if (verbose) console.log(`   ${['Dawn', 'Dusk'][h.team]} ${h.name.padEnd(14)} L${String(h.level).padStart(2)} ${h.kills}/${h.deaths}/${h.assists} LH ${h.lastHits} GPM ${(h.goldEarned / (w.time / 60)).toFixed(0)} items: ${h.items.filter(Boolean).map(i => i.item.id).join(',')}`);
  }
}
console.log(`\n${total} matches · Dawn win rate ${(100 * dawnWins / total).toFixed(0)}% · avg length ${(totalTime / total / 60).toFixed(1)} min\n`);
console.log('hero            games  win%   K     D     A    GPM   LH   lvl  heroDmg');
for (const [id, a] of Object.entries(agg).sort((x, y) => y[1].w / y[1].g - x[1].w / x[1].g))
  console.log(`${id.padEnd(15)} ${String(a.g).padStart(4)}  ${(100 * a.w / a.g).toFixed(0).padStart(4)}  ${(a.k / a.g).toFixed(1).padStart(4)}  ${(a.d / a.g).toFixed(1).padStart(4)}  ${(a.a / a.g).toFixed(1).padStart(4)}  ${(a.gpm / a.g).toFixed(0).padStart(4)}  ${(a.lh / a.g).toFixed(0).padStart(3)}  ${(a.lvl / a.g).toFixed(1).padStart(4)}  ${(a.dmg / a.g).toFixed(0).padStart(6)}`);
