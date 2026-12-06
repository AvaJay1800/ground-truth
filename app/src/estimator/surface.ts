// Surfaces and the common grid they are compared on.
//
// A surface arrives either as a TIN (triangles from a design package or a survey)
// or as a grid (a drone or lidar DEM). To compare two of them, both are sampled
// at the centers of one shared grid, in meters. Coordinates stay in each file's
// own units until that moment, so nothing is rounded on the way in.
import Delaunator from 'delaunator';

export type LinearUnit = 'm' | 'ft' | 'usft';
/** Meters per unit. The US survey foot is 1200/3937 m, two parts per million longer than the international foot. */
export const UNIT_M: Record<LinearUnit, number> = { m: 1, ft: 0.3048, usft: 1200 / 3937 };
export const UNIT_LABEL: Record<LinearUnit, string> = { m: 'Meters', ft: 'Feet', usft: 'US survey feet' };
/** The same names for the middle of a sentence. */
export const UNIT_WORD: Record<LinearUnit, string> = { m: 'meters', ft: 'feet', usft: 'US survey feet' };

export interface BBox { minX: number; minY: number; maxX: number; maxY: number; }

export interface TinSurface {
  kind: 'tin';
  /** x, y, z triples in the file's units. x is easting, y is northing. */
  points: Float64Array;
  /** Vertex indices, three per triangle. */
  triangles: Uint32Array;
  bbox: BBox;
  zMin: number;
  zMax: number;
}

export interface GridSurface {
  kind: 'grid';
  /** Row-major, top row first, NaN where there is no data. */
  data: Float32Array;
  width: number;
  height: number;
  /** Top-left corner of the top-left cell, in the file's units. */
  originX: number;
  originY: number;
  cellX: number;
  cellY: number;
  bbox: BBox;
  zMin: number;
  zMax: number;
}

export type Surface = TinSurface | GridSurface;

/** The shared comparison grid, in meters. */
export interface GridSpec {
  originX: number;   // west edge
  originY: number;   // north edge
  cell: number;
  width: number;
  height: number;
}

export function bboxOfPoints(points: Float64Array): { bbox: BBox; zMin: number; zMax: number } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, zMin = Infinity, zMax = -Infinity;
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i], y = points[i + 1], z = points[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < zMin) zMin = z; if (z > zMax) zMax = z;
  }
  return { bbox: { minX, minY, maxX, maxY }, zMin, zMax };
}

export function makeTin(points: Float64Array, triangles: Uint32Array): TinSurface {
  return { kind: 'tin', points, triangles, ...bboxOfPoints(points) };
}

/**
 * Delaunay triangulation of loose points (survey shots, contour vertices).
 * Triangles whose longest edge is far longer than typical are dropped, because a
 * Delaunay mesh always fills its convex hull and would otherwise bridge across
 * gaps in the survey with ground nobody measured.
 */
export function triangulate(points: Float64Array, maxEdgeFactor = 10): TinSurface {
  const n = points.length / 3;
  if (n < 3) throw new Error('A surface needs at least three points.');
  const { bbox } = bboxOfPoints(points);
  const coords = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) { coords[2 * i] = points[3 * i] - bbox.minX; coords[2 * i + 1] = points[3 * i + 1] - bbox.minY; }
  const d = new Delaunator(coords);
  const tris = d.triangles;
  const nt = tris.length / 3;
  const longest = new Float64Array(nt);
  for (let t = 0; t < nt; t++) {
    let m = 0;
    for (let e = 0; e < 3; e++) {
      const a = tris[3 * t + e], b = tris[3 * t + (e + 1) % 3];
      const len = Math.hypot(coords[2 * a] - coords[2 * b], coords[2 * a + 1] - coords[2 * b + 1]);
      if (len > m) m = len;
    }
    longest[t] = m;
  }
  const sorted = Float64Array.from(longest).sort();
  const limit = (sorted[Math.floor(nt / 2)] || 0) * maxEdgeFactor;
  const keep: number[] = [];
  for (let t = 0; t < nt; t++) {
    if (maxEdgeFactor <= 0 || longest[t] <= limit) keep.push(tris[3 * t], tris[3 * t + 1], tris[3 * t + 2]);
  }
  return makeTin(points, Uint32Array.from(keep));
}

export function bboxMeters(s: Surface, hScale: number): BBox {
  return { minX: s.bbox.minX * hScale, minY: s.bbox.minY * hScale, maxX: s.bbox.maxX * hScale, maxY: s.bbox.maxY * hScale };
}

export function intersect(a: BBox, b: BBox): BBox | null {
  const r = { minX: Math.max(a.minX, b.minX), minY: Math.max(a.minY, b.minY), maxX: Math.min(a.maxX, b.maxX), maxY: Math.min(a.maxY, b.maxY) };
  return r.maxX > r.minX && r.maxY > r.minY ? r : null;
}

