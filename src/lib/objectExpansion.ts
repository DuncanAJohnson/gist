/**
 * Unified object-expansion seam (ramps & tracks SO-A, scoped 2026-08-05 —
 * Notes_on_Ramps_and_Tracks_Refactor.md, decisions SO1–SO7).
 *
 * One entry point, FIVE ordered passes over the authored objects, all at
 * the runtime ingestion boundary directly ahead of scaleObjectToSI:
 *
 *   1. RAMP pass — objects carrying a `ramp` field author the incline
 *      PARAMS (angle/rise/run/slopeLength, highSide, colors); this pass
 *      delegates to makeRamp to synthesize sprite + collider and derive
 *      y/width/height/svg (grounded, static). Mirrors the container pass.
 *   1b. BENCH pass (R6, BN-A 2026-09-15) — objects carrying a `bench` field
 *      author a flat lane / table / ledge (`y` = TOP-SURFACE height, `from`/
 *      `to` span, default = the whole scene); delegates to makeBench. Same
 *      slot as ramps: both are synthesized STATIC surfaces that riders and
 *      containers may reference.
 *   2. CONTAINER pass — the existing expandContainerObjects, unchanged
 *      (also the completeness gate that drops width/height/svg-less
 *      objects). Runs after ramps so freshly-expanded ramps read complete.
 *   3. SEAT pass — objects carrying `seatOn` get y (and, on a ramp, angle)
 *      DERIVED from their authored x: flush contact on the named surface —
 *      `"ground"`, a ramp id, or a bench id. Runs after the three expansions
 *      so any complete object — including an expanded container
 *      (wagon-on-ramp) — can ride.
 *   4. FACING pass (2026-12-05, Notes_on_Facing_Refactor.md) — derives
 *      `mirrored` from the authored `facing` field plus the object's motion
 *      (src/lib/facing.ts). Runs LAST, and is pinned from both sides: AFTER
 *      the seat pass, which seeds a resting ramp rider's only copy of its
 *      direction as `{magnitude: 0, angle: downSlope}`, and BEFORE
 *      scaleObjectToSI, which collapses that to `{x: 0, y: 0}` and destroys
 *      the angle. Mirror-invariant for the two authoring checks below (an
 *      AABB is unchanged by a reflection), so their order against it is free.
 *
 * `seatOn` is a START-POSE / EDIT-TIME relation, never a runtime constraint
 * (ratified 2026-08-05): at t > 0 the rider is free and departure from the
 * surface stays emergent contact physics. Because this seam re-runs on every
 * config re-expansion, drag-snap needs no editor logic — the editor persists
 * the dragged x, the next expansion re-derives y/angle, and ramp resizes
 * re-seat their riders (the stale-seat class from the first drive dies here).
 *
 * SO2 amendment (in-build, 2026-08-05): authored y/angle on a seatOn rider
 * are overridden SILENTLY, not bus-badged as scoped — the drag editor
 * legitimately writes y back into the config on every move, so a derived-wins
 * badge would be permanent noise on any dragged rider. The bus reports only
 * genuine authoring problems: dangling refs and off-span clamps.
 *
 * Since SO-C (2026-08-06) `ramp` and `seatOn` are real schema fields on
 * ObjectConfig — three places moved together (schema + prompt + docs).
 *
 * Angle units (SO-C decision): `ramp.angle` is authored in the environment
 * angleUnit, exactly like `velocity.angle` — one rule for every authored
 * angle. The seam converts via env.angleScale (authored → radians, the same
 * multiplier scaleObjectToSI uses) before handing makeRamp its degrees.
 */

import type { ObjectConfig, ExpandedObjectConfig, ControlConfig } from '../schemas/simulation';
import { expandContainerObjects, type ExpansionEnv } from './containerExpansion';
import { makeRamp, type Ramp } from './ramp';
import { makeBench, type Bench } from './bench';
import { isPolarVector, completeVector, scaleObjectToSI } from './unitConversion';
import { authoredControlValue, isExpansionControlProperty } from './controlWrites';
import { reportDiagnostic } from './diagnosticsBus';
import { getManifestItem } from './renderableManifest';
import { colliderReachBelow } from '../physics/shapeHelpers';
import { atControlPositions, findOffCanvasObjects, describeOffCanvas } from './offCanvas';
import { resolveMirrored, facingRungs, NON_FLIPPING_SPRITES } from './facing';

export interface ObjectExpansionEnv extends ExpansionEnv {
  /** Authored-angle → radians multiplier (angleUnitToRadians(env.angleUnit)). */
  angleScale: number;
  /** Scene width in configured units — a `bench` with no from/to spans it. */
  sceneWidth: number;
  /**
   * Scene HEIGHT in configured units — read only by the off-canvas check.
   *
   * Passed explicitly rather than derived from `sceneMin`: that field is
   * `min(width, height)`, so it equals the height only because the canvas
   * happens to be 800 × 600. Leaning on that would silently invert the check
   * the day the canvas becomes taller than it is wide.
   */
  sceneHeight: number;
  /** environment.airResistance?.enabled — read by the chapter-split check
   *  below (drag is a force; forceless acceleration alongside it is the
   *  mixed-chapter case). */
  airResistanceEnabled: boolean;
  /** The sim's controls. Optional: only the off-canvas check reads them, to
   *  place each object where its position slider starts it. */
  controls?: readonly ControlConfig[];
  /**
   * Display abbreviation for the config unit ("m", "cm", …), used only to make
   * diagnostic messages read in the author's own units. Optional so headless
   * harnesses need not supply it.
   */
  unitLabel?: string;
}

const RAD_TO_DEG = 180 / Math.PI;

/** Per-ramp-id cache of the last factory result, keyed by a full input
 *  signature — same contract as the container cache (hits skip makeRamp:
 *  no re-registration, no new blob URL). */
const rampCache = new Map<string, { sig: string; result: Ramp }>();

/**
 * The fields a synthesized-geometry object (`ramp` / `bench`) authored that the
 * seam DERIVES and therefore ignores — the body of the `*-derived-wins`
 * diagnostics. Returns the offending names so the message can list what is
 * actually wrong instead of reciting the whole set.
 *
 * `y` (and `x`, where the surface derives it) is EXEMPT AT 0, because `0` is
 * not a value here — it is the placeholder the schema itself instructs authors
 * to write, on a field the schema also makes REQUIRED. Reporting it meant every
 * contract-conformant ramp raised a warning: our hand-authored exhibits omit
 * `y` entirely and stayed silent, while the first LLM-generated ramp to reach
 * the seam wrote the required field and tripped it (2026-12-04 remix
 * specimens — it was the ONLY entry on the bus for both). A disclosure that
 * fires on correct authoring teaches people to ignore the badge, which costs
 * far more than this check is worth. A NON-zero y is still a real mistake and
 * still reported: it means the author believes they are placing the object.
 *
 * The bench pass has had this exemption since BN-A; the ramp pass predates it
 * (R3/SO-C) and this is the backport, with the two now sharing one rule.
 */
function derivedWinsFields(obj: ObjectConfig, derivesX: boolean): string[] {
  const hit: string[] = [];
  if (obj.width !== undefined) hit.push('width');
  if (obj.height !== undefined) hit.push('height');
  if (obj.svg !== undefined) hit.push('svg');
  if (derivesX && obj.x !== undefined && obj.x !== 0) hit.push('x');
  if (obj.y !== undefined && obj.y !== 0) hit.push('y');
  return hit;
}

/** Exposed for tests/harnesses only. */
export function clearRampExpansionCache(): void {
  rampCache.clear();
}

