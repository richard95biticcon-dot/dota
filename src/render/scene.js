// Renderer, lighting, post-processing, terrain, water, forest and fog of war.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C } from '../data/constants.js';
import { noise2, fbm } from '../data/map.js';

export const S = 0.01;                       // game units -> metres
const M = C.MAP, W = M * S;
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export const QUALITY = {
  low: { shadows: 0, post: false, pr: 1, msaa: 0 },
  medium: { shadows: 1024, post: true, pr: 1.25, msaa: 0 },
  high: { shadows: 2048, post: true, pr: 1.5, msaa: 4 },
  ultra: { shadows: 4096, post: true, pr: 2, msaa: 4 },
};

// ---- geometry helper: merge coloured primitives into one mesh (plus an optional emissive "glow" mesh) ----
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
export class Mesher {
  constructor() { this.parts = []; this.glows = []; }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx, glow = false) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)); g.applyMatrix4(_m);
    const n = g.attributes.position.count, col = new Float32Array(n * 3); _c.set(color); const k = glow ? 2.4 : 1;
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r * k; col[i * 3 + 1] = _c.g * k; col[i * 3 + 2] = _c.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    (glow ? this.glows : this.parts).push(g);
    return this;
  }
  glow(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) { return this.add(geo, color, x, y, z, rx, ry, rz, sx, sy, sz, true); }
  geo() { return this.parts.length ? mergeGeometries(this.parts) : null; }
  glowGeo() { return this.glows.length ? mergeGeometries(this.glows) : null; }
}
const GEO = {};
export const G = {
  box: () => (GEO.box ||= new THREE.BoxGeometry(1, 1, 1)),
  sph: () => (GEO.sph ||= new THREE.IcosahedronGeometry(0.5, 1)),
  blob: () => (GEO.blob ||= new THREE.IcosahedronGeometry(0.5, 0)),
  ball: () => (GEO.ball ||= new THREE.SphereGeometry(0.5, 14, 10)),
  rock: () => (GEO.rock ||= new THREE.DodecahedronGeometry(0.5, 0)),
  gem: () => (GEO.gem ||= new THREE.OctahedronGeometry(0.5, 0)),
  cyl: (rt = 0.5, rb = 0.5, seg = 8) => (GEO['c' + rt + '_' + rb + '_' + seg] ||= new THREE.CylinderGeometry(rt, rb, 1, seg)),
  cone: (seg = 8) => (GEO['k' + seg] ||= new THREE.ConeGeometry(0.5, 1, seg)),
  torus: (t = 0.12, arc = Math.PI * 2) => (GEO['t' + t + '_' + arc] ||= new THREE.TorusGeometry(0.5, t, 6, 16, arc)),
};

