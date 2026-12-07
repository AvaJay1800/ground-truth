import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compare } from '../src/estimator/compare';
import { cutFill, niceStep, sampleSection } from '../src/estimator/cutfill';
import { flatSurface, formatOf, loadSurface, loadSurfaceText } from '../src/estimator/load';
import { parseDxf } from '../src/estimator/parse/dxf';
import { parseLandXml } from '../src/estimator/parse/landxml';
import { parsePoints } from '../src/estimator/parse/points';
import { gridFor, makeTin, rasterizeGrid, rasterizeTin, triangulate, type GridSurface } from '../src/estimator/surface';

const settings = { cell_m: 1, strip_m: 0, subgrade_m: 0, tolerance_m: 0, accuracy_m: 0 };

/** A TIN over a rectangle whose elevation is a plane z = a x + b y + c. */
function planeTin(x0: number, y0: number, x1: number, y1: number, f: (x: number, y: number) => number) {
  const p = Float64Array.from([x0, y0, f(x0, y0), x1, y0, f(x1, y0), x1, y1, f(x1, y1), x0, y1, f(x0, y1)]);
  return makeTin(p, Uint32Array.from([0, 1, 2, 0, 2, 3]));
}

describe('gridding a TIN', () => {
  it('reproduces a plane exactly at cell centers', () => {
    const f = (x: number, y: number) => 0.1 * x - 0.05 * y + 7;
    const tin = planeTin(0, 0, 20, 10, f);
    const g = gridFor(tin.bbox, 1);
    const z = rasterizeTin(tin, 1, 1, g);
    expect(g.width).toBe(20); expect(g.height).toBe(10);
    for (let r = 0; r < g.height; r++) for (let c = 0; c < g.width; c++) {
      expect(z[r * g.width + c]).toBeCloseTo(f(c + 0.5, g.originY - (r + 0.5)), 4);
    }
  });
  it('leaves cells outside the triangles empty, whichever way they wind', () => {
    const p = Float64Array.from([0, 0, 1, 10, 0, 1, 0, 10, 1]);
    for (const tri of [[0, 1, 2], [0, 2, 1]]) {
      const tin = makeTin(p, Uint32Array.from(tri));
      const z = rasterizeTin(tin, 1, 1, gridFor(tin.bbox, 1));
      expect(z[9 * 10 + 0]).toBe(1);               // bottom-left cell, inside
      expect(Number.isNaN(z[0 * 10 + 9])).toBe(true); // top-right cell, outside the triangle
    }
  });
  it('converts units on the way in', () => {
    const tin = planeTin(0, 0, 100, 100, () => 10);   // 100 ft square at 10 ft
    const g = gridFor({ minX: 0, minY: 0, maxX: 30.48, maxY: 30.48 }, 0.3048);
    const z = rasterizeTin(tin, 0.3048, 0.3048, g);
    expect(g.width).toBe(100);
    expect(z[50 * 100 + 50]).toBeCloseTo(3.048, 5);
  });
});

describe('gridding a DEM', () => {
  it('interpolates between cell centers and stops at the edge', () => {
    const src: GridSurface = {
      kind: 'grid', width: 2, height: 2, originX: 0, originY: 2, cellX: 1, cellY: 1,
      data: Float32Array.from([10, 20, 30, 40]), bbox: { minX: 0, minY: 0, maxX: 2, maxY: 2 }, zMin: 10, zMax: 40,
    };
    const z = rasterizeGrid(src, 1, 1, { originX: 0, originY: 2, cell: 0.5, width: 4, height: 4 });
    expect(z[0]).toBeCloseTo(10);            // corner cell clamps to the nearest center
    expect(z[1 * 4 + 1]).toBeCloseTo(17.5);  // a quarter of the way toward each neighbor
    const outside = rasterizeGrid(src, 1, 1, { originX: 5, originY: 2, cell: 1, width: 1, height: 1 });
    expect(Number.isNaN(outside[0])).toBe(true);
  });
});

