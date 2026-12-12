import { SIMULATION_WIDTH, SIMULATION_HEIGHT, WALL_THICKNESS } from '../../BaseSimulation';
import type { ExpandedObjectConfig } from '../objects/types';
import type { ExperimentalDataConfig } from '../ExperimentalDataModal';
import type { PixelRenderable, DataPositionResolver } from './types';
import type { VectorKind } from './vectorTheme';
import { interpolate } from './positionSources';
import { OFF_CANVAS_SIDE_ANGLE, type OffCanvasObject } from '../../../lib/offCanvas';

const WALL_COLOR = '#666';

/** Amber, matching the ⚠ diagnostics badge this marker is the spatial twin of. */
const OFF_CANVAS_COLOR = '#f59e0b';
/** Marker size on SCREEN, so it stays legible at any diorama scale or zoom. */
const OFF_CANVAS_MARKER_PX = 11;

/**
 * Wall renderables — drawn as fixed rectangles at the SI world edges. The
 * matching physics bodies live in Environment.tsx; these are purely visual.
 *
 * `pixelsPerUnit` is needed to compute the SI size of the fixed-pixel
 * simulation area and wall thickness.
 */
export function synthesizeWallRenderables(
  walls: string[],
  pixelsPerUnit: number,
): PixelRenderable[] {
  const worldW = SIMULATION_WIDTH / pixelsPerUnit;
  const worldH = SIMULATION_HEIGHT / pixelsPerUnit;
  const thickness = WALL_THICKNESS / pixelsPerUnit;
  const out: PixelRenderable[] = [];

  const make = (id: string, x: number, y: number, w: number, h: number): PixelRenderable => ({
    id,
    source: { type: 'fixed', x, y, angle: 0 },
    visual: { type: 'shape', shape: 'rectangle', color: WALL_COLOR, width: w, height: h },
    opacity: 1,
    zIndex: -10,
  });

  if (walls.includes('bottom')) {
    out.push(make(
      '__wall_bottom',
      worldW / 2,
      -thickness / 2,
      worldW + 2 * thickness,
      thickness,
    ));
  }
  if (walls.includes('top')) {
    out.push(make(
      '__wall_top',
      worldW / 2,
      worldH + thickness / 2,
      worldW + 2 * thickness,
      thickness,
    ));
  }
  if (walls.includes('left')) {
    out.push(make(
      '__wall_left',
      -thickness / 2,
      worldH / 2,
      thickness,
      worldH + 2 * thickness,
    ));
  }
  if (walls.includes('right')) {
    out.push(make(
      '__wall_right',
      worldW + thickness / 2,
      worldH / 2,
      thickness,
      worldH + 2 * thickness,
    ));
  }
  return out;
}

/**
 * Renderable that draws the object's SVG sprite at its bounding box. Every
 * physics object gets one — the `svg` field on ObjectConfig is the single
 * source of truth for both collider and visual.
 */
export function synthesizeBodyRenderable(obj: ExpandedObjectConfig): PixelRenderable {
  return {
    id: `__default_${obj.id}`,
    source: { type: 'body', bodyId: obj.id, followAngle: true },
    visual: {
      type: 'renderable',
      name: obj.svg,
      width: obj.width,
      height: obj.height,
      flipX: obj.mirrored === true,
    },
    opacity: 1,
    zIndex: 0,
  };
}

/**
 * Collider-observation renderable (`?colliders=1` debug overlay). Draws the
 * body's engine-truth ShapeDescriptor over its sprite — for a concave manifest
 * collider that IS the decomposed compound, so the poly-decomp split renders
 * directly. The BodyOutline drawer handles per-part palette colors and the
 * vertex-count readout (red above Planck's silent 12-vertex truncation cap).
 */
export function synthesizeColliderDebugRenderable(obj: ExpandedObjectConfig): PixelRenderable {
  return {
    id: `__collider_${obj.id}`,
    source: { type: 'body', bodyId: obj.id, followAngle: true },
    visual: { type: 'body-outline', color: '#e6194b', debugParts: true },
    opacity: 0.9,
    zIndex: 30, // above sprites (0), vector arrows (10), and markers (20)
  };
}

