import * as decomp from 'poly-decomp';
import type { ShapeDescriptor, Vec2 } from './types';
import {
  MANIFEST_VIEWBOX,
  type ManifestCollider,
} from '../lib/renderableManifest';
import { reportDiagnostic } from '../lib/diagnosticsBus';

/**
 * Planck's `Settings.maxPolygonVertices`. A convex part above this is SILENTLY
 * truncated by Planck (first 12 vertices kept — order-dependent — the rest
 * dropped) then re-hulled → a WRONG collider with no thrown error. Rapier
 * re-hulls any vertex count safely, so an over-cap part is a portability hazard
 * (it only mis-collides once a sim runs on Planck), not a hard error. This is
 * the single source of truth for the threshold; the `?colliders=1` observation
 * overlay (BodyOutline) imports it to flag the same cap in red. (roadmap CC2)
 */
export const PLANCK_MAX_POLYGON_VERTS = 12;

/**
 * Dev-build guard for the silent Planck truncation described above. After
 * decomposition we know every part's real vertex count — the only place we do,
 * since a concave outline's own count does NOT predict its parts' counts. Warn
 * (dev only) on any part over the cap so the silent break becomes loud at
 * body-build time — via the seam diagnostics bus (console.warn + debug-panel
 * badge; the console-only channel was missed in the live baseball-on-Planck
 * specimen, 2026-07-19), complementing the visual overlay. Engine-agnostic on
 * purpose: it flags collider *content* that isn't Planck-portable, whatever
 * engine happens to be running now.
 */
function warnOnOverCapParts(
  parts: ShapeDescriptor[],
  outlineVerts: number,
  label?: string,
): void {
  const over = parts
    .map((p, i) => ({
      i,
      n: p.type === 'polygon' ? p.vertices.length : 0,
    }))
    .filter((p) => p.n > PLANCK_MAX_POLYGON_VERTS);
  if (over.length === 0) return;

  const who = label ? `"${label}" ` : '';
  const detail = over.map((p) => `part ${p.i} → ${p.n} verts`).join(', ');
  // Diagnostics bus: keyed so repeat decompositions of the same collider
  // (re-renders, StrictMode) surface as one badge entry, not a growing list.
  reportDiagnostic(
    `collider-overcap:${label ?? 'unlabeled'}:${outlineVerts}:${detail}`,
    `decomposePolygonShape: collider ${who}(${outlineVerts}-vertex outline) ` +
      `decomposed to ${parts.length} part(s); ${detail} — over Planck's ` +
      `${PLANCK_MAX_POLYGON_VERTS}-vertex cap. Planck will SILENTLY truncate ` +
      `(keep the first ${PLANCK_MAX_POLYGON_VERTS}) and re-hull → a WRONG ` +
      `collider with no error (Rapier is unaffected). Re-author the outline so ` +
      `every convex part stays ≤${PLANCK_MAX_POLYGON_VERTS} verts. Drive with ` +
      `?colliders=1 to see the offending part flagged in red.`,
  );
}

/**
 * CCW convex hull (monotone chain) — the fallback collider when decomposition
 * returns nothing. Not a general-purpose utility: it exists so that a failed
 * `quickDecomp` degrades to a slightly-too-convex body instead of NO body.
 * `poly-decomp` ships no hull of its own, and the 3 lines Planck/Rapier each
 * use internally aren't reachable from here.
 */
function convexHullOf(points: Vec2[]): Vec2[] {
  if (points.length < 3) return [...points];
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Vec2, a: Vec2, b: Vec2) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (src: Vec2[]): Vec2[] => {
    const out: Vec2[] = [];
    for (const pt of src) {
      while (
        out.length >= 2 &&
        cross(out[out.length - 2], out[out.length - 1], pt) <= 0
      ) {
        out.pop();
      }
      out.push(pt);
    }
    out.pop(); // the shared endpoint — the other half supplies it
    return out;
  };
  return [...half(pts), ...half([...pts].reverse())];
}

/**
 * Split a CONVEX ring that exceeds Planck's vertex cap into convex pieces that
 * each fit under it. Rings already at or under the cap are returned untouched
 * (same array), so output for every collider that was already legal is
 * byte-identical.
 *
 * This is the per-part GUARANTEE, and it lives here because this is the only
 * place that sees the ring at its instantiated size: `quickDecomp` picks cuts
 * by distance, so a sprite stretched off its native aspect can produce a
 * 13-vertex part that no authoring-time check could predict. Rather than
 * warn about it, cut it.
 *
 * The cut is a fan from vertex 0, with the fan's triangles shared evenly
 * between the pieces (a 13-gon becomes a 7-gon and an 8-gon, not a 12-gon and
 * a sliver). Every piece is a run of consecutive vertices of a convex ring
 * closed by a diagonal, so it is convex, keeps the ring's winding, and the
 * pieces tile the original exactly: the silhouette, area and mass do not change.
 */
