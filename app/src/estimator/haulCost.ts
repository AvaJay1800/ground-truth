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
  /** Unit prices per cubic meter of bank volume; null means not given. */
  priceCut: number | null;
  priceFill: number | null;
  priceExport: number | null;
  priceImport: number | null;
}

export interface HaulCost {
  soil: SoilFactors;
  truck: Truck;
  balance: Balance;
  exportLoose_m3: number;
  importLoose_m3: number;
  load_m3: number;
  loads: number;
  cycle_min: number;
  days: number;
  loaderBound: boolean;
  /** Null until at least one price is entered. */
  cost: null | { cut: number; fill: number; export: number; import: number; total: number };
}

const LOAD_MIN: Record<string, number> = { adt: 5, highway: 2.5 };

export function haulCost(r: CutFillResult, i: HaulInputs): HaulCost {
  const soil = SOILS.find((s) => s.id === i.soilId) ?? SOILS[0];
  const truck = TRUCKS.find((t) => t.id === i.truckId) ?? TRUCKS[0];
  // Cut material is reused as fill first; only the surplus leaves and only a shortfall is bought.
  const b = balance(r.cut_m3, r.fill_m3, soil.shrink);
  const exportLoose = bankToLoose(b.surplus_bank_m3, soil.swell);
  const importLoose = bankToLoose(b.borrow_bank_m3, soil.swell);
  const load = effectiveLoad_m3(truck, soil);
  const loads = loadsNeeded(exportLoose, load) + loadsNeeded(importLoose, load);
  const loadMin = LOAD_MIN[truck.id] ?? 4;
  const cycle = cycleTime({ haul_out_min: i.haulMin, haul_back_min: i.haulMin, load_min: loadMin, dump_min: 2, speed_factor: truck.speed_factor });
  const plan = planDays({ legs: [{ loads, cycle_min: cycle }], n_trucks: i.nTrucks, hours_per_day: i.hoursPerDay, efficiency: 0.83, load_min: loadMin });
  const any = [i.priceCut, i.priceFill, i.priceExport, i.priceImport].some((p) => p !== null && p > 0);
  const cost = any ? (() => {
    const cut = r.cut_m3 * (i.priceCut ?? 0), fill = r.fill_m3 * (i.priceFill ?? 0);
    const exp = b.surplus_bank_m3 * (i.priceExport ?? 0), imp = b.borrow_bank_m3 * (i.priceImport ?? 0);
    return { cut, fill, export: exp, import: imp, total: cut + fill + exp + imp };
  })() : null;
  return { soil, truck, balance: b, exportLoose_m3: exportLoose, importLoose_m3: importLoose, load_m3: load, loads, cycle_min: cycle, days: plan.days, loaderBound: plan.loader_bound, cost };
}