describe('cut and fill', () => {
  it('measures a pad cut into level ground exactly', () => {
    // Existing: 100 x 100 m at elevation 10. Design: a 50 x 50 m pad at elevation 8.
    const existing = loadSurfaceText('e.xyz', 'Points', '0 0 10\n100 0 10\n100 100 10\n0 100 10', {}, 'm');
    const design = loadSurfaceText('d.xyz', 'Points', '20 20 8\n70 20 8\n70 70 8\n20 70 8', {}, 'm');
    const c = compare(existing, design, settings, false);
    expect(c.result.cut_m3).toBeCloseTo(2 * 2500, 3);
    expect(c.result.fill_m3).toBe(0);
    expect(c.result.area_m2).toBeCloseTo(2500, 6);
    expect(c.result.max_cut_m).toBeCloseTo(2, 5);
  });
  it('splits a tilted design into cut on one side and fill on the other', () => {
    // Existing level at 0; design a plane from -1 at x=0 to +1 at x=100 over 100 x 10 m.
    // Each side is a wedge: half of 50 m x 1 m x 10 m = 250 m3.
    const existing = flatSurface(0, { minX: 0, minY: 0, maxX: 100, maxY: 10 }, 'm');
    const design = { ...existing, surface: planeTin(0, 0, 100, 10, (x) => -1 + x / 50) };
    const c = compare(existing, design, settings, false);
    expect(c.result.cut_m3).toBeCloseTo(250, 0);
    expect(c.result.fill_m3).toBeCloseTo(250, 0);
    expect(c.result.net_m3).toBeCloseTo(0, 6);
  });
  it('applies stripping, subgrade, tolerance and the accuracy range', () => {
    const e = Float32Array.from([10, 10, 10, NaN]);
    const d = Float32Array.from([10, 11, 9, 10]);
    const base = cutFill(e, d, { cellArea_m2: 4 }).result;
    expect(base.cut_m3).toBe(4); expect(base.fill_m3).toBe(4); expect(base.cells).toBe(3);
    // Strip 0.5 m: existing drops, so fill grows and cut shrinks; stripped volume is its own line.
    const strip = cutFill(e, d, { cellArea_m2: 4, strip_m: 0.5 }).result;
    expect(strip.fill_m3).toBeCloseTo((0.5 + 1.5) * 4); expect(strip.cut_m3).toBeCloseTo(0.5 * 4); expect(strip.strip_m3).toBeCloseTo(3 * 4 * 0.5);
    // A 0.25 m slab: the earthwork target is lower than finished grade.
    const sub = cutFill(e, d, { cellArea_m2: 4, subgrade_m: 0.25 }).result;
    expect(sub.cut_m3).toBeCloseTo((0.25 + 1.25) * 4); expect(sub.fill_m3).toBeCloseTo(0.75 * 4);
    const tol = cutFill(e, d, { cellArea_m2: 4, tolerance_m: 1 }).result;
    expect(tol.cut_m3).toBe(0); expect(tol.fill_m3).toBe(0);
    const acc = cutFill(e, d, { cellArea_m2: 4, accuracy_m: 0.1 }).result;
    expect(acc.cut_pm_m3).toBeCloseTo(0.4); expect(acc.net_pm_m3).toBeCloseTo(0.8);
  });
  it('reports surfaces that do not overlap', () => {
    const a = flatSurface(0, { minX: 0, minY: 0, maxX: 10, maxY: 10 }, 'm');
    const b = flatSurface(0, { minX: 500, minY: 500, maxX: 510, maxY: 510 }, 'm');
    expect(() => compare(a, b, settings, false)).toThrow(/do not overlap/);
  });
  it('samples a section and picks round legend steps', () => {
    const e = Float32Array.from([1, 2, 3, 4]), d = Float32Array.from([4, 3, 2, 1]);
    const s = sampleSection(e, d, 4, 1, 0, 0.5, 4, 0.5, 2, 5);
    expect(s.length_m).toBe(8);
    expect(Array.from(s.existing).slice(0, 4)).toEqual([1, 2, 3, 4]);
    expect(niceStep(0.37)).toBeCloseTo(0.2); expect(niceStep(3.2)).toBe(2); expect(niceStep(7)).toBe(5);
  });
});