function expandRampObjects(objects: ObjectConfig[], angleScale: number): {
  objects: ObjectConfig[];
  ramps: Map<string, Ramp>;
} {
  const ramps = new Map<string, Ramp>();
  const out: ObjectConfig[] = [];

  for (const obj of objects) {
    const r = obj.ramp;
    if (!r) {
      out.push(obj);
      continue;
    }

    // Authoring checks outside the cache (bus cleared per re-expansion;
    // keyed dedupe keeps repeats to one entry) — container-pass precedent.
    const rampDerived = derivedWinsFields(obj, false);
    if (rampDerived.length > 0) {
      reportDiagnostic(
        `ramp-derived-wins:${obj.id}`,
        `expandRampObjects: ramp "${obj.id}" also authors ${rampDerived.join(', ')} — ` +
          `the ramp derives ${rampDerived.length === 1 ? 'it' : 'those'} from its own ` +
          `parameters, so the authored ${rampDerived.length === 1 ? 'value is' : 'values are'} ` +
          `ignored. (y: 0 is the documented placeholder and is fine.)`,
      );
    }
    if (obj.isStatic === false) {
      reportDiagnostic(
        `ramp-not-static:${obj.id}`,
        `expandRampObjects: ramp "${obj.id}" authors isStatic:false — ramps are static ` +
          `environment geometry in v1 (dynamic wedges are out of scope); forced static.`,
      );
    }

    const sig = JSON.stringify([
      obj.id, r.angle, r.rise, r.run, r.slopeLength, r.highSide, r.fill, r.stroke,
      obj.x, obj.friction, obj.restitution, angleScale,
    ]);
    const cached = rampCache.get(obj.id);
    let result: Ramp;
    if (cached && cached.sig === sig) {
      result = cached.result;
    } else {
      try {
        result = makeRamp({
          id: obj.id,
          x: obj.x,
          friction: obj.friction,
          restitution: obj.restitution,
          ...r,
          // Authored angle is in env.angleUnit; makeRamp's API is degrees.
          ...(r.angle !== undefined ? { angle: r.angle * angleScale * RAD_TO_DEG } : {}),
        });
      } catch (err) {
        reportDiagnostic(
          `ramp-synthesize-failed:${obj.id}`,
          `expandRampObjects: ramp "${obj.id}" failed to synthesize — dropped ` +
            `(${String(err)}).`,
          err,
        );
        continue;
      }
      rampCache.set(obj.id, { sig, result });
    }
    ramps.set(obj.id, result);

    out.push({
      ...obj,
      y: result.object.y,
      width: result.object.width,
      height: result.object.height,
      svg: result.object.svg,
      friction: result.object.friction,
      restitution: result.object.restitution,
      isStatic: true,
    });
  }

  return { objects: out, ramps };
}

/**
 * RETIRED 2026-12-03 (BN-C): `bench` is now a real field on ObjectConfigSchema,
 * so the local `BenchAuthoring` interface and the `BenchAuthorable` cast that
 * carried it pre-schema (the SO-A `AuthorableExtras` precedent) are gone —
 * `obj.bench` types straight off ObjectConfig. `BenchConfig` is re-exported
 * here for the factory and harness call sites that imported the old name.
 */
export type { BenchConfig } from '../schemas/simulation';

/** Per-bench-id cache, same contract as rampCache. */
const benchCache = new Map<string, { sig: string; result: Bench }>();

/** Exposed for tests/harnesses only. */
export function clearBenchExpansionCache(): void {
  benchCache.clear();
}

function expandBenchObjects(objects: ObjectConfig[], sceneWidth: number): {
  objects: ObjectConfig[];
  benches: Map<string, Bench>;
} {
  const benches = new Map<string, Bench>();
  const out: ObjectConfig[] = [];

  for (const obj of objects) {
    const b = obj.bench;
    if (!b) {
      out.push(obj);
      continue;
    }

    // Authoring checks outside the cache — ramp-pass precedent. Both x AND y
    // are derived here (x from the span, y from the surface height), so an
    // authored value of either is ignored, not just y. Zero is exempt on both:
    // see derivedWinsFields.
    const benchDerived = derivedWinsFields(obj, true);
    if (benchDerived.length > 0) {
      reportDiagnostic(
        `bench-derived-wins:${obj.id}`,
        `expandBenchObjects: bench "${obj.id}" also authors ${benchDerived.join(', ')} — ` +
          `the bench derives ${benchDerived.length === 1 ? 'it' : 'those'} from bench.from/to ` +
          `and bench.y, so the authored ${benchDerived.length === 1 ? 'value is' : 'values are'} ` +
          `ignored. (x: 0 / y: 0 are the documented placeholders and are fine.)`,
      );
    }
    if (obj.isStatic === false) {
      reportDiagnostic(
        `bench-not-static:${obj.id}`,
        `expandBenchObjects: bench "${obj.id}" authors isStatic:false — benches are ` +
          `static environment geometry; forced static.`,
      );
    }
    if (b.y <= 0) {
      // Not an error: a bench at y = 0 IS the ground, so say so rather than
      // synthesize an invisible slab under the floor.
      reportDiagnostic(
        `bench-at-ground:${obj.id}`,
        `expandBenchObjects: bench "${obj.id}" has bench.y = ${b.y} — its top surface ` +
          `is at or below the ground, so it adds nothing over the floor. Raise ` +
          `bench.y, or seat riders with seatOn: "ground" instead.`,
      );
    }

    const sig = JSON.stringify([
      obj.id, b.y, b.from, b.to, b.thickness, b.fill, b.stroke,
      obj.friction, obj.restitution, sceneWidth,
    ]);
    const cached = benchCache.get(obj.id);
    let result: Bench;
    if (cached && cached.sig === sig) {
      result = cached.result;
    } else {
      try {
        result = makeBench({
          id: obj.id,
          sceneWidth,
          friction: obj.friction,
          restitution: obj.restitution,
          ...b,
        });
      } catch (err) {
        reportDiagnostic(
          `bench-synthesize-failed:${obj.id}`,
          `expandBenchObjects: bench "${obj.id}" failed to synthesize — dropped ` +
            `(${String(err)}).`,
          err,
        );
        continue;
      }
      benchCache.set(obj.id, { sig, result });
    }
    benches.set(obj.id, result);

    out.push({
      ...obj,
      x: result.object.x,
      y: result.object.y,
      width: result.object.width,
      height: result.object.height,
      svg: result.object.svg,
      friction: result.object.friction,
      restitution: result.object.restitution,
      isStatic: true,
    });
  }

  return { objects: out, benches };
}

/**
 * Flush pose on `ramp`'s surface for a rider whose CENTER x is `x` (Bill's
 * drag contract: x stays where you put it, y snaps). The contact point P is
 * found by backing the centre's normal offset out of x, clamping P onto
 * the surface span (SO4 — a clamp moves the center back on-surface), then
 * re-deriving the center. Equivalent to seatOnRamp's crest-distance
 * parameterization; the harness asserts the two agree.
 */
function seatAtX(
  ramp: Ramp,
  x: number,
  /** Height of the rider's centre above the surface (`seatedCentreHeight`). */
  half: number,
): { x: number; y: number; angle: number; clamped: boolean } {
  const { crest, foot, angleRad, surfaceAngle, highSide } = ramp.dims;
  const dirX = highSide === 'left' ? 1 : -1;
  let px = x - half * dirX * Math.sin(angleRad);
  const lo = Math.min(crest.x, foot.x);
  const hi = Math.max(crest.x, foot.x);
  let clamped = false;
  if (px < lo) { px = lo; clamped = true; }
  else if (px > hi) { px = hi; clamped = true; }
  const py = crest.y - (px - crest.x) * dirX * Math.tan(angleRad);
  return {
    x: px + half * dirX * Math.sin(angleRad),
    y: py + half * Math.cos(angleRad),
    angle: surfaceAngle,
    clamped,
  };
}

