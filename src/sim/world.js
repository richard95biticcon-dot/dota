// World: owns every entity and all game rules (waves, economy, kills, vision, shop, victory).
import { C, TEAM, armorMult, makeRng, respawnTime } from '../data/constants.js';
import { buildMap } from '../data/map.js';
import { UNITS, CAMPS, RUNES, BOSS_BUFF } from '../data/units.js';
import { HERO_BY_ID } from '../data/heroes.js';
import { ITEM_BY_ID } from '../data/items.js';
import { Unit } from './unit.js';
import { runEffects, makeCtx } from './abilities.js';
import { BotBrain } from './ai.js';

const G = 400, GN = Math.ceil(C.MAP / G);
const LANES = ['top', 'mid', 'bot'];

export class World {
  constructor(cfg = {}) {
    this.cfg = cfg; this.rng = makeRng(cfg.seed ?? 1); this.headless = !!cfg.headless;
    this.map = buildMap(); this.nav = this.map.nav;
    this.time = 0; this.tick = 0; this.units = []; this.heroes = []; this.projectiles = []; this.zones = []; this.timers = []; this.events = []; this.zoneId = 0;
    this.grid = Array.from({ length: GN * GN }, () => []);
    this.score = [0, 0]; this.winner = -1; this.over = false; this.isDay = true;
    this.wave = 0; this.nextWave = C.FIRST_WAVE; this.nextRune = C.RUNE_FIRST;
    this.runes = this.map.runeSpots.map(p => ({ x: p.x, y: p.y, type: null }));
    this.camps = this.map.camps.map((c, i) => ({ ...c, id: i, units: [], next: C.NEUTRAL_FIRST }));
    this.boss = { unit: null, next: C.BOSS_FIRST, count: 0 };
    this.structs = [{}, {}]; this.barracksAlive = [{ top: true, mid: true, bot: true }, { top: true, mid: true, bot: true }];
    this.teamAI = [{ next: 0 }, { next: 0 }];
    this.difficulty = cfg.difficulty ?? 1;
    for (const s of this.map.structures) {
      const u = this.spawn(UNITS[s.type], s.team, s.x, s.y); u.lane = s.lane; u.stype = s.type;
      if (s.type !== 'fountain') this.nav.setCircle(s.x, s.y, u.radius + 30, 1);
      (this.structs[s.team][s.type] ||= []).push(u);
      if (s.type === 'core') this.structs[s.team].coreUnit = u; if (s.type === 'fountain') this.structs[s.team].fountainUnit = u;
    }
    this.updateProtection();
    const slots = [0, 0];
    for (const h of cfg.heroes || []) this.addHero(h, slots[h.team]++);
    this.rebuildGrid();
  }
  addHero(h, slot) {
    const f = this.map.fountains[h.team], a = slot * 1.26, sgn = h.team ? -1 : 1;
    const u = this.spawn(HERO_BY_ID[h.id], h.team, f.x + sgn * (260 + Math.cos(a) * 170), f.y - sgn * (260 + Math.sin(a) * 170));
    Object.assign(u, { gold: C.START_GOLD, goldEarned: C.START_GOLD, kills: 0, deaths: 0, assists: 0, lastHits: 0, streak: 0, heroDmg: 0, respawnAt: 0, damagers: new Map(), skillPoints: 1, isPlayer: !!h.player, lane: h.lane || 'mid', slot });
    u.name = u.def.name;
    if (!h.player || this.cfg.autoplay) u.brain = new BotBrain(this, u, u.lane, this.difficulty);
    this.heroes.push(u);
    return u;
  }
  spawn(def, team, x, y, o) { const u = new Unit(this, def, team, x, y, o); this.units.push(u); return u; }
  emit(e) { if (!this.headless) this.events.push(e); }
  fx(e) { if (!this.headless) { e.fx = true; this.events.push(e); } }
  announce(text, kind = 'info', team = -1) { this.emit({ t: 'announce', text, kind, team }); }
  after(delay, fn) { this.timers.push({ at: this.time + delay, fn }); }

