// Procedural models: every hero, creep and structure is assembled from primitives (no external art assets).
// Models face +X. Limbs are separate meshes so they can be animated procedurally.
import * as THREE from 'three';
import { Mesher, G } from './scene.js';
import { TEAM_COLOR } from '../data/constants.js';

const BODY = {
  slim: { leg: 0.85, legW: 0.15, tw: 0.42, th: 0.62, td: 0.26, arm: 0.72, armW: 0.11, head: 0.2 },
  bulky: { leg: 0.8, legW: 0.21, tw: 0.68, th: 0.7, td: 0.4, arm: 0.8, armW: 0.17, head: 0.21 },
  robe: { leg: 0.85, legW: 0, robe: 1, tw: 0.42, th: 0.6, td: 0.28, arm: 0.7, armW: 0.11, head: 0.2 },
  golem: { leg: 0.6, legW: 0.27, tw: 0.95, th: 0.85, td: 0.62, arm: 1.0, armW: 0.25, head: 0.2 },
  beast: { leg: 0.8, legW: 0.17, tw: 0.56, th: 0.62, td: 0.4, arm: 0.85, armW: 0.14, head: 0.21, lean: 0.25 },
  naga: { leg: 0.8, legW: 0, naga: 1, tw: 0.44, th: 0.62, td: 0.28, arm: 0.7, armW: 0.11, head: 0.2 },
  treant: { leg: 0.7, legW: 0.2, tw: 0.6, th: 0.9, td: 0.5, arm: 0.95, armW: 0.14, head: 0.24 },
  small: { leg: 0.42, legW: 0.15, tw: 0.46, th: 0.46, td: 0.34, arm: 0.5, armW: 0.11, head: 0.27 },
};
const METAL = 0xb8bcc6, DARK = 0x22222a, GOLD = 0xe0b040, WOOD = 0x6a4a2a;

