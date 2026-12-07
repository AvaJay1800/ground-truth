import { describe, expect, it } from 'vitest';
import { balanceShift, cutFill, quantitiesAt, rockCut, type CutFillResult } from '../src/estimator/cutfill';
import { dollars, haulCost, type HaulInputs } from '../src/estimator/haulCost';
import { haulBands, HAUL_EDGES_M, overhaul, overhaulUnits, planMoves, type MovePlan } from '../src/estimator/movement';
import { takeoff } from '../src/estimator/takeoff';

/** A level site of 100 cells, 4 m2 each: 400 m2. */
const level = (z: number) => new Float32Array(100).fill(z);
const A = 4;

describe('topsoil respread', () => {
  it('leaves room for the topsoil under finished grade', () => {
    // One meter of fill everywhere is 400 m3. With 0.2 m of topsoil going back on top,
    // the earth only has to come up 0.8 m, and the topsoil makes up the rest.
    const { result } = cutFill(level(100), level(101), { cellArea_m2: A, respread_m: 0.2 });
    expect(result.fill_m3).toBeCloseTo(320, 3);
    expect(result.respread_m3).toBeCloseTo(80, 6);
    expect(result.fill_m3 + result.respread_m3).toBeCloseTo(400, 3);
    expect(result.respread_lower_m).toBeCloseTo(0.2, 6);
  });

  it('spreads the lowering over the site when only part of it is landscaped', () => {
    const { result } = cutFill(level(100), level(101), { cellArea_m2: A, respread_m: 0.2, respreadArea_m2: 200 });
    expect(result.respread_m3).toBeCloseTo(40, 6);
    expect(result.respread_lower_m).toBeCloseTo(0.1, 6);
    expect(result.fill_m3 + result.respread_m3).toBeCloseTo(400, 3);
  });

  it('makes a cut deeper by the same amount', () => {
    const { result } = cutFill(level(100), level(99), { cellArea_m2: A, respread_m: 0.25 });
    expect(result.cut_m3).toBeCloseTo(500, 3);
  });

  it('only counts the topsoil when the design is already subgrade', () => {
    const { result } = cutFill(level(100), level(101), { cellArea_m2: A, respread_m: 0.2, respreadLowers: false });
    expect(result.fill_m3).toBeCloseTo(400, 3);
    expect(result.respread_m3).toBeCloseTo(80, 6);
    expect(result.respread_lower_m).toBe(0);
  });

  it('never respreads more area than was graded, and ignores cells with no data', () => {
    const design = level(101); design[0] = NaN;
    const { result } = cutFill(level(100), design, { cellArea_m2: A, strip_m: 0.15, respread_m: 0.2, respreadArea_m2: 9999 });
    expect(result.area_m2).toBe(396);
    expect(result.respread_area_m2).toBe(396);
    expect(result.strip_m3).toBeCloseTo(59.4, 4);
    expect(result.respread_m3).toBeCloseTo(79.2, 4);
  });

  it('changes nothing when no depth is given', () => {
    const a = cutFill(level(100), level(101), { cellArea_m2: A }), b = cutFill(level(100), level(101), { cellArea_m2: A, respread_m: 0, respreadArea_m2: 50 });
    expect(b.result.fill_m3).toBe(a.result.fill_m3);
    expect(b.result.respread_m3).toBe(0);
  });
});

describe('rock in the cut', () => {
  it('counts the cut below the depth to rock', () => {
    const { diff, result } = cutFill(level(100), level(97), { cellArea_m2: A });
    expect(result.cut_m3).toBeCloseTo(1200, 3);
    expect(rockCut(diff, A, 0, 0, 2)).toBeCloseTo(400, 3);
    expect(rockCut(diff, A, 0, 0, 10)).toBe(0);
    expect(rockCut(diff, A, 0, 0, 0)).toBeCloseTo(1200, 3);
  });

  it('measures the depth from the ground as surveyed, before stripping', () => {
    const { diff, result } = cutFill(level(100), level(97), { cellArea_m2: A, strip_m: 0.5 });
    expect(result.cut_m3).toBeCloseTo(1000, 3);
    // Rock at 2 m below the surveyed ground is 1.5 m below the stripped ground.
    expect(rockCut(diff, A, 0, 0.5, 2)).toBeCloseTo(400, 3);
    // Rock shallower than the strip cannot be more than the whole cut.
    expect(rockCut(diff, A, 0, 0.5, 0.2)).toBeCloseTo(1000, 3);
  });

  it('skips fill and cells within the tolerance', () => {
    const design = level(101); for (let i = 0; i < 10; i++) design[i] = 99.95;
    const { diff } = cutFill(level(100), design, { cellArea_m2: A, tolerance_m: 0.1 });
    expect(rockCut(diff, A, 0.1, 0, 0)).toBe(0);
    expect(rockCut(diff, A, 0, 0, 0)).toBeCloseTo(10 * A * 0.05, 3);
  });
});

