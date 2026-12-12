import type { ExpandedObjectConfig, Vector2D, Vector2DInput, PolarVector2D } from '../schemas/simulation';

/**
 * Supported unit types for the simulation. These are display labels only —
 * physics always runs in SI internally regardless of this setting.
 */
export type UnitType = 'm' | 'cm' | 'km' | 'ft' | 'in';

/**
 * Display units for ANGLE quantities (e.g. "velocity.angle"). Angle is its own
 * display-unit family, parallel to length: physics runs in radians internally
 * (matches atan2 and the engines), and these are the surface representations a
 * physics curriculum reaches for. See Notes_on_Vector_Representation_Refactor.md
 * → "Design update — angle is its own display-unit family".
 */
export type AngleUnit = 'deg' | 'rad' | 'rot';

export const UNIT_LABELS: Record<UnitType, string> = {
  m: 'meters',
  cm: 'centimeters',
  km: 'kilometers',
  ft: 'feet',
  in: 'inches',
};

export const UNIT_ABBREV: Record<UnitType, string> = {
  m: 'm',
  cm: 'cm',
  km: 'km',
  ft: 'ft',
  in: 'in',
};

/**
 * Scale factor to convert a value in the given user unit to SI meters.
 * Physics always runs in SI internally; config values (which are declared in
 * `environment.unit`) are multiplied by this at the boundary.
 */
export const UNIT_TO_METERS: Record<UnitType, number> = {
  m: 1,
  cm: 0.01,
  km: 1000,
  ft: 0.3048,
  in: 0.0254,
};

export function unitToMeters(unit: UnitType): number {
  return UNIT_TO_METERS[unit];
}

/**
 * Radians per one of the given display unit. Mirrors UNIT_TO_METERS for the
 * angle family (config value × factor = SI radians; SI radians ÷ factor =
 * display value). 1 rotation = 1 full turn = 2π rad.
 */
export const ANGLE_TO_RADIANS: Record<AngleUnit, number> = {
  deg: Math.PI / 180,
  rad: 1,
  rot: 2 * Math.PI,
};

export function angleUnitToRadians(unit: AngleUnit): number {
  return ANGLE_TO_RADIANS[unit];
}

/**
 * The scale factor for a bound property path at the config/UI boundary, i.e.
 * the number such that `siValue = displayValue × scale` and
 * `displayValue = siValue ÷ scale`. There are two SI bases:
 *
 *   - ANGLE family (paths ending in `.angle`, and the bare `angle` of an
 *     object's orientation, since 2026-12-10) → radians; scale = `angleScale`.
 *   - LENGTH family (position / velocity / acceleration components and their
 *     `.magnitude`, which are length or length-per-time) → meters; scale =
 *     `lengthScale`.
 *   - everything else is dimensionless → scale = 1.
 *
 * The `.angle` check comes first so `velocity.angle` is scaled by the angle
 * family, not the length prefix it happens to share. This is what prevents an
 * angle from being silently multiplied by the length unit factor on cm/ft/in/km
 * sims. Pass `lengthScale = unitToMeters(env.unit)` and
 * `angleScale = angleUnitToRadians(env.angleUnit)`.
 */
export function unitScaleFor(
  path: string,
  lengthScale: number,
  angleScale: number,
): number {
  if (path === 'angle' || path.endsWith('.angle')) return angleScale;
  if (
    path.startsWith('position.') ||
    path.startsWith('velocity.') ||
    path.startsWith('acceleration.') ||
    // Force carries a length dimension (N = kg·m/s²); mass does not. Scaling it
    // with the length unit is what keeps F = m·a true in authored numbers.
    path.startsWith('appliedForce.') ||
    // The READ-ONLY force kinds, readable by the same names they are drawn by
    // (`force-net.magnitude`, `force-friction.x`, …) since 2026-08-14. Same
    // dimension as `appliedForce`, so the same scale — and a `force-*` readout
    // therefore agrees with an `appliedForce` readout on the same body in a
    // non-metre sim, which is the whole point of scaling either of them.
    path.startsWith('force-')
  ) {
    return lengthScale;
  }
  return 1;
}

/**
 * True when a vector initial condition was authored in polar form
 * ({magnitude, angle}) rather than components ({x, y}).
 */
export function isPolarVector(v: Vector2DInput): v is PolarVector2D {
  return (
    typeof (v as PolarVector2D).magnitude === 'number' &&
    typeof (v as PolarVector2D).angle === 'number'
  );
}

/**
 * A VECTOR WITH A PIECE MISSING READS THE MISSING PIECE AS 0 (2026-12-11).
 *
 * The small model sometimes writes `velocity: {x: 10}` with no `y`. Nothing
 * parses the config at runtime (invariant #1), so the seam used to compute
 * `undefined * scale`, hand the engine NaN, and the body never moved. A polar
 * vector with one half missing fell into the cartesian branch and did the
 * same. This is a runtime safety net, like the numeric toggle: the schema and
 * the prompt still ask for both parts.
 *
 * The rules, for `velocity`, `acceleration` and `appliedForce` alike:
 *   - a whole vector (both `x` and `y`, or both `magnitude` and `angle`) is
 *     returned AS IS, by reference;
 *   - a missing `x` or `y` reads as 0;
 *   - with no `x` or `y` at all, a missing `angle` reads as 0 (along +x) and a
 *     missing `magnitude` reads as 0 (the direction is kept);
 *   - if the two forms are mixed and neither is whole, cartesian wins;
 *   - an empty object is the zero vector.
 *
 * `missing` names the parts that were filled in, for the diagnostics bus.
 */