function weapon(kind, R, Lh, B, L) {
  const y = -B.arm, gl = L.glow;
  switch (kind) {
    case 'sword': R.add(G.box(), METAL, 0.5, y, 0, 0, 0, 0, 0.95, 0.07, 0.03).add(G.box(), GOLD, 0.05, y, 0, 0, 0, 0, 0.05, 0.26, 0.07); break;
    case 'greatsword': R.add(G.box(), 0x8a9098, 0.75, y, 0, 0, 0, 0, 1.4, 0.16, 0.04).add(G.box(), DARK, 0.03, y, 0, 0, 0, 0, 0.07, 0.42, 0.09).glow(G.box(), gl, 0.75, y, 0, 0, 0, 0, 1.2, 0.03, 0.05); break;
    case 'axe': R.add(G.cyl(0.03, 0.03, 6), WOOD, 0.4, y, 0, 0, 0, Math.PI / 2, 1, 1.1, 1).add(G.box(), METAL, 0.85, y + 0.12, 0, 0, 0, 0, 0.3, 0.5, 0.04).add(G.box(), METAL, 0.85, y - 0.1, 0, 0, 0, 0, 0.22, 0.28, 0.04); break;
    case 'spear': R.add(G.cyl(0.025, 0.025, 6), WOOD, 0.45, y, 0, 0, 0, Math.PI / 2, 1, 2.0, 1).glow(G.cone(4), gl, 1.55, y, 0, 0, 0, -Math.PI / 2, 0.14, 0.4, 0.14); break;
    case 'bow': R.add(G.torus(0.035, Math.PI), WOOD, 0.12, y, 0, 0, 0, -Math.PI / 2, 1.3, 1.3, 1.3).glow(G.box(), gl, 0.12, y, 0, 0, 0, 0, 0.012, 1.3, 0.012); break;
    case 'daggers': R.add(G.box(), METAL, 0.3, y, 0, 0, 0, 0, 0.5, 0.06, 0.02); Lh.add(G.box(), METAL, 0.3, y, 0, 0, 0, 0, 0.5, 0.06, 0.02).glow(G.box(), gl, 0.3, y, 0, 0, 0, 0, 0.4, 0.02, 0.03); R.glow(G.box(), gl, 0.3, y, 0, 0, 0, 0, 0.4, 0.02, 0.03); break;
    case 'staff': R.add(G.cyl(0.03, 0.035, 6), WOOD, 0.08, y + 0.4, 0, 0, 0, 0, 1, 1.9, 1).glow(G.gem(), gl, 0.08, y + 1.45, 0, 0, 0, 0, 0.26, 0.36, 0.26); break;
    case 'orb': R.glow(G.sph(), gl, 0.2, y - 0.05, 0, 0, 0, 0, 0.3); Lh.glow(G.sph(), gl, 0.2, y - 0.05, 0, 0, 0, 0, 0.18); break;
    case 'gun': R.add(G.box(), 0x4a4a52, 0.4, y + 0.03, 0, 0, 0, 0, 0.95, 0.1, 0.09).add(G.box(), WOOD, 0.02, y - 0.03, 0, 0, 0, 0, 0.3, 0.16, 0.08).glow(G.box(), gl, 0.85, y + 0.03, 0, 0, 0, 0, 0.1, 0.12, 0.11); break;
    case 'wrench': R.add(G.cyl(0.03, 0.03, 6), METAL, 0.25, y, 0, 0, 0, Math.PI / 2, 1, 0.7, 1).add(G.torus(0.2, 4.6), METAL, 0.62, y, 0, 0, 0, 0.8, 0.26).glow(G.sph(), gl, 0.62, y, 0, 0, 0, 0, 0.1); break;
    case 'claws': for (const M of [R, Lh]) for (let i = -1; i <= 1; i++) M.add(G.cone(4), 0xe8e8e0, 0.14, y - 0.05, i * 0.06, 0, 0, -1.9, 0.05, 0.32, 0.05); break;
    case 'fists': for (const M of [R, Lh]) M.add(G.rock(), L.c2, 0, y, 0, 0, 0, 0, B.armW * 2.3).glow(G.box(), gl, 0.02, y + 0.02, 0, 0.5, 0.5, 0, B.armW * 1.4, 0.04, B.armW * 2.1); break;
    case 'anchor': R.add(G.cyl(0.04, 0.04, 6), 0x555a60, 0.5, y, 0, 0, 0, Math.PI / 2, 1, 1.3, 1).add(G.torus(0.14, Math.PI), 0x555a60, 1.05, y, 0, 0, 0, Math.PI / 2, 0.7).add(G.torus(0.2), 0x555a60, -0.12, y, 0, 0, 0, 0, 0.2); break;
    case 'shield': Lh.add(G.cyl(0.5, 0.5, 8), L.c2, 0.16, y + 0.15, 0, 0, 0, Math.PI / 2, 0.85, 0.07, 0.95).add(G.cyl(0.5, 0.5, 8), METAL, 0.2, y + 0.15, 0, 0, 0, Math.PI / 2, 0.3, 0.08, 0.3).glow(G.box(), gl, 0.21, y + 0.15, 0, 0, 0, 0, 0.02, 0.6, 0.06);
      R.add(G.cyl(0.03, 0.03, 6), WOOD, 0.3, y, 0, 0, 0, Math.PI / 2, 1, 0.7, 1).add(G.rock(), METAL, 0.68, y, 0, 0, 0, 0, 0.26); break;
  }
}
function headGear(kind, H, r, L) {
  const gl = L.glow;
  switch (kind) {
    case 'helm': H.add(G.sph(), METAL, 0, 0.04, 0, 0, 0, 0, r * 2.25, r * 2.0, r * 2.25).add(G.box(), L.c2, -0.02, r * 1.25, 0, 0, 0, 0, r * 1.6, r * 0.7, 0.05).add(G.box(), DARK, r * 0.95, 0, 0, 0, 0, 0, 0.04, r * 0.3, r * 1.2); break;
    case 'hood': H.add(G.cone(8), L.c1, -0.03, r * 0.55, 0, 0, 0, 0.25, r * 2.9, r * 2.6, r * 2.9); break;
    case 'horns': for (const s of [-1, 1]) H.add(G.cone(5), 0xe0d8c0, 0.02, r * 1.1, s * r * 0.8, s * 0.6, 0, 0.3, r * 0.5, r * 1.9, r * 0.5); break;
    case 'crown': H.add(G.cyl(0.5, 0.45, 8), GOLD, 0, r * 0.85, 0, 0, 0, 0, r * 2.0, r * 0.5, r * 2.0); for (let i = 0; i < 5; i++) H.glow(G.cone(4), gl, Math.cos(i * 1.256) * r * 0.85, r * 1.35, Math.sin(i * 1.256) * r * 0.85, 0, 0, 0, r * 0.3, r * 0.7, r * 0.3); break;
    case 'hat': H.add(G.cyl(0.5, 0.5, 10), L.c1, 0, r * 0.75, 0, 0, 0, 0, r * 4.2, 0.03, r * 4.2).add(G.cone(8), L.c1, -0.03, r * 1.9, 0, 0, 0, 0.3, r * 2.1, r * 2.6, r * 2.1).add(G.cyl(0.5, 0.5, 10), L.c2, 0, r * 0.9, 0, 0, 0, 0, r * 2.15, 0.07, r * 2.15); break;
    case 'mask': H.add(G.sph(), L.c1, -0.02, 0.02, 0, 0, 0, 0, r * 2.2).add(G.box(), 0xe8e8f0, r * 0.85, -r * 0.1, 0, 0, 0, 0, 0.05, r * 1.1, r * 1.3); break;
    case 'halo': H.glow(G.torus(0.06), gl, 0, r * 1.9, 0, Math.PI / 2, 0, 0, r * 2.6).add(G.sph(), 0xf0e8d0, -0.05, r * 0.3, 0, 0, 0, 0, r * 2.15, r * 1.9, r * 2.15); break;
    case 'wolf': H.add(G.box(), L.c1, r * 1.0, -r * 0.2, 0, 0, 0, 0, r * 1.4, r * 0.8, r * 0.9).add(G.box(), DARK, r * 1.7, -r * 0.1, 0, 0, 0, 0, r * 0.25, r * 0.3, r * 0.4); for (const s of [-1, 1]) H.add(G.cone(4), L.c1, -0.02, r * 1.2, s * r * 0.6, 0, 0, 0, r * 0.6, r * 1.1, r * 0.4); break;
    case 'antlers': for (const s of [-1, 1]) H.add(G.cyl(0.03, 0.05, 5), 0x7a5a3a, 0, r * 1.5, s * r * 0.9, s * 0.7, 0, 0, 1, r * 3, 1).add(G.cyl(0.02, 0.03, 5), 0x7a5a3a, 0.1, r * 2.2, s * r * 1.5, s * 0.3, 0, -0.6, 1, r * 1.6, 1).add(G.sph(), 0x5aa838, 0, r * 2.9, s * r * 1.9, 0, 0, 0, r * 1.2); break;
    case 'crest': H.add(G.box(), L.c2, -r * 0.2, r * 1.1, 0, 0, 0, -0.5, r * 2.4, r * 1.2, 0.05).add(G.box(), L.c2, r * 0.5, 0, r * 1.0, 0, 0.4, 0, r, r * 1.4, 0.04).add(G.box(), L.c2, r * 0.5, 0, -r * 1.0, 0, -0.4, 0, r, r * 1.4, 0.04); break;
    case 'goggles': H.add(G.sph(), 0xc86a2a, -0.03, r * 0.35, 0, 0, 0, 0, r * 2.2, r * 1.7, r * 2.2); for (const s of [-1, 1]) H.add(G.cyl(0.5, 0.5, 8), 0x8a6a30, r * 0.9, r * 0.1, s * r * 0.42, 0, 0, Math.PI / 2, r * 0.7, 0.1, r * 0.7).glow(G.cyl(0.5, 0.5, 8), gl, r * 0.97, r * 0.1, s * r * 0.42, 0, 0, Math.PI / 2, r * 0.5, 0.02, r * 0.5); break;
    default: H.add(G.sph(), L.hair ?? 0x3a2a20, -0.04, r * 0.3, 0, 0, 0, 0, r * 2.15, r * 1.8, r * 2.15);
  }
}
function extras(list, T, B, L, floaters) {
  const gl = L.glow, sy = B.th * 0.92, hz = B.tw / 2;
  for (const e of list || []) switch (e) {
    case 'pauldrons': for (const s of [-1, 1]) T.add(G.sph(), L.c2, 0, sy + 0.04, s * (hz + 0.06), 0, 0, 0, B.armW * 3.0, B.armW * 2.2, B.armW * 3.0).add(G.cone(4), METAL, 0, sy + 0.24, s * (hz + 0.1), s * 0.5, 0, 0, 0.1, 0.26, 0.1); break;
    case 'cape': T.add(G.box(), L.c2, -B.td / 2 - 0.05, sy - 0.62, 0, 0, 0, 0.12, 0.04, 1.3, B.tw * 1.25); break;
    case 'wings': for (const s of [-1, 1]) { T.add(G.box(), 0xf8f4e8, -B.td / 2 - 0.25, sy + 0.2, s * 0.55, s * 0.5, s * 0.5, 0.5, 0.05, 1.2, 0.5).glow(G.box(), gl, -B.td / 2 - 0.4, sy + 0.5, s * 0.95, s * 0.8, s * 0.6, 0.6, 0.03, 1.0, 0.3); } break;
    case 'tail': for (let i = 0; i < 5; i++) T.add(G.sph(), i === 4 ? L.glow : L.c1, -B.td / 2 - 0.16 * (i + 1), 0.1 + i * i * 0.035, 0, 0, 0, 0, 0.24 - i * 0.035); break;
    case 'quiver': T.add(G.cyl(0.08, 0.07, 6), WOOD, -B.td / 2 - 0.08, sy - 0.2, 0.08, 0.5, 0, 0, 1, 0.6, 1); for (let i = 0; i < 3; i++) T.glow(G.box(), gl, -B.td / 2 - 0.08, sy + 0.15, 0.2 + i * 0.03, 0.5, 0, 0, 0.02, 0.2, 0.02); break;
    case 'backpack': T.add(G.box(), 0x5a4a3a, -B.td / 2 - 0.14, sy - 0.22, 0, 0, 0, 0, 0.26, 0.4, B.tw * 0.8).glow(G.cyl(0.5, 0.5, 6), gl, -B.td / 2 - 0.18, sy + 0.08, 0.1, 0, 0, 0, 0.09, 0.22, 0.09).add(G.cyl(0.5, 0.5, 6), METAL, -B.td / 2 - 0.18, sy + 0.05, -0.1, 0, 0, 0, 0.08, 0.3, 0.08); break;
    case 'scarf': T.add(G.torus(0.2), L.c2, 0, B.th + 0.02, 0, Math.PI / 2, 0, 0, 0.36).add(G.box(), L.c2, -B.td / 2 - 0.25, B.th - 0.1, 0.1, 0, 0.2, 0.9, 0.5, 0.03, 0.12); break;
    case 'ponytail': T.add(G.cone(5), L.hair ?? 0x3a2a20, -0.3, B.th + 0.3, 0, 0, 0, 1.9, 0.14, 0.6, 0.14); break;
    case 'flames': for (const s of [-1, 0, 1]) T.glow(G.cone(5), gl, -0.05 - Math.abs(s) * 0.02, sy + (s ? 0.25 : 0.1) , s * (hz + 0.02), 0, 0, 0, 0.18, s ? 0.5 : 0.01, 0.18); T.glow(G.box(), gl, B.td / 2 + 0.01, sy * 0.5, 0, 0, 0, 0.8, 0.02, 0.5, 0.06).glow(G.box(), gl, B.td / 2 + 0.01, sy * 0.6, 0.15, 0, 0, -0.5, 0.02, 0.35, 0.05); break;
    case 'rocks': for (let i = 0; i < 4; i++) floaters.add(G.rock(), L.c1, Math.cos(i * 1.57) * 0.85, sy + 0.2 + (i % 2) * 0.3, Math.sin(i * 1.57) * 0.85, i, i, 0, 0.2 + (i % 2) * 0.08); T.glow(G.box(), gl, B.td / 2 + 0.01, sy * 0.55, 0, 0, 0, 0.6, 0.02, 0.6, 0.05); break;
    case 'shards': for (let i = 0; i < 5; i++) floaters.glow(G.gem(), gl, Math.cos(i * 1.256) * 0.8, sy + 0.1 + (i % 2) * 0.35, Math.sin(i * 1.256) * 0.8, 0, i, 0.3, 0.1, 0.32, 0.1); break;
    case 'leaves': T.add(G.sph(), 0x4a9a30, 0, sy + 0.12, hz + 0.05, 0, 0, 0, 0.42).add(G.sph(), 0x5aa838, -0.05, sy + 0.1, -hz - 0.05, 0, 1, 0, 0.36).add(G.sph(), 0x3f8a2a, -B.td / 2, sy - 0.1, 0, 0, 2, 0, 0.5); break;
    case 'ribbons': for (const s of [-1, 1]) T.glow(G.box(), gl, -B.td / 2 - 0.3, sy - 0.1, s * 0.2, 0, s * 0.3, 0.7, 0.7, 0.02, 0.07); break;
    case 'fins': T.add(G.box(), L.c2, -B.td / 2 - 0.12, sy - 0.2, 0, 0, 0, -0.4, 0.3, 0.7, 0.04); break;
  }
}

