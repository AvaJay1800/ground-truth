// The plan sheet: the cut and fill drawing, with pan, zoom, a cell readout and a section line.
import { useEffect, useRef } from 'preact/hooks';
import { effect, signal } from '@preact/signals';
import { formatArea, formatLength, formatVolume, type UnitSystem, lengthNumber } from '../../math/units';
import { currentHaul, stopSweep } from '../actions';
import { photoDate, photoPlacement } from '../aerial';
import type { Comparison } from '../compare';
import { drawHaul, drawTakeoff, type Pen } from '../overlay';
import { classing, renderLayer, renderOverlay, stake, type Classing, type RenderKind } from '../render';
import { UNIT_M } from '../surface';
import {
  aerialShown, calculating, comparison, compareError, gate, photoOverlay, gateMode, hover, layer, movePlan, projectName, section, sectionMode, sectionStart, sheetImage,
  designAdjective, designWord, raiseWords, sampleWords, surfaces, swipe, takeoffData, tolerance_m, units, view as screenView, type Layer, type ReportStyle,
} from '../state';

const FLAG = '#d6156f';
/** Screen pixels per meter at the current zoom, for the scale bar. */
const pxPerMeter = signal(0);
/** Whether the takeoff squares are large enough on screen to carry their numbers. */
const squareNumbers = signal(true);
const STYLE_SHEET: Record<ReportStyle, Layer> = { bid: 'cutfill', takeoff: 'takeoff', haul: 'haul' };

function bitmapFor(c: Comparison, cl: Classing, sheet: RenderKind = layer.value): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = c.grid.width; cv.height = c.grid.height;
  const px = renderLayer(c, cl, sheet);
  const g = cv.getContext('2d')!;
  g.putImageData(new ImageData(px as unknown as Uint8ClampedArray<ArrayBuffer>, c.grid.width, c.grid.height), 0, 0);
  // Under the haul plan the map steps back so the arrows carry the sheet.
  if (sheet === 'haul') { g.fillStyle = 'rgba(251,252,250,0.5)'; g.fillRect(0, 0, cv.width, cv.height); }
  return cv;
}

