/**
 * Sprite facing — which way a chiral sprite points at t = 0 (2026-12-05).
 *
 * WHY THIS EXISTS. Every sprite in the library is drawn facing RIGHT (Bill's
 * authoring convention, asserted 2026-12-05 — he authored all 246). So an
 * object whose motion is leftward renders backwards: a `truck` with
 * `velocity.x: -8` drives in reverse, visibly, before the sim even starts.
 * This resolves a facing from the authored config and mirrors BOTH the sprite
 * and its collider about the body's own vertical axis.
 *
 * ONE SITE, TWO CONSUMERS. `resolveMirrored` is called once per object at the
 * expansion seam; the result rides on `ExpandedObjectConfig.mirrored` and is
 * read by the sprite draw (`visuals/Renderable.ts`, `ctx.scale(-1, 1)`) and by
 * the collider build (`scaleManifestColliderToShape`, `mirrorX`). Picture and
 * physics cannot disagree because there is one boolean, not two mirrored
 * artifacts — the lesson from how Scratch does this (see below), and the same
 * discipline as invariant #14's drag precedent.
 *
 * T = 0 ONLY, AND DELIBERATELY SO. The mirror is baked at body creation. It is
 * never re-evaluated mid-run, because mirroring a collider while the solver is
 * running would (a) change trajectories as a function of runtime state, which
 * cannot be represented in the frame-cache key (invariant #13), and (b) inject
 * unmodelled impulses as the body reshaped itself (invariant #14). A live
 * flip-on-reversal is a separate, DISPLAY-ONLY feature; see the notes.
 *
 * WHAT THE AUTHORED SIGNAL ACTUALLY IS — the load-bearing subtlety. Reading
 * `velocity.x` is WRONG, and wrong in the worst way: silently correct for the
 * default ramp and silently broken for the mirrored one. Two reasons:
 *
 *   1. Invariant #10's polar hazard — this seam runs UPSTREAM of `vectorToSI`,
 *      so a `{magnitude, angle}` author has no `.x` here at all.
 *   2. Worse, and specific to ramps: `seatRiders` SEEDS a directionless rider
 *      with `{magnitude: 0, angle: downSlopeAngleRad}` (objectExpansion.ts,
 *      SO-C gate finding 2026-08-06, so a magnitude slider launches along the
 *      incline instead of horizontally). The magnitude is ZERO, so every
 *      component form reads 0 — but the ANGLE carries the direction. GIST
 *      manufactures that polar form itself, so on ramp sims the polar case is
 *      guaranteed, not occasional.
 *
 * Hence `authoredHeadingX`: a signed x-heading read from EITHER form, which
 * takes the angle's cosine regardless of magnitude. That is what makes
 * `highSide: 'left'` → faces right and `highSide: 'right'` → faces left fall
 * out of the ramp geometry for free, with no ramp-specific code here.
 *
 * It also means the existing up-slope launch idiom (an explicit
 * `{magnitude: 0, angle: …}` aimed uphill, which `seatRiders` preserves
 * untouched) ALREADY declares a facing. No new field was needed for it.
 *
 * Note the ordering constraint this creates, which runs the opposite way from
 * the usual advice: facing must be derived AFTER `seatRiders` (to see the
 * seeded angle) but BEFORE `scaleObjectToSI` (which turns
 * `{magnitude: 0, angle: θ}` into `{x: 0, y: 0}` and DESTROYS the angle).
 *
 * WHY NOT DERIVE THE COLLIDER FROM THE ARTWORK, AS SCRATCH DOES. Scratch has
 * no authored colliders: `Silhouette.isTouchingNearest` samples the rendered
 * costume's alpha channel, and the flip lives in the drawable's model matrix,
 * so hit-testing inverse-transforms the query point and mirroring is free and
 * exact. Elegant, and unavailable to us: per-pixel testing yields a boolean,
 * never a contact manifold with a normal, so it cannot feed a rigid-body
 * solver (Scratch has no contacts, friction, restitution, mass or inertia at
 * all — its own wiki warns the approach is "finicky and inaccurate...
 * particularly when applied to physics engines"). We copy the discipline, not
 * the mechanism.
 */