/**
 * Background-grid renderable. Anchored at the world origin (bottom-left of the
 * play area in canvas space) and sized to fill the play area exactly. The
 * drawer handles all niceStep math; this synthesizer just fixes the geometry.
 *
 * `pixelsPerUserUnit` is the user-facing px-per-unit value (the same one
 * `Scale` displays), NOT the SI pixelsPerMeter that WorldToCanvas operates in,
 * so labels read in the sim's configured unit.
 *
 * `zoomFactor` scales the play-area dimensions to match the scaled canvas
 * when the user zooms in via the slider. At zoomFactor=1 the grid covers
 * exactly SIMULATION_WIDTH × SIMULATION_HEIGHT canvas pixels.
 *
 * zIndex is set below the wall renderables (-10) so walls paint over the grid.
 */
export function synthesizeGridRenderable(
  pixelsPerUserUnit: number,
  unitLabel: string,
  zoomFactor: number = 1,
): PixelRenderable {
  return {
    id: '__background_grid',
    source: { type: 'fixed', x: 0, y: 0, angle: 0 },
    visual: {
      type: 'background-grid',
      pixelsPerUnit: pixelsPerUserUnit,
      unitLabel,
      playWidthPx: SIMULATION_WIDTH * zoomFactor,
      playHeightPx: SIMULATION_HEIGHT * zoomFactor,
    },
    opacity: 1,
    zIndex: -20,
  };
}

/**
 * The gravity readout (2026-12-11, Bill's proposal B, indicator half; moved
 * onto the canvas 2026-12-12 so a teacher or student sees it). In the VM drive
 * of 2026-12-12, 5 of 32 generated sims had `gravity: 0` that the prompt never
 * asked for, and nothing on screen said so.
 *
 * Information, not a warning: a top-down sim is right to have gravity off, so
 * the box is neutral. Read only. zIndex -5 puts it over the grid (-20) and
 * walls (-10) and under the sprites (0), so objects move over it.
 *
 * `gravity` is `environment.gravity` as authored, in the sim's own length unit
 * per s². A button to change gravity is a separate, undecided step: it must put
 * gravity in the frame-cache key (invariant #13).
 */
export function synthesizeGravityLabelRenderable(
  gravity: number,
  unitLabel: string,
  zoomFactor: number = 1,
): PixelRenderable {
  const shown = Number(gravity.toPrecision(4));
  return {
    id: '__gravity_label',
    source: { type: 'fixed', x: 0, y: 0, angle: 0 },
    visual: {
      type: 'corner-label',
      caption: 'Gravity',
      text: gravity === 0 ? `off (0 ${unitLabel}/s²)` : `${shown} ${unitLabel}/s²`,
      playWidthPx: SIMULATION_WIDTH * zoomFactor,
      playHeightPx: SIMULATION_HEIGHT * zoomFactor,
    },
    opacity: 1,
    zIndex: -5,
  };
}

/**
 * Vector-arrow renderables for a physics object with one or more `showVectors`
 * entries. Each entry is either a shorthand kind string ("velocity",
 * "force-net", …) or a full {kind, color?, label?, …} config. Returns one
 * renderable per entry. Objects with no `showVectors` (or an empty array) emit
 * nothing.
 *
 * The renderable `id` is namespaced by kind and array index so that multiple
 * arrows of the same kind on one body (rare but valid — e.g. two F_app pulls
 * at different anchors) don't collide.
 */