export function Sheet() {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef({ scale: 1, tx: 0, ty: 0, fitted: '' });
  const bitmap = useRef<HTMLCanvasElement | null>(null);
  /** The design side of the before-and-after view. */
  const after = useRef<HTMLCanvasElement | null>(null);
  /** Cut and fill alone, to lay over the aerial photo. */
  const overlay = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = canvas.current!, box = wrap.current!;
    const ctx = cv.getContext('2d')!;
    let raf = 0;
    let touched = false;   // the user has panned or zoomed, so automatic refits should stop
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const draw = () => {
      raf = 0;
      const dpr = window.devicePixelRatio || 1;
      const w = box.clientWidth, h = box.clientHeight;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const c = comparison.value, bm = bitmap.current, v = view.current;
      if (!c || !bm) return;
      ctx.imageSmoothingEnabled = v.scale < 3;
      ctx.imageSmoothingQuality = 'high';
      const swiping = layer.value === 'swipe' && after.current;
      const photos = swiping ? aerialShown.value : null;
      if (photos) {
        // Aerial photos, placed by their coordinates. The earlier photo goes down first; the later one, and the
        // cut and fill if it is on, go over it right of the line only.
        const p = photoPlacement(photos.site.bounds, photos.site.unit_m, c.grid);
        const put = (img: HTMLImageElement) => ctx.drawImage(img, v.tx + p.col * v.scale, v.ty + p.row * v.scale, p.cols * v.scale, p.rows * v.scale);
        const x = Math.round(swipe.value * w);
        ctx.imageSmoothingEnabled = true;
        put(photos.before);
        ctx.save(); ctx.beginPath(); ctx.rect(x, 0, w - x, h); ctx.clip();
        if (photos.after) put(photos.after);
        if (photoOverlay.value && overlay.current) {
          ctx.imageSmoothingEnabled = v.scale < 3;
          ctx.globalAlpha = 0.6;
          ctx.drawImage(overlay.current, v.tx, v.ty, bm.width * v.scale, bm.height * v.scale);
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      } else {
        ctx.drawImage(bm, v.tx, v.ty, bm.width * v.scale, bm.height * v.scale);
        if (swiping) {
          // Existing ground is already down. The design goes over it, right of the line only.
          const x = Math.round(swipe.value * w);
          ctx.save(); ctx.beginPath(); ctx.rect(x, 0, w - x, h); ctx.clip();
          ctx.drawImage(after.current!, v.tx, v.ty, bm.width * v.scale, bm.height * v.scale);
          ctx.restore();
        }
      }
      pxPerMeter.value = v.scale / c.grid.cell;
      const t = takeoffData.value, plan = movePlan.value;
      const pen: Pen = { g: ctx, x: (col) => v.tx + col * v.scale, y: (row) => v.ty + row * v.scale, k: v.scale, s: 1, system: units.value };
      if (layer.value === 'takeoff' && t) {
        const shown = drawTakeoff(pen, t).numbers;
        if (shown !== squareNumbers.value) squareNumbers.value = shown;
      } else if (layer.value === 'haul' && t && plan) {
        const moving = !still && screenView.value === 'plan' && !document.hidden;
        drawHaul(pen, t, plan, gate.value, moving ? performance.now() / 45 : null);
        // Keep the dashes moving along the arrows.
        if (moving) raf = requestAnimationFrame(draw);
      }
      // Section line, drawn in survey-flag pink so it reads as something you placed.
      const s = section.value, st = sectionStart.value;
      const toScreen = (col: number, row: number): [number, number] => [v.tx + col * v.scale, v.ty + row * v.scale];
      ctx.lineWidth = 2; ctx.strokeStyle = FLAG; ctx.fillStyle = FLAG; ctx.font = '600 13px Barlow, sans-serif';
      const dot = (x: number, y: number, label: string) => {
        ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke();
        ctx.fillStyle = FLAG; ctx.fillText(label, x + 9, y - 7);
      };
      if (s) {
        const [x0, y0] = toScreen(s.c0, s.r0), [x1, y1] = toScreen(s.c1, s.r1);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        dot(x0, y0, 'A'); dot(x1, y1, 'B');
      } else if (st) {
        const [x0, y0] = toScreen(st.c, st.r);
        const hv = hover.value;
        if (hv) { const [x1, y1] = toScreen(hv.c + 0.5, hv.r + 0.5); ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]); }
        dot(x0, y0, 'A');
      }
      if (swiping) {
        // The line and its handle, in survey-flag pink like everything else the user moves.
        const x = Math.round(swipe.value * w), y = h / 2;
        ctx.lineWidth = 2; ctx.strokeStyle = FLAG;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke();
        ctx.fillStyle = FLAG;
        for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + d * 10, y); ctx.lineTo(x + d * 4, y - 5); ctx.lineTo(x + d * 4, y + 5); ctx.closePath(); ctx.fill(); }
        ctx.font = '600 13px Barlow, sans-serif'; ctx.textBaseline = 'middle';
        const tag = (text: string, left: boolean) => {
          const tw = ctx.measureText(text).width + 16, tx = left ? x - 22 - tw : x + 22;
          if (tx < 4 || tx + tw > w - 4) return;
          ctx.fillStyle = FLAG; ctx.fillRect(tx, y - 12, tw, 24);
          ctx.fillStyle = '#fff'; ctx.fillText(text, tx + 8, y + 1);
        };
        if (photos) {
          tag(photoDate(photos.site.before!.date, true), true);
          tag(photos.site.after ? photoDate(photos.site.after.date, true) : 'Same photo, with the design', false);
        } else { tag('Before', true); tag('After', false); }
        ctx.textBaseline = 'alphabetic';
      }
    };
    const request = () => { if (!raf) raf = requestAnimationFrame(draw); };

    const fit = (c: Comparison) => {
      const w = box.clientWidth, h = box.clientHeight;
      const pad = Math.min(w, h) < 520 ? 14 : 36;
      // Room for the tools and readout along the top, and for the legend and title block
      // along the bottom unless the frame is tall enough for the drawing to clear them anyway.
      const tools = box.querySelector<HTMLElement>('.sheet-tools');
      const readout = box.querySelector<HTMLElement>('.readout');
      const underTools = tools ? tools.offsetTop + tools.offsetHeight : 46;
      // On a wide sheet the readout sits under the tools; on a phone it is at the bottom and does not count.
      const top = Math.max(underTools, readout && readout.offsetTop < h / 2 ? readout.offsetTop + readout.offsetHeight : 0) + 12;
      const overlay = Math.max(box.querySelector<HTMLElement>('.legend')?.offsetHeight ?? 236, box.querySelector<HTMLElement>('.titleblock')?.offsetHeight ?? 200) + 22;
      let availH = h - top - pad;
      let scale = Math.min((w - pad * 2) / c.grid.width, availH / c.grid.height);
      if (top + (availH + c.grid.height * scale) / 2 > h - overlay && h - top - overlay > 160) {
        availH = h - top - overlay;
        scale = Math.min((w - pad * 2) / c.grid.width, availH / c.grid.height);
      }
      view.current = { scale, tx: (w - c.grid.width * scale) / 2, ty: top + (availH - c.grid.height * scale) / 2, fitted: `${c.grid.width}x${c.grid.height}x${c.grid.cell}` };
    };

    const stopBitmap = effect(() => {
      const c = comparison.value;
      layer.value; units.value; tolerance_m.value;
      if (!c) { bitmap.current = null; after.current = null; overlay.current = null; request(); return; }
      const cl = classing(c, units.value, tolerance_m.value);
      bitmap.current = bitmapFor(c, cl, layer.value === 'swipe' ? 'before' : layer.value);
      after.current = layer.value === 'swipe' ? bitmapFor(c, cl, 'after') : null;
      if (layer.value === 'swipe' && aerialShown.value) {
        const cv2 = document.createElement('canvas');
        cv2.width = c.grid.width; cv2.height = c.grid.height;
        cv2.getContext('2d')!.putImageData(new ImageData(renderOverlay(c, cl) as unknown as Uint8ClampedArray<ArrayBuffer>, c.grid.width, c.grid.height), 0, 0);
        overlay.current = cv2;
      } else overlay.current = null;
      if (view.current.fitted !== `${c.grid.width}x${c.grid.height}x${c.grid.cell}`) {
        fit(c);
        // The legend and title block render after this runs; fit again once they have a size.
        touched = false;
        requestAnimationFrame(() => { if (!touched && comparison.value === c) { fit(c); request(); } });
      }
      request();
    });
    const stopOverlay = effect(() => { section.value; sectionStart.value; hover.value; layer.value; takeoffData.value; movePlan.value; gate.value; screenView.value; swipe.value; aerialShown.value; photoOverlay.value; request(); });

    const ro = new ResizeObserver(() => { const c = comparison.value; if (c) fit(c); request(); });
    ro.observe(box);

    const cellAt = (e: PointerEvent | WheelEvent | MouseEvent) => {
      const r = cv.getBoundingClientRect(), v = view.current;
      return { col: (e.clientX - r.left - v.tx) / v.scale, row: (e.clientY - r.top - v.ty) / v.scale, x: e.clientX - r.left, y: e.clientY - r.top };
    };
    let drag: { x: number; y: number; tx: number; ty: number; moved: boolean } | null = null;
    /** True while the before-and-after line is being dragged. */
    let sliding = false;
    const nearLine = (e: PointerEvent) => layer.value === 'swipe' && sectionMode.value === 'off' && Math.abs(e.clientX - cv.getBoundingClientRect().left - swipe.value * box.clientWidth) < 18;
    const slideTo = (e: PointerEvent) => { swipe.value = Math.min(1, Math.max(0, (e.clientX - cv.getBoundingClientRect().left) / box.clientWidth)); };
    const down = (e: PointerEvent) => {
      if (!comparison.value) return;
      cv.setPointerCapture(e.pointerId);
      if (nearLine(e)) { sliding = true; stopSweep(); return; }
      drag = { x: e.clientX, y: e.clientY, tx: view.current.tx, ty: view.current.ty, moved: false };
    };
    const move = (e: PointerEvent) => {
      const c = comparison.value;
      if (!c) return;
      if (sliding) { slideTo(e); return; }
      cv.style.cursor = nearLine(e) ? 'ew-resize' : '';
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
        if (drag.moved) { touched = true; view.current.tx = drag.tx + dx; view.current.ty = drag.ty + dy; request(); }
      }
      const p = cellAt(e);
      const col = Math.floor(p.col), row = Math.floor(p.row);
      hover.value = col >= 0 && row >= 0 && col < c.grid.width && row < c.grid.height ? { c: col, r: row } : null;
    };
    const up = (e: PointerEvent) => {
      if (sliding) { sliding = false; return; }
      const wasDrag = drag?.moved;
      drag = null;
      const c = comparison.value;
      if (!c || wasDrag) return;
      if (gateMode.value) { const at = cellAt(e); gate.value = { c: at.col, r: at.row }; gateMode.value = false; return; }
      if (sectionMode.value === 'off') return;
      const p = cellAt(e);
      if (sectionMode.value === 'first') { sectionStart.value = { c: p.col, r: p.row }; section.value = null; sectionMode.value = 'second'; }
      else if (sectionStart.value) {
        section.value = { c0: sectionStart.value.c, r0: sectionStart.value.r, c1: p.col, r1: p.row };
        sectionStart.value = null; sectionMode.value = 'off';
      }
    };
    const leave = () => { hover.value = null; };
    const wheel = (e: WheelEvent) => {
      if (!comparison.value) return;
      e.preventDefault();
      const p = cellAt(e), v = view.current;
      const k = Math.exp(-e.deltaY * 0.0015);
      const scale = Math.min(60, Math.max(0.02, v.scale * k));
      v.tx = p.x - p.col * scale; v.ty = p.y - p.row * scale; v.scale = scale;
      touched = true;
      request();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (sectionMode.value !== 'off') { sectionMode.value = 'off'; sectionStart.value = null; }
      gateMode.value = false;
    };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up);
    cv.addEventListener('pointerleave', leave); cv.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', key);

    // The same drawing, composed as a sheet with a border and title block, for the PNG and the report.
    sheetImage.current = (width: number, style: ReportStyle = 'bid') => {
      const c = comparison.value;
      return c ? composeSheet(c, STYLE_SHEET[style], width) : null;
    };
    (wrap.current as unknown as { zoomBy?: (k: number) => void; fit?: () => void }).zoomBy = (k: number) => {
      const v = view.current, w = box.clientWidth / 2, h = box.clientHeight / 2;
      const col = (w - v.tx) / v.scale, row = (h - v.ty) / v.scale;
      v.scale = Math.min(60, Math.max(0.02, v.scale * k)); v.tx = w - col * v.scale; v.ty = h - row * v.scale; request();
    };
    (wrap.current as unknown as { fit?: () => void }).fit = () => { const c = comparison.value; if (c) { fit(c); request(); } };

    return () => {
      stopBitmap(); stopOverlay(); ro.disconnect(); window.removeEventListener('keydown', key);
      cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up);
      cv.removeEventListener('pointerleave', leave); cv.removeEventListener('wheel', wheel);
      sheetImage.current = null;
    };
  }, []);

  const c = comparison.value;
  const zoom = (k: number) => (wrap.current as unknown as { zoomBy?: (k: number) => void }).zoomBy?.(k);
  const refit = () => (wrap.current as unknown as { fit?: () => void }).fit?.();
  return (
    <section class={`sheet ${sectionMode.value !== 'off' || gateMode.value ? 'placing' : ''}`} aria-label="Plan sheet">
      <div class="sheet-frame" ref={wrap}>
        <canvas ref={canvas} aria-label={!c ? 'Empty plan sheet' : layer.value === 'haul' ? 'Haul plan: arrows from cut to fill over the cut and fill map' : layer.value === 'takeoff' ? 'Takeoff grid over the cut and fill map' : layer.value === 'swipe' ? (aerialShown.value ? 'Before and after from the air: the earlier aerial photo left of the line, the later one right of it' : 'Before and after: existing ground left of the line, the design right of it') : 'Cut and fill map'} />
        {c && <Readout c={c} />}
        {c && <Legend c={c} />}
        {c && <TitleBlock c={c} />}
        {c && (
          <div class="sheet-tools" role="toolbar" aria-label="Map view">
            <div class="seg" role="group" aria-label="Layer">
              <button type="button" aria-pressed={layer.value === 'cutfill'} onClick={() => (layer.value = 'cutfill')}>Cut and fill</button>
              <button type="button" aria-pressed={layer.value === 'takeoff'} onClick={() => (layer.value = 'takeoff')}>Takeoff grid</button>
              <button type="button" aria-pressed={layer.value === 'haul'} onClick={() => (layer.value = 'haul')}>Haul plan</button>
              <button type="button" aria-pressed={layer.value === 'existing'} onClick={() => (layer.value = 'existing')}>Existing</button>
              <button type="button" aria-pressed={layer.value === 'design'} onClick={() => (layer.value = 'design')}>{designWord.value}</button>
              <button type="button" aria-pressed={layer.value === 'swipe'} onClick={() => (layer.value = 'swipe')}>Before / after</button>
            </div>
            <button type="button" class="btn icon" onClick={() => zoom(1.4)} aria-label="Zoom in">+</button>
            <button type="button" class="btn icon" onClick={() => zoom(1 / 1.4)} aria-label="Zoom out">−</button>
            <button type="button" class="btn" onClick={refit}>Fit</button>
          </div>
        )}
        {sectionMode.value !== 'off' && <div class="placing-hint" role="status">{sectionMode.value === 'first' ? 'Click where the section starts' : 'Click where the section ends'}. Esc cancels.</div>}
        {gateMode.value && <div class="placing-hint" role="status">Click where trucks enter and leave the site. Esc cancels.</div>}
        {calculating.value && <div class="working" role="status">Calculating</div>}
        {!c && !calculating.value && compareError.value && <div class="sheet-message" role="alert"><h2>The surfaces could not be compared</h2><p>{compareError.value}</p></div>}
      </div>
    </section>
  );
}