function splitOverCapRing(ring: Vec2[]): Vec2[][] {
  const cap = PLANCK_MAX_POLYGON_VERTS;
  const n = ring.length;
  if (n <= cap) return [ring];
  const triangles = n - 2;
  const pieces = Math.ceil(triangles / (cap - 2));
  const out: Vec2[][] = [];
  for (let k = 0; k < pieces; k++) {
    // Piece k owns fan triangles [from, to): vertices 0, from+1 … to+1.
    const from = Math.floor((k * triangles) / pieces);
    const to = Math.floor(((k + 1) * triangles) / pieces);
    out.push([ring[0], ...ring.slice(from + 1, to + 2)]);
  }
  return out;
}

/**
 * Decompose a (possibly concave) polygon in SI into a convex-polygon
 * ShapeDescriptor. Single convex polygons return a `polygon` shape;
 * concave inputs return a `compound` with one part per convex piece.
 *
 * `label` is an optional caller-supplied name (e.g. the sprite key) used only
 * to attribute the dev-build over-cap warning; it has no effect on geometry.
 *
 * **Call this with the UNMIRRORED ring.** `quickDecomp` is orientation-
 * sensitive, so decomposing a reflected outline is not the reflection of
 * decomposing the original — it changed part count in 18 of 175 manifest
 * entries and the largest part's vertex count in 19. Mirror the OUTPUT with
 * `mirrorShapeX` instead; see its doc comment (invariant #7, 2026-12-06).
 */
export function decomposePolygonShape(
  vertices: Vec2[],
  label?: string,
): ShapeDescriptor {
  const polygon: [number, number][] = vertices.map((v) => [v.x, v.y]);
  decomp.makeCCW(polygon);
  const convex = decomp.quickDecomp(polygon);

  // `quickDecomp` can return an EMPTY array on a perfectly well-formed simple
  // outline: a single exactly-collinear vertex makes its cross product land on
  // ±ε after scaling, and it branches on that sign. Unguarded, the empty array
  // fell through to `{type:'compound', parts: []}` — a body with NO COLLIDER,
  // which Planck drops through the floor and Rapier pins motionless in midair,
  // both silently. Measured over 175 sprites × 113 widths × both orientations:
  // 68 zero-part results, confined to `box` and `spike_prime_car`, but hitting
  // ~a third of plausible authoring widths for each. Zero parts is never a
  // valid collider, so fall back to the outline's convex hull — the outline is
  // simple, so a hull is safe, and for these two specimens (a bevelled
  // rectangle and a car silhouette) it is very close to the intended shape.
  // Scale-dependence is the load-bearing detail: a sprite verified at one size
  // can still fail at another, so this guard is not made redundant by any
  // one-size census. (parking_lot.md 2026-12-06, decision card A8)
  if (convex.length === 0) {
    const hull = convexHullOf(vertices);
    reportDiagnostic(
      `collider-empty-decomp:${label ?? 'unlabeled'}:${vertices.length}`,
      `decomposePolygonShape: collider ${label ? `"${label}" ` : ''}` +
        `(${vertices.length}-vertex outline) decomposed to ZERO parts — ` +
        `poly-decomp's quickDecomp returned nothing, which leaves a body with ` +
        `no collider at all (Planck falls through the floor, Rapier hangs ` +
        `motionless). Fell back to the ${hull.length}-vertex convex hull so ` +
        `the body is solid. Usual cause: an exactly-collinear vertex in the ` +
        `outline, whose sign is lost to floating point once scaled — so this ` +
        `can depend on the authored SIZE. Fix at the source by removing the ` +
        `collinear vertex from the manifest outline.`,
    );
    // The hull of a many-vertex outline can itself exceed the cap.
    const hullParts: ShapeDescriptor[] = splitOverCapRing(hull).map((v) => ({
      type: 'polygon' as const,
      vertices: v,
    }));
    return hullParts.length === 1
      ? hullParts[0]
      : { type: 'compound', parts: hullParts };
  }

  // Any part over Planck's cap is cut into under-cap convex pieces here, at
  // the instantiated size, so no engine is ever handed an over-cap polygon.
  const parts: ShapeDescriptor[] = convex
    .map((poly: [number, number][]) => poly.map(([x, y]) => ({ x, y })))
    .flatMap(splitOverCapRing)
    .map((vertices: Vec2[]) => ({ type: 'polygon' as const, vertices }));
  // Dev-build only, and since the split above it should never fire: it is now
  // an assertion on `splitOverCapRing` rather than a report on the library.
  // `(import.meta as any).env` matches the codebase idiom for
  // reading Vite env without wiring in vite/client types (no vite-env.d.ts).
  // Optional-chained: outside Vite (headless tsx harnesses) `env` is
  // undefined — the guard silently no-ops there instead of throwing.
  if ((import.meta as any).env?.DEV) {
    warnOnOverCapParts(parts, vertices.length, label);
  }
  return parts.length === 1 ? parts[0] : { type: 'compound', parts };
}