export function buildHero(def, gfx) {
  const L = def.look, B = BODY[L.body] || BODY.slim, root = new THREE.Group(), body = new THREE.Group();
  const mat = gfx.unitMat.clone(), gmat = gfx.glowMat.clone();
  const mk = (m, parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
    const a = m.geo(), b = m.glowGeo();
    if (a) { const me = new THREE.Mesh(a, mat); me.castShadow = true; g.add(me); }
    if (b) g.add(new THREE.Mesh(b, gmat));
    return g;
  };
  const T = new Mesher(), H = new Mesher(), AR = new Mesher(), AL = new Mesher(), LL = new Mesher(), FL = new Mesher();
  // torso
  if (L.body === 'golem') T.add(G.rock(), L.c1, 0, B.th * 0.5, 0, 0.3, 0.2, 0, B.td * 1.5, B.th * 1.15, B.tw * 1.1).add(G.rock(), L.c2, 0.05, B.th * 0.2, 0, 1, 0, 0, B.td * 1.1, B.th * 0.6, B.tw * 0.8);
  else if (L.body === 'treant') T.add(G.cyl(0.4, 0.5, 7), L.c1, 0, B.th * 0.5, 0, 0, 0, 0, B.td * 1.3, B.th, B.tw).add(G.cyl(0.5, 0.5, 7), L.c2, 0, B.th * 0.25, 0, 0, 0.4, 0, B.td * 1.4, 0.12, B.tw * 1.06);
  else T.add(G.box(), L.c1, 0, B.th * 0.5, 0, 0, 0, 0, B.td, B.th, B.tw).add(G.box(), L.c2, B.td * 0.08, B.th * 0.68, 0, 0, 0, 0, B.td, B.th * 0.42, B.tw * 0.8).add(G.box(), DARK, 0, B.th * 0.06, 0, 0, 0, 0, B.td * 1.06, 0.09, B.tw * 1.04).glow(G.gem(), L.glow, B.td / 2 + 0.03, B.th * 0.66, 0, 0, 0, 0, 0.06, 0.12, 0.1);
  extras(L.extras, T, B, L, FL);
  // head
  H.add(G.sph(), L.skin, 0, 0, 0, 0, 0, 0, B.head * 2);
  for (const s of [-1, 1]) H.glow(G.box(), L.glow, B.head * 0.92, B.head * 0.08, s * B.head * 0.38, 0, 0, 0, 0.03, 0.035, 0.07);
  headGear(L.head, H, B.head, L);
  // arms (hang down from the shoulder pivot)
  for (const A of [AR, AL]) A.add(G.box(), L.c1, 0, -B.arm * 0.27, 0, 0, 0, 0, B.armW * 1.25, B.arm * 0.55, B.armW * 1.25).add(G.box(), L.skin, 0, -B.arm * 0.72, 0, 0, 0, 0, B.armW, B.arm * 0.5, B.armW).add(G.box(), L.c2, 0, -B.arm * 0.6, 0, 0, 0, 0, B.armW * 1.2, 0.1, B.armW * 1.2);
  weapon(L.weapon, AR, AL, B, L);
  if (B.legW) LL.add(G.box(), L.c2, 0, -B.leg * 0.3, 0, 0, 0, 0, B.legW * 1.15, B.leg * 0.6, B.legW * 1.15).add(G.box(), L.skin === L.c1 ? L.c2 : L.c1, 0, -B.leg * 0.72, 0, 0, 0, 0, B.legW, B.leg * 0.5, B.legW).add(G.box(), DARK, B.legW * 0.3, -B.leg * 0.95, 0, 0, 0, 0, B.legW * 1.7, B.leg * 0.12, B.legW * 1.15);
  const v = { root, body, def, mat, gmat, phase: Math.random() * 6, B };
  root.add(body); body.position.y = B.leg; if (B.lean) body.rotation.z = -B.lean;
  v.torso = mk(T, body);
  v.head = mk(H, body, B.lean ? 0.18 : 0.02, B.th + B.head * 0.85, 0);
  v.armR = mk(AR, body, 0, B.th * 0.9, B.tw / 2 + B.armW * 0.7); v.armL = mk(AL, body, 0, B.th * 0.9, -B.tw / 2 - B.armW * 0.7);
  if (B.legW) { const lg = LL.geo(); v.legR = new THREE.Group(); v.legL = new THREE.Group(); for (const [g, s] of [[v.legR, 1], [v.legL, -1]]) { g.position.set(0, B.leg, s * B.tw * 0.26); const me = new THREE.Mesh(lg, mat); me.castShadow = true; g.add(me); root.add(g); } }
  if (B.robe) { const Rb = new Mesher().add(G.cyl(0.32, 0.62, 10), L.c1, 0, B.leg * 0.52, 0, 0, 0, 0, B.tw * 1.5, B.leg * 1.06, B.tw * 1.5).add(G.cyl(0.62, 0.64, 10), L.c2, 0, 0.06, 0, 0, 0, 0, B.tw * 1.52, 0.1, B.tw * 1.52).glow(G.cyl(0.5, 0.5, 10), L.glow, 0, 0.14, 0, 0, 0, 0, B.tw * 1.83, 0.025, B.tw * 1.83); v.robe = mk(Rb, root); }
  if (B.naga) { const N = new Mesher(); for (let i = 0; i < 9; i++) { const k = i / 8; N.add(G.sph(), i % 2 ? L.c1 : L.c2, 0.1 - k * 1.5, B.leg * (1 - k) * (1 - k) + 0.14, Math.sin(k * 5) * 0.28, 0, 0, 0, 0.46 - k * 0.3); } N.glow(G.gem(), L.glow, -1.5, 0.2, Math.sin(5) * 0.28, 0, 0, 0, 0.12, 0.3, 0.12); v.robe = mk(N, root); }
  if (FL.parts.length || FL.glows.length) v.floaters = mk(FL, body);
  root.scale.setScalar(1.22 * (L.h || 1));
  v.height = (B.leg + B.th + B.head * 2 + 0.25) * 1.22 * (L.h || 1);
  v.ranged = !!def.projSpeed;
  return v;
}