import { isPolarVector } from './unitConversion';
import type { ExpandedObjectConfig, Vector2DInput } from '../schemas/simulation';

/** Authored facing intent. `'auto'` derives from the config; the rest pin it. */
export type Facing = 'auto' | 'left' | 'right';

/**
 * The library's native facing. Every sprite is authored pointing +X, so
 * "mirrored" and "facing left" are the same statement.
 */
export const NATIVE_FACING: Facing = 'right';

/**
 * Sprites that must never AUTO-flip, because a mirror writes their numerals or
 * letters backwards.
 *
 * These are the manifest's `mirrorable: false` entries as of manifest v3 (18
 * names), COPIED BY HAND on 2026-12-15. GIST does not read the field yet:
 * that, and making it a hard override of an explicit `facing`, is SG3 in
 * `SVG_Generator_Open_Items.md`, planned for after the MVP. Until then an
 * explicit `facing` on the object still overrides this list, and
 * `scripts/facing/verify.ts` fails when the list and the manifest's
 * `mirrorable: false` names differ in either direction.
 *
 * `arrow` was here until 2026-12-15 and is not now (Bill): it is
 * `mirrorable: true`, and an arrow shot to the left should point left. With
 * no motion to read it still faces right, like every sprite.
 *
 * Chirally NEUTRAL sprites (balls, boxes, blocks) are deliberately absent:
 * mirroring them is invisible, so they need no opt-out. Only sprites where a
 * mirror would be actively WRONG belong here.
 */
export const NON_FLIPPING_SPRITES: ReadonlySet<string> = new Set([
  'alarm_clock',
  'large_analog_clock_face',
  'milk_carton',
  // billiard_ball_1 to billiard_ball_15
  ...Array.from({ length: 15 }, (_, i) => `billiard_ball_${i + 1}`),
]);

/** Below this, a heading is treated as carrying no horizontal intent. */
const HEADING_EPS = 1e-9;

/**
 * Signed x-heading of an authored vector, or `undefined` for "no horizontal
 * intent". Handles BOTH authoring forms, which is the whole point — see the
 * module header.
 *
 * For the polar form the MAGNITUDE IS IGNORED and only the angle is read. That
 * is not a shortcut: a ramp-seated rider at rest is `{magnitude: 0, angle:
 * downslope}`, so the angle is the only place the direction exists. A vertical
 * launch (`angle: 90`) correctly yields `undefined` — no horizontal intent, at
 * any magnitude.
 *
 * `angleScale` is the env angleUnit → radians multiplier
 * (`angleUnitToRadians(env.angleUnit)`), the same one the seam passes
 * everywhere else.
 */
export function authoredHeadingX(
  v: Vector2DInput | undefined,
  angleScale: number,
): number | undefined {
  if (!v) return undefined;
  if (isPolarVector(v)) {
    const hx = Math.cos(v.angle * angleScale);
    return Math.abs(hx) < HEADING_EPS ? undefined : hx;
  }
  if (typeof v.x !== 'number' || !Number.isFinite(v.x)) return undefined;
  return Math.abs(v.x) < HEADING_EPS ? undefined : v.x;
}

