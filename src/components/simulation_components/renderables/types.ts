import type { PhysicsBody, Vec2 } from '../../../physics/types';
import type { WorldToCanvas } from '../../../lib/worldToCanvas';
import type { VectorKind, VectorLabelDef } from './vectorTheme';

// ============================================================================
// Internal renderable model. Renderables are auto-synthesized from the
// simulation config now that user-facing schema no longer carries them — these
// types describe the in-memory shape passed to the render layer.
// ============================================================================

export type PositionSource =
  | { type: 'body'; bodyId: string; followAngle?: boolean }
  | { type: 'data'; dataId: string }
  | { type: 'fixed'; x: number; y: number; angle?: number };

export interface ShapeVisual {
  type: 'shape';
  shape: 'circle' | 'rectangle' | 'polygon';
  color: string;
  width?: number;
  height?: number;
  radius?: number;
  sides?: number;
  stroke?: string;
  strokeWidth?: number;
}

export interface ImageVisual {
  type: 'image';
  src: string;
  width: number;
  height: number;
  /** Mirror horizontally about the body's own vertical axis. See `flipX` below. */
  flipX?: boolean;
}

export interface RenderableVisual {
  type: 'renderable';
  name: string;
  width: number;
  height: number;
  /**
   * Mirror the sprite horizontally. Applied AFTER the body rotation, so the
   * reflection happens in the BODY frame, not screen space — which is what
   * keeps a mirrored sprite lying flush on an inclined surface instead of
   * shearing off it.
   *
   * Driven by the single derived `ExpandedObjectConfig.mirrored` boolean that
   * also drives the collider mirror (`src/lib/facing.ts`), so the picture and
   * the physics are the same statement rather than two things kept in sync.
   */
  flipX?: boolean;
}

export type Visual = ShapeVisual | ImageVisual | RenderableVisual;

/**
 * Internal marker visual used by auto-synthesized experimental-data renderables.
 */
export interface MarkerVisual {
  type: 'marker';
  shape: 'circle' | 'rectangle';
  color: string;
  pixelSize: number;
}

/**
 * Internal body-outline visual. Draws the physics body's SI ShapeDescriptor,
 * converted via WorldToCanvas. Currently used for debug overlays.
 */
export interface BodyOutlineVisual {
  type: 'body-outline';
  color: string;
  /**
   * Collider-observation mode (`?colliders=1`): draw each part of the shape
   * (the decomposed compound, for concave colliders) in a distinct palette
   * color with a per-part vertex-count readout — red when a part exceeds
   * Planck's 12-vertex cap, above which Planck silently truncates + re-hulls.
   */
  debugParts?: boolean;
}

/**
 * Internal vector-arrow visual. Generalized renderable for any vector quantity
 * a body exposes — velocity, acceleration, or any of the force kinds. The
 * `kind` field selects color, default scale, and default label from the theme;
 * all of those are overridable per-arrow.
 *
 * Phase 1 wires only `kind: 'force-net'` (matches the legacy ForceArrow's
 * source: m · (a_derived + g)). Other kinds are accepted by the type but draw
 * nothing yet — Phase 2 lights up velocity + acceleration; Phase 3 wires the
 * decomposed force kinds.
 */
export interface VectorArrowVisual {
  type: 'vector-arrow';
  kind: VectorKind;
  /**
   * Component decomposition. Absent → draw the single resultant arrow (the
   * default). `'x'` / `'y'` → draw only that axis-aligned leg (the off-axis
   * component is zeroed before rendering). synthesize.ts expands an authored
   * `components: true` entry into two visuals, one per axis. This internal
   * discriminator is the extension point for a future rotated basis
   * ('parallel' | 'perp' + a basis angle) — see the vector-arrows docs.
   */
  axis?: 'x' | 'y';
  /** Override the kind's default scale. */
  pixelsPerUnit?: number;
  /** Override the kind's standard color. */
  color?: string;
  /** Override the kind's standard label. `null` suppresses the label entirely. */
  label?: string | VectorLabelDef | null;
  labelPlacement?: 'tail' | 'midpoint' | 'head';
  labelFontSize?: number;
}

