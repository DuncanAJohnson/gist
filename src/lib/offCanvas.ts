/**
 * Off-canvas geometry — "is this object outside the view at all?"
 *
 * WHY THIS EXISTS (2026-12-04). Every geometric check at the expansion seam is
 * RELATIONAL: a rider against its surface span, a bench against another bench,
 * a bench against the ground. None is ABSOLUTE. So the first remix run against
 * the deployed `bench` vocabulary put a 44 m bench and its rider into a 25 m
 * scene — the rider's AABB entirely outside the canvas — and the diagnostics
 * bus said nothing (`GIST_LLM_Context_and_Prompting.md` §3.8). The seam is
 * handed the scene size, so "this object has no visible pixels" is exactly the
 * live config-state truth the bus exists to report.
 *
 * It is also the one check that catches the whole class of "the model invented
 * its own coordinate space", which is the dominant geometric failure mode in
 * generated JSON — and it is surface-agnostic, so it costs nothing per new
 * surface family.
 *
 * ONE SITE, THREE CONSUMERS (invariant #14's drag precedent, applied to a
 * check rather than a force): the diagnostics-bus producer at the seam, the
 * on-canvas edge marker, and the teacher-facing notice strip all read this
 * module. A marker that disagreed with its own warning would be worse than no
 * marker, and there is nothing here to disagree.
 *
 * ENTIRELY off-canvas only — deliberately. A bench running past both edges is
 * idiomatic (a full-width lane), and a projectile is SUPPOSED to leave the
 * scene. Reporting "partly" would fire on correct authoring, which is precisely
 * how `ramp-derived-wins` trained people to ignore the ⚠ badge before it was
 * fixed the same day. A body with no visible pixels at t = 0, by contrast, is
 * almost never intended.
 *
 * A t = 0 CONFIG CHECK, not a runtime one: it describes the authored scene,
 * which is what keeps it inside the bus's ratified semantic ("live config-state
 * truth, cleared on every re-expansion, never past events"). What it does NOT
 * cover is the harder twin — a position reachable only at the extreme of two
 * sliders, which needs the control space rather than the config, and is the
 * still-PROPOSED "check the extreme combinations" rule in the BYO run log.
 */

import type { ControlConfig } from '../schemas/simulation';
import { resolveControlWrites } from './controlWrites';

/** The edge an object lies beyond. */
export type OffCanvasSide = 'left' | 'right' | 'above' | 'below';

/** Minimal structural shape — anything with a centre and an extent. */
export interface BoxLike {
  id: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
}

export interface OffCanvasObject {
  id: string;
  /** Which edge it lies beyond; the largest overshoot wins when two apply. */
  side: OffCanvasSide;
  /** Distance from that edge to the nearest part of the AABB, config units. */
  overshoot: number;
  /** The object's axis-aligned bounding box, config units. */
  box: { minX: number; maxX: number; minY: number; maxY: number };
  /**
   * Marker anchor — the object's centre CLAMPED into the scene rect, in config
   * units. Callers inset this by the marker's own radius; clamping here keeps
   * the geometry in one place and the pixel concerns in the renderer.
   */
  anchor: { x: number; y: number };
}

/** Outward-pointing world angle (radians, y-up) for each side. */
export const OFF_CANVAS_SIDE_ANGLE: Record<OffCanvasSide, number> = {
  right: -Math.PI / 2,
  left: Math.PI / 2,
  above: 0,
  below: Math.PI,
};

/** Plain-language direction, for a teacher-facing readout. */
export const OFF_CANVAS_SIDE_LABEL: Record<OffCanvasSide, string> = {
  right: 'off the right edge',
  left: 'off the left edge',
  above: 'above the top edge',
  below: 'below the bottom edge',
};

/**
 * The objects at the position their CONTROLS start them at (2026-12-12).
 *
 * Since the first-load control pass, a `position.x` / `position.y` slider
 * decides where its object starts, whatever `x` / `y` the object writes. So
 * the off-canvas check must look at the slider's position: Bill authored
 * `y: 50` under a height slider, the ball was drawn in view at the slider's
 * value, and the notice still said it was out of view.
 *
 * Asks `resolveControlWrites`, the one function that decides control writes,
 * so this cannot disagree with what Play and Reset put on the body. `values`
 * is the live control-value map; pass `{}` to get each control's default.
 * Objects with no position control are returned unchanged (same reference).
 */