export function synthesizeVectorArrowRenderables(obj: ExpandedObjectConfig): PixelRenderable[] {
  // Back-compat for sims loaded outside the Zod parse path (Supabase JSON,
  // raw paste). The schema's `z.preprocess` shim translates legacy
  // `showForceArrows: true` → `showVectors: ["force-net"]`, but only when the
  // object actually flows through ObjectConfigSchema.parse. Saved sims read
  // from Supabase by `DynamicSimulation` skip that step, so we honor the
  // legacy field here as a runtime fallback. New authoring should use
  // `showVectors` directly.
  const legacy = (obj as ExpandedObjectConfig & { showForceArrows?: boolean }).showForceArrows;
  const showVectors = obj.showVectors ?? (legacy === true ? ['force-net' as const] : undefined);
  if (!showVectors || showVectors.length === 0) return [];
  return showVectors.flatMap((entry, i) => {
    const cfg = typeof entry === 'string' ? { kind: entry } : entry;
    // `components` is an authoring convenience: strip it from the visual and
    // fan the entry out into one axis-locked arrow per component. The plain
    // (non-component) path stays a single resultant arrow.
    const { components, ...visualCfg } = cfg;
    const axes: Array<'x' | 'y' | undefined> = components ? ['x', 'y'] : [undefined];
    return axes.map((axis) => ({
      id: `__vector_arrow_${obj.id}__${cfg.kind}__${i}${axis ? `__${axis}` : ''}`,
      source: { type: 'body' as const, bodyId: obj.id, followAngle: false },
      visual: { type: 'vector-arrow' as const, ...visualCfg, ...(axis ? { axis } : {}) },
      opacity: 0.9,
      zIndex: 20,
    }));
  });
}

/**
 * Debug force-overlay renderables — the "Show force vectors" toggle / `?forces=1`
 * (Goal-1 FBD step 2, 2026-07-24). Draws the data-ready FBD force kinds on every
 * DYNAMIC body, independent of the body's authored `showVectors`, so any sim can
 * be inspected without editing its JSON — mirroring the collider observation
 * overlay. The kinds:
 *   - `force-gravity` (m·g) — always present on a dynamic body.
 *   - `force-drag` (−k·|v|·v) — only non-zero in air-resistance mode.
 *   - `force-normal` / `force-friction` — ENGINE-READ contact forces from the
 *     adapter seam (Goal-1 step 3, 2026-08-06): solver impulses / dt, so they
 *     jitter at resting contact and read zero on sleeping bodies. Engine-truth
 *     instrument, same spirit as the collider overlay.
 *   - `force-net` (m·a) — the measured resultant.
 * With all four component sources drawn, the FBD should close onto net up to
 * impulse-solver noise — how well it closes IS the step-4 representation-spike
 * question. Static bodies (floors/walls) get nothing; zero-length arrows
 * (drag at rest, net in equilibrium) are suppressed by the renderer's
 * min-length floor.
 */
const FORCE_DEBUG_KINDS: readonly VectorKind[] = [
  'force-gravity',
  'force-drag',
  'force-normal',
  'force-friction',
  // Wired 2026-08-09 (Goal-2 Phase 1). Reads {0,0} — and so self-suppresses —
  // on every sim except the one body the debug-panel force dropdown targets.
  'force-applied',
  'force-net',
];

export function synthesizeForceDebugRenderables(obj: ExpandedObjectConfig): PixelRenderable[] {
  if (obj.isStatic) return [];
  return FORCE_DEBUG_KINDS.map((kind) => ({
    id: `__force_debug_${obj.id}__${kind}`,
    source: { type: 'body' as const, bodyId: obj.id, followAngle: false },
    visual: { type: 'vector-arrow' as const, kind },
    opacity: 0.9,
    zIndex: 20,
  }));
}

/**
 * Force loupe (PROTOTYPE, debug-only). One per dynamic body; the DRAW function
 * self-gates on the trigger — it renders only when the body's LARGEST force
 * arrow is under the render floor, i.e. the whole diagram is illegible, not
 * merely one component of it. zIndex 40 puts it above the collider overlay.
 */
export function synthesizeForceLoupeRenderable(obj: ExpandedObjectConfig): PixelRenderable[] {
  if (obj.isStatic) return [];
  return [{
    id: `__force_loupe_${obj.id}`,
    source: { type: 'body' as const, bodyId: obj.id, followAngle: false },
    visual: { type: 'force-loupe' as const },
    opacity: 1,
    zIndex: 40,
  }];
}

