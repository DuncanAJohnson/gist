import { useEffect, useState } from 'react';
import { describeOffCanvas, type OffCanvasObject } from '../../lib/offCanvas';
import {
  describeIgnoredContainerY,
  describeMisplacedContainerMode,
  type IgnoredContainerY,
  type MisplacedContainerMode,
} from '../../lib/containerExpansion';
import { describeGravity, describeSeating, type SeatingFact } from '../../lib/simInfo';
import { useLanguage } from '../../contexts/LanguageContext';

interface SimInfoBoxProps {
  /** `environment.gravity` as authored, in the sim's own unit per s². */
  gravity: number;
  /** Display abbreviation for the config unit ("m", "cm", …). */
  unitLabel: string;
  seating: readonly SeatingFact[];
  offCanvas: readonly OffCanvasObject[];
  ignoredContainerY: readonly IgnoredContainerY[];
  misplacedContainerMode: readonly MisplacedContainerMode[];
  /** Scene extent in config units, for the "the scene is N × M" line. */
  sceneWidth: number;
  sceneHeight: number;
}

/** Display rounding, matching `offCanvas.ts`. */
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Beyond this many, list the first few and count the rest. */
const MAX_LISTED = 3;

/**
 * THE INFORMATION BOX ON THE CANVAS (2026-12-12, Bill's direction; first-draft
 * wording and layout, to be refined). One amber box at the top of every
 * simulation, closable with ×, holding what a teacher should know about the
 * scene's start: gravity, who is seated on what, and any notice.
 *
 * It replaces two separate strips, `OffCanvasNotice` (2026-12-04) and
 * `ContainerSeatedNotice` (2026-12-12), and keeps their reason for existing:
 * the ⚠ diagnostics badge is DEV-only, so nothing on the bus reaches a user.
 * This box is the teacher-register surface; the bus keeps its dev voice and
 * its DEV gate. Each line here comes from the same helper as its bus report
 * (`describeOffCanvas`, `describeIgnoredContainerY`), so the two cannot drift.
 *
 * Two kinds of line. FACTS (the beta line, gravity, seating) are always
 * there and use ⓘ.
 * NOTICES (an object out of view, a container whose height is ignored, a
 * container `mode` written in the wrong place) mean
 * the picture is probably not what was asked for and use ⚠; with any notice
 * present the box's own icon is ⚠ too.
 *
 * Closing leaves a small button in the same corner to reopen it. The box
 * reopens by itself when a NEW notice appears, so a closed box cannot hide a
 * problem introduced by a later edit. Closed state lasts until the page is
 * reloaded.
 *
 * The off-canvas remedy text is kept from `OffCanvasNotice`: the zoom slider
 * cannot reveal these objects (it floors at the declared scale), so the only
 * fixes are moving them or lowering `environment.pixelsPerUnit`.
 */