// t = world time, u = sim unit
export function animateHero(v, u, t, dt) {
  const B = v.B, moving = u.moving && !u.motion;
  v.blend = (v.blend || 0) + ((moving ? 1 : 0) - (v.blend || 0)) * Math.min(1, dt * 10);
  if (moving) v.phase += dt * (u.stats.ms / 100) * 2.6;
  const sw = Math.sin(v.phase) * 0.75 * v.blend, idle = Math.sin(t * 2 + v.phase);
  if (v.legR) { v.legR.rotation.z = sw; v.legL.rotation.z = -sw; }
  v.body.position.y = B.leg + Math.abs(Math.cos(v.phase)) * 0.05 * v.blend + idle * 0.012 + (B.robe ? 0.06 + idle * 0.03 : 0);
  let aR = -sw * 0.7 + 0.12, aL = sw * 0.7 + 0.12, twist = 0, lean = (B.lean ? -B.lean : 0) - v.blend * 0.08;
  const at = t - u.anim.attack, wind = u.anim.attackDur;
  if (at >= 0 && at < wind + 0.3) {
    if (v.ranged) { const k = at < wind ? at / wind : 1 - (at - wind) / 0.3; aR = 0.12 + k * 1.45; aL = 0.12 + k * 0.9; twist = -k * 0.25; }
    else if (at < wind) { const k = at / wind; aR = 0.12 + k * 2.7; twist = -k * 0.5; }
    else { const k = (at - wind) / 0.3, e = 1 - (1 - Math.min(1, k * 2.2)) ** 2; aR = 2.82 - e * 2.1 + Math.max(0, k - 0.45) * -1.1; twist = -0.5 + e * 1.0 - Math.max(0, k - 0.45) * 0.9; lean -= Math.sin(Math.min(1, k * 1.5) * Math.PI) * 0.22; }
    if (v.def.look.weapon === 'daggers' || v.def.look.weapon === 'claws' || v.def.look.weapon === 'fists') aL = at < wind ? 0.12 + (at / wind) * 1.2 : aL;
  }
  const ct = t - u.anim.cast;
  if (u.cast || u.channel || (ct >= 0 && ct < 0.45)) { const k = u.cast || u.channel ? 1 : 1 - ct / 0.45; aR = aR * (1 - k) + 2.5 * k; aL = aL * (1 - k) + 2.3 * k; lean += 0.12 * k; }
  if (u.motion) { lean -= 0.5; aR = aL = -0.9; }
  if (u.flags.stun || u.flags.sleep) { lean += 0.25; aR = aL = 0.3; v.head.rotation.z = -0.5 + Math.sin(t * 6) * 0.08; } else v.head.rotation.z = 0;
  v.armR.rotation.z = aR; v.armL.rotation.z = aL; v.body.rotation.y = twist; v.body.rotation.z = lean;
  if (v.floaters) { v.floaters.rotation.y = t * 1.3; v.floaters.position.y = Math.sin(t * 1.7) * 0.08; }
  const hit = t - u.anim.hit; v.mat.emissive.setScalar(hit >= 0 && hit < 0.1 ? 0.35 : 0);
  const sc = u.flags.hex ? 0.55 : 1; if (v.hexS !== sc) { v.hexS = sc; v.root.scale.setScalar(1.22 * (v.def.look.h || 1) * sc); }
}