function Readout({ c }: { c: Comparison }) {
  const h = hover.value;
  const e = surfaces.existing.value;
  if (!h || !e) return <div class="readout muted">Point at the drawing for elevations. Scroll to zoom, drag to pan.</div>;
  const u = units.value;
  const i = h.r * c.grid.width + h.c;
  const k = UNIT_M[e.hUnit];
  const east = (c.grid.originX + (h.c + 0.5) * c.grid.cell) / k, north = (c.grid.originY - (h.r + 0.5) * c.grid.cell) / k;
  const el = (m: number) => (m === m ? `${formatLength(m, u, u === 'us' ? 1 : 2).value} ${u === 'us' ? 'ft' : 'm'}` : 'none');
  const cl = classing(c, u, tolerance_m.value);
  const t = layer.value === 'takeoff' || layer.value === 'haul' ? takeoffData.value : null;
  const sq = t && h.c >= t.c0 && h.r >= t.r0 ? t.squares[Math.floor((h.r - t.r0) / t.per) * t.cols + Math.floor((h.c - t.c0) / t.per)] : null;
  const vu = formatVolume(1, u).unit;
  return (
    <div class="readout" role="status">
      {sq && sq.cells > 0 && Math.floor((h.c - t!.c0) / t!.per) < t!.cols && <span>Square <b>{sq.label}</b>: cut <b>{formatVolume(sq.cut_m3, u).value}</b>, fill <b>{formatVolume(sq.fill_m3, u).value}</b> {vu}</span>}
      <span>N {north.toLocaleString('en-US', { maximumFractionDigits: 1 })}</span>
      <span>E {east.toLocaleString('en-US', { maximumFractionDigits: 1 })}</span>
      <span>Existing <b>{el(c.existing[i])}</b></span>
      <span>{designWord.value} <b>{el(c.design[i])}</b></span>
      <span class="stake">{stake(c.diff[i], u, cl.grade_m) || `Outside the ${designAdjective.value} surface`}</span>
    </div>
  );
}

