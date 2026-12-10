// The right-hand panel: one step of the estimate at a time, with that step's inputs and its own results.
import type { ComponentChildren, JSX } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { SOILS, TRUCKS } from '../../content/haulDefaults';
import { formatLength, formatVolume, mToFt, lengthNumber } from '../../math/units';
import {
  balanceSite, currentHaul, loadFile, stopSweep, sweepSwipe, overhaulPriceFromStored, overhaulPriceToStored, pickTool, priceFromPerM3, priceToPerM3, removeSurface, reread,
  setLevelPad, setRaise, setSurfaceUnits, showAerial,
} from '../actions';
import { photoDate } from '../aerial';
import { CELL_CHOICES_FT, CELL_CHOICES_M } from '../compare';
import { ACCEPT } from '../load';
import { dollars } from '../haulCost';
import { overhaulUnits } from '../movement';
import { COLUMN_ORDER_LABEL, type ColumnOrder } from '../parse/points';
import { UNIT_LABEL, UNIT_M, type LinearUnit } from '../surface';
import {
  accuracy_m, aerialError, aerialShown, asDrawn, calculating, photoOverlay, swipeBase, cellChoice, compareError, comparison, haulMin, hoursPerDay, loadError, loading, nTrucks, priceCut,
  priceExport, priceFill, priceImport, priceOverhaul, priceRock, freeHaul_m, haulByDistance, overex_m, overex_m3, overexArea_m2, overhaulData,
  respread_m, respreadArea_m2, respreadLowers, rockDepth_m, rock_m3, section, sectionMode, sectionStart, soilId, strip_m, subgrade_m, surfaces,
  designAdjective, designWord, gate, gateMode, movePlan, sample, sampleWords, raiseSolved, squareChoice, squareSizes, swipe, takeoffData, tolerance_m, tool, truckId, units,
  TOOL_ORDER, type Slot, type ToolId,
} from '../state';
import type { Balance } from '../../math/haul';
import { StepIcon } from './Icons';
import { SectionChart } from './SectionChart';

const FT = 0.3048006096;
const SLOT_TEXT: Record<Slot, { title: string; hint: string }> = {
  existing: { title: 'Existing ground', hint: 'The site as it is today: a drone or lidar elevation model, a survey, or an existing-ground surface from the design package.' },
  design: { title: 'Design surface', hint: 'The site as it will be: finished grade or subgrade exported from Civil 3D, Trimble Business Center or similar.' },
};

/** What each step is called and what it is for. The rail and the panel header both read this. */
export const TOOLS: Record<ToolId, { title: string; purpose: string }> = {
  surfaces: { title: 'Surfaces', purpose: 'The ground as it is, and the ground as designed.' },
  topsoil: { title: 'Topsoil and paving', purpose: 'What sits between the surfaces in your files and the earth you move.' },
  soil: { title: 'Soil and rock', purpose: 'What the geotechnical report says about the ground.' },
  balance: { title: 'Balance', purpose: 'How far the design would have to move for the cut to make the fill.' },
  haul: { title: 'Haul', purpose: 'Which cut feeds which fill, and how far it goes.' },
  trucks: { title: 'Trucks', purpose: 'What leaves or arrives by road, in loads and days.' },
  price: { title: 'Price', purpose: 'Your unit prices against these quantities.' },
  compare: { title: 'Before and after', purpose: 'Slide between the ground as it is and the ground as it will be.' },
  section: { title: 'Section', purpose: 'Existing ground against the design along a line you draw.' },
};

/** Longer explanation that stays folded, so the step fits the screen until someone asks for it. */
function More({ label, children }: { label: string; children: ComponentChildren }) {
  return <details class="more"><summary>{label}</summary><div>{children}</div></details>;
}