export function atControlPositions<T extends BoxLike>(
  objects: readonly T[],
  controls: readonly ControlConfig[],
  values: Readonly<Record<string, number | boolean | undefined>>,
): T[] {
  if (controls.length === 0) return objects as T[];
  const byId = new Map(objects.map((o) => [o.id, o]));
  const writes = resolveControlWrites(controls, values, (id, property) => {
    const o = byId.get(id);
    if (!o) return undefined;
    return property === 'position.x' ? o.x : property === 'position.y' ? o.y : undefined;
  });
  const moved = new Map<string, { x?: number; y?: number }>();
  for (const w of writes) {
    if (w.property !== 'position.x' && w.property !== 'position.y') continue;
    if (!byId.has(w.targetObj)) continue;
    const m = moved.get(w.targetObj) ?? {};
    if (w.property === 'position.x') m.x = w.value;
    else m.y = w.value;
    moved.set(w.targetObj, m);
  }
  if (moved.size === 0) return objects as T[];
  return objects.map((o) => {
    const m = moved.get(o.id);
    return m ? { ...o, x: m.x ?? o.x, y: m.y ?? o.y } : o;
  });
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Objects whose bounding box does not intersect the scene rect at all.
 *
 * The scene is `[0, sceneWidth] × [0, sceneHeight]` in CONFIG units — the same
 * frame the author wrote `x`/`y` in, so every number in the result can be read
 * straight back against the JSON.
 *
 * Non-finite geometry is skipped rather than reported: a NaN x is a different
 * (and louder) failure that Rapier already panics on, and claiming it is
 * "off-canvas" would misdirect whoever reads the badge.
 */
export function findOffCanvasObjects(
  objects: readonly BoxLike[],
  sceneWidth: number,
  sceneHeight: number,
): OffCanvasObject[] {
  if (!Number.isFinite(sceneWidth) || !Number.isFinite(sceneHeight)) return [];
  if (sceneWidth <= 0 || sceneHeight <= 0) return [];

  const out: OffCanvasObject[] = [];

  for (const obj of objects) {
    const w = obj.width ?? 0;
    const h = obj.height ?? 0;
    if (!Number.isFinite(obj.x) || !Number.isFinite(obj.y)) continue;
    if (!Number.isFinite(w) || !Number.isFinite(h)) continue;

    const minX = obj.x - w / 2;
    const maxX = obj.x + w / 2;
    const minY = obj.y - h / 2;
    const maxY = obj.y + h / 2;

    // Positive => the box lies strictly beyond that edge. A box merely TOUCHING
    // an edge reads as on-canvas, keeping the check conservative.
    const past: Record<OffCanvasSide, number> = {
      left: -maxX,
      right: minX - sceneWidth,
      below: -maxY,
      above: minY - sceneHeight,
    };

    let side: OffCanvasSide = 'right';
    let overshoot = -Infinity;
    for (const s of Object.keys(past) as OffCanvasSide[]) {
      if (past[s] > overshoot) {
        overshoot = past[s];
        side = s;
      }
    }
    if (overshoot <= 0) continue;

    out.push({
      id: obj.id,
      side,
      overshoot,
      box: { minX, maxX, minY, maxY },
      anchor: {
        x: clamp(obj.x, 0, sceneWidth),
        y: clamp(obj.y, 0, sceneHeight),
      },
    });
  }

  return out;
}

/** Round for display without dragging in a formatting dependency. */
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * One-line description of a single off-canvas object, in authored numbers.
 * Shared by the bus message and the notice strip so the two cannot drift.
 */
export function describeOffCanvas(o: OffCanvasObject, unitLabel: string): string {
  const span =
    o.side === 'left' || o.side === 'right'
      ? `x ${r2(o.box.minX)}–${r2(o.box.maxX)}`
      : `y ${r2(o.box.minY)}–${r2(o.box.maxY)}`;
  return `"${o.id}" is ${OFF_CANVAS_SIDE_LABEL[o.side]} (${span} ${unitLabel}, ` +
    `${r2(o.overshoot)} ${unitLabel} past it)`;
}