function Legend({ c }: { c: Comparison }) {
  const cl = classing(c, units.value, tolerance_m.value);
  const t = takeoffData.value, plan = movePlan.value, u = units.value;
  const side = t ? `${lengthNumber(t.size_m, u, 1)} ${u === 'us' ? 'ft' : 'm'}` : '';
  if (layer.value === 'takeoff') {
    return (
      <div class="legend" aria-label="Legend">
        <p class="lead">Takeoff grid</p>
        <p>Squares are {side} on a side. C is cut and F is fill in each square, bank {formatVolume(1, u).unit}. They add up to the totals.</p>
        {!squareNumbers.value && <p class="nudge">Zoom in to read the numbers, or see them all in the worksheet.</p>}
      </div>
    );
  }
  if (layer.value === 'haul') {
    return (
      <div class="legend" aria-label="Legend">
        <p class="lead">Haul plan</p>
        <ul class="keys">
          <li><span class="ln" aria-hidden="true" />Cut moved to fill on site. Thicker moves more.</li>
          <li><span class={gate.value ? 'ln dash' : 'bx'} aria-hidden="true" />{gate.value ? 'To or from the gate.' : 'Out or In: leaves or enters the site.'}</li>
        </ul>
        <p>The plan with the least total haul between {side} squares, measured in straight lines. {plan && plan.site_bank_m3 > 0 ? 'Labels are bank volumes.' : 'Nothing needs to move between squares.'}</p>
      </div>
    );
  }
  const photos = layer.value === 'swipe' ? aerialShown.value : null;
  if (photos) {
    const b = photos.site.before!, a = photos.site.after;
    return (
      <div class="legend" aria-label="Legend">
        <p class="lead">Before and after, from the air</p>
        <p>Left of the line: aerial photo, {photoDate(b.date)}. Right of it: {a ? `aerial photo, ${photoDate(a.date)}` : 'the same photo'}{photoOverlay.value ? `, with ${a ? 'the' : 'the made-up design’s'} cut and fill drawn over it` : ''}.</p>
        {photoOverlay.value && (
          <ul class="keys">
            <li><span class="sw" style={{ background: '#3a84c4' }} aria-hidden="true" />Cut. Darker is deeper.</li>
            <li><span class="sw" style={{ background: '#e6831c' }} aria-hidden="true" />Fill. Darker is deeper.</li>
          </ul>
        )}
        <p>Photos: USDA NAIP.</p>
      </div>
    );
  }
  if (layer.value === 'swipe') {
    return (
      <div class="legend" aria-label="Legend">
        <p class="lead">Before and after</p>
        <p>Left of the line: existing ground. Right of it: the {designAdjective.value} surface. Drag the line across. Both are shaded from the northwest with {cl.contourLabel}.</p>
      </div>
    );
  }
  if (layer.value !== 'cutfill') {
    return <div class="legend"><p>{layer.value === 'existing' ? 'Existing ground' : `${designWord.value} surface over existing ground`}, shaded from the northwest. {cl.contourLabel}.</p></div>;
  }
  return (
    <div class="legend" aria-label="Legend">
      <ol>{cl.classes.map((k) => <li key={k.label}><span class="sw" style={{ background: k.color }} aria-hidden="true" />{k.label}</li>)}</ol>
      <p>{cl.contourLabel}, {designWord.value.toLowerCase()} inside the graded area.</p>
    </div>
  );
}

