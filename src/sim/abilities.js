// Effect interpreter: turns the data-driven ability/item ops into simulation actions.
import { angDiff } from '../data/constants.js';
import { UNITS } from '../data/units.js';

export function levelValues(def, level) {
  const v = {}, L = Math.max(1, level);
  for (const k in def.values || {}) { const x = def.values[k]; v[k] = Array.isArray(x) ? x[Math.min(L - 1, x.length - 1)] : x; }
  return v;
}
export function abilityStat(def, key, level) {
  const x = def[key]; if (x == null) return 0;
  return Array.isArray(x) ? x[Math.min(Math.max(level, 1) - 1, x.length - 1)] : x;
}
export function R(ctx, x) {
  if (typeof x === 'number') return x;
  if (typeof x === 'function') return x(ctx);
  if (typeof x === 'string') {
    if (x[0] === '$') return ctx.v[x.slice(1)];
    if (x[0] === '-') return -R(ctx, x.slice(1));
    return parseFloat(x);
  }
  return x ?? 0;
}
export function makeCtx(world, caster, def, level, target, point, inst) {
  return { world, caster, def, level, v: levelValues(def, level), target, point: point || (target ? { x: target.x, y: target.y } : { x: caster.x, y: caster.y }), team: caster.team, color: def.color ?? 0xffffff, inst };
}
export function resolveMod(ctx, spec) {
  const m = { id: spec.id, name: spec.name, debuff: !!spec.debuff, flags: spec.flags, color: ctx.color, dtype: spec.dtype, aura: spec.aura, dispel: spec.dispel };
  if (spec.stats) { m.stats = {}; for (const k in spec.stats) m.stats[k] = R(ctx, spec.stats[k]); }
  for (const k of ['dps', 'hps', 'mps', 'shield']) if (spec[k] != null) m[k] = R(ctx, spec[k]);
  return m;
}
const enemyOf = ctx => u => !u.dead && u.team !== ctx.team && !u.isBuilding && !u.flags.invuln && !u.noSpell;
const allyOf = ctx => u => !u.dead && u.team === ctx.team && !u.isBuilding && !u.noSpell;
const filt = (ctx, e) => (e.team === 'ally' ? allyOf(ctx) : e.team === 'all' ? (u => !u.dead && !u.isBuilding && !u.noSpell) : enemyOf(ctx));
const tgt = (e, ctx) => (e.on === 'caster' ? ctx.caster : ctx.target);
const forcedOk = (ctx, t) => t && !t.dead && !t.isBuilding && t.def.ms > 0 && !(t.team !== ctx.team && (t.flags.mimmune || t.flags.invuln));

export function runEffects(effects, ctx) { if (effects) for (const e of effects) OPS[e.op](e, ctx); }

