// Unit: stats, modifiers, orders, movement (with turn rate), attacks (BAT / attack point) and casting.
import { C, TEAM, angDiff, clamp } from '../data/constants.js';
import { R, levelValues, abilityStat, makeCtx, runEffects, resolveMod } from './abilities.js';

let NEXT_ID = 1;
const IDLE = () => ({ t: 'idle' });
const BUILDINGS = { tower: 1, barracks: 1, core: 1, fountain: 1 };
const STRONG = { stun: 1, hex: 1, sleep: 1 };   // only a strong dispel removes these

export class Unit {
  constructor(world, def, team, x, y, o = {}) {
    this.world = world; this.id = NEXT_ID++; this.def = def; this.kind = def.kind; this.team = team;
    this.x = this.px = x; this.y = this.py = y; this.facing = o.facing ?? (team === 0 ? -0.78 : 2.36);
    this.radius = def.radius; this.isHero = def.kind === 'hero'; this.isBuilding = !!BUILDINGS[def.kind];
    this.noSpell = def.kind === 'ward' || def.kind === 'courier';   // ignored by spells, auras and auto-targeting
    this.queue = []; this.backT = 0; this.disjoint = -1;
    this.level = 1; this.xp = 0; this.skillPoints = 0; this.spareAttr = 0;
    this.mods = []; this.flags = {}; this.stats = {}; this.crits = []; this.onHits = []; this.auras = [];
    this.abilities = (def.abilities || []).map((a, i) => ({ def: a, level: 0, cd: 0, slot: i }));
    this.items = [null, null, null, null, null, null];
    this.order = IDLE(); this.path = null; this.atkCd = 0; this.atkWind = -1; this.cast = null; this.channel = null; this.motion = null;
    this.dead = false; this.owner = o.owner || null; this.expires = o.expires || 0;
    this.hpScale = o.hpScale ?? o.scale ?? 1; this.dmgScale = o.dmgScale ?? o.scale ?? 1; this.goldScale = o.goldScale ?? 1;
    this.anim = { attack: -9, attackDur: 0.3, cast: -9, hit: -9, spawn: world.time };
    this.vis = [true, true]; this.lastHeroDmg = -99; this.lastDmgTime = -99; this.moving = false;
    this.recalc(); this.hp = this.stats.maxHp; this.mana = this.stats.maxMana;
  }

