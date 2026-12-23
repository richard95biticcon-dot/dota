// Bot brain for heroes: laning, last-hitting, fighting, retreating, pushing, defending, shopping, skilling.
import { C, armorMult } from '../data/constants.js';
import { ITEM_BY_ID } from '../data/items.js';
import { levelValues, abilityStat } from './abilities.js';

const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const hpP = u => u.hp / u.stats.maxHp;

export class BotBrain {
  constructor(world, hero, lane, skill = 1) {
    this.w = world; this.h = hero; this.lane = lane; this.skill = skill; this.state = 'lane';
    this.next = world.rng() * 0.6; this.buildIdx = 0; this.lastTrip = 0; this.interval = [0.55, 0.36, 0.22][skill] ?? 0.36;
  }
  update() {
    const w = this.w, h = this.h;
    if (w.time < this.next) return;
    this.next = w.time + this.interval;
    this.spendPoints(); this.shop();
    if (h.order.t === 'cast' && w.time - (this.castAt || 0) < 2.5) return;
    const hp = hpP(h), mp = h.mana / h.stats.maxMana, f = w.map.fountains[h.team], enemyT = 1 - h.team;
    const eH = [], aH = [];
    for (const o of w.heroes) { if (o.dead) continue; const d = D(o, h); if (o.team === h.team) { if (d < 1300) aH.push(o); } else if (d < 1500 && w.canSee(h.team, o)) eH.push(o); }
    eH.sort((a, b) => D(a, h) - D(b, h));
    const near = eH[0], nearD = near ? D(near, h) : 9e9;
    let tower = null, td = 9e9;
    for (const t of w.structs[enemyT].towers) if (!t.dead) { const d = D(t, h); if (d < td) { td = d; tower = t; } }
    const ef = w.structs[enemyT].fountainUnit, inFountain = D(ef, h) < ef.stats.range + 200;
    const underTower = (tower && td < tower.stats.range + 200) || inFountain;
    const creepsAtTower = underTower && tower ? w.unitsIn(tower.x, tower.y, tower.stats.range + 50, u => !u.dead && u.team === h.team && !u.isHero && u.def.ms).length : 0;
    const towerOnMe = w.time - (h.lastTowerHit || -9) < 1.2;

    // ---------------- retreat ----------------
    if (this.state === 'retreat') {
      const df = D(h, f);
      if ((df < 900 && hp > 0.9 && mp > 0.7) || (hp > 0.8 && mp > 0.45 && !this.trip && nearD > 1800)) { this.state = 'lane'; this.trip = false; }
      else {
        if (this.cast('escape', near, eH, aH)) return;
        if (nearD > 900 || hp > 0.5) { if (this.cast('sustain', near, eH, aH)) return; if (df > 3500 && nearD > 1400 && this.useTp(f)) return; }
        this.move(f.x, f.y); return;
      }
    }
    const scared = hp < 0.27 + (eH.length ? 0.08 : 0) || (towerOnMe && hp < 0.45) || (mp < 0.12 && hp < 0.5);
    if (scared) { this.state = 'retreat'; this.trip = false; this.move(f.x, f.y); return; }
    if (this.cast('support', near, eH, aH)) return;

    // ---------------- fight ----------------
    let target = null, best = -1e9;
    for (const e of eH) { const d = D(e, h); if (d > 1150) continue; const sc = (1 - hpP(e)) * 2 - d / 900 + (e.flags.stun || e.flags.root ? 0.6 : 0); if (sc > best) { best = sc; target = e; } }
    if (target) {
      const mine = aH.reduce((s, a) => s + (0.35 + hpP(a)) * (a.level + 4), 0), theirs = eH.filter(e => D(e, target) < 1100).reduce((s, e) => s + (0.35 + hpP(e)) * (e.level + 4), 0);
      const tUnderTower = w.structs[enemyT].towers.some(t => !t.dead && D(t, target) < t.stats.range + 100) || D(ef, target) < 1400;
      const kill = hpP(target) < 0.3 && D(target, h) < 700;
      const ok = (mine >= theirs * 0.85 || kill) && hp > 0.38 && !(tUnderTower && !kill && (creepsAtTower < 2 || h.level < 6)) && !(inFountain);
      if (ok) {
        if (this.cast('fight', target, eH, aH)) return;
        if (h.order.t !== 'attack' || h.order.target !== target) h.setOrder({ t: 'attack', target });
        return;
      }
      if (mine < theirs * 0.6 && D(target, h) < 800) { const a = Math.atan2(h.y - target.y, h.x - target.x); this.cast('escape', near, eH, aH) || this.move(h.x + Math.cos(a) * 500 + (f.x - h.x) * 0.1, h.y + Math.sin(a) * 500 + (f.y - h.y) * 0.1); return; }
    }
    // ---------------- tower safety ----------------
    if (underTower && (creepsAtTower < 1 || towerOnMe || inFountain)) {
      const src = inFountain ? ef : tower, a = Math.atan2(h.y - src.y, h.x - src.x);
      this.move(h.x + Math.cos(a) * 450 + (f.x - h.x) * 0.08, h.y + Math.sin(a) * 450 + (f.y - h.y) * 0.08); return;
    }
    // ---------------- shop trip ----------------
    const goal = this.goalItem();
    // walk (or teleport) home only for upgrades that need components already in the inventory; everything else arrives by courier
    if (goal && w.parts(h, ITEM_BY_ID[goal], false).inv.length && h.gold >= this.basePrice(goal) + 100 && w.time - this.lastTrip > 100 && nearD > 1300) { this.state = 'retreat'; this.trip = true; this.lastTrip = w.time; return; }

    // ---------------- objective ----------------
    const T = this.teamPlan(), lane = T.defend ? null : (T.push || this.lane);
    const front = T.defend || this.laneFront(lane);
    if (D(h, front) > 5500 && hp > 0.7 && nearD > 1200 && this.useTp(front)) return;
    if (T.defend && D(h, T.defend) > 900) { this.amove(T.defend.x, T.defend.y); return; }
    if (D(h, front) > 1500) { this.move(front.x, front.y); return; }
    const s = h.stats, avg = (s.dmgMin + s.dmgMax) / 2, reach = s.range + 280;
    const creeps = w.unitsIn(h.x, h.y, 900, u => !u.dead && u.team === enemyT && !u.isHero && !u.isBuilding && w.canSee(h.team, u));
    let lh = null, low = null;
    for (const c of creeps) { const d = D(c, h) - c.radius; if (d > reach + 200) continue; const kill = avg * armorMult(c.stats.armor) * (this.skill ? 1.1 : 1.6); if (c.hp <= kill && (!lh || c.hp < lh.hp)) lh = c; if (!low || c.hp < low.hp) low = c; }
    if (lh) { this.attack(lh); return; }
    if (this.skill && near && nearD < 1300) {            // deny a dying allied creep when an enemy hero is around to lose the XP
      const dn = w.unitsIn(h.x, h.y, reach, u => !u.dead && u.team === h.team && u.kind === 'creep' && u.hp < u.stats.maxHp * C.DENY_HP_PCT && u.hp <= avg * armorMult(u.stats.armor) * 1.1)[0];
      if (dn) { this.attack(dn); return; }
    }
    if (creeps.length >= 3 && mp > 0.55 && h.level >= 3 && this.cast('farm', low, eH, aH, creeps)) return;
    // harass
    if (near && nearD < s.range + 150 && hp > 0.55 && !underTower && w.rng() < 0.5) { this.attack(near); return; }
    if (low) { this.attack(low); return; }
    const b = this.structureTarget(lane, front);
    if (b && D(b, h) < 1100 && (b.kind !== 'tower' || w.unitsIn(b.x, b.y, b.stats.range + 50, u => !u.dead && u.team === h.team && !u.isHero && u.def.ms).length >= 1)) { this.attack(b); return; }
    // idle near the front, a little behind it
    const a = Math.atan2(f.y - front.y, f.x - front.x), back = s.range > 300 ? 380 : 150;
    const px = front.x + Math.cos(a) * back, py = front.y + Math.sin(a) * back;
    if (D(h, { x: px, y: py }) > 260) this.move(px, py); else if (h.order.t === 'move') h.setOrder({ t: 'idle' });
  }

