// Procedural, rotationally symmetric three-lane map. Pure data + helper functions (no rendering).
import { C, makeRng } from './constants.js';
import { Nav } from '../sim/nav.js';

const M = C.MAP;
const R = p => ({ ...p, x: M - p.x, y: M - p.y });        // 180° rotation: Dawn <-> Dusk
const T = p => ({ ...p, x: M - p.y, y: M - p.x });        // mirror across the mid lane: top <-> bottom

function hash(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise2(x, y, seed = 7) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
export function fbm(x, y, seed = 7, oct = 3) {
  let v = 0, amp = 0.5, tot = 0;
  for (let i = 0; i < oct; i++) { v += noise2(x, y, seed + i * 31) * amp; tot += amp; x *= 2.03; y *= 2.03; amp *= 0.5; }
  return v / tot;
}
function distSeg(px, py, a, b) {
  const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy;
  let t = l2 ? ((px - a.x) * vx + (py - a.y) * vy) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - a.x - vx * t, py - a.y - vy * t);
}
function distPoly(px, py, pts) { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, distSeg(px, py, pts[i], pts[i + 1])); return d; }
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const P = (x, y) => ({ x, y });
const BASE = [P(1900, 12500), P(12500, 1900)];
const FOUNTAIN = [P(780, 13620), P(M - 780, M - 13620)];
const top = [P(1900, 12500), P(1700, 10900), P(1700, 2900), P(2100, 2100), P(2900, 1700), P(10900, 1700), P(12500, 1900)];
const LANES = { top, mid: [P(1900, 12500), P(3000, 11400), P(11400, 3000), P(12500, 1900)], bot: top.map(T) };

// Dawn structures; Dusk gets the rotated copy.
const dawnStructs = [
  { type: 'core', x: 1900, y: 12500 }, { type: 'fountain', x: FOUNTAIN[0].x, y: FOUNTAIN[0].y },
  { type: 'tower4', x: 2560, y: 12300, lane: 'base' }, { type: 'tower4', x: 2100, y: 11840, lane: 'base' },
  { type: 'tower3', lane: 'top', x: 1960, y: 10450 }, { type: 'tower2', lane: 'top', x: 1960, y: 7700 }, { type: 'tower1', lane: 'top', x: 1960, y: 4800 },
  { type: 'barracks', lane: 'top', x: 1330, y: 10800 },
  { type: 'tower3', lane: 'mid', x: 3680, y: 11080 }, { type: 'tower2', lane: 'mid', x: 4880, y: 9880 }, { type: 'tower1', lane: 'mid', x: 6180, y: 8580 },
  { type: 'barracks', lane: 'mid', x: 3020, y: 10960 },
];
for (const s of dawnStructs.filter(s => s.lane === 'top')) dawnStructs.push({ ...T(s), lane: 'bot' });

const campsA = [{ x: 3400, y: 8800, tier: 'small' }, { x: 3600, y: 6200, tier: 'medium' }, { x: 5000, y: 7300, tier: 'large' }, { x: 3200, y: 4300, tier: 'medium' }];
const dawnCamps = [...campsA, ...campsA.map(T)];
const pathsA = [
  [P(1700, 8800), P(3400, 8800), P(5000, 7300), P(5900, 8500)],
  [P(1700, 6200), P(3600, 6200), P(5000, 7300), P(6300, 6500)],
  [P(3600, 6200), P(3200, 4300), P(1700, 4000)],
  [P(3200, 4300), P(4400, 4400)], [P(3400, 8800), P(3600, 6200)],
];
const dawnPaths = [...pathsA, ...pathsA.map(p => p.map(T))];
const PATHS = [...dawnPaths, ...dawnPaths.map(p => p.map(R))];
const CAMPS = [...dawnCamps.map(c => ({ ...c, side: 0 })), ...dawnCamps.map(c => ({ ...R(c), side: 1 }))];
const BOSS = P(4550, 4550);
const RUNE_SPOTS = [P(6150, 6050), P(9300, 9450)];