/**
 * Edge markers for objects that lie entirely outside the view (2026-12-04).
 *
 * The notice strip says WHICH objects are missing; this says WHERE they went,
 * which is the half a text line cannot carry. Each marker is a triangle pinned
 * just inside the canvas edge nearest its object, pointing outward at it.
 *
 * Built from the existing `shape` primitive on purpose — a triangle is
 * `shape: 'polygon'` with `sides: 3`, whose first vertex sits at angle -π/2
 * (straight up on screen), rotated by the side's outward world angle. So this
 * whole feature needs no new visual type and no `RenderLayer` change.
 *
 * Sized in PIXELS (converted to SI through the live `pixelsPerMeter`) rather
 * than world units, so it reads the same in a 2 m scene and a 60 m one, and
 * does not balloon when the zoom slider moves.
 *
 * Positions arrive in CONFIG units from `findOffCanvasObjects` and are scaled
 * to SI here, because `fixed` position sources are SI by contract.
 */
export function synthesizeOffCanvasMarkerRenderables(
  offCanvas: readonly OffCanvasObject[],
  unitScale: number,
  pixelsPerMeter: number,
): PixelRenderable[] {
  if (offCanvas.length === 0 || !Number.isFinite(pixelsPerMeter) || pixelsPerMeter <= 0) {
    return [];
  }
  // SI radius that lands on a constant pixel size.
  const radiusSI = OFF_CANVAS_MARKER_PX / pixelsPerMeter;

  return offCanvas.map((o) => {
    // Inset the clamped anchor by one radius along the side's inward normal so
    // the triangle sits fully inside the canvas instead of half-clipped.
    const inset = radiusSI;
    let x = o.anchor.x * unitScale;
    let y = o.anchor.y * unitScale;
    if (o.side === 'right') x -= inset;
    else if (o.side === 'left') x += inset;
    else if (o.side === 'above') y -= inset;
    else y += inset;

    return {
      id: `__off_canvas_${o.id}`,
      source: {
        type: 'fixed' as const,
        x,
        y,
        angle: OFF_CANVAS_SIDE_ANGLE[o.side],
      },
      visual: {
        type: 'shape' as const,
        shape: 'polygon' as const,
        sides: 3,
        radius: radiusSI,
        color: OFF_CANVAS_COLOR,
        stroke: '#78350f',
        strokeWidth: 1.5,
      },
      opacity: 1,
      // Above every other overlay (loupes are 40): an object you cannot see is
      // not a detail to be layered under the things you can.
      zIndex: 50,
    };
  });
}

/**
 * Marker renderable for imported experimental data.
 */
export function synthesizeExperimentalRenderable(
  experimentalData: ExperimentalDataConfig
): PixelRenderable {
  return {
    id: '__experimental_marker',
    source: { type: 'data', dataId: 'experimental' },
    visual: {
      type: 'marker',
      shape: experimentalData.shape,
      color: experimentalData.color,
      pixelSize: 12,
    },
    opacity: experimentalData.opacity,
    zIndex: 10,
  };
}

/**
 * Builds a DataPositionResolver that reports the SI position of an
 * experimental-data trace at a given simulation time.
 */
export function buildExperimentalDataResolver(
  experimentalData: ExperimentalDataConfig,
  unitScale: number = 1,
): DataPositionResolver | null {
  if (!experimentalData.origin) return null;
  const { data, origin, positiveX, positiveY, hasX, hasY } = experimentalData;
  const initialX = hasX ? (data[0]?.x ?? 0) : 0;
  const initialY = hasY ? (data[0]?.y ?? 0) : 0;
  const signX = positiveX === 'right' ? 1 : -1;
  const signY = positiveY === 'up' ? 1 : -1;

  return {
    resolve(time: number) {
      const dataX = hasX ? interpolate(data, time, 'x') : null;
      const dataY = hasY ? interpolate(data, time, 'y') : null;
      let realX = origin.x;
      let realY = origin.y;
      if (dataX !== null) realX += signX * (dataX - initialX);
      if (dataY !== null) realY += signY * (dataY - initialY);
      // Origin and data are declared in the config's user unit; scale to SI
      // so the render layer's WorldToCanvas can handle them alongside physics.
      return { x: realX * unitScale, y: realY * unitScale, angle: 0 };
    },
  };
}