/**
 * Reflect an already-decomposed ShapeDescriptor about the body frame's vertical
 * centerline (x → −x), per part.
 *
 * **This is what makes the collider mirror decomposition-stable, and it is the
 * whole reason it exists.** The obvious implementation — mirror the outline,
 * then decompose — is WRONG in a way that is invisible until measured:
 * `quickDecomp` walks the ring and branches on vertex order, so a reflected
 * outline decomposes DIFFERENTLY. Measured over all 175 `polygon` manifest
 * entries: part count differed mirrored vs unmirrored in **18**, and the
 * largest part's vertex count in **19** — `open_umbrella` 8 → 12 verts (exactly
 * at Planck's cap), `runner` 12 → 13 (over it), `ambulance` 4 → 3 parts. That
 * made every collider census TWO censuses and could push a part over the cap
 * (invariant #7) purely by facing left.
 *
 * Reflecting the PARTS instead is exact and total: reflection is an isometry,
 * each convex part stays convex, and part count plus per-part vertex counts are
 * invariant BY CONSTRUCTION. A sprite therefore needs certifying once, not
 * twice. Negating x reverses a ring's handedness, so the vertex list is reversed
 * to restore the CCW winding both engines expect.
 *
 * `circle` and `rectangle` are centered on the body origin and so are their own
 * reflection — returned unchanged. (Decision card A6, 2026-12-06;
 * `Notes_on_Facing_Refactor.md` drive-2 finding 6.)
 */
export function mirrorShapeX(shape: ShapeDescriptor): ShapeDescriptor {
  switch (shape.type) {
    case 'polygon':
      return {
        type: 'polygon',
        vertices: shape.vertices.map((v) => ({ x: -v.x, y: v.y })).reverse(),
      };
    case 'compound':
      return { type: 'compound', parts: shape.parts.map(mirrorShapeX) };
    default:
      return shape;
  }
}

/**
 * Map a manifest collider (defined in the SVG sprite's own viewBox, with Y
 * down) into a SI ShapeDescriptor centered at the origin and sized to fit
 * `width × height`. Y is flipped so the resulting collider sits in
 * physics-Y-up coordinates.
 *
 * `srcW` / `srcH` are the sprite's authoring viewBox dimensions. They MUST be
 * per-axis: rescaled sprites are non-square (e.g. `dynamics_cart` is 64×27.43,
 * `frisbee` 64×18.29), and assuming a square 64×64 source compresses and
 * mis-centers the collider on the off-64 axis — leaving the sprite's lower
 * extent (wheels, rim) with no collider so the body sinks into surfaces it
 * lands on. Defaulting both to `MANIFEST_VIEWBOX` keeps genuine 64×64 sprites
 * byte-identical to the old behavior.
 *
 * `mirrorX` reflects the collider about the sprite box's vertical centerline —
 * the SAME axis the sprite draw mirrors about (`ctx.scale(-1, 1)` applied after
 * the body rotation, so both happen in the body frame). It is driven by the
 * single derived `mirrored` boolean from `src/lib/facing.ts`, which is what
 * keeps the collider and the picture from drifting apart. Three properties make
 * this cheap and safe: reflection is an isometry, so AREA and ROTATIONAL
 * INERTIA are preserved exactly; the AABB is mirror-invariant, so bounding-box
 * seating (invariant #1) and the off-canvas check are untouched; and PART COUNT
 * plus PER-PART VERTEX COUNTS are preserved, so the Planck 12-vertex cap census
 * stays clean in both orientations (invariant #7).
 *
 * That third property is true BY CONSTRUCTION rather than by luck, and only
 * since 2026-12-06: concave outlines are decomposed UNMIRRORED and the resulting
 * parts are then reflected (`mirrorShapeX`). Mirroring the outline first — what
 * this function used to do — silently changed the decomposition for 18 of 175
 * sprites. This comment asserted the clean-census property for ~7 months while
 * the code did the opposite; see `mirrorShapeX` for the measurements.
 *
 * What DOES change is the collider's centroid, which flips to
 * the other side of the body origin — physically correct for a mirrored chiral
 * body, and worth knowing that Planck 1.4.2 (what we run) computes a wrong
 * polygon COM, fixed upstream in 1.5.0.
 */
