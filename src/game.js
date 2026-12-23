// Game client: drives the simulation, mirrors it into the 3D scene, and turns player input into orders.
import * as THREE from 'three';
import { C, TEAM } from './data/constants.js';
import { World } from './sim/world.js';
import { S, Mesher, G } from './render/scene.js';
import { buildHero, animateHero, buildSimple, animateSimple, buildStructure } from './render/models.js';
import { Fx } from './render/fx.js';

const PITCH = 0.98, v3 = new THREE.Vector3(), ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
const lerpAng = (a, b, k) => { let d = (b - a) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; return a + d * k; };

export class Game {
  constructor({ gfx, hud, sfx, cfg, settings }) {
    this.gfx = gfx; this.hud = hud; this.sfx = sfx; this.cfg = cfg; this.settings = settings;
    this.world = new World(cfg); this.map = this.world.map;
    this.hero = this.world.heroes.find(h => h.isPlayer) || this.world.heroes[0]; this.team = this.hero.team;
    if (!gfx.terrain) gfx.buildWorld(this.map);
    this.root = new THREE.Group(); gfx.scene.add(this.root);
    this.fx = new Fx({ ...gfx, scene: this.root, time: gfx.time, get h() { return gfx.h; } }, this.map);
    this.views = new Map(); this.corpses = []; this.texts = []; this.acc = 0; this.speed = cfg.speed || 1; this.paused = false; this.rtime = 0; this.fowT = 0;
    this.cam = { x: this.hero.x, y: this.hero.y, dist: 30, lock: true };
    if (cfg.ff) { for (let i = 0; i < cfg.ff * 30 && !this.world.over; i++) { this.world.step(); this.world.events.length = 0; } this.cam.x = this.hero.x; this.cam.y = this.hero.y; }
    this.mouse = { x: 0, y: 0, inside: false, gx: this.hero.x, gy: this.hero.y }; this.keys = {}; this.hover = null; this.targeting = null; this.inspect = null;
    this.bind(); hud.attach(this);
  }
  // ------------------------------------------------------------------ input
  bind() {
    const cv = this.gfx.canvas, on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); (this.unbind ||= []).push(() => t.removeEventListener(ev, fn, o)); };
    on(window, 'mousemove', e => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.inside = true; this.mouse.ui = e.target !== cv; });
    on(document, 'mouseleave', () => { this.mouse.inside = false; });
    on(cv, 'contextmenu', e => e.preventDefault());
    on(cv, 'mousedown', e => { this.sfx.ctx(); this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.ui = false; this.updateMouse(); if (e.button === 2) this.rightClick(e.shiftKey); else if (e.button === 0) this.leftClick(false, e.shiftKey); e.preventDefault(); });
    on(cv, 'wheel', e => { this.cam.dist = Math.min(46, Math.max(15, this.cam.dist + Math.sign(e.deltaY) * 2.5)); e.preventDefault(); }, { passive: false });
    on(window, 'keydown', e => this.keyDown(e)); on(window, 'keyup', e => { this.keys[e.code] = false; if (this.act(e.code) === 'score') this.hud.scoreboard(false); });
    on(window, 'blur', () => { this.keys = {}; this.mouse.inside = false; });
    on(window, 'resize', () => this.gfx.resize());
  }
  act(code) { const K = this.settings.keys; for (const k in K) if (K[k] === code) return k; return null; }
  keyDown(e) {
    if (e.repeat && !e.code.startsWith('Arrow')) { if (e.code === 'Tab' || e.code === 'Space') e.preventDefault(); return; }
    this.keys[e.code] = true; this.sfx.ctx();
    const k = e.code, h = this.hero;
    if (this.hud.modalKey(k)) { e.preventDefault(); return; }
    if (k === 'Escape') { if (this.targeting || this.learn) this.targeting = this.learn = null; else this.hud.escape(); return; }
    if (k === 'F1') { this.hud.toggleHelp(); e.preventDefault(); return; }
    const a = this.act(k); if (!a) return;
    e.preventDefault();
    const slot = { q: 0, w: 1, e: 2, r: 3 }[a], item = { i1: 0, i2: 1, i3: 2, i4: 3, i5: 4, i6: 5 }[a];
    if (slot !== undefined) { if (e.ctrlKey || this.learn) { this.levelUp(slot); this.learn = null; } else this.useAbility(h.abilities[slot], e.altKey, e.shiftKey); return; }
    if (item !== undefined) { this.useAbility(h.items[item], e.altKey, e.shiftKey); return; }
    switch (a) {
      case 'attack': if (!h.dead) this.targeting = { amove: true }; break;
      case 'stop': if (!h.dead) { h.setOrder({ t: 'idle', noAuto: true }); this.targeting = null; } break;
      case 'hold': if (!h.dead) h.setOrder({ t: 'hold' }); break;
      case 'learn': if (h.skillPoints > 0) { this.learn = true; this.hud.msg('Learn: press an ability key', '#ffe070'); } break;
      case 'shop': this.hud.toggleShop(); break;
      case 'lock': this.cam.lock = !this.cam.lock; this.hud.msg(this.cam.lock ? 'Camera locked to hero' : 'Camera unlocked', '#9cf'); break;
      case 'center': this.cam.lock = true; break;
      case 'score': this.hud.scoreboard(true); break;
      case 'mute': this.sfx.on = !this.sfx.on; this.hud.msg(this.sfx.on ? 'Sound on' : 'Sound muted', '#9cf'); break;
      case 'pause': this.hud.togglePause(); break;
      case 'glyph': this.glyph(); break;
      case 'buyback': this.buyback(); break;
    }
  }
  glyph() { const err = this.world.useGlyph(this.team); if (err) this.error(err); }
  buyback() { const err = this.world.buyback(this.hero); if (err) this.error(err); }
  levelUp(slot) { if (this.hero.levelUp(slot)) this.sfx.play('ui'); }
  // self = cast on yourself, queued = shift held (runs after the current action)
  useAbility(inst, self, queued) {
    const h = this.hero; if (!inst || !inst.def || h.dead) return;
    const def = inst.def;
    if (def.type === 'passive') return;
    const err = h.castError(inst); if (err) return this.error(err);
    const done = e2 => { if (e2) this.error(e2); this.targeting = null; };
    if (def.type === 'none') return done(h.issueCast(inst, null, null, queued));
    const again = this.targeting && this.targeting.inst === inst;
    if (def.type === 'unit' && def.team !== 'enemy' && (self || again)) return done(h.issueCast(inst, h, null, queued));
    if (def.ai === 'tp' && again) return done(h.issueCast(inst, null, this.map.fountains[this.team], queued));   // double-tap: go home
    this.targeting = { inst };
    if (this.settings.quickcast) this.leftClick(true, queued);
  }
  error(t) { this.hud.msg(t, '#ff6a5a'); this.sfx.play('error'); }
  attackable(t) { return t && !t.dead && (t.team !== this.team || this.hero.canDeny(t)); }
  leftClick(quick, queued) {
    const h = this.hero, T = this.targeting;
    if (!T) { this.inspect = this.hover && this.hover !== h ? this.hover : null; return; }
    this.targeting = null; if (h.dead) return;
    if (T.amove) {
      if (this.attackable(this.hover)) { h.setOrder({ t: 'attack', target: this.hover }, queued); this.fx.marker(this.hover.x, this.hover.y, 0xff4040); }
      else { h.setOrder({ t: 'amove', x: this.mouse.gx, y: this.mouse.gy }, queued); this.fx.marker(this.mouse.gx, this.mouse.gy, 0xff8040); }
      return;
    }
    const def = T.inst.def; let err;
    if (def.type === 'unit') { const t = this.hover; if (!t) { if (!quick) this.targeting = T; return this.error('Select a target'); } err = h.issueCast(T.inst, t, null, queued); }
    else err = h.issueCast(T.inst, null, { x: this.mouse.gx, y: this.mouse.gy }, queued);
    if (err) this.error(err);
  }
  rightClick(queued) {
    const h = this.hero; if (this.targeting) { this.targeting = null; return; }
    if (h.dead) return;
    const t = this.hover;
    if (t && !t.dead && (t.team !== this.team || (this.settings.rightClickDeny && h.canDeny(t)))) { h.setOrder({ t: 'attack', target: t }, queued); this.fx.marker(t.x, t.y, t.team === this.team ? 0xffffff : 0xff4040); }
    else { const p = this.world.nav.nearestWalkable(this.mouse.gx, this.mouse.gy); h.setOrder({ t: 'move', x: p.x, y: p.y }, queued); this.fx.marker(this.mouse.gx, this.mouse.gy, queued ? 0xffe070 : 0x60ff80); }
  }
  // minimap: with a point spell armed (teleport scroll) a click casts there; otherwise right-click moves
  minimapClick(p, button, queued) {
    const h = this.hero, T = this.targeting;
    if (T && T.inst && T.inst.def.type === 'point' && button === 0) { this.targeting = null; const err = h.dead ? null : h.issueCast(T.inst, null, p, queued); if (err) this.error(err); return true; }
    if (button === 2) { if (!h.dead) { h.setOrder({ t: 'move', x: p.x, y: p.y }, queued); this.fx.marker(p.x, p.y, 0x60ff80); } return true; }
    return false;
  }
  moveTo(x, y) { if (!this.hero.dead) { this.hero.setOrder({ t: 'move', x, y }); } }
  updateMouse() {
    const g = this.gfx, cam = g.camera; ndc.set((this.mouse.x / g.w) * 2 - 1, -(this.mouse.y / g.h) * 2 + 1); ray.setFromCamera(ndc, cam);
    let hgt = this.map.heightAt(this.cam.x, this.cam.y);
    for (let i = 0; i < 3; i++) { plane.constant = -hgt; if (!ray.ray.intersectPlane(plane, hitP)) break; this.mouse.gx = Math.min(C.MAP - 50, Math.max(50, hitP.x / S)); this.mouse.gy = Math.min(C.MAP - 50, Math.max(50, hitP.z / S)); hgt = Math.max(-0.3, this.map.heightAt(this.mouse.gx, this.mouse.gy)); }
    // hover pick in screen space
    let best = null, bd = 1e9; const T = this.targeting, wantAlly = T && T.inst && T.inst.def.team === 'ally';
    for (const [, v] of this.views) {
      const u = v.u; if (!v.shown || u.dead || v.behind) continue;
      const d = Math.hypot(this.mouse.x - v.cx, this.mouse.y - v.cy), r = v.pr * (u.isBuilding ? 1 : 1.25) + 6;
      if (d > r) continue;
      const pri = d / r + (u.isHero ? -0.5 : 0) + (u.isBuilding ? 0.4 : 0) + (wantAlly ? (u.team === this.team ? -1 : 1) : (u.team !== this.team ? -0.3 : 0));
      if (pri < bd) { bd = pri; best = u; }
    }
    this.hover = this.mouse.ui ? null : best;
  }

  // ------------------------------------------------------------------ frame
  frame(dt) {
    const w = this.world; this.hero.autoAttack = this.settings.autoAttack;
    if (!this.paused) {
      this.acc += Math.min(dt, 0.1) * this.speed; let n = 0;
      while (this.acc >= C.TICK && n < 8 * this.speed) { w.step(); this.acc -= C.TICK; n++; this.drain(); }
      if (this.acc > C.TICK * 2) this.acc = 0;
    }
    const alpha = this.paused ? 1 : this.acc / C.TICK; this.rtime = w.time + (this.paused ? 0 : this.acc);
    this.gfx.time.value += dt;
    this.updateCamera(dt); this.sync(alpha, dt); this.updateMouse(); this.indicators();
    this.fx.update(this.paused ? 0 : dt * Math.min(this.speed, 2), this.rtime, w, alpha);
    if ((this.fowT -= dt) <= 0) { this.fowT = 0.1; this.gfx.updateFow(w.units, this.team, w); }
    const ph = (w.time % (C.DAY_LENGTH * 2)) / C.DAY_LENGTH, tr = 0.08;   // 0..1 day, 1..2 night
    const night = ph < 1 - tr ? 0 : ph < 1 + tr ? (ph - (1 - tr)) / (2 * tr) : ph < 2 - tr ? 1 : 1 - (ph - (2 - tr)) / (2 * tr) * 0.5;
    this.gfx.setNight(ph < tr ? 0.5 - ph / tr * 0.5 : night);
    for (let i = this.texts.length - 1; i >= 0; i--) { const t = this.texts[i]; t.t += dt; if (t.t > t.life) this.texts.splice(i, 1); }
    this.gfx.render(); this.hud.update(dt);
  }
  updateCamera(dt) {
    const c = this.cam, k = this.keys, g = this.gfx, m = this.mouse; let dx = 0, dy = 0;
    if (k.ArrowLeft) dx--; if (k.ArrowRight) dx++; if (k.ArrowUp) dy--; if (k.ArrowDown) dy++;
    if (this.settings.edgePan && m.inside && !this.hud.blocking()) { const e = 10; if (m.x < e) dx--; else if (m.x > g.w - e) dx++; if (m.y < e) dy--; else if (m.y > g.h - e) dy++; }
    if (dx || dy) { c.lock = false; const sp = c.dist * 95 * dt * (this.settings.camSpeed || 1); c.x += dx * sp; c.y += dy * sp; }
    if (c.lock || k[this.settings.keys.center]) { const h = this.hero, tx = h.px + (h.x - h.px) * 0.5, ty = h.py + (h.y - h.py) * 0.5 - 120, f = h.teleported >= this.world.tick - 2 ? 1 : Math.min(1, dt * 9); c.x += (tx - c.x) * f; c.y += (ty - c.y) * f; }
    c.x = Math.min(C.MAP - 300, Math.max(300, c.x)); c.y = Math.min(C.MAP - 100, Math.max(300, c.y));
    c.d = (c.d || c.dist) + (c.dist - (c.d || c.dist)) * Math.min(1, dt * 10);
    const tx = c.x * S, tz = c.y * S, th = Math.max(-0.2, this.map.heightAt(c.x, c.y)) + 0.6, cam = g.camera;
    cam.position.set(tx, th + Math.sin(PITCH) * c.d, tz + Math.cos(PITCH) * c.d); cam.lookAt(tx, th, tz); cam.updateMatrixWorld();
    g.aimSun(tx, tz);
  }
  makeView(u) {
    const v = u.isHero ? buildHero(u.def, this.gfx) : u.isBuilding ? buildStructure(u, this.gfx) : buildSimple(u, this.gfx);
    v.u = u; v.root.rotation.order = 'YXZ'; v.rot = -u.facing; v.root.rotation.y = v.rot; this.root.add(v.root); this.views.set(u.id, v);
    if (u.isBuilding) { v.root.position.set(u.x * S, this.map.heightAt(u.x, u.y) - 0.05, u.y * S); v.root.rotation.y = u.team === 0 ? 0.78 : -2.36; }
    return v;
  }
  sync(alpha, dt) {
    const w = this.world, t = this.rtime, cam = this.gfx.camera, W = this.gfx.w, H = this.gfx.h, tanF = Math.tan((cam.fov * Math.PI) / 360) * 2, sdt = this.paused ? 0 : dt * Math.min(this.speed, 3);
    for (const u of w.units) {
      let v = this.views.get(u.id); if (!v) { if (u.dead) continue; v = this.makeView(u); }
      const vis = u.isBuilding || w.canSee(this.team, u);
      if (u.dead) { if (u.isHero) { v.deadT = (v.deadT || 0) + sdt; v.root.rotation.z = Math.min(1.45, v.deadT * 4); v.root.position.y -= v.deadT > 1.2 ? sdt * 0.6 : 0; v.root.visible = vis && v.deadT < 3; } v.shown = false; continue; }
      v.root.visible = v.shown = vis; if (!vis) continue;
      if (v.building) { if (v.spin) { v.spin.rotation.y = t * 0.8 + u.id; v.spin.position.y = v.crystalY + Math.sin(t * 1.6 + u.id) * 0.12; } v.wx = u.x * S; v.wz = u.y * S; v.wy = v.root.position.y; }
      else {
        const x = u.px + (u.x - u.px) * alpha, y = u.py + (u.y - u.py) * alpha;
        v.wx = x * S; v.wz = y * S; v.wy = Math.max(-0.32, this.map.heightAt(x, y)) + (u.flags.phased && u.isHero && !u.flags.busy ? 0.9 + Math.sin(t * 3) * 0.1 : 0);
        v.root.position.set(v.wx, v.wy, v.wz); v.rot = lerpAng(v.rot, -u.facing, Math.min(1, dt * 22)); v.root.rotation.y = v.rot;
        if (u.isHero) {
          animateHero(v, u, t, sdt);
          const op = u.flags.invis ? 0.35 : 1; if (v.op !== op) { v.op = op; v.mat.transparent = v.gmat.transparent = op < 1; v.mat.opacity = v.gmat.opacity = op; }
        } else animateSimple(v, u, t, sdt);
        const sp = t - u.anim.spawn; v.root.scale.y = v.root.scale.x * (sp < 0.3 ? 0.3 + sp / 0.3 * 0.7 : 1);
        // status particles
        if (!this.paused && u.mods.length && Math.random() < 0.5) { const f = u.flags, top = v.wy + v.height;
          if (f.stun) this.fx.p(v.wx + Math.cos(t * 9) * 0.35, top + 0.15, v.wz + Math.sin(t * 9) * 0.35, 0, 0.2, 0, 0.35, 0.3, 0xffe060, 1.5);
          if (f.root) this.fx.p(v.wx + (Math.random() - 0.5) * 0.8, v.wy + 0.1, v.wz + (Math.random() - 0.5) * 0.8, 0, 1.2, 0, 0.5, 0.28, 0x80ff60, 1.2);
          if (f.silence) this.fx.p(v.wx, top + 0.2, v.wz, (Math.random() - 0.5) * 0.6, 0.5, 0, 0.4, 0.28, 0xb060ff, 1.3);
          if (f.sleep) this.fx.p(v.wx, top + 0.2, v.wz, 0.3, 0.8, 0, 0.9, 0.3, 0xff9ae0, 1.2);
          const m = u.mods[(Math.random() * u.mods.length) | 0]; if (m.dps) this.fx.p(v.wx + (Math.random() - 0.5) * 0.5, v.wy + 0.5 + Math.random(), v.wz + (Math.random() - 0.5) * 0.5, 0, 1.4, 0, 0.5, 0.26, m.color ?? 0xff8040, 1.3); else if (m.hps) this.fx.p(v.wx + (Math.random() - 0.5) * 0.6, v.wy + 0.3, v.wz + (Math.random() - 0.5) * 0.6, 0, 1.6, 0, 0.7, 0.26, 0x70ff90, 1.3); else if (m.shield > 0 || m.flags?.includes('mimmune')) this.fx.p(v.wx + Math.cos(t * 5 + m.applied) * 0.6, v.wy + 0.9 + Math.sin(t * 3) * 0.5, v.wz + Math.sin(t * 5 + m.applied) * 0.6, 0, 0, 0, 0.3, 0.3, m.flags ? 0xffe0a0 : 0x80d0ff, 1.4); }
      }
      // screen-space info for bars and picking
      v3.set(v.wx, v.wy + v.height + 0.25, v.wz).project(cam); v.behind = v3.z > 1 || Math.abs(v3.x) > 1.2 || Math.abs(v3.y) > 1.3; v.sx = (v3.x * 0.5 + 0.5) * W; v.sy = (-v3.y * 0.5 + 0.5) * H;
      v3.set(v.wx, v.wy + v.height * 0.45, v.wz); const d = v3.distanceTo(cam.position); v3.project(cam); v.cx = (v3.x * 0.5 + 0.5) * W; v.cy = (-v3.y * 0.5 + 0.5) * H; v.ppm = H / (tanF * d); v.pr = Math.max(u.radius * S * 1.5, v.height * 0.42) * v.ppm;
    }
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i]; c.t += sdt;
      if (c.building) { c.v.root.position.y -= sdt * c.v.height * 0.5; c.v.root.rotation.z = Math.sin(c.t * 40) * 0.02; }
      else { c.v.root.rotation.z = Math.min(1.45, c.t * 5); if (c.t > 0.8) c.v.root.position.y -= sdt * 0.9; }
      if (c.t > (c.building ? 2 : 1.8)) { this.root.remove(c.v.root); this.corpses.splice(i, 1); }
    }
  }
  indicators() {
    const f = this.fx, h = this.hero, T = this.targeting, hv = this.hover;
    f.rangeRing.visible = f.aoeRing.visible = f.hoverRing.visible = f.atkRing.visible = false;
    f.selRing.visible = !h.dead; if (!h.dead) f.placeRing(f.selRing, h.px + (h.x - h.px) * 0.5, h.py + (h.y - h.py) * 0.5, h.radius + 28);
    if (hv && hv !== h) f.placeRing(f.hoverRing, hv.x, hv.y, hv.radius + 24, hv.team === this.team ? 0x60ff80 : hv.team === TEAM.NEUTRAL ? 0xffd060 : 0xff5050);
    if (T && !h.dead) {
      if (T.amove) f.placeRing(f.rangeRing, h.x, h.y, h.stats.range + h.radius, 0xff8040);
      else { const def = T.inst.def, r = h.castRange(T.inst); if (r) f.placeRing(f.rangeRing, h.x, h.y, r, 0x80d0ff); if (def.radius && def.type === 'point') f.placeRing(f.aoeRing, this.mouse.gx, this.mouse.gy, def.radius, def.color); }
    } else if (this.hud.hoverRange) f.placeRing(f.rangeRing, h.x, h.y, this.hud.hoverRange, 0x80d0ff);
    if (this.inspect && (this.inspect.dead || !this.world.canSee(this.team, this.inspect))) this.inspect = null;
  }
  visibleAt(x, y) { return this.world.unitsIn(x, y, 1900, u => !u.dead && u.team === this.team && (u.x - x) ** 2 + (u.y - y) ** 2 <= this.world.visionOf(u) ** 2).length > 0; }
  vol(x, y) { const d = Math.hypot(x - this.cam.x, y - this.cam.y); return Math.max(0, 1 - d / 2600); }
  text(x, y, str, color, size = 15, life = 0.9) { if (this.texts.length < 60) this.texts.push({ x, y, str, color, size, life, t: 0, ox: (Math.random() - 0.5) * 30 }); }
  drain() {
    const w = this.world, me = this.hero;
    for (const e of w.events) {
      if (e.fx) { if (e.t === 'telegraph' || this.visibleAt(e.x, e.y)) { e.enemy = e.team !== undefined && e.team !== this.team; if (e.t !== 'telegraph' || !e.enemy || this.visibleAt(e.x, e.y)) this.fx.handle(e); } continue; }
      const u = e.unit, seen = u && w.canSee(this.team, u);
      switch (e.t) {
        case 'dmg': if (seen && (e.unit === me || (e.src && (e.src.owner || e.src) === me) || (e.crit && e.unit.isHero)) && e.amount >= 1 && !(e.dot && e.amount < 6)) this.text(u.x, u.y, (e.crit ? '✦' : '') + Math.round(e.amount), e.unit === me ? '#ff5a4a' : e.type === 'magic' ? '#b9a0ff' : e.type === 'pure' ? '#ffe070' : '#ffffff', e.crit ? 21 : 13 + Math.min(7, e.amount / 60)); break;
        case 'heal': if (seen && e.amount >= 5 && (u === me || u.isHero)) this.text(u.x, u.y, '+' + Math.round(e.amount), '#70ff90', 14); break;
        case 'gold': if (u === me) { this.text(e.x, e.y, '+' + e.amount, '#ffd84a', 16, 1.2); this.sfx.play('gold', 0.8); } break;
        case 'miss': if (seen) this.text(u.x, u.y, 'miss', '#cccccc', 12); break;
        case 'deny': if (seen) this.text(u.x, u.y, '!', e.killer.team === this.team ? '#ffffff' : '#ff6a5a', 24, 1.0); break;
        case 'deliver': if (u === me) { this.hud.msg('Courier delivered your items', '#ffd84a'); this.sfx.play('buy'); } break;
        case 'glyph': this.sfx.play('level', 0.6); break;
        case 'hit': if (seen) { const v = this.views.get(u.id); if (v) this.fx.burst(v.wx, v.wy + v.height * 0.5, v.wz, e.src.def.projSpeed ? 0xffe0a0 : 0xffffff, 3, 2, 0.25, 0.22); this.sfx.play(e.src.def.projSpeed ? 'shot' : 'hit', this.vol(u.x, u.y) * (e.src === me || u === me ? 1 : 0.45)); } break;
        case 'cast': if (seen) { this.sfx.play('cast', this.vol(u.x, u.y) * (u === me ? 1 : 0.6)); if (u.isHero && !e.def.isItem) this.text(u.x, u.y, e.def.name, '#' + (e.def.color ?? 0xffffff).toString(16).padStart(6, '0'), 13, 1.1); } break;
        case 'levelup': if (seen) this.fx.levelUp(u.x, u.y); if (u === me) { this.sfx.play('level'); this.hud.msg(`Level ${u.level}!`, '#ffe070'); } break;
        case 'death': {
          const v = this.views.get(u.id);
          if (u.isHero) { if (v) v.deadT = 0; if (seen) this.fx.explode(u.x, u.y, u.def.color, false); }
          else if (v) { this.views.delete(u.id); this.corpses.push({ v, t: 0, building: u.isBuilding }); if (u.isBuilding) { this.fx.explode(u.x, u.y, u.team ? 0xb080ff : 0xffc24a, true); this.sfx.play(u.kind === 'core' ? 'boom' : 'tower', Math.max(0.35, this.vol(u.x, u.y))); this.rubble(u); } else if (u.kind === 'boss' && seen) this.fx.explode(u.x, u.y, 0xc040ff, true); }
          break; }
        case 'respawn': { const v = this.views.get(u.id); if (v) { v.root.rotation.z = 0; v.deadT = 0; } break; }
        case 'herokill': this.hud.kill(e); if (e.victim === me) { this.sfx.play('death'); } else if (e.killer === me) this.sfx.play('kill'); else this.sfx.play('kill', 0.35); break;
        case 'announce': this.hud.announce(e.text, e.kind, e.team); if (e.kind === 'win') this.sfx.play(e.team === this.team ? 'win' : 'lose'); break;
        case 'rune': if (u === me) this.hud.msg('Rune claimed!', '#9cf'); break;
        case 'runes': this.hud.msg('Runes have appeared in the river', '#9cf'); break;
        case 'buy': if (u === me) { this.sfx.play('buy'); if (e.stash) this.hud.msg(`${e.item.name} sent to your stash — the courier will bring it`, '#ffd84a'); } break;
      }
    }
    w.events.length = 0;
  }
  rubble(u) {
    const m = new Mesher(), n = u.kind === 'core' ? 14 : 7, r = u.radius * S;
    for (let i = 0; i < n; i++) { const a = i * 2.4, d = r * (0.2 + ((i * 37) % 10) / 12); m.add(G.rock(), u.team ? 0x3a3648 : 0x6a6458, Math.cos(a) * d, 0.15, Math.sin(a) * d, i, i * 2, 0, 0.4 + ((i * 13) % 7) / 10); }
    const me = new THREE.Mesh(m.geo(), this.gfx.staticMat); me.position.set(u.x * S, this.map.heightAt(u.x, u.y), u.y * S); me.receiveShadow = true; this.root.add(me);
  }
  destroy() { for (const f of this.unbind || []) f(); this.gfx.scene.remove(this.root); }
}
