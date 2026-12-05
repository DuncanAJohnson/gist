import {
  describeOffCanvas,
  type OffCanvasObject,
} from '../../lib/offCanvas';

interface OffCanvasNoticeProps {
  offCanvas: readonly OffCanvasObject[];
  /** Display abbreviation for the config unit ("m", "cm", …). */
  unitLabel: string;
  /** Scene extent in config units, for the "the scene is N × M" line. */
  sceneWidth: number;
  sceneHeight: number;
}

/** Display rounding, matching `offCanvas.ts`. */
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Beyond this many, list the first few and count the rest. */
const MAX_LISTED = 3;

/**
 * Teacher-facing notice for objects that are entirely outside the view
 * (2026-12-04, Bill's ask: "so teachers and me/Ethan/Duncan see that an LLM
 * generated objects off canvas").
 *
 * WHY THIS IS NOT THE ⚠ DIAGNOSTICS BADGE. The bus badge is hard-gated on
 * `DEV` (`AdvancedDebugPanel`: `showDiagnostics = DEV && …`), so in production
 * it does not exist at all — nobody driving gist-bill-dev has ever seen a seam
 * diagnostic. Un-gating it would have shipped dev-voiced text
 * ("checkOffCanvas: …") to teachers and exposed every other producer at the
 * same time, which is the bus-graduation decision deliberately deferred on
 * 2026-12-03. So this is a purpose-built surface in a teacher register, and the
 * bus keeps its dev voice and its DEV gate unchanged.
 *
 * It is the EXPLANATORY half of a pair: the on-canvas edge markers
 * (`synthesizeOffCanvasMarkerRenderables`) show WHERE the missing objects went,
 * and this says WHICH they are and what to change. Both read the same
 * `findOffCanvasObjects` result, so they cannot contradict each other.
 *
 * Names the fix because the zoom slider cannot reveal these: `ScaleSlider`
 * floors at the declared scale ("zooming out never shrinks the play area"), so
 * an off-canvas object is unreachable through the UI and the only remedies are
 * moving it or lowering `environment.pixelsPerUnit`.
 *
 * Renders nothing when the list is empty, so a corrected scene drops the
 * notice on the next re-expansion with no further wiring.
 */
function OffCanvasNotice({
  offCanvas,
  unitLabel,
  sceneWidth,
  sceneHeight,
}: OffCanvasNoticeProps) {
  if (offCanvas.length === 0) return null;

  const n = offCanvas.length;
  const listed = offCanvas.slice(0, MAX_LISTED);
  const hidden = n - listed.length;

  return (
    // pointer-events-none: this overlays the top of the canvas, which owns
    // click handling for position-picking — the notice must never swallow it.
    <div
      className="col-start-2 row-start-1 self-start justify-self-stretch z-10 m-2 md:m-3 pointer-events-none"
      role="status"
    >
      <div className="rounded-md border border-amber-300 bg-amber-50/95 px-3 py-2 shadow-sm">
        <p className="text-[13px] font-semibold text-amber-950 leading-snug">
          ⚠ {n === 1 ? '1 object is' : `${n} objects are`} outside the view —
          you cannot see {n === 1 ? 'it' : 'them'} at all.
        </p>
        <ul className="mt-1 space-y-0.5">
          {listed.map((o) => (
            <li key={o.id} className="text-[12px] text-amber-900 leading-snug">
              {describeOffCanvas(o, unitLabel)}
            </li>
          ))}
          {hidden > 0 && (
            <li className="text-[12px] text-amber-800 italic leading-snug">
              …and {hidden} more
            </li>
          )}
        </ul>
        <p className="mt-1 text-[11px] text-amber-800 leading-snug">
          The scene is {r2(sceneWidth)} × {r2(sceneHeight)} {unitLabel}. Move{' '}
          {n === 1 ? 'it' : 'them'} inside the scene, or lower{' '}
          <code className="font-mono">environment.pixelsPerUnit</code> so the
          scene covers more ground.
        </p>
      </div>
    </div>
  );
}

export default OffCanvasNotice;