function SimInfoBox({
  gravity,
  unitLabel,
  seating,
  offCanvas,
  ignoredContainerY,
  misplacedContainerMode,
  sceneWidth,
  sceneHeight,
}: SimInfoBoxProps) {
  const [open, setOpen] = useState(true);
  const { t } = useLanguage();

  const noticeKey = [
    ...offCanvas.map((o) => `off:${o.id}`),
    ...ignoredContainerY.map((o) => `cy:${o.id}`),
    ...misplacedContainerMode.map((o) => `cm:${o.id}`),
  ].join('|');
  const hasNotice = noticeKey !== '';
  useEffect(() => {
    if (noticeKey) setOpen(true);
  }, [noticeKey]);

  const icon = hasNotice ? '⚠' : 'ⓘ';

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="pointer-events-auto self-start rounded-md border border-amber-300 bg-amber-50/95 px-2 py-1 text-[13px] font-semibold text-amber-950 shadow-sm hover:bg-amber-100"
        title="Show information about this simulation"
        aria-label="Show information about this simulation"
        data-testid="sim-info-open"
      >
        {icon}
      </button>
    );
  }

  const listedOff = offCanvas.slice(0, MAX_LISTED);
  const hiddenOff = offCanvas.length - listedOff.length;
  const listedSeats = seating.slice(0, MAX_LISTED);
  const hiddenSeats = seating.length - listedSeats.length;
  const nOff = offCanvas.length;

  return (
    <div
      className="rounded-md border border-amber-300 bg-amber-50/95 px-3 py-2 shadow-sm"
      role="status"
      data-testid="sim-info-box"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-semibold text-amber-950 leading-snug">
          {icon} About this simulation
        </p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="pointer-events-auto -mt-0.5 rounded !bg-transparent !px-1.5 !py-0.5 !text-[16px] leading-none !text-amber-900 hover:!bg-amber-200 !shadow-none !border-0"
          title="Close"
          aria-label="Close information box"
          data-testid="sim-info-close"
        >
          ×
        </button>
      </div>

      <ul className="mt-1 space-y-0.5 text-[12px] text-amber-900 leading-snug">
        {/* The beta line is a FACT: it must never join `noticeKey` or turn
            the box's icon to ⚠. The only translated line in the box so far. */}
        <li data-testid="sim-info-beta">
          ⓘ {t('beta.boxLine')}{' '}
          <a
            href="/docs/facing#beta"
            target="_blank"
            rel="noopener noreferrer"
            className="underline pointer-events-auto"
            data-testid="sim-info-beta-link"
          >
            {t('beta.boxLink')}
          </a>
        </li>
        <li>ⓘ {describeGravity(gravity, unitLabel)}</li>
        {listedSeats.map((s) => (
          <li key={`seat:${s.id}`}>ⓘ {describeSeating(s)}</li>
        ))}
        {hiddenSeats > 0 && <li className="italic">…and {hiddenSeats} more seated</li>}
        {seating.length > 0 && (
          <li className="text-[11px] text-amber-800">
            <a
              href="/docs/facing#seating"
              target="_blank"
              rel="noopener noreferrer"
              className="underline pointer-events-auto"
            >
              More about seating
            </a>
          </li>
        )}
      </ul>

      {nOff > 0 && (
        <div className="mt-2" data-testid="sim-info-off-canvas">
          <p className="text-[12px] font-semibold text-amber-950 leading-snug">
            ⚠ {nOff === 1 ? '1 object is' : `${nOff} objects are`} outside the view —
            you cannot see {nOff === 1 ? 'it' : 'them'} at all.
          </p>
          <ul className="mt-0.5 space-y-0.5 text-[12px] text-amber-900 leading-snug">
            {listedOff.map((o) => (
              <li key={o.id}>{describeOffCanvas(o, unitLabel)}</li>
            ))}
            {hiddenOff > 0 && <li className="italic">…and {hiddenOff} more</li>}
          </ul>
          <p className="mt-0.5 text-[11px] text-amber-800 leading-snug">
            The scene is {r2(sceneWidth)} × {r2(sceneHeight)} {unitLabel}. Move{' '}
            {nOff === 1 ? 'it' : 'them'} inside the scene, or lower{' '}
            <code className="font-mono">environment.pixelsPerUnit</code> so the
            scene covers more ground.
          </p>
        </div>
      )}

      {misplacedContainerMode.length > 0 && (
        <div className="mt-2" data-testid="container-mode-notice">
          {misplacedContainerMode.map((o) => (
            <p key={o.id} className="text-[12px] font-semibold text-amber-950 leading-snug">
              ⚠ {describeMisplacedContainerMode(o)}
            </p>
          ))}
          <p className="mt-0.5 text-[11px] text-amber-800 leading-snug">
            In the JSON, move <code className="font-mono">&quot;mode&quot;</code> inside the
            braces of <code className="font-mono">&quot;container&quot;</code>, next to{' '}
            <code className="font-mono">&quot;innerWidth&quot;</code>.{' '}
            <a
              href="/docs/facing#containers"
              target="_blank"
              rel="noopener noreferrer"
              className="underline pointer-events-auto"
            >
              More about containers
            </a>
          </p>
        </div>
      )}

      {ignoredContainerY.length > 0 && (
        <div className="mt-2" data-testid="container-seated-notice">
          {ignoredContainerY.map((o) => (
            <p key={o.id} className="text-[12px] font-semibold text-amber-950 leading-snug">
              ⚠ {describeIgnoredContainerY(o)}
            </p>
          ))}
          <p className="mt-0.5 text-[11px] text-amber-800 leading-snug">
            To place it at a height, add{' '}
            <code className="font-mono">&quot;mode&quot;: &quot;free&quot;</code> inside its{' '}
            <code className="font-mono">&quot;container&quot;</code> settings, and{' '}
            <code className="font-mono">&quot;isStatic&quot;: true</code> on the object if
            it should stay up instead of falling. Or use Remix and ask for it.{' '}
            {/* A new tab, so a simulation with unsaved edits is not left behind. */}
            <a
              href="/docs/facing#containers"
              target="_blank"
              rel="noopener noreferrer"
              className="underline pointer-events-auto"
            >
              More about containers
            </a>
          </p>
        </div>
      )}
    </div>
  );
}

export default SimInfoBox;
