// From bank quantities to a balance, truckloads, working days and (if prices are given) a cost.
// Reuses the mass-haul math written for the Oso what-if.
import { SOILS, TRUCKS } from '../content/haulDefaults';
import { balance, bankToLoose, cycleTime, effectiveLoad_m3, loadsNeeded, planDays, type Balance, type SoilFactors, type Truck } from '../math/haul';
import type { CutFillResult } from './cutfill';

export interface HaulInputs {
  soilId: string;
  truckId: string;
  /** One-way drive time to the dump or the pit, minutes, as the user knows it. */
  haulMin: number;
  nTrucks: number;
  hoursPerDay: number;
  /** Unit prices in dollars per cubic meter; null means not given. */
  priceCut: number | null;
  priceFill: number | null;
  priceExport: number | null;
  priceImport: number | null;
  /** Unsuitable ground dug out below the design and replaced with compacted fill, bank m3. */
  overex_m3?: number;
  /** Part of the cut that is rock, bank m3. Priced separately; the balance treats it like the rest. */
  rock_m3?: number;
  priceRock?: number | null;
  /** Overhaul, m3 x m beyond the free-haul distance, and its price per m3 x m. */
  overhaul_m3m?: number;
  priceOverhaul?: number | null;
}

export interface HaulCost {
  soil: SoilFactors;
  truck: Truck;
  balance: Balance;
  /** Over-excavated ground, counted as hauled away. Included in the balance's surplus. */
  unsuitable_m3: number;
  rock_m3: number;
  exportLoose_m3: number;
  importLoose_m3: number;
  load_m3: number;
  loads: number;
  cycle_min: number;
  days: number;
  loaderBound: boolean;
  /** Null until at least one price is entered. */
  cost: null | { cut: number; rock: number; fill: number; export: number; import: number; overhaul: number; total: number };
}

/** A cost as it is shown everywhere: whole dollars. Prices are entered in dollars and nothing is converted. */
export const dollars = (x: number): string => `$${Math.round(x).toLocaleString('en-US')}`;

const LOAD_MIN: Record<string, number> = { adt: 5, highway: 2.5 };

export function haulCost(r: CutFillResult, i: HaulInputs): HaulCost {
  const soil = SOILS.find((s) => s.id === i.soilId) ?? SOILS[0];
  const truck = TRUCKS.find((t) => t.id === i.truckId) ?? TRUCKS[0];
  // Cut material is reused as fill first; only the surplus leaves and only a shortfall is bought.
  // Over-excavation adds to both sides: the hole has to be filled with good material, and what
  // came out of it is unsuitable, so it leaves the site and cannot be reused.
  const overex = Math.max(0, i.overex_m3 ?? 0), rock = Math.min(r.cut_m3, Math.max(0, i.rock_m3 ?? 0));
  const b0 = balance(r.cut_m3, r.fill_m3 + overex, soil.shrink);
  const b: Balance = { ...b0, surplus_bank_m3: b0.surplus_bank_m3 + overex };
  const exportLoose = bankToLoose(b.surplus_bank_m3, soil.swell);
  const importLoose = bankToLoose(b.borrow_bank_m3, soil.swell);
  const load = effectiveLoad_m3(truck, soil);
  const loads = loadsNeeded(exportLoose, load) + loadsNeeded(importLoose, load);
  const loadMin = LOAD_MIN[truck.id] ?? 4;
  const cycle = cycleTime({ haul_out_min: i.haulMin, haul_back_min: i.haulMin, load_min: loadMin, dump_min: 2, speed_factor: truck.speed_factor });
  const plan = planDays({ legs: [{ loads, cycle_min: cycle }], n_trucks: i.nTrucks, hours_per_day: i.hoursPerDay, efficiency: 0.83, load_min: loadMin });
  const any = [i.priceCut, i.priceFill, i.priceExport, i.priceImport, i.priceRock, i.priceOverhaul].some((p) => p != null && p > 0);
  const cost = any ? (() => {
    // Rock comes out of the common excavation and is priced on its own line.
    const cut = (r.cut_m3 - rock + overex) * (i.priceCut ?? 0), rockCost = rock * (i.priceRock ?? 0), fill = (r.fill_m3 + overex) * (i.priceFill ?? 0);
    const oh = (i.overhaul_m3m ?? 0) * (i.priceOverhaul ?? 0);
    const exp = b.surplus_bank_m3 * (i.priceExport ?? 0), imp = b.borrow_bank_m3 * (i.priceImport ?? 0);
    return { cut, rock: rockCost, fill, export: exp, import: imp, overhaul: oh, total: cut + rockCost + fill + exp + imp + oh };
  })() : null;
  return { soil, truck, balance: b, unsuitable_m3: overex, rock_m3: rock, exportLoose_m3: exportLoose, importLoose_m3: importLoose, load_m3: load, loads, cycle_min: cycle, days: plan.days, loaderBound: plan.loader_bound, cost };
}