/**
 * Down-slope direction of a ramp's surface, radians CCW from +X: −θ for
 * highSide 'left' (descending rightward), θ − π for 'right'.
 */
function downSlopeAngleRad(ramp: Ramp): number {
  const { angleRad, highSide } = ramp.dims;
  return highSide === 'left' ? -angleRad : angleRad - Math.PI;
}

/**
 * The reserved `seatOn` target meaning "the flat ground", i.e. the top surface
 * of the bottom wall. Not an object id — no object needs to exist.
 */
const GROUND_SEAT_TARGET = 'ground';

/**
 * Top of the ground, in SI world units. The bottom wall is built at
 * `y = bounds.minY - thickness/2` with `bounds.minY = 0`
 * (`Environment.tsx` → `adapter.createWalls`), so it lies entirely BELOW the
 * origin and its top face is exactly y = 0. Same constant `makeRamp` defaults
 * its `groundLevel` to, which is why a ground-seated object and a ground-seated
 * ramp agree.
 */
const GROUND_LEVEL = 0;

/** Half the height a (possibly rotated) picture box takes up. */
function restingHalfExtent(width: number, height: number, angleRad: number): number {
  return (Math.abs(width * Math.sin(angleRad)) + Math.abs(height * Math.cos(angleRad))) / 2;
}

/**
 * Height of a seated object's CENTRE above the surface: its collision shape just
 * touches (Bill, 2026-12-30). `angleRad` is its turn relative to the surface.
 *
 * Until then the PICTURE's edge was seated, which left the object hanging by
 * the difference: `box` at 3.75 m started 36 mm up, slid 5 frames with no
 * friction and landed with a bounce, and Rapier played that landing differently
 * from one opening of a page to the next (43.51 m or 43.40 m, true 43.26).
 *
 * The collision shapes load with the manifest. Until they have, and for a
 * picture with none (which gets a rectangle collider), this is the picture box.
 * That cannot make a start depend on load order: JsonSimulation expands again
 * when the manifest arrives, and no body is built before then (`isManifestLoaded`
 * in renderableManifest.ts).
 */
function seatedCentreHeight(obj: ExpandedObjectConfig, angleRad: number, mirrored: boolean): number {
  const item = getManifestItem(obj.svg);
  const collider = item?.physical_properties.collider;
  if (!collider) return restingHalfExtent(obj.width, obj.height, angleRad);
  return colliderReachBelow(
    collider, obj.width, obj.height, item?.viewBox?.width, item?.viewBox?.height, angleRad, mirrored,
  );
}

/**
 * Max-rule friction masking on a declared seatOn contact (Bill, 2026-08-06
 * remix drive): the engines combine contact friction as max-of-the-pair, so a
 * rider whose µ is BELOW its surface's µ is silently governed by the surface —
 * and any friction slider bound to the rider is dead across [0, surface µ).
 * The seatOn pair is the declared contact, so this is live config-state truth
 * (the bus's semantic). Deliberately a DIAGNOSTIC, not a prompt change: how
 * GIST represents pair friction to users and the LLM is a held design
 * question (see the ramps note, Open questions). Shared by the ramp and bench
 * seats.
 */
function reportSeatFrictionMasking(obj: ExpandedObjectConfig, surfaceMu: number): void {
  const riderMu = obj.friction ?? 0;
  if (riderMu >= surfaceMu) return;
  reportDiagnostic(
    `seat-friction-masked:${obj.id}`,
    `seatRiders: "${obj.id}" has friction ${riderMu}, but its seatOn surface ` +
      `"${obj.seatOn}" has ${surfaceMu} (delta ${Math.round((riderMu - surfaceMu) * 1e4) / 1e4}). ` +
      `Engines take the MAX of the pair, so the contact runs at µ = ${surfaceMu} — ` +
      `the rider's own friction, and any friction slider bound to it, do nothing ` +
      `below ${surfaceMu}. For a slider-governed contact, author the surface at 0 ` +
      `and put µ on the rider.`,
  );
}