/**
 * Internal background-grid visual. Graph-paper grid drawn behind the
 * simulation. Major-line spacing is snapped to a 1/2/5×10ⁿ value in the
 * configured user unit so the grid auto-scales with pixelsPerUnit.
 */
export interface BackgroundGridVisual {
  type: 'background-grid';
  /** Pixels per user unit — drives both line spacing and label values. */
  pixelsPerUnit: number;
  /** Unit suffix appended to axis labels (e.g. "m", "ft"). Empty = no suffix. */
  unitLabel: string;
  /** Play-area dimensions in canvas pixels, anchored at the resolved position. */
  playWidthPx: number;
  playHeightPx: number;
  /** Target px between major lines; niceStep snaps to 1/2/5×10ⁿ. Default 80. */
  targetMajorPx?: number;
  /** Minor divisions per major. Default 5. */
  minorPerMajor?: number;
  majorColor?: string;
  minorColor?: string;
  labelColor?: string;
  /** Show numeric axis labels along the bottom and left edges. Default true. */
  showLabels?: boolean;
}

/**
 * Internal corner-label visual: one line of text in a rounded box, pinned to
 * the top-right of the visible play area. Used for the gravity readout, which
 * sits UNDER the sprites (zIndex below 0) so objects pass over it.
 */
export interface CornerLabelVisual {
  type: 'corner-label';
  /** Small-caps caption, e.g. "GRAVITY". */
  caption: string;
  /** The value text, e.g. "9.8 m/s²". */
  text: string;
  /** Play-area dimensions in canvas pixels, anchored at the resolved position. */
  playWidthPx: number;
  playHeightPx: number;
}

/**
 * Internal force-loupe visual (PROTOTYPE, debug-only). A disclosed per-body
 * force rescale for bodies whose whole FBD is under the render floor. Drawn as
 * a lens containing the body-as-a-DOT (particle model — no spatial claim), its
 * force arrows at a boosted px/N, and a labelled scale bar. See
 * /docs/vector-arrows "Force loupe".
 */
export interface ForceLoupeVisual {
  type: 'force-loupe';
  /** Lens radius in canvas px. Default 62. */
  radiusPx?: number;
  /** Force kinds to draw inside. Default gravity + drag + net. */
  kinds?: VectorKind[];
}

/**
 * All visuals RenderLayer can draw (schema visuals + internal synthesized ones).
 */
export type PixelVisual =
  | Visual
  | MarkerVisual
  | BodyOutlineVisual
  | VectorArrowVisual
  | BackgroundGridVisual
  | CornerLabelVisual
  | ForceLoupeVisual;

/**
 * A renderable prepared for RenderLayer. All numeric values in `source` and
 * `visual` (fixed coordinates, widths, heights, radii) are in SI units —
 * conversion to canvas pixels happens at draw time via the WorldToCanvas
 * supplied on the DrawContext.
 */
export interface PixelRenderable {
  id: string;
  source: PositionSource;
  visual: PixelVisual;
  opacity: number;
  zIndex: number;
}

/**
 * Resolved position in canvas-pixel space, ready to draw.
 */
export interface ResolvedPosition {
  x: number;
  y: number;
  angle: number;
}

/**
 * A data source that can report position in SI at a given simulation time.
 * Used for experimental data (and any future time-series visual sources).
 */
export interface DataPositionResolver {
  resolve(time: number): { x: number; y: number; angle: number } | null;
}

export interface DrawContext {
  ctx: CanvasRenderingContext2D;
  /** Canvas-pixel position (already converted from SI). */
  position: ResolvedPosition;
  /** SI physics body, present when the source resolves to a body. */
  body?: PhysicsBody;
  opacity: number;
  /** World → canvas transform for this frame. */
  w2c: WorldToCanvas;
  /** SI gravity (m/s²), used by force-arrow visuals. */
  gravity: Vec2;
  /** Visible portion of the canvas inside its scrollable container, in
   * canvas pixels. Used by visuals that pin to the viewport (e.g. axis
   * labels) so they stay in view when the user scrolls a zoomed canvas. */
  viewport: { left: number; top: number; width: number; height: number };
}

export type VisualDrawFn = (drawCtx: DrawContext, visual: PixelVisual) => void;