describe('over-excavation and rock in the balance and the cost', () => {
  const result = (cut: number, fill: number) => ({ cut_m3: cut, fill_m3: fill }) as CutFillResult;
  const base: HaulInputs = { soilId: 'earth_wet', truckId: 'highway', haulMin: 15, nTrucks: 6, hoursPerDay: 8, priceCut: null, priceFill: null, priceExport: null, priceImport: null };

  it('adds the replacement to the fill and sends the unsuitable ground away', () => {
    // Shrink 0.90. Without over-excavation: 450 of fill needs 500 bank, 500 is left over.
    const plain = haulCost(result(1000, 450), base);
    expect(plain.balance.surplus_bank_m3).toBeCloseTo(500, 6);
    // 90 dug out and replaced: the fill is now 540, needing 600 bank. 400 of good cut is left,
    // and the 90 of unsuitable ground leaves with it.
    const h = haulCost(result(1000, 450), { ...base, overex_m3: 90 });
    expect(h.balance.reuse_bank_m3).toBeCloseTo(600, 6);
    expect(h.balance.surplus_bank_m3).toBeCloseTo(490, 6);
    expect(h.balance.borrow_bank_m3).toBe(0);
    expect(h.unsuitable_m3).toBe(90);
  });

  it('can import and export at once on a site that is short of cut', () => {
    const h = haulCost(result(100, 450), { ...base, overex_m3: 90 });
    expect(h.balance.borrow_bank_m3).toBeCloseTo(500, 6);
    expect(h.balance.surplus_bank_m3).toBeCloseTo(90, 6);
    expect(h.loads).toBeGreaterThan(haulCost(result(100, 450), base).loads);
  });

  it('prices rock, over-excavation and overhaul on their own lines', () => {
    const h = haulCost(result(1000, 450), { ...base, overex_m3: 90, rock_m3: 30, overhaul_m3m: 1000, priceCut: 2, priceFill: 3, priceRock: 10, priceOverhaul: 0.01 });
    expect(h.cost!.cut).toBeCloseTo((1000 - 30 + 90) * 2, 6);
    expect(h.cost!.rock).toBeCloseTo(300, 6);
    expect(h.cost!.fill).toBeCloseTo(540 * 3, 6);
    expect(h.cost!.overhaul).toBeCloseTo(10, 6);
    expect(h.cost!.total).toBeCloseTo(2120 + 300 + 1620 + 10, 6);
  });

  it('shows no cost until a price is entered, and never more rock than cut', () => {
    expect(haulCost(result(1000, 450), { ...base, rock_m3: 30 }).cost).toBeNull();
    expect(haulCost(result(1000, 450), { ...base, rock_m3: 5000, priceRock: 1 }).rock_m3).toBe(1000);
  });

  it('lets the balance button account for the replacement fill', () => {
    const d = new Float32Array(4000); for (let i = 0; i < d.length; i++) d[i] = -(-1 + (2 * (i + 0.5)) / d.length);
    const s = balanceShift(d, 0, 1, 300, 1)!;
    const q = quantitiesAt(d, 1, 0, s);
    expect(s).toBeLessThan(0);
    expect(q.cut_m3 - q.fill_m3).toBeCloseTo(300, 0);
  });
});

describe('haul by distance', () => {
  const move = (kind: MovePlan['moves'][number]['kind'], bank_m3: number, dist_m: number) => ({ kind, from: 0, to: 1, bank_m3, dist_m });
  const plan: MovePlan = {
    moves: [move('out', 500, NaN), move('site', 100, 50), move('site', 40, 250), move('within', 10, 5)],
    reuse_bank_m3: 150, within_bank_m3: 10, site_bank_m3: 140, out_bank_m3: 500, in_bank_m3: 0, avgHaul_m: (100 * 50 + 40 * 250 + 10 * 5) / 150, maxHaul_m: 250, haul_m3m: 100 * 50 + 40 * 250 + 10 * 5,
  };

  it('groups on-site moves into bands and leaves out what crosses the gate', () => {
    const b = haulBands(plan, HAUL_EDGES_M);
    expect(b.map((x) => x.bank_m3)).toEqual([10, 100, 0, 40, 0, 0]);
    expect(b.map((x) => x.moves)).toEqual([1, 1, 0, 1, 0, 0]);
    expect(b[0].from_m).toBe(0); expect(b[5].to_m).toBeNull(); expect(b[5].from_m).toBe(600);
    expect(b.reduce((a, x) => a + x.bank_m3, 0)).toBe(plan.reuse_bank_m3);
  });

  it('measures overhaul as volume times the distance beyond free haul', () => {
    expect(overhaul(plan, 100)).toEqual({ bank_m3: 40, m3m: 40 * 150 });
    expect(overhaul(plan, 1000)).toEqual({ bank_m3: 0, m3m: 0 });
    expect(overhaul(plan, 0).m3m).toBeCloseTo(plan.haul_m3m, 6);
  });

  it('reports overhaul in station yards and in m3 x 100 m', () => {
    // 40 m3 is 52.32 yd3; 150 m is 4.921 stations of 100 ft.
    expect(overhaulUnits(6000, 'us')).toBeCloseTo(52.318 * 4.9213, 0);
    expect(overhaulUnits(6000, 'metric')).toBe(60);
  });

  it('adds up on a planned site', () => {
    // 200 m by 100 m: the west half is cut 1 m, the east half is filled 0.9 m. Shrink 0.9 balances it.
    const w = 20, h = 10, diff = new Float32Array(w * h);
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) diff[r * w + c] = c < w / 2 ? -1 : 0.9;
    const t = takeoff(diff, w, h, 10, 0, 50)!;
    const p = planMoves(t, 10, 0.9);
    const bands = haulBands(p, HAUL_EDGES_M);
    expect(bands.reduce((a, x) => a + x.bank_m3, 0)).toBeCloseTo(p.reuse_bank_m3, 4);
    expect(overhaul(p, 0).m3m).toBeCloseTo(p.haul_m3m, 2);
    // Every move crosses from the west half to the east half, so none is shorter than 50 m.
    expect(bands[0].bank_m3).toBe(0);
    expect(overhaul(p, 30).bank_m3).toBeCloseTo(p.reuse_bank_m3, 4);
  });
});

describe('how a cost is written', () => {
  it('is whole dollars with a dollar sign and thousands separators', () => {
    expect(dollars(0)).toBe('$0');
    expect(dollars(1234.4)).toBe('$1,234');
    expect(dollars(1234.5)).toBe('$1,235');
    expect(dollars(2500000)).toBe('$2,500,000');
  });
});