export class Gfx {
  constructor(canvas, quality = 'high') {
    this.canvas = canvas; this.qName = quality; this.q = QUALITY[quality] || QUALITY.high;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.q.post, powerPreference: 'high-performance' }));
    r.shadowMap.enabled = this.q.shadows > 0; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog(0x8fb0c8, 60, 190);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.5, 400);
    this.time = { value: 0 };
    // fog of war texture (shared uniform)
    this.fowCanvas = document.createElement('canvas'); this.fowCanvas.width = this.fowCanvas.height = 256;
    this.fowCtx = this.fowCanvas.getContext('2d'); this.fowCtx.fillStyle = '#fff'; this.fowCtx.fillRect(0, 0, 256, 256);
    this.fowTex = new THREE.CanvasTexture(this.fowCanvas); this.fowTex.flipY = false; this.fowTex.minFilter = this.fowTex.magFilter = THREE.LinearFilter; this.fowTex.generateMipmaps = false;
    this.fow = { value: this.fowTex };
    // lights
    this.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x3a3020, 0.9); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d0, 2.6); this.scene.add(this.sun, this.sun.target);
    if (this.q.shadows) {
      const s = this.sun.shadow; this.sun.castShadow = true; s.mapSize.set(this.q.shadows, this.q.shadows);
      Object.assign(s.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 1, far: 220 }); s.bias = -0.0004; s.normalBias = 0.06;
    }
    this.staticMat = this.envMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05, flatShading: true }));
    this.unitMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.12, flatShading: true });
    this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    this.setupPost(); this.resize();
  }
  setupPost() {
    if (!this.q.post) return;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.q.msaa });
    const c = (this.composer = new EffectComposer(this.renderer, rt));
    c.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 0.9); c.addPass(this.bloom);
    this.grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uVig: { value: 0.32 }, uSat: { value: 1.12 }, uTint: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uVig, uSat; uniform vec3 uTint; varying vec2 vUv;
        void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.2126,0.7152,0.0722)); c.rgb = mix(vec3(l), c.rgb, uSat) * uTint;
        vec2 d = vUv - 0.5; c.rgb *= 1.0 - uVig * smoothstep(0.25, 0.85, dot(d,d)*2.2); gl_FragColor = c; }`,
    });
    c.addPass(this.grade); c.addPass(new OutputPass());
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, pr = Math.min(devicePixelRatio || 1, this.q.pr);
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.composer) { this.composer.setPixelRatio(pr); this.composer.setSize(w, h); }
    this.w = w; this.h = h;
  }
  render() { if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); }

  // inject fog-of-war darkening (+ optional wind sway) into a standard material
  envMaterial(mat, sway = false) {
    const fow = this.fow, time = this.time;
    mat.onBeforeCompile = sh => {
      sh.uniforms.uFow = fow; sh.uniforms.uTime = time;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFowUv; uniform float uTime;')
        .replace('#include <project_vertex>', `${sway ? 'float swA = uTime*1.4 + instanceMatrix[3].x*1.7 + instanceMatrix[3].z*1.3; transformed.x += sin(swA)*0.035*position.y*position.y; transformed.z += cos(swA*0.8)*0.025*position.y*position.y;' : ''}
          vec4 fowWp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          fowWp = instanceMatrix * fowWp;
          #endif
          fowWp = modelMatrix * fowWp; vFowUv = fowWp.xz / ${W.toFixed(1)};
          #include <project_vertex>`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFowUv; uniform sampler2D uFow;')
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb *= mix(0.42, 1.0, smoothstep(0.05, 0.6, texture2D(uFow, clamp(vFowUv, 0.0, 1.0)).r));');
    };
    return mat;
  }

  // ------------------------------------------------------------------ world build
  buildWorld(map) {
    this.map = map;
    const sc = this.scene, EXT = 2600, size = (M + EXT * 2) * S, seg = this.qName === 'low' ? 160 : 260;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color(), t = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + size / 2 - EXT * S, wz = pos.getZ(i) + size / 2 - EXT * S, x = wx / S, y = wz / S;
      pos.setX(i, wx); pos.setZ(i, wz); const h = map.heightAt(x, y); pos.setY(i, h);
      const sd = map.side(x, y) * 0.5 + 0.5, n = fbm(x / 500, y / 500, 21, 3), n2 = noise2(x / 130, y / 130, 4);
      c.setRGB(0.2, 0.4, 0.13).lerp(t.setRGB(0.1, 0.27, 0.3), sd);                               // grass: warm (Dawn) -> teal (Dusk)
      c.lerp(t.setRGB(0.34, 0.47, 0.16).lerp(_c.setRGB(0.2, 0.26, 0.42), sd), n * 0.75);
      c.multiplyScalar(0.8 + n2 * 0.4);
      const lane = 1 - smooth(330, 560 + n2 * 120, map.laneDist(x, y)), path = (1 - smooth(120, 280, map.pathDist(x, y))) * 0.7;
      c.lerp(t.setRGB(0.46, 0.36, 0.23).lerp(_c.setRGB(0.36, 0.31, 0.38), sd).multiplyScalar(0.85 + n2 * 0.3), Math.max(lane, path));
      const base = 1 - smooth(1500, 2250, map.baseDist(x, y));
      c.lerp(t.setRGB(0.56, 0.52, 0.42).lerp(_c.setRGB(0.36, 0.33, 0.46), sd).multiplyScalar(0.9 + ((Math.floor(x / 240) + Math.floor(y / 240)) % 2) * 0.1), base * 0.9);
      const rv = 1 - smooth(300, 640, map.riverDist(x, y));
      c.lerp(t.setRGB(0.62, 0.56, 0.4), rv * 0.85); c.lerp(t.setRGB(0.18, 0.3, 0.3), smooth(0.5, 1, rv));
      const out = Math.max(-x, -y, x - M, y - M, 0);
      if (out > 0 || h > 1.6) { const k = smooth(0, 500, out) + smooth(1.6, 3, h) * 0.5; c.lerp(t.setRGB(0.3, 0.3, 0.33).multiplyScalar(0.7 + n * 0.6), Math.min(1, k)); c.lerp(t.setRGB(0.9, 0.93, 1), smooth(7, 11, h)); }
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    const dc = document.createElement('canvas'); dc.width = dc.height = 256; const dx = dc.getContext('2d'), id = dx.createImageData(256, 256);
    for (let i = 0; i < 65536; i++) { const px = i % 256, py = (i / 256) | 0, v = 170 + 85 * (noise2(px / 9, py / 9, 2) * 0.5 + noise2(px / 2.3, py / 2.3, 8) * 0.5); id.data.set([v, v, v, 255], i * 4); }
    dx.putImageData(id, 0, 0);
    const dt = new THREE.CanvasTexture(dc); dt.wrapS = dt.wrapT = THREE.RepeatWrapping; dt.repeat.set(70, 70); dt.colorSpace = THREE.SRGBColorSpace; dt.anisotropy = 4;
    const terrain = new THREE.Mesh(geo, this.envMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, map: dt, roughness: 0.95, metalness: 0 })));
    terrain.receiveShadow = true; sc.add(terrain); this.terrain = terrain;

    // water
    const wgeo = new THREE.PlaneGeometry(size, size); wgeo.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(wgeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: this.time, uFow: this.fow, uNight: { value: 0 } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime, uNight; uniform sampler2D uFow; varying vec3 vW;
        float wv(vec2 p){ return sin(p.x*1.3+uTime*1.1)*sin(p.y*1.7-uTime*0.9) + sin((p.x+p.y)*0.8+uTime*0.6)*0.5; }
        void main(){ vec2 p = vW.xz; float a = wv(p*1.3)*0.5+0.5, b = wv(p*3.3+4.0)*0.5+0.5;
          vec3 col = mix(vec3(0.03,0.2,0.3), vec3(0.12,0.5,0.56), a*0.55+b*0.25); col += smoothstep(0.78,1.0,a*b*1.5)*vec3(0.7,0.9,1.0)*0.55;
          col = mix(col, col*vec3(0.35,0.45,0.9), uNight*0.6);
          col *= mix(0.42, 1.0, smoothstep(0.05,0.6, texture2D(uFow, clamp(p/${W.toFixed(1)},0.0,1.0)).r));
          gl_FragColor = vec4(col, 0.8);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.water.position.set(W / 2, -0.34, W / 2); sc.add(this.water);

    // forest: two instanced tree styles (broadleaf for Dawn lands, pines for Dusk lands)
    const leaf = new Mesher().add(G.cyl(0.1, 0.16, 6), 0x5a3d22, 0, 0.6, 0, 0, 0, 0, 1, 1.2, 1)
      .add(G.sph(), 0x3f8a2a, 0, 1.75, 0, 0, 0, 0, 1.5, 1.25, 1.5).add(G.blob(), 0x4f9a30, 0.42, 2.15, 0.2, 0, 1, 0, 1.0).add(G.blob(), 0x357a26, -0.4, 2.05, -0.25, 0, 2, 0, 1.05).add(G.blob(), 0x5aa838, 0.05, 2.55, 0, 0, 0.5, 0, 0.85).geo();
    const pine = new Mesher().add(G.cyl(0.08, 0.14, 6), 0x4a3526, 0, 0.5, 0, 0, 0, 0, 1, 1, 1)
      .add(G.cone(7), 0x2f6a4a, 0, 1.3, 0, 0, 0, 0, 1.6, 1.3, 1.6).add(G.cone(7), 0x377a55, 0, 2.0, 0, 0, 0.4, 0, 1.25, 1.2, 1.25).add(G.cone(7), 0x40885e, 0, 2.65, 0, 0, 0.8, 0, 0.85, 1.1, 0.85).geo();
    const tmat = this.envMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), true);
    const lists = [[], []];
    for (const tr of map.trees) lists[map.side(tr.x, tr.y) + (tr.v - 0.5) * 0.7 > 0 ? 1 : 0].push(tr);
    const o = new THREE.Object3D();
    [leaf, pine].forEach((g, k) => {
      const im = new THREE.InstancedMesh(g, tmat, lists[k].length); im.castShadow = im.receiveShadow = true;
      lists[k].forEach((tr, i) => {
        o.position.set(tr.x * S, map.heightAt(tr.x, tr.y) - 0.05, tr.y * S); o.rotation.set((tr.v - 0.5) * 0.12, tr.rot, 0); o.scale.setScalar(tr.s * (k ? 1.25 : 1.15) * (0.9 + tr.v * 0.3)); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
        const sd = map.side(tr.x, tr.y) * 0.5 + 0.5; c.setRGB(1, 1, 1).lerp(t.setRGB(0.75, 0.8, 1.5), sd * 0.8).multiplyScalar(0.75 + tr.v * 0.5); if (k === 0 && tr.v > 0.86) c.setRGB(1.7, 1.1, 0.5);
        im.setColorAt(i, c);
      });
      im.frustumCulled = false; sc.add(im);
    });
    // decorative rocks and glowing crystals
    const rnd = (() => { let a = 99; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
    const rocks = [], crystals = [];
    for (let i = 0; i < 2600 && rocks.length < 420; i++) {
      const x = rnd() * M, y = rnd() * M, rd = map.riverDist(x, y);
      if ((rd > 470 && rd < 640) || (!map.nav.walkable(x, y) && rnd() < 0.08)) rocks.push([x, y, 0.25 + rnd() * 0.6]);
      else if (crystals.length < 90 && !map.nav.walkable(x, y) && rnd() < 0.05) crystals.push([x, y, 0.4 + rnd() * 0.7]);
    }
    const rim = new THREE.InstancedMesh(G.rock(), this.envMaterial(new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 0.95, flatShading: true })), rocks.length);
    rocks.forEach(([x, y, s], i) => { o.position.set(x * S, map.heightAt(x, y) + s * 0.15, y * S); o.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); o.scale.set(s, s * 0.7, s * 1.1); o.updateMatrix(); rim.setMatrixAt(i, o.matrix); });
    rim.castShadow = rim.receiveShadow = true; rim.frustumCulled = false; sc.add(rim);
    const cim = new THREE.InstancedMesh(G.gem(), new THREE.MeshBasicMaterial({ toneMapped: false }), crystals.length);
    crystals.forEach(([x, y, s], i) => { o.position.set(x * S, map.heightAt(x, y) + s * 0.5, y * S); o.rotation.set(rnd() * 0.5, rnd() * 3, rnd() * 0.5); o.scale.set(s * 0.35, s * 1.3, s * 0.35); o.updateMatrix(); cim.setMatrixAt(i, o.matrix); const sd = map.side(x, y) > 0; cim.setColorAt(i, c.setRGB(sd ? 1.1 : 2.0, sd ? 0.6 : 1.5, sd ? 2.4 : 0.5)); });
    cim.frustumCulled = false; sc.add(cim);
  }

  // day/night: k = 0 (full day) .. 1 (full night)
  setNight(k) {
    const day = new THREE.Color(0xfff0d0), night = new THREE.Color(0x6f8fff);
    this.sun.color.copy(day).lerp(night, k); this.sun.intensity = 2.6 - 1.25 * k;
    this.hemi.intensity = 0.9 - 0.2 * k; this.hemi.color.set(0xcfe6ff).lerp(_c.set(0x6a7fd0), k);
    this.scene.fog.color.set(0x8fb0c8).lerp(_c.set(0x0c1326), k); this.scene.background = this.scene.fog.color;
    if (this.water) this.water.material.uniforms.uNight.value = k;
    if (this.grade) this.grade.uniforms.uTint.value.setRGB(1 - 0.1 * k, 1 - 0.04 * k, 1 + 0.1 * k);
    if (this.bloom) this.bloom.strength = 0.5 + 0.3 * k;
  }
  // keep the sun's shadow frustum centred on what the camera sees
  aimSun(tx, tz) {
    this.sun.target.position.set(tx, 0, tz); this.sun.position.set(tx - 38, 70, tz + 30); this.sun.target.updateMatrixWorld();
  }
  // Fog of war: every allied unit lights the area it can really see. Sight rays stop at trees and at higher ground,
  // so forests cast shadows and you cannot look up onto a plateau. Flying units light a full circle.
  updateFow(units, team, world) {
    const g = this.fowCtx, N = this.fowCanvas.width, k = N / M, map = world.map;
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
    g.globalCompositeOperation = 'lighter';
    for (const u of units) {
      if (u.dead || u.team !== team) continue;
      const range = world.visionOf(u), r = range * k, x = u.x * k, y = u.y * k, gr = g.createRadialGradient(x, y, r * 0.6, x, y, r);
      gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.beginPath();
      if (world.flies(u)) g.arc(x, y, r, 0, 6.3);
      else {
        let poly = u.isBuilding ? u.fowPoly : null;
        if (!poly) {
          const n = u.isHero || u.isBuilding || u.kind === 'ward' ? 48 : 20, e0 = map.elevAt(u.x, u.y); poly = new Float32Array(n);
          for (let i = 0; i < n; i++) poly[i] = map.visRay(u.x, u.y, (i / n) * 6.2832, range, e0);
          if (u.isBuilding) u.fowPoly = poly;
        }
        for (let i = 0, n = poly.length; i < n; i++) { const a = (i / n) * 6.2832, d = poly[i] * k; i ? g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d) : g.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
        g.closePath();
      }
      g.fill();
    }
    this.fowTex.needsUpdate = true;
  }
}
