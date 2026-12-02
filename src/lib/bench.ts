/**
 * makeBench — the flat lab-bench / table / lane factory, the second citizen
 * of the environment-shapes charter after makeRamp (ramps & tracks R6,
 * scoped 2026-09-15 — Notes_on_Ramps_and_Tracks_Refactor.md, Findings
 * 2026-09-15, decisions BN1–BN8).
 *
 * WHY IT EXISTS: three teaching scenes kept forcing hand arithmetic — several
 * experiments side by side on parallel "lanes" (the Aristotle drive, sims
 * #1474–1486: three carts on three surfaces with different µ), a marble
 * rolling off a table edge into a cup, and turtle-vs-hare with gravity ON
 * instead of the "top-down, no gravity" framing. All three want a flat
 * synthesized surface with a KNOWN top face. Because the collider is a
 * rectangle GIST built itself, a rider can be seated on it at the expansion
 * seam with no manifest lookup and no collider inset on the surface side —
 * which is exactly what makes `seatOn: "<benchId>"` safe where seating on an
 * arbitrary sprite is not (wishlist §1's hazards). A bench is therefore the
 * THIRD seatable surface family: ground (plane at 0) · ramp (incline) · bench
 * (plane at an authored height, finite span with edges).
 *
 * Same synthesis contract as makeRamp: BOTH manifest halves from one outline
 * — a flat-fill SVG sprite and a `type:"polygon"` collider in the sprite's own
 * viewBox coordinates — registered session-side via registerImportedRenderable.
 * The rectangle is convex, so decomposePolygonShape returns one 4-vertex part.
 * The collider spans the FULL viewBox, so width × height IS the physical slab.
 *
 * Authoring (BN2/BN3): `y` is the height of the TOP SURFACE above the ground —
 * the number the physics uses (fall height, lane position) — and the slab
 * hangs BELOW it; the object's center y is derived. The span is `from`/`to`
 * (x endpoints); omit both for a bench that spans the whole scene (so "extend
 * it across the screen" is the default, not a remix), omit one for that end at
 * the scene edge.
 *
 * STATIC, always (BN5) — the #1475 class ("start all three at 1 m/s" turned the
 * benches dynamic) is structurally impossible here. Friction defaults to 0
 * (BN4) for the same reason as ramps: both engines combine contact µ as the
 * MAX of the pair, so static geometry with nonzero default µ would silently
 * out-friction every slipperier rider. The Aristotle lanes author theirs
 * explicitly (0 / 0.02 / 0.5).
 */

import { registerImportedRenderable, type ManifestItem } from './renderableManifest';

export interface BenchParams {
  /** Object id; also names the registered renderable (`bench-<id>`). */
  id: string;
  /** Height of the TOP SURFACE above the ground, config units (BN3). */
  y: number;
  /** Left end of the slab, config units. Default: the scene's left edge (0). */
  from?: number;
  /** Right end of the slab, config units. Default: the scene's right edge. */
  to?: number;
  /** Scene width in config units — supplies the from/to defaults. */
  sceneWidth: number;
  /**
   * Slab thickness, config units. Default 1.5% of the scene width (0.54 at the
   * Aristotle drive's 36 m scene, 1.2 at the default 80 m one) — visible at
   * diorama scale without eating the lane above.
   */
  thickness?: number;
  /** Surface friction. Default 0 — deliberate; see the Max-rule note above. */
  friction?: number;
  /** Default 0 (riders shouldn't bounce off a bench). */
  restitution?: number;
  /** Sprite fill / stroke. Default warm oak, distinct from the floor (BN5). */
  fill?: string;
  stroke?: string;
}

/** Object-config fragment ready to drop into a sim's `objects` array. */
export interface BenchObject {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  svg: string;
  friction: number;
  restitution: number;
  isStatic: true;
}

export interface BenchDims {
  /** Height of the top surface above the ground (the authored `y`). */
  surfaceY: number;
  from: number;
  to: number;
  length: number;
  thickness: number;
  /** Derived slab center (what the object's x/y become). */
  centerX: number;
  centerY: number;
}

export interface Bench {
  object: BenchObject;
  dims: BenchDims;
}

const round = (n: number): number => Math.round(n * 1e4) / 1e4;

/** ViewBox units per config unit — same rationale as the ramp factory. */
const SPRITE_SCALE = 200;

/** Default slab thickness as a fraction of the scene width. */
const DEFAULT_THICKNESS_FRACTION = 0.015;

export function makeBench(params: BenchParams): Bench {
  const {
    id,
    y: surfaceY,
    sceneWidth,
    friction = 0,
    restitution = 0,
    fill = '#c4915c',
    stroke = '#7c4a1e',
  } = params;

  if (!(sceneWidth > 0)) {
    throw new Error(`makeBench("${id}"): sceneWidth must be positive (got ${sceneWidth}).`);
  }
  const from = params.from ?? 0;
  const to = params.to ?? sceneWidth;
  if (!(to > from)) {
    throw new Error(`makeBench("${id}"): "to" (${to}) must exceed "from" (${from}).`);
  }
  const thickness = params.thickness ?? sceneWidth * DEFAULT_THICKNESS_FRACTION;
  if (!(thickness > 0)) {
    throw new Error(`makeBench("${id}"): thickness must be positive (got ${thickness}).`);
  }

  const length = to - from;
  const centerX = round(from + length / 2);
  const centerY = round(surfaceY - thickness / 2);

  // The outline in viewBox coordinates (Y down, origin top-left, units =
  // config units × SPRITE_SCALE). The rectangle IS the full viewBox, so the
  // full-extent contract holds: the object's width × height box is the slab.
  const vbW = round(length * SPRITE_SCALE);
  const vbH = round(thickness * SPRITE_SCALE);
  const outline: [number, number][] = [
    [0, 0],
    [vbW, 0],
    [vbW, vbH],
    [0, vbH],
  ];

  const strokeWidth = round(0.06 * vbH);
  const svgText =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}" width="${vbW}" height="${vbH}">` +
    `<rect x="0" y="0" width="${vbW}" height="${vbH}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>` +
    `</svg>`;

  const name = `bench-${id}`;
  const item: ManifestItem = {
    name,
    display_name: name,
    status: 'approved',
    version: 1,
    color_tag: null,
    parent: null,
    physical_properties: {
      collider: { type: 'polygon', vertices: outline },
    },
  };
  registerImportedRenderable(item, svgText);

  return {
    object: {
      id,
      x: centerX,
      y: centerY,
      width: round(length),
      height: round(thickness),
      svg: name,
      friction,
      restitution,
      isStatic: true,
    },
    dims: {
      surfaceY: round(surfaceY),
      from: round(from),
      to: round(to),
      length: round(length),
      thickness: round(thickness),
      centerX,
      centerY,
    },
  };
}
