// One drawing per step, in ink only. Blue and orange stay with the data, and pink with what the user places.
import type { ComponentChildren } from 'preact';
import type { ToolId } from '../state';

const DRAWINGS: Record<ToolId, ComponentChildren> = {
  // Two surfaces, one over the other.
  surfaces: <><path d="M12 4l9 5-9 5-9-5z" /><path d="M3 14l9 5 9-5" /></>,
  // Left: grass on topsoil. Right: the topsoil is gone and a paving section sits in its place. Earth under both.
  topsoil: <><path d="M5.5 11V8.5M8.5 11V7.5M11.5 11V8.5" /><path d="M3 11h18M3 15.5h18M13.5 11v4.5" /><path d="M15 15.5l2-4.5M18.5 15.5l2-4.5" /><path d="M6 19.5h.01M12 19.5h.01M18 19.5h.01" stroke-width="2" /></>,
  // Loose soil over a block of rock.
  soil: <><path d="M3.5 19.5l2-6.5 5.5-3.5 6.5 2 3 5-1 3z" /><path d="M11 9.5l1.5 5.5 5-3.5M12.5 15l-3 4.5" /><path d="M5 6h.01M9.5 4.5h.01M14.5 5.5h.01M18.5 7.5h.01" stroke-width="2.2" /></>,
  // A beam scale: cut on one pan, fill on the other.
  balance: <><path d="M12 4.5V19M8 19.5h8M4.5 7.5h15" /><path d="M4.5 7.5L2 14h5zM19.5 7.5L17 14h5z" /></>,
  // From where the dirt is cut to where it is placed.
  haul: <><circle cx="5" cy="17" r="2" /><path d="M7.5 16.5c6 0 3-9 11-9" /><path d="M15.5 4.5l3.5 3-3.5 3" /></>,
  // A dump truck from the side, loaded.
  trucks: <><path d="M2.5 9.5h11V15H4z" /><path d="M4.5 9.5c1.5-3.5 6-3.5 7.5 0" /><path d="M13.5 11h4l4 3v1h-8" /><circle cx="6.5" cy="17.5" r="2" /><circle cx="17" cy="17.5" r="2" /></>,
  // A price tag. No currency sign, because the app never assumes one.
  price: <><path d="M3 12.5V4h8.5l9.5 9.5-8.5 8.5z" /><circle cx="7.5" cy="8.5" r="1.4" /></>,
  // One sheet, split by the line you slide: before on the dark side, after on the light.
  compare: <><path d="M3.5 6h17v12h-17z" /><path d="M3.5 6H12v12H3.5z" fill="currentColor" /><path d="M12 3v18" /></>,
  // The ground cut along a line and seen from the side.
  section: <><path d="M3 19.5h18" /><path d="M3 19.5V13l5-4 4.5 5 4.5-6 4 3v8.5" /></>,
};

export function StepIcon({ id, size = 24 }: { id: ToolId; size?: number }) {
  return (
    <svg class="ico" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      {DRAWINGS[id]}
    </svg>
  );
}