function seatRiders(
  objects: ExpandedObjectConfig[],
  ramps: Map<string, Ramp>,
  benches: Map<string, Bench>,
  angleScale: number,
  hasBottomWall: boolean,
): ExpandedObjectConfig[] {
  const out: ExpandedObjectConfig[] = [];
  // Which way it faces matters only to a tilted object on a flat surface: a
  // mirrored shape has its low corner on the other side. The facing pass runs
  // after this one and gives the same answer: a flat seat seeds no velocity.
  const mirroredOnFlat = (o: ExpandedObjectConfig) => resolveMirrored(o, angleScale, false);

  for (const obj of objects) {
    if (!obj.seatOn) {
      out.push(obj);
      continue;
    }

    // GROUND SEATING (2026-08-14). `seatOn: "ground"` is a reserved literal,
    // checked before the ramp lookup — no object named "ground" need exist.
    //
    // WHY THIS FIELD EXISTS: the schema teaches "author y: 0 as a placeholder"
    // for every case where the runtime derives y (grounded containers, ramps,
    // seatOn riders). Asked to "seat the sled on the ground", the LLM reached
    // for that idiom on a PLAIN object — where nothing derives anything — and
    // buried it half through the floor (sim #1434). A sibling sim used
    // `height/2` and got away with it: same instruction, two strategies, coin
    // flip. This makes the `y: 0` the model already writes literally correct,
    // in the vocabulary it already reaches for, instead of adding a rule that
    // has to out-argue an idiom the schema itself taught.
    if (obj.seatOn === GROUND_SEAT_TARGET) {
      if (ramps.has(GROUND_SEAT_TARGET) || benches.has(GROUND_SEAT_TARGET)) {
        reportDiagnostic(
          `seat-ground-shadowed:${obj.id}`,
          `seatRiders: "${obj.id}" seats on "ground", which is RESERVED for the flat ` +
            `ground — but this sim also has a ${ramps.has(GROUND_SEAT_TARGET) ? 'ramp' : 'bench'} ` +
            `object with id "ground", which is therefore unreachable as a seatOn ` +
            `target. Rename that object.`,
        );
      }
      if (!hasBottomWall) {
        // Mirrors the grounded-container check: seat it anyway at y = 0 and say
        // so, rather than silently placing a body over empty space.
        reportDiagnostic(
          `seat-ground-no-bottom:${obj.id}`,
          `seatRiders: "${obj.id}" seats on the ground but environment.walls has no ` +
            `'bottom' — it is placed resting on y = 0 and will fall from there.`,
        );
      }
      // Unlike a ramp seat, ground seating does NOT set the angle — the ground
      // is flat, so an authored tilt is the author's business. It is honoured
      // in the extent instead: a rotated box reaches lower than height/2.
      const angleRad = (obj.angle ?? 0) * angleScale;
      out.push({ ...obj, y: GROUND_LEVEL + seatedCentreHeight(obj, angleRad, mirroredOnFlat(obj)) });
      continue;
    }

    // BENCH SEATING (R6 BN6, 2026-09-15). A bench is a flat synthesized
    // surface, so this is ground seating lifted to the bench's top face:
    // y derived from the collision shape (angle honoured in its reach, never
    // set — the ground precedent), x authored and clamped into the span
    // (SO4 — the CENTER clamps to the edge, so a rider can start right at a
    // table's lip and still be on it), no velocity seeding (nothing to aim
    // along on a flat surface — authored velocity stays world-frame).
    const bench = benches.get(obj.seatOn);
    if (bench) {
      reportSeatFrictionMasking(obj, bench.object.friction);
      const angleRad = (obj.angle ?? 0) * angleScale;
      const half = restingHalfExtent(obj.width, obj.height, angleRad);
      const { from, to, surfaceY } = bench.dims;
      let x = obj.x;
      if (x < from) x = from;
      else if (x > to) x = to;
      if (x !== obj.x) {
        reportDiagnostic(
          `seat-off-span:${obj.id}`,
          `seatRiders: "${obj.id}" at x=${obj.x} is past the "${obj.seatOn}" bench span ` +
            `[${from}, ${to}] — seated at the nearest edge (x=${x}). Remove seatOn to ` +
            `place it freely.`,
        );
      }
      // Lane clearance: a rider taller than the gap to the bench above it (over
      // this x) starts embedded in that slab — live config-state truth, and the
      // stacked-lanes idiom makes it the common mistake, so name it.
      for (const [otherId, other] of benches) {
        if (otherId === obj.seatOn) continue;
        const od = other.dims;
        if (x < od.from || x > od.to) continue;
        const slabBottom = od.surfaceY - od.thickness;
        if (slabBottom <= surfaceY) continue;
        const gap = slabBottom - surfaceY;
        if (gap < 2 * half) {
          reportDiagnostic(
            `bench-lane-clearance:${obj.id}`,
            `seatRiders: "${obj.id}" (extent ${Math.round(2 * half * 1e4) / 1e4}) is seated on ` +
              `"${obj.seatOn}" but bench "${otherId}" hangs only ${Math.round(gap * 1e4) / 1e4} ` +
              `above that surface at x=${x} — the rider starts inside the upper slab. ` +
              `Raise "${otherId}" (bench.y) or shorten the rider.`,
          );
        }
      }
      out.push({ ...obj, x, y: surfaceY + seatedCentreHeight(obj, angleRad, mirroredOnFlat(obj)) });
      continue;
    }

    const target = ramps.get(obj.seatOn);
    if (!target) {
      if (typeof obj.y === 'number') {
        reportDiagnostic(
          `seat-target-missing:${obj.id}`,
          `seatRiders: "${obj.id}" seats on "${obj.seatOn}", which is not a ramp or ` +
            `bench object in this sim — left un-seated at its authored y.`,
        );
        out.push(obj);
      } else {
        reportDiagnostic(
          `seat-target-missing:${obj.id}`,
          `seatRiders: "${obj.id}" seats on "${obj.seatOn}", which is not a ramp or ` +
            `bench object in this sim — dropped (no authored y to fall back to).`,
        );
      }
      continue;
    }

    reportSeatFrictionMasking(obj, target.object.friction);

    const pose = seatAtX(target, obj.x, seatedCentreHeight(obj, 0, false));
    if (pose.clamped) {
      reportDiagnostic(
        `seat-off-span:${obj.id}`,
        `seatRiders: "${obj.id}" at x=${obj.x} is past the "${obj.seatOn}" surface span — ` +
          `seated at the nearest edge (x=${pose.x}). Remove seatOn to place it freely.`,
      );
    }

    // Direction seeding (SO-C gate finding, 2026-08-06): a rider at rest
    // carries no direction, so a `velocity.magnitude` slider ("initial speed
    // along the incline") would launch it HORIZONTALLY — atan2(0,0) falls
    // back to +X. Rewrite an absent or cartesian-zero velocity as
    // polar-zero aimed DOWN-SLOPE (in the env angleUnit): the held-polar
    // seeding in JsonSimulation then launches the first magnitude drag along
    // the surface. An explicit polar author (any magnitude — including
    // {magnitude: 0, angle: …} for up-slope launches) and any non-zero
    // cartesian velocity are preserved untouched.
    const v = obj.velocity;
    const directionless =
      v === undefined || (!isPolarVector(v) && v.x === 0 && v.y === 0);
    const velocity = directionless
      ? { magnitude: 0, angle: downSlopeAngleRad(target) / angleScale }
      : v;

    // The derived tilt is emitted in the env angleUnit, like the seeded
    // velocity above: `angle` is an authored-unit field until scaleObjectToSI
    // converts it (2026-12-10).
    out.push({ ...obj, x: pose.x, y: pose.y, angle: pose.angle / angleScale, velocity });
  }

  return out;
}

/** Triangle params a control slider may drive. */
export type RampControlParam = 'angle' | 'rise' | 'run' | 'slopeLength';
const RAMP_PARAM_PRIORITY: RampControlParam[] = ['angle', 'rise', 'run', 'slopeLength'];

/**
 * Ramp-dimension sliders (2026-08-06): a slider bound to "ramp.angle" /
 * "ramp.rise" / "ramp.run" / "ramp.slopeLength" doesn't touch the physics
 * body — it overrides the authoring params AHEAD of the expansion seam, and
 * re-expansion does the rest (collider re-synthesis, rider re-seat, rider
 * velocity re-aim; the replay cache invalidates because control values are
 * in the frame-cache key).
 *
 * The companion rule — a triangle needs exactly two params, so an override
 * replaces its own param and keeps the FIRST AUTHORED param (in priority
 * angle > rise > run > slopeLength) that isn't the overridden one; all
 * others drop. The author therefore picks the slider's invariant by
 * choosing what to author: {angle, slopeLength} + an angle slider = a
 * fixed-length board being tilted (the classic tilt-until-slip µ demo);
 * {angle, rise} + a rise slider = a hill growing at fixed slope.
 */
export function applyRampControlOverrides(
  objects: ObjectConfig[],
  overrides: Record<string, Partial<Record<RampControlParam, number>>>,
): ObjectConfig[] {
  const ids = Object.keys(overrides);
  if (ids.length === 0) return objects;

  return objects.map((obj) => {
    const over = obj.ramp && overrides[obj.id];
    if (!over || !obj.ramp) return obj;
    const entries = (Object.entries(over) as [RampControlParam, number][]).filter(
      ([, v]) => typeof v === 'number' && Number.isFinite(v),
    );
    if (entries.length === 0) return obj;

    let params = obj.ramp;
    for (const [param, value] of entries) {
      const companion = RAMP_PARAM_PRIORITY.find(
        (p) => p !== param && params[p] !== undefined,
      );
      params = {
        ...params,
        angle: undefined,
        rise: undefined,
        run: undefined,
        slopeLength: undefined,
        [param]: value,
        ...(companion ? { [companion]: params[companion] } : {}),
      };
    }
    return { ...obj, ramp: params };
  });
}

export type BenchControlParam = 'y' | 'from' | 'to';

/**
 * A collapse guard leaves at least this fraction of the scene width of span,
 * so a slider can never drive a bench to zero or negative length.
 */
const MIN_BENCH_SPAN_FRACTION = 0.01;

/**
 * Bench-dimension sliders (R6 BN-D, 2026-12-03): the flat sibling of
 * `applyRampControlOverrides`. A slider bound to "bench.y" / "bench.from" /
 * "bench.to" never touches a physics body — the value overrides the authoring
 * param AHEAD of the expansion seam, makeBench re-synthesizes the slab, and
 * riders re-seat on the new surface. Invariant #13 is satisfied for free:
 * control values are already in JsonSimulation's frame-cache key.
 *
 * NO COMPANION RULE, unlike ramps — a triangle needs exactly two of four
 * interdependent params, but a bench's three are INDEPENDENT (surface height,
 * left end, right end), so an override simply replaces its own param and
 * leaves the rest alone. `thickness` is deliberately NOT slider-able: it is
 * cosmetic (the top surface stays at `bench.y` regardless), so a slider on it
 * would change the picture and teach nothing.
 *
 * TWO guards, because a slider can reach states authoring rarely does:
 *
 * - SPAN COLLAPSE. `makeBench` throws on `to <= from` (and the seam then drops
 *   the bench, taking its riders' seat target with it — a vanishing lane
 *   mid-drag). A moved end is therefore clamped to keep a minimum span, and
 *   the clamp is reported: live config-state truth, which is exactly the bus's
 *   ratified semantic.
 * - The `bench.y <= 0` case needs nothing here — `expandBenchObjects` checks
 *   it outside its cache, so dragging a height slider to the floor re-reports
 *   `bench-at-ground` on every expansion by construction.
 *
 * A moved end MATERIALIZES as an explicit value (a full-scene bench whose
 * `to` slider moves stops defaulting to the scene edge), the same reasoning as
 * the edit back-feed's move case: the slider said "this end, here".
 */