/** A grid of square cells covering a box, snapped outward to whole cells. */
export function gridFor(box: BBox, cell: number): GridSpec {
  const originX = Math.floor(box.minX / cell) * cell;
  const originY = Math.ceil(box.maxY / cell) * cell;
  return {
    originX, originY, cell,
    width: Math.max(1, Math.ceil((box.maxX - originX) / cell)),
    height: Math.max(1, Math.ceil((originY - box.minY) / cell)),
  };
}

/** Sample a TIN at the center of every cell of the grid. Cells no triangle covers stay NaN. */
export function rasterizeTin(tin: TinSurface, hScale: number, vScale: number, g: GridSpec): Float32Array {
  const out = new Float32Array(g.width * g.height).fill(NaN);
  const { points: p, triangles: t } = tin;
  const k = hScale / g.cell;
  const ox = g.originX / g.cell, oy = g.originY / g.cell;
  for (let i = 0; i < t.length; i += 3) {
    const a = 3 * t[i], b = 3 * t[i + 1], c = 3 * t[i + 2];
    // Triangle corners in grid units: column to the right, row downward.
    const ax = p[a] * k - ox, ay = oy - p[a + 1] * k;
    const bx = p[b] * k - ox, by = oy - p[b + 1] * k;
    const cx = p[c] * k - ox, cy = oy - p[c + 1] * k;
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (area === 0 || !Number.isFinite(area)) continue;
    const c0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
    const c1 = Math.min(g.width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
    const r0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
    const r1 = Math.min(g.height - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
    if (c1 < c0 || r1 < r0) continue;
    const za = p[a + 2], zb = p[b + 2], zc = p[c + 2];
    const eps = -1e-9 * Math.abs(area);
    for (let r = r0; r <= r1; r++) {
      const py = r + 0.5;
      for (let col = c0; col <= c1; col++) {
        const px = col + 0.5;
        // Barycentric weights, signed by the triangle's winding so either order works.
        let w0 = (bx - px) * (cy - py) - (cx - px) * (by - py);
        let w1 = (cx - px) * (ay - py) - (ax - px) * (cy - py);
        let w2 = (ax - px) * (by - py) - (bx - px) * (ay - py);
        if (area < 0) { w0 = -w0; w1 = -w1; w2 = -w2; }
        if (w0 < eps || w1 < eps || w2 < eps) continue;
        out[r * g.width + col] = ((w0 * za + w1 * zb + w2 * zc) / Math.abs(area)) * vScale;
      }
    }
  }
  return out;
}

/** Sample a DEM grid at the center of every cell of the comparison grid, bilinear between cell centers. */
export function rasterizeGrid(s: GridSurface, hScale: number, vScale: number, g: GridSpec): Float32Array {
  const out = new Float32Array(g.width * g.height).fill(NaN);
  const d = s.data, w = s.width, h = s.height;
  for (let r = 0; r < g.height; r++) {
    const sy = (g.originY - (r + 0.5) * g.cell) / hScale;
    const fr = (s.originY - sy) / s.cellY - 0.5;
    if (fr < -0.5 || fr > h - 0.5) continue;
    const r0 = Math.min(h - 1, Math.max(0, Math.floor(fr)));
    const r1 = Math.min(h - 1, r0 + 1);
    const ty = Math.min(1, Math.max(0, fr - r0));
    for (let c = 0; c < g.width; c++) {
      const sx = (g.originX + (c + 0.5) * g.cell) / hScale;
      const fc = (sx - s.originX) / s.cellX - 0.5;
      if (fc < -0.5 || fc > w - 0.5) continue;
      const c0 = Math.min(w - 1, Math.max(0, Math.floor(fc)));
      const c1 = Math.min(w - 1, c0 + 1);
      const tx = Math.min(1, Math.max(0, fc - c0));
      const z00 = d[r0 * w + c0], z01 = d[r0 * w + c1], z10 = d[r1 * w + c0], z11 = d[r1 * w + c1];
      let z: number;
      if (z00 === z00 && z01 === z01 && z10 === z10 && z11 === z11) {
        z = (z00 * (1 - tx) + z01 * tx) * (1 - ty) + (z10 * (1 - tx) + z11 * tx) * ty;
      } else {
        // Next to a hole, take the nearest cell rather than smearing no-data into the result.
        z = d[(ty < 0.5 ? r0 : r1) * w + (tx < 0.5 ? c0 : c1)];
      }
      if (z === z) out[r * g.width + c] = z * vScale;
    }
  }
  return out;
}

export function rasterize(s: Surface, hScale: number, vScale: number, g: GridSpec): Float32Array {
  return s.kind === 'tin' ? rasterizeTin(s, hScale, vScale, g) : rasterizeGrid(s, hScale, vScale, g);
}

/** Native point spacing of a surface in its own units: the grid cell, or the typical triangle size. */
export function nativeSpacing(s: Surface): number {
  if (s.kind === 'grid') return Math.min(s.cellX, s.cellY);
  const area = (s.bbox.maxX - s.bbox.minX) * (s.bbox.maxY - s.bbox.minY);
  const nt = Math.max(1, s.triangles.length / 3);
  return Math.sqrt((2 * area) / nt);
}
