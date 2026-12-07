// The printed report: one or two pages a superintendent can hand across a table.
// Hidden on screen; the print stylesheet swaps it in.
import { formatArea, formatLength, formatVolume } from '../../math/units';
import { currentHaul } from '../actions';
import { stake } from '../render';
import { UNIT_WORD } from '../surface';
import { accuracy_m, comparison, hoursPerDay, nTrucks, projectName, sampleWords, designAdjective, designWord, section, strip_m, subgrade_m, surfaces, tolerance_m, units } from '../state';
import { SectionChart } from './SectionChart';

export function Report({ image }: { image: string | null }) {
  const c = comparison.value, e = surfaces.existing.value, d = surfaces.design.value, u = units.value;
  if (!c || !e || !d) return null;
  const r = c.result, h = currentHaul();
  const v = (m3: number) => `${formatVolume(m3, u).value} ${formatVolume(1, u).unit}`;
  const l = (m: number) => `${Number(formatLength(m, u, 2).value)} ${u === 'us' ? 'ft' : 'm'}`;
  const area = formatArea(r.area_m2, u);
  const money = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 0 });
  return (
    <article class="report">
      <header>
        <p class="kind">Earthwork estimate</p>
        <h1>{projectName.value || 'Untitled estimate'}</h1>
        <p>{new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}. Prepared with Ground Truth Estimator.</p>
        {sampleWords.value && <p class="flagline">{sampleWords.value.report}</p>}
      </header>
      <table class="headline">
        <tbody>
          <tr><th>Cut</th><td>{v(r.cut_m3)}</td><td>± {v(r.cut_pm_m3)}</td></tr>
          <tr><th>Fill</th><td>{v(r.fill_m3)}</td><td>± {v(r.fill_pm_m3)}</td></tr>
          <tr><th>{r.net_m3 < 0 ? 'Net surplus' : 'Net shortfall'}</th><td>{v(Math.abs(r.net_m3))}</td><td>± {v(r.net_pm_m3)}</td></tr>
        </tbody>
      </table>
      <p class="small">Bank volumes. Graded area {area.value} {area.unit}. Deepest cut {stake(-r.max_cut_m, u)}, deepest fill {stake(r.max_fill_m, u)}{r.strip_m3 > 0 ? `. Topsoil stripped ${v(r.strip_m3)}` : ''}.</p>
      {image && <img class="map" src={image} alt="Cut and fill map" />}
      {section.value && <div class="report-section"><h2>Cross-section A to B</h2><SectionChart width={640} height={200} /></div>}
      <h2>Surfaces</h2>
      <table class="plain">
        <tbody>
          <tr><th>Existing ground</th><td>{e.fileName}. {e.detail}. Horizontal {UNIT_WORD[e.hUnit]}, elevation {UNIT_WORD[e.vUnit]}{e.unitsAssumed ? ' (assumed)' : ''}.</td></tr>
          <tr><th>{designWord.value === 'As built' ? 'As-built surface' : 'Design surface'}</th><td>{d.fileName}. {d.detail}. Horizontal {UNIT_WORD[d.hUnit]}, elevation {UNIT_WORD[d.vUnit]}{d.unitsAssumed ? ' (assumed)' : ''}.</td></tr>
        </tbody>
      </table>
      <h2>Method and adjustments</h2>
      <table class="plain">
        <tbody>
          <tr><th>Method</th><td>Both surfaces sampled on one {l(c.grid.cell)} grid ({c.result.cells.toLocaleString('en-US')} cells compared). Difference is {designWord.value.toLowerCase()} minus existing, summed cell by cell.</td></tr>
          <tr><th>Topsoil strip</th><td>{strip_m.value > 0 ? `${l(strip_m.value)} over the graded area` : 'None'}</td></tr>
          <tr><th>Pavement or slab section</th><td>{subgrade_m.value > 0 ? `${l(subgrade_m.value)} below the ${designAdjective.value} surface` : `None: the ${designAdjective.value} surface is the earthwork target`}</td></tr>
          <tr><th>Surface accuracy</th><td>{l(accuracy_m.value)}, applied to every counted cell for the ± range</td></tr>
          <tr><th>Ignored below</th><td>{tolerance_m.value > 0 ? l(tolerance_m.value) : 'Nothing: every difference is counted'}</td></tr>
        </tbody>
      </table>
      {h && (
        <>
          <h2>Material and haul</h2>
          <table class="plain">
            <tbody>
              <tr><th>Material</th><td>{h.soil.label}. Swell {h.soil.swell.toFixed(2)}, shrink {h.soil.shrink.toFixed(2)}.</td></tr>
              <tr><th>Reused on site</th><td>{v(h.balance.reuse_bank_m3)} bank</td></tr>
              {h.balance.surplus_bank_m3 > 0 && <tr><th>Haul away</th><td>{v(h.balance.surplus_bank_m3)} bank, {v(h.exportLoose_m3)} loose</td></tr>}
              {h.balance.borrow_bank_m3 > 0 && <tr><th>Import</th><td>{v(h.balance.borrow_bank_m3)} bank, {v(h.importLoose_m3)} loose</td></tr>}
              <tr><th>Trucking</th><td>{h.loads.toLocaleString('en-US')} loads in a {h.truck.label.toLowerCase()}, {Math.round(h.cycle_min)} minute round trip, {nTrucks.value} trucks, {hoursPerDay.value} hour days: about {h.days < 1 ? h.days.toFixed(1) : Math.ceil(h.days)} working days.</td></tr>
              {h.cost && <tr><th>Cost from entered unit prices</th><td>{money(h.cost.total)} (excavate {money(h.cost.cut)}, place {money(h.cost.fill)}{h.cost.export > 0 ? `, haul away ${money(h.cost.export)}` : ''}{h.cost.import > 0 ? `, import ${money(h.cost.import)}` : ''})</td></tr>}
            </tbody>
          </table>
        </>
      )}
      <footer>
        <p>This is an estimate from the two surfaces named above, not a bid or a survey. Accuracy depends on those surfaces, their units and datums, and the adjustments listed. Verify against the contract documents before pricing work. Calculated in the browser; no project data was uploaded.</p>
      </footer>
    </article>
  );
}