describe('LandXML', () => {
  const xml = `<?xml version="1.0"?><LandXML version="1.2"><Units><Imperial linearUnit="USSurveyFoot"/></Units>
    <Surfaces><Surface name="FG"><Definition surfType="TIN"><Pnts>
    <P id="10">100.0 200.0 5.0</P><P id="11">100.0 210.0 5.0</P><P id="12">110.0 210.0 6.0</P><P id="13">110.0 200.0 6.0</P>
    </Pnts><Faces><F>10 11 12</F><F i="1">10 12 13</F><F n="1 2 3">10 12 13</F></Faces></Definition></Surface>
    <Surface name="Tiny"><Definition><Pnts><P id="1">0 0 0</P><P id="2">0 1 0</P><P id="3">1 0 0</P></Pnts><Faces><F>1 2 3</F></Faces></Definition></Surface>
    </Surfaces></LandXML>`;
  it('reads northing-easting order, ids, units, and skips invisible faces', () => {
    const f = parseLandXml(xml);
    expect(f.unit).toBe('usft');
    expect(f.surfaces.map((s) => s.name)).toEqual(['FG', 'Tiny']);
    const s = f.surfaces[0];
    expect(s.points).toBe(4); expect(s.triangles).toBe(2);
    expect(Array.from(s.tin.points.slice(0, 3))).toEqual([200, 100, 5]);   // x = easting, y = northing
    expect(s.tin.bbox).toEqual({ minX: 200, minY: 100, maxX: 210, maxY: 110 });
  });
  it('defaults to the largest surface and lists the choices', () => {
    const l = loadSurfaceText('design.xml', 'LandXML', xml, {}, 'ft');
    expect(l.detail).toContain('"FG"'); expect(l.choices?.length).toBe(2); expect(l.hUnit).toBe('usft'); expect(l.unitsAssumed).toBe(false);
    expect(loadSurfaceText('design.xml', 'LandXML', xml, { choice: 1 }, 'ft').detail).toContain('"Tiny"');
  });
  it('rejects XML that is not LandXML', () => {
    expect(() => parseLandXml('<?xml version="1.0"?><kml></kml>')).toThrow(/not LandXML/);
  });
});

describe('point files', () => {
  it('recognizes a PNEZD survey export', () => {
    const f = parsePoints('1,5000.00,1000.00,101.5,TOPO\n2,5010.00,1000.00,102.0,TOPO\n3,5000.00,1020.00,103.0,EP\nbad line');
    expect(f.order).toBe('pnezd'); expect(f.guessed).toBe(true); expect(f.skipped).toBe(1);
    expect(Array.from(f.points.slice(0, 3))).toEqual([1000, 5000, 101.5]);
  });
  it('reads headers by name and plain XYZ by position', () => {
    const h = parsePoints('Northing,Easting,Elevation\n10,20,1\n11,21,2\n12,25,3');
    expect(h.hadHeader).toBe(true); expect(h.guessed).toBe(false); expect(h.byHeader).toBe(true);
    expect(loadSurfaceText('s.csv', 'Points', ['Northing,Easting,Elevation', '10,20,1', '11,21,2', '12,25,3'].join('\n'), {}, 'ft').notes[0]).toMatch(/header row/);
    expect(Array.from(h.points.slice(0, 3))).toEqual([20, 10, 1]);
    const x = parsePoints('20 10 1\n21 11 2\n25 12 3');
    expect(x.order).toBe('xyz'); expect(Array.from(x.points.slice(0, 3))).toEqual([20, 10, 1]);
    expect(Array.from(parsePoints('20 10 1\n21 11 2\n25 12 3', 'nez').points.slice(0, 3))).toEqual([10, 20, 1]);
  });
  it('triangulates and drops triangles that bridge a gap', () => {
    // A 6 x 6 lattice of points 1 apart, plus one stray point far away.
    const pts: number[] = [];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) pts.push(i, j, 0);
    const dense = triangulate(Float64Array.from(pts));
    expect(dense.triangles.length / 3).toBe(50);
    const withStray = triangulate(Float64Array.from([...pts, 500, 500, 0]));
    expect(withStray.triangles.length / 3).toBe(50);
  });
});

describe('DXF', () => {
  const face = (c: number[][]) => ['0', '3DFACE', '8', 'TIN', ...c.flatMap((p, i) => [`${10 + i}`, `${p[0]}`, `${20 + i}`, `${p[1]}`, `${30 + i}`, `${p[2]}`])];
  it('reads 3D faces as triangles, splitting quads', () => {
    const text = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '2', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES',
      ...face([[0, 0, 1], [10, 0, 1], [10, 10, 2], [10, 10, 2]]),
      ...face([[0, 0, 1], [10, 10, 2], [0, 10, 2], [0, 5, 1.5]]),
      '0', 'ENDSEC', '0', 'EOF'].join('\n');
    const f = parseDxf(text);
    expect(f.unit).toBe('ft'); expect(f.faces).toBe(3);
    expect(f.tin.points.length / 3).toBe(5);
    expect(f.tin.bbox).toEqual({ minX: 0, minY: 0, maxX: 10, maxY: 10 });
  });
  it('builds a surface from contours and points when there are no faces', () => {
    const lw = (elev: number, v: number[][]) => ['0', 'LWPOLYLINE', '38', `${elev}`, '90', `${v.length}`, ...v.flatMap((p) => ['10', `${p[0]}`, '20', `${p[1]}`])];
    const text = ['0', 'SECTION', '2', 'ENTITIES', ...lw(100, [[0, 0], [10, 0], [20, 0]]), ...lw(102, [[0, 10], [10, 10], [20, 10]]),
      '0', 'POINT', '10', '10', '20', '5', '30', '101', '0', 'ENDSEC', '0', 'EOF'].join('\r\n');
    const f = parseDxf(text);
    expect(f.faces).toBe(0); expect(f.contourVertices).toBe(6); expect(f.points).toBe(1);
    expect(f.tin.zMin).toBe(100); expect(f.tin.zMax).toBe(102);
    expect(f.tin.triangles.length).toBeGreaterThan(0);
  });
  it('explains a file with nothing usable', () => {
    expect(() => parseDxf(['0', 'SECTION', '2', 'ENTITIES', '0', 'LINE', '10', '0', '20', '0', '11', '1', '21', '1', '0', 'ENDSEC', '0', 'EOF'].join('\n'))).toThrow(/No 3D faces/);
  });
});

