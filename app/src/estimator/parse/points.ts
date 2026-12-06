// Point files: survey exports (PNEZD and friends), XYZ text, CSV.
// The column order cannot always be told from the numbers alone, so the guess is
// reported and the user can override it.

export type ColumnOrder = 'xyz' | 'nez' | 'pnezd' | 'penzd';
export const COLUMN_ORDER_LABEL: Record<ColumnOrder, string> = {
  xyz: 'X (east), Y (north), Z',
  nez: 'Northing, Easting, Z',
  pnezd: 'Point, Northing, Easting, Z, Description',
  penzd: 'Point, Easting, Northing, Z, Description',
};

export interface PointsFile { points: Float64Array; order: ColumnOrder; guessed: boolean; skipped: number; hadHeader: boolean; /** Columns were matched by name from the header row. */ byHeader: boolean; }

const isNum = (s: string) => s !== '' && Number.isFinite(Number(s));

function tokenize(line: string): string[] {
  const t = line.trim();
  if (t.includes(',')) return t.split(',').map((s) => s.trim());
  if (t.includes(';')) return t.split(';').map((s) => s.trim());
  return t.split(/\s+/);
}

export function parsePoints(text: string, forced?: ColumnOrder): PointsFile {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '' && !/^\s*[#!/]/.test(l));
  if (!lines.length) throw new Error('This file has no lines to read.');
  let first = tokenize(lines[0]);
  let hadHeader = false;
  let ix = -1, iy = -1, iz = -1;
  if (first.filter(isNum).length < Math.min(3, first.length)) {
    // A header row: map columns by name where the names are recognizable.
    hadHeader = true;
    first.forEach((h, i) => {
      const k = h.toLowerCase().replace(/[^a-z]/g, '');
      if (ix < 0 && /^(x|e|east|easting)$/.test(k)) ix = i;
      else if (iy < 0 && /^(y|n|north|northing)$/.test(k)) iy = i;
      else if (iz < 0 && /^(z|elev|elevation|height|h)$/.test(k)) iz = i;
    });
    lines.shift();
    if (!lines.length) throw new Error('This file has a header row but no points.');
    first = tokenize(lines[0]);
  }
  let order: ColumnOrder;
  let guessed = false;
  if (forced) order = forced;
  else if (ix >= 0 && iy >= 0 && iz >= 0) order = 'xyz';
  else {
    guessed = true;
    const numeric = first.filter(isNum).length;
    // A leading whole number followed by three more numbers is a point id: the PNEZD survey layout.
    order = numeric >= 4 && /^\d+$/.test(first[0]) ? 'pnezd' : first.length >= 5 ? 'pnezd' : 'xyz';
  }
  const byHeader = !forced && ix >= 0 && iy >= 0 && iz >= 0;
  if (forced || ix < 0 || iy < 0 || iz < 0) {
    [ix, iy, iz] = order === 'xyz' ? [0, 1, 2] : order === 'nez' ? [1, 0, 2] : order === 'pnezd' ? [2, 1, 3] : [1, 2, 3];
  }
  const out: number[] = [];
  let skipped = 0;
  for (const line of lines) {
    const t = tokenize(line);
    const x = Number(t[ix]), y = Number(t[iy]), z = Number(t[iz]);
    if (t.length <= Math.max(ix, iy, iz) || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || t[ix] === '' || t[iy] === '' || t[iz] === '') { skipped++; continue; }
    out.push(x, y, z);
  }
  if (out.length < 9) throw new Error('Fewer than three usable points were found. Check the column order.');
  return { points: Float64Array.from(out), order, guessed, skipped, hadHeader, byHeader };
}