// ------------------------------------------------------------------ simple units (one merged mesh)
const cache = {};
function unitGeo(key, team) {
  const k = key + team; if (cache[k]) return cache[k];
  const tc = TEAM_COLOR[team], m = new Mesher(), dk = team === 0 ? 0x6a5a3a : team === 1 ? 0x3a3050 : 0x4a4a3a;
  switch (key) {
    case 'melee': m.add(G.box(), dk, 0, 0.3, 0.1, 0, 0, 0, 0.14, 0.6, 0.14).add(G.box(), dk, 0, 0.3, -0.1, 0, 0, 0, 0.14, 0.6, 0.14).add(G.box(), tc, 0, 0.85, 0, 0, 0, 0, 0.3, 0.55, 0.42).add(G.sph(), 0xd9a47a, 0.02, 1.27, 0, 0, 0, 0, 0.3).add(G.sph(), METAL, 0, 1.33, 0, 0, 0, 0, 0.34, 0.26, 0.34)
      .add(G.box(), METAL, 0.42, 0.95, 0.3, 0, 0, 0.5, 0.7, 0.06, 0.03).add(G.cyl(0.5, 0.5, 8), tc, 0.18, 0.85, -0.3, 0, 0, Math.PI / 2, 0.5, 0.06, 0.5).add(G.box(), dk, 0, 0.8, 0.27, 0, 0, 0, 0.13, 0.5, 0.12); break;
    case 'ranged': m.add(G.cyl(0.14, 0.3, 8), dk, 0, 0.45, 0, 0, 0, 0, 1, 0.9, 1).add(G.box(), tc, 0, 0.95, 0, 0, 0, 0, 0.26, 0.4, 0.36).add(G.sph(), 0xd9a47a, 0.02, 1.27, 0, 0, 0, 0, 0.28).add(G.cone(8), tc, -0.02, 1.42, 0, 0, 0, 0.2, 0.4, 0.4, 0.4)
      .add(G.cyl(0.025, 0.025, 5), WOOD, 0.2, 0.9, 0.26, 0, 0, 0, 1, 1.5, 1).glow(G.sph(), tc, 0.2, 1.72, 0.26, 0, 0, 0, 0.18); break;
    case 'siege': m.add(G.box(), WOOD, 0, 0.45, 0, 0, 0, 0, 1.3, 0.35, 0.75).add(G.box(), tc, 0, 0.66, 0, 0, 0, 0, 1.1, 0.1, 0.8).add(G.cyl(0.08, 0.1, 6), 0x444, 0.35, 0.95, 0, 0, 0, -1.0, 1, 1.2, 1).glow(G.sph(), tc, 0.82, 1.28, 0, 0, 0, 0, 0.2);
      for (const [x, z] of [[0.45, 0.42], [0.45, -0.42], [-0.45, 0.42], [-0.45, -0.42]]) m.add(G.cyl(0.5, 0.5, 8), DARK, x, 0.26, z, Math.PI / 2, 0, 0, 0.52, 0.1, 0.52); break;
    case 'mossling': m.add(G.sph(), 0x4a7a3a, 0, 0.42, 0, 0, 0, 0, 0.8, 0.7, 0.8).add(G.sph(), 0x6aa84a, 0.1, 0.75, 0, 0, 0, 0, 0.45).add(G.cone(4), 0x8ac85a, -0.05, 1.05, 0, 0, 0, 0.4, 0.16, 0.4, 0.16).glow(G.box(), 0xffe080, 0.33, 0.78, 0.1, 0, 0, 0, 0.03, 0.05, 0.05).glow(G.box(), 0xffe080, 0.33, 0.78, -0.1, 0, 0, 0, 0.03, 0.05, 0.05); break;
    case 'wolf': m.add(G.box(), 0x5a5a66, 0, 0.62, 0, 0, 0, 0, 1.1, 0.42, 0.42).add(G.box(), 0x6a6a78, 0.65, 0.82, 0, 0, 0, 0.3, 0.42, 0.34, 0.36).add(G.box(), 0x3a3a44, 0.9, 0.74, 0, 0, 0, 0, 0.22, 0.16, 0.2).add(G.cone(4), 0x5a5a66, -0.72, 0.7, 0, 0, 0, 1.2, 0.14, 0.55, 0.14);
      for (const [x, z] of [[0.38, 0.15], [0.38, -0.15], [-0.38, 0.15], [-0.38, -0.15]]) m.add(G.box(), 0x4a4a55, x, 0.22, z, 0, 0, 0, 0.13, 0.5, 0.12); for (let i = 0; i < 4; i++) m.add(G.cone(4), 0x8a5a3a, -0.35 + i * 0.25, 0.95, 0, 0, 0, -0.3, 0.12, 0.34, 0.12);
      m.glow(G.box(), 0xff5030, 0.86, 0.9, 0.12, 0, 0, 0, 0.03, 0.04, 0.05).glow(G.box(), 0xff5030, 0.86, 0.9, -0.12, 0, 0, 0, 0.03, 0.04, 0.05); break;
    case 'shardling': m.add(G.gem(), 0x5a8aa8, 0, 0.8, 0, 0, 0, 0, 0.5, 0.9, 0.5).glow(G.gem(), 0x60d0ff, 0, 0.8, 0, 0, 0.8, 0, 0.3, 0.6, 0.3).add(G.gem(), 0x4a7a98, 0.3, 0.5, 0.2, 0.4, 0, 0.3, 0.2, 0.45, 0.2).add(G.gem(), 0x4a7a98, -0.28, 0.55, -0.2, -0.4, 0, -0.3, 0.2, 0.5, 0.2); break;
    case 'sentinel': m.add(G.rock(), 0x77736c, 0, 1.0, 0, 0.3, 0.3, 0, 1.0, 1.1, 1.2).add(G.rock(), 0x8a857c, 0.1, 1.75, 0, 0, 1, 0, 0.5).add(G.rock(), 0x66625c, 0, 0.9, 0.75, 0, 0, 0, 0.45, 0.9, 0.45).add(G.rock(), 0x66625c, 0, 0.9, -0.75, 0, 0, 0, 0.45, 0.9, 0.45).add(G.rock(), 0x5a564f, 0, 0.3, 0.3, 0, 0, 0, 0.42, 0.6, 0.42).add(G.rock(), 0x5a564f, 0, 0.3, -0.3, 0, 0, 0, 0.42, 0.6, 0.42)
      .glow(G.box(), 0x60ffb0, 0.3, 1.78, 0, 0, 0, 0, 0.04, 0.06, 0.3).glow(G.box(), 0x60ffb0, 0.5, 1.05, 0, 0, 0, 0.6, 0.03, 0.5, 0.06); break;
    case 'boss': m.add(G.rock(), 0x4a2a5a, 0, 1.5, 0, 0.2, 0.3, 0, 2.6, 1.7, 1.9).add(G.rock(), 0x5a3070, 1.4, 2.3, 0, 0, 0, 0.3, 1.1, 0.9, 1.0).add(G.box(), 0x3a2048, 2.0, 2.1, 0, 0, 0, 0.1, 0.8, 0.4, 0.7).add(G.cone(5), 0x3a2048, -1.9, 1.2, 0, 0, 0, 1.4, 0.7, 2.2, 0.7);
      for (const s of [-1, 1]) m.add(G.cone(5), 0xe0d8c0, 1.3, 3.0, s * 0.45, s * 0.5, 0, -0.5, 0.22, 0.9, 0.22).add(G.box(), 0x6a3a88, -0.3, 2.6, s * 1.5, s * 0.9, s * 0.3, 0.2, 1.6, 0.06, 1.8).add(G.box(), 0x3a2048, 0.7, 0.5, s * 0.75, 0, 0, 0, 0.4, 1.0, 0.4).add(G.box(), 0x3a2048, -0.8, 0.5, s * 0.75, 0, 0, 0, 0.45, 1.0, 0.45).glow(G.box(), 0xff40ff, 1.93, 2.45, s * 0.3, 0, 0, 0, 0.06, 0.08, 0.14);
      m.glow(G.box(), 0xc040ff, 0.2, 2.38, 0, 0, 0, 0, 1.8, 0.03, 0.12); break;
    case 'skeleton': m.add(G.box(), 0xd8d4c0, 0, 0.3, 0.09, 0, 0, 0, 0.07, 0.6, 0.07).add(G.box(), 0xd8d4c0, 0, 0.3, -0.09, 0, 0, 0, 0.07, 0.6, 0.07).add(G.box(), 0xc8c4b0, 0, 0.85, 0, 0, 0, 0, 0.18, 0.5, 0.34).add(G.sph(), 0xe8e4d0, 0.02, 1.25, 0, 0, 0, 0, 0.28).add(G.box(), 0x8a9098, 0.4, 0.95, 0.26, 0, 0, 0.4, 0.75, 0.07, 0.03).glow(G.box(), 0x70ff70, 0.15, 1.27, 0, 0, 0, 0, 0.03, 0.05, 0.18).glow(G.box(), 0x70ff70, 0.1, 0.85, 0, 0, 0, 0, 0.02, 0.3, 0.1); break;
    case 'treant': m.add(G.cyl(0.2, 0.3, 6), 0x5a4028, 0, 0.6, 0, 0, 0, 0, 1, 1.2, 1).add(G.sph(), 0x4a9a30, 0, 1.4, 0, 0, 0, 0, 0.9, 0.7, 0.9).add(G.cyl(0.05, 0.07, 5), 0x5a4028, 0.1, 0.9, 0.35, 0.9, 0, 0, 1, 0.6, 1).add(G.cyl(0.05, 0.07, 5), 0x5a4028, 0.1, 0.9, -0.35, -0.9, 0, 0, 1, 0.6, 1).glow(G.box(), 0xa0ff60, 0.25, 0.95, 0.08, 0, 0, 0, 0.03, 0.05, 0.05).glow(G.box(), 0xa0ff60, 0.25, 0.95, -0.08, 0, 0, 0, 0.03, 0.05, 0.05); break;
    case 'ward_obs': case 'ward_sentry': { const eye = key === 'ward_obs' ? 0xffe060 : 0x60c0ff; m.add(G.cyl(0.05, 0.08, 6), WOOD, 0, 0.45, 0, 0, 0, 0, 1, 0.9, 1).add(G.cyl(0.5, 0.5, 6), tc, 0, 0.72, 0, 0, 0, 0, 0.22, 0.06, 0.22).add(G.cone(4), WOOD, 0.12, 0.95, 0, 0, 0, -0.5, 0.1, 0.3, 0.1).add(G.cone(4), WOOD, -0.12, 0.95, 0, 0, 0, 0.5, 0.1, 0.3, 0.1).glow(G.gem(), eye, 0, 1.05, 0, 0, 0, 0, 0.22, 0.3, 0.22); break; }
    case 'courier': m.add(G.sph(), 0xd8c8a8, 0, 0.3, 0, 0, 0, 0, 0.5, 0.4, 0.42).add(G.sph(), 0xe8d8b8, 0.26, 0.42, 0, 0, 0, 0, 0.28).add(G.cone(4), 0xe0a040, 0.44, 0.4, 0, 0, 0, -1.57, 0.08, 0.16, 0.08).add(G.box(), tc, -0.02, 0.2, 0, 0, 0, 0, 0.3, 0.2, 0.5).glow(G.box(), 0xffffff, 0.37, 0.48, 0.07, 0, 0, 0, 0.02, 0.03, 0.03).glow(G.box(), 0xffffff, 0.37, 0.48, -0.07, 0, 0, 0, 0.02, 0.03, 0.03);
      for (const sd of [-1, 1]) m.add(G.box(), 0xf4ecd8, -0.05, 0.5, sd * 0.42, sd * 0.5, 0, 0, 0.34, 0.03, 0.6); break;
    case 'turret': m.add(G.cyl(0.3, 0.42, 8), 0x6a5a3a, 0, 0.25, 0, 0, 0, 0, 1, 0.5, 1).add(G.cyl(0.12, 0.12, 6), METAL, 0, 0.7, 0, 0, 0, 0, 1, 0.5, 1).add(G.box(), 0x9a6a2a, 0.05, 1.05, 0, 0, 0, 0, 0.5, 0.3, 0.36).add(G.cyl(0.06, 0.06, 6), 0x444, 0.45, 1.05, 0, 0, 0, Math.PI / 2, 1, 0.5, 1).glow(G.sph(), 0x60f0ff, 0.72, 1.05, 0, 0, 0, 0, 0.12).glow(G.cyl(0.5, 0.5, 8), 0x60f0ff, 0, 0.52, 0, 0, 0, 0, 0.7, 0.03, 0.7); break;
  }
  return (cache[k] = { geo: m.geo(), glow: m.glowGeo() });
}
export function buildSimple(u, gfx) {
  const d = u.def, g = unitGeo(d.model, u.team), root = new THREE.Group(), inner = new THREE.Group();
  const me = new THREE.Mesh(g.geo, gfx.unitMat); me.castShadow = true; inner.add(me);
  if (g.glow) inner.add(new THREE.Mesh(g.glow, gfx.glowMat));
  root.add(inner);
  const sc = (d.big ? 1.35 : 1) * (d.model === 'siege' ? 1.2 : d.model === 'melee' || d.model === 'ranged' || d.model === 'skeleton' ? 1.15 : 1) * (u.kind === 'summon' ? 0.85 + 0.15 * u.hpScale : 1);
  root.scale.setScalar(sc);
  return { root, inner, simple: true, phase: Math.random() * 6, height: (d.model === 'boss' ? 3.6 : d.model === 'sentinel' ? 2.3 : u.kind === 'ward' ? 1.25 : u.kind === 'courier' ? 0.8 : 1.7) * sc };
}
export function animateSimple(v, u, t, dt) {
  if (u.moving) v.phase += dt * 11;
  const at = t - u.anim.attack, wind = u.anim.attackDur; let lunge = 0, tilt = 0;
  if (at >= 0 && at < wind + 0.2) { if (at < wind) { tilt = (at / wind) * 0.25; } else { const k = (at - wind) / 0.2; lunge = Math.sin(k * Math.PI) * 0.28; tilt = 0.25 - k * 0.5; } }
  v.inner.position.set(lunge, u.moving ? Math.abs(Math.sin(v.phase)) * 0.07 : 0, 0);
  v.inner.rotation.z = -tilt + (u.moving ? Math.sin(v.phase) * 0.04 : 0);
  if (u.def.model === 'shardling' || u.def.model === 'boss') v.inner.position.y += Math.sin(t * 2 + v.phase) * 0.06;
  if (u.kind === 'courier') { v.inner.position.y = 1.7 + Math.sin(t * 5 + v.phase) * 0.12; v.inner.rotation.x = Math.sin(t * 9 + v.phase) * 0.12; }
}