export function scaleManifestColliderToShape(
  collider: ManifestCollider,
  width: number,
  height: number,
  srcW: number = MANIFEST_VIEWBOX,
  srcH: number = MANIFEST_VIEWBOX,
  label?: string,
  mirrorX: boolean = false,
): ShapeDescriptor {
  const sx = width / srcW;
  const sy = height / srcH;
  const halfX = srcW / 2;
  const halfY = srcH / 2;
  const mx = mirrorX ? -1 : 1;
  const mapV = (vx: number, vy: number): Vec2 => ({
    x: (vx - halfX) * sx * mx,
    y: (halfY - vy) * sy,
  });
  // Same map with the mirror deliberately omitted, for the decomposition path
  // only: `quickDecomp` is orientation-sensitive, so the ring it sees must be
  // the canonical one and the reflection is applied to its PARTS. See
  // `mirrorShapeX`. `circle` (centered) and `box` (mirrors its own centre) are
  // unaffected and keep using `mapV`.
  const mapCanonical = (vx: number, vy: number): Vec2 => ({
    x: (vx - halfX) * sx,
    y: (halfY - vy) * sy,
  });

  switch (collider.type) {
    case 'circle':
      // Manifest circles are centered (off-center round shapes are encoded as
      // box). Keep aspect by using the smaller scale so a circle doesn't go
      // elliptical when width !== height.
      return { type: 'circle', radius: collider.radius * Math.min(sx, sy) };

    case 'box': {
      const center = mapV(collider.center[0], collider.center[1]);
      const w = collider.width * sx;
      const h = collider.height * sy;
      if (center.x === 0 && center.y === 0) {
        return { type: 'rectangle', width: w, height: h };
      }
      // Off-center boxes become offset polygons so the collider tracks where
      // the shape actually sits inside the viewBox (e.g. cat: center [32,30]).
      // `center` is already mirrored by mapV, and the corner list below is
      // built AROUND that centre, so it is CCW in both orientations: only the
      // centre moves under the mirror, never the corner order. Do NOT reverse
      // it when mirrored — that made every mirrored off-centre box CW
      // (measured 30/30, facing re-check 2026-12-08, D7). These verts skip
      // decomposePolygonShape, so nothing downstream would re-normalize them.
      const corners: Vec2[] = [
        { x: center.x - w / 2, y: center.y - h / 2 },
        { x: center.x + w / 2, y: center.y - h / 2 },
        { x: center.x + w / 2, y: center.y + h / 2 },
        { x: center.x - w / 2, y: center.y + h / 2 },
      ];
      return {
        type: 'polygon',
        vertices: corners,
      };
    }

    // 'polygon' (manifest_version 2) and 'convex' (legacy v1 tag) are the
    // same shape: an outline, possibly concave, decomposed into a compound.
    //
    // Decompose the CANONICAL (unmirrored) ring, then reflect the parts. Doing
    // it in this order — rather than handing a mirrored ring to quickDecomp —
    // is what makes part count and per-part vertex counts mirror-invariant, so
    // the invariant #7 census means the same thing whichever way a sprite
    // faces, and a sprite is certified once instead of twice. It also means the
    // over-cap warning inside decomposePolygonShape now fires on one canonical
    // decomposition instead of two different ones.
    case 'polygon':
    case 'convex': {
      const shape = decomposePolygonShape(
        collider.vertices.map(([vx, vy]) => mapCanonical(vx, vy)),
        label,
      );
      return mirrorX ? mirrorShapeX(shape) : shape;
    }
  }
}

/**
 * How far the collision shape reaches below the body's centre when the body is
 * turned by `angleRad`: the height of the centre above a surface it just
 * touches. Same mapping as `scaleManifestColliderToShape`, read off the outline
 * without decomposing it (the parts tile the outline, so the lowest point is
 * the same; safety_net_check.ts compares the two over the whole library).
 */
export function colliderReachBelow(
  collider: ManifestCollider,
  width: number,
  height: number,
  srcW: number = MANIFEST_VIEWBOX,
  srcH: number = MANIFEST_VIEWBOX,
  angleRad: number = 0,
  mirrorX: boolean = false,
): number {
  const sx = width / srcW;
  const sy = height / srcH;
  if (collider.type === 'circle') return collider.radius * Math.min(sx, sy);
  const outline: [number, number][] =
    collider.type === 'box'
      ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [
          collider.center[0] + (i * collider.width) / 2,
          collider.center[1] + (j * collider.height) / 2,
        ])
      : collider.vertices;
  const sin = Math.sin(angleRad);
  const cos = Math.cos(angleRad);
  let lowest = Infinity;
  for (const [vx, vy] of outline) {
    const x = (vx - srcW / 2) * sx * (mirrorX ? -1 : 1);
    const y = (srcH / 2 - vy) * sy;
    lowest = Math.min(lowest, x * sin + y * cos);
  }
  return -lowest;
}
