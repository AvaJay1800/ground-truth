import { useEffect, useState } from 'preact/hooks';
import { loadFile, loadSample, loadWestminster, pickTool, startAutoCompare } from '../actions';
import { formatOf } from '../load';
import { comparison, loading, projectName, sheetImage, surfaces, units, view, type ReportStyle } from '../state';
import { ExamplesMenu, ExportMenu, Rail, Totals } from './Chrome';
import { ContextPanel, SampleFiles } from './Panel';
import { Report } from './Report';
import { Sheet } from './Sheet';
import { Worksheet } from './Worksheet';

export function App() {
  const [reportImage, setReportImage] = useState<string | null>(null);
  const [reportStyle, setReportStyle] = useState<ReportStyle>('bid');

  useEffect(() => startAutoCompare(), []);

  // A file dropped anywhere on the page goes to the first empty slot.
  useEffect(() => {
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => formatOf(f.name));
      if (!files.length || (e.target as HTMLElement | null)?.closest('.drop')) return;
      e.preventDefault();
      const slots = (['existing', 'design'] as const).filter((s) => !surfaces[s].value);
      files.slice(0, slots.length || 1).forEach((f, i) => void loadFile(slots[i] ?? 'design', f));
    };
    window.addEventListener('dragover', over); window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragover', over); window.removeEventListener('drop', drop); };
  }, []);

  const prepareReport = (style: ReportStyle = 'bid') => {
    const cv = sheetImage.current?.(1800, style);
    setReportStyle(style);
    setReportImage(cv ? cv.toDataURL('image/png') : null);
  };
  const print = (style: ReportStyle) => {
    prepareReport(style);
    // Let the report render with its image before the print dialog opens.
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
  };
  // Development only: fill the report without opening the print dialog.
  if (import.meta.env.DEV) (window as unknown as { __prepareReport?: (style?: ReportStyle) => void }).__prepareReport = prepareReport;

  const empty = !surfaces.existing.value && !surfaces.design.value && !comparison.value;
  return (
    <>
      <div class="screen">
        <header class="bar">
          <a class="mark" href={import.meta.env.BASE_URL} title="Ground Truth: the Oso landslide case study"><b>Ground Truth</b> Estimator</a>
          <input class="project" type="text" value={projectName.value} placeholder="Name this estimate" aria-label="Project name" onInput={(e) => (projectName.value = (e.target as HTMLInputElement).value)} />
          <div class="seg" role="group" aria-label="Units">
            <button type="button" aria-pressed={units.value === 'us'} onClick={() => (units.value = 'us')}>ft, yd³</button>
            <button type="button" aria-pressed={units.value === 'metric'} onClick={() => (units.value = 'metric')}>m, m³</button>
          </div>
          {comparison.value && (
            <div class="seg" role="group" aria-label="View">
              <button type="button" aria-pressed={view.value === 'plan'} onClick={() => (view.value = 'plan')}>Plan</button>
              <button type="button" aria-pressed={view.value === 'worksheet'} onClick={() => (view.value = 'worksheet')}>Worksheet</button>
            </div>
          )}
          <span class="private" title="Files are read by this page on your device. Nothing is sent to a server.">Your files stay on this device</span>
          <ExamplesMenu />
          <ExportMenu onPrint={print} />
        </header>
        <main class="work">
          <Rail />
          <div class={`sheet-wrap${empty && !loading.existing.value ? ' is-empty' : ''}`}>
            <Sheet />
            {comparison.value && view.value === 'worksheet' && <Worksheet />}
            {empty && !loading.existing.value && (
              <div class="empty">
                <h1>Cut and fill from your own surfaces</h1>
                <p>Drop an existing-ground file and a design file anywhere on this page. LandXML, GeoTIFF, ASCII grid, DXF and point files all work, in feet or meters.</p>
                <div class="row">
                  <button type="button" class="btn primary" onClick={() => { pickTool('surfaces'); void loadWestminster(); }}>Open a real job: Little Dry Creek</button>
                  <button type="button" class="btn" onClick={() => { pickTool('surfaces'); void loadSample(); }}>Open the practice site</button>
                </div>
                <p class="fine">Little Dry Creek is two real USGS lidar surveys of a flood project in Westminster, Colorado, 2013 and 2020. The practice site is real terrain near Parker with a made-up building pad.</p>
                <SampleFiles which="westminster" />
              </div>
            )}
          </div>
          <ContextPanel />
        </main>
        <Totals />
      </div>
      <Report image={reportImage} style={reportStyle} />
    </>
  );
}