// ------------------------------------------------------------------ structures
export function buildStructure(u, gfx) {
  const tc = TEAM_COLOR[u.team], dawn = u.team === 0, stone = dawn ? 0xb8ad94 : 0x5a5470, stone2 = dawn ? 0x8f8672 : 0x443e5a, trim = dawn ? 0xd0a040 : 0x8050d0;
  const m = new Mesher(), root = new THREE.Group(), spin = new THREE.Group(); let h = 3, crystalY = 0;
  if (u.kind === 'tower') {
    const k = 1 + (u.def.tier - 1) * 0.12; h = 5.2 * k; crystalY = h + 0.9;
    m.add(G.cyl(0.9, 1.25, 8), stone2, 0, 0.35, 0, 0, 0, 0, 1.15, 0.7, 1.15).add(G.cyl(0.62, 0.9, 8), stone, 0, h * 0.42, 0, 0, 0, 0, 1, h * 0.72, 1).add(G.cyl(0.95, 0.7, 8), stone2, 0, h * 0.8, 0, 0, 0, 0, 1, 0.5, 1).add(G.cyl(0.75, 0.95, 8), stone, 0, h * 0.88, 0, 0, 0.4, 0, 1, 0.35, 1);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; m.add(G.box(), stone2, Math.cos(a) * 0.82, h * 0.98, Math.sin(a) * 0.82, 0, -a, 0, 0.3, 0.55, 0.3).add(G.box(), tc, Math.cos(a) * 0.78, h * 0.5, Math.sin(a) * 0.78, 0, -a, 0, 0.05, h * 0.42, 0.5).glow(G.box(), tc, Math.cos(a) * 0.86, h * 0.3, Math.sin(a) * 0.86, 0, -a, 0, 0.03, 0.9, 0.1); }
    m.add(G.cyl(0.5, 0.5, 8), trim, 0, h * 0.63, 0, 0, 0, 0, 1.5, 0.12, 1.5);
    const cm = new Mesher().glow(G.gem(), tc, 0, 0, 0, 0, 0, 0, 0.75, 1.5, 0.75).glow(G.torus(0.04), tc, 0, 0, 0, Math.PI / 2, 0, 0, 1.7);
    spin.add(new THREE.Mesh(cm.glowGeo(), gfx.glowMat)); spin.position.y = crystalY;
  } else if (u.kind === 'barracks') {
    h = 3.2;
    m.add(G.box(), stone2, 0, 0.25, 0, 0, 0, 0, 3.6, 0.5, 3.0).add(G.box(), stone, 0, 1.25, 0, 0, 0, 0, 3.1, 1.6, 2.5).add(G.cyl(0.5, 0.5, 4), tc, 0, 2.6, 0, 0, Math.PI / 4, 0, 4.6, 1.3, 3.7).add(G.box(), DARK, 1.56, 0.95, 0, 0, 0, 0, 0.05, 1.3, 1.0).glow(G.box(), tc, 1.58, 1.75, 0, 0, 0, 0, 0.04, 0.14, 1.2);
    for (const s of [-1, 1]) m.add(G.cyl(0.14, 0.16, 6), stone2, 1.65, 1.1, s * 0.75, 0, 0, 0, 1, 2.2, 1).glow(G.sph(), tc, 1.65, 2.35, s * 0.75, 0, 0, 0, 0.3).add(G.box(), tc, -0.2, 3.6, s * 1.0, 0, 0, 0, 0.05, 0.9, 0.5);
  } else if (u.kind === 'core') {
    h = 6.5; crystalY = 4.2;
    m.add(G.cyl(3.0, 3.4, 12), stone2, 0, 0.3, 0, 0, 0, 0, 1, 0.6, 1).add(G.cyl(2.3, 2.7, 12), stone, 0, 0.85, 0, 0, 0, 0, 1, 0.6, 1).add(G.cyl(1.2, 1.9, 8), stone2, 0, 1.6, 0, 0, 0, 0, 1, 1.0, 1).add(G.cyl(0.5, 0.5, 12), trim, 0, 1.18, 0, 0, 0, 0, 4.7, 0.1, 4.7);
    for (let i = 0; i < 6; i++) { const a = i * 1.047; m.add(G.cyl(0.2, 0.28, 6), stone, Math.cos(a) * 2.6, 2.0, Math.sin(a) * 2.6, 0, 0, 0, 1, 3.4, 1).glow(G.gem(), tc, Math.cos(a) * 2.6, 4.0, Math.sin(a) * 2.6, 0, 0, 0, 0.35, 0.7, 0.35); }
    const cm = new Mesher().glow(G.gem(), tc, 0, 0, 0, 0, 0, 0, 2.0, 3.8, 2.0).glow(G.torus(0.03), tc, 0, 0, 0, Math.PI / 2, 0, 0, 4.4).glow(G.torus(0.03), tc, 0, 0.6, 0, Math.PI / 2 + 0.4, 0, 0, 3.6).glow(G.torus(0.03), tc, 0, -0.6, 0, Math.PI / 2 - 0.4, 0, 0, 3.6);
    spin.add(new THREE.Mesh(cm.glowGeo(), gfx.glowMat)); spin.position.y = crystalY;
  } else {
    h = 2; m.add(G.cyl(1.9, 2.1, 14), stone2, 0, 0.2, 0, 0, 0, 0, 1, 0.4, 1).add(G.cyl(1.6, 1.6, 14), stone, 0, 0.42, 0, 0, 0, 0, 1, 0.12, 1).glow(G.cyl(1.45, 1.45, 14), dawn ? 0x60c0ff : 0xa060ff, 0, 0.5, 0, 0, 0, 0, 1, 0.03, 1).add(G.cyl(0.3, 0.45, 8), stone, 0, 1.0, 0, 0, 0, 0, 1, 1.4, 1).glow(G.gem(), dawn ? 0x80d0ff : 0xc080ff, 0, 2.3, 0, 0, 0, 0, 0.6, 1.1, 0.6);
    for (let i = 0; i < 4; i++) { const a = i * 1.57; m.add(G.cyl(0.14, 0.18, 6), stone2, Math.cos(a) * 2.0, 0.9, Math.sin(a) * 2.0, 0, 0, 0, 1, 1.8, 1).glow(G.sph(), tc, Math.cos(a) * 2.0, 1.95, Math.sin(a) * 2.0, 0, 0, 0, 0.3); }
  }
  const mesh = new THREE.Mesh(m.geo(), gfx.staticMat); mesh.castShadow = mesh.receiveShadow = true; root.add(mesh);
  const gg = m.glowGeo(); if (gg) root.add(new THREE.Mesh(gg, gfx.glowMat));
  root.add(spin);
  return { root, spin, crystalY, building: true, height: h + (crystalY ? 1.2 : 0.4), muzzle: crystalY || h };
}