  move(x, y) { const o = this.h.order; if (o.t === 'move' && Math.abs(o.x - x) + Math.abs(o.y - y) < 120) return; this.h.setOrder({ t: 'move', x, y }); }
  amove(x, y) { const o = this.h.order; if (o.t === 'amove' && Math.abs(o.x - x) + Math.abs(o.y - y) < 120) return; this.h.setOrder({ t: 'amove', x, y }); }
  attack(t) { const o = this.h.order; if (o.t === 'attack' && o.target === t) return; this.h.setOrder({ t: 'attack', target: t }); }

  // team-level plan shared by the bots of one side
  teamPlan() {
    const w = this.w, team = this.h.team, T = w.teamAI[team];
    if (w.time < T.next) return T;
    T.next = w.time + 2; T.defend = null;
    const S = w.structs[team], core = S.coreUnit;
    if (w.time >= w.glyphReady[team]) for (const k of ['tower2', 'tower3', 'tower4', 'barracks', 'core']) for (const b of S[k] || []) if (!b.dead && !b.flags.invuln && b.hp < b.stats.maxHp * 0.45 && w.time - b.lastDmgTime < 2 && w.heroes.some(e => e.team !== team && !e.dead && D(e, b) < 1300)) { w.useGlyph(team); break; }
    const threats = w.unitsIn(core.x, core.y, 2600, u => !u.dead && u.team === 1 - team && (u.isHero || u.kind === 'creep'));
    const power = threats.reduce((s, u) => s + (u.isHero ? 3 : 1), 0);
    if (power >= 5) { const c = threats.find(u => u.isHero) || threats[0]; T.defend = { x: (c.x + core.x) / 2, y: (c.y + core.y) / 2 }; }
    if (w.time > 900 && w.time >= (T.pushUntil || 0)) {
      T.pushUntil = w.time + 75;
      const E = w.structs[1 - team]; let best = null, bs = -1;
      for (const L of ['top', 'mid', 'bot']) { const left = ['tower1', 'tower2', 'tower3', 'barracks'].reduce((s, k) => s + (E[k] || []).filter(u => !u.dead && u.lane === L).length, 0); const sc = (left === 0 ? -5 : 4 - left) + w.rng() * 1.5 + (L === 'mid' ? 0.4 : 0); if (sc > bs) { bs = sc; best = L; } }
      T.push = bs < -3 ? 'mid' : best;
    }
    return T;
  }
  laneFront(lane) {
    const w = this.w, h = this.h, ec = w.structs[1 - h.team].coreUnit;
    let best = null, bd = 9e9;
    for (const u of w.units) if (!u.dead && u.kind === 'creep' && u.team === h.team && u.lane === lane) { const d = D(u, ec); if (d < bd) { bd = d; best = u; } }
    const S = w.structs[h.team];
    let tw = null, tdd = 9e9;
    for (const t of S.towers) if (!t.dead && (t.lane === lane || t.lane === 'base')) { const d = D(t, ec); if (d < tdd) { tdd = d; tw = t; } }
    if (best && (!tw || bd < tdd + 400)) return best;
    return tw || S.coreUnit;
  }
  structureTarget(lane, front) {
    const w = this.w, E = w.structs[1 - this.h.team]; let best = null, bd = 9e9;
    for (const k of ['tower1', 'tower2', 'tower3', 'tower4', 'barracks', 'core']) for (const u of E[k] || []) { if (u.dead || u.flags.invuln) continue; const d = D(u, front); if (d < bd) { bd = d; best = u; } }
    return best;
  }