export function applyBenchControlOverrides(
  objects: ObjectConfig[],
  overrides: Record<string, Partial<Record<BenchControlParam, number>>>,
  sceneWidth: number,
): ObjectConfig[] {
  const ids = Object.keys(overrides);
  if (ids.length === 0) return objects;

  return objects.map((obj) => {
    const over = obj.bench && overrides[obj.id];
    if (!over || !obj.bench) return obj;
    const entries = (Object.entries(over) as [BenchControlParam, number][]).filter(
      ([, v]) => typeof v === 'number' && Number.isFinite(v),
    );
    if (entries.length === 0) return obj;

    const params = { ...obj.bench };
    for (const [param, value] of entries) params[param] = value;

    // Resolve the span against the factory's own defaults before guarding, so
    // a slider on one end of a full-scene bench is checked against the edge it
    // actually gets.
    const minSpan = sceneWidth * MIN_BENCH_SPAN_FRACTION;
    const from = params.from ?? 0;
    const to = params.to ?? sceneWidth;
    if (to - from < minSpan) {
      // Clamp whichever end the slider moved; if both moved, keep `from` and
      // push `to` out (the left end is the anchor a reader expects to hold).
      const movedTo = entries.some(([p]) => p === 'to');
      if (movedTo || !entries.some(([p]) => p === 'from')) {
        params.to = from + minSpan;
        params.from = from;
      } else {
        params.from = to - minSpan;
        params.to = to;
      }
      reportDiagnostic(
        `bench-span-collapsed:${obj.id}`,
        `applyBenchControlOverrides: a slider drove bench "${obj.id}" to a span of ` +
          `${(to - from).toFixed(4)} (from ${from} to ${to}), at or below the minimum ` +
          `${minSpan.toFixed(4)}. Clamped to [${params.from}, ${params.to}] so the bench ` +
          `still exists — raise the slider's min/max so a student cannot collapse it.`,
      );
    }

    return { ...obj, bench: params };
  });
}

/**
 * Edit back-feed — the INVERSE of the ramp pass, for EditOverlay commits
 * (SO-B drive finding 2026-08-06: resizing a ramp "didn't take" because the
 * commit wrote width/height and the next expansion's derived-wins reverted
 * them). For a `ramp`-field object, a handle-drag maps EXACTLY onto the
 * authoring params — the full-viewBox contract makes the AABB run × rise —
 * so a resize rewrites `ramp.run`/`ramp.rise` (dropping the now-stale
 * angle/slopeLength; the angle becomes derived) and a move rewrites only x
 * (y is grounded-derived; writing it would just earn the derived-wins
 * badge). Ordinary objects take the commit verbatim. Resize-vs-move is told
 * by comparing the committed box against the cached factory dims.
 */
export function applyEditCommitToObject(
  obj: ObjectConfig,
  partial: { x: number; y: number; width: number; height: number },
): ObjectConfig {
  const bench = obj.bench;
  if (bench) {
    // Bench (R6): the committed box IS the slab, so a resize rewrites the
    // span and thickness and re-derives the surface height from the box top;
    // a move translates the span and the surface height. A full-width bench
    // (no from/to) that is MOVED materializes explicit from/to — the drag
    // said "this span, here", and a scene-spanning slab has nowhere to go.
    const cached = benchCache.get(obj.id)?.result;
    const eps = 1e-6;
    const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
    const resized =
      !cached ||
      Math.abs(partial.width - cached.dims.length) > eps ||
      Math.abs(partial.height - cached.dims.thickness) > eps;
    if (!resized) {
      const dx = partial.x - cached.dims.centerX;
      const dy = partial.y - cached.dims.centerY;
      return {
        ...obj,
        bench: {
          ...bench,
          y: r4(bench.y + dy),
          from: r4(cached.dims.from + dx),
          to: r4(cached.dims.to + dx),
        },
      } as ObjectConfig;
    }
    return {
      ...obj,
      bench: {
        ...bench,
        y: r4(partial.y + partial.height / 2),
        thickness: r4(partial.height),
        from: r4(partial.x - partial.width / 2),
        to: r4(partial.x + partial.width / 2),
      },
    } as ObjectConfig;
  }

  // A container's width and height come from its params, so only the move is kept.
  if (obj.container) return { ...obj, x: partial.x, y: partial.y };

  if (!obj.ramp) return { ...obj, ...partial };

  const cached = rampCache.get(obj.id)?.result;
  const eps = 1e-6;
  const resized =
    !cached ||
    Math.abs(partial.width - cached.dims.run) > eps ||
    Math.abs(partial.height - cached.dims.rise) > eps;
  if (!resized) return { ...obj, x: partial.x };

  const { angle: _angle, slopeLength: _slopeLength, ...kept } = obj.ramp;
  void _angle;
  void _slopeLength;
  return {
    ...obj,
    x: partial.x,
    ramp: { ...kept, rise: partial.height, run: partial.width },
  };
}

/**
 * CHAPTER-SPLIT CHECK (ratified 2026-08-09, Bill — Notes_on_Applied_Forces_
 * Refactor.md "The chapter split"). `ObjectConfig.acceleration` is a KINEMATIC
 * STIPULATION: "this body accelerates at a", cause unmodelled, integrated
 * app-side on top of gravity (invariant #9). It exists for the kinematics
 * chapter, which physics teachers reach BEFORE Newton's laws — so a sim can
 * show constant acceleration without owing anyone a force story.
 *
 * That makes it silently surprising in a DYNAMICS scene. Motion it injects is
 * real — the finite difference sees it, so force-net renders m·a for it — but
 * NO component arrow explains it, because there is no force behind it. The
 * free-body diagram cannot close, and the discrepancy looks like a physics bug
 * rather than an authoring choice. Bill's framing: "unexpected if you don't
 * know it's there."
 *
 * So: not an error, not a drop, not a silent override — a BUS ENTRY, fired
 * when forceless acceleration shares a body with real forces. Gravity is
 * deliberately NOT a trigger: additivity over gravity is the field's ratified
 * contract (invariant #9) and the prompt already teaches the gravity
 * double-count separately. Triggers are the forces that put the scene in the
 * OTHER chapter: friction, air resistance, and (once it lands) applied force.
 *
 * Authored config state only, never runtime — the ratified bus semantic.
 */
/**
 * Magnitude of an authored vector in EITHER form. The seam's diagnostics run
 * pre-normalization, so every "is this field non-zero?" test has to survive a
 * polar authoring (velocity, acceleration and appliedForce all accept it).
 * Returns 0 for an absent field, which is what "not authored" means here.
 */
function vectorMagnitude(v: ObjectConfig['acceleration']): number {
  if (!v) return 0;
  return isPolarVector(v) ? Math.abs(v.magnitude) : Math.hypot(v.x, v.y);
}

/** Render an authored vector back in the form its author wrote it in. */
function describeVector(v: ObjectConfig['acceleration']): string {
  if (!v) return '(none)';
  return isPolarVector(v)
    ? `{magnitude: ${v.magnitude}, angle: ${v.angle}}`
    : `{x: ${v.x}, y: ${v.y}}`;
}