/**
 * Should this object's sprite and collider be mirrored?
 *
 * Priority ladder, highest first:
 *   0. a SURFACE (`ramp` or `bench`) never mirrors, whatever it authors
 *   1. explicit `facing: 'left' | 'right'` — the author's word, final
 *   2. a CONTAINER, and the opt-out list (auto only) — never auto-face
 *   3. authored `velocity` direction — covers moving objects and up-slope
 *      launches (an authored `{magnitude: 0, angle}` IS authored)
 *   4. `appliedForce`, then `acceleration` — a body at rest about to be pushed
 *   4½. the down-slope velocity `seatRiders` SEEDS into a ramp rider that
 *      authored none — how a rider at rest on a ramp faces down-slope
 *   5. native facing (right)
 *
 * Rungs 3–4 all read through `authoredHeadingX`, so every one of them is
 * polar-safe. Rung 4's order matches the chapter order: `appliedForce` is the
 * dynamics cause, `acceleration` the kinematic stipulation.
 *
 * Rungs 0 and 2's container half are D-F2 (Notes_on_Facing_Refactor.md,
 * decided 2026-12-06, landed 2026-12-09):
 *  - A surface's orientation is already stated by `highSide` (ramp) or
 *    `from`/`to` (bench), and its riders are posed from THAT. Mirroring the
 *    surface would flip the incline under riders posed for the original — the
 *    measured F38 failure: a 60° tilt mismatch and 0.19 m of interpenetration
 *    at t = 0. So an authored `facing` on a surface is ignored, and
 *    `checkFacingIgnored` in objectExpansion.ts reports it.
 *  - A container's `walls` side is a world-frame statement, so `auto` must not
 *    overrule it: a `walls: "right"` wagon moving left would otherwise end up
 *    with its wall at the front. An EXPLICIT `facing` still wins, by Bill's
 *    call 2026-12-09: teachers read and edit the JSON, and to them a container
 *    is just another object, so the same affordance should work on it.
 */
export function resolveMirrored(
  obj: Pick<
    ExpandedObjectConfig,
    'svg' | 'facing' | 'velocity' | 'appliedForce' | 'acceleration' | 'ramp' | 'bench' | 'container'
  >,
  angleScale: number,
  /** True when `velocity` was seeded by `seatRiders`, not authored. See `facingRungs`. */
  velocitySeeded = false,
): boolean {
  if (obj.ramp || obj.bench) return false;

  const facing = obj.facing ?? 'auto';
  if (facing === 'left') return true;
  if (facing === 'right') return false;

  if (obj.container) return false;
  if (NON_FLIPPING_SPRITES.has(obj.svg)) return false;

  const heading = facingRungs(obj, angleScale, velocitySeeded)[0]?.heading;
  return heading !== undefined && heading < 0;
}

/** Which inference rung supplied a heading. `seed` = the ramp-seeded velocity. */
export type FacingRung = 'velocity' | 'appliedForce' | 'acceleration' | 'seed';

/**
 * The inference rungs that carry a horizontal heading for this object, in
 * priority order (rungs 3–4 of the ladder above, then the seed). The first
 * entry decides `resolveMirrored`; `checkFacingDisagreement` compares them.
 *
 * THE SEED RANKS LAST (Bill, 2026-12-09, option A). `seatRiders` writes a
 * down-slope `{magnitude: 0, angle}` into a ramp rider that authored no
 * velocity, so that a magnitude slider launches along the incline. That value
 * is GIST's inference, not the author's statement, and treating it as
 * authored made a cart pushed UP-slope by `appliedForce` face down-slope —
 * the same confidently-wrong answer card A1 kept the force rungs to prevent.
 * So an author's force or acceleration outranks the seed, and the seed still
 * decides when nothing else was said (the F15/F16 ramp pair is unchanged).
 */
export function facingRungs(
  obj: Pick<ExpandedObjectConfig, 'velocity' | 'appliedForce' | 'acceleration'>,
  angleScale: number,
  velocitySeeded: boolean,
): { rung: FacingRung; heading: number }[] {
  const candidates: [FacingRung, number | undefined][] = [
    ['velocity', velocitySeeded ? undefined : authoredHeadingX(obj.velocity, angleScale)],
    ['appliedForce', authoredHeadingX(obj.appliedForce, angleScale)],
    ['acceleration', authoredHeadingX(obj.acceleration, angleScale)],
    ['seed', velocitySeeded ? authoredHeadingX(obj.velocity, angleScale) : undefined],
  ];
  return candidates
    .filter((c): c is [FacingRung, number] => c[1] !== undefined)
    .map(([rung, heading]) => ({ rung, heading }));
}