  // ---------------- abilities & items ----------------
  cast(mode, target, eH, aH, creeps) {
    const h = this.h, w = this.w;
    const insts = [...h.abilities, ...h.items.filter(it => it && it.def)];
    for (const inst of insts) {
      const def = inst.def; if (def.type === 'passive' || h.castError(inst)) continue;
      const lvl = inst.level || 1, range = h.castRange(inst), v = levelValues(def, lvl), rad = def.radius || 300;
      const ai = def.ai || (def.type === 'unit' ? (def.team === 'ally' ? 'protect' : 'enemy') : def.type === 'point' ? 'skillshot' : 'fight');
      let r = false;
      const td = target ? D(target, h) : 9e9, lead = t => { const k = t.moving ? Math.min(0.45, td / 2400) * t.stats.ms : 0; return { x: t.x + Math.cos(t.facing) * k, y: t.y + Math.sin(t.facing) * k }; };
      if (mode === 'fight' && target) {
        const cluster = eH.filter(e => D(e, target) < rad).length, big = def.ult && !def.isItem;
        const worth = !big || cluster >= 2 || hpP(target) < 0.65 || aH.length >= 3;
        switch (ai) {
          case 'enemy': case 'nuke': case 'disable': if (td <= range + 300) r = !h.issueCast(inst, target); break;
          case 'ult': if (td <= range + 300 && hpP(target) < 0.75) r = !h.issueCast(inst, target); break;
          case 'execute': if (td <= range + 300 && target.hp <= (v.threshold || 0) * 1.05) r = !h.issueCast(inst, target); break;
          case 'gapclose': if (td > h.stats.range + 120 && td <= range + 150) r = !h.issueCast(inst, target, lead(target)); else if (td <= range && def.type === 'unit' && w.rng() < 0.3) r = !h.issueCast(inst, target); break;
          case 'blink': if (td > h.stats.range + 250 && td < range + h.stats.range && hpP(h) > 0.5) r = !h.issueCast(inst, null, lead(target)); break;
          case 'skillshot': if (td <= range * 0.92) r = !h.issueCast(inst, null, lead(target)); break;
          case 'aoe': if (td <= range + 200 && worth) r = !h.issueCast(inst, null, lead(target)); break;
          case 'aoe_self': if (td <= rad * 0.8 && worth) r = !h.issueCast(inst); break;
          case 'fight': if (td <= Math.max(h.stats.range + 250, 550) && worth) r = !h.issueCast(inst); break;
          case 'fight_hard': if (eH.length >= 2 && td < 800) r = !h.issueCast(inst); break;
          case 'summon_point': if (td <= range + 500) { const a = Math.atan2(target.y - h.y, target.x - h.x), k = Math.min(range, td * 0.6); r = !h.issueCast(inst, null, { x: h.x + Math.cos(a) * k, y: h.y + Math.sin(a) * k }); } break;
        }
      } else if (mode === 'support') {
        const hurt = aH.filter(a => hpP(a) < 0.6 && D(a, h) <= Math.max(range, 500) + 200).sort((a, b) => hpP(a) - hpP(b))[0];
        switch (ai) {
          case 'heal': if (hurt) r = !h.issueCast(inst, hurt); break;
          case 'protect': if (hurt && eH.length && w.time - hurt.lastDmgTime < 2) r = !h.issueCast(inst, hurt); break;
          case 'heal_area': if (hurt) r = !h.issueCast(inst, null, { x: hurt.x, y: hurt.y }); break;
          case 'global_heal': { const n = w.heroes.filter(a => a.team === h.team && !a.dead && hpP(a) < 0.4 && w.time - a.lastHeroDmg < 3).length; if (n >= 1) r = !h.issueCast(inst); break; }
          case 'low_hp': if (hpP(h) < 0.55 && (!eH.length || D(eH[0], h) > 700) && !h.mods.some(m => m.name === 'Mending Draught')) r = !h.issueCast(inst); break;
          case 'low_mana': if (h.mana / h.stats.maxMana < 0.3 && !h.mods.some(m => m.name === 'Clarity')) r = !h.issueCast(inst); break;
          case 'cleanse': { const a = aH.find(x => x !== h && (x.flags.stun || x.flags.hex || x.flags.root || x.flags.silence) && D(x, h) <= range + 100); if (a) r = !h.issueCast(inst, a); break; }
        }
      } else if (mode === 'sustain') {
        if (ai === 'low_hp' && hpP(h) < 0.6 && !h.mods.some(m => m.name === 'Mending Draught')) r = !h.issueCast(inst);
        else if ((ai === 'heal' || ai === 'protect') && hpP(h) < 0.6) r = !h.issueCast(inst, h);
        else if (ai === 'heal_area' && hpP(h) < 0.6) r = !h.issueCast(inst, null, { x: h.x, y: h.y });
      } else if (mode === 'escape' && target && D(target, h) < 900) {
        const f = w.map.fountains[h.team], a = Math.atan2(f.y - h.y, f.x - h.x), p = { x: h.x + Math.cos(a) * Math.max(range, 400), y: h.y + Math.sin(a) * Math.max(range, 400) };
        if (ai === 'escape' || ai === 'blink') r = !h.issueCast(inst, null, p);
        else if (ai === 'self_escape') { if (Math.abs(((h.facing - a + 9.42) % 6.283) - 3.1416) < 0.6) r = !h.issueCast(inst, h); }
        else if (ai === 'gapclose' && def.type === 'point') r = !h.issueCast(inst, null, p);
        else if ((ai === 'disable' || ai === 'enemy' && (def.effects.some(e => e.mod && e.mod.flags) )) && D(target, h) <= range + 100 && def.type === 'unit') r = !h.issueCast(inst, target);
      } else if (mode === 'farm' && def.farm && creeps && !def.isItem) {
        const c = creeps.reduce((s, u) => ({ x: s.x + u.x / creeps.length, y: s.y + u.y / creeps.length }), { x: 0, y: 0 }), cd = D(c, h);
        if (def.type === 'none') { if (cd < Math.max(rad * 0.8, 250) || !def.radius) r = !h.issueCast(inst); }
        else if (def.type === 'point' && cd <= range) r = !h.issueCast(inst, null, c);
        else if (def.type === 'unit' && target && D(target, h) <= range + 100) r = !h.issueCast(inst, target);
      }
      if (r) { this.castAt = w.time; return true; }
    }
    return false;
  }
  useTp(p) { const h = this.h; for (const it of h.items) if (it && it.def && it.def.ai === 'tp' && !h.castError(it)) { if (!h.issueCast(it, null, { x: p.x, y: p.y })) { this.castAt = this.w.time; return true; } } return false; }
  basePrice(id) { const h = this.h, def = ITEM_BY_ID[id], P = this.w.parts(h, def, false); return def.cost - P.st.reduce((s, i) => s + h.stash[i].item.cost, 0) - P.inv.reduce((s, i) => s + h.items[i].item.cost, 0); }
  // called once a second while dead: shop, spend points, and buy back when the base is in danger late in the game
  whileDead() {
    const h = this.h, w = this.w; this.spendPoints(); this.shop();
    if (w.time > 1200 && !h.revivePos && w.teamAI[h.team].defend && h.respawnAt - w.time > 12 && w.time >= h.buybackReady && h.gold >= w.buybackCost(h) + 200) w.buyback(h);
  }
  useItem(tag) { const h = this.h; for (const it of h.items) if (it && it.def && it.def.ai === tag && !h.castError(it)) { if (!h.issueCast(it)) { this.castAt = this.w.time; return true; } } return false; }

