// The left panel: load two surfaces, adjust a few settings, read the quantities.
import { useRef, useState } from 'preact/hooks';
import { SOILS, TRUCKS } from '../../content/haulDefaults';
import { formatArea, formatLength, formatVolume, mToFt, lengthNumber } from '../../math/units';
import {
  balanceSite, currentHaul, exportPng, exportStyleCsv, loadFile, overhaulPriceFromStored, overhaulPriceToStored, priceFromPerM3, priceToPerM3, removeSurface, reread,
  setLevelPad, setRaise, setSurfaceUnits,
} from '../actions';
import { CELL_CHOICES_FT, CELL_CHOICES_M } from '../compare';
import { ACCEPT } from '../load';
import { overhaulUnits } from '../movement';
import { COLUMN_ORDER_LABEL, type ColumnOrder } from '../parse/points';
import { stake } from '../render';
import { UNIT_LABEL, UNIT_M, type LinearUnit } from '../surface';
import {
  accuracy_m, asDrawn, calculating, cellChoice, compareError, comparison, haulMin, hoursPerDay, loadError, loading, nTrucks, priceCut,
  priceExport, priceFill, priceImport, priceOverhaul, priceRock, freeHaul_m, haulByDistance, overex_m, overex_m3, overexArea_m2, overhaulData,
  respread_m, respreadArea_m2, respreadLowers, rockDepth_m, rock_m3, section, sectionMode, sectionStart, soilId, strip_m, subgrade_m, surfaces,
  designAdjective, designWord, gate, gateMode, layer, movePlan, sample, sampleWords, raiseSolved, raiseWords, squareChoice, squareSizes, takeoffData, tolerance_m, truckId, units, view,
  type ReportStyle, type Slot,
} from '../state';
import type { Balance } from '../../math/haul';
import { SectionChart } from './SectionChart';

const FT = 0.3048006096;
const SLOT_TEXT: Record<Slot, { title: string; hint: string }> = {
  existing: { title: 'Existing ground', hint: 'The site as it is today: a drone or lidar elevation model, a survey, or an existing-ground surface from the design package.' },
  design: { title: 'Design surface', hint: 'The site as it will be: finished grade or subgrade exported from Civil 3D, Trimble Business Center or similar.' },
};