const OPS = {
  damage(e, ctx) { const t = tgt(e, ctx); if (t && !t.dead) ctx.world.damage(ctx.caster, t, R(ctx, e.amount), e.type || 'magic', { spell: true, color: ctx.color }); },
  heal(e, ctx) { const t = tgt(e, ctx); if (t && !t.dead) ctx.world.heal(ctx.caster, t, R(ctx, e.amount)); },
  mana(e, ctx) { const t = tgt(e, ctx); if (!t || t.dead) return; const a = R(ctx, e.amount); if (a < 0 && t.team !== ctx.team && t.flags.mimmune) return; t.mana = Math.max(0, Math.min(t.stats.maxMana, t.mana + a)); },
  mod(e, ctx) { const t = tgt(e, ctx); if (t && !t.dead) t.addMod(resolveMod(ctx, e.mod), ctx.caster, R(ctx, e.duration)); },
  self(e, ctx) { runEffects(e.effects, { ...ctx, target: ctx.caster }); },
  dispel(e, ctx) { const t = e.on === 'target' ? ctx.target : ctx.caster; if (t && !t.dead) { t.dispel(e.kind || 'basic'); ctx.world.fx({ t: 'ring', x: t.x, y: t.y, r: 150, color: 0xffffff, ally: true }); } },
  // teleport scroll: lock on to the allied structure nearest the chosen point, then arrive beside it
  tpStart(e, ctx) {
    const c = ctx.caster, w = ctx.world, f = w.map.fountains[c.team]; let best = null, bd = 1e18;
    for (const k of ['tower1', 'tower2', 'tower3', 'tower4', 'barracks', 'core', 'fountain']) for (const b of w.structs[c.team][k] || []) { if (b.dead) continue; const d = (b.x - ctx.point.x) ** 2 + (b.y - ctx.point.y) ** 2; if (d < bd) { bd = d; best = b; } }
    if (best.kind === 'fountain') ctx.tp = { x: f.x + (c.team ? -250 : 250), y: f.y + (c.team ? 250 : -250) };
    else { const a = Math.atan2(f.y - best.y, f.x - best.x) + (w.rng() - 0.5), r = best.radius + 160; ctx.tp = w.nav.nearestWalkable(best.x + Math.cos(a) * r, best.y + Math.sin(a) * r); }
    w.fx({ t: 'telegraph', x: ctx.tp.x, y: ctx.tp.y, r: 150, life: 3, color: 0x80c0ff }); w.fx({ t: 'ring', x: c.x, y: c.y, r: 150, color: 0x80c0ff, ally: true });
  },
  tpEnd(e, ctx) { const c = ctx.caster, w = ctx.world; if (!ctx.tp) return; w.fx({ t: 'burst', x: c.x, y: c.y, r: 150, color: 0x80c0ff }); c.teleport(ctx.tp.x, ctx.tp.y); w.fx({ t: 'burst', x: c.x, y: c.y, r: 150, color: 0x80c0ff }); },
  recall(e, ctx) { const c = ctx.caster, f = ctx.world.map.fountains[c.team]; ctx.world.fx({ t: 'burst', x: c.x, y: c.y, r: 150, color: 0x80c0ff }); c.teleport(f.x + (c.team ? -250 : 250), f.y + (c.team ? 250 : -250)); ctx.world.fx({ t: 'burst', x: c.x, y: c.y, r: 150, color: 0x80c0ff }); },
  area(e, ctx) {
    const c = e.at === 'caster' ? ctx.caster : e.at === 'point' ? ctx.point : (ctx.target || ctx.point), r = R(ctx, e.radius), p = { x: c.x, y: c.y };
    if (e.fx !== false) ctx.world.fx({ t: 'ring', x: p.x, y: p.y, r, color: ctx.color, ally: e.team === 'ally' });
    for (const u of ctx.world.unitsIn(p.x, p.y, r, filt(ctx, e))) runEffects(e.effects, { ...ctx, target: u, point: p });
  },
  cone(e, ctx) {
    const c = ctx.caster, a = Math.atan2(ctx.point.y - c.y, ctx.point.x - c.x), r = R(ctx, e.range), half = (e.angle * Math.PI) / 360;
    ctx.world.fx({ t: 'cone', x: c.x, y: c.y, r, a, half, color: ctx.color });
    for (const u of ctx.world.unitsIn(c.x, c.y, r, filt(ctx, e))) if (Math.abs(angDiff(Math.atan2(u.y - c.y, u.x - c.x), a)) <= half + 0.05) runEffects(e.effects, { ...ctx, target: u });
  },
  line(e, ctx) {
    const c = ctx.caster, a = Math.atan2(ctx.point.y - c.y, ctx.point.x - c.x), L = R(ctx, e.length), dx = Math.cos(a), dy = Math.sin(a);
    ctx.world.fx({ t: 'beam', x: c.x, y: c.y, x2: c.x + dx * L, y2: c.y + dy * L, w: e.width, color: ctx.color, life: 0.45 });
    for (const u of ctx.world.unitsIn(c.x + dx * L / 2, c.y + dy * L / 2, L / 2 + e.width, filt(ctx, e))) {
      const px = u.x - c.x, py = u.y - c.y, along = px * dx + py * dy, perp = Math.abs(px * dy - py * dx);
      if (along >= -u.radius && along <= L + u.radius && perp <= e.width / 2 + u.radius) runEffects(e.effects, { ...ctx, target: u });
    }
  },
  projectile(e, ctx) {
    const c = ctx.caster, w = ctx.world;
    if (e.kind === 'homing') { if (ctx.target) w.projectiles.push({ kind: 'homing', born: ++w.seq, x: c.x, y: c.y, target: ctx.target, speed: e.speed, ctx, effects: e.effects, color: ctx.color, size: 26, src: c, team: c.team }); return; }
    let a = Math.atan2(ctx.point.y - c.y, ctx.point.x - c.x); if (ctx.point.x === c.x && ctx.point.y === c.y) a = c.facing;
    w.projectiles.push({ kind: 'linear', x: c.x, y: c.y, dx: Math.cos(a), dy: Math.sin(a), a, speed: e.speed, left: R(ctx, e.range), width: e.width, pierce: e.pierce, hit: new Set(), ctx, effects: e.effects, endEffects: e.endEffects, color: ctx.color, size: e.width / 2.4, shape: e.shape, src: c, team: c.team });
  },
  delay(e, ctx) {
    const time = R(ctx, e.time);
    if (e.radius) ctx.world.fx({ t: 'telegraph', x: ctx.point.x, y: ctx.point.y, r: R(ctx, e.radius), life: time, color: ctx.color, team: ctx.team });
    ctx.world.after(time, () => runEffects(e.effects, ctx));
  },
  dash(e, ctx) {
    const c = ctx.caster, m = { speed: e.speed, fly: true, ctx, effects: e.effects, endEffects: e.endEffects, width: e.width, stopOnHit: e.stopOnHit, hit: new Set(), own: true };
    if (e.toTarget && ctx.target) { m.target = ctx.target; m.vx = m.vy = 0; m.t = 3; }
    else {
      const dx = ctx.point.x - c.x, dy = ctx.point.y - c.y, d = Math.hypot(dx, dy) || 1;
      m.vx = (dx / d) * e.speed; m.vy = (dy / d) * e.speed; m.t = d / e.speed; c.facing = Math.atan2(dy, dx);
    }
    c.motion = m; c.path = null;
  },
  blink(e, ctx) {
    const c = ctx.caster, w = ctx.world; let p;
    if (e.behindTarget && ctx.target) { const t = ctx.target, g = t.radius + c.radius + 12; p = { x: t.x - Math.cos(t.facing) * g, y: t.y - Math.sin(t.facing) * g }; }
    else p = ctx.point;
    w.fx({ t: 'burst', x: c.x, y: c.y, r: 120, color: ctx.color });
    c.teleport(p.x, p.y);
    if (e.behindTarget && ctx.target) c.facing = Math.atan2(ctx.target.y - c.y, ctx.target.x - c.x);
    w.fx({ t: 'burst', x: c.x, y: c.y, r: 120, color: ctx.color });
  },
  knockback(e, ctx) {
    const t = ctx.target; if (!forcedOk(ctx, t)) return;
    let a;
    if (e.from === 'facing') a = t.facing;
    else { const o = e.from === 'point' ? ctx.point : ctx.caster; a = Math.atan2(t.y - o.y, t.x - o.x); }
    const sp = e.distance / e.duration;
    t.motion = { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: e.duration, forced: true }; t.path = null;
  },
  pull(e, ctx) {
    const t = ctx.target; if (!forcedOk(ctx, t)) return;
    const o = e.toward === 'point' ? ctx.point : ctx.caster, dx = o.x - t.x, dy = o.y - t.y, d = Math.hypot(dx, dy) - (e.gap || 0);
    if (d <= 10) return;
    const D = d + (e.gap || 0);
    t.motion = { vx: (dx / D) * e.speed, vy: (dy / D) * e.speed, t: d / e.speed, forced: true, fly: true }; t.path = null;
  },
  summon(e, ctx) {
    const c = ctx.caster, w = ctx.world, n = R(ctx, e.count), sc = e.scale ? R(ctx, e.scale) : 1, o = e.at === 'point' ? ctx.point : c;
    for (let i = 0; i < n; i++) {
      const a = c.facing + (i - (n - 1) / 2) * 0.7, r = e.at === 'point' ? 0 : 130;
      const p = w.nav.nearestWalkable(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r);
      const u = w.spawn(UNITS[e.unit], c.team, p.x, p.y, { owner: c, expires: w.time + R(ctx, e.duration), scale: sc, facing: c.facing });
      w.fx({ t: 'burst', x: u.x, y: u.y, r: 90, color: ctx.color });
    }
  },
  zone(e, ctx) {
    const w = ctx.world, p = e.follow ? ctx.caster : (e.at === 'caster' ? { x: ctx.caster.x, y: ctx.caster.y } : { x: ctx.point.x, y: ctx.point.y });
    w.zones.push({ x: p.x, y: p.y, radius: R(ctx, e.radius), until: w.time + R(ctx, e.duration), dur: R(ctx, e.duration), interval: e.interval, next: w.time + 0.05, ctx, e, follow: e.follow ? ctx.caster : null, color: ctx.color, team: ctx.team, id: ++w.zoneId });
  },
  chain(e, ctx) {
    const w = ctx.world, hit = new Set(), n = R(ctx, e.bounces), f = enemyOf(ctx);
    const bounce = (i, from, cur) => {
      if (!cur || cur.dead) return;
      w.fx({ t: 'bolt', x: from.x, y: from.y, x2: cur.x, y2: cur.y, color: ctx.color });
      hit.add(cur.id); runEffects(e.effects, { ...ctx, target: cur });
      if (i + 1 >= n) return;
      let best = null, bd = 1e18;
      for (const u of w.unitsIn(cur.x, cur.y, e.range, f)) { if (hit.has(u.id) || !w.canSee(ctx.team, u)) continue; const d = (u.x - cur.x) ** 2 + (u.y - cur.y) ** 2; if (d < bd) { bd = d; best = u; } }
      if (best) { const pos = { x: cur.x, y: cur.y }; w.after(0.12, () => bounce(i + 1, pos, best)); }
    };
    bounce(0, ctx.caster, ctx.target);
  },
  multistrike(e, ctx) {
    const c = ctx.caster, w = ctx.world, n = R(ctx, e.count), bonus = R(ctx, e.bonus);
    c.addMod({ id: 'multistrike', name: ctx.def.name, flags: ['invuln', 'busy', 'phased'] }, c, n * e.interval + 0.05);
    let last = ctx.target;
    for (let i = 0; i < n; i++) w.after(i * e.interval, () => {
      if (c.dead) return;
      const list = w.unitsIn(c.x, c.y, e.radius, u => enemyOf(ctx)(u) && w.canSee(c.team, u));
      if (!list.length) return;
      const heroes = list.filter(u => u.isHero), pool = heroes.length && w.rng() < 0.7 ? heroes : list, t = pool[(w.rng() * pool.length) | 0], a = w.rng() * 6.283, g = t.radius + c.radius + 8;
      w.fx({ t: 'bolt', x: c.x, y: c.y, x2: t.x, y2: t.y, color: ctx.color });
      c.teleport(t.x + Math.cos(a) * g, t.y + Math.sin(a) * g); c.facing = Math.atan2(t.y - c.y, t.x - c.x);
      c.anim.attack = w.time; c.anim.attackDur = 0.15;
      w.resolveAttack(c, t, 1, false, bonus); last = t;
    });
    w.after(n * e.interval + 0.06, () => { if (!c.dead && last && !last.dead && c.order.t === 'idle') c.order = { t: 'attack', target: last }; });
  },
  execute(e, ctx) {
    const t = ctx.target, w = ctx.world; if (!t || t.dead) return;
    if (t.hp <= R(ctx, e.threshold)) { w.fx({ t: 'burst', x: t.x, y: t.y, r: 200, color: 0xff2020 }); w.damage(ctx.caster, t, t.hp + 99999, 'pure', { spell: true, noAmp: true }); if (t.dead && ctx.inst) ctx.inst.cd = 0; }
    else w.damage(ctx.caster, t, R(ctx, e.damage), 'pure', { spell: true, noAmp: true });
  },
  randomEnemies(e, ctx) {
    const c = ctx.caster, w = ctx.world, list = w.unitsIn(c.x, c.y, e.radius, u => enemyOf(ctx)(u) && w.canSee(c.team, u));
    for (let i = 0; i < e.count && list.length; i++) {
      const t = list.splice((w.rng() * list.length) | 0, 1)[0];
      w.fx({ t: 'skybeam', x: t.x, y: t.y, color: ctx.color });
      runEffects(e.effects, { ...ctx, target: t, point: { x: t.x, y: t.y } });
    }
  },
  allHeroes(e, ctx) {
    for (const h of ctx.world.heroes) if (!h.dead && (e.team === 'ally') === (h.team === ctx.team)) { ctx.world.fx({ t: 'ring', x: h.x, y: h.y, r: 200, color: ctx.color, ally: true }); runEffects(e.effects, { ...ctx, target: h }); }
  },
};