describe('file types', () => {
  it('maps extensions and refuses the rest with advice', async () => {
    expect(formatOf('Site FG.XML')).toBe('LandXML'); expect(formatOf('dem.tiff')).toBe('GeoTIFF'); expect(formatOf('topo.pts')).toBe('Points');
    await expect(loadSurface('plan.dwg', new ArrayBuffer(4))).rejects.toThrow(/exported to LandXML or DXF/);
  });
});

describe('the sample site', () => {
  // Real USGS terrain and a simulated pad, checked against an independent NumPy calculation
  // made by pipeline/make_estimator_sample.py on a different grid.
  const dir = resolve(import.meta.dirname, '..', 'public', 'samples');
  const buf = (name: string) => { const b = readFileSync(resolve(dir, name)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
  it('agrees with the independent check within one percent', async () => {
    const info = JSON.parse(readFileSync(resolve(dir, 'sample.json'), 'utf8'));
    const existing = await loadSurface('sample-existing-ground.tif', buf('sample-existing-ground.tif'));
    const design = await loadSurface('sample-design-grade.xml', buf('sample-design-grade.xml'));
    expect(existing.hUnit).toBe('usft'); expect(design.hUnit).toBe('usft');
    const c = compare(existing, design, { ...settings, cell_m: null }, true);
    const yd3 = (m3: number) => m3 / 0.764554857984;
    const check = info.independent_check;
    expect(Math.abs(yd3(c.result.cut_m3) / check.cut_yd3 - 1)).toBeLessThan(0.01);
    expect(Math.abs(yd3(c.result.fill_m3) / check.fill_yd3 - 1)).toBeLessThan(0.01);
    expect(c.result.max_cut_m / 0.3048006).toBeCloseTo(check.max_cut_ft, 0);
  });
});

describe('the Westminster example', () => {
  // Two real USGS lidar surveys of Little Dry Creek, prepared by pipeline/make_westminster_sample.py.
  const dir = resolve(import.meta.dirname, '..', 'public', 'samples');
  const buf = (name: string) => { const b = readFileSync(resolve(dir, name)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
  it('reads both surveys in meters and matches the independent check', async () => {
    const info = JSON.parse(readFileSync(resolve(dir, 'westminster.json'), 'utf8'));
    const existing = await loadSurface('westminster-2013-existing.tif', buf('westminster-2013-existing.tif'));
    const asbuilt = await loadSurface('westminster-2020-asbuilt.tif', buf('westminster-2020-asbuilt.tif'));
    expect(existing.hUnit).toBe('m'); expect(asbuilt.hUnit).toBe('m');
    const lod = info.survey_agreement.level_of_detection_m;
    const check = info.independent_check.beyond_level_of_detection;
    // On the surveys' own 1 m grid the answer should match almost exactly.
    const native = compare(existing, asbuilt, { ...settings, cell_m: 1, tolerance_m: lod }, false);
    expect(Math.abs(native.result.cut_m3 / check.cut_m3 - 1)).toBeLessThan(0.002);
    expect(Math.abs(native.result.fill_m3 / check.fill_m3 - 1)).toBeLessThan(0.002);
    expect(native.result.area_m2).toBeCloseTo(info.project_area.area_m2, -1);
    // On the 2 ft grid the app picks in US units, within one percent.
    const us = compare(existing, asbuilt, { ...settings, cell_m: null, tolerance_m: lod }, true);
    expect(Math.abs(us.result.cut_m3 / check.cut_m3 - 1)).toBeLessThan(0.01);
    expect(Math.abs(us.result.fill_m3 / check.fill_m3 - 1)).toBeLessThan(0.01);
  });
});