function barLength(pxPerM: number, system: UnitSystem, targetPx = 110): { px: number; label: string } {
  const unit_m = system === 'us' ? 0.3048006096 : 1;
  const target = targetPx / pxPerM / unit_m;
  const p = Math.pow(10, Math.floor(Math.log10(target)));
  const n = [1, 2, 5, 10].map((m) => m * p).filter((v) => v <= target).pop() ?? p;
  return { px: n * unit_m * pxPerM, label: `${n.toLocaleString('en-US')} ${system === 'us' ? 'ft' : 'm'}` };
}

function TitleBlock({ c }: { c: Comparison }) {
  const u = units.value, e = surfaces.existing.value, d = surfaces.design.value;
  const bar = pxPerMeter.value > 0 ? barLength(pxPerMeter.value, u) : null;
  const cell = formatLength(c.grid.cell, u, 2);
  return (
    <div class="titleblock" aria-label="Title block">
      <div class="tb-name">{projectName.value || 'Untitled estimate'}</div>
      <dl>
        <div><dt>Existing</dt><dd>{e?.fileName}</dd></div>
        <div><dt>{designWord.value}</dt><dd>{d?.fileName}</dd></div>
        <div><dt>Grid</dt><dd>{Number(cell.value)} {cell.unit} cells</dd></div>
        <div><dt>Date</dt><dd>{new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}</dd></div>
      </dl>
      <div class="tb-foot">
        {bar && <div class="scalebar" style={{ width: `${bar.px}px` }}><span>{bar.label}</span></div>}
        <svg class="north" viewBox="0 0 24 30" width="22" height="28" aria-label="North is up"><path d="M12 2l6 18-6-4-6 4z" fill="currentColor" /><text x="12" y="29" text-anchor="middle" font-size="8" font-weight="600" fill="currentColor">N</text></svg>
      </div>
      {sampleWords.value && <p class="tb-note">{sampleWords.value.short}</p>}
      {raiseWords.value && <p class="tb-note">What-if: design {raiseWords.value} from the file.</p>}
    </div>
  );
}

