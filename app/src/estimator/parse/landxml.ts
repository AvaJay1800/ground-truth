// LandXML surfaces. This is the exchange format Civil 3D, Trimble Business Center,
// OpenRoads and most survey software write. A surface is a list of points
// (<P id="1">northing easting elevation</P>) and faces (<F>1 2 3</F>).
//
// Parsed with string scanning, not a DOM: design files run to hundreds of megabytes
// and a DOM would hold several copies of all of it.
import { makeTin, triangulate, type LinearUnit, type TinSurface } from '../surface';

export interface LandXmlSurface { name: string; tin: TinSurface; points: number; triangles: number; }
export interface LandXmlFile { unit: LinearUnit | null; surfaces: LandXmlSurface[]; }

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`).exec(tag);
  return m ? m[1] : null;
}

function unitOf(text: string): LinearUnit | null {
  const m = /<(Imperial|Metric)\b[^>]*>/.exec(text.slice(0, 20000)) ?? /<(Imperial|Metric)\b[^>]*>/.exec(text);
  if (!m) return null;
  const lu = (attr(m[0], 'linearUnit') ?? '').toLowerCase();
  if (lu.includes('ussurvey')) return 'usft';
  if (lu === 'foot' || lu === 'feet' || lu === 'internationalfoot') return 'ft';
  if (lu.startsWith('met')) return 'm';
  return m[1] === 'Metric' ? 'm' : 'ft';
}

export function parseLandXml(text: string): LandXmlFile {
  if (!/<LandXML\b/.test(text.slice(0, 4000)) && !text.includes('<Surface')) {
    throw new Error('This XML file is not LandXML: it has no <LandXML> root or <Surface> elements.');
  }
  const surfaces: LandXmlSurface[] = [];
  let pos = 0;
  for (;;) {
    const start = text.indexOf('<Surface', pos);
    if (start < 0) break;
    const next = text.charCodeAt(start + 8);
    // Skip <Surfaces> and anything else that merely starts with the same letters.
    if (next !== 32 && next !== 62 && next !== 9 && next !== 10 && next !== 13) { pos = start + 8; continue; }
    const openEnd = text.indexOf('>', start);
    const end = text.indexOf('</Surface>', openEnd);
    if (openEnd < 0 || end < 0) break;
    const name = attr(text.slice(start, openEnd + 1), 'name') ?? `Surface ${surfaces.length + 1}`;
    const body = text.slice(openEnd + 1, end);
    pos = end + 10;

    const ids = new Map<string, number>();
    const pts: number[] = [];
    const pRe = /<P\b([^>]*)>([^<]*)<\/P>/g;
    let m: RegExpExecArray | null;
    while ((m = pRe.exec(body))) {
      const v = m[2].trim().split(/\s+/);
      if (v.length < 3) continue;
      const n = Number(v[0]), e = Number(v[1]), z = Number(v[2]);
      if (!Number.isFinite(n) || !Number.isFinite(e) || !Number.isFinite(z)) continue;
      const id = attr(m[1], 'id') ?? String(ids.size + 1);
      ids.set(id, pts.length / 3);
      pts.push(e, n, z);          // LandXML writes northing first; x is easting
    }
    if (pts.length < 9) continue;
    const points = Float64Array.from(pts);

    const tris: number[] = [];
    const fRe = /<F\b([^>]*)>([^<]*)<\/F>/g;
    while ((m = fRe.exec(body))) {
      if (attr(m[1], 'i') === '1') continue;      // i="1" marks a face the designer made invisible
      const v = m[2].trim().split(/\s+/);
      if (v.length < 3) continue;
      const a = ids.get(v[0]), b = ids.get(v[1]), c = ids.get(v[2]);
      if (a === undefined || b === undefined || c === undefined) continue;
      tris.push(a, b, c);
    }
    // Points with no faces (a survey export, for instance) are triangulated here.
    const tin = tris.length >= 3 ? makeTin(points, Uint32Array.from(tris)) : triangulate(points);
    surfaces.push({ name, tin, points: points.length / 3, triangles: tin.triangles.length / 3 });
  }
  if (!surfaces.length) throw new Error('No surface with points was found in this LandXML file. Export the surface as a TIN (points and faces).');
  return { unit: unitOf(text), surfaces };
}