  // ------------------------------------------------------------ stats
  recalc() {
    const d = this.def, a = {}, g = k => a[k] || 0;
    let mrM = 1, evM = 1, missM = 1;
    const crits = [], onHits = [], auras = [], flags = {};
    const add = (st, ctx, mult = 1) => {
      for (const k in st) {
        const v = (ctx ? R(ctx, st[k]) : st[k]) * mult;
        if (k === 'mr') mrM *= 1 - v; else if (k === 'evasion') evM *= 1 - v; else if (k === 'miss') missM *= 1 - v; else a[k] = (a[k] || 0) + v;
      }
    };
    const passive = (p, inst, ctx) => {
      if (p.stats) add(p.stats, ctx);
      if (p.crit) crits.push({ chance: R(ctx, p.crit.chance), mult: R(ctx, p.crit.mult) });
      if (p.onHit) onHits.push({ inst, spec: p.onHit });
      if (p.aura) auras.push({ inst, spec: p.aura });
    };
    for (const ab of this.abilities) if (ab.level > 0 && ab.def.passive) passive(ab.def.passive, ab, { v: levelValues(ab.def, ab.level), caster: this });
    let boots = false;
    for (const it of this.items) if (it) {
      const idf = it.item;
      if (idf.stats) {
        let st = idf.stats;
        if (idf.boots) { if (boots) st = { ...st, ms: 0 }; boots = true; }
        if ((idf.rangedOnly && d.melee) || (idf.meleeOnly && !d.melee)) st = { ...st, range: 0, cleave: 0 };
        add(st);
      }
      if (idf.passive) passive(idf.passive, it, { v: {}, caster: this });
    }
    for (const m of this.mods) { if (m.stats) add(m.stats, null, m.stacks || 1); if (m.flags) for (const f of m.flags) flags[f] = true; }
    if (this.protected || d.invulnerable) flags.invuln = true;
    if (d.invisible) flags.invis = true;
    if (d.flying || this.noSpell) flags.phased = true;
    const s = this.stats, prevHp = s.maxHp, prevMana = s.maxMana;
    let dmgBase = 0, ias = C.IAS_BASE + g('ias'), mrBase = d.mr || 0;
    if (this.isHero) {
      const L = this.level - 1, sp = this.spareAttr * C.ATTR_BONUS_PER_SPARE_LEVEL + g('all');
      s.str = d.str + d.strGain * L + g('str') + sp; s.agi = d.agi + d.agiGain * L + g('agi') + sp; s.int = d.int + d.intGain * L + g('int') + sp;
      s.maxHp = C.HP_BASE + s.str * C.HP_PER_STR + g('hp');
      s.hpRegen = d.hpRegen + s.str * C.HP_REGEN_PER_STR + g('hp_regen');
      s.maxMana = C.MANA_BASE + s.int * C.MANA_PER_INT + g('mana');
      s.manaRegen = d.manaRegen + s.int * C.MANA_REGEN_PER_INT + g('mana_regen');
      s.armor = d.armor + s.agi * C.ARMOR_PER_AGI + g('armor');
      ias += s.agi * C.IAS_PER_AGI; dmgBase = s[d.primary] * C.DMG_PER_PRIMARY;
      mrBase = 1 - (1 - C.MAGIC_RESIST_BASE) * (1 - s.int * C.MAGIC_RESIST_PER_INT);
      s.spellAmp = s.int * C.SPELL_AMP_PER_INT + g('spell_amp');
    } else {
      s.maxHp = d.hp * this.hpScale + g('hp'); s.hpRegen = (d.hpRegen || 0) + g('hp_regen'); s.maxMana = d.mana || 0; s.manaRegen = 0;
      s.armor = d.armor + g('armor'); s.spellAmp = g('spell_amp');
    }
    s.hpRegen += s.maxHp * g('hp_regen_pct'); s.manaRegen += s.maxMana * g('mana_regen_pct');
    s.magicResist = 1 - (1 - mrBase) * mrM;
    s.dmgMin = (d.dmg[0] * this.dmgScale + dmgBase + g('dmg')) * (1 + g('dmg_pct'));
    s.dmgMax = (d.dmg[1] * this.dmgScale + dmgBase + g('dmg')) * (1 + g('dmg_pct'));
    s.ias = clamp(ias, C.IAS_MIN, C.IAS_MAX);
    s.attackInterval = d.bat / (s.ias / 100); s.attackPoint = d.attackPoint / (s.ias / 100);
    s.ms = d.ms ? clamp((d.ms + g('ms')) * (1 + g('ms_pct')), C.MS_MIN, C.MS_MAX) : 0;
    s.range = d.range + g('range'); s.turnRate = d.turnRate;
    s.evasion = 1 - evM; s.miss = 1 - missM; s.lifesteal = g('lifesteal'); s.cleave = g('cleave'); s.reflect = g('reflect');
    s.statusRes = Math.min(C.STATUS_RES_MAX, g('status_res')); s.cdr = Math.min(0.6, g('cdr')); s.multishot = g('multishot'); s.multishotMult = g('multishot_mult') || 0.5; s.dmgTaken = 1 + g('dmg_taken');
    this.crits = crits; this.onHits = onHits; this.auras = auras; this.flags = flags;
    if (prevHp && !this.dead) { if (s.maxHp !== prevHp) this.hp = Math.max(1, (this.hp / prevHp) * s.maxHp); if (prevMana && s.maxMana !== prevMana) this.mana = (this.mana / prevMana) * s.maxMana; }
  }

