// The left panel: load two surfaces, adjust a few settings, read the quantities.
import { useRef, useState } from 'preact/hooks';
import { SOILS, TRUCKS } from '../../content/haulDefaults';
import { formatArea, formatLength, formatVolume, mToFt } from '../../math/units';
import {
  currentHaul, exportCsv, exportPng, loadFile, priceFromPerM3, priceToPerM3, removeSurface, reread,
  setLevelPad, setSurfaceUnits,
} from '../actions';
import { CELL_CHOICES_FT, CELL_CHOICES_M } from '../compare';
import { ACCEPT } from '../load';
import { COLUMN_ORDER_LABEL, type ColumnOrder } from '../parse/points';
import { stake } from '../render';
import { UNIT_LABEL, UNIT_M, type LinearUnit } from '../surface';
import {
  accuracy_m, cellChoice, compareError, comparison, haulMin, hoursPerDay, loadError, loading, nTrucks, priceCut,
  priceExport, priceFill, priceImport, section, sectionMode, sectionStart, soilId, strip_m, subgrade_m, surfaces,
  designAdjective, designWord, sampleWords, tolerance_m, truckId, units, type Slot,
} from '../state';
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

function Settings() {
  const u = units.value, c = comparison.value;
  const choices = u === 'us' ? CELL_CHOICES_FT.map((f) => ({ m: f * 0.3048, label: `${f} ft` })) : CELL_CHOICES_M.map((m) => ({ m, label: `${m} m` }));
  const used = c ? formatLength(c.grid.cell, u, 2) : null;
  return (
    <details class="fold">
      <summary>Adjustments<span>{[strip_m.value > 0 ? 'stripping' : '', subgrade_m.value > 0 ? 'slab section' : '', cellChoice.value ? 'custom grid' : ''].filter(Boolean).join(', ') || 'none applied'}</span></summary>
      <div class="fold-body">
        <div class="fields">
          <LengthField label="Topsoil strip depth" value={strip_m.value} onChange={(m) => (strip_m.value = m)} step={0.1} hint="Removed over the whole graded area before cut and fill are measured." />
          <LengthField label="Pavement or slab section" value={subgrade_m.value} onChange={(m) => (subgrade_m.value = m)} step={0.1} hint="If the design is finished grade, earthwork stops this far below it." />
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
        </tbody>
      </table>
      <p class="note">Bank volumes, as the ground sits, before swell or compaction. The ± applies your surface accuracy to every cell that counted, so it is cautious.</p>
      {sampleWords.value && <p class="note sample">{sampleWords.value.long}</p>}
    </section>
  );
}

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
  const exporting = h.balance.surplus_bank_m3 > 0;
  const summary = h.loads ? `${h.loads.toLocaleString('en-US')} truckloads, ${h.days < 1 ? h.days.toFixed(1) : Math.ceil(h.days)} working days${h.cost ? `, ${money(h.cost.total)} total` : ''}` : 'balanced on site';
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
          {exporting
            ? <li>Surplus to haul away: <b>{v(h.balance.surplus_bank_m3)}</b> bank, <b>{v(h.exportLoose_m3)}</b> loose in the trucks.</li>
            : <li>Fill to bring in: <b>{v(h.balance.borrow_bank_m3)}</b> bank, <b>{v(h.importLoose_m3)}</b> loose in the trucks.</li>}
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
        </div>
        {h.cost && (
          <table class="facts">
            <tbody>
              <tr><th>Excavate</th><td>{money(h.cost.cut)}</td></tr>
              <tr><th>Place and compact</th><td>{money(h.cost.fill)}</td></tr>
              {h.cost.export > 0 && <tr><th>Haul away</th><td>{money(h.cost.export)}</td></tr>}
              {h.cost.import > 0 && <tr><th>Import fill</th><td>{money(h.cost.import)}</td></tr>}
              <tr class="total"><th>Total</th><td>{money(h.cost.total)}</td></tr>
            </tbody>
          </table>
        )}
      </div>
    </details>
  );
}

export function Panel({ onPrint }: { onPrint(): void }) {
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
      <SectionTool />
      <HaulCostFold />
      {c && (
        <section class="step exports">
          <h2>Take it with you</h2>
          <div class="row">
            <button type="button" class="btn primary" onClick={onPrint}>Print or save a PDF report</button>
            <button type="button" class="btn" onClick={exportPng}>Map as PNG</button>
            <button type="button" class="btn" onClick={exportCsv}>Quantities as CSV</button>
          </div>
          <p class="note">An estimate, not a bid. Volumes depend on the surfaces you loaded, their accuracy and the adjustments above. Have a qualified estimator or engineer check before pricing work.</p>
        </section>
      )}
    </aside>
  );
}