export function completeVector(
  v: Vector2DInput | undefined | null,
): { vector: Vector2DInput | undefined; missing: string[] } {
  if (v === undefined || v === null) return { vector: undefined, missing: [] };
  const raw = v as unknown as Record<string, unknown>;
  const has = (k: string) => typeof raw[k] === 'number' && Number.isFinite(raw[k] as number);
  const num = (k: string) => (has(k) ? (raw[k] as number) : 0);
  const missingOf = (keys: string[]) => keys.filter((k) => !has(k));

  if ((has('magnitude') && has('angle')) || (has('x') && has('y'))) {
    return { vector: v, missing: [] };
  }
  if (has('x') || has('y') || !(has('magnitude') || has('angle'))) {
    return { vector: { x: num('x'), y: num('y') }, missing: missingOf(['x', 'y']) };
  }
  return {
    vector: { magnitude: num('magnitude'), angle: num('angle') },
    missing: missingOf(['magnitude', 'angle']),
  };
}

/**
 * An ObjectConfig whose vector fields are guaranteed cartesian — what
 * scaleObjectToSI returns. Everything below the config→SI boundary consumes
 * this, never the authoring-side polar union. Built on ExpandedObjectConfig
 * (width/height/svg required): container expansion precedes this boundary, so
 * the SI layer never sees an incomplete object.
 */
export type SIObjectConfig = Omit<ExpandedObjectConfig, 'velocity' | 'acceleration' | 'appliedForce'> & {
  velocity?: Vector2D;
  acceleration?: Vector2D;
  appliedForce?: Vector2D;
};

/**
 * Polar → cartesian + unit scaling for ONE authored vector field. Shared by
 * every dimensional vector on ObjectConfig so a new field cannot accidentally
 * skip normalization (the trap invariant #1 sets: nothing Zod-parses at
 * runtime, so this seam is the only place it can happen).
 *
 * `scale` is the field's own dimensional scale — length-per-unit for velocity
 * and acceleration, and for appliedForce too: force carries a length dimension
 * (N = kg·m/s²) while mass does not, so a force must scale with env.unit
 * exactly as acceleration does or F = m·a stops holding in authored numbers.
 */
function vectorToSI(
  input: Vector2DInput | undefined,
  scale: number,
  angleScale: number,
): Vector2D | undefined {
  // The guarantee: this seam never emits NaN for a vector with a piece
  // missing. `expandObjects` already completes vectors (and reports them);
  // this covers any path that reaches the seam without it.
  const v = completeVector(input).vector;
  if (!v) return undefined;
  if (isPolarVector(v)) {
    // Defensive clamp mirrors writeVectorPolar: magnitude is ≥ 0 by contract,
    // but nothing runtime-enforces the schema's .min(0).
    const m = Math.max(0, v.magnitude) * scale;
    const theta = v.angle * angleScale;
    return { x: m * Math.cos(theta), y: m * Math.sin(theta) };
  }
  return { x: v.x * scale, y: v.y * scale };
}

/**
 * The config→SI boundary. Besides length scaling, this is where polar-authored
 * initial conditions normalize to cartesian: authored magnitude is in
 * env.unit-per-second (like components) and authored angle is in env.angleUnit,
 * so polar → SI is magnitude·scale at angle·angleScale radians. The object's
 * own `angle` (its starting orientation) converts here by the same rule since
 * 2026-12-10: authored in env.angleUnit, radians below this line. Before that
 * it was the one authored angle read as raw radians, and `"angle": 20` meant
 * 20 rad. Anything upstream that DERIVES an orientation (the ramp seat) must
 * therefore emit it in env.angleUnit, as the seeded polar velocity already is.
 * `angularVelocity` is NOT converted: it stays rad/s. This runs on
 * every ingestion path (static cast, LLM, DB load) — none of them Zod-parse,
 * so this is the ONE place normalization is guaranteed to happen. Input is the
 * post-expansion object (expandContainerObjects runs first — it derives
 * width/height/svg for `container` objects and drops incomplete ones).
 */
export function scaleObjectToSI(obj: ExpandedObjectConfig, scale: number, angleScale: number): SIObjectConfig {
  return {
    ...obj,
    x: obj.x * scale,
    y: obj.y * scale,
    width: obj.width * scale,
    height: obj.height * scale,
    ...(typeof obj.angle === 'number' ? { angle: obj.angle * angleScale } : {}),
    velocity: vectorToSI(obj.velocity, scale, angleScale),
    acceleration: vectorToSI(obj.acceleration, scale, angleScale),
    appliedForce: vectorToSI(obj.appliedForce, scale, angleScale),
  };
}