  // ------------------------------------------------------------ spatial queries
  rebuildGrid() {
    for (const c of this.grid) c.length = 0;
    for (const u of this.units) if (!u.dead) { const cx = Math.min(GN - 1, Math.max(0, (u.x / G) | 0)), cy = Math.min(GN - 1, Math.max(0, (u.y / G) | 0)); this.grid[cy * GN + cx].push(u); }
  }
  unitsIn(x, y, r, pred) {
    const out = [], x0 = Math.max(0, ((x - r - 150) / G) | 0), x1 = Math.min(GN - 1, ((x + r + 150) / G) | 0), y0 = Math.max(0, ((y - r - 150) / G) | 0), y1 = Math.min(GN - 1, ((y + r + 150) / G) | 0);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) for (const u of this.grid[cy * GN + cx]) {
      const rr = r + u.radius; if ((u.x - x) ** 2 + (u.y - y) ** 2 <= rr * rr && (!pred || pred(u))) out.push(u);
    }
    return out;
  }
  canSee(team, u) { return u.team === team || team === TEAM.NEUTRAL || u.vis[team]; }
  visionOf(u) { return u.isHero ? (this.isDay ? C.VISION_DAY : C.VISION_NIGHT) : u.def.vision; }
  updateVision() {
    for (const u of this.units) {
      if (u.dead) continue;
      if (u.isBuilding) { u.vis[0] = u.vis[1] = true; continue; }
      const invis = u.flags.invis && !u.flags.revealed; let s0 = u.team === 0 || !!u.flags.revealed && !u.flags.invis, s1 = u.team === 1 || !!u.flags.revealed && !u.flags.invis;
      if (!(s0 && s1)) for (const o of this.unitsIn(u.x, u.y, 1900)) {
        if (o.dead || o.team > 1 || o.team === u.team) continue;
        if (o.team === 0 ? s0 : s1) continue;
        const d2 = (o.x - u.x) ** 2 + (o.y - u.y) ** 2, v = invis ? (o.def.truesight || 0) : this.visionOf(o);
        if (d2 <= v * v) { if (o.team === 0) s0 = true; else s1 = true; }
      }
      u.vis[0] = s0; u.vis[1] = s1;
    }
  }

  // ------------------------------------------------------------ combat
  resolveAttack(att, t, mult = 1, secondary = false, bonus = 0) {
    if (t.dead) return;
    const s = att.stats;
    if ((t.stats.evasion && this.rng() < t.stats.evasion) || (s.miss && this.rng() < s.miss)) { this.emit({ t: 'miss', unit: t }); return; }
    let dmg = s.dmgMin + (s.dmgMax - s.dmgMin) * this.rng() + bonus, crit = 0;
    for (const c of att.crits) if (c.mult > crit && this.rng() < c.chance) crit = c.mult;
    if (crit) dmg *= crit;
    if (t.isBuilding) dmg *= att.def.vsBuildings || (att.isHero ? C.HERO_BUILDING_DMG : 1);
    const dealt = this.damage(att, t, dmg * mult, 'physical', { attack: true, crit: crit > 0 });
    this.emit({ t: 'hit', unit: t, src: att });
    if (secondary || att.dead) return;
    if (s.lifesteal && !t.isBuilding && dealt > 0) this.heal(att, att, dealt * s.lifesteal, true);
    if (s.cleave && !att.def.projSpeed) for (const u of this.unitsIn(t.x, t.y, C.CLEAVE_RADIUS)) if (u !== t && !u.dead && u.team !== att.team && !u.isBuilding && !u.flags.invuln) this.damage(att, u, dmg * s.cleave, 'physical', {});
    if (!t.isBuilding) for (const h of att.onHits) {
      const sp = h.spec, inst = h.inst;
      if ((inst.hitReady || 0) > this.time) continue;
      const def = inst.item ? (inst.pdef ||= { values: {}, color: 0xffe0a0, name: inst.item.name }) : inst.def;
      const ctx = makeCtx(this, att, def, inst.level || 1, t, null, inst);
      if (this.rng() >= (typeof sp.chance === 'string' ? ctx.v[sp.chance.slice(1)] : sp.chance)) continue;
      if (sp.cooldown) inst.hitReady = this.time + sp.cooldown;
      if (!t.dead) runEffects(sp.effects, ctx);
    }
  }
  damage(src, t, amount, type, o = {}) {
    if (t.dead || !(amount > 0) || t.flags.invuln) return 0;
    const enemy = src && src.team !== t.team;
    if (type === 'magic') {
      if (t.flags.mimmune && enemy) return 0;
      amount *= 1 - t.stats.magicResist;
      if (src && !o.noAmp) amount *= 1 + (src.stats.spellAmp || 0);
    } else if (type === 'physical') amount *= armorMult(t.stats.armor);
    amount *= t.stats.dmgTaken;
    for (const m of t.mods) if (m.shield > 0) { const a = Math.min(m.shield, amount); m.shield -= a; amount -= a; if (m.shield <= 0) m.expires = 0; if (amount <= 0) return 0; }
    amount = Math.min(amount, t.hp + 1); t.hp -= amount; t.lastDmgTime = this.time; t.anim.hit = this.time;
    if (enemy) {
      const sh = src.owner || src;
      if (t.isHero) { if (sh.isHero) { t.lastHeroDmg = this.time; t.damagers.set(sh.id, this.time); sh.heroDmg += amount; } if (src.kind === 'tower') t.lastTowerHit = this.time; t.lastAttacker = src; }
      if (t.flags.sleep) t.removeMods(m => m.flags && m.flags.includes('sleep') && this.time - m.applied > 0.6);
      if ((t.kind === 'neutral' || t.kind === 'boss') && !src.isBuilding && !src.dead) {
        if (t.order.t !== 'attack') t.setOrder({ t: 'attack', target: src });
        if (t.camp) for (const m of t.camp.units) if (!m.dead && m.order.t !== 'attack') m.setOrder({ t: 'attack', target: src });
      }
      if (o.attack && t.isHero && src.isHero) for (const tw of this.structs[t.team].towers || []) if (!tw.dead && Math.hypot(tw.x - src.x, tw.y - src.y) <= tw.stats.range + src.radius && tw.order.target !== src) tw.order = { t: 'attack', target: src, auto: true };
      if (o.attack && t.stats.reflect > 0 && !src.isBuilding && !src.dead) this.damage(t, src, amount * t.stats.reflect, 'pure', { noAmp: true });
    }
    if (!this.headless && (t.isHero || (src && (src.owner || src).isHero))) this.events.push({ t: 'dmg', unit: t, amount, type, crit: o.crit, src, dot: o.dot });
    if (t.hp <= 0 && !t.dead) this.kill(t, src);
    return amount;
  }
  heal(src, t, amount, quiet) {
    if (t.dead || amount <= 0) return;
    const before = t.hp; t.hp = Math.min(t.stats.maxHp, t.hp + amount);
    if (!quiet && t.hp - before > 1) this.emit({ t: 'heal', unit: t, amount: t.hp - before });
  }
  giveGold(h, amount, from) {
    if (!h || !h.isHero) return;
    if (h.brain && !h.isPlayer) amount *= [0.85, 1, 1.15][this.difficulty] ?? 1;
    amount = Math.round(amount); h.gold += amount; h.goldEarned += amount;
    if (from) this.emit({ t: 'gold', unit: h, amount, x: from.x, y: from.y });
  }
  kill(u, src) {
    if (u.dead) return;
    u.dead = true; u.hp = 0; u.deathTime = this.time; u.mods = []; u.motion = null; u.channel = null; u.cast = null; u.order = { t: 'idle' }; u.atkWind = -1; u.recalc();
    const killer = src ? (src.owner || src) : null;
    this.emit({ t: 'death', unit: u, killer });
    if (u.isHero) return this.heroDeath(u, killer);
    if (u.isBuilding) return this.buildingDeath(u, killer);
    const enemyKill = killer && killer.team !== u.team;
    if (enemyKill && killer.isHero && u.def.gold && u.kind !== 'boss') { const g = u.def.gold; this.giveGold(killer, (g[0] + (g[1] - g[0]) * this.rng()) * u.goldScale, u); killer.lastHits++; }
    const xpTeam = u.team === TEAM.NEUTRAL ? (killer ? killer.team : -1) : 1 - u.team;
    if (u.def.xp && xpTeam >= 0 && xpTeam < 2) {
      const near = this.heroes.filter(h => !h.dead && h.team === xpTeam && (u.kind === 'boss' || Math.hypot(h.x - u.x, h.y - u.y) <= C.XP_RANGE));
      for (const h of near) h.gainXp((u.def.xp * (u.kind === 'boss' ? 1 : u.goldScale)) / (u.kind === 'boss' ? 1 : near.length));
    }
    if (u.kind === 'boss' && killer && killer.team < 2) {
      this.boss.unit = null; this.boss.next = this.time + C.BOSS_RESPAWN;
      for (const h of this.heroes) if (h.team === killer.team) { this.giveGold(h, u.def.gold[0], h.dead ? null : h); if (!h.dead) h.addMod({ ...BOSS_BUFF }, h, BOSS_BUFF.duration); }
      this.announce(`${['Dawn', 'Dusk'][killer.team]} has slain ${u.def.name}!`, 'boss', killer.team);
    }
  }
  heroDeath(u, killer) {
    const kt = 1 - u.team; u.deaths++; u.respawnAt = this.time + respawnTime(u.level); this.score[kt]++;
    const victimStreak = u.streak; u.streak = 0;
    let kh = killer && killer.isHero && killer.team === kt ? killer : null;
    let assists = this.heroes.filter(h => h.team === kt && h !== kh && this.time - (u.damagers.get(h.id) ?? -99) <= C.ASSIST_WINDOW);
    if (!kh && assists.length) { kh = assists.reduce((a, b) => (u.damagers.get(a.id) > u.damagers.get(b.id) ? a : b)); assists = assists.filter(h => h !== kh); }
    if (kh) { kh.kills++; kh.streak++; this.giveGold(kh, C.HERO_KILL_GOLD_BASE + C.HERO_KILL_GOLD_PER_LEVEL * u.level + Math.min(victimStreak, 8) * C.HERO_KILL_STREAK_GOLD, u); }
    for (const a of assists) { a.assists++; this.giveGold(a, (C.ASSIST_GOLD_BASE + C.ASSIST_GOLD_PER_LEVEL * u.level) / Math.sqrt(assists.length), a); }
    const xpH = this.heroes.filter(h => !h.dead && h.team === kt && (h === kh || assists.includes(h) || Math.hypot(h.x - u.x, h.y - u.y) <= C.XP_RANGE));
    for (const h of xpH) h.gainXp((C.HERO_KILL_XP_BASE + C.HERO_KILL_XP_PER_LEVEL * u.level) / xpH.length);
    u.damagers.clear();
    this.emit({ t: 'herokill', victim: u, killer: kh, by: killer, assists });
    if (kh && kh.streak >= 3) this.announce(`${kh.name} is on a ${kh.streak}-kill streak!`, 'streak', kh.team);
  }
  buildingDeath(u, killer) {
    this.nav.setCircle(u.x, u.y, u.radius + 30, 0);
    const et = 1 - u.team, tn = ['Dawn', 'Dusk'][u.team];
    if (u.kind === 'tower') { for (const h of this.heroes) if (h.team === et) this.giveGold(h, C.TOWER_GOLD[u.def.tier], h.dead ? null : h); this.announce(`${tn}'s ${u.def.name} (${u.lane}) has fallen!`, 'tower', et); }
    else if (u.kind === 'barracks') { this.barracksAlive[u.team][u.lane] = false; for (const h of this.heroes) if (h.team === et) this.giveGold(h, C.BARRACKS_GOLD, h.dead ? null : h); this.announce(`${tn}'s ${u.lane} Warhall is destroyed — Champions march!`, 'tower', et); }
    else if (u.kind === 'core') { this.over = true; this.winner = et; this.announce(`${['Dawn Covenant', 'Dusk Legion'][et]} is victorious!`, 'win', et); }
    this.updateProtection();
  }
  // structures deeper in a lane are invulnerable until the one in front falls
  updateProtection() {
    for (let t = 0; t < 2; t++) {
      const S = this.structs[t], alive = (type, lane) => (S[type] || []).some(u => !u.dead && (!lane || u.lane === lane));
      S.towers = [...(S.tower1 || []), ...(S.tower2 || []), ...(S.tower3 || []), ...(S.tower4 || [])];
      const set = (list, p) => { for (const u of list || []) if (!u.dead && u.protected !== p) { u.protected = p; u.recalc(); } };
      for (const L of LANES) {
        set((S.tower2 || []).filter(u => u.lane === L), alive('tower1', L));
        set((S.tower3 || []).filter(u => u.lane === L), alive('tower2', L));
        set((S.barracks || []).filter(u => u.lane === L), alive('tower3', L));
      }
      const anyT3Down = LANES.some(L => !alive('tower3', L));
      set(S.tower4, !anyT3Down); set(S.core, alive('tower4'));
    }
  }

  // ------------------------------------------------------------ shop
  canShop(h) { const f = this.map.fountains[h.team]; return h.dead || Math.hypot(h.x - f.x, h.y - f.y) <= C.SHOP_RANGE; }
  ownedParts(h, def) { const used = new Set(), out = []; for (const c of def.from || []) { const i = h.items.findIndex((it, k) => it && it.item.id === c && !used.has(k)); if (i >= 0) { used.add(i); out.push(i); } } return out; }
  priceFor(h, id) { const def = ITEM_BY_ID[id]; return def.cost - this.ownedParts(h, def).reduce((s, i) => s + h.items[i].item.cost, 0); }
  buyItem(h, id) {
    const def = ITEM_BY_ID[id]; if (!def) return 'Unknown item';
    if (!this.canShop(h)) return 'Return to your Wellspring to shop';
    const parts = this.ownedParts(h, def), price = def.cost - parts.reduce((s, i) => s + h.items[i].item.cost, 0);
    if (h.gold < price) return 'Not enough gold';
    if (def.charges) { const ex = h.items.find(it => it && it.item.id === id); if (ex) { ex.charges++; h.gold -= price; return null; } }
    if (!parts.length && !h.items.includes(null)) return 'Inventory full';
    for (const i of parts) h.items[i] = null;
    h.items[h.items.indexOf(null)] = { item: def, def: def.active, cd: 0, level: 1, charges: def.charges };
    h.gold -= price; h.recalc(); this.emit({ t: 'buy', unit: h, item: def });
    return null;
  }
  sellItem(h, slot) {
    const it = h.items[slot]; if (!it) return 'Empty slot'; if (!this.canShop(h)) return 'Return to your Wellspring to sell';
    h.gold += Math.floor(it.item.cost * (it.charges ?? 1) * C.SELL_REFUND); h.items[slot] = null; h.recalc(); return null;
  }

  // ------------------------------------------------------------ spawning
  spawnWave() {
    this.wave++;
    const k = Math.floor(this.time / C.CREEP_UPGRADE_INTERVAL), sc = { hpScale: 1 + k * C.CREEP_UPGRADE_HP, dmgScale: 1 + k * C.CREEP_UPGRADE_DMG, goldScale: 1 + k * C.CREEP_UPGRADE_GOLD };
    const melee = C.WAVE_MELEE + (this.time > 900 ? 1 : 0) + (this.time > 1800 ? 1 : 0), ranged = C.WAVE_RANGED + (this.time > 1800 ? 1 : 0);
    for (const L of LANES) for (let t = 0; t < 2; t++) {
      const pts = t === 0 ? this.map.lanes[L] : [...this.map.lanes[L]].reverse(), sup = !this.barracksAlive[1 - t][L];
      const s = pts[1], n = pts[2], a = Math.atan2(n.y - s.y, n.x - s.x), list = [];
      for (let i = 0; i < melee; i++) list.push(sup ? 'creep_super_melee' : 'creep_melee');
      for (let i = 0; i < ranged; i++) list.push(sup ? 'creep_super_ranged' : 'creep_ranged');
      if (this.wave % C.SIEGE_EVERY === 0) list.push('creep_siege');
      list.forEach((id, i) => {
        const row = id.includes('melee') ? 0 : id.includes('ranged') ? 1 : 2, off = (i % 4) - 1.5;
        const u = this.spawn(UNITS[id], t, s.x - Math.cos(a) * row * 110 - Math.sin(a) * off * 80, s.y - Math.sin(a) * row * 110 + Math.cos(a) * off * 80, { ...sc, facing: a });
        u.lane = L; u.order = { t: 'lane', wps: pts.slice(2), i: 0 };
      });
    }
  }
  spawnNeutrals() {
    for (const c of this.camps) {
      if (c.units.length) { if (c.units.every(u => u.dead)) { c.units = []; c.next = this.time + C.NEUTRAL_RESPAWN; } continue; }
      if (this.time < c.next || this.heroes.some(h => !h.dead && Math.hypot(h.x - c.x, h.y - c.y) < 500)) continue;
      const k = Math.floor(this.time / C.CREEP_UPGRADE_INTERVAL), ids = CAMPS[c.tier];
      ids.forEach((id, i) => {
        const a = (i / ids.length) * 6.283 + c.id, p = this.nav.nearestWalkable(c.x + Math.cos(a) * 110, c.y + Math.sin(a) * 110);
        const u = this.spawn(UNITS[id], TEAM.NEUTRAL, p.x, p.y, { hpScale: 1 + k * 0.1, dmgScale: 1 + k * 0.08, goldScale: 1 + k * 0.06, facing: a }); u.home = { x: p.x, y: p.y }; u.camp = c; c.units.push(u);
      });
    }
    const b = this.boss;
    if (!b.unit && this.time >= b.next) {
      const n = b.count++, d = UNITS.boss;
      b.unit = this.spawn(d, TEAM.NEUTRAL, this.map.boss.x, this.map.boss.y, { hpScale: 1 + (n * d.hpPerSpawn) / d.hp, dmgScale: 1 + (n * d.dmgPerSpawn) / d.dmg[0], facing: 0.78 });
      b.unit.home = { x: this.map.boss.x, y: this.map.boss.y };
      if (n === 0) this.announce(`${d.name} has awoken in the river.`, 'boss');
    }
  }

  // ------------------------------------------------------------ main step
  step() {
    const dt = C.TICK; this.tick++; this.time += dt;
    if (this.over) return;
    this.isDay = Math.floor(this.time / C.DAY_LENGTH) % 2 === 0;
    for (const u of this.units) { u.px = u.x; u.py = u.y; }
    this.rebuildGrid();
    if (this.tick % 6 === 1) this.updateVision();
    if (this.time >= this.nextWave) { this.nextWave += C.WAVE_INTERVAL; this.spawnWave(); }
    if (this.timers.length) { const due = this.timers.filter(t => t.at <= this.time); if (due.length) { this.timers = this.timers.filter(t => t.at > this.time); for (const t of due) t.fn(); } }
    for (let i = 0, n = this.units.length; i < n; i++) this.units[i].update(dt);
    this.updateProjectiles(dt); this.updateZones();
    this.separate();
    if (this.tick % 30 === 0) this.everySecond();
    // fountains heal, runes, respawns
    for (const h of this.heroes) {
      if (h.dead) { if (this.time >= h.respawnAt) this.respawn(h); continue; }
      const f = this.map.fountains[h.team];
      if ((h.x - f.x) ** 2 + (h.y - f.y) ** 2 < C.FOUNTAIN_RANGE ** 2) { h.hp = Math.min(h.stats.maxHp, h.hp + h.stats.maxHp * C.FOUNTAIN_HEAL_PCT * dt); h.mana = Math.min(h.stats.maxMana, h.mana + h.stats.maxMana * C.FOUNTAIN_MANA_PCT * dt); }
      if (this.tick % 5 === 0) for (const r of this.runes) if (r.type && (h.x - r.x) ** 2 + (h.y - r.y) ** 2 < 130 * 130) {
        const R = RUNES[r.type]; h.addMod({ id: R.mod.id, name: R.name, stats: R.mod.stats, flags: R.mod.flags, color: R.color }, h, R.mod.duration);
        this.emit({ t: 'rune', unit: h, rune: r.type }); this.fx({ t: 'ring', x: r.x, y: r.y, r: 220, color: R.color, ally: true }); r.type = null;
      }
    }
    if (this.tick % 30 === 15) { const n = this.units.length; this.units = this.units.filter(u => !u.dead || u.isHero); if (n !== this.units.length) this.rebuildGrid(); }
  }
  everySecond() {
    for (const h of this.heroes) { h.gold += C.PASSIVE_GOLD_PER_SEC; h.goldEarned += C.PASSIVE_GOLD_PER_SEC; }
    this.spawnNeutrals();
    if (this.time >= this.nextRune) { this.nextRune += C.RUNE_INTERVAL; const keys = Object.keys(RUNES); for (const r of this.runes) r.type = keys[(this.rng() * keys.length) | 0]; this.emit({ t: 'runes' }); }
  }
  respawn(h) {
    const f = this.map.fountains[h.team], sgn = h.team ? -1 : 1;
    h.dead = false; h.recalc(); h.hp = h.stats.maxHp; h.mana = h.stats.maxMana; h.teleport(f.x + sgn * 260, f.y - sgn * 260); h.order = { t: 'idle' }; h.anim.spawn = this.time;
    this.emit({ t: 'respawn', unit: h });
  }
  updateProjectiles(dt) {
    let dead = false;
    for (const p of this.projectiles) {
      const step = p.speed * dt;
      if (p.kind === 'linear') {
        p.x += p.dx * step; p.y += p.dy * step; p.left -= step;
        for (const u of this.unitsIn(p.x, p.y, p.width / 2)) {
          if (u.dead || u.team === p.team || u.isBuilding || u.flags.invuln || p.hit.has(u.id)) continue;
          p.hit.add(u.id); runEffects(p.effects, { ...p.ctx, target: u, point: { x: p.x, y: p.y } });
          if (!p.pierce) { p.dead = dead = true; this.fx({ t: 'burst', x: p.x, y: p.y, r: 110, color: p.color }); break; }
        }
        if (!p.dead && p.left <= 0) { p.dead = dead = true; runEffects(p.endEffects, { ...p.ctx, point: { x: p.x, y: p.y } }); }
      } else {
        const t = p.target; if (t.dead) { p.dead = dead = true; continue; }
        const dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy);
        if (d <= step + t.radius * 0.5) {
          p.dead = dead = true;
          if (p.kind === 'attack') this.resolveAttack(p.src, t, p.mult || 1, p.secondary);
          else { this.fx({ t: 'burst', x: t.x, y: t.y, r: 90, color: p.color }); runEffects(p.effects, { ...p.ctx, target: t }); }
        } else { p.x += (dx / d) * step; p.y += (dy / d) * step; }
      }
    }
    if (dead) this.projectiles = this.projectiles.filter(p => !p.dead);
  }
  updateZones() {
    let done = false;
    for (const z of this.zones) {
      if (z.follow) { if (z.follow.dead) { z.until = 0; z.cancel = true; } else { z.x = z.follow.x; z.y = z.follow.y; } }
      if (this.time >= z.next && this.time < z.until) {
        z.next += z.interval;
        const ally = z.e.team === 'ally';
        for (const u of this.unitsIn(z.x, z.y, z.radius)) if (!u.dead && !u.isBuilding && (ally ? u.team === z.team : u.team !== z.team && !u.flags.invuln)) runEffects(z.e.effects, { ...z.ctx, target: u, point: { x: z.x, y: z.y } });
      }
      if (this.time >= z.until) { z.dead = done = true; if (!z.cancel) runEffects(z.e.endEffects, { ...z.ctx, point: { x: z.x, y: z.y } }); }
    }
    if (done) this.zones = this.zones.filter(z => !z.dead);
  }
  separate() {
    const nav = this.nav;
    for (const u of this.units) {
      if (u.dead || !u.def.ms || u.motion || u.flags.phased) continue;
      const cx = Math.min(GN - 1, Math.max(0, (u.x / G) | 0)), cy = Math.min(GN - 1, Math.max(0, (u.y / G) | 0));
      let px = 0, py = 0;
      for (let gy = Math.max(0, cy - 1); gy <= Math.min(GN - 1, cy + 1); gy++) for (let gx = Math.max(0, cx - 1); gx <= Math.min(GN - 1, cx + 1); gx++) for (const o of this.grid[gy * GN + gx]) {
        if (o === u || o.dead || o.flags.phased || o.kind === 'fountain') continue;
        const dx = u.x - o.x, dy = u.y - o.y, min = (u.radius + o.radius) * (o.isBuilding ? 1 : 0.85), d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 0.01, push = (min - d) * (o.isBuilding || !o.def.ms ? 1 : 0.5);
        if (d < 0.02) { const a = (u.id * 2.4) % 6.283; px += Math.cos(a) * push; py += Math.sin(a) * push; } else { px += (dx / d) * push; py += (dy / d) * push; }
      }
      if (px || py) { const nx = u.x + px * 0.6, ny = u.y + py * 0.6; if (nav.walkable(nx, ny)) { u.x = nx; u.y = ny; } }
    }
  }
}