  addMod(m, src, duration) {
    const w = this.world;
    if (m.debuff && src && src.team !== this.team) {
      if (this.flags.mimmune || this.flags.invuln || this.isBuilding || this.noSpell) return null;
      if (!m.aura) duration *= 1 - this.stats.statusRes;
    }
    let ex = this.mods.find(x => x.id === m.id);
    if (ex) { ex.expires = Math.max(ex.expires, w.time + duration); ex.src = src; if (m.shield != null) ex.shield = m.shield; if (m.stats) ex.stats = m.stats; if (m.dps != null) ex.dps = m.dps; this.recalc(); return ex; }
    ex = { ...m, src, expires: w.time + duration, applied: w.time, total: duration, acc: 0 };
    this.mods.push(ex); this.recalc();
    return ex;
  }
  removeMods(pred) { const n = this.mods.length; this.mods = this.mods.filter(m => !pred(m)); if (this.mods.length !== n) this.recalc(); }
  // basic dispel removes slows, roots, silences and damage-over-time; strong dispel also removes stuns, hexes and sleeps
  dispel(kind = 'basic', debuffs = true) { this.removeMods(m => !m.aura && !!m.debuff === debuffs && m.dispel !== 'none' && (kind === 'strong' || !(m.flags && m.flags.some(f => STRONG[f])))); }
  breakInvis() { if (this.flags.invis && !this.def.invisible) this.removeMods(m => m.flags && m.flags.includes('invis')); }
  // teleporting disjoints every tracking projectile already in flight
  teleport(x, y) { const p = this.world.nav.nearestWalkable(x, y); this.x = this.px = p.x; this.y = this.py = p.y; this.path = null; this.teleported = this.world.tick; this.disjoint = ++this.world.seq; }

  // ------------------------------------------------------------ hero progression
  xpToNext() { return this.level >= C.MAX_LEVEL ? Infinity : C.XP_TABLE[this.level - 1]; }
  gainXp(v) {
    if (!this.isHero || this.level >= C.MAX_LEVEL) return;
    this.xp += v;
    while (this.level < C.MAX_LEVEL && this.xp >= this.xpToNext()) {
      this.xp -= this.xpToNext(); this.level++; this.skillPoints++;
      if (!this.abilities.some(a => this.canLevel(a, true))) { this.skillPoints--; this.spareAttr++; }
      this.recalc(); this.world.emit({ t: 'levelup', unit: this });
    }
  }
  canLevel(ab, ignorePoints) {
    if (!ignorePoints && this.skillPoints <= 0) return false;
    if (ab.level >= ab.def.maxLevel) return false;
    return ab.def.ult ? this.level >= 6 * (ab.level + 1) : this.level >= ab.level * 2 + 1;
  }
  levelUp(slot) { const ab = this.abilities[slot]; if (!ab || !this.canLevel(ab)) return false; ab.level++; this.skillPoints--; this.recalc(); return true; }

