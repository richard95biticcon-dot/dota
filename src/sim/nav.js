// Grid navigation: blocked cells + A* with line-of-sight smoothing.
export class Nav {
  constructor(size, cell) {
    this.size = size; this.cell = cell; this.n = Math.ceil(size / cell);
    const N = this.n * this.n;
    this.grid = new Uint8Array(N);          // 1 = blocked
    this.g = new Float32Array(N); this.f = new Float32Array(N);
    this.parent = new Int32Array(N); this.stamp = new Uint32Array(N); this.closed = new Uint32Array(N);
    this.gen = 0;
  }
  cellOf(v) { return Math.floor(v / this.cell); }
  blockedCell(cx, cy) { return cx < 0 || cy < 0 || cx >= this.n || cy >= this.n || this.grid[cy * this.n + cx] === 1; }
  walkable(x, y) { return !this.blockedCell(Math.floor(x / this.cell), Math.floor(y / this.cell)); }
  setCircle(x, y, r, v) {
    const c = this.cell, x0 = this.cellOf(x - r), x1 = this.cellOf(x + r), y0 = this.cellOf(y - r), y1 = this.cellOf(y + r);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      if (cx < 0 || cy < 0 || cx >= this.n || cy >= this.n) continue;
      const px = (cx + 0.5) * c, py = (cy + 0.5) * c;
      if ((px - x) ** 2 + (py - y) ** 2 <= r * r) this.grid[cy * this.n + cx] = v;
    }
  }
  lineClear(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0), steps = Math.ceil(d / (this.cell * 0.3));
    for (let i = 0; i <= steps; i++) {
      const t = steps ? i / steps : 0;
      if (!this.walkable(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
    }
    return true;
  }
  nearestWalkable(x, y) {
    if (this.walkable(x, y)) return { x, y };
    const cx = this.cellOf(x), cy = this.cellOf(y);
    for (let r = 1; r < 40; r++) {
      let best = null, bd = 1e18;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (this.blockedCell(cx + dx, cy + dy)) continue;
        const px = (cx + dx + 0.5) * this.cell, py = (cy + dy + 0.5) * this.cell, d = (px - x) ** 2 + (py - y) ** 2;
        if (d < bd) { bd = d; best = { x: px, y: py }; }
      }
      if (best) return best;
    }
    return { x, y };
  }
  // returns array of waypoints (excluding the start), or [] if unreachable
  findPath(x0, y0, x1, y1, maxIter = 9000) {
    const goal = this.nearestWalkable(x1, y1);
    if (this.lineClear(x0, y0, goal.x, goal.y)) return [goal];
    const n = this.n, c = this.cell;
    let s = this.nearestWalkable(x0, y0);
    const sx = this.cellOf(s.x), sy = this.cellOf(s.y), gx = this.cellOf(goal.x), gy = this.cellOf(goal.y);
    const start = sy * n + sx, end = gy * n + gx;
    if (start === end) return [goal];
    const gen = ++this.gen, { g, f, parent, stamp, closed, grid } = this;
    const heap = [start]; g[start] = 0; f[start] = 0; stamp[start] = gen; parent[start] = -1;
    const push = v => { let i = heap.length; heap.push(v); while (i > 0) { const p = (i - 1) >> 1; if (f[heap[p]] <= f[v]) break; heap[i] = heap[p]; i = p; } heap[i] = v; };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) { let i = 0; const L = heap.length; for (;;) { let l = i * 2 + 1, r = l + 1, m = l; if (l >= L) break; if (r < L && f[heap[r]] < f[heap[l]]) m = r; if (f[heap[m]] >= f[last]) break; heap[i] = heap[m]; i = m; } heap[i] = last; }
      return top;
    };
    let iter = 0, found = false, best = start, bestH = 1e18;
    while (heap.length && iter++ < maxIter) {
      const cur = pop();
      if (closed[cur] === gen) continue; closed[cur] = gen;
      if (cur === end) { found = true; break; }
      const cx = cur % n, cy = (cur / n) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        const ni = ny * n + nx;
        if (grid[ni] || closed[ni] === gen) continue;
        if (dx && dy && (grid[cy * n + nx] || grid[ny * n + cx])) continue;
        const ng = g[cur] + (dx && dy ? 1.4142 : 1);
        if (stamp[ni] !== gen || ng < g[ni]) {
          const ax = Math.abs(nx - gx), ay = Math.abs(ny - gy), h = Math.max(ax, ay) + 0.4142 * Math.min(ax, ay);
          g[ni] = ng; f[ni] = ng + h * 1.001; parent[ni] = cur; stamp[ni] = gen;
          if (h < bestH) { bestH = h; best = ni; }
          push(ni);
        }
      }
    }
    let node = found ? end : best;
    const cells = [];
    while (node !== -1) { cells.push(node); node = parent[node]; }
    cells.reverse();
    const pts = cells.map(i => ({ x: ((i % n) + 0.5) * c, y: (((i / n) | 0) + 0.5) * c }));
    if (found) pts.push(goal);
    // string pulling
    const out = []; let ax = x0, ay = y0, i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && !this.lineClear(ax, ay, pts[j].x, pts[j].y)) j--;
      out.push(pts[j]); ax = pts[j].x; ay = pts[j].y; i = j + 1;
    }
    return out;
  }
}