const SQ2 = Math.SQRT2;
export function riverDist(x, y) {
  const u = (x + y) / 2, d = (x - y) / SQ2;
  const off = 360 * Math.sin(((u - M / 2) / M) * Math.PI * 5);
  return Math.abs(d - off);
}
export function laneDist(x, y) { return Math.min(distPoly(x, y, LANES.top), distPoly(x, y, LANES.mid), distPoly(x, y, LANES.bot)); }
export function baseDist(x, y) { return Math.min(Math.hypot(x - BASE[0].x, y - BASE[0].y), Math.hypot(x - BASE[1].x, y - BASE[1].y)); }
export function pathDist(x, y) { let d = 1e9; for (const p of PATHS) d = Math.min(d, distPoly(x, y, p)); return d; }
// -1 = deep Dawn territory, +1 = deep Dusk territory
export function side(x, y) { return Math.max(-1, Math.min(1, ((x - y) / M) * 2.2)); }
function clearingDist(x, y) {
  let d = 1e9;
  for (const c of CAMPS) d = Math.min(d, Math.hypot(x - c.x, y - c.y) - 430);
  d = Math.min(d, Math.hypot(x - BOSS.x, y - BOSS.y) - 640);
  for (const r of RUNE_SPOTS) d = Math.min(d, Math.hypot(x - r.x, y - r.y) - 330);
  return d;
}
function isForest(x, y) {
  if (x < 240 || y < 240 || x > M - 240 || y > M - 240) return true;
  if (laneDist(x, y) < 560 || riverDist(x, y) < 520 || pathDist(x, y) < 260 || clearingDist(x, y) < 0) return false;
  const bd = baseDist(x, y);
  if (bd < 2250) return false;
  if (bd < 2750) return true;
  const q = y >= x ? { x, y } : { x: M - x, y: M - y };
  return fbm(q.x / 1000, q.y / 1000, 11, 3) > 0.46;
}
// gameplay elevation: 0 = river bed, 1 = normal ground, 2 = base plateau. You cannot see uphill.
export function elevAt(x, y) { return riverDist(x, y) < 430 ? 0 : baseDist(x, y) < 2150 ? 2 : 1; }
// terrain height in metres (render units). Gameplay is 2D; this is visual only.
export function heightAt(x, y) {
  const q = y >= x ? { x, y } : { x: M - x, y: M - y };
  let h = -0.75 * (1 - smooth(230, 640, riverDist(x, y)));
  const wild = smooth(500, 1100, laneDist(x, y)) * smooth(2100, 2900, baseDist(x, y));
  h += (fbm(q.x / 1400, q.y / 1400, 3, 3) - 0.35) * 1.5 * wild;
  h += (noise2(q.x / 260, q.y / 260, 5) - 0.5) * 0.12;
  h += 1.1 * (1 - smooth(1950, 2350, baseDist(x, y)));
  const out = Math.max(-x, -y, x - M, y - M, 0);
  const edge = Math.max(0, 300 - Math.min(x, y, M - x, M - y));
  h += smooth(0, 300, edge) * 1.2 + smooth(0, 1800, out) * (7 + 5 * noise2(x / 700, y / 700, 9));
  return h;
}

export function buildMap(seed = 1337) {
  const rng = makeRng(seed);
  const nav = new Nav(M, C.CELL), n = nav.n, c = C.CELL;
  for (let cy = 0; cy < n; cy++) for (let cx = 0; cx < n; cx++) if (isForest((cx + 0.5) * c, (cy + 0.5) * c)) nav.grid[cy * n + cx] = 1;
  // seal unreachable pockets so nothing can ever get stranded
  const seen = new Uint8Array(n * n), q = [nav.cellOf(BASE[0].y) * n + nav.cellOf(BASE[0].x)]; seen[q[0]] = 1;
  while (q.length) {
    const i = q.pop(), cx = i % n, cy = (i / n) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const ni = ny * n + nx; if (seen[ni] || nav.grid[ni]) continue; seen[ni] = 1; q.push(ni);
    }
  }
  const trees = [];
  for (let i = 0; i < n * n; i++) {
    if (!nav.grid[i] && !seen[i]) nav.grid[i] = 1;
    if (!nav.grid[i]) continue;
    const cx = i % n, cy = (i / n) | 0, x = (cx + 0.5) * c, y = (cy + 0.5) * c;
    if (x < 130 || y < 130 || x > M - 130 || y > M - 130) continue;
    trees.push({ x: x + (rng() - 0.5) * 70, y: y + (rng() - 0.5) * 70, s: 0.8 + rng() * 0.6, v: rng(), rot: rng() * 6.28 });
  }
  // sight blockers = trees only (structures never block vision)
  const treeGrid = nav.grid.slice();
  const los = (x0, y0, x1, y1) => {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
    for (let t = 90; t < d - 70; t += 60) if (treeGrid[((((y0 + (dy * t) / d) / c) | 0) * n) + (((x0 + (dx * t) / d) / c) | 0)]) return false;
    return true;
  };
  // distance a sight ray travels before trees or higher ground stop it
  const visRay = (x, y, a, range, e0, fly) => {
    const dx = Math.cos(a), dy = Math.sin(a);
    for (let d = 90; d < range; d += 60) {
      const px = x + dx * d, py = y + dy * d;
      if (px < 0 || py < 0 || px >= M || py >= M) return d;
      if (!fly && (treeGrid[(((py / c) | 0) * n) + ((px / c) | 0)] || elevAt(px, py) > e0)) return Math.min(range, d + 110);
    }
    return range;
  };
  const structures = [];
  for (const s of dawnStructs) structures.push({ ...s, team: 0 });
  // the rotation swaps the outer lanes geographically, so relabel them for Dusk
  const swap = { top: 'bot', bot: 'top' };
  for (const s of dawnStructs) structures.push({ ...R(s), team: 1, lane: swap[s.lane] || s.lane });
  return {
    size: M, nav, lanes: LANES, bases: BASE, fountains: FOUNTAIN, structures, camps: CAMPS, boss: BOSS, runeSpots: RUNE_SPOTS, trees, paths: PATHS,
    heightAt, riverDist, laneDist, baseDist, pathDist, side, elevAt, los, visRay, treeGrid,
  };
}