  // ------------------------------------------------------------ orders
  // A direct order replaces everything and cancels any backswing or channel (animation cancelling).
  // A queued order (shift) waits for the current action, its backswing and earlier queued orders.
  setOrder(o, queued) {
    if (queued && ((this.order.t !== 'idle' && !this.order.auto) || this.queue.length || this.channel || this.cast || this.motion || this.backT > 0)) { if (this.queue.length < 16) this.queue.push(o); return; }
    this.queue.length = 0; this.order = o; this.path = null; this.atkWind = -1; this.cast = null; this.backT = 0; if (this.channel) this.endChannel(true);
  }
  done() { this.order = this.queue.shift() || IDLE(); this.path = null; this.atkWind = -1; this.cast = null; }
  canDeny(t) { return this.isHero && t !== this && !t.flags.invuln && ((t.kind === 'creep' && t.hp < t.stats.maxHp * C.DENY_HP_PCT) || (t.kind === 'tower' && t.hp < t.stats.maxHp * C.TOWER_DENY_HP_PCT)); }
  manaCost(inst) { return abilityStat(inst.def, 'manaCost', inst.level || 1); }
  castRange(inst) { return abilityStat(inst.def, 'castRange', inst.level || 1); }
  castError(inst) {
    const def = inst.def, f = this.flags;
    if (this.dead) return 'dead';
    if (!def.isItem && inst.level <= 0) return 'Not learned';
    if (def.type === 'passive') return 'Passive';
    if (inst.cd > 0) return 'On cooldown';
    if (this.mana < this.manaCost(inst)) return 'Not enough mana';
    if (f.stun || f.sleep || f.hex || f.busy) return 'Disabled';
    if (f.silence && !def.isItem) return 'Silenced';
    if (def.lockAfterDamage && this.world.time - this.lastHeroDmg < def.lockAfterDamage) return 'Recently damaged';
    return null;
  }
  // returns null on success or an error string
  issueCast(inst, target, point, queued) {
    const err = this.castError(inst); if (err) return err;
    const def = inst.def;
    if (def.type === 'unit') {
      if (!target || target.dead) return 'No target';
      const ally = target.team === this.team;
      if (def.team === 'enemy' && ally) return 'Must target an enemy';
      if (def.team === 'ally' && !ally) return 'Must target an ally';
      if (target.isBuilding) return 'Cannot target structures';
      if (!ally && target.flags.mimmune) return 'Target is spell immune';
    }
    if (def.type === 'none' && def.instant) { this.execute(inst, null, null); return null; }
    this.setOrder({ t: 'cast', inst, target, point: point ? { x: point.x, y: point.y } : null }, queued);
    return null;
  }
  execute(inst, target, point) {
    const def = inst.def, lvl = inst.level || 1, w = this.world;
    this.mana -= this.manaCost(inst); inst.cd = abilityStat(def, 'cooldown', lvl) * (1 - this.stats.cdr);
    if (inst.item) (this.cdUntil ||= {})[inst.item.id] = w.time + inst.cd;   // item cooldowns follow the hero, not the copy
    this.breakInvis(); this.anim.cast = w.time;
    const ctx = makeCtx(w, this, def, lvl, target, point, inst);
    w.emit({ t: 'cast', unit: this, def });
    runEffects(def.effects, ctx);
    if (def.channel) this.channel = { ctx, spec: def.channel, t: 0, next: 0 };
    if (inst.charges != null && --inst.charges <= 0) { const i = this.items.indexOf(inst); if (i >= 0) { this.items[i] = null; this.recalc(); } }
  }
  endChannel(interrupted) { const ch = this.channel; this.channel = null; if (ch && !interrupted) runEffects(ch.spec.endEffects, ch.ctx); }