function checkChapterSplit(
  objects: ExpandedObjectConfig[],
  airResistanceEnabled: boolean,
): void {
  for (const obj of objects) {
    // Runs BEFORE scaleObjectToSI, so vectors here are still in the authoring
    // union — polar or cartesian. Compare magnitudes, never raw .x/.y (a polar
    // {magnitude, angle} has no .x, so the old component test read undefined
    // and silently never fired).
    const a = vectorMagnitude(obj.acceleration);
    if (a === 0) continue;

    const reasons: string[] = [];
    // Authored non-zero µ. Nothing runs Zod at runtime (invariant #1), so an
    // absent field really is absent — an explicit author, not a default.
    if ((obj.friction ?? 0) !== 0) reasons.push(`friction ${obj.friction}`);
    // dragCoefficient 0 is the documented per-body opt-out of air resistance.
    if (airResistanceEnabled && obj.dragCoefficient !== 0) reasons.push('air resistance');
    // The sharpest case of all (landed with applied-forces Phase 2): the body
    // carries BOTH a forceless kinematic stipulation and the named force that
    // its author probably meant to reach for instead.
    if (vectorMagnitude(obj.appliedForce) !== 0) reasons.push('an applied force');

    if (reasons.length === 0) continue;

    reportDiagnostic(
      `kinematic-acceleration-in-force-scene:${obj.id}`,
      `checkChapterSplit: "${obj.id}" authors acceleration ${describeVector(obj.acceleration)} ` +
        `(a forceless KINEMATIC stipulation, added on top of gravity) while also ` +
        `carrying ${reasons.join(' and ')}. The acceleration is applied as authored ` +
        `and shows up in force-net as m·a, but no force arrow accounts for it, so a ` +
        `free-body diagram on this body will NOT close. That is expected for a ` +
        `kinematics-chapter sim and surprising in a forces sim — ` +
        (vectorMagnitude(obj.appliedForce) !== 0
          ? `and this body ALREADY names its cause as appliedForce ` +
            `${describeVector(obj.appliedForce)}. The two superpose ` +
            `(a_total = a_authored + F/m), so the body accelerates faster than F/m ` +
            `predicts and the mass slider no longer tells the whole story. If the ` +
            `lesson is Newton's 2nd law, drop the acceleration and let the force ` +
            `do the work.`
          : `if you meant "a force pushes this", author appliedForce instead of ` +
            `the acceleration.`),
    );
  }
}

/**
 * FRICTION-SLIDER MASKING (scoped 2026-08-09, Bill — the friction-representation
 * hold's interim instrument, broadened).
 *
 * Both engines combine contact friction as MAX of the pair, so a friction
 * slider bound to object X is DEAD across [slider.min, µ_other] for any object
 * whose µ exceeds the slider's floor: the contact runs at the other body's µ
 * and the student's slider does nothing until it climbs past it. Not an error
 * — a silently deadened control, which is worse.
 *
 * This generalizes `seat-friction-masked` (seatRiders above), which only ever
 * covered the DECLARED seatOn contact pair and therefore missed every other
 * geometry — the case that actually bit us was a remix that raised a ramp's µ
 * to 0.6 over a slider-governed rider's 0.4.
 *
 * SCOPE (Bill's call): compare against EVERY other object in the sim, not just
 * static ones. We cannot know at config time which bodies will touch, and
 * guessing from geometry would be a contact inference the seam has no business
 * making. The rule this encodes is a dev-facing EXPECTATION instead — while
 * exploring forces, **the friction slider's value should be the operative µ for
 * all object interactions in the scene.** Anything that could override it is
 * worth surfacing, and the broad net deliberately sets the stage for the
 * pair-friction discussion rather than pre-empting it.
 *
 * Config-state truth only, never runtime — the ratified bus semantic. A slider
 * DRAG does not re-evaluate this (matching seat-friction-masked).
 */
export function checkFrictionSliderMasking(
  objects: ExpandedObjectConfig[],
  controls: readonly ControlConfig[],
): void {
  for (const c of controls) {
    if (c.type !== 'slider' || c.property !== 'friction') continue;

    const floor = c.min;
    const offenders = objects
      .filter((o) => o.id !== c.targetObj && (o.friction ?? 0) > floor)
      .map((o) => ({ id: o.id, mu: o.friction as number }))
      .sort((a, b) => b.mu - a.mu);
    if (offenders.length === 0) continue;

    const highest = offenders[0].mu;
    // µ ≥ slider max means the control is inert across its ENTIRE range, not
    // merely floored — worth saying differently, it reads as a broken sim.
    const whollyDead = highest >= c.max;
    const list = offenders.map((o) => `"${o.id}" (µ ${o.mu})`).join(', ');

    reportDiagnostic(
      `friction-slider-masked:${c.targetObj}`,
      `checkFrictionSliderMasking: the "${c.label}" slider drives friction on ` +
        `"${c.targetObj}" over [${c.min}, ${c.max}], but ${list} ` +
        `${offenders.length === 1 ? 'carries' : 'carry'} a higher µ. Engines take ` +
        `the MAX of a contact pair, so ` +
        (whollyDead
          ? `this slider does NOTHING anywhere in its range — every contact with ` +
            `those bodies runs at µ = ${highest}.`
          : `the slider is dead from ${c.min} to ${highest}: below ${highest} the ` +
            `contact still runs at µ = ${highest}.`) +
        ` For the slider to be the operative µ for all interactions, author the ` +
        `other objects' friction as 0 and put µ only on "${c.targetObj}".`,
    );
  }
}

/**
 * A SLIDER OVERRIDES THE VALUE WRITTEN ON THE OBJECT (2026-12-11, VM findings
 * O1 and O10).
 *
 * When a slider drives a property, the run starts from the slider's
 * `defaultValue`, not from the object's own value, wherever either sits in
 * the JSON. That is the rule, not a fault, but it is invisible in the file:
 * remix R7 changed a ramp from 30 to 45 degrees, left the slider at 30, and
 * the sim did not change. This says so whenever the two disagree, so a JSON
 * author (and the VM, which reads the console) can see which one wins.
 *
 * Reported only when the object WRITES the property: a slider on a property
 * the object leaves to its default is the normal way to author one. Skipped
 * for `position.*` on a seated object, whose position is derived by the seat
 * and never the author's number (every "drop a ball" sim would fire).
 *
 * `authoredObjects` is the config as written, before slider overrides reach
 * the ramp and bench params; `expanded` is the seam's output for body values.
 * Config-state truth only: a slider DRAG does not re-evaluate this.
 */
export function checkSliderOverrides(
  authoredObjects: readonly ObjectConfig[],
  expanded: readonly ExpandedObjectConfig[],
  controls: readonly ControlConfig[],
  lengthScale: number,
  angleScale: number,
): void {
  for (const c of controls) {
    if (c.type !== 'slider' || !c.property || typeof c.defaultValue !== 'number') continue;
    const authoredObj = authoredObjects.find((o) => o.id === c.targetObj);
    if (!authoredObj) continue;

    let written: number | undefined;
    if (isExpansionControlProperty(c.property)) {
      const [family, param] = c.property.split('.');
      const params = (authoredObj as unknown as Record<string, unknown>)[family];
      const raw = params && typeof params === 'object' ? (params as Record<string, unknown>)[param] : undefined;
      written = typeof raw === 'number' ? raw : undefined;
    } else {
      const base = c.property.split('.')[0];
      const field = base === 'position' ? (c.property === 'position.x' ? 'x' : 'y') : base;
      if ((authoredObj as unknown as Record<string, unknown>)[field] === undefined) continue;
      if (base === 'position' && authoredObj.seatOn) continue;
      const exp = expanded.find((o) => o.id === c.targetObj);
      if (!exp) continue;
      written = authoredControlValue(
        scaleObjectToSI(exp, lengthScale, angleScale), c.property, lengthScale, angleScale,
      );
    }
    if (written === undefined || !Number.isFinite(written)) continue;
    const tolerance = 1e-6 * Math.max(1, Math.abs(written), Math.abs(c.defaultValue));
    if (Math.abs(written - c.defaultValue) <= tolerance) continue;

    reportDiagnostic(
      `slider-overrides:${c.targetObj}.${c.property}`,
      `checkSliderOverrides: the "${c.label}" slider starts ${c.property} of "${c.targetObj}" ` +
        `at ${c.defaultValue}, but the object is written with ${Number(written.toPrecision(6))}. ` +
        `The slider wins: the simulation starts from ${c.defaultValue}. To change the starting ` +
        `value, change the slider's defaultValue.`,
    );
  }
}

