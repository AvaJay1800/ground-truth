// Where the earth goes: which squares of cut feed which squares of fill, what is left
// to haul away, and what has to be brought in.
//
// The plan minimizes volume times distance, the quantity a mass-haul diagram is drawn
// to reduce. Distances are straight lines between the center of the cut in one square
// and the center of the fill in another. Real haul roads are longer; the plan says so.
import type { Takeoff } from './takeoff';

export type MoveKind = 'site' | 'within' | 'out' | 'in';

export interface Move {
  /** site: one square to another. within: cut and fill in the same square. out: leaves the site. in: brought in. */
  kind: MoveKind;
  /** Index into takeoff.squares, or -1 for off site. */
  from: number;
  to: number;
  /** Bank volume moved. For "in", the bank volume to buy at the borrow source. */
  bank_m3: number;
  /** Straight-line distance, meters. For out and in, the distance to the gate; NaN with no gate. */
  dist_m: number;
}

export interface MovePlan {
  moves: Move[];
  /** Bank volume of cut placed as fill on site: within squares plus between squares. */
  reuse_bank_m3: number;
  within_bank_m3: number;
  site_bank_m3: number;
  out_bank_m3: number;
  in_bank_m3: number;
  /** Volume-weighted mean distance of everything reused on site, meters. */
  avgHaul_m: number;
  /** Longest move between two squares, meters. */
  maxHaul_m: number;
  /** Sum of bank volume times distance for moves on site, m³·m. */
  haul_m3m: number;
}

/**
 * Minimum-cost transportation: ship every unit of supply to demand at the least total
 * volume times distance. Supply and demand must balance. Successive shortest paths with
 * potentials; exact, not a heuristic. Returns flow[i * demand.length + j].
 */
export function transport(supply: number[], demand: number[], cost: (i: number, j: number) => number): Float64Array {
  const n = supply.length, m = demand.length;
  const flow = new Float64Array(n * m);
  if (!n || !m) return flow;
  const total = supply.reduce((x, y) => x + y, 0);
  const eps = Math.max(total, 1) * 1e-12;
  const c = new Float64Array(n * m);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) c[i * m + j] = cost(i, j);
  const a = Float64Array.from(supply), b = Float64Array.from(demand);
  // Nodes: sources 0..n-1, sinks n..n+m-1, then T, the end every sink with demand left leads to.
  // The start is implicit: every source with supply left begins at distance zero.
  const T = n + m, V = T + 1;
  const pot = new Float64Array(V), dist = new Float64Array(V), prev = new Int32Array(V), done = new Uint8Array(V);
  for (let guard = 0; guard < 50 * V + 1000; guard++) {
    dist.fill(Infinity); prev.fill(-1); done.fill(0);
    for (let i = 0; i < n; i++) if (a[i] > eps) dist[i] = 0;
    // Dijkstra on reduced costs. They stay non-negative because of the potentials; the
    // clamp only absorbs rounding.
    for (;;) {
      let u = -1, best = Infinity;
      for (let v = 0; v < V; v++) if (!done[v] && dist[v] < best) { best = dist[v]; u = v; }
      if (u < 0 || u === T) break;
      done[u] = 1;
      if (u < n) {
        for (let j = 0; j < m; j++) {
          const v = n + j;
          if (done[v]) continue;
          const d = best + Math.max(0, c[u * m + j] + pot[u] - pot[v]);
          if (d < dist[v]) { dist[v] = d; prev[v] = u; }
        }
      } else {
        const j = u - n;
        if (b[j] > eps) {
          const d = best + Math.max(0, pot[u] - pot[T]);
          if (d < dist[T]) { dist[T] = d; prev[T] = u; }
        }
        for (let i = 0; i < n; i++) {
          if (done[i] || flow[i * m + j] <= eps) continue;
          const d = best + Math.max(0, -c[i * m + j] + pot[u] - pot[i]);
          if (d < dist[i]) { dist[i] = d; prev[i] = u; }
        }
      }
    }
    const dEnd = dist[T];
    if (dEnd === Infinity) break;
    for (let v = 0; v < V; v++) pot[v] += Math.min(dist[v], dEnd);
    // Bottleneck along the path from a source to the last sink, then push.
    const last = prev[T];
    let push = b[last - n], v = last;
    while (prev[v] >= 0) {
      const u = prev[v];
      if (u >= n) push = Math.min(push, flow[v * m + (u - n)]);   // backward edge: from sink u to source v
      v = u;
    }
    push = Math.min(push, a[v]);
    v = last;
    while (prev[v] >= 0) {
      const u = prev[v];
      if (u < n) flow[u * m + (v - n)] += push; else flow[v * m + (u - n)] -= push;
      v = u;
    }
    a[v] -= push; b[last - n] -= push;
  }
  return flow;
}

/**
 * Plan the moves for a takeoff. `shrink` is compacted volume per bank volume, so a square
 * that needs F of fill in place needs F / shrink of bank cut. `gate` is where trucks enter
 * and leave, in grid cells; without one, off-site moves have no distance. The gate does not
 * change which fill comes from which cut, except to break ties.
 */
