// Visual effects: GPU particles, ground decals, beams, lightning, projectiles, zones, indicators.
import * as THREE from 'three';
import { S } from './scene.js';
import { C } from '../data/constants.js';
import { RUNES } from '../data/units.js';

const N = 6000, _c = new THREE.Color();
const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false };

export class Fx {
  constructor(gfx, map) {
    this.gfx = gfx; this.scene = gfx.scene; this.map = map; this.h = (x, y) => Math.max(map.heightAt(x, y), -0.3);
    const g = (this.pgeo = new THREE.BufferGeometry());
    this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3); this.size = new Float32Array(N); this.alpha = new Float32Array(N);
    this.vel = new Float32Array(N * 3); this.life = new Float32Array(N); this.max = new Float32Array(N); this.grav = new Float32Array(N); this.cur = 0;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      ...add, uniforms: { uScale: { value: 600 } },
      vertexShader: 'attribute float size, alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uScale; void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, d) * vA; if (a < 0.01) discard; gl_FragColor = vec4(vC * a, 1.0); }',
    }));
    this.points.frustumCulled = false; this.scene.add(this.points);
    this.trans = []; this.lights = []; this.proj = new Map(); this.zones = new Map(); this.runes = [];
    this.ringGeo = new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2); this.thinRing = new THREE.RingGeometry(0.975, 1, 72).rotateX(-Math.PI / 2);
    this.discGeo = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2); this.planeGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.orbGeo = new THREE.SphereGeometry(1, 10, 8); this.boxGeo = new THREE.BoxGeometry(1, 1, 1); this.cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffffff, 0, 14, 1.6); l.userData.t = 0; this.scene.add(l); this.lights.push(l); }
    const ind = (geo, color, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ ...add, color, opacity: op })); m.visible = false; m.renderOrder = 5; this.scene.add(m); return m; };
    this.selRing = ind(this.ringGeo, 0x60ff80, 0.8); this.hoverRing = ind(this.ringGeo, 0xff5050, 0.8); this.rangeRing = ind(this.thinRing, 0x80d0ff, 0.45); this.aoeRing = ind(this.ringGeo, 0xffffff, 0.8); this.atkRing = ind(this.thinRing, 0xffffff, 0.25);
    for (const sp of map.runeSpots) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ toneMapped: false })); m.position.set(sp.x * S, this.h(sp.x, sp.y) + 1.2, sp.y * S); m.visible = false; this.scene.add(m); this.runes.push(m); }
  }
  // ---------------------------------------------------------------- particles
  p(x, y, z, vx, vy, vz, life, size, color, k = 1, grav = 0) {
    const i = this.cur; this.cur = (i + 1) % N; const j = i * 3;
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z; this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz;
    _c.set(color); this.col[j] = _c.r * k; this.col[j + 1] = _c.g * k; this.col[j + 2] = _c.b * k;
    this.life[i] = this.max[i] = life; this.size[i] = size; this.grav[i] = grav;
  }
  burst(x, y, z, color, n = 16, speed = 3, life = 0.6, size = 0.35, up = 1, grav = 4) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = Math.random() * 1.2, s = speed * (0.4 + Math.random() * 0.6); this.p(x, y, z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s * up, Math.sin(a) * Math.cos(e) * s, life * (0.6 + Math.random() * 0.5), size * (0.6 + Math.random() * 0.7), color, 1.4, grav); }
  }
  flash(x, y, z, color, intensity = 30, life = 0.35) { const l = this.lights.reduce((a, b) => (a.userData.t < b.userData.t ? a : b)); l.position.set(x, y + 1.5, z); l.color.set(color); l.userData.t = life; l.userData.max = life; l.userData.i = intensity; }
  tr(mesh, life, update) { mesh.renderOrder = 4; this.scene.add(mesh); this.trans.push({ mesh, t: 0, life, update }); return mesh; }
  mat(color, opacity = 1) { return new THREE.MeshBasicMaterial({ ...add, color, opacity, side: THREE.DoubleSide }); }

  ring(x, y, r, color, life = 0.5, from = 0.25) {
    const m = new THREE.Mesh(this.ringGeo, this.mat(color)); m.position.set(x * S, this.h(x, y) + 0.1, y * S);
    this.tr(m, life, k => { const e = 1 - (1 - k) ** 3; m.scale.setScalar(r * S * (from + (1 - from) * e)); m.material.opacity = (1 - k) * 1.2; });
    const d = new THREE.Mesh(this.discGeo, this.mat(color, 0.3)); d.position.copy(m.position); d.position.y -= 0.02;
    this.tr(d, life * 0.7, k => { d.scale.setScalar(r * S * (from + (1 - from) * (1 - (1 - k) ** 3))); d.material.opacity = (1 - k) * 0.35; });
  }
  marker(x, y, color) { const m = new THREE.Mesh(this.ringGeo, this.mat(color)); m.position.set(x * S, this.h(x, y) + 0.1, y * S); this.tr(m, 0.45, k => { m.scale.setScalar(0.75 * (1 - k * 0.8)); m.material.opacity = 1 - k; }); }

  handle(e) {
    const x = e.x * S, z = e.y * S, y = this.h(e.x, e.y), col = e.color ?? 0xffffff;
    switch (e.t) {
      case 'ring': { this.ring(e.x, e.y, e.r, col); const n = Math.min(40, 10 + e.r / 14); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, d = e.r * S * Math.sqrt(Math.random()); this.p(x + Math.cos(a) * d, y + 0.2, z + Math.sin(a) * d, 0, 1.5 + Math.random() * 3, 0, 0.5 + Math.random() * 0.4, 0.3, col, 1.3, e.ally ? -1 : 3); } this.flash(x, y, z, col, 12 + e.r / 20); break; }
      case 'burst': this.burst(x, y + 0.9, z, col, 18, e.r * S * 2.6, 0.5, 0.36); this.flash(x, y, z, col, 14); break;
      case 'cone': {
        const g = new THREE.CircleGeometry(e.r * S, 20, -e.a - e.half, e.half * 2).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, this.mat(col, 0.5)); m.position.set(x, y + 0.12, z);
        this.tr(m, 0.4, k => { m.material.opacity = (1 - k) * 0.55; m.scale.setScalar(0.5 + 0.5 * Math.min(1, k * 3)); }).userData.own = true;
        for (let i = 0; i < 30; i++) { const a = e.a + (Math.random() - 0.5) * e.half * 2, s = e.r * S * (1.2 + Math.random() * 1.6); this.p(x, y + 0.9, z, Math.cos(a) * s, (Math.random() - 0.3) * 1.5, Math.sin(a) * s, 0.4 + Math.random() * 0.2, 0.34, col, 1.5); }
        break; }
      case 'beam': {
        const x2 = e.x2 * S, z2 = e.y2 * S, len = Math.hypot(x2 - x, z2 - z), m = new THREE.Mesh(this.planeGeo, this.mat(col, 0.9));
        m.position.set((x + x2) / 2, y + 0.9, (z + z2) / 2); m.rotation.y = -Math.atan2(z2 - z, x2 - x); const w = e.w * S;
        this.tr(m, e.life || 0.4, k => { m.scale.set(len, 1, w * (1 - k)); m.material.opacity = 1 - k; });
        for (let i = 0; i < 26; i++) { const k = Math.random(); this.p(x + (x2 - x) * k, y + 0.9, z + (z2 - z) * k, (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2, 0.5, 0.3, col, 1.5); }
        this.flash((x + x2) / 2, y, (z + z2) / 2, col, 16); break; }
      case 'bolt': {
        const x2 = e.x2 * S, z2 = e.y2 * S, y2 = this.h(e.x2, e.y2) + 1.0, y1 = y + 1.2;
        for (let j = 0; j < 3; j++) { const pts = []; for (let i = 0; i <= 8; i++) { const k = i / 8, w = i && i < 8 ? 0.28 : 0; pts.push(new THREE.Vector3(x + (x2 - x) * k + (Math.random() - 0.5) * w, y1 + (y2 - y1) * k + (Math.random() - 0.5) * w, z + (z2 - z) * k + (Math.random() - 0.5) * w)); }
          const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ ...add, color: _c.set(col).multiplyScalar(2).clone() })); this.tr(l, 0.2, k => { l.material.opacity = 1 - k; }).userData.own = true; }
        this.burst(x2, y2, z2, col, 8, 2.5, 0.3, 0.3); this.flash(x2, y2, z2, col, 10, 0.2); break; }
      case 'skybeam': {
        const m = new THREE.Mesh(this.cylGeo, this.mat(col, 0.9)); m.position.set(x, y + 9, z);
        this.tr(m, 0.4, k => { m.scale.set(0.5 * (1 - k) + 0.05, 18, 0.5 * (1 - k) + 0.05); m.material.opacity = 1 - k; }); this.burst(x, y + 0.3, z, col, 14, 4, 0.5, 0.4); this.flash(x, y, z, col, 22); break; }
      case 'telegraph': {
        const c2 = e.enemy ? 0xff4030 : col, r = e.r * S;
        const a = new THREE.Mesh(this.ringGeo, this.mat(c2, 0.9)); a.position.set(x, y + 0.1, z); a.scale.setScalar(r); this.tr(a, e.life, () => {});
        const d = new THREE.Mesh(this.discGeo, this.mat(c2, 0.28)); d.position.set(x, y + 0.08, z); this.tr(d, e.life, k => { d.scale.setScalar(r * k); d.material.opacity = 0.18 + 0.25 * k; }); break; }
    }
  }
  levelUp(x, y) { const px = x * S, pz = y * S, py = this.h(x, y); this.ring(x, y, 180, 0xffe070, 0.7); for (let i = 0; i < 36; i++) { const a = Math.random() * 6.283; this.p(px + Math.cos(a) * 0.7, py + 0.1, pz + Math.sin(a) * 0.7, 0, 3 + Math.random() * 4, 0, 0.9, 0.36, 0xffe070, 1.5, -1); } this.flash(px, py, pz, 0xffe070, 20, 0.5); }
  explode(x, y, color, big) { const px = x * S, pz = y * S, py = this.h(x, y); this.burst(px, py + 1, pz, color, big ? 120 : 36, big ? 9 : 5, big ? 1.4 : 0.8, big ? 0.7 : 0.45, 1.2, 6); this.burst(px, py + 1, pz, 0xffa040, big ? 60 : 12, big ? 6 : 3, 1, 0.6); this.ring(x, y, big ? 700 : 260, color, 0.8); this.flash(px, py, pz, color, big ? 80 : 30, 0.7); }

  update(dt, time, world, alpha) {
    const { pos, vel, life, max, alpha: al, grav } = this;
    for (let i = 0; i < N; i++) { if (life[i] <= 0) continue; life[i] -= dt; if (life[i] <= 0) { al[i] = 0; continue; } const j = i * 3; vel[j + 1] -= grav[i] * dt; pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt; const k = life[i] / max[i]; al[i] = k < 0.7 ? k / 0.7 : 1; }
    const a = this.pgeo.attributes; a.position.needsUpdate = a.color.needsUpdate = a.size.needsUpdate = a.alpha.needsUpdate = true;
    this.points.material.uniforms.uScale.value = this.gfx.h * 0.9;
    for (let i = this.trans.length - 1; i >= 0; i--) { const t = this.trans[i]; t.t += dt; if (t.t >= t.life) { this.scene.remove(t.mesh); t.mesh.material.dispose(); if (t.mesh.userData.own) t.mesh.geometry.dispose(); this.trans.splice(i, 1); } else t.update(t.t / t.life); }
    for (const l of this.lights) { if (l.userData.t > 0) { l.userData.t -= dt; l.intensity = Math.max(0, l.userData.t / l.userData.max) * l.userData.i; } else l.intensity = 0; }
    // projectiles
    for (const p of world.projectiles) {
      let m = this.proj.get(p);
      if (!m) {
        const mat = new THREE.MeshBasicMaterial({ color: _c.set(p.color ?? 0xffffff).multiplyScalar(2.2).clone(), toneMapped: false }), s = (p.size || 20) * S;
        if (p.shape === 'arrow') { m = new THREE.Mesh(this.boxGeo, mat); m.scale.set(1.3, 0.07, 0.07); }
        else if (p.shape === 'wave') { m = new THREE.Mesh(this.boxGeo, new THREE.MeshBasicMaterial({ ...add, color: p.color, opacity: 0.7 })); m.scale.set(0.5, 1.6, p.width * 2 * S); }
        else if (p.shape === 'crescent') { m = new THREE.Mesh(this.boxGeo, mat); m.scale.set(0.12, 0.5, p.width * S); }
        else { m = new THREE.Mesh(this.orbGeo, mat); m.scale.setScalar(s); }
        if (p.kind === 'linear') m.rotation.y = -p.a;
        this.scene.add(m); this.proj.set(p, m);
      }
      let px = p.x, py = p.y; const ex = p.speed * C.TICK * alpha;
      if (p.kind === 'linear') { px += p.dx * ex; py += p.dy * ex; } else if (p.target) { const dx = p.target.x - p.x, dy = p.target.y - p.y, d = Math.hypot(dx, dy) || 1; px += (dx / d) * Math.min(ex, d); py += (dy / d) * Math.min(ex, d); }
      const wy = this.h(px, py) + (p.shape === 'wave' ? 0.8 : 1.15); m.position.set(px * S, wy, py * S);
      if (p.kind !== 'attack' || p.src?.isHero || Math.random() < 0.4) this.p(px * S + (Math.random() - 0.5) * 0.15, wy + (Math.random() - 0.5) * 0.15, py * S + (Math.random() - 0.5) * 0.15, 0, 0.3, 0, 0.3, (p.size || 20) * S * (p.kind === 'attack' ? 1.6 : 2.4), p.color ?? 0xffffff, 1.2);
      if (p.shape === 'wave') for (let i = 0; i < 3; i++) { const o = (Math.random() - 0.5) * p.width * 2 * S; this.p(px * S - p.dy * o, wy + Math.random(), py * S + p.dx * o, 0, 2, 0, 0.5, 0.4, 0xc0f0ff, 1.3, 3); }
    }
    for (const [p, m] of this.proj) if (p.dead || !world.projectiles.includes(p)) { this.scene.remove(m); m.material.dispose(); this.proj.delete(p); }
    // zones
    for (const z of world.zones) {
      let m = this.zones.get(z);
      if (!m) {
        m = new THREE.Mesh(this.discGeo, new THREE.ShaderMaterial({ ...add, uniforms: { uColor: { value: new THREE.Color(z.color) }, uTime: this.gfx.time, uFade: { value: 1 } },
          vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
          fragmentShader: 'varying vec2 vUv; uniform vec3 uColor; uniform float uTime, uFade; void main(){ vec2 p = vUv*2.0-1.0; float r = length(p); if (r > 1.0) discard; float a = atan(p.y,p.x); float sw = 0.5+0.5*sin(a*5.0 + r*9.0 - uTime*3.0); float al = (0.1 + 0.22*sw*(1.0-r*0.4) + smoothstep(0.86,1.0,r)*0.8) * uFade; gl_FragColor = vec4(uColor*al*1.5, 1.0); }' }));
        m.renderOrder = 3; this.scene.add(m); this.zones.set(z, m);
      }
      m.position.set(z.x * S, this.h(z.x, z.y) + 0.07, z.y * S); m.scale.setScalar(z.radius * S); m.material.uniforms.uFade.value = Math.min(1, (z.until - world.time) * 3, (world.time - (z.until - z.dur)) * 5 + 0.2);
      for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283, d = z.radius * S * Math.sqrt(Math.random()); this.p(m.position.x + Math.cos(a) * d, m.position.y + 0.1, m.position.z + Math.sin(a) * d, 0, 1.5 + Math.random() * 2.5, 0, 0.6, 0.3, z.color, 1.2); }
    }
    for (const [z, m] of this.zones) if (z.dead || !world.zones.includes(z)) { this.scene.remove(m); m.material.dispose(); this.zones.delete(z); }
    world.runes.forEach((r, i) => { const m = this.runes[i]; m.visible = !!r.type; if (r.type) { m.material.color.set(RUNES[r.type].color).multiplyScalar(2); m.rotation.y = time * 2; m.position.y = this.h(r.x, r.y) + 1.2 + Math.sin(time * 2) * 0.15; if (Math.random() < 0.3) this.p(m.position.x, m.position.y, m.position.z, (Math.random() - 0.5), 1.5, (Math.random() - 0.5), 0.7, 0.3, RUNES[r.type].color, 1.4); } });
  }
  placeRing(m, x, y, r, color) { m.visible = true; m.position.set(x * S, this.h(x, y) + 0.09, y * S); m.scale.setScalar(r * S); if (color != null) m.material.color.set(color); }
}