/**
 * FORCE-CONTROL TARGET (T1 of the 2026-08-14 drive register — the sled sims).
 *
 * Sims #1433/#1434 authored `appliedForce` on the SLED but bound the force
 * and angle sliders to the PERSON, who was `isStatic`. Static bodies are
 * zeroed in handleUpdate and skipped in handlePreStep, so those writes went
 * nowhere — and because the slider's defaultValue happened to equal the
 * authored magnitude, the sim looked right until a student dragged. The prompt
 * now teaches the agent/patient rule (the slider targets the body that CARRIES
 * the force); this is the thing that DETECTS a violation.
 *
 * Two shapes, both config-state truth (the bus semantic):
 *  - the target is static: an `appliedForce.*` or `acceleration.*` slider on a
 *    static body is a no-op for as long as it stays static (an `isStatic`
 *    toggle could revive it at runtime, but that is a runtime event, and the
 *    authored state is what we report on);
 *  - the target carries no authored `appliedForce` while ANOTHER object does —
 *    the agent-not-patient shape. A force slider on a body with no authored
 *    force is fine on its own (the slider creates the force); it is the
 *    presence of the force on a sibling that marks the likely mis-target.
 * Unknown target ids are reported too: nothing downstream throws on them (the
 * write just finds no body), which is exactly the silent kind.
 */
export function checkForceControlTarget(
  objects: ExpandedObjectConfig[],
  controls: readonly ControlConfig[],
): void {
  const byId = new Map(objects.map((o) => [o.id, o]));
  const forceCarriers = objects
    .filter((o) => vectorMagnitude(o.appliedForce) !== 0)
    .map((o) => o.id);

  for (const c of controls) {
    if (c.type !== 'slider') continue;
    const isForce = c.property.startsWith('appliedForce.');
    const isAccel = c.property.startsWith('acceleration.');
    if (!isForce && !isAccel) continue;

    const target = byId.get(c.targetObj);
    if (!target) {
      reportDiagnostic(
        `force-control-unknown-target:${c.targetObj}`,
        `checkForceControlTarget: the "${c.label}" slider (${c.property}) targets ` +
          `"${c.targetObj}", which is not an object in this sim. The slider writes ` +
          `to nothing and nothing moves.`,
      );
      continue;
    }

    if (target.isStatic) {
      reportDiagnostic(
        `force-control-static-target:${c.targetObj}`,
        `checkForceControlTarget: the "${c.label}" slider (${c.property}) targets ` +
          `"${c.targetObj}", which is isStatic. Static bodies ignore applied forces ` +
          `and accelerations, so this slider does NOTHING — the sim looks fine until ` +
          `a student drags it. ` +
          (forceCarriers.length > 0
            ? `The force in this scene is authored on ${forceCarriers.map((id) => `"${id}"`).join(', ')}; ` +
              `bind the slider to the body that CARRIES the force (the one being pushed), ` +
              `not the one doing the pushing.`
            : `Bind it to the dynamic body that should move.`),
      );
      continue;
    }

    if (isForce && vectorMagnitude(target.appliedForce) === 0) {
      const others = forceCarriers.filter((id) => id !== c.targetObj);
      if (others.length === 0) continue;
      reportDiagnostic(
        `force-control-agent-not-patient:${c.targetObj}`,
        `checkForceControlTarget: the "${c.label}" slider (${c.property}) targets ` +
          `"${c.targetObj}", which authors no appliedForce, while ` +
          `${others.map((id) => `"${id}"`).join(', ')} ${others.length === 1 ? 'does' : 'do'}. ` +
          `The slider will push "${c.targetObj}" (a second, separate force) and leave the ` +
          `authored force untouched — probably the agent/patient mix-up: the slider ` +
          `belongs on the body that carries the force, not the one applying it.`,
      );
    }
  }
}

/**
 * Surface-dimension sliders pointed at the wrong object (R6 BN-D, 2026-12-03).
 *
 * `applyRampControlOverrides` and `applyBenchControlOverrides` both no-op when
 * the target carries no `ramp` / `bench` field — correct, but SILENT, which is
 * the same failure class as the µ slider that wrote to nothing before the
 * friction accessor existed and `body.mass = X` before the Rapier setter was
 * fixed. The slider renders, the student drags it, and the scene does not move.
 * The bus is the right home: live config-state truth, with an actionable fix.
 *
 * Covers ramps as well as benches, since the hole predates the bench pass.
 */
export function checkSurfaceControlTarget(
  objects: ExpandedObjectConfig[],
  controls: readonly ControlConfig[],
): void {
  const byId = new Map(objects.map((o) => [o.id, o]));
  const surfacesOfKind = (kind: 'ramp' | 'bench') =>
    objects.filter((o) => o[kind] !== undefined).map((o) => o.id);

  for (const c of controls) {
    if (c.type !== 'slider') continue;
    const kind = c.property.startsWith('ramp.')
      ? 'ramp'
      : c.property.startsWith('bench.')
        ? 'bench'
        : null;
    if (!kind) continue;

    const target = byId.get(c.targetObj);
    if (!target) {
      reportDiagnostic(
        `surface-control-unknown-target:${c.targetObj}`,
        `checkSurfaceControlTarget: the "${c.label}" slider (${c.property}) targets ` +
          `"${c.targetObj}", which is not an object in this sim. The slider changes ` +
          `nothing.`,
      );
      continue;
    }
    if (target[kind] === undefined) {
      const candidates = surfacesOfKind(kind);
      reportDiagnostic(
        `surface-control-wrong-target:${c.targetObj}`,
        `checkSurfaceControlTarget: the "${c.label}" slider (${c.property}) targets ` +
          `"${c.targetObj}", which has no \`${kind}\` field, so the override is ` +
          `dropped and the slider does NOTHING. ` +
          (candidates.length > 0
            ? `Point it at ${candidates.map((id) => `"${id}"`).join(', ')} — the ${kind} ` +
              `object${candidates.length === 1 ? '' : 's'} in this scene.`
            : `There is no ${kind} object in this scene to point it at.`),
      );
    }
  }
}

/**
 * The ABSOLUTE geometric check: objects with no visible pixels at t = 0.
 *
 * Every other geometric diagnostic here is relational (rider vs. span, bench
 * vs. bench, bench vs. ground), so a scene authored in a coordinate space that
 * does not exist passed silently until now — the 2026-12-04 remix specimens put
 * a 44 m bench and its rider into a 25 m scene and the bus was empty. Geometry
 * and wording both live in `offCanvas.ts`, shared with the on-canvas marker and
 * the notice strip, so the badge and the picture cannot disagree.
 *
 * Reports ENTIRELY off-canvas only; see that module for why "partly" is
 * deliberately silent.
 */