  validTarget(t, auto) {
    if (!t || t.dead) return false;
    if (t.team === this.team) return !auto && this.canDeny(t);
    if (!this.world.canSee(this.team, t)) return false;
    if (auto) {
      if (t.flags.invuln || t.noSpell) return false;
      const r = this.def.ms ? this.def.acquire + 350 : this.stats.range + 60;
      if (Math.hypot(t.x - this.x, t.y - this.y) - t.radius > r) return false;
    }
    return true;
  }
  // Towers pick by priority: (0) units attacking an allied hero, (1) units attacking the tower, (2) units attacking
  // any ally, (3) nearest non-hero unit, (4) nearest hero. Everything else simply takes the nearest enemy.
  acquire(range = this.def.acquire, neutrals = false) {
    if (this.team === TEAM.NEUTRAL) return null;
    const w = this.world, tower = this.kind === 'tower' || this.kind === 'fountain', creep = this.kind === 'creep'; let best = null, bd = 1e18;
    for (const u of w.unitsIn(this.x, this.y, range + 120)) {
      if (u.dead || u.team === this.team || u.flags.invuln || u.noSpell || !w.canSee(this.team, u)) continue;
      if (u.team === TEAM.NEUTRAL && !neutrals && !creep) continue;
      let d = Math.hypot(u.x - this.x, u.y - this.y) - u.radius;
      if (d > range) continue;
      if (tower) { const at = u.order.target, pr = at && !at.dead && at.team === this.team ? (at.isHero ? 0 : at === this ? 1 : 2) : u.isHero ? 4 : 3; d += pr * 10000; }
      else if (u.isBuilding) d += 300;
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }

  // ------------------------------------------------------------ per-tick
  update(dt) {
    const w = this.world, s = this.stats;
    this.moving = false;
    if (this.dead) return;
    if (this.hp < s.maxHp) this.hp = Math.min(s.maxHp, this.hp + s.hpRegen * dt);
    if (this.mana < s.maxMana) this.mana = Math.min(s.maxMana, this.mana + s.manaRegen * dt);
    this.atkCd -= dt;
    for (const ab of this.abilities) if (ab.cd > 0) ab.cd -= dt;
    if (this.isHero) for (const it of this.items) if (it && it.cd > 0) it.cd -= dt;
    if (this.mods.length) { this.tickMods(dt); if (this.dead) return; }
    if (this.expires && w.time >= this.expires) { w.kill(this, null); return; }
    if (this.auras.length && w.tick % 15 === this.id % 15) this.pulseAuras();
    if (this.motion) { this.updateMotion(dt); return; }
    const f = this.flags;
    if (f.stun || f.sleep || f.busy) { this.atkWind = -1; this.cast = null; if (this.channel && !f.busy) this.endChannel(true); return; }
    if (this.channel) { const ch = this.channel; while (ch.next <= ch.t && ch.next < ch.spec.duration) { runEffects(ch.spec.effects, ch.ctx); ch.next += ch.spec.interval; } ch.t += dt; if (ch.t >= ch.spec.duration) this.endChannel(false); return; }
    if (this.brain) this.brain.update(dt); else if (!this.isHero) this.think();
    this.runOrder(dt);
  }
  tickMods(dt) {
    const w = this.world; let expired = false;
    for (const m of this.mods.slice()) {
      if (m.dps || m.hps || m.mps) {
        m.acc += dt;
        if (m.acc >= 0.5) {
          m.acc -= 0.5;
          if (m.hps) w.heal(m.src, this, m.hps * 0.5, true);
          if (m.mps) this.mana = Math.min(this.stats.maxMana, this.mana + m.mps * 0.5);
          if (m.dps) { w.damage(m.src, this, m.dps * 0.5, m.dtype || 'magic', { dot: true }); if (this.dead) return; }
        }
      }
      if (w.time >= m.expires) expired = true;
    }
    if (expired) { this.mods = this.mods.filter(m => w.time < m.expires); this.recalc(); }
  }
  pulseAuras() {
    const w = this.world;
    for (const a of this.auras) {
      const sp = a.spec, ctx = { v: a.inst.item ? {} : levelValues(a.inst.def, a.inst.level), caster: this, color: a.inst.item ? 0xffe0a0 : a.inst.def.color };
      const mod = resolveMod(ctx, { ...sp.mod, aura: true });
      for (const u of w.unitsIn(this.x, this.y, sp.radius)) {
        if (u.dead || u.isBuilding) continue;
        if (sp.team === 'ally' ? u.team !== this.team : (u.team === this.team || u.flags.invuln)) continue;
        u.addMod(mod, this, 0.8);
      }
    }
  }
  updateMotion(dt) {
    const m = this.motion, w = this.world;
    if (m.target) {
      const t = m.target; if (t.dead) return this.endMotion(false);
      const dx = t.x - this.x, dy = t.y - this.y, d = Math.hypot(dx, dy) || 1, gap = t.radius + this.radius + 10;
      this.facing = Math.atan2(dy, dx);
      if (d <= gap + m.speed * dt) return this.endMotion(true);
      m.vx = (dx / d) * m.speed; m.vy = (dy / d) * m.speed;
    }
    const nx = this.x + m.vx * dt, ny = this.y + m.vy * dt;
    if (!m.fly && !w.nav.walkable(nx, ny)) return this.endMotion(true);
    if (nx < 100 || ny < 100 || nx > C.MAP - 100 || ny > C.MAP - 100) return this.endMotion(true);
    this.x = nx; this.y = ny; m.t -= dt; this.moving = true;
    if (m.effects) {
      const half = (m.width || 120) / 2;
      for (const u of w.unitsIn(this.x, this.y, half + 80)) {
        if (u.dead || u.team === this.team || u.isBuilding || u.flags.invuln || m.hit.has(u.id)) continue;
        if (Math.hypot(u.x - this.x, u.y - this.y) > half + u.radius) continue;
        m.hit.add(u.id); runEffects(m.effects, { ...m.ctx, target: u });
        if (m.stopOnHit) return this.endMotion(true);
      }
    }
    if (m.t <= 0) this.endMotion(true);
  }
  endMotion(done) {
    const m = this.motion; this.motion = null; if (!m) return;
    const p = this.world.nav.nearestWalkable(this.x, this.y); this.x = p.x; this.y = p.y; this.path = null;
    if (done && m.endEffects && !this.dead) runEffects(m.endEffects, m.ctx);
  }

  // simple behaviours for non-hero units
  think() {
    const w = this.world, o = this.order;
    if (w.tick % 8 !== this.id % 8) return;
    if (this.kind === 'summon') {
      if (o.t === 'idle' && this.owner && !this.owner.dead && this.def.ms) {
        const d = Math.hypot(this.owner.x - this.x, this.owner.y - this.y);
        if (d > 420) this.order = { t: 'amove', x: this.owner.x, y: this.owner.y };
      } else if (o.t === 'amove' && !o.target && this.owner) { o.x = this.owner.x; o.y = this.owner.y; }
    } else if (this.kind === 'neutral' || this.kind === 'boss') {
      const home = this.home, dh = Math.hypot(home.x - this.x, home.y - this.y);
      if (o.t === 'attack') {
        if (!this.aggroAt) this.aggroAt = w.time;
        const far = dh > (this.kind === 'boss' ? 700 : C.NEUTRAL_LEASH_DIST), bored = w.time - this.aggroAt > C.NEUTRAL_LEASH_TIME && w.time - this.lastDmgTime > 2.5;
        if (far || bored || !this.validTarget(o.target)) { this.order = { t: 'move', x: home.x, y: home.y }; this.path = null; this.atkWind = -1; this.aggroAt = 0; this.noAggroUntil = w.time + 1.5; }
      } else if (o.t === 'idle') {
        this.aggroAt = 0;
        if (dh > 60) this.order = { t: 'move', x: home.x, y: home.y };
        else if (this.hp < this.stats.maxHp && w.time - this.lastDmgTime > 4) this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * 0.08);
      }
    }
  }