/** Draw a sheet for export: border, drawing, legend, and a title strip with the numbers that sheet is about. */
function composeSheet(c: Comparison, sheet: Layer, width: number): HTMLCanvasElement {
  const u = units.value, cl = classing(c, u, tolerance_m.value);
  const e = surfaces.existing.value, d = surfaces.design.value, r = c.result;
  const t = takeoffData.value, plan = movePlan.value;
  const bm = bitmapFor(c, cl, sheet);
  const W = width, H = Math.round(width * 0.66), s = W / 2400;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  const ink = '#17212b', graphite = '#56626d', m = 44 * s, strip = 250 * s;
  const overMap = sheet === 'cutfill' || sheet === 'takeoff' || sheet === 'haul';
  g.fillStyle = '#fbfcfa'; g.fillRect(0, 0, W, H);
  // Drawing area
  const ax = m, ay = m, aw = W - 2 * m, ah = H - 2 * m - strip;
  const k = Math.min((aw - 80 * s) / bm.width, (ah - 80 * s) / bm.height);
  const dx = ax + (aw - bm.width * k) / 2, dy = ay + (ah - bm.height * k) / 2;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(bm, dx, dy, bm.width * k, bm.height * k);
  const pen: Pen = { g, x: (col) => dx + col * k, y: (row) => dy + row * k, k, s: 2 * s, system: u };
  if (sheet === 'takeoff' && t) drawTakeoff(pen, t);
  if (sheet === 'haul' && t && plan) drawHaul(pen, t, plan, gate.value, null);
  const sec = sheet === 'haul' ? null : section.value;
  if (sec) {
    g.strokeStyle = FLAG; g.lineWidth = 4 * s; g.beginPath(); g.moveTo(dx + sec.c0 * k, dy + sec.r0 * k); g.lineTo(dx + sec.c1 * k, dy + sec.r1 * k); g.stroke();
    g.font = `600 ${32 * s}px Barlow, sans-serif`;
    for (const [col, row, name] of [[sec.c0, sec.r0, 'A'], [sec.c1, sec.r1, 'B']] as Array<[number, number, string]>) {
      const px = dx + col * k, py = dy + row * k;
      g.beginPath(); g.arc(px, py, 9 * s, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.stroke();
      // A white halo keeps the letter readable over any class color.
      g.lineWidth = 7 * s; g.strokeStyle = '#fff'; g.strokeText(name, px + 16 * s, py - 14 * s);
      g.fillStyle = FLAG; g.fillText(name, px + 16 * s, py - 14 * s);
      g.strokeStyle = FLAG; g.lineWidth = 4 * s;
    }
  }
  // Legend, upper left
  g.textAlign = 'left';
  if (overMap) {
    g.font = `500 ${24 * s}px Barlow, sans-serif`; g.textBaseline = 'middle';
    cl.classes.forEach((kls, i) => {
      const y = ay + 34 * s + i * 34 * s;
      g.globalAlpha = sheet === 'haul' ? 0.6 : 1;
      g.fillStyle = kls.color; g.fillRect(ax + 24 * s, y - 11 * s, 40 * s, 22 * s);
      g.globalAlpha = 1;
      g.strokeStyle = 'rgba(23,33,43,.25)'; g.lineWidth = 1; g.strokeRect(ax + 24 * s, y - 11 * s, 40 * s, 22 * s);
      g.fillStyle = ink; g.fillText(kls.label, ax + 78 * s, y);
    });
    if (sheet === 'haul') {
      // Two line samples under the classes: a move on site, and one that crosses the site boundary.
      const y0 = ay + 34 * s + cl.classes.length * 34 * s + 12 * s;
      const sample = (y: number, dash: boolean, text: string) => {
        g.strokeStyle = dash ? graphite : ink; g.lineWidth = 5 * s; g.setLineDash(dash ? [11 * s, 8 * s] : []);
        g.beginPath(); g.moveTo(ax + 24 * s, y); g.lineTo(ax + 64 * s, y); g.stroke(); g.setLineDash([]);
        g.fillStyle = ink; g.fillText(text, ax + 78 * s, y);
      };
      sample(y0, false, 'Cut moved to fill on site');
      if (gate.value) sample(y0 + 34 * s, true, 'To or from the gate');
      else {
        // No gate: the map marks these with boxes, so the key is a box.
        const y = y0 + 34 * s;
        g.fillStyle = '#fbfcfa'; g.strokeStyle = ink; g.lineWidth = 2.6 * s;
        g.fillRect(ax + 24 * s, y - 10 * s, 40 * s, 20 * s); g.strokeRect(ax + 24 * s, y - 10 * s, 40 * s, 20 * s);
        g.fillStyle = ink; g.fillText('Leaves or enters the site', ax + 78 * s, y);
      }
    }
  }
  // Scale bar and north arrow, lower right of the drawing
  const bar = barLength(k / c.grid.cell, u, 300 * s);
  const bx = ax + aw - bar.px - 90 * s, by = ay + ah - 30 * s;
  g.strokeStyle = ink; g.lineWidth = 3 * s; g.beginPath(); g.moveTo(bx, by - 10 * s); g.lineTo(bx, by); g.lineTo(bx + bar.px, by); g.lineTo(bx + bar.px, by - 10 * s); g.stroke();
  g.fillStyle = ink; g.font = `500 ${22 * s}px Barlow, sans-serif`; g.textBaseline = 'alphabetic'; g.textAlign = 'center'; g.fillText(bar.label, bx + bar.px / 2, by - 14 * s);
  const nx = ax + aw - 44 * s, ny = by - 52 * s;
  g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx + 14 * s, ny + 42 * s); g.lineTo(nx, ny + 32 * s); g.lineTo(nx - 14 * s, ny + 42 * s); g.closePath(); g.fill();
  g.font = `600 ${20 * s}px Barlow, sans-serif`; g.fillText('N', nx, ny + 64 * s); g.textAlign = 'left';
  // Border and title strip
  g.strokeStyle = ink; g.lineWidth = 3 * s; g.strokeRect(m, m, W - 2 * m, H - 2 * m);
  const ty = H - m - strip;
  g.fillStyle = '#fbfcfa'; g.fillRect(m, ty, W - 2 * m, strip);
  g.strokeRect(m, m, W - 2 * m, H - 2 * m);
  g.beginPath(); g.moveTo(m, ty); g.lineTo(W - m, ty); g.stroke();
  const cols = [m, m + (W - 2 * m) * 0.36, m + (W - 2 * m) * 0.74, W - m];
  g.lineWidth = 1.5 * s; [1, 2].forEach((i) => { g.beginPath(); g.moveTo(cols[i], ty); g.lineTo(cols[i], H - m); g.stroke(); });
  const label = (text: string, x: number, y: number) => { g.fillStyle = graphite; g.font = `500 ${20 * s}px Barlow, sans-serif`; g.fillText(text, x, y); };
  const fitText = (text: string, x: number, y: number, max: number, font: string) => { g.font = font; let out = text; while (out.length > 4 && g.measureText(out).width > max) out = `${out.slice(0, -2).trimEnd()}…`; g.fillText(out, x, y); };
  // Left: project
  // A what-if shift goes on the top line, where it cannot crowd out the note that says what is real.
  label(`${sheet === 'takeoff' ? 'Earthwork takeoff' : sheet === 'haul' ? 'Earthwork haul plan' : 'Earthwork estimate'}${raiseWords.value ? `. What-if: design ${raiseWords.value} from the file` : ''}`, cols[0] + 28 * s, ty + 46 * s);
  g.fillStyle = ink; fitText(projectName.value || 'Untitled estimate', cols[0] + 28 * s, ty + 112 * s, cols[1] - cols[0] - 56 * s, `600 ${58 * s}px "Barlow Condensed", Barlow, sans-serif`);
  g.fillStyle = graphite; fitText(`${formatArea(r.area_m2, u).value} ${formatArea(r.area_m2, u).unit} graded${sampleWords.value ? `. ${sampleWords.value.short}` : ''}`, cols[0] + 28 * s, ty + 162 * s, cols[1] - cols[0] - 56 * s, `500 ${20 * s}px Barlow, sans-serif`);
  label('Ground Truth Estimator', cols[0] + 28 * s, ty + 214 * s);
  // Middle: the three numbers this sheet is about
  const q = (name: string, value: string, unit: string, color: string, x: number) => {
    g.fillStyle = color; g.fillRect(x, ty + 34 * s, 16 * s, 16 * s);
    label(name, x + 26 * s, ty + 50 * s);
    g.fillStyle = ink; g.font = `600 ${64 * s}px "Barlow Condensed", Barlow, sans-serif`; g.fillText(value, x, ty + 124 * s);
    label(unit, x, ty + 160 * s);
  };
  const qw = (cols[2] - cols[1]) / 3, qx = cols[1] + 28 * s;
  const vf = (m3: number) => formatVolume(Math.abs(m3), u);
  const len = (meters: number) => `${lengthNumber(meters, u, 0)}`;
  const lu = u === 'us' ? 'ft' : 'm';
  const side = t ? `${len(t.size_m)} ${lu}` : '';
  if (sheet === 'haul' && plan) {
    q('Moved on site', vf(plan.reuse_bank_m3).value, `${vf(1).unit} bank`, ink, qx);
    if (plan.in_bank_m3 > 0) q('Bring in', vf(plan.in_bank_m3).value, `${vf(1).unit} bank`, graphite, qx + qw);
    else q('Haul away', vf(plan.out_bank_m3).value, `${vf(1).unit} bank`, graphite, qx + qw);
    q('Average haul', len(plan.avgHaul_m), `${lu} on site`, ink, qx + 2 * qw);
    const h = currentHaul();
    label(`Least total haul between ${side} squares, straight lines. Longest move ${len(plan.maxHaul_m)} ${lu}.${h ? ` Shrink ${h.soil.shrink.toFixed(2)}.` : ''}`, qx, ty + 214 * s);
  } else {
    q('Cut', vf(r.cut_m3).value, vf(1).unit, '#3a84c4', qx);
    q('Fill', vf(r.fill_m3).value, vf(1).unit, '#e6831c', qx + qw);
    q(r.net_m3 < 0 ? 'Net, surplus' : 'Net, shortfall', vf(r.net_m3).value, vf(1).unit, graphite, qx + 2 * qw);
    label(sheet === 'takeoff' ? `Squares are ${side}. C is cut and F is fill in each, bank ${vf(1).unit}.` : `Bank volumes. Deepest cut ${stake(-r.max_cut_m, u)}, deepest fill ${stake(r.max_fill_m, u)}.`, qx, ty + 214 * s);
  }
  // Right: sources
  const rx = cols[2] + 28 * s, rw = cols[3] - cols[2] - 56 * s;
  const row = (kx: string, v: string, y: number) => { label(kx, rx, y); g.fillStyle = ink; fitText(v, rx + 110 * s, y, rw - 110 * s, `500 ${22 * s}px Barlow, sans-serif`); };
  row('Existing', e?.fileName ?? '', ty + 50 * s);
  row(designWord.value, d?.fileName ?? '', ty + 92 * s);
  row('Grid', `${lengthNumber(c.grid.cell, u, 2)} ${lu} cells, ${cl.contourLabel}`, ty + 134 * s);
  row('Date', new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }), ty + 176 * s);
  label('Estimate only. Verify before bidding.', rx, ty + 218 * s);
  return cv;
}
