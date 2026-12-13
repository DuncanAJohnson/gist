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
 * THE INFORMATION BOX (2026-12-12, Bill's direction; first-draft wording and
 * layout, to be refined). One amber box above every simulation, holding what a teacher should know about the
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
 * PLACEMENT (2026-12-13, Bill; VM finding O1): the box is in the page flow
 * ABOVE the simulation area and never overlays the canvas. It collapses to
 * one line in the same place instead of closing: icon, "About this
 * simulation", "Beta", and the number of notices. It starts open on each
 * load and reopens by itself when a NEW notice appears, so a collapsed box
 * cannot hide a problem introduced by a later edit.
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
  const nNotices = offCanvas.length + ignoredContainerY.length + misplacedContainerMode.length;

  const listedOff = offCanvas.slice(0, MAX_LISTED);
  const hiddenOff = offCanvas.length - listedOff.length;
  const listedSeats = seating.slice(0, MAX_LISTED);
  const hiddenSeats = seating.length - listedSeats.length;
  const nOff = offCanvas.length;

  return (
    <div
      className="rounded-md border border-amber-300 bg-amber-50 shadow-sm"
      role="status"
      data-testid="sim-info-box"
      data-state={open ? 'open' : 'collapsed'}
    >
      {/* The whole header line is the collapse control. Its test id says what
          a click does: `sim-info-close` collapses, `sim-info-open` expands. */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 !rounded-md !bg-transparent !px-3 !py-1.5 text-left !text-[13px] !font-semibold !text-amber-950 hover:!bg-amber-100 !shadow-none !border-0"
        aria-expanded={open}
        title={open ? 'Collapse' : 'Show information about this simulation'}
        data-testid={open ? 'sim-info-close' : 'sim-info-open'}
      >
        <span className="leading-snug">
          {icon} About this simulation
          <span className="font-normal text-amber-900">
            {' · '}{t('beta.tag')}
            {nNotices > 0 ? (
              <span data-testid="sim-info-notice-count">
                {' · '}{nNotices === 1 ? '1 notice' : `${nNotices} notices`}
              </span>
            ) : null}
          </span>
        </span>
        <span className="shrink-0 text-[12px] font-normal text-amber-900" aria-hidden="true">
          {open ? 'Hide ▴' : 'Show ▾'}
        </span>
      </button>

      {open ? (
      <div className="px-3 pb-2">
      <ul className="space-y-0.5 text-[12px] text-amber-900 leading-snug">
        {/* The beta line is a FACT: it must never join `noticeKey` or turn
            the box's icon to ⚠. The only translated line in the box so far. */}
        <li data-testid="sim-info-beta">
          ⓘ {t('beta.boxLine')}{' '}
          <a
            href="/docs/facing#beta"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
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
              className="underline"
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
              className="underline"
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
              className="underline"
            >
              More about containers
            </a>
          </p>
        </div>
      )}
      </div>
      ) : null}
    </div>
  );
}

export default SimInfoBox;
