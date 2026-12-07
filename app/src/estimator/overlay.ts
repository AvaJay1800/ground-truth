// Linework drawn over the cut and fill map: the takeoff squares with their volumes,
// and the haul plan's arrows. One set of functions serves the screen and the exports.
import { formatVolume, type UnitSystem } from '../math/units';
import type { Move, MovePlan } from './movement';
import type { Takeoff } from './takeoff';

export interface Pen {
  g: CanvasRenderingContext2D;
  /** Grid column and row to canvas pixels. */
  x(col: number): number;
  y(row: number): number;
  /** Canvas pixels per grid cell. */
  k: number;
  /** Lettering and line scale: 1 on screen, larger on a 2400 px export. */
  s: number;
  system: UnitSystem;
}

const INK = '#17212b', GRAPHITE = '#56626d', PAPER = '#fbfcfa', FLAG = '#d6156f';
const CUT_INK = '#0b4079', FILL_INK = '#8a4208';
const vol = (m3: number, system: UnitSystem) => formatVolume(m3, system).value;

/** Text with a paper halo, so it reads over any class color. */
function haloText(g: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, halo: number) {
  g.lineJoin = 'round'; g.lineWidth = halo; g.strokeStyle = 'rgba(251,252,250,0.9)'; g.strokeText(text, x, y);
  g.fillStyle = color; g.fillText(text, x, y);
}

