// What frames the sheet: the steps down the left, the totals along the bottom, and the menus in the top bar.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { formatArea, formatVolume, lengthNumber } from '../../math/units';
import { currentHaul, exportPng, exportStyleCsv, loadSample, loadWestminster, pickTool } from '../actions';
import { stake } from '../render';
import {
  comparison, movePlan, overex_m, raiseWords, respread_m, rockDepth_m, sample, section, strip_m, subgrade_m, surfaces, tool, units, view,
  TOOL_EXTRAS, TOOL_ORDER, type ReportStyle, type ToolId,
} from '../state';
import { StepIcon } from './Icons';
import { TOOLS } from './Panel';

/** One line under each step's name: what is set there now. */
function status(id: ToolId): string {
  const c = comparison.value, u = units.value, h = c ? currentHaul() : null;
  const lu = u === 'us' ? 'ft' : 'm';
  const len = (m: number, d = 1) => `${lengthNumber(m, u, d)} ${lu}`;
  if (id === 'surfaces') {
    const n = (surfaces.existing.value ? 1 : 0) + (surfaces.design.value ? 1 : 0);
    return n === 2 ? (sample.value === 'westminster' ? 'two surveys' : sample.value === 'pad' ? 'practice files' : 'both loaded') : n === 1 ? '1 of 2 loaded' : 'start here';
  }
  if (!c) return '';
  switch (id) {
    case 'topsoil': return [strip_m.value > 0 ? `strip ${len(strip_m.value)}` : '', respread_m.value > 0 ? 'respread' : '', subgrade_m.value > 0 ? 'section' : ''].filter(Boolean).join(', ') || 'none';
    case 'soil': return [h ? `shrink ${h.soil.shrink.toFixed(2)}` : '', overex_m.value > 0 ? 'over-ex' : '', rockDepth_m.value !== null ? 'rock' : ''].filter(Boolean).join(', ');
    case 'balance': return sample.value === 'westminster' ? 'no design' : raiseWords.value ?? 'as drawn';
    case 'haul': return movePlan.value ? `average ${len(movePlan.value.avgHaul_m, 0)}` : '';
    case 'trucks': return h ? (h.loads ? `${h.loads.toLocaleString('en-US')} loads` : 'balanced') : '';
    case 'price': return h?.cost ? h.cost.total.toLocaleString('en-US', { maximumFractionDigits: 0 }) : 'no prices yet';
    case 'compare': return 'slide to compare';
    case 'section': return section.value ? 'line drawn' : '';
  }
  return '';
}

/** The steps of an estimate, in the order the work is done, then the two checks you can open at any point. */
export function Rail() {
  const ready = !!comparison.value;
  const item = (id: ToolId, n?: number) => {
    const off = id !== 'surfaces' && !ready;
    return (
      <li key={id}>
        <button type="button" aria-current={tool.value === id ? 'step' : undefined} class={off ? 'off' : ''} title={off ? 'Load both surfaces first' : TOOLS[id].purpose} onClick={() => pickTool(id)}>
          <StepIcon id={id} />
          <span class="name">{n !== undefined && <span class="no">{n}</span>}{TOOLS[id].title}</span>
          <span class="state">{status(id)}</span>
        </button>
      </li>
    );
  };
  return (
    <nav class="rail" aria-label="Steps">
      <ol>{TOOL_ORDER.map((id, i) => item(id, i + 1))}</ol>
      <ul>{TOOL_EXTRAS.map((id) => item(id))}</ul>
    </nav>
  );
}

