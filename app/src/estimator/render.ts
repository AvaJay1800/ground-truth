// Turns the comparison into pixels: shaded relief, cut and fill classes, contours.
// One pixel per grid cell; the plan sheet scales the result.
import { mToFt, type UnitSystem } from '../math/units';
import type { Comparison } from './compare';
import { niceStep } from './cutfill';
import type { Layer } from './state';

export interface LegendClass { kind: 'cut' | 'fill' | 'grade'; color: string; label: string; }
export interface Classing { step_m: number; grade_m: number; classes: LegendClass[]; contour_m: number; contourLabel: string; }

// Colorblind-safe pair: blue for cut, orange for fill, light to dark with depth.
const CUT = ['#c9ddf0', '#7fb2dc', '#3a84c4', '#0d4f94'];
const FILL = ['#fddcae', '#fbb163', '#e6831c', '#a9540c'];
const GRADE = '#e4e7e1';

const FT = 0.3048006096;
const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/** Depth classes and contour interval, in round numbers of the display unit. */
export function classing(c: Comparison, system: UnitSystem, tolerance_m: number): Classing {
  const k = system === 'us' ? FT : 1;
  const unit = system === 'us' ? 'ft' : 'm';
  const maxAbs = Math.max(c.result.max_cut_m, c.result.max_fill_m, 0.05) / k;
  const step = niceStep(maxAbs / 4);
  const gradeDisplay = Math.max(tolerance_m / k, system === 'us' ? 0.1 : 0.03);
  const f = (v: number) => (v < 1 ? String(Number(v.toFixed(2))) : String(Number(v.toFixed(1))));
  const classes: LegendClass[] = [];
  for (let i = 3; i >= 0; i--) {
    classes.push({ kind: 'cut', color: CUT[i], label: i === 3 ? `Cut more than ${f(3 * step)} ${unit}` : `Cut ${f(i === 0 ? gradeDisplay : i * step)} to ${f((i + 1) * step)} ${unit}` });
  }
  classes.push({ kind: 'grade', color: GRADE, label: `Within ${f(gradeDisplay)} ${unit} of grade` });
  for (let i = 0; i < 4; i++) {
    classes.push({ kind: 'fill', color: FILL[i], label: i === 3 ? `Fill more than ${f(3 * step)} ${unit}` : `Fill ${f(i === 0 ? gradeDisplay : i * step)} to ${f((i + 1) * step)} ${unit}` });
  }
  // Contours: about a dozen across the relief of the site.
  let zMin = Infinity, zMax = -Infinity;
  for (let i = 0; i < c.existing.length; i += 7) { const z = c.existing[i]; if (z === z) { if (z < zMin) zMin = z; if (z > zMax) zMax = z; } }
  const interval = Math.max(niceStep(((zMax - zMin) / k) / 12), system === 'us' ? 1 : 0.25);
  return { step_m: step * k, grade_m: gradeDisplay * k, classes, contour_m: interval * k, contourLabel: `${f(interval)} ${unit} contours` };
}

/** Lambert shade of a surface lit from the northwest, about 0.65 on level ground. */
function shadeAt(z: Float32Array, w: number, h: number, c: number, r: number, cell: number, exaggeration: number): number {
  const i = r * w + c;
  const zc = z[i];
  const zl = c > 0 && z[i - 1] === z[i - 1] ? z[i - 1] : zc;
  const zr = c < w - 1 && z[i + 1] === z[i + 1] ? z[i + 1] : zc;
  const zu = r > 0 && z[i - w] === z[i - w] ? z[i - w] : zc;
  const zd = r < h - 1 && z[i + w] === z[i + w] ? z[i + w] : zc;
  const dzdx = ((zr - zl) / (2 * cell)) * exaggeration;
  const dzdn = ((zu - zd) / (2 * cell)) * exaggeration;
  // Normal (-dzdx, -dzdn, 1) against light from the northwest, 45 degrees up: (-0.5, 0.5, 0.707).
  return (0.5 * dzdx - 0.5 * dzdn + 0.7071) / Math.sqrt(dzdx * dzdx + dzdn * dzdn + 1);
}

function onContour(z: Float32Array, w: number, h: number, c: number, r: number, interval: number): boolean {
  const i = r * w + c;
  const a = Math.floor(z[i] / interval);
  if (c < w - 1 && z[i + 1] === z[i + 1] && Math.floor(z[i + 1] / interval) !== a) return true;
  return r < h - 1 && z[i + w] === z[i + w] && Math.floor(z[i + w] / interval) !== a;
}

/** The two halves of the before-and-after view: the same drawing style on both, so only the ground changes across the line. */
export type RenderKind = Layer | 'before' | 'after';