  runOrder(dt) {
    const w = this.world, slot = w.tick % 6 === this.id % 6;
    if (this.backT > 0) { this.backT -= dt; return; }          // finishing an attack or cast animation
    const o = this.order;
    switch (o.t) {
      case 'idle':
        if (this.queue.length) { this.done(); break; }
        if (slot && this.def.dmg[1] > 0 && !this.flags.invis && this.team !== TEAM.NEUTRAL && !(this.isHero && (this.autoAttack === 0 || (this.autoAttack === 1 && o.noAuto)))) { const t = this.acquire(); if (t) this.order = { t: 'attack', target: t, auto: true }; }
        break;
      case 'hold':
        if (o.target && (!this.validTarget(o.target, true) || Math.hypot(o.target.x - this.x, o.target.y - this.y) - o.target.radius > this.stats.range + 60)) o.target = null;
        if (!o.target && slot) o.target = this.acquire(this.stats.range + 30);
        if (o.target) this.attackStep(o.target, dt, true);
        break;
      case 'move': if (this.moveTo(o.x, o.y, dt)) this.done(); break;
      case 'amove': case 'lane':
        if (o.target && (!this.validTarget(o.target, true) || (o.aggroUntil && w.time > o.aggroUntil))) { o.target = null; o.aggroUntil = 0; this.atkWind = -1; this.path = null; }
        if (!o.target && slot) { o.target = this.acquire(this.def.acquire, o.t === 'amove' && this.isHero); if (o.target) this.path = null; }
        if (o.target) { this.attackStep(o.target, dt); break; }
        if (o.t === 'lane') { const wp = o.wps[o.i]; if (this.moveTo(wp.x, wp.y, dt, 220) && o.i < o.wps.length - 1) { o.i++; this.path = null; } }
        else if (this.moveTo(o.x, o.y, dt)) this.done();
        break;
      case 'attack':
        if (!this.validTarget(o.target, o.auto)) { this.done(); break; }
        this.attackStep(o.target, dt);
        break;
      case 'cast': this.castStep(dt); break;
    }
  }

