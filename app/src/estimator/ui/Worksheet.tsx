// The whole working, on screen: every step from the two files to the trucks, with the
// tables behind each number. It sits over the plan sheet and scrolls.
import { formatArea, formatVolume, lengthNumber } from '../../math/units';
import { exportMovesCsv, exportSquaresCsv } from '../actions';
import { UNIT_WORD } from '../surface';
import {
  accuracy_m, comparison, overex_m, overex_m3, respread_m, rockDepth_m, rock_m3, designAdjective, designWord, layer, movePlan, projectName, raiseWords, sampleWords, strip_m, subgrade_m, surfaces,
  takeoffData, tolerance_m, units, view,
} from '../state';
import { BalanceSteps, BandsTable, HaulBandsTable, HaulFacts, MovesTable, SquaresMatrix } from './Tables';

export function Worksheet() {
  const c = comparison.value, e = surfaces.existing.value, d = surfaces.design.value, u = units.value;
  if (!c || !e || !d) return null;
  const r = c.result, t = takeoffData.value, plan = movePlan.value;
  const lu = u === 'us' ? 'ft' : 'm';
  const l = (m: number, digits = 2) => `${lengthNumber(m, u, digits)} ${lu}`;
  const v = (m3: number) => `${formatVolume(m3, u).value} ${formatVolume(1, u).unit}`;
  const area = (m2: number) => `${formatArea(m2, u).value} ${formatArea(m2, u).unit}`;
  const show = (sheet: 'takeoff' | 'haul') => { layer.value = sheet; view.value = 'plan'; };
  return (
    <section class="worksheet" aria-label="Worksheet">
      <div class="ws-page">
        <header class="ws-head">
          <div>
            <p class="kind">Worksheet</p>
            <h1>{projectName.value || 'Untitled estimate'}</h1>
            <p class="ws-lede">Every step from the two files to the trucks, in the order it was worked out. Nothing on this page is rounded before it is added.</p>
          </div>
          <button type="button" class="btn" onClick={() => (view.value = 'plan')}>Back to the plan</button>
        </header>
        {sampleWords.value && <p class="ws-flag">{sampleWords.value.report}</p>}
        {raiseWords.value && <p class="ws-flag">What-if: the design surface is {raiseWords.value} from the file, the same amount everywhere. Every number below is for the shifted surface.</p>}

        <h2><span class="n">1</span>What was compared</h2>
        <table class="ws">
          <tbody>
            <tr><th>Existing ground</th><td>{e.fileName}. {e.format === 'Flat' ? e.detail : `${e.format}. ${e.detail}`}. Horizontal {UNIT_WORD[e.hUnit]}, elevation {UNIT_WORD[e.vUnit]}{e.unitsAssumed ? ' (assumed)' : ''}.</td></tr>
            <tr><th>{designWord.value === 'As built' ? 'As-built surface' : 'Design surface'}</th><td>{d.fileName}. {d.format === 'Flat' ? d.detail : `${d.format}. ${d.detail}`}. Horizontal {UNIT_WORD[d.hUnit]}, elevation {UNIT_WORD[d.vUnit]}{d.unitsAssumed ? ' (assumed)' : ''}.</td></tr>
            <tr><th>Grid</th><td>Both surfaces sampled at the centers of {l(c.grid.cell)} cells. {r.cells.toLocaleString('en-US')} cells have both surfaces, covering {area(r.area_m2)}.</td></tr>
            <tr><th>Rule</th><td>In each cell, depth = {designAdjective.value} minus existing. Lower is cut, higher is fill. Volume = depth × cell area, summed.</td></tr>
          </tbody>
        </table>

        <h2><span class="n">2</span>Cut and fill by depth</h2>
        <p class="ws-note">The same bands the map is colored by. Shallow bands are where survey accuracy matters most; deep bands are where the equipment hours go.</p>
        <BandsTable />

        <h2><span class="n">3</span>Adjustments and the plus-or-minus</h2>
        <table class="ws">
          <tbody>
            <tr><th>What-if shift</th><td>{raiseWords.value ? `The whole design ${raiseWords.value} from the file.` : 'None. The design is as it is in the file.'}</td></tr>
            <tr><th>Topsoil strip</th><td>{strip_m.value > 0 ? `${l(strip_m.value)} taken off the existing ground over the whole compared area before cut and fill are measured: ${v(r.strip_m3)}.` : 'None.'}</td></tr>
            <tr><th>Topsoil respread</th><td>{r.respread_m3 > 0 ? `${l(respread_m.value)} put back over ${area(r.respread_area_m2)}: ${v(r.respread_m3)}.${r.respread_lower_m > 0 ? ` The design is finished grade, so the earthwork target is lowered ${l(r.respread_lower_m)} everywhere to leave room for it. That is the respread depth times the share of the site that gets it, because the app does not know where the landscaped areas are.` : ' The design is taken as subgrade, so cut and fill are not changed.'}` : 'None.'}</td></tr>
            <tr><th>Pavement or slab section</th><td>{subgrade_m.value > 0 ? `Earthwork stops ${l(subgrade_m.value)} below the ${designAdjective.value} surface.` : `None. The ${designAdjective.value} surface is the earthwork target.`}</td></tr>
            <tr><th>Over-excavation</th><td>{overex_m3.value > 0 ? `${l(overex_m.value)} deep over ${area(overex_m3.value / overex_m.value)}: ${v(overex_m3.value)} dug out as unsuitable and replaced with compacted fill. It adds to the fill to be made and to the haul away, and is not located on the map.` : 'None.'}</td></tr>
            <tr><th>Rock</th><td>{rockDepth_m.value !== null ? `Cut deeper than ${l(rockDepth_m.value)} below existing ground is counted as rock: ${v(rock_m3.value)}. This treats rock as lying at one depth under the whole site, which borings rarely show.` : 'No depth to rock given.'}</td></tr>
            <tr><th>Ignored as on grade</th><td>{tolerance_m.value > 0 ? `Differences under ${l(tolerance_m.value)}.` : 'Nothing. Every difference is counted.'}</td></tr>
            <tr><th>Plus-or-minus on cut</th><td>{area(r.cut_area_m2)} of cut × {l(accuracy_m.value)} surface accuracy = ± {v(r.cut_pm_m3)}</td></tr>
            <tr><th>Plus-or-minus on fill</th><td>{area(r.fill_area_m2)} of fill × {l(accuracy_m.value)} surface accuracy = ± {v(r.fill_pm_m3)}</td></tr>
          </tbody>
        </table>
        <p class="ws-note">The range treats the survey error as the same everywhere, which is the cautious reading. Random error would mostly cancel.</p>

        <h2><span class="n">4</span>Balance, trucks and cost</h2>
        <BalanceSteps />
        <p class="ws-note">Material, truck, haul time and unit prices are set under "Material, haul and cost" in the panel. Change them there and this table follows.</p>

        <h2><span class="n">5</span>Square by square</h2>
        {t && (
          <>
            <p class="ws-note">
              The site in {l(t.size_m, 0)} squares, laid out as on the plan: letters run north to south, numbers west to east. In each square, cut is on top and fill is below, bank {formatVolume(1, u).unit}. Rows and columns add up to the totals in step 4.
            </p>
            <SquaresMatrix />
            <div class="row ws-actions">
              <button type="button" class="btn" onClick={() => show('takeoff')}>See the squares on the plan</button>
              <button type="button" class="btn" onClick={exportSquaresCsv}>Squares as CSV</button>
            </div>
          </>
        )}

        <h2><span class="n">6</span>Earth movement</h2>
        {plan && (
          <>
            <p class="ws-note">
              Which squares feed which. Each square uses its own cut first. What is left over goes to the squares that are short, in the pairing with the least total volume times distance. Distances are straight lines between the center of the cut in one square and the center of the fill in the other, so real haul roads will be longer.
            </p>
            <HaulFacts />
            <HaulBandsTable />
            <MovesTable limit={60} />
            <div class="row ws-actions">
              <button type="button" class="btn" onClick={() => show('haul')}>See the haul plan</button>
              <button type="button" class="btn" onClick={exportMovesCsv}>Moves as CSV</button>
            </div>
          </>
        )}
        <p class="ws-foot">An estimate from the two surfaces named in step 1, not a bid or a survey. Verify against the contract documents before pricing work.</p>
      </div>
    </section>
  );
}
