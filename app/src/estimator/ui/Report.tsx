// The printed reports. Hidden on screen; the print stylesheet swaps them in.
// Three ways to hand the same estimate to three different readers:
//   bid      for whoever prices the job: quantities, range, balance, trucks, cost
//   takeoff  for whoever checks the numbers: every square and every depth band
//   haul     for whoever moves the dirt: which squares feed which, how far, what leaves
import { formatArea, formatVolume, lengthNumber } from '../../math/units';
import { currentHaul } from '../actions';
import { stake } from '../render';
import { UNIT_WORD } from '../surface';
import {
  accuracy_m, comparison, overex_m, overex_m3, respread_m, rockDepth_m, designAdjective, designWord, gate, hoursPerDay, movePlan, nTrucks, projectName, raiseWords, sampleWords, section, strip_m,
  subgrade_m, surfaces, takeoffData, tolerance_m, units, type ReportStyle,
} from '../state';
import { SectionChart } from './SectionChart';
import { BalanceSteps, BandsTable, HaulBandsTable, HaulFacts, MovesTable, SquaresMatrix } from './Tables';

const KIND: Record<ReportStyle, string> = { bid: 'Earthwork estimate: bid summary', takeoff: 'Earthwork estimate: takeoff worksheet', haul: 'Earthwork estimate: haul plan' };
const ALT: Record<ReportStyle, string> = { bid: 'Cut and fill map', takeoff: 'Cut and fill map with the takeoff squares and the volumes in each', haul: 'Haul plan: arrows from squares of cut to squares of fill' };