function SurfaceSlot({ slot }: { slot: Slot }) {
  const s = surfaces[slot].value, busy = loading[slot].value, err = loadError[slot].value;
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [pad, setPad] = useState('');
  const u = units.value;
  const pick = (files: FileList | null | undefined) => { const f = files?.[0]; if (f) void loadFile(slot, f); };
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); pick(e.dataTransfer?.files); };
  const existing = surfaces.existing.value;

  return (
    <section class="slot">
      <h3>{slot === 'design' && designWord.value === 'As built' ? 'As-built surface' : SLOT_TEXT[slot].title}</h3>
      {!s && (
        <div class={`drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
          <p>{SLOT_TEXT[slot].hint}</p>
          <button type="button" class="btn primary" onClick={() => input.current?.click()} disabled={busy}>{busy ? 'Reading the file' : 'Choose a file'}</button>
          <span class="or">or drop it here</span>
          <p class="formats">LandXML, GeoTIFF, ASCII grid, DXF, or a points file (CSV, TXT, XYZ)</p>
          <input ref={input} type="file" accept={ACCEPT} class="visually-hidden" aria-label={`${SLOT_TEXT[slot].title} file`} onChange={(e) => { pick((e.target as HTMLInputElement).files); (e.target as HTMLInputElement).value = ''; }} />
          {slot === 'design' && existing && (
            <form class="levelpad" onSubmit={(e) => { e.preventDefault(); setLevelPad(Number(pad)); }}>
              <label>No design file yet? Try a level pad at elevation
                <input type="number" step="any" value={pad} placeholder={String(Math.round((existing.surface.zMin + existing.surface.zMax) / 2))} onInput={(e) => setPad((e.target as HTMLInputElement).value)} />
              </label>
              <button type="submit" class="btn" disabled={pad === ''}>Use level pad</button>
            </form>
          )}
        </div>
      )}
      {err && <p class="error" role="alert">{err}</p>}
      {s && (
        <div class="loaded">
          <div class="file">
            <b>{s.fileName}</b>
            <button type="button" class="link" onClick={() => removeSurface(slot)}>Remove</button>
          </div>
          <p class="detail">
            {s.format === 'Flat' ? s.detail : `${s.format}. ${s.detail}.`} Elevations {formatLength(s.surface.zMin * UNIT_M[s.vUnit], u, 1).value} to {formatLength(s.surface.zMax * UNIT_M[s.vUnit], u, 1).value} {u === 'us' ? 'ft' : 'm'}.
          </p>
          {s.choices && (
            <label class="field">Surface in this file
              <select value={s.choice} onChange={(e) => reread(slot, { choice: Number((e.target as HTMLSelectElement).value) })}>
                {s.choices.map((c, i) => <option value={i} key={c}>{c}</option>)}
              </select>
            </label>
          )}
          {s.columnOrder && (
            <label class="field">Columns
              <select value={s.columnOrder} onChange={(e) => reread(slot, { columnOrder: (e.target as HTMLSelectElement).value as ColumnOrder })}>
                {(Object.keys(COLUMN_ORDER_LABEL) as ColumnOrder[]).map((k) => <option value={k} key={k}>{COLUMN_ORDER_LABEL[k]}</option>)}
              </select>
            </label>
          )}
          {s.format !== 'Flat' && (
            <details class="more inline" open={s.unitsAssumed}>
            <summary>Units: {UNIT_LABEL[s.hUnit]}{s.vUnit !== s.hUnit ? `, elevations in ${UNIT_LABEL[s.vUnit]}` : ''}{s.unitsAssumed ? ' (assumed)' : ''}</summary>
            <div class={`units ${s.unitsAssumed ? 'assumed' : ''}`}>
              <label class="field">Horizontal units
                <select value={s.hUnit} onChange={(e) => setSurfaceUnits(slot, (e.target as HTMLSelectElement).value as LinearUnit, s.vUnit)}>
                  {(Object.keys(UNIT_LABEL) as LinearUnit[]).map((k) => <option value={k} key={k}>{UNIT_LABEL[k]}</option>)}
                </select>
              </label>
              <label class="field">Elevation units
                <select value={s.vUnit} onChange={(e) => setSurfaceUnits(slot, s.hUnit, (e.target as HTMLSelectElement).value as LinearUnit)}>
                  {(Object.keys(UNIT_LABEL) as LinearUnit[]).map((k) => <option value={k} key={k}>{UNIT_LABEL[k]}</option>)}
                </select>
              </label>
              {s.unitsAssumed && <p class="warn">{s.unitsNote ?? 'This file does not state its units. Feet were assumed; change them if that is wrong.'}</p>}
            </div>
            </details>
          )}
          {s.notes.filter((n) => !/does not state/.test(n)).map((n) => <p class="note" key={n}>{n}</p>)}
        </div>
      )}
    </section>
  );
}

/** A length the user types in display units and the app stores in meters. */
function LengthField({ label, value, onChange, step, hint }: { label: string; value: number; onChange(m: number): void; step: number; hint?: string }) {
  const u = units.value;
  const shown = u === 'us' ? mToFt(value) : value;
  return (
    <label class="field">{label} ({u === 'us' ? 'ft' : 'm'})
      <input type="number" min="0" step={step} value={Number(shown.toFixed(3))} onChange={(e) => { const v = Number((e.target as HTMLInputElement).value); onChange(Math.max(0, Number.isFinite(v) ? v : 0) * (u === 'us' ? FT : 1)); }} />
      {hint && <span class="hint">{hint}</span>}
    </label>
  );
}

/** A length that may be left blank, meaning "not given". */
function OptionalLengthField({ label, value, onChange, step, hint, placeholder }: { label: string; value: number | null; onChange(m: number | null): void; step: number; hint?: string; placeholder?: string }) {
  const u = units.value;
  const shown = value === null ? '' : Number((u === 'us' ? mToFt(value) : value).toFixed(3));
  return (
    <label class="field">{label} ({u === 'us' ? 'ft' : 'm'})
      <input type="number" min="0" step={step} value={shown} placeholder={placeholder ?? 'none'} onChange={(e) => { const t = (e.target as HTMLInputElement).value, v = Number(t); onChange(t === '' || !Number.isFinite(v) ? null : Math.max(0, v) * (u === 'us' ? FT : 1)); }} />
      {hint && <span class="hint">{hint}</span>}
    </label>
  );
}

/** An area in square feet or square meters. Blank means the whole graded area. */
function AreaField({ label, value, onChange, whole_m2, hint }: { label: string; value: number | null; onChange(m2: number | null): void; whole_m2: number; hint?: string }) {
  const u = units.value, k = u === 'us' ? mToFt(1) * mToFt(1) : 1;
  const shown = value === null ? '' : Math.round(value * k);
  return (
    <label class="field">{label} ({u === 'us' ? 'ft²' : 'm²'})
      <input type="number" min="0" step={u === 'us' ? 1000 : 100} value={shown} placeholder={`whole site, ${Math.round(whole_m2 * k).toLocaleString('en-US')}`} onChange={(e) => { const t = (e.target as HTMLInputElement).value, v = Number(t); onChange(t === '' || !Number.isFinite(v) ? null : Math.max(0, v) / k); }} />
      {hint && <span class="hint">{hint}</span>}
    </label>
  );
}

/** The example's own files, so a visitor can load them the way they would load their own. */
const SAMPLE_FILES = {
  westminster: [
    { href: 'samples/westminster-2013-existing.tif', name: 'little-dry-creek-2013-existing.tif', label: '2013 survey, existing ground (GeoTIFF, 1 MB)' },
    { href: 'samples/westminster-2020-asbuilt.tif', name: 'little-dry-creek-2020-as-built.tif', label: '2020 survey, as built (GeoTIFF, 0.3 MB)' },
  ],
  pad: [
    { href: 'samples/sample-existing-ground.tif', name: 'practice-existing-ground.tif', label: 'Existing ground (GeoTIFF)' },
    { href: 'samples/sample-design-grade.xml', name: 'practice-design-grade.xml', label: 'Design grade (LandXML)' },
  ],
} as const;

export function SampleFiles({ which }: { which?: keyof typeof SAMPLE_FILES }) {
  const id = which ?? sample.value;
  if (!id) return null;
  return (
    <p class="note files">
      Want to load these yourself? Download {SAMPLE_FILES[id].map((f, i) => (
        <span key={f.href}>{i > 0 ? ' and ' : ''}<a href={`${import.meta.env.BASE_URL}${f.href}`} download={f.name}>{f.label}</a></span>
      ))}, then drop them on this page.{id === 'westminster' ? ' Both are in meters. Loaded as your own files they start with no tolerance, so the totals come out a little higher.' : ''}
    </p>
  );
}

function PriceField({ label, sig }: { label: string; sig: { value: number | null } }) {
  const u = units.value;
  const shown = priceFromPerM3(sig.value, u);
  return (
    <label class="field">{label}
      <span class="money"><span>$</span><input type="number" min="0" step="0.25" aria-label={`${label}, dollars per ${u === 'us' ? 'cubic yard' : 'cubic meter'}`} placeholder="price" value={shown === null ? '' : Number(shown.toFixed(2))} onChange={(e) => { const t = (e.target as HTMLInputElement).value; sig.value = t === '' ? null : priceToPerM3(Math.max(0, Number(t)), u); }} /><span>per {u === 'us' ? 'yd³' : 'm³'}</span></span>
    </label>
  );
}

/** What is left to haul once the cut has made what fill it can. */
export function haulWords(b: Balance, u: 'us' | 'metric'): string {
  const v = (m3: number) => `${formatVolume(m3, u).value} ${formatVolume(1, u).unit}`;
  const parts: string[] = [];
  if (formatVolume(b.surplus_bank_m3, u).value !== '0') parts.push(`${v(b.surplus_bank_m3)} to haul away`);
  if (formatVolume(b.borrow_bank_m3, u).value !== '0') parts.push(`${v(b.borrow_bank_m3)} to bring in`);
  return parts.join(', ') || 'nothing to haul';
}

function SurfacesPanel() {
  const c = comparison.value, u = units.value;
  const empty = !surfaces.existing.value && !surfaces.design.value;
  const choices = u === 'us' ? CELL_CHOICES_FT.map((f) => ({ m: f * 0.3048, label: `${f} ft` })) : CELL_CHOICES_M.map((m) => ({ m, label: `${m} m` }));
  const used = c ? formatLength(c.grid.cell, u, 2) : null;
  const lu = u === 'us' ? 'ft' : 'm';
  return (
    <>
      {empty && <p class="hint lead">Load both and you get a cut and fill map and the quantities, with nothing uploaded anywhere.</p>}
      <SurfaceSlot slot="existing" />
      <SurfaceSlot slot="design" />
      {!c && compareError.value && surfaces.existing.value && surfaces.design.value && <p class="error" role="alert">{compareError.value}</p>}
      {sampleWords.value && <p class="note sample">{sampleWords.value.long}</p>}
      {sample.value && <More label="Load these files yourself"><SampleFiles /></More>}
      {c && (
        <More label={`Accuracy and grid: ± ${lengthNumber(accuracy_m.value, u, 2)} ${lu}${tolerance_m.value > 0 ? `, ignoring under ${lengthNumber(tolerance_m.value, u, 2)} ${lu}` : ''}, ${used ? `${Number(used.value)} ${used.unit}` : ''} cells`}>
          <div class="fields">
            <LengthField label="Surface accuracy" value={accuracy_m.value} onChange={(m) => (accuracy_m.value = m)} step={0.05} hint="How far off the surveys may be. Sets the plus-or-minus on every volume." />
            <LengthField label="Ignore differences under" value={tolerance_m.value} onChange={(m) => (tolerance_m.value = m)} step={0.05} hint="Treat anything smaller as on grade." />
          </div>
          <label class="field">Grid cell
            <select value={cellChoice.value === null ? 'auto' : String(cellChoice.value)} onChange={(e) => { const v = (e.target as HTMLSelectElement).value; cellChoice.value = v === 'auto' ? null : Number(v); }}>
              <option value="auto">Automatic{used && cellChoice.value === null ? ` (${Number(used.value)} ${used.unit})` : ''}</option>
              {choices.map((k) => <option value={String(k.m)} key={k.label}>{k.label}</option>)}
            </select>
            <span class="hint">Both surfaces are sampled on one grid and the difference is summed cell by cell. Smaller cells follow slopes more closely and take longer.{c.cellLimited ? ' The automatic size was limited to keep the grid under 2.5 million cells.' : ''}</span>
          </label>
        </More>
      )}
    </>
  );
}

function TopsoilPanel() {
  const c = comparison.value!, u = units.value, r = c.result;
  const v = (m3: number) => `${formatVolume(m3, u).value} ${formatVolume(1, u).unit}`;
  return (
    <>
      <div class="fields">
        <LengthField label="Strip depth" value={strip_m.value} onChange={(m) => (strip_m.value = m)} step={0.1} hint="Topsoil removed over the whole graded area before cut and fill are measured." />
        <LengthField label="Respread depth" value={respread_m.value} onChange={(m) => (respread_m.value = m)} step={0.1} hint="Topsoil put back on lawns and planting at the end." />
      </div>
      {respread_m.value > 0 && (
        <>
          <AreaField label="Respread over" value={respreadArea_m2.value} onChange={(m2) => (respreadArea_m2.value = m2)} whole_m2={r.area_m2} hint="The landscaped area. Leave blank if topsoil goes back everywhere." />
          <label class="check">
            <input type="checkbox" checked={respreadLowers.value} onChange={(e) => (respreadLowers.value = (e.target as HTMLInputElement).checked)} />
            The design is finished grade, so earthwork stops below the topsoil
          </label>
          {respreadLowers.value && (
            <More label={`Earthwork target lowered ${lengthNumber(r.respread_lower_m, u, 2)} ${u === 'us' ? 'ft' : 'm'} everywhere`}>
              <p class="hint">The app does not know where the landscaped areas are, so it lowers the target by the same amount everywhere: the respread depth times the share of the site that gets it. The net is close; the split between cut and fill is approximate.</p>
            </More>
          )}
        </>
      )}
      <LengthField label="Pavement or slab section" value={subgrade_m.value} onChange={(m) => (subgrade_m.value = m)} step={0.1} hint="If the design is finished grade, earthwork stops this far below it." />
      {(r.strip_m3 > 0 || r.respread_m3 > 0) && (
        <table class="facts">
          <tbody>
            {r.strip_m3 > 0 && <tr><th>Topsoil stripped</th><td>{v(r.strip_m3)}</td></tr>}
            {r.respread_m3 > 0 && <tr><th>Topsoil respread</th><td>{v(r.respread_m3)}</td></tr>}
            {r.respread_m3 > 0 && <tr class="total"><th>{r.strip_m3 >= r.respread_m3 ? 'Topsoil left over' : 'Topsoil to buy'}</th><td>{v(Math.abs(r.strip_m3 - r.respread_m3))}</td></tr>}
          </tbody>
        </table>
      )}
    </>
  );
}

function SoilPanel() {
  const c = comparison.value!, h = currentHaul(), u = units.value;
  const v = (m3: number) => `${formatVolume(m3, u).value} ${formatVolume(1, u).unit}`;
  return (
    <>
      <label class="field">Material
        <select value={soilId.value} onChange={(e) => (soilId.value = (e.target as HTMLSelectElement).value)}>
          {SOILS.map((s) => <option value={s.id} key={s.id}>{s.label}</option>)}
        </select>
        {h && <span class="hint">Swell {h.soil.swell.toFixed(2)}, shrink {h.soil.shrink.toFixed(2)}. {h.soil.source}</span>}
      </label>
      <div class="field-group">
        <div class="fields">
          <LengthField label="Over-excavate" value={overex_m.value} onChange={(m) => (overex_m.value = m)} step={0.5} />
          <AreaField label="Over an area of" value={overexArea_m2.value} onChange={(m2) => (overexArea_m2.value = m2)} whole_m2={c.result.area_m2} />
        </div>
        <span class="hint">Unsuitable ground dug out below the design and replaced with compacted fill, usually under the building pad. It is hauled away and replaced yard for yard, and it is not placed on the map.</span>
      </div>
      <OptionalLengthField label="Depth to rock" value={rockDepth_m.value} onChange={(m) => (rockDepth_m.value = m)} step={0.5} hint="From the borings. Cut deeper than this below existing ground counts as rock, as if rock lay at one depth under the whole site." />
      {(overex_m3.value > 0 || rockDepth_m.value !== null) && (
        <table class="facts">
          <tbody>
            {overex_m3.value > 0 && <tr><th>Over-excavated and replaced</th><td>{v(overex_m3.value)}</td></tr>}
            {rockDepth_m.value !== null && <tr><th>Rock in the cut</th><td>{v(rock_m3.value)}</td></tr>}
          </tbody>
        </table>
      )}
    </>
  );
}

/** A what-if: move the whole design up or down until the cut makes the fill. */
function BalancePanel() {
  const c = comparison.value!, h = currentHaul(), u = units.value, d = surfaces.design.value, drawn = asDrawn.value;
  // The as-built example has no design to move.
  if (sample.value === 'westminster') return <p class="hint lead">This example compares two surveys, so there is no design to move. Open the practice site, or load a design of your own, to try it.</p>;
  if (!h || !d) return null;
  const lu = u === 'us' ? 'ft' : 'm';
  const v = (m3: number) => formatVolume(m3, u).value;
  const shown = u === 'us' ? mToFt(c.raise_m) : c.raise_m;
  const padAt = d.format === 'Flat' ? d.surface.zMin * UNIT_M[d.vUnit] + c.raise_m : null;
  return (
    <>
      <div class="row">
        <button type="button" class="btn primary" onClick={balanceSite} disabled={calculating.value}>Find the balance</button>
        {c.raise_m !== 0 && <button type="button" class="link" onClick={() => setRaise(0)}>Back to the design as drawn</button>}
      </div>
      <label class="field">Or set it yourself: raise (+) or lower (−) the design ({lu})
        <input type="number" step={u === 'us' ? 0.05 : 0.01} value={Number(shown.toFixed(3))} onChange={(e) => { const x = Number((e.target as HTMLInputElement).value); setRaise((Number.isFinite(x) ? x : 0) * (u === 'us' ? FT : 1)); }} />
      </label>
      {drawn ? (
        <table class="facts versus">
          <thead><tr><th></th><th>As drawn</th><th>{c.raise_m > 0 ? 'Raised' : 'Lowered'} {lengthNumber(Math.abs(c.raise_m), u, u === 'us' ? 2 : 3)} {lu}</th></tr></thead>
          <tbody>
            <tr><th>Cut, bank {formatVolume(1, u).unit}</th><td>{v(drawn.cut_m3)}</td><td>{v(c.result.cut_m3)}</td></tr>
            <tr><th>Fill, {formatVolume(1, u).unit}</th><td>{v(drawn.fill_m3)}</td><td>{v(c.result.fill_m3)}</td></tr>
            <tr><th>Haul away, bank</th><td>{v(drawn.balance.surplus_bank_m3)}</td><td>{v(h.balance.surplus_bank_m3)}</td></tr>
            <tr><th>Bring in, bank</th><td>{v(drawn.balance.borrow_bank_m3)}</td><td>{v(h.balance.borrow_bank_m3)}</td></tr>
          </tbody>
        </table>
      ) : <p class="note">As drawn: {haulWords(h.balance, u)}.</p>}
      {padAt !== null && c.raise_m !== 0 && <p class="note">That puts the level pad at elevation {lengthNumber(padAt, u, 2)} {lu}.</p>}
      {c.raise_m !== 0 && <p class="note sample">A what-if. Everything on this page now describes the shifted design, and the sheet, the reports and the exports say so.</p>}
      <More label="What this does and does not do">
        <p class="hint">Worked out after compaction, with the shrink of the material picked under Soil and rock ({h.soil.shrink.toFixed(2)}). Every design elevation moves by the same amount, so tie-in slopes, drainage and utilities would all have to be redesigned to match. Take the number to the engineer; do not build from it.</p>
        {c.raise_m !== 0 && raiseSolved.value && haulWords(h.balance, u) !== 'nothing to haul' && <p class="hint">Design elevations move in steps of {u === 'us' ? '0.01 ft' : '1 mm'}, so the nearest step can leave a little to haul.</p>}
        {h.unsuitable_m3 > 0 && <p class="hint">The {formatVolume(h.unsuitable_m3, u).value} {formatVolume(1, u).unit} of over-excavated ground leaves the site whatever the design elevation, so it stays in the haul away.</p>}
      </More>
    </>
  );
}

function HaulPanel() {
  const t = takeoffData.value, plan = movePlan.value, sizes = squareSizes.value, u = units.value;
  const bands = haulByDistance.value, oh = overhaulData.value;
  if (!t || !plan || !sizes) return <p class="hint lead">There is no cut or fill to move yet.</p>;
  const lu = u === 'us' ? 'ft' : 'm';
  const len = (m: number) => `${lengthNumber(m, u, 0)} ${lu}`;
  const v = (m3: number) => `${formatVolume(m3, u).value} ${formatVolume(1, u).unit}`;
  const used = (bands ?? []).filter((b) => b.bank_m3 > 0);
  return (
    <>
      <div class="fields">
        <label class="field">Square size
          <select value={squareChoice.value === null ? 'auto' : String(squareChoice.value)} onChange={(e) => { const x = (e.target as HTMLSelectElement).value; squareChoice.value = x === 'auto' ? null : Number(x); }}>
            <option value="auto">Automatic ({len(sizes.auto)})</option>
            {sizes.choices.map((m) => <option value={String(m)} key={m}>{len(m)}</option>)}
          </select>
        </label>
        <OptionalLengthField label="Free haul distance" value={freeHaul_m.value} onChange={(m) => (freeHaul_m.value = m)} step={50} placeholder="not set" />
      </div>
      <table class="facts">
        <tbody>
          <tr><th>Moved on site</th><td>{v(plan.reuse_bank_m3)}</td></tr>
          <tr><th>Average haul{plan.site_bank_m3 > 0 ? ', longest' : ''}</th><td>{len(plan.avgHaul_m)}{plan.site_bank_m3 > 0 ? `, ${len(plan.maxHaul_m)}` : ''}</td></tr>
          {used.map((b) => <tr class="sub" key={b.from_m}><th>{b.to_m === null ? `Over ${len(b.from_m)}` : b.from_m === 0 ? `Under ${len(b.to_m)}` : `${lengthNumber(b.from_m, u, 0)} to ${len(b.to_m)}`}</th><td>{v(b.bank_m3)}</td></tr>)}
          {oh && <tr><th>Beyond free haul</th><td>{v(oh.bank_m3)}</td></tr>}
          {oh && <tr><th>Overhaul, {u === 'us' ? 'station yards' : 'm³ × 100 m'}</th><td>{Math.round(overhaulUnits(oh.m3m, u)).toLocaleString('en-US')}</td></tr>}
          {plan.out_bank_m3 > 0 && <tr><th>Leaves the site</th><td>{v(plan.out_bank_m3)}</td></tr>}
          {plan.in_bank_m3 > 0 && <tr><th>Brought in</th><td>{v(plan.in_bank_m3)}</td></tr>}
          {overex_m3.value > 0 && <tr><th>Over-excavation, not on this plan</th><td>{v(overex_m3.value)}</td></tr>}
        </tbody>
      </table>
      <div class="row gate">
        <button type="button" class={`btn ${gateMode.value ? 'flag' : ''}`} aria-pressed={gateMode.value} onClick={() => (gateMode.value = !gateMode.value)}>
          {gateMode.value ? 'Cancel' : gate.value ? 'Move the gate' : 'Place the site gate'}
        </button>
        {gate.value && <button type="button" class="link" onClick={() => (gate.value = null)}>Remove</button>}
      </div>
      <p class="hint">{gate.value ? 'Earth leaving or arriving is routed to the gate you placed.' : 'Mark where trucks enter and leave, and surplus and imported fill are routed through it.'}</p>
      <More label="How this is worked out">
        <p class="hint">The site is cut into {t.squares.filter((q) => q.cells).length.toLocaleString('en-US')} squares of {len(t.size_m)}. Each square uses its own cut first; the rest goes to the squares that are short by the least total of volume times distance. All volumes are bank. Free haul is the distance your excavation price already covers; earth moved farther is overhaul, in {u === 'us' ? 'station yards (yd³ × 100 ft)' : 'm³ × 100 m'}.</p>
        <p class="hint">Distances are straight lines between the center of the cut in one square and the center of the fill in another. Real haul roads are longer.{overex_m3.value > 0 ? ' Over-excavation is not on this plan, because the app does not know where it is.' : ''}</p>
      </More>
    </>
  );
}

function TrucksPanel() {
  const h = currentHaul(), u = units.value;
  if (!h) return null;
  const v = (m3: number) => `${formatVolume(m3, u).value} ${formatVolume(1, u).unit}`;
  const exporting = h.balance.surplus_bank_m3 > 0, importing = h.balance.borrow_bank_m3 > 0;
  const days = h.days < 0.1 ? 'under 0.1' : h.days < 1 ? h.days.toFixed(1) : String(Math.ceil(h.days));
  return (
    <>
      <label class="field">Truck
        <select value={truckId.value} onChange={(e) => (truckId.value = (e.target as HTMLSelectElement).value)}>
          {TRUCKS.map((t) => <option value={t.id} key={t.id}>{t.label}</option>)}
        </select>
      </label>
      <div class="fields three">
        <label class="field">One-way haul (min)<input type="number" min="1" step="1" value={haulMin.value} onChange={(e) => (haulMin.value = Math.max(1, Number((e.target as HTMLInputElement).value) || 1))} /></label>
        <label class="field">Trucks<input type="number" min="1" step="1" value={nTrucks.value} onChange={(e) => (nTrucks.value = Math.max(1, Math.round(Number((e.target as HTMLInputElement).value)) || 1))} /></label>
        <label class="field">Hours per day<input type="number" min="1" max="24" step="0.5" value={hoursPerDay.value} onChange={(e) => (hoursPerDay.value = Math.max(1, Number((e.target as HTMLInputElement).value) || 1))} /></label>
      </div>
      <table class="facts">
        <tbody>
          <tr><th>Cut reused as fill on site</th><td>{v(h.balance.reuse_bank_m3)} bank</td></tr>
          {exporting && <tr><th>Haul away</th><td>{v(h.balance.surplus_bank_m3)} bank<br /><span>{v(h.exportLoose_m3)} loose</span></td></tr>}
          {(importing || !exporting) && <tr><th>Bring in</th><td>{v(h.balance.borrow_bank_m3)} bank<br /><span>{v(h.importLoose_m3)} loose</span></td></tr>}
          <tr><th>Truckloads</th><td>{h.loads.toLocaleString('en-US')} of {v(h.load_m3)} loose</td></tr>
          <tr><th>Round trip</th><td>{Math.round(h.cycle_min)} min</td></tr>
          <tr class="total"><th>Working days</th><td>{h.loads ? days : '0'}</td></tr>
        </tbody>
      </table>
      {h.unsuitable_m3 > 0 && <p class="hint">The haul away includes {v(h.unsuitable_m3)} of over-excavated ground, which cannot be reused.</p>}
      {h.loaderBound && <p class="hint">The loader is the limit at this fleet size; more trucks would wait in line.</p>}
      <More label="Truck figures used">
        <p class="hint">{h.truck.capacity_m3} m³ heaped, {h.truck.payload_t} t payload. They are typical values; check them against your own fleet. Loose volume is bank volume times the swell of the material picked under Soil and rock ({h.soil.swell.toFixed(2)}).</p>
      </More>
    </>
  );
}

function PricePanel() {
  const h = currentHaul(), u = units.value;
  if (!h) return null;
  const money = dollars;
  return (
    <>
      <p class="hint lead">Your own unit prices, in dollars. None are assumed.</p>
      <div class="fields">
        <PriceField label="Excavate" sig={priceCut} />
        <PriceField label="Place and compact" sig={priceFill} />
        <PriceField label="Haul away" sig={priceExport} />
        <PriceField label="Import fill" sig={priceImport} />
        {h.rock_m3 > 0 && <PriceField label="Excavate rock" sig={priceRock} />}
        {overhaulData.value && (
          <label class="field">{u === 'us' ? 'Overhaul' : 'Overhaul, per m³ × 100 m'}
            <span class="money"><span>$</span><input type="number" min="0" step="0.01" aria-label={`Overhaul, dollars per ${u === 'us' ? 'station yard' : 'cubic meter moved 100 meters'}`} placeholder="price" value={overhaulPriceFromStored(priceOverhaul.value, u) === null ? '' : Number(overhaulPriceFromStored(priceOverhaul.value, u)!.toFixed(3))} onChange={(e) => { const t = (e.target as HTMLInputElement).value; priceOverhaul.value = t === '' ? null : overhaulPriceToStored(Math.max(0, Number(t)), u); }} />{u === 'us' && <span>per <abbr title="Station yard: one cubic yard moved 100 feet past the free haul distance">sta. yd</abbr></span>}</span>
          </label>
        )}
      </div>
      {h.cost && (
        <table class="facts">
          <tbody>
            <tr><th>{h.rock_m3 > 0 ? 'Excavate, common' : 'Excavate'}</th><td>{money(h.cost.cut)}</td></tr>
            {h.rock_m3 > 0 && <tr><th>Excavate, rock</th><td>{h.cost.rock > 0 ? money(h.cost.rock) : 'no price entered'}</td></tr>}
            <tr><th>Place and compact</th><td>{money(h.cost.fill)}</td></tr>
            {h.cost.export > 0 && <tr><th>Haul away</th><td>{money(h.cost.export)}</td></tr>}
            {h.cost.import > 0 && <tr><th>Import fill</th><td>{money(h.cost.import)}</td></tr>}
            {h.cost.overhaul > 0 && <tr><th>Overhaul</th><td>{money(h.cost.overhaul)}</td></tr>}
            <tr class="total"><th>Total</th><td>{money(h.cost.total)}</td></tr>
          </tbody>
        </table>
      )}
      {h.rock_m3 > 0 && (
        <More label="How rock is priced">
          <p class="hint">Rock is priced on its own line and taken out of the common excavation. The balance and the truck count still treat it as the material picked under Soil and rock; rock swells more than earth.</p>
        </More>
      )}
    </>
  );
}

function ComparePanel() {
  const e = surfaces.existing.value, d = surfaces.design.value;
  const set = (x: number) => { stopSweep(); swipe.value = x; };
  const id = sample.value, photos = aerialShown.value;
  const wantPhoto = swipeBase.value === 'photo' && id !== null;
  return (
    <>
      <div class="field">Drawn from
        <div class="seg" role="group" aria-label="What the before and after is drawn from">
          <button type="button" aria-pressed={!wantPhoto} onClick={() => void showAerial(false)}>Shaded ground</button>
          <button type="button" aria-pressed={wantPhoto} disabled={!id} onClick={() => void showAerial(true)}>Aerial photos</button>
        </div>
      </div>
      {!id && <p class="hint">Aerial photos come with the two built-in examples. Your own files stay on this device, so there is no photo to go with them.</p>}
      {wantPhoto && !photos && !aerialError.value && <p class="hint" role="status">Loading the photos.</p>}
      {aerialError.value && <p class="error" role="alert">{aerialError.value}</p>}
      <label class="field">Move the line across the sheet
        <input type="range" min="0" max="100" step="1" value={Math.round(swipe.value * 100)} onInput={(ev) => set(Number((ev.target as HTMLInputElement).value) / 100)} />
        <span class="ends"><span>Before, left of the line</span><span>After, right of it</span></span>
      </label>
      <div class="row">
        <button type="button" class="btn primary" onClick={sweepSwipe}>Sweep across</button>
        <button type="button" class="btn" onClick={() => set(1)}>All before</button>
        <button type="button" class="btn" onClick={() => set(0)}>All after</button>
      </div>
      {photos ? (
        <>
          <label class="check">
            <input type="checkbox" checked={photoOverlay.value} onChange={(ev) => (photoOverlay.value = (ev.target as HTMLInputElement).checked)} />
            Draw cut and fill over the after side
          </label>
          <table class="facts">
            <tbody>
              <tr><th>Before</th><td>Photo, {photoDate(photos.site.before!.date)}</td></tr>
              <tr><th>After</th><td>{photos.site.after ? `Photo, ${photoDate(photos.site.after.date)}` : 'The same photo'}</td></tr>
              <tr><th>Source</th><td>USDA NAIP</td></tr>
            </tbody>
          </table>
          <p class="hint">You can also drag the line on the sheet. Point anywhere to read both elevations and the cut or fill at that spot.</p>
          <More label="What you are looking at">
            {id === 'westminster' ? (
              <p class="hint">Two aerial photos from the US Department of Agriculture's NAIP program, cut to the same footprint as the two surveys. The photos and the lidar were not flown on the same days. The 2013 photo is from July 16, 2013, about three months before the first lidar flight (October 2013 to May 2014). The 2021 photo is from August 13, 2021, about five months after the second (May 2020 to March 2021). The cut and fill is measured from the lidar, not from the photos.</p>
            ) : (
              <p class="hint">One aerial photo from the US Department of Agriculture's NAIP program, flown {photoDate(photos.site.before!.date)}, cut to the footprint of the terrain file. The building pad is made up and was never built, so there is no after photo. The right side is the same photo with the design's cut and fill drawn over it. The photo and the terrain model are from different flights.</p>
            )}
          </More>
        </>
      ) : (
        <>
          <table class="facts">
            <tbody>
              <tr><th>Before</th><td>{e?.fileName ?? 'existing ground'}</td></tr>
              <tr><th>After</th><td>{d?.fileName ?? `${designAdjective.value} surface`}</td></tr>
            </tbody>
          </table>
          <p class="hint">You can also drag the line on the sheet. Point anywhere to read both elevations and the cut or fill at that spot.</p>
          <More label="What you are looking at">
            <p class="hint">Both sides are drawn the same way, shaded from the northwest with contours, so the only thing that changes across the line is the shape of the ground. Outside the graded area the two sides are the same surface.{sample.value === 'westminster' ? ' Here the after side is the 2020 survey, as built.' : ''}</p>
          </More>
        </>
      )}
    </>
  );
}

function SectionPanel() {
  const placing = sectionMode.value !== 'off';
  return (
    <>
      {!section.value && <p class="hint lead">Draw a line across the site to see existing ground against the {designAdjective.value} surface along it.</p>}
      <div class="row">
        <button type="button" class={`btn ${placing ? 'flag' : 'primary'}`} aria-pressed={placing} onClick={() => { if (placing) { sectionMode.value = 'off'; sectionStart.value = null; } else { sectionMode.value = 'first'; } }}>
          {placing ? 'Cancel' : section.value ? 'Draw another' : 'Draw a section line'}
        </button>
        {section.value && <button type="button" class="link" onClick={() => (section.value = null)}>Clear</button>}
      </div>
      {section.value && <SectionChart />}
    </>
  );
}

const PANELS: Record<ToolId, () => JSX.Element | null> = {
  surfaces: SurfacesPanel, topsoil: TopsoilPanel, soil: SoilPanel, balance: BalancePanel, haul: HaulPanel, trucks: TrucksPanel, price: PricePanel, compare: ComparePanel, section: SectionPanel,
};

/** The step that is open, with a way to the one before and the one after. */
export function ContextPanel() {
  const id = tool.value, c = comparison.value;
  const Body = PANELS[id];
  const at = TOOL_ORDER.indexOf(id);
  const prev = at > 0 ? TOOL_ORDER[at - 1] : null, next = at >= 0 && at < TOOL_ORDER.length - 1 ? TOOL_ORDER[at + 1] : null;
  const needs = id !== 'surfaces' && !c;
  return (
    <aside class="ctx" aria-label={TOOLS[id].title}>
      <header class="ctx-head">
        <h2><StepIcon id={id} size={26} />{at >= 0 && <span class="no">{at + 1}</span>}{TOOLS[id].title}</h2>
        <p>{TOOLS[id].purpose}</p>
      </header>
      <div class="ctx-body">
        {needs ? (
          <>
            <p class="hint lead">This step needs both surfaces. Load them first, or open one of the examples.</p>
            <div class="row"><button type="button" class="btn primary" onClick={() => pickTool('surfaces')}>Go to Surfaces</button></div>
          </>
        ) : <Body />}
      </div>
      {c && at >= 0 && (
        <footer class="ctx-foot">
          {prev ? <button type="button" class="link" onClick={() => pickTool(prev)}>Back: {TOOLS[prev].title}</button> : <span />}
          {next && <button type="button" class="btn" onClick={() => pickTool(next)}>Next: {TOOLS[next].title}</button>}
        </footer>
      )}
    </aside>
  );
}
