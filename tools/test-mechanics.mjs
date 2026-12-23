// Mechanics regression tests:  npm test
import { World } from '../src/sim/world.js';
import { C } from '../src/data/constants.js';
import { UNITS, BOSS_REWARD } from '../src/data/units.js';
import { ITEM_BY_ID } from '../src/data/items.js';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { cond ? pass++ : fail++; console.log(`${cond ? '  ok  ' : ' FAIL '} ${name}${info !== '' ? '  [' + info + ']' : ''}`); };
const mk = (a = 'sylvara', b = 'krag', headless = true) => new World({ seed: 7, headless, heroes: [{ id: a, team: 0, player: true }, { id: b, team: 1, player: true }] });
const run = (w, s) => { for (let i = 0; i < s * 30; i++) w.step(); };
const put = (u, x, y) => { u.x = u.px = x; u.y = u.py = y; u.path = null; };
const dummy = (w, team, x, y, hp = 50) => { const u = w.spawn(UNITS.creep_melee, team, x, y, { hpScale: hp }); u.order = { t: 'hold' }; u.stats.dmgMin = u.stats.dmgMax = 0; return u; };
const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const give = (w, h, id) => { const it = w.newItem(h, ITEM_BY_ID[id]); h.items[h.items.indexOf(null)] = it; h.recalc(); return it; };
const LANE = { x: 1700, y: 6000 };   // open ground on the top lane