  turnToward(a, dt) {
    const diff = angDiff(a, this.facing), mt = this.stats.turnRate * dt;
    if (Math.abs(diff) <= mt) { this.facing = a; return true; }
    this.facing += Math.sign(diff) * mt;
    return Math.abs(diff) - mt <= C.ATTACK_ANGLE;
  }
  stepToward(tx, ty, dt) {
    const dx = tx - this.x, dy = ty - this.y, d = Math.hypot(dx, dy);
    if (d < 1) return true;
    const a = Math.atan2(dy, dx), diff = angDiff(a, this.facing), mt = this.stats.turnRate * dt;
    if (Math.abs(diff) <= mt) this.facing = a; else this.facing += Math.sign(diff) * mt;
    if (Math.abs(angDiff(a, this.facing)) > C.MOVE_ANGLE) return false;
    const step = Math.min(this.stats.ms * dt, d), nav = this.world.nav;
    let nx = this.x + (dx / d) * step, ny = this.y + (dy / d) * step;
    if (!this.flags.phased && !nav.walkable(nx, ny)) {
      if (nav.walkable(nx, this.y)) ny = this.y; else if (nav.walkable(this.x, ny)) nx = this.x; else { this.path = null; return false; }
    }
    this.x = nx; this.y = ny; this.moving = true;
    return step >= d - 0.5;
  }
  // returns true once arrived (or when the path is exhausted)
  moveTo(x, y, dt, arrive = 14) {
    const d = Math.hypot(x - this.x, y - this.y);
    if (d <= arrive) return true;
    if (this.flags.root || !this.stats.ms) return false;
    const w = this.world;
    if (!this.path || Math.abs(this.pgx - x) + Math.abs(this.pgy - y) > 70) {
      if (w.time < (this.nextPath || 0)) { if (!this.path) return false; }
      else { this.path = this.flags.phased ? [{ x, y }] : w.nav.findPath(this.x, this.y, x, y); this.pgx = x; this.pgy = y; this.nextPath = w.time + 0.25 + (this.id % 5) * 0.02; }
    }
    const wp = this.path[0];
    if (!wp) { this.path = null; return true; }
    if (this.stepToward(wp.x, wp.y, dt) && this.path) { this.path.shift(); if (!this.path.length) { this.path = null; return true; } }
    return false;
  }
  attackStep(t, dt, noMove) {
    const s = this.stats, f = this.flags, d = Math.hypot(t.x - this.x, t.y - this.y) - t.radius;
    if (d > s.range + C.ATTACK_RANGE_BUFFER + (this.atkWind >= 0 ? 160 : 0)) { this.atkWind = -1; if (!noMove) this.moveTo(t.x, t.y, dt, 0); return; }
    if (f.disarm || f.hex) { this.atkWind = -1; return; }
    if (!this.turnToward(Math.atan2(t.y - this.y, t.x - this.x), dt)) return;
    if (this.atkWind < 0) { if (this.atkCd > 0) return; this.atkWind = 0; this.anim.attack = this.world.time; this.anim.attackDur = s.attackPoint; if (this.isHero) this.world.onAttackStart(this, t); }
    this.atkWind += dt;
    if (this.atkWind >= s.attackPoint) {
      this.atkWind = -1; this.atkCd = s.attackInterval - s.attackPoint;
      this.backT = (this.def.backswing || 0) / (s.ias / 100);   // recovery: the unit will not chase or act until it ends or a new order cancels it
      this.launchAttack(t);
    }
  }
  launchAttack(t) {
    const w = this.world, d = this.def;
    this.breakInvis();
    if (d.projSpeed) w.projectiles.push({ kind: 'attack', born: ++w.seq, x: this.x, y: this.y, target: t, speed: d.projSpeed, src: this, team: this.team, color: d.color ?? (this.team === 0 ? 0xffd070 : this.team === 1 ? 0xb080ff : 0xa0e0a0), size: this.isHero ? 20 : this.kind === 'tower' || this.kind === 'fountain' ? 30 : 13 });
    else w.resolveAttack(this, t);
    if (this.stats.multishot > 0 && d.projSpeed) {
      let n = this.stats.multishot;
      for (const u of w.unitsIn(this.x, this.y, this.stats.range + 100)) {
        if (n <= 0) break;
        if (u === t || !this.validTarget(u, true) || u.isBuilding || u.team === TEAM.NEUTRAL && t.team !== TEAM.NEUTRAL) continue;
        if (Math.hypot(u.x - this.x, u.y - this.y) - u.radius > this.stats.range + 40) continue;
        n--; w.projectiles.push({ kind: 'attack', born: ++w.seq, x: this.x, y: this.y, target: u, speed: d.projSpeed, src: this, team: this.team, color: d.color, size: 14, mult: this.stats.multishotMult, secondary: true });
      }
    }
  }
  castStep(dt) {
    const o = this.order, inst = o.inst, def = inst.def, w = this.world;
    if (this.castError(inst)) { this.done(); return; }
    if (def.type === 'unit') {
      const t = o.target;
      if (!t || t.dead || (t.team !== this.team && (!w.canSee(this.team, t) || t.flags.mimmune))) { this.done(); return; }
      o.point = { x: t.x, y: t.y };
    }
    if (def.type !== 'none') {
      const range = this.castRange(inst), dx = o.point.x - this.x, dy = o.point.y - this.y, d = Math.hypot(dx, dy) - (def.type === 'unit' && o.target !== this ? o.target.radius : 0);
      if (d > range + (this.cast ? 250 : 5)) {
        if (def._clamp === undefined) def._clamp = def.type === 'point' && def.effects.some(e => (e.op === 'dash' && e.toPoint) || (e.op === 'blink' && !e.behindTarget));
        if (def._clamp) { const k = range / (d || 1); o.point = { x: this.x + dx * k, y: this.y + dy * k }; }
        else { this.cast = null; this.moveTo(o.point.x, o.point.y, dt, 0); return; }
      }
      if (!def.noTurn && o.target !== this && d > 1 && !this.turnToward(Math.atan2(dy, dx), dt)) return;
    }
    if (!this.cast) { this.cast = { t: 0 }; this.anim.cast = w.time; }
    this.cast.t += dt;
    if (this.cast.t >= def.castPoint) {
      const t = o.target, point = o.point;
      if (def.type === 'unit' && t && t.team !== this.team && !def.isItem && !this.queue.length) { this.order = { t: 'attack', target: t }; this.cast = null; this.path = null; } else this.done();
      this.execute(inst, t, point);
      if (!this.channel && !this.motion) this.backT = def.castBackswing ?? C.CAST_BACKSWING;
    }
  }
}