export function Report({ image, style = 'bid' }: { image: string | null; style?: ReportStyle }) {
  const c = comparison.value, e = surfaces.existing.value, d = surfaces.design.value, u = units.value;
  if (!c || !e || !d) return null;
  const r = c.result, h = currentHaul(), t = takeoffData.value, plan = movePlan.value;
  const v = (m3: number) => `${formatVolume(m3, u).value} ${formatVolume(1, u).unit}`;
  const l = (m: number) => `${lengthNumber(m, u, 2)} ${u === 'us' ? 'ft' : 'm'}`;
  const area = formatArea(r.area_m2, u);
  const money = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 0 });
  const surfacesTable = (
    <>
      <h2>Surfaces</h2>
      <table class="plain">
        <tbody>
          <tr><th>Existing ground</th><td>{e.fileName}. {e.detail}. Horizontal {UNIT_WORD[e.hUnit]}, elevation {UNIT_WORD[e.vUnit]}{e.unitsAssumed ? ' (assumed)' : ''}.</td></tr>
          <tr><th>{designWord.value === 'As built' ? 'As-built surface' : 'Design surface'}</th><td>{d.fileName}. {d.detail}. Horizontal {UNIT_WORD[d.hUnit]}, elevation {UNIT_WORD[d.vUnit]}{d.unitsAssumed ? ' (assumed)' : ''}.</td></tr>
        </tbody>
      </table>
    </>
  );
  const methodTable = (
    <>
      <h2>Method and adjustments</h2>
      <table class="plain">
        <tbody>
          <tr><th>Method</th><td>Both surfaces sampled on one {l(c.grid.cell)} grid ({c.result.cells.toLocaleString('en-US')} cells compared). Difference is {designWord.value.toLowerCase()} minus existing, summed cell by cell.</td></tr>
          {raiseWords.value && <tr><th>What-if shift</th><td>Design {raiseWords.value} from the file, the same amount everywhere</td></tr>}
          <tr><th>Topsoil strip</th><td>{strip_m.value > 0 ? `${l(strip_m.value)} over the graded area` : 'None'}</td></tr>
          {r.respread_m3 > 0 && <tr><th>Topsoil respread</th><td>{l(respread_m.value)} over {formatArea(r.respread_area_m2, u).value} {formatArea(r.respread_area_m2, u).unit}: {v(r.respread_m3)}. {r.strip_m3 >= r.respread_m3 ? 'Left over' : 'To buy'}: {v(Math.abs(r.strip_m3 - r.respread_m3))}.{r.respread_lower_m > 0 ? ` The earthwork target is lowered ${l(r.respread_lower_m)} everywhere to leave room for it, a site average.` : ''}</td></tr>}
          <tr><th>Pavement or slab section</th><td>{subgrade_m.value > 0 ? `${l(subgrade_m.value)} below the ${designAdjective.value} surface` : `None: the ${designAdjective.value} surface is the earthwork target`}</td></tr>
          {overex_m3.value > 0 && <tr><th>Over-excavation</th><td>{l(overex_m.value)} deep, {v(overex_m3.value)}: dug out as unsuitable, hauled away, and replaced with compacted fill. Not located on the map.</td></tr>}
          {rockDepth_m.value !== null && h && <tr><th>Rock</th><td>{v(h.rock_m3)} of the cut is deeper than {l(rockDepth_m.value)} below existing ground and is counted as rock, as if rock lay at one depth under the whole site.</td></tr>}
          <tr><th>Surface accuracy</th><td>{l(accuracy_m.value)}, applied to every counted cell for the ± range</td></tr>
          <tr><th>Ignored below</th><td>{tolerance_m.value > 0 ? l(tolerance_m.value) : 'Nothing: every difference is counted'}</td></tr>
        </tbody>
      </table>
    </>
  );
  return (
    <article class={`report report-${style}`}>
      <header>
        <p class="kind">{KIND[style]}</p>
        <h1>{projectName.value || 'Untitled estimate'}</h1>
        <p>{new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}. Prepared with Ground Truth Estimator.</p>
        {sampleWords.value && <p class="flagline">{sampleWords.value.report}</p>}
        {raiseWords.value && <p class="flagline">What-if: the design surface is {raiseWords.value} from the file, the same amount everywhere. Every quantity in this report is for the shifted surface, not the design as drawn.</p>}
      </header>
      <table class="headline">
        <tbody>
          <tr><th>Cut</th><td>{v(r.cut_m3)}</td><td>± {v(r.cut_pm_m3)}</td></tr>
          <tr><th>Fill</th><td>{v(r.fill_m3)}</td><td>± {v(r.fill_pm_m3)}</td></tr>
          <tr><th>{r.net_m3 < 0 ? 'Net surplus' : 'Net shortfall'}</th><td>{v(Math.abs(r.net_m3))}</td><td>± {v(r.net_pm_m3)}</td></tr>
        </tbody>
      </table>
      <p class="small">Bank volumes. Graded area {area.value} {area.unit}. Deepest cut {stake(-r.max_cut_m, u)}, deepest fill {stake(r.max_fill_m, u)}{r.strip_m3 > 0 ? `. Topsoil stripped ${v(r.strip_m3)}` : ''}.</p>
      {image && <img class="map" src={image} alt={ALT[style]} />}

      {style === 'bid' && (
        <>
          {section.value && <div class="report-section"><h2>Cross-section A to B</h2><SectionChart width={640} height={200} /></div>}
          {surfacesTable}
          {methodTable}
          {h && (
            <>
              <h2>Material and haul</h2>
              <table class="plain">
                <tbody>
                  <tr><th>Material</th><td>{h.soil.label}. Swell {h.soil.swell.toFixed(2)}, shrink {h.soil.shrink.toFixed(2)}.</td></tr>
                  <tr><th>Reused on site</th><td>{v(h.balance.reuse_bank_m3)} bank</td></tr>
                  {h.balance.surplus_bank_m3 > 0 && <tr><th>Haul away</th><td>{v(h.balance.surplus_bank_m3)} bank, {v(h.exportLoose_m3)} loose{h.unsuitable_m3 > 0 ? `, including ${v(h.unsuitable_m3)} of over-excavated ground` : ''}</td></tr>}
                  {h.balance.borrow_bank_m3 > 0 && <tr><th>Import</th><td>{v(h.balance.borrow_bank_m3)} bank, {v(h.importLoose_m3)} loose</td></tr>}
                  <tr><th>Trucking</th><td>{h.loads.toLocaleString('en-US')} loads in a {h.truck.label.toLowerCase()}, {Math.round(h.cycle_min)} minute round trip, {nTrucks.value} trucks, {hoursPerDay.value} hour days: about {h.days < 0.1 ? 'under 0.1' : h.days < 1 ? h.days.toFixed(1) : Math.ceil(h.days)} working days.</td></tr>
                  {h.cost && <tr><th>Cost from entered unit prices</th><td>{money(h.cost.total)} (excavate {money(h.cost.cut)}{h.cost.rock > 0 ? `, rock ${money(h.cost.rock)}` : ''}, place {money(h.cost.fill)}{h.cost.export > 0 ? `, haul away ${money(h.cost.export)}` : ''}{h.cost.import > 0 ? `, import ${money(h.cost.import)}` : ''}{h.cost.overhaul > 0 ? `, overhaul ${money(h.cost.overhaul)}` : ''})</td></tr>}
                </tbody>
              </table>
            </>
          )}
        </>
      )}

      {style === 'takeoff' && (
        <>
          <h2>Cut and fill by depth</h2>
          <BandsTable />
          {t && (
            <div class="report-block">
              <h2>Square by square</h2>
              <p class="small">Squares are {l(t.size_m)} on a side, laid out as on the plan: letters north to south, numbers west to east. Cut on top, fill below, bank {formatVolume(1, u).unit}.</p>
              <SquaresMatrix />
            </div>
          )}
          <h2>Balance and trucks</h2>
          <BalanceSteps />
          {surfacesTable}
          {methodTable}
        </>
      )}

      {style === 'haul' && (
        <>
          <h2>What moves</h2>
          <HaulFacts />
          <HaulBandsTable />
          <p class="small">
            Each square uses its own cut first. The rest goes to the squares that are short, in the pairing with the least total volume times distance. Distances are straight lines between the center of the cut in one square and the center of the fill in the other; haul roads will be longer.
            {gate.value ? ' Earth leaving or entering the site is measured to the gate marked on the plan.' : ' No gate is marked, so no distance is given for earth leaving or entering the site.'}
          </p>
          {plan && <div class="report-block"><h2>Move list, largest first</h2><MovesTable limit={36} /></div>}
          <h2>Balance and trucks</h2>
          <BalanceSteps />
          {surfacesTable}
        </>
      )}

      <footer>
        <p>This is an estimate from the two surfaces named above, not a bid or a survey. Accuracy depends on those surfaces, their units and datums, and the adjustments listed. Verify against the contract documents before pricing work. Calculated in the browser; no project data was uploaded.</p>
      </footer>
    </article>
  );
}