function SurfaceSlot({ slot, step }: { slot: Slot; step: number }) {
  const s = surfaces[slot].value, busy = loading[slot].value, err = loadError[slot].value;
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [pad, setPad] = useState('');
  const u = units.value;
  const pick = (files: FileList | null | undefined) => { const f = files?.[0]; if (f) void loadFile(slot, f); };
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); pick(e.dataTransfer?.files); };
  const existing = surfaces.existing.value;

  return (
    <section class="step">
      <h2><span class="num" aria-hidden="true">{step}</span>{slot === 'design' && designWord.value === 'As built' ? 'As-built surface' : SLOT_TEXT[slot].title}</h2>
      {!s && (
        <div class={`drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
          <p>{SLOT_TEXT[slot].hint}</p>
          <button type="button" class="btn primary" onClick={() => input.current?.click()} disabled={busy}>{busy ? 'Reading the file' : 'Choose a file'}</button>
          <span class="or">or drop it here</span>
          <p class="formats">LandXML, GeoTIFF, DXF, or a points file (CSV, TXT, XYZ)</p>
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
          <p class="detail">{s.format === 'Flat' ? s.detail : `${s.format}. ${s.detail}.`}</p>
          <p class="detail">
            Elevations {formatLength(s.surface.zMin * UNIT_M[s.vUnit], u, 1).value} to {formatLength(s.surface.zMax * UNIT_M[s.vUnit], u, 1).value} {u === 'us' ? 'ft' : 'm'}.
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

function Settings() {
  const u = units.value, c = comparison.value;
  const choices = u === 'us' ? CELL_CHOICES_FT.map((f) => ({ m: f * 0.3048, label: `${f} ft` })) : CELL_CHOICES_M.map((m) => ({ m, label: `${m} m` }));
  const used = c ? formatLength(c.grid.cell, u, 2) : null;
  return (
    <details class="fold">
      <summary>Adjustments<span>{[strip_m.value > 0 ? 'stripping' : '', respread_m.value > 0 ? 'respread' : '', subgrade_m.value > 0 ? 'slab section' : '', overex_m.value > 0 ? 'over-excavation' : '', rockDepth_m.value !== null ? 'rock' : '', cellChoice.value ? 'custom grid' : ''].filter(Boolean).join(', ') || 'none applied'}</span></summary>
      <div class="fold-body">
        <h3>Topsoil</h3>
        <div class="fields">
          <LengthField label="Strip depth" value={strip_m.value} onChange={(m) => (strip_m.value = m)} step={0.1} hint="Removed over the whole graded area before cut and fill are measured." />
          <LengthField label="Respread depth" value={respread_m.value} onChange={(m) => (respread_m.value = m)} step={0.1} hint="Topsoil put back on lawns and planting at the end." />
        </div>
        {respread_m.value > 0 && c && (
          <>
            <AreaField label="Respread over" value={respreadArea_m2.value} onChange={(m2) => (respreadArea_m2.value = m2)} whole_m2={c.result.area_m2} hint="The landscaped area. Leave blank if topsoil goes back everywhere." />
            <label class="check">
              <input type="checkbox" checked={respreadLowers.value} onChange={(e) => (respreadLowers.value = (e.target as HTMLInputElement).checked)} />
              The design is finished grade, so earthwork stops below the topsoil
            </label>
            {respreadLowers.value && (
              <p class="hint">The app does not know where the landscaped areas are, so the earthwork target is lowered by the same {lengthNumber(c.result.respread_lower_m, u, 2)} {u === 'us' ? 'ft' : 'm'} everywhere: the respread depth times the share of the site that gets it. The net is close; the split between cut and fill is approximate.</p>
            )}
          </>
        )}
        <h3>Below the design</h3>
        <div class="fields">
          <LengthField label="Pavement or slab section" value={subgrade_m.value} onChange={(m) => (subgrade_m.value = m)} step={0.1} hint="If the design is finished grade, earthwork stops this far below it." />
          <LengthField label="Over-excavate and replace" value={overex_m.value} onChange={(m) => (overex_m.value = m)} step={0.5} hint="Unsuitable ground dug out below the design and replaced with compacted fill." />
        </div>
        {overex_m.value > 0 && c && (
          <AreaField label="Over-excavate over" value={overexArea_m2.value} onChange={(m2) => (overexArea_m2.value = m2)} whole_m2={c.result.area_m2} hint="Usually the building pad. Counted as hauled away and replaced yard for yard; it is not placed on the map." />
        )}
        <OptionalLengthField label="Depth to rock" value={rockDepth_m.value} onChange={(m) => (rockDepth_m.value = m)} step={0.5} hint="From the borings. Cut deeper than this below existing ground is counted as rock, as if rock lay at one depth under the whole site." />
        <h3>Accuracy</h3>
        <div class="fields">
          <LengthField label="Surface accuracy" value={accuracy_m.value} onChange={(m) => (accuracy_m.value = m)} step={0.05} hint="How far off the surveys may be. Sets the plus-or-minus on every volume." />
          <LengthField label="Ignore differences under" value={tolerance_m.value} onChange={(m) => (tolerance_m.value = m)} step={0.05} hint="Treat anything smaller as on grade." />
        </div>
        <label class="field">Grid cell
          <select value={cellChoice.value === null ? 'auto' : String(cellChoice.value)} onChange={(e) => { const v = (e.target as HTMLSelectElement).value; cellChoice.value = v === 'auto' ? null : Number(v); }}>
            <option value="auto">Automatic{used && cellChoice.value === null ? ` (${Number(used.value)} ${used.unit})` : ''}</option>
            {choices.map((k) => <option value={String(k.m)} key={k.label}>{k.label}</option>)}
          </select>
          <span class="hint">Both surfaces are sampled on one grid and the difference is summed cell by cell. Smaller cells follow slopes more closely and take longer.{c?.cellLimited ? ' The automatic size was limited to keep the grid under 2.5 million cells.' : ''}</span>
        </label>
      </div>
    </details>
  );
}

/** What is left to haul once the cut has made what fill it can. */
function haulWords(b: Balance, u: 'us' | 'metric'): string {
  const v = (m3: number) => `${formatVolume(m3, u).value} ${formatVolume(1, u).unit}`;
  const parts: string[] = [];
  if (formatVolume(b.surplus_bank_m3, u).value !== '0') parts.push(`${v(b.surplus_bank_m3)} to haul away`);
  if (formatVolume(b.borrow_bank_m3, u).value !== '0') parts.push(`${v(b.borrow_bank_m3)} to bring in`);
  return parts.join(', ') || 'nothing to haul';
}

/** A what-if: move the whole design up or down until the cut makes the fill. */
function BalanceFold() {
  const c = comparison.value, h = currentHaul(), u = units.value, d = surfaces.design.value, drawn = asDrawn.value;
  // The as-built example has no design to move.
  if (!c || !h || !d || sample.value === 'westminster') return null;
  const lu = u === 'us' ? 'ft' : 'm';
  const v = (m3: number) => formatVolume(m3, u).value;
  const shown = u === 'us' ? mToFt(c.raise_m) : c.raise_m;
  const padAt = d.format === 'Flat' ? d.surface.zMin * UNIT_M[d.vUnit] + c.raise_m : null;
  return (
    <details class="fold">
      <summary>Balance the site<span>{raiseWords.value ? `What-if: design ${raiseWords.value}, ${haulWords(h.balance, u)}` : `As drawn: ${haulWords(h.balance, u)}`}</span></summary>
      <div class="fold-body">
        <p class="hint">How far would the whole design have to rise or drop for the cut to make the fill? Worked out after compaction, with the shrink of the material you picked ({h.soil.shrink.toFixed(2)}).</p>
        <div class="row">
          <button type="button" class="btn primary" onClick={balanceSite} disabled={calculating.value}>Find the balance</button>
          {c.raise_m !== 0 && <button type="button" class="link" onClick={() => setRaise(0)}>Back to the design as drawn</button>}
        </div>
        <label class="field">Or set it yourself: raise (+) or lower (−) the design ({lu})
          <input type="number" step={u === 'us' ? 0.05 : 0.01} value={Number(shown.toFixed(3))} onChange={(e) => { const x = Number((e.target as HTMLInputElement).value); setRaise((Number.isFinite(x) ? x : 0) * (u === 'us' ? FT : 1)); }} />
        </label>
        {drawn && (
          <table class="facts versus">
            <thead><tr><th></th><th>As drawn</th><th>{c.raise_m > 0 ? 'Raised' : 'Lowered'} {lengthNumber(Math.abs(c.raise_m), u, u === 'us' ? 2 : 3)} {lu}</th></tr></thead>
            <tbody>
              <tr><th>Cut, bank {formatVolume(1, u).unit}</th><td>{v(drawn.cut_m3)}</td><td>{v(c.result.cut_m3)}</td></tr>
              <tr><th>Fill, {formatVolume(1, u).unit}</th><td>{v(drawn.fill_m3)}</td><td>{v(c.result.fill_m3)}</td></tr>
              <tr><th>Haul away, bank</th><td>{v(drawn.balance.surplus_bank_m3)}</td><td>{v(h.balance.surplus_bank_m3)}</td></tr>
              <tr><th>Bring in, bank</th><td>{v(drawn.balance.borrow_bank_m3)}</td><td>{v(h.balance.borrow_bank_m3)}</td></tr>
            </tbody>
          </table>
        )}
        {c.raise_m !== 0 && raiseSolved.value && haulWords(h.balance, u) !== 'nothing to haul' && <p class="hint">Design elevations move in steps of {u === 'us' ? '0.01 ft' : '1 mm'}, so the nearest step can leave a little to haul.</p>}
        {padAt !== null && c.raise_m !== 0 && <p class="note">That puts the level pad at elevation {lengthNumber(padAt, u, 2)} {lu}.</p>}
        {h.unsuitable_m3 > 0 && <p class="hint">The {formatVolume(h.unsuitable_m3, u).value} {formatVolume(1, u).unit} of over-excavated ground leaves the site whatever the design elevation, so it stays in the haul away.</p>}
        {c.raise_m !== 0 && <p class="note sample">Everything on this page now describes the shifted design, and the sheet, the reports and the exports say so.</p>}
        <p class="note">This moves every design elevation by the same amount. Slopes that tie into existing ground, drainage and utilities would all have to be redesigned to match, so it is a number to take to the engineer, not one to build from.</p>
      </div>
    </details>
  );
}

function Quantities() {
  const c = comparison.value, u = units.value;
  if (!c) return null;
  const r = c.result;
  const v = (m3: number) => formatVolume(m3, u);
  const area = formatArea(r.area_m2, u);
  const surplus = r.net_m3 < 0;
  return (
    <section class="step quantities" aria-live="polite">
      <h2><span class="num" aria-hidden="true">3</span>Quantities</h2>
      <div class="qty">
        <div class="q cut"><span class="k">Cut</span><span class="v">{v(r.cut_m3).value}</span><span class="u">{v(1).unit} ± {v(r.cut_pm_m3).value}</span></div>
        <div class="q fill"><span class="k">Fill</span><span class="v">{v(r.fill_m3).value}</span><span class="u">{v(1).unit} ± {v(r.fill_pm_m3).value}</span></div>
        <div class="q net"><span class="k">{surplus ? 'Net surplus' : 'Net shortfall'}</span><span class="v">{v(Math.abs(r.net_m3)).value}</span><span class="u">{v(1).unit} {surplus ? 'more cut than fill' : 'more fill than cut'}</span></div>
      </div>
      <table class="facts">
        <tbody>
          <tr><th>Graded area</th><td>{area.value} {area.unit}</td></tr>
          <tr><th>Deepest cut</th><td>{stake(-r.max_cut_m, u)} {u === 'us' ? 'ft' : 'm'}</td></tr>
          <tr><th>Deepest fill</th><td>{stake(r.max_fill_m, u)} {u === 'us' ? 'ft' : 'm'}</td></tr>
          {r.strip_m3 > 0 && <tr><th>Topsoil stripped</th><td>{v(r.strip_m3).value} {v(1).unit}</td></tr>}
          {r.respread_m3 > 0 && <tr><th>Topsoil respread</th><td>{v(r.respread_m3).value} {v(1).unit}</td></tr>}
          {r.respread_m3 > 0 && <tr><th>{r.strip_m3 >= r.respread_m3 ? 'Topsoil left over' : 'Topsoil to buy'}</th><td>{v(Math.abs(r.strip_m3 - r.respread_m3)).value} {v(1).unit}</td></tr>}
          {overex_m3.value > 0 && <tr><th>Over-excavated and replaced</th><td>{v(overex_m3.value).value} {v(1).unit}</td></tr>}
          {rockDepth_m.value !== null && <tr><th>Rock in the cut</th><td>{v(rock_m3.value).value} {v(1).unit}</td></tr>}
        </tbody>
      </table>
      <p class="note">Bank volumes, as the ground sits, before swell or compaction. The ± applies your surface accuracy to every cell that counted, so it is cautious.</p>
      <button type="button" class="link" onClick={() => (view.value = 'worksheet')}>See how these were worked out</button>
      {sampleWords.value && <p class="note sample">{sampleWords.value.long}</p>}
      {sample.value && <SampleFiles />}
    </section>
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

/** Earth moved on site by how far it goes, and what is beyond the free-haul distance. */
function HaulDistance() {
  const bands = haulByDistance.value, oh = overhaulData.value, u = units.value;
  if (!bands) return null;
  const lu = u === 'us' ? 'ft' : 'm';
  const len = (m: number) => lengthNumber(m, u, 0);
  const v = (m3: number) => `${formatVolume(m3, u).value} ${formatVolume(1, u).unit}`;
  const used = bands.filter((b) => b.bank_m3 > 0);
  return (
    <>
      <h3>Haul by distance</h3>
      {used.length > 0 ? (
        <table class="facts">
          <tbody>
            {used.map((b) => <tr key={b.from_m}><th>{b.to_m === null ? `Over ${len(b.from_m)} ${lu}` : b.from_m === 0 ? `Under ${len(b.to_m)} ${lu}` : `${len(b.from_m)} to ${len(b.to_m)} ${lu}`}</th><td>{v(b.bank_m3)}</td></tr>)}
          </tbody>
        </table>
      ) : <p class="hint">Nothing moves on site.</p>}
      <OptionalLengthField label="Free haul distance" value={freeHaul_m.value} onChange={(m) => (freeHaul_m.value = m)} step={50} placeholder="not set" hint="The haul your excavation price already covers. Earth moved farther is overhaul." />
      {oh && (
        <ul class="balance">
          <li>Moved beyond free haul: <b>{v(oh.bank_m3)}</b> bank.</li>
          <li>Overhaul: <b>{Math.round(overhaulUnits(oh.m3m, u)).toLocaleString('en-US')}</b> {u === 'us' ? 'station yards (yd³ × 100 ft)' : 'm³ × 100 m'}.</li>
        </ul>
      )}
    </>
  );
}

function MovementFold() {
  const t = takeoffData.value, plan = movePlan.value, sizes = squareSizes.value, u = units.value;
  if (!t || !plan || !sizes) return null;
  const lu = u === 'us' ? 'ft' : 'm';
  const len = (m: number) => `${lengthNumber(m, u, 0)} ${lu}`;
  const v = (m3: number) => `${formatVolume(m3, u).value} ${formatVolume(1, u).unit}`;
  const count = t.squares.filter((q) => q.cells).length;
  const show = (sheet: 'takeoff' | 'haul') => { layer.value = sheet; view.value = 'plan'; };
  return (
    <details class="fold">
      <summary>Squares and earth movement<span>{count.toLocaleString('en-US')} squares of {len(t.size_m)}, average haul {len(plan.avgHaul_m)}</span></summary>
      <div class="fold-body">
        <p class="hint">The site is cut into squares. Each square uses its own cut first; the rest goes to the squares that are short by the shortest total haul.</p>
        <label class="field">Square size
          <select value={squareChoice.value === null ? 'auto' : String(squareChoice.value)} onChange={(e) => { const x = (e.target as HTMLSelectElement).value; squareChoice.value = x === 'auto' ? null : Number(x); }}>
            <option value="auto">Automatic ({len(sizes.auto)})</option>
            {sizes.choices.map((m) => <option value={String(m)} key={m}>{len(m)}</option>)}
          </select>
        </label>
        <ul class="balance">
          <li>Moved on site: <b>{v(plan.reuse_bank_m3)}</b> bank, an average of <b>{len(plan.avgHaul_m)}</b>.</li>
          {plan.site_bank_m3 > 0 && <li>Longest move between squares: <b>{len(plan.maxHaul_m)}</b>.</li>}
          {plan.out_bank_m3 > 0 && <li>Leaves the site: <b>{v(plan.out_bank_m3)}</b> bank.</li>}
          {plan.in_bank_m3 > 0 && <li>Brought in: <b>{v(plan.in_bank_m3)}</b> bank.</li>}
          {overex_m3.value > 0 && <li>Not on this plan: <b>{v(overex_m3.value)}</b> over-excavated, hauled away and replaced with fill.</li>}
        </ul>
        <HaulDistance />
        <h3>Site gate</h3>
        <p class="hint">{gate.value ? 'Earth leaving or arriving is routed to the gate you placed.' : 'Mark where trucks enter and leave, and the plan will route surplus and imported fill through it.'}</p>
        <div class="row">
          <button type="button" class={`btn ${gateMode.value ? 'flag' : ''}`} aria-pressed={gateMode.value} onClick={() => { gateMode.value = !gateMode.value; if (gateMode.value) show('haul'); }}>
            {gateMode.value ? 'Cancel' : gate.value ? 'Move the gate' : 'Place the gate'}
          </button>
          {gate.value && <button type="button" class="link" onClick={() => (gate.value = null)}>Remove</button>}
        </div>
        <div class="row see">
          <button type="button" class="btn" onClick={() => show('takeoff')}>Show the takeoff grid</button>
          <button type="button" class="btn" onClick={() => show('haul')}>Show the haul plan</button>
        </div>
        <p class="note">Distances are straight lines between the center of the cut in one square and the center of the fill in another. Real haul roads are longer.{overex_m3.value > 0 ? ' Over-excavation is not on this plan, because the app does not know where it is.' : ''}</p>
      </div>
    </details>
  );
}

const STYLES: Array<{ id: ReportStyle; name: string; who: string }> = [
  { id: 'bid', name: 'Bid summary', who: 'For pricing the job. Quantities with their range, adjustments, balance, trucks and cost on the cut and fill map.' },
  { id: 'takeoff', name: 'Takeoff worksheet', who: 'For checking the numbers. Cut and fill in every square and at every depth, so each total can be traced.' },
  { id: 'haul', name: 'Haul plan', who: 'For the field. Which squares feed which, how far, and what leaves or comes in.' },
];

function SectionTool() {
  const c = comparison.value;
  if (!c) return null;
  const placing = sectionMode.value !== 'off';
  return (
    <section class="step">
      <h2>Cross-section</h2>
      {!section.value && <p class="hint">Draw a line across the site to see existing ground against the {designAdjective.value} surface along it.</p>}
      <div class="row">
        <button type="button" class={`btn ${placing ? 'flag' : ''}`} aria-pressed={placing} onClick={() => { if (placing) { sectionMode.value = 'off'; sectionStart.value = null; } else { sectionMode.value = 'first'; } }}>
          {placing ? 'Cancel' : section.value ? 'Draw another' : 'Draw a section line'}
        </button>
        {section.value && <button type="button" class="link" onClick={() => (section.value = null)}>Clear</button>}
      </div>
      {section.value && <SectionChart />}
    </section>
  );
}

function PriceField({ label, sig }: { label: string; sig: { value: number | null } }) {
  const u = units.value;
  const shown = priceFromPerM3(sig.value, u);
  return (
    <label class="field">{label} (per {u === 'us' ? 'yd³' : 'm³'})
      <input type="number" min="0" step="0.25" placeholder="your price" value={shown === null ? '' : Number(shown.toFixed(2))} onChange={(e) => { const t = (e.target as HTMLInputElement).value; sig.value = t === '' ? null : priceToPerM3(Math.max(0, Number(t)), u); }} />
    </label>
  );
}

function HaulCostFold() {
  const h = currentHaul(), u = units.value;
  if (!h) return null;
  const v = (m3: number) => `${formatVolume(m3, u).value} ${formatVolume(1, u).unit}`;
  const money = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 0 });
  const exporting = h.balance.surplus_bank_m3 > 0, importing = h.balance.borrow_bank_m3 > 0;
  const summary = h.loads ? `${h.loads.toLocaleString('en-US')} truckloads, ${h.days < 0.1 ? 'under 0.1' : h.days < 1 ? h.days.toFixed(1) : Math.ceil(h.days)} working days${h.cost ? `, ${money(h.cost.total)} total` : ''}` : 'balanced on site';
  return (
    <details class="fold">
      <summary>Material, haul and cost<span>{summary}</span></summary>
      <div class="fold-body">
        <label class="field">Material
          <select value={soilId.value} onChange={(e) => (soilId.value = (e.target as HTMLSelectElement).value)}>
            {SOILS.map((s) => <option value={s.id} key={s.id}>{s.label}</option>)}
          </select>
          <span class="hint">Swell {h.soil.swell.toFixed(2)}, shrink {h.soil.shrink.toFixed(2)}. {h.soil.source}</span>
        </label>
        <ul class="balance">
          <li>Cut reused as fill on site: <b>{v(h.balance.reuse_bank_m3)}</b> bank.</li>
          {exporting && <li>{h.unsuitable_m3 > 0 ? 'To haul away' : 'Surplus to haul away'}: <b>{v(h.balance.surplus_bank_m3)}</b> bank, <b>{v(h.exportLoose_m3)}</b> loose in the trucks{h.unsuitable_m3 > 0 ? `. That includes ${v(h.unsuitable_m3)} of over-excavated ground, which cannot be reused` : ''}.</li>}
          {(importing || !exporting) && <li>Fill to bring in: <b>{v(h.balance.borrow_bank_m3)}</b> bank, <b>{v(h.importLoose_m3)}</b> loose in the trucks.</li>}
        </ul>
        <div class="fields">
          <label class="field">Truck
            <select value={truckId.value} onChange={(e) => (truckId.value = (e.target as HTMLSelectElement).value)}>
              {TRUCKS.map((t) => <option value={t.id} key={t.id}>{t.label}</option>)}
            </select>
          </label>
          <label class="field">One-way haul (min)<input type="number" min="1" step="1" value={haulMin.value} onChange={(e) => (haulMin.value = Math.max(1, Number((e.target as HTMLInputElement).value) || 1))} /></label>
          <label class="field">Trucks<input type="number" min="1" step="1" value={nTrucks.value} onChange={(e) => (nTrucks.value = Math.max(1, Math.round(Number((e.target as HTMLInputElement).value)) || 1))} /></label>
          <label class="field">Hours per day<input type="number" min="1" max="24" step="0.5" value={hoursPerDay.value} onChange={(e) => (hoursPerDay.value = Math.max(1, Number((e.target as HTMLInputElement).value) || 1))} /></label>
        </div>
        <p class="note">
          {h.loads.toLocaleString('en-US')} loads of {v(h.load_m3)} loose, a {Math.round(h.cycle_min)} minute round trip.
          {h.loaderBound ? ' The loader is the limit at this fleet size; more trucks would wait in line.' : ''}
          {' '}Truck figures used: {h.truck.capacity_m3} m³ heaped, {h.truck.payload_t} t payload. They are typical values; check them against your own fleet.
        </p>
        <h3>Unit prices</h3>
        <p class="hint">Enter your own. None are assumed, and no cost is shown until you do.</p>
        <div class="fields">
          <PriceField label="Excavate" sig={priceCut} />
          <PriceField label="Place and compact" sig={priceFill} />
          <PriceField label="Haul away" sig={priceExport} />
          <PriceField label="Import fill" sig={priceImport} />
          {h.rock_m3 > 0 && <PriceField label="Excavate rock" sig={priceRock} />}
          {overhaulData.value && (
            <label class="field">Overhaul (per {u === 'us' ? 'station yard' : 'm³ × 100 m'})
              <input type="number" min="0" step="0.01" placeholder="your price" value={overhaulPriceFromStored(priceOverhaul.value, u) === null ? '' : Number(overhaulPriceFromStored(priceOverhaul.value, u)!.toFixed(3))} onChange={(e) => { const t = (e.target as HTMLInputElement).value; priceOverhaul.value = t === '' ? null : overhaulPriceToStored(Math.max(0, Number(t)), u); }} />
            </label>
          )}
        </div>
        {h.rock_m3 > 0 && <p class="hint">Rock is priced on its own line and taken out of the common excavation. The balance and the truck count still treat it as the material picked above; rock swells more than earth.</p>}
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
      </div>
    </details>
  );
}

export function Panel({ onPrint }: { onPrint(style: ReportStyle): void }) {
  const c = comparison.value;
  const empty = !surfaces.existing.value && !surfaces.design.value;
  return (
    <aside class="panel" aria-label="Estimate">
      {empty && (
        <div class="intro">
          <p>Load the ground as it is and the ground as designed. You get a cut and fill map and the quantities, with nothing uploaded anywhere.</p>
        </div>
      )}
      <SurfaceSlot slot="existing" step={1} />
      <SurfaceSlot slot="design" step={2} />
      {!c && compareError.value && surfaces.existing.value && surfaces.design.value && <p class="error" role="alert">{compareError.value}</p>}
      <Quantities />
      {c && <Settings />}
      <BalanceFold />
      <SectionTool />
      <MovementFold />
      <HaulCostFold />
      {c && (
        <section class="step exports">
          <h2>Take it with you</h2>
          <p class="hint">Three ways to hand the same estimate over, each as a PDF, a PNG sheet and a CSV.</p>
          <ul class="styles">
            {STYLES.map((st) => (
              <li key={st.id}>
                <h3>{st.name}</h3>
                <p>{st.who}</p>
                <div class="row">
                  <button type="button" class="btn" onClick={() => onPrint(st.id)} aria-label={`${st.name}: print or save as PDF`}>PDF</button>
                  <button type="button" class="btn" onClick={() => exportPng(st.id)} aria-label={`${st.name}: sheet as PNG`}>PNG</button>
                  <button type="button" class="btn" onClick={() => exportStyleCsv(st.id)} aria-label={`${st.name}: data as CSV`}>CSV</button>
                </div>
              </li>
            ))}
          </ul>
          <p class="note">An estimate, not a bid. Volumes depend on the surfaces you loaded, their accuracy and the adjustments above. Have a qualified estimator or engineer check before pricing work.</p>
        </section>
      )}
    </aside>
  );
}
