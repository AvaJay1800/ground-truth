// The working behind the numbers, as tables. Used by the on-screen worksheet and by the printed reports.
import { formatArea, formatVolume, m3ToYd3, lengthNumber } from '../../math/units';
import { currentHaul } from '../actions';
import { classing } from '../render';
import { overhaulUnits } from '../movement';
import { depthBands } from '../takeoff';
import {
  comparison, freeHaul_m, gate, haulByDistance, haulMin, hoursPerDay, movePlan, nTrucks, overex_m, overex_m3, overhaulData, respread_m, rockDepth_m, strip_m,
  takeoffData, tolerance_m, units,
} from '../state';

const n0 = (x: number) => Math.round(x).toLocaleString('en-US');

function useFormat() {
  const u = units.value;
  const vu = formatVolume(1, u).unit, lu = u === 'us' ? 'ft' : 'm';
  return {
    u, vu, lu,
    v: (m3: number) => formatVolume(m3, u).value,
    len: (m: number, digits = 0) => lengthNumber(m, u, digits),
    area: (m2: number) => `${formatArea(m2, u).value} ${formatArea(m2, u).unit}`,
  };
}

/** Cut and fill split by depth, in the same bands the map is colored by. */
export function BandsTable() {
  const c = comparison.value, f = useFormat();
  if (!c) return null;
  const cl = classing(c, f.u, tolerance_m.value);
  const bands = depthBands(c.diff, c.grid.cell * c.grid.cell, tolerance_m.value, cl.step_m);
  const colors = cl.classes.filter((k) => k.kind !== 'grade').map((k) => k.color);
  const r = c.result;
  const depth = (m: number) => (m === 0 ? '0' : f.len(m, m < 1 ? 2 : 1));
  const name = (b: typeof bands[number]) => `${b.kind === 'cut' ? 'Cut' : 'Fill'} ${b.to_m === null ? `more than ${depth(b.from_m)}` : `${depth(b.from_m)} to ${depth(b.to_m)}`} ${f.lu}`;
  const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '');
  return (
    <table class="ws">
      <thead><tr><th>Depth</th><th class="r">Area</th><th class="r">Volume, bank {f.vu}</th><th class="r">Share</th></tr></thead>
      <tbody>
        {bands.map((b, i) => (
          <tr key={i} class={b.volume_m3 > 0 ? '' : 'none'}>
            <th><span class="sw" style={{ background: colors[i] }} aria-hidden="true" />{name(b)}</th>
            <td class="r">{f.area(b.area_m2)}</td>
            <td class="r">{f.v(b.volume_m3)}</td>
            <td class="r">{pct(b.volume_m3, b.kind === 'cut' ? r.cut_m3 : r.fill_m3)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr><th>All cut</th><td class="r">{f.area(r.cut_area_m2)}</td><td class="r">{f.v(r.cut_m3)}</td><td class="r">of cut</td></tr>
        <tr><th>All fill</th><td class="r">{f.area(r.fill_area_m2)}</td><td class="r">{f.v(r.fill_m3)}</td><td class="r">of fill</td></tr>
      </tfoot>
    </table>
  );
}

/** From bank quantities to trucks and days, one line of arithmetic at a time. */
export function BalanceSteps() {
  const c = comparison.value, h = currentHaul(), f = useFormat();
  if (!c || !h) return null;
  const r = c.result, b = h.balance;
  const ox = h.unsuitable_m3, toPlace = r.fill_m3 + ox;
  const needed = toPlace / h.soil.shrink;
  const off = b.surplus_bank_m3 + b.borrow_bank_m3, loose = h.exportLoose_m3 + h.importLoose_m3;
  const money = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 0 });
  const rows: Array<[string, string, string]> = [
    ['Cut, as it sits in the ground', 'Summed from the map', `${f.v(r.cut_m3)} ${f.vu} bank`],
    ['Fill, compacted in place', 'Summed from the map', `${f.v(r.fill_m3)} ${f.vu}`],
  ];
  if (ox > 0) rows.push(['Over-excavated and replaced', `${f.len(overex_m.value, 2)} ${f.lu} deep × ${f.area(ox / overex_m.value)}; dug out as unsuitable, replaced with compacted fill`, `${f.v(ox)} ${f.vu}`]);
  rows.push(
    ['Bank cut it takes to make that fill', `${ox > 0 ? `(${f.v(r.fill_m3)} + ${f.v(ox)})` : f.v(r.fill_m3)} ÷ ${h.soil.shrink.toFixed(2)} shrink`, `${f.v(needed)} ${f.vu} bank`],
    ['Cut reused as fill on site', 'The smaller of the cut and the cut needed', `${f.v(b.reuse_bank_m3)} ${f.vu} bank`],
  );
  if (b.surplus_bank_m3 > 0 || b.borrow_bank_m3 <= 0) rows.push([ox > 0 ? 'To haul away' : 'Surplus to haul away', `${f.v(r.cut_m3)} − ${f.v(b.reuse_bank_m3)}${ox > 0 ? ` + ${f.v(ox)} unsuitable` : ''}`, `${f.v(b.surplus_bank_m3)} ${f.vu} bank`]);
  if (b.borrow_bank_m3 > 0) rows.push(['Shortfall to bring in', `${f.v(needed)} − ${f.v(b.reuse_bank_m3)}`, `${f.v(b.borrow_bank_m3)} ${f.vu} bank`]);
  if (off > 0) {
    rows.push(
      ['The same earth loose, in the trucks', `${f.v(off)} × ${h.soil.swell.toFixed(2)} swell`, `${f.v(loose)} ${f.vu} loose`],
      ['Truckloads', `${f.v(loose)} ÷ ${(f.u === 'us' ? m3ToYd3(h.load_m3) : h.load_m3).toFixed(1)} ${f.vu} a load, rounded up`, `${h.loads.toLocaleString('en-US')} loads`],
      ['One round trip', `${haulMin.value} min out and ${haulMin.value} min back as entered, slowed for a loaded truck, plus loading and dumping`, `${Math.round(h.cycle_min)} min`],
      ['Working days', `${h.loads.toLocaleString('en-US')} loads, ${nTrucks.value} trucks, ${hoursPerDay.value} hour days at 50 working minutes an hour${h.loaderBound ? '; the loader is the limit' : ''}`, `${h.days < 0.1 ? 'under 0.1' : h.days < 1 ? h.days.toFixed(1) : n0(Math.ceil(h.days))} days`],
    );
  }
  if (r.strip_m3 > 0) rows.push(['Topsoil stripped first', `${f.area(r.area_m2)} × ${f.len(strip_m.value, 2)} ${f.lu}`, `${f.v(r.strip_m3)} ${f.vu}, not counted as fill`]);
  if (r.respread_m3 > 0) {
    rows.push(['Topsoil respread at the end', `${f.area(r.respread_area_m2)} × ${f.len(respread_m.value, 2)} ${f.lu}`, `${f.v(r.respread_m3)} ${f.vu}`]);
    rows.push([r.strip_m3 >= r.respread_m3 ? 'Topsoil left over' : 'Topsoil to buy', `${f.v(r.strip_m3)} stripped − ${f.v(r.respread_m3)} respread, yard for yard`, `${f.v(Math.abs(r.strip_m3 - r.respread_m3))} ${f.vu}`]);
  }
  if (rockDepth_m.value !== null) rows.push(['Rock in the cut', `Cut deeper than ${f.len(rockDepth_m.value, 1)} ${f.lu} below existing ground`, `${f.v(h.rock_m3)} ${f.vu} bank of the ${f.v(r.cut_m3)}`]);
  const oh = overhaulData.value;
  if (oh && freeHaul_m.value !== null) rows.push(['Overhaul', `${f.v(oh.bank_m3)} ${f.vu} moved beyond ${f.len(freeHaul_m.value)} ${f.lu} of free haul, times the extra distance`, `${n0(overhaulUnits(oh.m3m, f.u))} ${f.u === 'us' ? 'station yards' : 'm³ × 100 m'}`]);
  if (h.cost) {
    const parts = [`excavate ${money(h.cost.cut)}`, h.cost.rock > 0 ? `rock ${money(h.cost.rock)}` : '', `place ${money(h.cost.fill)}`, h.cost.export > 0 ? `haul away ${money(h.cost.export)}` : '', h.cost.import > 0 ? `import ${money(h.cost.import)}` : '', h.cost.overhaul > 0 ? `overhaul ${money(h.cost.overhaul)}` : ''];
    rows.push(['Cost from the unit prices entered', parts.filter(Boolean).join(' + '), money(h.cost.total)]);
  }
  return (
    <table class="ws steps">
      <thead><tr><th>Step</th><th>Working</th><th class="r">Result</th></tr></thead>
      <tbody>{rows.map(([step, working, result], i) => <tr key={step}><th><span class="n">{i + 1}</span>{step}</th><td>{working}</td><td class="r"><b>{result}</b></td></tr>)}</tbody>
    </table>
  );
}

/** Every square of the takeoff grid, laid out the way it sits on the plan. */
export function SquaresMatrix() {
  const t = takeoffData.value, f = useFormat();
  if (!t) return null;
  const rows = Array.from({ length: t.rows }, (_, r) => t.squares.slice(r * t.cols, (r + 1) * t.cols));
  const col = (c: number) => t.squares.filter((q) => q.col === c).reduce((a, q) => ({ cut: a.cut + q.cut_m3, fill: a.fill + q.fill_m3 }), { cut: 0, fill: 0 });
  const pair = (cut: number, fill: number) => (<><span class="c">{cut > 0 ? f.v(cut) : ''}</span><span class="f">{fill > 0 ? f.v(fill) : ''}</span></>);
  return (
    <div class="scroll">
      <table class="ws matrix">
        <thead><tr><th aria-label="Row" />{Array.from({ length: t.cols }, (_, c) => <th key={c} class="r">{c + 1}</th>)}<th class="r">Row total</th></tr></thead>
        <tbody>
          {rows.map((row, r) => {
            const cut = row.reduce((a, q) => a + q.cut_m3, 0), fill = row.reduce((a, q) => a + q.fill_m3, 0);
            return (
              <tr key={r}>
                <th>{row[0].label.replace(/\d+$/, '')}</th>
                {row.map((q) => <td key={q.label} class={q.cells ? '' : 'off'} title={q.cells ? `Square ${q.label}` : undefined}>{q.cells ? pair(q.cut_m3, q.fill_m3) : null}</td>)}
                <td class="tot">{pair(cut, fill)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr><th>Total</th>{Array.from({ length: t.cols }, (_, c) => { const s = col(c); return <td key={c} class="tot">{pair(s.cut, s.fill)}</td>; })}<td class="tot grand">{pair(t.cut_m3, t.fill_m3)}</td></tr>
        </tfoot>
      </table>
    </div>
  );
}

const KIND_WORD = { site: 'Between squares', within: 'Inside one square', out: 'Haul away', in: 'Bring in' } as const;

/** The haul plan as a list: from, to, how much and how far. */
export function MovesTable({ limit }: { limit?: number }) {
  const t = takeoffData.value, plan = movePlan.value, h = currentHaul(), f = useFormat();
  if (!t || !plan || !h) return null;
  const off = gate.value ? 'Gate' : 'Off site';
  const shown = limit ? plan.moves.slice(0, limit) : plan.moves;
  const rest = plan.moves.slice(shown.length);
  if (!plan.moves.length) return <p class="ws-note">Nothing to move: there is no cut or no fill beyond the tolerance.</p>;
  return (
    <table class="ws moves">
      <thead><tr><th>Move</th><th>From</th><th>To</th><th class="r">Bank {f.vu}</th><th class="r">Loose {f.vu}</th><th class="r">Distance, {f.lu}</th></tr></thead>
      <tbody>
        {shown.map((m, i) => (
          <tr key={i} class={m.kind}>
            <th>{KIND_WORD[m.kind]}</th>
            <td>{m.from >= 0 ? t.squares[m.from].label : off}</td>
            <td>{m.to >= 0 ? t.squares[m.to].label : off}</td>
            <td class="r">{f.v(m.bank_m3)}</td>
            <td class="r">{f.v(m.bank_m3 * h.soil.swell)}</td>
            <td class="r">{Number.isFinite(m.dist_m) ? f.len(m.dist_m) : 'not set'}</td>
          </tr>
        ))}
        {rest.length > 0 && (
          <tr class="rest"><th colSpan={3}>{rest.length.toLocaleString('en-US')} smaller moves, listed in the CSV</th><td class="r">{f.v(rest.reduce((a, m) => a + m.bank_m3, 0))}</td><td class="r">{f.v(rest.reduce((a, m) => a + m.bank_m3, 0) * h.soil.swell)}</td><td /></tr>
        )}
      </tbody>
      <tfoot>
        <tr><th colSpan={3}>Reused on site</th><td class="r">{f.v(plan.reuse_bank_m3)}</td><td class="r">{f.v(plan.reuse_bank_m3 * h.soil.swell)}</td><td class="r">average {f.len(plan.avgHaul_m)}</td></tr>
        {plan.out_bank_m3 > 0 && <tr><th colSpan={3}>Hauled away</th><td class="r">{f.v(plan.out_bank_m3)}</td><td class="r">{f.v(plan.out_bank_m3 * h.soil.swell)}</td><td /></tr>}
        {plan.in_bank_m3 > 0 && <tr><th colSpan={3}>Brought in</th><td class="r">{f.v(plan.in_bank_m3)}</td><td class="r">{f.v(plan.in_bank_m3 * h.soil.swell)}</td><td /></tr>}
      </tfoot>
    </table>
  );
}

/** Earth moved on site by how far it goes, with overhaul when a free-haul distance is set. */
export function HaulBandsTable() {
  const bands = haulByDistance.value, plan = movePlan.value, oh = overhaulData.value, f = useFormat();
  if (!bands || !plan || !(plan.reuse_bank_m3 > 0)) return null;
  const name = (b: typeof bands[number]) => (b.to_m === null ? `Over ${f.len(b.from_m)} ${f.lu}` : b.from_m === 0 ? `Under ${f.len(b.to_m)} ${f.lu}` : `${f.len(b.from_m)} to ${f.len(b.to_m)} ${f.lu}`);
  return (
    <table class="ws">
      <thead><tr><th>Haul distance on site</th><th class="r">Moves</th><th class="r">Bank {f.vu}</th><th class="r">Share</th></tr></thead>
      <tbody>
        {bands.map((b) => (
          <tr key={b.from_m} class={b.bank_m3 > 0 ? '' : 'none'}>
            <th>{name(b)}</th><td class="r">{b.moves.toLocaleString('en-US')}</td><td class="r">{f.v(b.bank_m3)}</td><td class="r">{Math.round((b.bank_m3 / plan.reuse_bank_m3) * 100)}%</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr><th>All earth moved on site</th><td class="r" /><td class="r">{f.v(plan.reuse_bank_m3)}</td><td class="r">average {f.len(plan.avgHaul_m)} {f.lu}</td></tr>
        {oh && freeHaul_m.value !== null && <tr><th>Beyond {f.len(freeHaul_m.value)} {f.lu} of free haul</th><td class="r" /><td class="r">{f.v(oh.bank_m3)}</td><td class="r">{n0(overhaulUnits(oh.m3m, f.u))} {f.u === 'us' ? 'station yards' : 'm³ × 100 m'}</td></tr>}
      </tfoot>
    </table>
  );
}

/** Three headline figures for the haul plan. */
export function HaulFacts() {
  const plan = movePlan.value, t = takeoffData.value, f = useFormat();
  if (!plan || !t) return null;
  return (
    <table class="ws facts-row">
      <tbody>
        <tr><th>Moved on site</th><td class="r"><b>{f.v(plan.reuse_bank_m3)} {f.vu}</b> bank ({f.v(plan.within_bank_m3)} inside single squares, {f.v(plan.site_bank_m3)} between squares)</td></tr>
        {plan.out_bank_m3 > 0 && <tr><th>Leaves the site</th><td class="r"><b>{f.v(plan.out_bank_m3)} {f.vu}</b> bank</td></tr>}
        {plan.in_bank_m3 > 0 && <tr><th>Brought in</th><td class="r"><b>{f.v(plan.in_bank_m3)} {f.vu}</b> bank</td></tr>}
        {overex_m3.value > 0 && <tr><th>Not on this plan</th><td class="r"><b>{f.v(overex_m3.value)} {f.vu}</b> over-excavated, hauled away and replaced with fill</td></tr>}
        <tr><th>Average haul on site</th><td class="r"><b>{f.len(plan.avgHaul_m)} {f.lu}</b>, longest {f.len(plan.maxHaul_m)} {f.lu}</td></tr>
        <tr><th>Squares</th><td class="r">{t.squares.filter((q) => q.cells).length.toLocaleString('en-US')} of {f.len(t.size_m)} {f.lu} on a side</td></tr>
      </tbody>
    </table>
  );
}
