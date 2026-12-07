// Existing ground against the design along the section line, cut and fill shaded between them.
import { formatLength, mToFt } from '../../math/units';
import { niceStep, sampleSection } from '../cutfill';
import { comparison, designWord, section, units } from '../state';

export function SectionChart({ width = 352, height = 170 }: { width?: number; height?: number }) {
  const c = comparison.value, s = section.value, u = units.value;
  if (!c || !s) return null;
  const sec = sampleSection(c.existing, c.design, c.grid.width, c.grid.height, s.c0, s.r0, s.c1, s.r1, c.grid.cell);
  const n = sec.dist_m.length;
  const k = u === 'us' ? mToFt(1) : 1, unit = u === 'us' ? 'ft' : 'm';
  let zMin = Infinity, zMax = -Infinity, maxCut = 0, maxFill = 0;
  for (let i = 0; i < n; i++) {
    for (const z of [sec.existing[i], sec.design[i]]) if (z === z) { if (z < zMin) zMin = z; if (z > zMax) zMax = z; }
    const d = sec.design[i] - sec.existing[i];
    if (d === d) { if (-d > maxCut) maxCut = -d; if (d > maxFill) maxFill = d; }
  }
  if (!(zMax > zMin)) return <p class="note">That line does not cross any surveyed ground.</p>;
  const padL = 44, padR = 10, padT = 12, padB = 24;
  const span = Math.max(zMax - zMin, 0.3);
  const lo = zMin - span * 0.08, hi = zMax + span * 0.08;
  const x = (d: number) => padL + (d / sec.length_m) * (width - padL - padR);
  const y = (z: number) => padT + (1 - (z - lo) / (hi - lo)) * (height - padT - padB);
  const line = (arr: Float32Array) => {
    let d = '', pen = false;
    for (let i = 0; i < n; i++) { const z = arr[i]; if (z !== z) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${x(sec.dist_m[i]).toFixed(1)},${y(z).toFixed(1)}`; pen = true; }
    return d;
  };
  // One quad per step between the two lines, colored by which is higher.
  const quads: Array<{ d: string; cut: boolean }> = [];
  for (let i = 0; i + 1 < n; i++) {
    const e0 = sec.existing[i], e1 = sec.existing[i + 1], d0 = sec.design[i], d1 = sec.design[i + 1];
    if (e0 !== e0 || e1 !== e1 || d0 !== d0 || d1 !== d1) continue;
    const x0 = x(sec.dist_m[i]).toFixed(1), x1 = x(sec.dist_m[i + 1]).toFixed(1);
    quads.push({ d: `M${x0},${y(e0).toFixed(1)}L${x1},${y(e1).toFixed(1)}L${x1},${y(d1).toFixed(1)}L${x0},${y(d0).toFixed(1)}Z`, cut: d0 + d1 < e0 + e1 });
  }
  const step = niceStep(((hi - lo) * k) / 3);
  const ticks: number[] = [];
  for (let t = Math.ceil((lo * k) / step) * step; t <= hi * k; t += step) ticks.push(t);
  const len = formatLength(sec.length_m, u, 0);
  const f = (m: number) => `${(m * k).toFixed(1)} ${unit}`;
  return (
    <figure class="section-chart">
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label={`Cross-section from A to B, ${len.value} ${len.unit} long`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={width - padR} y1={y(t / k)} y2={y(t / k)} class="grid" />
            <text x={padL - 5} y={y(t / k) + 3.5} text-anchor="end" class="tick">{t.toLocaleString('en-US', { maximumFractionDigits: 1 })}</text>
          </g>
        ))}
        {quads.map((q, i) => <path key={i} d={q.d} class={q.cut ? 'cutfill cut' : 'cutfill fill'} />)}
        <path d={line(sec.existing)} class="existing" />
        <path d={line(sec.design)} class="design" />
        <text x={padL} y={height - 7} class="end">A</text>
        <text x={width - padR} y={height - 7} text-anchor="end" class="end">B</text>
        <text x={(padL + width - padR) / 2} y={height - 7} text-anchor="middle" class="tick">{len.value} {len.unit}</text>
      </svg>
      <figcaption>
        <span class="key existing">Existing</span><span class="key design">{designWord.value}</span>
        <span>Deepest cut {f(maxCut)}, deepest fill {f(maxFill)} on this line. Heights are stretched to fit.</span>
      </figcaption>
    </figure>
  );
}