export function checkOffCanvas(
  objects: ExpandedObjectConfig[],
  sceneWidth: number,
  sceneHeight: number,
  unitLabel = 'units',
): void {
  const offCanvas = findOffCanvasObjects(objects, sceneWidth, sceneHeight);
  for (const o of offCanvas) {
    reportDiagnostic(
      `off-canvas:${o.id}`,
      `checkOffCanvas: ${describeOffCanvas(o, unitLabel)}, so it is entirely ` +
        `outside the ${r2(sceneWidth)} × ${r2(sceneHeight)} ${unitLabel} scene and ` +
        `nothing of it is visible. Either move it inside the scene, or lower ` +
        `environment.pixelsPerUnit to make the scene cover more ground.`,
    );
  }
}

/** Local display rounding for the message above. */
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * A surface never mirrors (D-F2 item 1, landed 2026-12-09): `resolveMirrored`
 * ignores an authored `facing` on a ramp or bench, because the surface's
 * orientation is already stated by `highSide` / `from`–`to` and its riders are
 * posed from that. This says so on the bus rather than ignoring it silently —
 * the `ramp-derived-wins:` precedent. Any explicit value is reported, `"right"`
 * included: it changes nothing today, but it is still a second statement the
 * runtime is not reading.
 */
export function checkFacingIgnored(objects: ExpandedObjectConfig[]): void {
  for (const obj of objects) {
    const kind = obj.ramp ? 'ramp' : obj.bench ? 'bench' : null;
    if (!kind || (obj.facing !== 'left' && obj.facing !== 'right')) continue;
    reportDiagnostic(
      `facing-ignored:${obj.id}`,
      `checkFacingIgnored: ${kind} "${obj.id}" authors facing: "${obj.facing}", ` +
        `which is ignored — a ${kind} never mirrors, because its riders are posed ` +
        `from ${kind === 'ramp' ? '`ramp.highSide`' : '`bench.from` / `bench.to`'}. ` +
        (kind === 'ramp'
          ? 'To slope it the other way, change `ramp.highSide`. '
          : '') +
        `Remove the facing field.`,
    );
  }
}

/**
 * Cross-rung disagreement (D-F2 item 3, landed 2026-12-09): when facing is
 * left to `auto` and two AUTHORED motion fields point opposite ways — velocity
 * left, `appliedForce` right, say, which is a body slowing down — the higher
 * rung still decides (velocity is the better proxy for which way a thing is
 * going), but the disagreement is reported instead of resolved silently.
 *
 * Only cases where the ladder actually decides are checked: an explicit
 * `facing` is the author's word, and surfaces, containers and the opt-out list
 * never auto-face. The ramp-seeded velocity is never one side of a
 * disagreement, because nobody wrote it (`seeded`, from expandObjects).
 */
export function checkFacingDisagreement(
  objects: ExpandedObjectConfig[],
  angleScale: number,
  seeded: ReadonlySet<string>,
): void {
  for (const obj of objects) {
    if ((obj.facing ?? 'auto') !== 'auto') continue;
    if (obj.ramp || obj.bench || obj.container || NON_FLIPPING_SPRITES.has(obj.svg)) continue;
    const rungs = facingRungs(obj, angleScale, seeded.has(obj.id)).filter((r) => r.rung !== 'seed');
    if (rungs.length < 2) continue;
    const [winner, ...rest] = rungs;
    const against = rest.filter((r) => Math.sign(r.heading) !== Math.sign(winner.heading));
    if (against.length === 0) continue;
    const side = (h: number) => (h < 0 ? 'left' : 'right');
    reportDiagnostic(
      `facing-disagree:${obj.id}`,
      `checkFacingDisagreement: "${obj.id}" faces ${side(winner.heading)} because its ` +
        `${winner.rung} points ${side(winner.heading)}, but its ` +
        against.map((r) => `${r.rung} points ${side(r.heading)}`).join(' and its ') +
        `. Fine for a body that is slowing down or turning around; if it should ` +
        `face the other way, set facing: "${side(-winner.heading)}".`,
    );
  }
}

/**
 * The seam entry point — JsonSimulation calls this (post dedupeObjectIds)
 * instead of expandContainerObjects directly. Ordinary complete objects pass
 * through all three passes untouched.
 */
/**
 * Pass 0 (2026-12-11): fill in a vector that was authored with a piece missing
 * (`velocity: {x: 10}`), so every pass below, and the SI seam after them, sees
 * a whole vector. Rules and reasons: `completeVector` in unitConversion.ts.
 * An object whose vectors are whole is returned by reference. Derived only:
 * the config the user sees in Tweak JSON is not rewritten.
 */
const VECTOR_FIELDS = ['velocity', 'acceleration', 'appliedForce'] as const;

function completePartialVectors(objects: ObjectConfig[]): ObjectConfig[] {
  return objects.map((obj) => {
    let out = obj;
    for (const field of VECTOR_FIELDS) {
      const { vector, missing } = completeVector(obj[field]);
      if (missing.length === 0) continue;
      reportDiagnostic(
        `partial-vector:${obj.id}.${field}`,
        `expandObjects: "${obj.id}" authors ${field} as ${JSON.stringify(obj[field])}, ` +
          `with no ${missing.join(' or ')}. Read as ${JSON.stringify(vector)}: ` +
          `a missing part of a vector counts as 0.`,
      );
      out = { ...out, [field]: vector };
    }
    return out;
  });
}

export function expandObjects(
  authoredObjects: ObjectConfig[],
  env: ObjectExpansionEnv,
): ExpandedObjectConfig[] {
  const objects = completePartialVectors(authoredObjects);
  const ramped = expandRampObjects(objects, env.angleScale);
  const benched = expandBenchObjects(ramped.objects, env.sceneWidth);
  const complete = expandContainerObjects(benched.objects, env);
  const seated = seatRiders(
    complete, ramped.ramps, benched.benches, env.angleScale, env.hasBottomWall,
  );
  // Facing pass (2026-12-05). Must run AFTER seatRiders, which seeds a
  // directionless ramp rider with `{magnitude: 0, angle: downSlopeAngleRad}` —
  // the only place that rider's direction exists. And it must run HERE rather
  // than below the SI boundary, because `scaleObjectToSI` turns that
  // zero-magnitude polar value into `{x: 0, y: 0}` and destroys the angle.
  // See `src/lib/facing.ts` for the full ordering argument.
  //
  // A seeded velocity is GIST's inference, not the author's, and ranks below
  // the force rungs (see `facingRungs`). seatRiders keeps the authored velocity
  // by REFERENCE whenever it does not seed, so a changed reference is exactly
  // "seeded" — no marker field needed on the expanded object.
  const authoredVelocity = new Map(complete.map((o) => [o.id, o.velocity]));
  const seeded = new Set(
    seated.filter((o) => o.velocity !== authoredVelocity.get(o.id)).map((o) => o.id),
  );
  const faced = seated.map((obj) => ({
    ...obj,
    mirrored: resolveMirrored(obj, env.angleScale, seeded.has(obj.id)),
  }));

  // Run last, on settled ids and derived geometry, and mutate nothing — pure
  // authoring checks. Off-canvas must come after seating: a rider's y is
  // derived there, so checking earlier would judge a placeholder. Facing is
  // mirror-invariant for both checks (an AABB is unchanged by a mirror), so
  // their position in this order relative to the facing pass is free.
  checkChapterSplit(faced, env.airResistanceEnabled);
  checkFacingIgnored(faced);
  checkFacingDisagreement(faced, env.angleScale, seeded);
  // At the controls' DEFAULT positions: a position slider decides where its
  // object starts, so that is the scene this config describes.
  checkOffCanvas(
    atControlPositions(faced, env.controls ?? [], {}),
    env.sceneWidth,
    env.sceneHeight,
    env.unitLabel,
  );
  return faced;
}