{ // 1. shift-queue
  const w = mk(), h = w.heroes[0]; put(h, LANE.x, LANE.y);
  h.setOrder({ t: 'move', x: 1700, y: 5400 }); h.setOrder({ t: 'move', x: 1700, y: 6600 }, true); h.setOrder({ t: 'move', x: 1500, y: 6600 }, true);
  ok('queued orders are stored', h.queue.length === 2, h.queue.length);
  run(w, 1.5); const mid = h.y; run(w, 9);
  ok('queue runs in order (first leg goes north)', mid < 5900, mid | 0);
  ok('queue finishes at the last waypoint', D(h, { x: 1500, y: 6600 }) < 40, `${h.x | 0},${h.y | 0}`);
  h.setOrder({ t: 'move', x: 1700, y: 5000 }); h.setOrder({ t: 'move', x: 1700, y: 7000 }, true); h.setOrder({ t: 'move', x: 1700, y: 6000 });
  ok('a direct order clears the queue', h.queue.length === 0);
}
{ // 2. attack backswing and animation cancelling
  const w = mk('krag', 'sylvara'), h = w.heroes[0]; put(h, LANE.x, LANE.y); const t = dummy(w, 1, LANE.x + 150, LANE.y);
  h.setOrder({ t: 'attack', target: t }); let guard = 0; while (!(h.backT > 0) && guard++ < 200) w.step();
  ok('attack sets a backswing timer', h.backT > 0.2, h.backT.toFixed(2));
  put(t, LANE.x + 700, LANE.y); const x0 = h.x; run(w, 0.2);
  ok('hero stays put during backswing', Math.abs(h.x - x0) < 1, (h.x - x0).toFixed(1));
  run(w, 0.6); ok('hero chases after the backswing', h.x - x0 > 30, (h.x - x0).toFixed(0));
  put(t, h.x + 150, h.y); guard = 0; while (!(h.backT > 0) && guard++ < 300) w.step();
  const x1 = h.x; h.setOrder({ t: 'move', x: h.x - 500, y: h.y }); run(w, 0.3);
  ok('a new order cancels the backswing', x1 - h.x > 20, (x1 - h.x).toFixed(0));
}
{ // 3. denies
  const w = mk('krag', 'sylvara'), h = w.heroes[0], e = w.heroes[1]; put(h, LANE.x, LANE.y); put(e, LANE.x + 400, LANE.y + 300); e.order = { t: 'hold' }; e.autoAttack = 0;
  const c = dummy(w, 0, LANE.x + 130, LANE.y, 1); c.hp = c.stats.maxHp * 0.9;
  ok('a healthy allied creep cannot be attacked', !h.validTarget(c));
  c.hp = 40; ok('an allied creep under 50% can be attacked', h.validTarget(c));
  const xp0 = e.xp; h.setOrder({ t: 'attack', target: c }); run(w, 2.5);
  ok('deny kills the creep and is counted', c.dead && h.denies === 1 && h.lastHits === 0, `dead=${c.dead} dn=${h.denies}`);
  ok('enemy gets reduced XP from a deny', Math.abs(e.xp - xp0 - UNITS.creep_melee.xp * C.DENY_XP_FACTOR) < 0.01, e.xp - xp0);
}
{ // 4. creep aggro, tower aggro, tower de-aggro, tower priority
  const w = mk('sylvara', 'krag'), h = w.heroes[0], e = w.heroes[1]; put(h, LANE.x, 5300); put(e, LANE.x + 300, 5300); e.order = { t: 'hold' }; e.autoAttack = 0;
  const cr = w.spawn(UNITS.creep_melee, 1, LANE.x + 200, 5100, { hpScale: 20 }); cr.order = { t: 'lane', wps: [{ x: LANE.x, y: 12000 }], i: 0 };
  const far = dummy(w, 0, LANE.x + 300, 5100, 50); cr.order.target = far; run(w, 0.1);
  h.setOrder({ t: 'attack', target: e }); let g = 0; while (h.atkWind < 0 && g++ < 60) w.step();
  ok('attacking an enemy hero draws creep aggro', cr.order.target === h);
  h.setOrder({ t: 'hold' }); put(h, LANE.x - 1400, 5300); run(w, C.CREEP_AGGRO_DURATION + 0.6); ok('creep aggro wears off', cr.order.target !== h);
  // tower: allied (Dusk) tower near the fight? use Dawn tier-1 top tower at 1960,4800 against a Dusk attacker instead
  const w2 = mk('krag', 'sylvara'), a = w2.heroes[1], v = w2.heroes[0], tw = w2.structs[0].tower1.find(t => t.lane === 'top');
  put(v, tw.x - 250, tw.y + 250); v.order = { t: 'hold' }; v.autoAttack = 0; put(a, tw.x - 250, tw.y + 620); a.autoAttack = 0; const creep = dummy(w2, 1, tw.x + 150, tw.y + 350, 50);
  run(w2, 1.2); ok('tower prefers creeps over heroes', tw.order.target === creep, tw.order.target && tw.order.target.def.name);
  a.setOrder({ t: 'attack', target: v }); g = 0; while (a.atkWind < 0 && g++ < 90) w2.step();
  ok('tower switches to a hero who attacks an allied hero', tw.order.target === a);
  const own = dummy(w2, 1, a.x + 120, a.y, 1); own.hp = 30; a.setOrder({ t: 'attack', target: own }); g = 0; while (a.atkWind < 0 && g++ < 90) w2.step(); run(w2, 0.4);
  ok('attacking your own creep drops tower aggro', tw.order.target !== a, tw.order.target && tw.order.target.def.name);
}
{ // 5. vision: trees, high ground, wards, true sight
  const w = mk(), h = w.heroes[0], e = w.heroes[1], map = w.map; e.order = { t: 'hold' }; e.autoAttack = 0; h.autoAttack = 0;
  let pair = null;
  for (let y = 3000; y < 11000 && !pair; y += 120) for (let x = 2400; x < 6000; x += 120) {
    if (!map.nav.walkable(x, y) || !map.nav.walkable(x + 900, y) || map.elevAt(x, y) !== 1 || map.elevAt(x + 900, y) !== 1) continue;
    if (!map.los(x, y, x + 900, y)) { pair = [x, y]; break; }
  }
  put(h, pair[0], pair[1]); put(e, pair[0] + 900, pair[1]); run(w, 0.4);
  ok('trees block line of sight', !e.vis[0] && !h.vis[1], `at ${pair}`);
  put(h, LANE.x, LANE.y); put(e, LANE.x, LANE.y + 900); run(w, 0.4); ok('open ground is visible', e.vis[0] && h.vis[1]);
  // river (low) vs bank (normal)
  let low = null, high = null; for (let k = 0; k < 900 && !high; k += 30) { const x = 7200 + k, y = 7200 - k; if (map.elevAt(x, y) === 0 && !low) low = [x, y]; if (low && map.elevAt(x, y) === 1 && map.nav.walkable(x, y)) high = [x, y]; }
  put(h, low[0], low[1]); put(e, high[0], high[1]); run(w, 0.4);
  ok('cannot see uphill, can see downhill', !e.vis[0] && h.vis[1], `d=${D(h, e) | 0}`);
  // uphill miss with a ranged hero (Sylvara, team 0, standing low)
  const w3 = mk('sylvara', 'krag', false), s = w3.heroes[0], tgt = dummy(w3, 1, high[0], high[1], 9999); put(s, low[0], low[1]); let miss = 0;
  for (let i = 0; i < 2000; i++) { w3.events.length = 0; w3.resolveAttack(s, tgt); if (w3.events.some(ev => ev.t === 'miss')) miss++; }
  ok('ranged attacks uphill miss about 25%', Math.abs(miss / 2000 - C.UPHILL_MISS) < 0.03, (miss / 20).toFixed(1) + '%');
  // wards
  put(h, LANE.x, LANE.y); put(e, LANE.x + 200, LANE.y); const obs = give(w, h, 'observer');
  h.issueCast(obs, null, { x: LANE.x, y: LANE.y + 300 }); run(w, 1);
  const ward = w.units.find(u => u.kind === 'ward' && u.team === 0);
  ok('totem is planted and invisible to the enemy', ward && ward.flags.invis && !ward.vis[1]);
  put(h, 700, 13600); put(e, LANE.x, LANE.y + 900); run(w, 0.4); ok('totem gives vision with no hero nearby', e.vis[0]);
  put(e, LANE.x, LANE.y + 200); const sen = give(w, e, 'sentry'); e.issueCast(sen, null, { x: LANE.x + 100, y: LANE.y + 250 }); run(w, 1);
  ok('a sentry totem reveals the enemy totem', ward.vis[1]);
  e.setOrder({ t: 'attack', target: ward }); run(w, 4); ok('a revealed totem can be killed', ward.dead);
}
{ // 6. pseudo-random crits, status resistance, dispels
  const w = mk('krag', 'sylvara', false), h = w.heroes[0]; h.abilities[2].level = 1; h.recalc(); put(h, LANE.x, LANE.y); const t = dummy(w, 1, LANE.x + 100, LANE.y, 99999);
  let crit = 0, streak = 0, maxStreak = 0; const N = 6000;
  for (let i = 0; i < N; i++) { w.events.length = 0; w.resolveAttack(h, t); if (w.events.some(e => e.t === 'dmg' && e.crit)) { crit++; streak = 0; } else maxStreak = Math.max(maxStreak, ++streak); }
  ok('crit rate matches the nominal 20%', Math.abs(crit / N - 0.2) < 0.015, (crit / N * 100).toFixed(1) + '%');
  ok('pseudo-random rolls cap dry streaks', maxStreak <= Math.ceil(1 / 0.0557), 'longest gap ' + maxStreak);
  const e = w.heroes[1]; give(w, e, 'sash'); const m = e.addMod({ id: 't', flags: ['stun'], debuff: true }, h, 2);
  ok('status resistance shortens debuffs', Math.abs(m.expires - w.time - 1.6) < 0.01, (m.expires - w.time).toFixed(2));
  e.addMod({ id: 's', stats: { ms_pct: -0.3 }, debuff: true }, h, 5); e.dispel('basic');
  ok('basic dispel removes slows but not stuns', !e.mods.some(x => x.id === 's') && e.mods.some(x => x.id === 't'));
  e.dispel('strong'); ok('strong dispel removes stuns', !e.mods.some(x => x.id === 't'));
}
{ // 7. stash, courier, cooldown that follows the hero
  const w = mk(), h = w.heroes[0]; put(h, LANE.x, LANE.y); h.gold = 2000;
  ok('remote purchase goes to the stash', w.buyItem(h, 'blade') === null && h.stash.length === 1 && !h.items.some(Boolean));
  run(w, 45); ok('courier delivers the stash', h.items.some(i => i && i.item.id === 'blade') && h.stash.length === 0, h.courier.state);
  run(w, 30); ok('courier returns home', h.courier.state === 'home', h.courier.state);
}
{ // 8. teleport scroll, fortify, buyback, extra life, disjoint
  const w = mk(), h = w.heroes[0], e = w.heroes[1]; const sc = give(w, h, 'scroll'); const tw = w.structs[0].tower1.find(t => t.lane === 'top');
  ok('scroll cast is accepted', h.issueCast(sc, null, { x: tw.x + 100, y: tw.y - 200 }) === null);
  run(w, 1); ok('teleport is channelled', !!h.channel && D(h, tw) > 3000); run(w, 3);
  ok('teleport arrives beside the chosen structure', D(h, tw) < 450, D(h, tw) | 0);
  ok('fortify makes structures invulnerable', w.useGlyph(0) === null && tw.flags.invuln); run(w, C.GLYPH_DURATION + 0.6);
  ok('fortify wears off and goes on cooldown', !tw.flags.invuln && typeof w.useGlyph(0) === 'string');
  h.gold = 5000; w.kill(h, e); ok('hero dies', h.dead && h.deaths === 1);
  ok('buyback revives at once', w.buyback(h) === null && !h.dead && h.gold < 5000 && w.buyback(h) !== null);
  put(h, LANE.x, LANE.y); h.addMod({ ...BOSS_REWARD }, h, 300); w.kill(h, e);
  ok('extra life: no death is recorded', h.dead && h.deaths === 1 && w.score[1] === 1); run(w, C.AEGIS_REVIVE + 0.3);
  ok('extra life: hero rises where it fell', !h.dead && D(h, LANE) < 60 && !h.flags.aegis);
  put(e, LANE.x + 500, LANE.y); const sy = w.heroes[0]; sy.setOrder({ t: 'attack', target: e }); let g = 0; while (!w.projectiles.length && g++ < 200) w.step();
  const hp0 = e.hp; e.teleport(LANE.x + 500, LANE.y + 900); sy.setOrder({ t: 'hold' }); run(w, 1.5);
  ok('teleporting disjoints a projectile in flight', e.hp >= hp0 - 0.01, (hp0 - e.hp).toFixed(1));
}
{ // 9. camp stacking and backdoor protection
  const w = mk(); run(w, 61); const camp = w.camps[0]; const n1 = camp.units.length;
  ok('camps spawn at the one-minute mark', n1 > 0, n1);
  run(w, 60); ok('an occupied camp does not respawn', camp.units.length === n1, camp.units.length);
  for (const u of camp.units) { put(u, u.x + 900, u.y); u.order = { t: 'idle' }; u.aggroAt = 0; } run(w, 0.2);
  const m0 = w.campMinute; while (w.campMinute === m0) { for (const u of camp.units) if (D(u, camp) < 700) put(u, camp.x + 900, camp.y); w.step(); }
  ok('an emptied camp spawns a second group (stack)', camp.units.filter(u => !u.dead).length === n1 * 2, camp.units.length);
  const tw = w.structs[1].tower2.find(t => t.lane === 'top'); tw.protected = false; tw.recalc(); const h = w.heroes[0];
  const d1 = w.damage(h, tw, 100, 'pure'); const cr = dummy(w, 0, tw.x + 300, tw.y, 5); w.rebuildGrid(); tw.bdAt = 0; const d2 = w.damage(h, tw, 100, 'pure');
  ok('backdoor protection halves damage without creeps', Math.abs(d1 - 50) < 0.01 && Math.abs(d2 - 100) < 0.01, `${d1} / ${d2}`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