/** The numbers that matter whatever step is open. */
export function Totals() {
  const c = comparison.value, u = units.value;
  if (!c) return null;
  const r = c.result, h = currentHaul();
  const v = (m3: number) => formatVolume(m3, u), vu = v(1).unit, lu = u === 'us' ? 'ft' : 'm';
  const area = formatArea(r.area_m2, u), surplus = r.net_m3 < 0;
  const bank = 'Bank volume: as the ground sits, before swell or compaction.';
  return (
    <section class="totals" aria-label="Totals" aria-live="polite">
      <div class="t cut" title={`${bank} The ± applies your surface accuracy to every cell that counted, so it is cautious.`}><span class="k">Cut</span><span class="v">{v(r.cut_m3).value}</span><span class="u">{vu} ± {v(r.cut_pm_m3).value}</span></div>
      <div class="t fill" title="Compacted volume in place. The ± applies your surface accuracy to every cell that counted."><span class="k">Fill</span><span class="v">{v(r.fill_m3).value}</span><span class="u">{vu} ± {v(r.fill_pm_m3).value}</span></div>
      <div class="t"><span class="k">{surplus ? 'Net surplus' : 'Net shortfall'}</span><span class="v">{v(Math.abs(r.net_m3)).value}</span><span class="u">{vu}, before shrink</span></div>
      {h && <div class="t" title={bank}><span class="k">Haul away</span><span class="v">{v(h.balance.surplus_bank_m3).value}</span><span class="u">{vu} bank</span></div>}
      {h && <div class="t" title={bank}><span class="k">Bring in</span><span class="v">{v(h.balance.borrow_bank_m3).value}</span><span class="u">{vu} bank</span></div>}
      {h && <div class="t"><span class="k">Truckloads</span><span class="v">{h.loads.toLocaleString('en-US')}</span><span class="u">{h.loads ? `${h.days < 0.1 ? 'under 0.1' : h.days < 1 ? h.days.toFixed(1) : Math.ceil(h.days)} working days` : 'balanced on site'}</span></div>}
      {h?.cost && <div class="t"><span class="k">Cost</span><span class="v">{h.cost.total.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span><span class="u">from your unit prices</span></div>}
      <div class="t quiet"><span class="k">Graded area</span><span class="v">{area.value}</span><span class="u">{area.unit}</span></div>
      <div class="t quiet"><span class="k">Deepest cut and fill</span><span class="v">{stake(-r.max_cut_m, u)} / {stake(r.max_fill_m, u)}</span><span class="u">{lu}</span></div>
      <button type="button" class="link how" onClick={() => (view.value = view.value === 'worksheet' ? 'plan' : 'worksheet')}>{view.value === 'worksheet' ? 'Back to the plan' : 'How these were worked out'}</button>
    </section>
  );
}

/** A button in the top bar that opens a small panel under it. Closes on Escape or a click elsewhere. */
function Menu({ label, children, wide }: { label: string; children: (close: () => void) => ComponentChildren; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div class="menu" ref={box}>
      <button type="button" class="bar-btn" aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
      {open && <div class={`menu-pop ${wide ? 'wide' : ''}`}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

export function ExamplesMenu() {
  return (
    <Menu label="Examples">
      {(close) => (
        <ul class="styles">
          <li>
            <h3>Little Dry Creek, Westminster CO</h3>
            <p>A real flood project measured from two USGS lidar surveys, 2013 and 2020. As built, not a design.</p>
            <button type="button" class="btn" onClick={() => { close(); pickTool('surfaces'); void loadWestminster(); }}>Open the real job</button>
          </li>
          <li>
            <h3>Practice site</h3>
            <p>Real terrain near Parker, Colorado, with a made-up building pad. Good for trying every step.</p>
            <button type="button" class="btn" onClick={() => { close(); pickTool('surfaces'); void loadSample(); }}>Open the practice site</button>
          </li>
        </ul>
      )}
    </Menu>
  );
}

const STYLES: Array<{ id: ReportStyle; name: string; who: string }> = [
  { id: 'bid', name: 'Bid summary', who: 'For pricing the job. Quantities with their range, adjustments, balance, trucks and cost on the cut and fill map.' },
  { id: 'takeoff', name: 'Takeoff worksheet', who: 'For checking the numbers. Cut and fill in every square and at every depth, so each total can be traced.' },
  { id: 'haul', name: 'Haul plan', who: 'For the field. Which squares feed which, how far, and what leaves or comes in.' },
];

export function ExportMenu({ onPrint }: { onPrint(style: ReportStyle): void }) {
  if (!comparison.value) return null;
  return (
    <Menu label="Export" wide>
      {(close) => (
        <>
          <ul class="styles">
            {STYLES.map((st) => (
              <li key={st.id}>
                <h3>{st.name}</h3>
                <p>{st.who}</p>
                <div class="row">
                  <button type="button" class="btn" onClick={() => { close(); onPrint(st.id); }} aria-label={`${st.name}: print or save as PDF`}>PDF</button>
                  <button type="button" class="btn" onClick={() => exportPng(st.id)} aria-label={`${st.name}: sheet as PNG`}>PNG</button>
                  <button type="button" class="btn" onClick={() => exportStyleCsv(st.id)} aria-label={`${st.name}: data as CSV`}>CSV</button>
                </div>
              </li>
            ))}
          </ul>
          <p class="note">An estimate, not a bid. Volumes depend on the surfaces you loaded, their accuracy and the settings in each step. Have a qualified estimator or engineer check before pricing work.</p>
        </>
      )}
    </Menu>
  );
}
