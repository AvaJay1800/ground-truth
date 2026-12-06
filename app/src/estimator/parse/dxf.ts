// ASCII DXF surfaces. A DXF file is a long list of (group code, value) line pairs.
// What carries elevation, and what this reader takes:
//   3DFACE      triangles (or quads) of a TIN, used as they are
//   POINT       survey shots
//   LWPOLYLINE  contours: flat polylines with one elevation (group 38)
//   POLYLINE    3D polylines and old-style contours, vertex by vertex
// If the file has faces they define the surface. Otherwise the points and contour
// vertices are triangulated.
import { makeTin, triangulate, type LinearUnit, type TinSurface } from '../surface';

export interface DxfFile { tin: TinSurface; unit: LinearUnit | null; faces: number; points: number; contourVertices: number; }

export function parseDxf(text: string): DxfFile {
  const lines = text.split(/\r?\n/);
  if (lines.length < 4) throw new Error('This DXF file is empty.');
  if (text.startsWith('AutoCAD Binary DXF')) throw new Error('This is a binary DXF. Save it as an ASCII DXF and load it again.');

  // $INSUNITS in the header: 1 inches, 2 feet, 4 millimeters, 5 centimeters, 6 meters.
  let unit: LinearUnit | null = null;
  const iu = text.indexOf('$INSUNITS');
  if (iu >= 0) {
    const m = /\$INSUNITS\s+70\s+(\d+)/.exec(text.slice(iu, iu + 80));
    if (m) unit = m[1] === '2' ? 'ft' : m[1] === '6' ? 'm' : null;
  }

  const vertIndex = new Map<string, number>();
  const facePts: number[] = [];
  const tris: number[] = [];
  const loose: number[] = [];
  let faces = 0, pointCount = 0, contourVertices = 0;

  const vid = (x: number, y: number, z: number): number => {
    const key = `${x},${y},${z}`;
    let i = vertIndex.get(key);
    if (i === undefined) { i = facePts.length / 3; vertIndex.set(key, i); facePts.push(x, y, z); }
    return i;
  };

  // Pairs start on the line after the "2 / ENTITIES" section name.
  const section = lines.findIndex((l, k) => l.trim() === 'ENTITIES' && k > 0 && lines[k - 1].trim() === '2');
  let i = section < 0 ? 0 : section + 1;
  let type = '';
  let g: Record<number, number> = {};
  let lwVerts: number[] = [];
  let lwX: number | null = null;
  let inPolyline = false;
  let polyElev = 0;

  const flush = () => {
    if (type === '3DFACE' && g[10] !== undefined && g[11] !== undefined && g[12] !== undefined) {
      const a = vid(g[10], g[20] ?? 0, g[30] ?? 0), b = vid(g[11], g[21] ?? 0, g[31] ?? 0), c = vid(g[12], g[22] ?? 0, g[32] ?? 0);
      if (a !== b && b !== c && a !== c) { tris.push(a, b, c); faces++; }
      if (g[13] !== undefined) {
        const d = vid(g[13], g[23] ?? 0, g[33] ?? 0);
        if (d !== c && d !== a) { tris.push(a, c, d); faces++; }
      }
    } else if (type === 'POINT' && g[10] !== undefined && g[30] !== undefined) {
      loose.push(g[10], g[20] ?? 0, g[30]); pointCount++;
    } else if (type === 'LWPOLYLINE' && g[38] !== undefined) {
      for (let k = 0; k + 1 < lwVerts.length; k += 2) { loose.push(lwVerts[k], lwVerts[k + 1], g[38]); contourVertices++; }
    } else if (type === 'VERTEX' && inPolyline && g[10] !== undefined) {
      // Polyface-mesh face records carry indices, not coordinates; skip those.
      const flags = g[70] ?? 0;
      if (!(flags & 128) || (flags & 64)) { loose.push(g[10], g[20] ?? 0, g[30] ?? polyElev); contourVertices++; }
    } else if (type === 'POLYLINE') {
      polyElev = g[30] ?? 0;
    }
  };

  for (; i + 1 < lines.length; i += 2) {
    const code = Number(lines[i].trim());
    const value = lines[i + 1].trim();
    if (code === 0) {
      flush();
      if (value === 'POLYLINE') inPolyline = true;
      else if (value === 'SEQEND') inPolyline = false;
      else if (value === 'ENDSEC' && type !== '') { type = ''; break; }
      type = value;
      g = {}; lwVerts = []; lwX = null;
      continue;
    }
    if (!Number.isFinite(code)) continue;
    const num = Number(value);
    if (type === 'LWPOLYLINE' && (code === 10 || code === 20)) {
      if (code === 10) lwX = num;
      else if (lwX !== null) { lwVerts.push(lwX, num); lwX = null; }
      continue;
    }
    if (Number.isFinite(num)) g[code] = num;
  }
  flush();

  if (tris.length >= 3) {
    return { tin: makeTin(Float64Array.from(facePts), Uint32Array.from(tris)), unit, faces, points: pointCount, contourVertices };
  }
  if (loose.length >= 9) {
    return { tin: triangulate(Float64Array.from(loose)), unit, faces: 0, points: pointCount, contourVertices };
  }
  throw new Error('No 3D faces, points with elevation, or contours with elevation were found in this DXF. Export the surface as 3D faces, or export contours with their elevations.');
}