  spendPoints() {
    const h = this.h;
    while (h.skillPoints > 0) {
      const ok = h.abilities.filter(a => h.canLevel(a)); if (!ok.length) break;
      const ult = ok.find(a => a.def.ult), fresh = ok.filter(a => a.level === 0 && !a.def.ult);
      const pick = ult || (h.level <= 5 && fresh.length ? fresh[0] : ok.sort((a, b) => (a.def.type === 'passive') - (b.def.type === 'passive') || a.slot - b.slot)[0]);
      h.levelUp(pick.slot);
    }
  }
  goalItem() {
    const h = this.h, build = h.def.build || [], all = [...h.items, ...h.stash, ...(h.courier ? h.courier.cargo : [])];
    const has = id => all.some(it => it && it.item.id === id);
    // an item counts as done if owned (anywhere) or already merged into a later item of the build
    while (this.buildIdx < build.length) {
      const id = build[this.buildIdx];
      const merged = build.slice(this.buildIdx + 1).some(n => has(n) && (ITEM_BY_ID[n].from || []).includes(id));
      if (has(id) || merged) this.buildIdx++; else break;
    }
    return build[this.buildIdx];
  }
  shop() {
    const h = this.h, w = this.w;
    if (w.time < (this.nextShop || 0)) return;
    this.nextShop = w.time + 1;
    const remote = !w.canShop(h), owned = id => [...h.items, ...h.stash, ...(h.courier ? h.courier.cargo : [])].some(it => it && it.item.id === id);
    for (let guard = 0; guard < 8; guard++) {
      const goal = this.goalItem(); if (!goal) break;
      const def = ITEM_BY_ID[goal], P = w.parts(h, def, false);
      if (remote && P.inv.length) {                         // needs inventory parts: can only be combined at the shop
        const miss = (def.from || []).filter(c => !owned(c))[0];
        if (miss && h.gold >= ITEM_BY_ID[miss].cost + 60 && h.stash.length < 6 && !w.buyItem(h, miss)) continue;
        break;
      }
      if (!remote && !P.inv.length && !P.st.length && !h.items.includes(null)) { const i = h.items.findIndex(it => it && it.item.cat === 'consumable'); if (i >= 0) w.sellItem(h, i); else break; }
      if (h.gold >= w.priceFor(h, goal) && !w.buyItem(h, goal)) continue;
      const have = [...h.items, ...h.stash, ...(h.courier ? h.courier.cargo : [])].filter(Boolean).map(it => it.item.id), need = [];
      for (const c of def.from || []) { const i = have.indexOf(c); if (i >= 0) have.splice(i, 1); else need.push(c); }
      let bought = false;
      for (const c of need) if (h.gold >= ITEM_BY_ID[c].cost && (remote ? h.stash.length < 6 : true) && !w.buyItem(h, c)) { bought = true; break; }
      if (!bought) break;
    }
    if (remote) return;
    const free = h.items.filter(x => !x).length;
    if (free >= 2 && h.gold >= 250 && !owned('draught') && h.level < 14) w.buyItem(h, 'draught');
    if (free >= 2 && h.gold >= 200 && !owned('scroll') && h.items.some(it => it && it.item.boots)) w.buyItem(h, 'scroll');
  }
}