/** The squares, their row letters and column numbers, and cut over fill in each one that has room. */
export function drawTakeoff(p: Pen, t: Takeoff, faint = false): { numbers: boolean } {
  const { g, s } = p;
  const side = t.per * p.k;
  g.save();
  g.lineWidth = Math.max(1, 1.2 * s); g.strokeStyle = faint ? 'rgba(23,33,43,0.16)' : 'rgba(23,33,43,0.5)';
  for (const q of t.squares) {
    if (!q.cells) continue;
    g.strokeRect(p.x(q.c0), p.y(q.r0), (q.c1 - q.c0) * p.k, (q.r1 - q.r0) * p.k);
  }
  // Letters down the west side, numbers along the north side.
  if (side >= 13 * s) {
    g.font = `600 ${Math.min(13 * s, side * 0.5)}px Barlow, sans-serif`; g.fillStyle = faint ? 'rgba(86,98,109,0.7)' : GRAPHITE; g.textBaseline = 'middle';
    g.textAlign = 'right';
    for (let r = 0; r < t.rows; r++) g.fillText(t.squares[r * t.cols].label.replace(/\d+$/, ''), p.x(t.c0) - 7 * s, p.y(t.r0 + (r + 0.5) * t.per));
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (let c = 0; c < t.cols; c++) g.fillText(String(c + 1), p.x(t.c0 + (c + 0.5) * t.per), p.y(t.r0) - 7 * s);
  }
  const numbers = !faint && side >= 44 * s;
  if (numbers) {
    const size = Math.min(15 * s, side / 4.9);
    g.font = `600 ${size}px Barlow, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const q of t.squares) {
      if (!q.cells) continue;
      const cx = p.x((q.c0 + q.c1) / 2), cy = p.y((q.r0 + q.r1) / 2);
      const lines: Array<[string, string]> = [];
      if (vol(q.cut_m3, p.system) !== '0') lines.push([`C ${vol(q.cut_m3, p.system)}`, CUT_INK]);
      if (vol(q.fill_m3, p.system) !== '0') lines.push([`F ${vol(q.fill_m3, p.system)}`, FILL_INK]);
      // A sliver of a square at the edge has no room for lettering.
      if ((q.c1 - q.c0) * p.k < side * 0.75 || (q.r1 - q.r0) * p.k < side * 0.6) continue;
      lines.forEach(([text, color], i) => haloText(g, text, cx, cy + (i - (lines.length - 1) / 2) * size * 1.2, color, size * 0.32));
    }
  }
  g.restore();
  return { numbers };
}

interface Arrow { x0: number; y0: number; cx: number; cy: number; x1: number; y1: number; w: number; move: Move; }

/** Arrows from cut to fill, thicker for more volume, with the largest labeled. `phase` animates dashes along them. */
export function drawHaul(p: Pen, t: Takeoff, plan: MovePlan, gate: { c: number; r: number } | null, phase: number | null): void {
  const { g, s } = p;
  drawTakeoff(p, t, true);
  g.save();
  const site = plan.moves.filter((m) => m.kind === 'site');
  const off = plan.moves.filter((m) => m.kind === 'out' || m.kind === 'in');
  // Moves on site are the subject of the sheet and get the weight. Lines to the gate stay thin,
  // or a site that mostly exports would be buried under them.
  const biggest = Math.max(1e-9, ...site.map((m) => m.bank_m3));
  const biggestOff = Math.max(1e-9, ...off.map((m) => m.bank_m3));
  const width = (m: Move) => (m.kind === 'site' ? 1.3 + 8.5 * Math.sqrt(m.bank_m3 / biggest) : 0.9 + 2.3 * Math.sqrt(m.bank_m3 / biggestOff)) * s;
  const arrow = (m: Move, x0: number, y0: number, x1: number, y1: number): Arrow => {
    // A slight bow keeps opposing moves from lying on top of each other.
    const dx = x1 - x0, dy = y1 - y0;
    return { x0, y0, cx: (x0 + x1) / 2 - dy * 0.14, cy: (y0 + y1) / 2 + dx * 0.14, x1, y1, w: width(m), move: m };
  };
  const arrows: Arrow[] = [];
  for (const m of site) {
    const a = t.squares[m.from], b = t.squares[m.to];
    arrows.push(arrow(m, p.x(a.cutC), p.y(a.cutR), p.x(b.fillC), p.y(b.fillR)));
  }
  if (gate) {
    for (const m of off) {
      const q = t.squares[m.kind === 'out' ? m.from : m.to];
      const gx = p.x(gate.c), gy = p.y(gate.r);
      arrows.push(m.kind === 'out' ? arrow(m, p.x(q.cutC), p.y(q.cutR), gx, gy) : arrow(m, gx, gy, p.x(q.fillC), p.y(q.fillR)));
    }
  }
  // Gate lines underneath, then moves on site with the largest on top.
  arrows.sort((a, b) => Number(a.move.kind === 'site') - Number(b.move.kind === 'site') || a.move.bank_m3 - b.move.bank_m3);
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const a of arrows) {
    const offSite = a.move.kind !== 'site';
    const color = offSite ? GRAPHITE : INK;
    // Stop the shaft short so the head ends exactly on the point.
    const head = Math.max(7 * s, a.w * 2.4);
    const ang = Math.atan2(a.y1 - a.cy, a.x1 - a.cx);
    const len = Math.hypot(a.x1 - a.x0, a.y1 - a.y0);
    const bx = a.x1 - Math.cos(ang) * head * 0.8, by = a.y1 - Math.sin(ang) * head * 0.8;
    const path = () => { g.beginPath(); g.moveTo(a.x0, a.y0); g.quadraticCurveTo(a.cx, a.cy, len > head ? bx : a.x1, len > head ? by : a.y1); };
    g.setLineDash([]);
    path(); g.strokeStyle = 'rgba(251,252,250,0.85)'; g.lineWidth = a.w + 2.5 * s; g.stroke();
    if (offSite) g.setLineDash([5 * s, 4 * s]);
    path(); g.strokeStyle = color; g.lineWidth = a.w; g.stroke();
    g.setLineDash([]);
    if (len > head) {
      g.beginPath();
      g.moveTo(a.x1, a.y1);
      g.lineTo(a.x1 - Math.cos(ang - 0.42) * head, a.y1 - Math.sin(ang - 0.42) * head);
      g.lineTo(a.x1 - Math.cos(ang + 0.42) * head, a.y1 - Math.sin(ang + 0.42) * head);
      g.closePath(); g.fillStyle = color; g.fill();
    }
    g.beginPath(); g.arc(a.x0, a.y0, Math.max(2.2 * s, a.w * 0.62), 0, Math.PI * 2); g.fillStyle = color; g.fill();
    // Moving dashes show the direction of travel at a glance.
    if (phase !== null && !offSite && a.w >= 2.2 * s) {
      path(); g.setLineDash([a.w * 0.9, a.w * 3.1]); g.lineDashOffset = -phase * (0.5 + a.w * 0.08);
      g.strokeStyle = 'rgba(251,252,250,0.8)'; g.lineWidth = Math.max(1, a.w * 0.34); g.stroke();
      g.setLineDash([]); g.lineDashOffset = 0;
    }
  }
  // Lettering goes on largest first, and a label that would sit on another is left off.
  const placed: Array<[number, number, number, number]> = [];
  const room = (x: number, y: number, w: number, h: number): boolean => {
    for (const r of placed) if (x < r[0] + r[2] && x + w > r[0] && y < r[1] + r[3] && y + h > r[1]) return false;
    placed.push([x, y, w, h]);
    return true;
  };
  g.font = `600 ${12.5 * s}px Barlow, sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'center';
  // Volumes on the largest moves between squares.
  for (const a of arrows.filter((x) => x.move.kind === 'site').reverse().slice(0, 9)) {
    if (Math.hypot(a.x1 - a.x0, a.y1 - a.y0) < 40 * s) continue;
    // The midpoint of the curve, not of the straight line.
    const mx = 0.25 * a.x0 + 0.5 * a.cx + 0.25 * a.x1, my = 0.25 * a.y0 + 0.5 * a.cy + 0.25 * a.y1;
    const text = vol(a.move.bank_m3, p.system), w = g.measureText(text).width + 8 * s, h = 17 * s;
    if (room(mx - w / 2, my - h / 2, w, h)) haloText(g, text, mx, my, INK, 4.5 * s);
  }
  if (!gate) {
    // Without a gate, surplus and shortfall are marked where they sit: a boxed volume where
    // there is room, a small open square where there is not.
    for (const m of off) {
      const q = t.squares[m.kind === 'out' ? m.from : m.to];
      const x = p.x(m.kind === 'out' ? q.cutC : q.fillC), y = p.y(m.kind === 'out' ? q.cutR : q.fillR);
      const text = `${m.kind === 'out' ? 'Out' : 'In'} ${vol(m.bank_m3, p.system)}`;
      const w = g.measureText(text).width + 12 * s, h = 19 * s;
      g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 1.3 * s;
      g.setLineDash(m.kind === 'out' ? [] : [4 * s, 3 * s]);
      if (room(x - w / 2 - 2 * s, y - h / 2 - 2 * s, w + 4 * s, h + 4 * s)) {
        g.beginPath(); g.rect(x - w / 2, y - h / 2, w, h); g.fill(); g.stroke(); g.setLineDash([]);
        g.fillStyle = INK; g.fillText(text, x, y + 0.5 * s);
      } else {
        const d = 4.5 * s;
        g.beginPath(); g.rect(x - d, y - d, 2 * d, 2 * d); g.fill(); g.stroke(); g.setLineDash([]);
      }
    }
  } else {
    const gx = p.x(gate.c), gy = p.y(gate.r);
    g.beginPath(); g.arc(gx, gy, 7 * s, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2.5 * s; g.strokeStyle = FLAG; g.stroke();
    g.font = `600 ${13.5 * s}px Barlow, sans-serif`; g.textAlign = 'left';
    haloText(g, 'Gate', gx + 11 * s, gy - 9 * s, FLAG, 4 * s);
  }
  g.restore();
}