export function planMoves(t: Takeoff, cell_m: number, shrink: number, gate?: { c: number; r: number } | null): MovePlan {
  const moves: Move[] = [];
  const src: number[] = [], snk: number[] = [], supply: number[] = [], demand: number[] = [];
  const tiny = Math.max(t.cut_m3, t.fill_m3, 1) * 1e-9;
  t.squares.forEach((q, i) => {
    if (!q.cells) return;
    const need = q.fill_m3 / shrink;
    const within = Math.min(q.cut_m3, need);
    if (within > tiny) moves.push({ kind: 'within', from: i, to: i, bank_m3: within, dist_m: Math.hypot(q.cutC - q.fillC, q.cutR - q.fillR) * cell_m });
    if (q.cut_m3 - within > tiny) { src.push(i); supply.push(q.cut_m3 - within); }
    if (need - within > tiny) { snk.push(i); demand.push(need - within); }
  });
  const sumS = supply.reduce((a, b) => a + b, 0), sumD = demand.reduce((a, b) => a + b, 0);
  // Balance with one off-site node: a sink for surplus, or a source for the shortfall.
  const OFF = -1;
  if (sumS - sumD > tiny) { snk.push(OFF); demand.push(sumS - sumD); }
  else if (sumD - sumS > tiny) { src.push(OFF); supply.push(sumD - sumS); }
  const gateDist = (c: number, r: number) => (gate ? Math.hypot(c - gate.c, r - gate.r) * cell_m : 0);
  const dist = (i: number, j: number): number => {
    const s = src[i], d = snk[j];
    if (s === OFF) { const q = t.squares[d]; return gateDist(q.fillC, q.fillR); }
    if (d === OFF) { const q = t.squares[s]; return gateDist(q.cutC, q.cutR); }
    const a = t.squares[s], b = t.squares[d];
    return Math.hypot(a.cutC - b.fillC, a.cutR - b.fillR) * cell_m;
  };
  // The site is balanced first, the way a superintendent would: fill comes from the nearest
  // cut. The gate only decides between plans that are otherwise as good as each other, so
  // placing it never sends cut across the site to spare a truck a short drive to the gate.
  const GATE_WEIGHT = 0.001;
  const cost = (i: number, j: number): number => (src[i] === OFF || snk[j] === OFF ? dist(i, j) * GATE_WEIGHT : dist(i, j));
  const flow = transport(supply, demand, cost);
  for (let i = 0; i < src.length; i++) {
    for (let j = 0; j < snk.length; j++) {
      const f = flow[i * snk.length + j];
      if (f <= tiny) continue;
      const kind: MoveKind = src[i] === OFF ? 'in' : snk[j] === OFF ? 'out' : 'site';
      moves.push({ kind, from: src[i], to: snk[j], bank_m3: f, dist_m: kind === 'site' || gate ? dist(i, j) : NaN });
    }
  }
  moves.sort((x, y) => y.bank_m3 - x.bank_m3);
  const sum = (k: MoveKind) => moves.reduce((acc, mv) => (mv.kind === k ? acc + mv.bank_m3 : acc), 0);
  const within = sum('within'), site = sum('site');
  let haul = 0, maxHaul = 0;
  for (const mv of moves) {
    if (mv.kind !== 'site' && mv.kind !== 'within') continue;
    haul += mv.bank_m3 * mv.dist_m;
    if (mv.kind === 'site' && mv.dist_m > maxHaul) maxHaul = mv.dist_m;
  }
  return {
    moves, reuse_bank_m3: within + site, within_bank_m3: within, site_bank_m3: site, out_bank_m3: sum('out'), in_bank_m3: sum('in'),
    avgHaul_m: within + site > 0 ? haul / (within + site) : 0, maxHaul_m: maxHaul, haul_m3m: haul,
  };
}

/** One row of the haul-by-distance table: on-site moves whose distance falls in [from, to). */
export interface HaulBand { from_m: number; to_m: number | null; bank_m3: number; moves: number; }

/** Band edges in round numbers of the display unit, in meters. */
export const HAUL_EDGES_FT = [100, 200, 500, 1000, 2000].map((ft) => ft * 0.3048);
export const HAUL_EDGES_M = [30, 60, 150, 300, 600];

/** Earth moved on site, grouped by how far it goes. Earth leaving or arriving is not included. */
export function haulBands(plan: MovePlan, edges_m: number[]): HaulBand[] {
  const bands: HaulBand[] = edges_m.map((to, i) => ({ from_m: i ? edges_m[i - 1] : 0, to_m: to, bank_m3: 0, moves: 0 }));
  bands.push({ from_m: edges_m[edges_m.length - 1] ?? 0, to_m: null, bank_m3: 0, moves: 0 });
  for (const m of plan.moves) {
    if (m.kind !== 'site' && m.kind !== 'within') continue;
    const b = bands.find((x) => x.to_m === null || m.dist_m < x.to_m)!;
    b.bank_m3 += m.bank_m3; b.moves++;
  }
  return bands;
}

/**
 * Overhaul: earth moved on site farther than the free-haul distance. `bank_m3` is how much
 * goes that far; `m3m` is volume times the distance beyond free haul, in cubic meters x meters.
 */
export function overhaul(plan: MovePlan, freeHaul_m: number): { bank_m3: number; m3m: number } {
  let bank = 0, m3m = 0;
  for (const m of plan.moves) {
    if ((m.kind !== 'site' && m.kind !== 'within') || !(m.dist_m > freeHaul_m)) continue;
    bank += m.bank_m3; m3m += m.bank_m3 * (m.dist_m - freeHaul_m);
  }
  return { bank_m3: bank, m3m };
}

/** Overhaul in the unit it is paid in: station yards (yd3 x 100 ft), or m3 x 100 m. */
export const overhaulUnits = (m3m: number, system: 'us' | 'metric'): number => (system === 'us' ? (m3m / 0.764554857984) * (1 / 0.3048006096) / 100 : m3m / 100);