/** RGBA pixels for the chosen layer. Existing ground outside the graded area is drawn as quiet gray relief for context. */
export function renderLayer(c: Comparison, cl: Classing, sheet: RenderKind): Uint8ClampedArray {
  const pair = sheet === 'before' || sheet === 'after' || sheet === 'swipe';
  // The takeoff grid and the haul plan are drawn over the cut and fill map.
  const layer = sheet === 'takeoff' || sheet === 'haul' ? 'cutfill' : sheet === 'after' ? 'design' : pair ? 'existing' : sheet;
  const { width: w, height: h, cell } = c.grid;
  const px = new Uint8ClampedArray(w * h * 4);
  const cut = CUT.map(rgb), fill = FILL.map(rgb), grade = rgb(GRADE);
  // Gentle sites need the relief stretched to read at all; steep ones do not.
  let zMin = Infinity, zMax = -Infinity;
  for (let i = 0; i < c.existing.length; i += 5) { const z = c.existing[i]; if (z === z) { if (z < zMin) zMin = z; if (z > zMax) zMax = z; } }
  const relief = Math.max(0.5, zMax - zMin), span = Math.max(w, h) * cell;
  const ex = Math.min(8, Math.max(1.5, 0.12 / (relief / span)));
  for (let r = 0; r < h; r++) {
    for (let col = 0; col < w; col++) {
      const i = r * w + col, o = i * 4;
      const e = c.existing[i], d = c.design[i], dz = c.diff[i];
      const hasE = e === e, hasD = d === d;
      if (!hasE && !hasD) continue;   // transparent: the paper shows through
      const graded = dz === dz;
      const showDesign = graded && layer !== 'existing';
      const surf = showDesign || (!hasE && hasD) ? c.design : c.existing;
      const s = shadeAt(surf, w, h, col, r, cell, ex);
      let R: number, G: number, B: number;
      if (graded && layer === 'cutfill') {
        const a = Math.abs(dz);
        const k = a <= cl.grade_m ? -1 : Math.min(3, Math.floor(a / cl.step_m));
        const base = k < 0 ? grade : dz < 0 ? cut[k] : fill[k];
        const f = Math.min(1.12, Math.max(0.72, 1 + (s - 0.7071) * 0.9));
        R = base[0] * f; G = base[1] * f; B = base[2] * f;
      } else {
        // Relief only: cool gray for existing, a warmer paper tone for the design surface.
        const v = Math.min(252, Math.max(150, 226 + (s - 0.7071) * 190));
        if (layer === 'design' && graded) { R = v; G = v - 4; B = v - 14; } else { R = v - 6; G = v - 2; B = v; }
        if (!graded && layer !== 'existing' && !pair) { R = R * 0.55 + 252 * 0.45; G = G * 0.55 + 253 * 0.45; B = B * 0.55 + 251 * 0.45; }
      }
      if (onContour(surf, w, h, col, r, cl.contour_m)) {
        const ink = pair ? 0.34 : graded && layer !== 'existing' ? 0.42 : 0.2;
        R = R * (1 - ink) + 23 * ink; G = G * (1 - ink) + 33 * ink; B = B * (1 - ink) + 43 * ink;
      }
      px[o] = R; px[o + 1] = G; px[o + 2] = B; px[o + 3] = 255;
    }
  }
  return px;
}

/**
 * Cut and fill alone, to lay over an aerial photo: the class colors where earth moves, and nothing anywhere else.
 * Cells within tolerance of grade and cells outside the graded area are left clear so the photo shows through.
 */
export function renderOverlay(c: Comparison, cl: Classing): Uint8ClampedArray {
  const { width: w, height: h } = c.grid;
  const px = new Uint8ClampedArray(w * h * 4);
  const cut = CUT.map(rgb), fill = FILL.map(rgb);
  for (let i = 0; i < w * h; i++) {
    const dz = c.diff[i];
    if (dz !== dz) continue;
    const a = Math.abs(dz);
    if (a <= cl.grade_m) continue;
    const base = (dz < 0 ? cut : fill)[Math.min(3, Math.floor(a / cl.step_m))];
    const o = i * 4;
    px[o] = base[0]; px[o + 1] = base[1]; px[o + 2] = base[2]; px[o + 3] = 255;
  }
  return px;
}

/** Depth the way it is written on a grade stake: "C 4.2" or "F 1.8". */
export function stake(dz_m: number, system: UnitSystem, grade_m = 0): string {
  if (dz_m !== dz_m) return '';
  const v = system === 'us' ? mToFt(Math.abs(dz_m)) : Math.abs(dz_m);
  if (Math.abs(dz_m) <= grade_m) return 'On grade';
  return `${dz_m < 0 ? 'C' : 'F'} ${v.toFixed(v < 10 ? 2 : 1)}`;
}
