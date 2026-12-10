import type RAPIER_NS from '@dimforge/rapier2d-compat';
import type {
  AdapterOptions,
  BodyDef,
  BodySnapshot,
  ContactForces,
  PhysicsAdapter,
  PhysicsBody,
  ShapeDescriptor,
  Vec2,
  WallDef,
  WorldSnapshot,
} from '../types';
import { Vec2Accessor } from '../vec2Accessor';
import { shapeArea } from '../shapeArea';

/**
 * RapierAdapter — wraps @dimforge/rapier2d-compat behind the SI + Y-up adapter
 * interface. Rapier is natively SI with Y-up, so wrapper accessors are
 * near-pass-through.
 *
 * Rapier is loaded via dynamic import from `createPhysicsAdapter` so the WASM
 * bundle (~2 MB) is code-split away from Matter-only sims.
 */

type RAPIER = typeof import('@dimforge/rapier2d-compat');

// Module-level singletons. Rapier's WASM module is shared process-wide, and
// calling RAPIER.init() more than once — or creating and freeing Worlds
// across navigations — corrupts its internal state. So we:
//   1. Call RAPIER.init() exactly once (cached promise).
//   2. Keep a single World alive for the whole process. Each RapierAdapter
//      leases this world, scoping its own body IDs via a prefix, and on
//      destroy removes only its own bodies from it.
let rapierModulePromise: Promise<RAPIER> | null = null;
let sharedWorld: RAPIER_NS.World | null = null;

function loadRapier(): Promise<RAPIER> {
  if (!rapierModulePromise) {
    rapierModulePromise = (async () => {
      const R = await import('@dimforge/rapier2d-compat');
      // No console.warn suppressor any more: 0.19.x's compat init() passed a
      // bare Uint8Array to the WASM loader and tripped a "deprecated parameters"
      // warning; 0.21.0's passes `{module_or_path}` and is silent (checked
      // 2026-12-09).
      await R.init();
      return R;
    })();
  }
  return rapierModulePromise;
}

function getSharedWorld(RAPIER: RAPIER, gravity: Vec2): RAPIER_NS.World {
  if (!sharedWorld) {
    sharedWorld = new RAPIER.World({ x: gravity.x, y: gravity.y });
    sharedWorld.timestep = 1 / 60;
  } else {
    sharedWorld.gravity = { x: gravity.x, y: gravity.y };
  }
  return sharedWorld;
}

type Registered = {
  def: BodyDef;
  rigid: RAPIER_NS.RigidBody;
  wrapper: RapierPhysicsBody;
  /**
   * Per collider, in creation order (= collider index): its local bounding
   * circle, for the bounce threshold's prefilter. Built at createBody.
   */
  parts: Part[];
};

/**
 * A collider's local bound: a circle, plus half-extents for a rectangle, whose
 * circle is far too loose when it is long and thin (a wall's is ~25 m across).
 */
type Part = { lx: number; ly: number; r: number; hw?: number; hh?: number };

/**
 * Leaf shapes in the order addCollidersForShape creates their colliders, each
 * with a bounding circle in body coordinates (centre = vertex mean).
 */
function leafCircles(shape: ShapeDescriptor): Part[] {
  switch (shape.type) {
    case 'circle': return [{ lx: 0, ly: 0, r: shape.radius }];
    case 'rectangle': {
      const hw = shape.width / 2, hh = shape.height / 2;
      return [{ lx: 0, ly: 0, r: Math.hypot(hw, hh), hw, hh }];
    }
    case 'polygon': {
      const vs = shape.vertices;
      const lx = vs.reduce((t, v) => t + v.x, 0) / vs.length;
      const ly = vs.reduce((t, v) => t + v.y, 0) / vs.length;
      return [{ lx, ly, r: Math.max(0, ...vs.map((v) => Math.hypot(v.x - lx, v.y - ly))) }];
    }
    case 'compound': return shape.parts.flatMap(leafCircles);
  }
}

/**
 * How far ahead the bounce threshold looks for a contact that has not formed yet
 * (m). Rapier creates a contact 20 mm out (default prediction distance) and fixes
 * its restitution at that moment, so the decision has to be made before then:
 * 6 cm gives at least one 480 Hz step of warning for approaches up to ~19 m/s.
 */
const BOUNCE_LOOKAHEAD = 0.06;

// ─── shape builders ───────────────────────────────────────────────────────

function addCollidersForShape(
  RAPIER: RAPIER,
  world: RAPIER_NS.World,
  body: RAPIER_NS.RigidBody,
  shape: ShapeDescriptor,
  material: { restitution?: number; friction?: number; massOverride?: number; density?: number },
  localOffset: Vec2 = { x: 0, y: 0 },
): void {
  const applyMaterial = (cd: RAPIER_NS.ColliderDesc) => {
    if (material.restitution !== undefined) cd.setRestitution(material.restitution);
    if (material.friction !== undefined) cd.setFriction(material.friction);
    // Use Max so a body's own restitution/friction dominates the contact —
    // matches Planck's mixRestitution and makes a ball=1 bounce off wall=0
    // fully elastic, instead of Rapier's default Average halving it.
    cd.setRestitutionCombineRule(3 as RAPIER_NS.CoefficientCombineRule);
    cd.setFrictionCombineRule(3 as RAPIER_NS.CoefficientCombineRule);
    if (localOffset.x !== 0 || localOffset.y !== 0) {
      cd.setTranslation(localOffset.x, localOffset.y);
    }
    // A compound's parts arrive with a shared density instead of a mass (see
    // the 'compound' case). A leaf's own massOverride, set below, wins.
    if (material.density !== undefined) cd.setDensity(material.density);
    return cd;
  };

  switch (shape.type) {
    case 'circle': {
      const cd = applyMaterial(RAPIER.ColliderDesc.ball(shape.radius));
      if (material.massOverride !== undefined) cd.setMass(material.massOverride);
      world.createCollider(cd, body);
      return;
    }
    case 'rectangle': {
      const cd = applyMaterial(RAPIER.ColliderDesc.cuboid(shape.width / 2, shape.height / 2));
      if (material.massOverride !== undefined) cd.setMass(material.massOverride);
      world.createCollider(cd, body);
      return;
    }
    case 'polygon': {
      const pts = new Float32Array(shape.vertices.length * 2);
      for (let i = 0; i < shape.vertices.length; i++) {
        pts[i * 2] = shape.vertices[i].x;
        pts[i * 2 + 1] = shape.vertices[i].y;
      }
      const hull = RAPIER.ColliderDesc.convexHull(pts);
      if (!hull) {
        throw new Error('RapierAdapter: failed to build convex hull from polygon vertices');
      }
      const cd = applyMaterial(hull);
      if (material.massOverride !== undefined) cd.setMass(material.massOverride);
      world.createCollider(cd, body);
      return;
    }
    case 'compound': {
      // A mass override becomes ONE density for every part (mass / total
      // area), as PlanckAdapter does and as both engines' docs define a
      // multi-collider body. Each part's mass is then proportional to its area
      // and the centre of mass is the area centroid. Until 2026-12-10 this split
      // the mass EVENLY by part count, which put the centre of mass off by a
      // median 9.6% of extent (worst 38%) across the library
      // (scripts/engine_upgrade/planck_com_check.ts). Re-measured on core 0.36
      // before landing: the resting-contact census only reshuffles, and #1557's
      // 0.19.3 tumble does not recur (Notes_on_Engine_Upgrades_Refactor.md →
      // Findings 2026-12-09, Planck 1.5.1, item 4).
      const total = shapeArea(shape);
      const density =
        material.massOverride !== undefined && total > 0
          ? material.massOverride / total
          : material.density;
      for (const part of shape.parts) {
        addCollidersForShape(
          RAPIER,
          world,
          body,
          part,
          { ...material, massOverride: undefined, density },
          localOffset,
        );
      }
      return;
    }
  }
}

// ─── PhysicsBody wrapper ──────────────────────────────────────────────────

class RapierPhysicsBody implements PhysicsBody {
  readonly id: string;
  readonly shape: ShapeDescriptor;
  readonly userData: Record<string, unknown> = {};

  readonly position: Vec2;
  readonly velocity: Vec2;

  constructor(
    id: string,
    shape: ShapeDescriptor,
    private readonly rigid: RAPIER_NS.RigidBody,
    private readonly worldRef: () => RAPIER_NS.World | null,
  ) {
    this.id = id;
    this.shape = shape;

    this.position = new Vec2Accessor(
      () => {
        const t = this.rigid.translation();
        return { x: t.x, y: t.y };
      },
      (v) => {
        this.rigid.setTranslation({ x: v.x, y: v.y }, true);
      },
    ) as unknown as Vec2;

    this.velocity = new Vec2Accessor(
      () => {
        const v = this.rigid.linvel();
        return { x: v.x, y: v.y };
      },
      (v) => {
        this.rigid.setLinvel({ x: v.x, y: v.y }, true);
      },
    ) as unknown as Vec2;
  }

  get rigidBody(): RAPIER_NS.RigidBody {
    return this.rigid;
  }

  get angle(): number {
    return this.rigid.rotation();
  }
  set angle(value: number) {
    this.rigid.setRotation(value, true);
  }

  get angularVelocity(): number {
    return this.rigid.angvel();
  }
  set angularVelocity(value: number) {
    this.rigid.setAngvel(value, true);
  }

  get mass(): number {
    return this.rigid.mass();
  }
  set mass(value: number) {
    // Rapier has no body-level setMass. Mass lives on the COLLIDERS — each is
    // created with `cd.setMass(...)` in addCollidersForShape — so the runtime
    // setter has to go back to the same place and then ask the body to
    // recompute.
    //
    // WHY NOT setAdditionalMass (what this did until 2026-08-13): it is a
    // TOTAL NO-OP for `rigid.mass()` unless
    // `recomputeMassPropertiesFromColliders()` runs afterwards — measured, on
    // 0.19.3 — so `body.mass = X` silently did nothing at all on Rapier while
    // working correctly on Planck. And even with the recompute it can only
    // ADD (mass = collider base + additional, additional ≥ 0), so it could
    // never model a LIGHTER body: a mass slider could not go down, which is
    // half of the a = F/m lesson it exists to teach. Found by Bill driving
    // `/simulation/applied-force-2d` — a 2 kg crate that stayed 5 kg refused
    // to lift under a force that should have lifted it.
    //
    // Scaling every collider by the same factor preserves the compound's mass
    // DISTRIBUTION, so the centre of mass stays put and the recomputed inertia
    // stays physical (heavier body → proportionally harder to spin).
    // Re-verified on 0.21.0, 2026-12-09: 5 kg → 2 kg → 8 kg reads back exactly
    // (scripts/engine_upgrade/mass_setter_check.ts).
    const n = this.rigid.numColliders();
    if (n === 0) return;
    // A dynamic body at exactly 0 kg is degenerate (infinite acceleration);
    // clamp to something small and positive instead of dividing by zero.
    const target = Math.max(1e-6, value);
    const cols: RAPIER_NS.Collider[] = [];
    let total = 0;
    for (let i = 0; i < n; i++) {
      const c = this.rigid.collider(i);
      cols.push(c);
      total += c.mass();
    }
    if (total > 0) {
      const k = target / total;
      for (const c of cols) c.setMass(c.mass() * k);
    } else {
      // No collider carries mass yet (all massless): split evenly, matching
      // addCollidersForShape's compound behaviour.
      for (const c of cols) c.setMass(target / n);
    }
    this.rigid.recomputeMassPropertiesFromColliders();
  }

  get isStatic(): boolean {
    return this.rigid.isFixed();
  }
  set isStatic(value: boolean) {
    this.rigid.setBodyType(
      value
        ? (1 as RAPIER_NS.RigidBodyType) // Fixed
        : (0 as RAPIER_NS.RigidBodyType), // Dynamic
      true,
    );
  }

  // The AUTHORED restitution, kept apart from what the colliders carry, because
  // the bounce threshold (rapier_wbt) rewrites collider restitution every step.
  // Without the split a slider or readout would read back the threshold's 0.
  // Seeded lazily from the colliders, which createBody built with the authored
  // value, so plain Rapier reads exactly what it always did.
  private authoredRestitution: number | null = null;
  private readonly appliedRestitution: number[] = [];

  get restitution(): number {
    if (this.authoredRestitution === null) {
      this.authoredRestitution =
        this.rigid.numColliders() > 0 ? this.rigid.collider(0).restitution() : 0;
    }
    return this.authoredRestitution;
  }
  set restitution(value: number) {
    this.authoredRestitution = value;
    this.appliedRestitution.length = 0;
    const n = this.rigid.numColliders();
    for (let i = 0; i < n; i++) {
      this.rigid.collider(i).setRestitution(value);
    }
  }

  /**
   * Write the restitution the bounce threshold chose for collider `i` (see
   * RapierAdapter.applyBounceThreshold). Skips the wasm call when unchanged.
   */
  setAppliedRestitution(i: number, value: number): void {
    if (this.appliedRestitution[i] === value) return;
    this.rigid.collider(i).setRestitution(value);
    this.appliedRestitution[i] = value;
  }

  get friction(): number {
    return this.rigid.numColliders() > 0 ? this.rigid.collider(0).friction() : 0;
  }
  set friction(value: number) {
    // Rapier re-evaluates contact materials from collider properties each
    // step, so updating the colliders is sufficient — live contacts pick the
    // new µ up on the next solve.
    const n = this.rigid.numColliders();
    for (let i = 0; i < n; i++) {
      this.rigid.collider(i).setFriction(value);
    }
  }

  // Last value handed to setAppliedForce, so an unchanged force (the common
  // case: handlePreStep sets it before every step) costs nothing.
  private appliedFx = 0;
  private appliedFy = 0;

  setAppliedForce(force: Vec2): void {
    if (force.x === this.appliedFx && force.y === this.appliedFy) return;
    this.appliedFx = force.x;
    this.appliedFy = force.y;
    // A Rapier user force PERSISTS across steps until reset, and the solver
    // integrates it inside every internal substep, the way it integrates
    // gravity. That is what holds static friction on core 0.36, where the old
    // per-step impulse leaked (types.ts → setAppliedForce). Reset first: addForce
    // ACCUMULATES. wakeUp: true for the same reason as applyImpulse below.
    this.rigid.resetForces(true);
    if (force.x !== 0 || force.y !== 0) {
      this.rigid.addForce({ x: force.x, y: force.y }, true);
    }
  }

  applyImpulse(impulse: Vec2): void {
    // wakeUp: true — a sub-breakaway push on a resting body must still register
    // even though sleep is disabled globally (belt and braces; also correct if
    // the sleep decision is ever narrowed per its revisit triggers).
    this.rigid.applyImpulse({ x: impulse.x, y: impulse.y }, true);
  }

  setLinearDamping(damping: number): void {
    this.rigid.setLinearDamping(damping);
  }

  getContactForces(): ContactForces {
    const out: ContactForces = { normal: { x: 0, y: 0 }, friction: { x: 0, y: 0 } };
    const world = this.worldRef();
    if (!world || this.rigid.isFixed()) return out;
    // world.timestep still holds the dt of the most recent step (step() sets
    // it before stepping) — impulses accumulate over that whole dt across
    // solver iterations, so this is the correct divisor.
    const dt = world.timestep;
    if (!(dt > 0)) return out;
    // NO iteration correction, by design. contactImpulse() is the total impulse
    // over the step, so J/dt is the force. Rapier core 0.35.2 fixed the "one
    // substep too many" that made core 0.30 (rapier2d-compat 0.19.3) overshoot
    // by (i+1)/i, and this adapter used to multiply by i/(i+1) to undo it.
    // Measured on rapier2d-compat 0.21.0 (core 0.36) with
    // scripts/engine_upgrade/contact_force_probe.ts, 2026-12-09: a resting 2 kg
    // box reads N/(m·g) = 1.0000 at i = 1, 2, 4, 8, 16 with no factor, and
    // exactly i/(i+1) with the old factor left in (11% low at the shipped 8).
    // If a future Rapier changes this again, that probe is the check — it reads
    // through this method, so it tests what the FBD arrows draw. Invariant #14
    // closure would also flag it, but only indirectly: normal and friction
    // scale together while gravity does not, so a resting body shows a residual
    // of about (1 − factor)·mg and the alarm reads as a phantom force. (Corrected
    // 2026-12-09; this comment first said closure would not catch it.)

    const n = this.rigid.numColliders();
    for (let i = 0; i < n; i++) {
      const collider = this.rigid.collider(i);
      world.contactPairsWith(collider, (other) => {
        world.contactPair(collider, other, (manifold, flipped) => {
          // Manifold normal is world-space, collider1 → collider2. Our
          // collider is manifold-collider1 when !flipped, so the contact
          // force ON US points along −normal (+normal when flipped).
          const nrm = manifold.normal();
          const nx = nrm.x;
          const ny = nrm.y;
          const sign = flipped ? 1 : -1;
          // Tangent: 90° counter-clockwise from the normal — Rapier's 2D
          // tangent convention is opposite Box2D's cross(n, 1); harness-
          // verified on both ramp orientations (friction opposes motion).
          const tx = -ny;
          const ty = nx;
          const count = manifold.numContacts();
          for (let c = 0; c < count; c++) {
            const jn = manifold.contactImpulse(c);
            const jt = manifold.contactTangentImpulse(c);
            out.normal.x += (sign * nx * jn) / dt;
            out.normal.y += (sign * ny * jn) / dt;
            out.friction.x += (sign * tx * jt) / dt;
            out.friction.y += (sign * ty * jt) / dt;
          }
        });
      });
    }
    return out;
  }
}

// ─── adapter ──────────────────────────────────────────────────────────────

export class RapierAdapter implements PhysicsAdapter {
  readonly kind = 'rapier' as const;

  private RAPIER!: RAPIER;
  private world: RAPIER_NS.World | null = null;
  private destroyed = false;
  private readonly bodyById = new Map<string, Registered>();
  private readonly pendingGravity: Vec2;
  private pendingSolverIters: number | null = null;
  /** rapier_wbt only (see AdapterOptions.bounceThreshold); undefined = plain Rapier. */
  private readonly bounceThreshold: number | undefined;

  constructor(opts: AdapterOptions = {}) {
    this.bounceThreshold = opts.bounceThreshold;
    this.pendingGravity = opts.gravity ?? { x: 0, y: -9.8 };
    if (opts.solverIterations !== undefined) {
      this.pendingSolverIters = opts.solverIterations;
    }
  }

  async init(): Promise<void> {
    this.RAPIER = await loadRapier();
    if (this.destroyed) return;
    this.world = getSharedWorld(this.RAPIER, this.pendingGravity);
    if (this.pendingSolverIters !== null) {
      this.world.integrationParameters.numSolverIterations = this.pendingSolverIters;
    }
  }

  private requireWorld(): RAPIER_NS.World {
    if (!this.world) {
      throw new Error('RapierAdapter: world not initialized (call init() first)');
    }
    return this.world;
  }

  setGravity(g: Vec2): void {
    this.pendingGravity.x = g.x;
    this.pendingGravity.y = g.y;
    if (this.world) {
      this.world.gravity = { x: g.x, y: g.y };
    }
  }

  setSolverIterations(iters: number): void {
    this.pendingSolverIters = iters;
    if (this.world) {
      this.world.integrationParameters.numSolverIterations = iters;
    }
  }

  createBody(def: BodyDef): PhysicsBody {
    if (this.bodyById.has(def.id)) {
      throw new Error(`RapierAdapter: duplicate body id '${def.id}'`);
    }

    const isStatic = def.isStatic ?? false;
    const bd = isStatic
      ? this.RAPIER.RigidBodyDesc.fixed()
      : this.RAPIER.RigidBodyDesc.dynamic();

    bd.setTranslation(def.position.x, def.position.y);
    if (def.angle !== undefined) bd.setRotation(def.angle);
    if (def.velocity) bd.setLinvel(def.velocity.x, def.velocity.y);
    if (def.angularVelocity !== undefined) bd.setAngvel(def.angularVelocity);

    // SLEEP DISABLED GLOBALLY (decided 2026-08-09, Bill —
    // Notes_on_Applied_Forces_Refactor.md Findings, Goal 2 item #4).
    //
    // Both engines sleep resting bodies (NOT Planck-only: measured, Planck by
    // ~0.5 s, Rapier ~1 s later). A sleeping body's solver impulses flatten,
    // so getContactForces() reads zero and its normal/friction arrows vanish —
    // the free-body diagram silently empties on exactly the resting and
    // below-breakaway scenes that teach static friction.
    //
    // Global at CREATION rather than a per-body knob because Rapier exposes no
    // runtime canSleep setter (0.19.3; still none on 0.21.0, re-checked
    // 2026-12-09): setCanSleep lives on RigidBodyDesc, so
    // a runtime toggle would mean recreating the body. Deliberately NOT a
    // debug toggle either — a knob that changes trajectories would have to
    // join the frame-cache key (invariant #13); a constant doesn't.
    //
    // Measured cost: ~0.5 ms per logical frame at diorama scale (~3% of the
    // 60 fps budget), and ZERO stability cost (a resting box drifts 0.0000 mm
    // over 10 s, max |v| 2.3e-18 m/s, both engines).
    //
    // DON'T re-enable this to fix a perf problem — read the revisit triggers
    // (object count past ~100 bodies; low-performance hardware, especially
    // Chromebooks) in GIST_Physics_System_Topics.md → Performance & tuning.
    // The intended fallback is narrowing scope, not reverting.
    bd.setCanSleep(false);

    const world = this.requireWorld();
    const rigid = world.createRigidBody(bd);

    addCollidersForShape(this.RAPIER, world, rigid, def.shape, {
      restitution: def.restitution,
      friction: def.friction,
      massOverride: def.mass,
    });

    const wrapper = new RapierPhysicsBody(def.id, def.shape, rigid, () => this.world);
    this.bodyById.set(def.id, { def, rigid, wrapper, parts: leafCircles(def.shape) });
    return wrapper;
  }

  removeBody(body: PhysicsBody): void {
    const entry = this.bodyById.get(body.id);
    if (!entry) return;
    if (this.world) {
      try {
        this.world.removeRigidBody(entry.rigid);
      } catch {
        // Body may already be invalidated if the world was freed mid-teardown.
      }
    }
    this.bodyById.delete(body.id);
  }

  createWalls(walls: WallDef[]): PhysicsBody[] {
    const created: PhysicsBody[] = [];
    for (const wall of walls) {
      const { bounds, thickness } = wall;
      const worldW = bounds.maxX - bounds.minX;
      const worldH = bounds.maxY - bounds.minY;

      let id: string;
      let position: Vec2;
      let shape: ShapeDescriptor;

      switch (wall.side) {
        case 'bottom':
          id = `__wall_bottom`;
          position = { x: bounds.minX + worldW / 2, y: bounds.minY - thickness / 2 };
          shape = { type: 'rectangle', width: worldW + thickness * 2, height: thickness };
          break;
        case 'top':
          id = `__wall_top`;
          position = { x: bounds.minX + worldW / 2, y: bounds.maxY + thickness / 2 };
          shape = { type: 'rectangle', width: worldW + thickness * 2, height: thickness };
          break;
        case 'left':
          id = `__wall_left`;
          position = { x: bounds.minX - thickness / 2, y: bounds.minY + worldH / 2 };
          shape = { type: 'rectangle', width: thickness, height: worldH + thickness * 2 };
          break;
        case 'right':
          id = `__wall_right`;
          position = { x: bounds.maxX + thickness / 2, y: bounds.minY + worldH / 2 };
          shape = { type: 'rectangle', width: thickness, height: worldH + thickness * 2 };
          break;
      }

      // Explicit zero material: with the Max combine rule (see
      // addCollidersForShape) the dynamic body's own friction/restitution
      // must dominate the contact. Omitting these left Rapier's default
      // collider friction (0.5) on walls, silently out-frictioning any
      // slipperier object — a frictionless floor was unauthorable.
      created.push(this.createBody({ id, position, shape, isStatic: true, friction: 0, restitution: 0 }));
    }
    return created;
  }

  /**
   * Bounce threshold, EXPERIMENTAL (rapier_wbt, 2026-12-10). Box2D and Planck
   * apply restitution only when a contact approaches faster than 1 m/s
   * (Settings.velocityThreshold). Rapier has no such rule, and its JS hooks
   * cannot change one contact's restitution.
   *
   * MEASURED (2026-12-10): Rapier combines a contact's restitution from the two
   * colliders when the contact forms (20 mm out), and again whenever its contact
   * points regenerate (often, on a rocking compound), but NOT on a steady
   * contact. So the collider must carry the right value BEFORE a contact forms
   * and keep carrying it while touching. Each step, for every collider of a
   * dynamic body, take the closing speed to every collider within
   * BOUNCE_LOOKAHEAD: at the manifold's solver points if touching, at the
   * closest points (`contactCollider`) if not. Give it restitution 0 if none
   * closes at `vt` or faster (still and opening neighbours count as slow, as in
   * Box2D), else the authored value. With no neighbour within reach the authored
   * value stays, so an impact the lookahead did not see still bounces.
   *
   * Worse than plain Rapier in one case: a collider approaching one neighbour
   * slowly while an unseen one (faster than ~19 m/s at 480 Hz, so outside the
   * lookahead) arrives in the same step loses that bounce. A coarser debug
   * timestep shrinks the window (60 Hz: ~2.4 m/s). Cost is O(dynamic colliders ×
   * nearby colliders) per step. Evidence: Notes_on_Engine_Upgrades_Refactor.md →
   * Findings 2026-12-10.
   */
  private applyBounceThreshold(world: RAPIER_NS.World, vt: number): void {
    // One read of each body's state per step: the per-point velocity math below
    // runs in JS on these, not through repeated wasm calls.
    const st = [...this.bodyById.values()].map((E) => {
      const t = E.rigid.translation();
      const a = E.rigid.rotation();
      const cos = Math.cos(a), sin = Math.sin(a);
      const dyn = E.rigid.isDynamic();
      const v = dyn ? E.rigid.linvel() : { x: 0, y: 0 };
      const com = dyn ? E.rigid.worldCom() : { x: 0, y: 0 };
      const n = Math.min(E.rigid.numColliders(), E.parts.length);
      const cols = [];
      for (let i = 0; i < n; i++) {
        const p = E.parts[i];
        cols.push({
          c: E.rigid.collider(i),
          x: t.x + p.lx * cos - p.ly * sin,
          y: t.y + p.lx * sin + p.ly * cos,
          r: p.r, hw: p.hw, hh: p.hh, cos, sin,
        });
      }
      // Body bound: its one box if it is a lone rectangle (walls, floor), else
      // a circle about the origin enclosing every part's circle.
      const solo = n === 1 && E.parts[0].hw !== undefined ? E.parts[0] : null;
      const R = E.parts.reduce((m, p) => Math.max(m, Math.hypot(p.lx, p.ly) + p.r), 0);
      return {
        E, dyn, vx: v.x, vy: v.y, w: dyn ? E.rigid.angvel() : 0, cx: com.x, cy: com.y, cols,
        x: t.x, y: t.y, R, hw: solo?.hw, hh: solo?.hh, cos, sin,
      };
    });
    type S = (typeof st)[number];
    // Could a circle (x, y, r) come within the lookahead of `b`, a box when it
    // has half-extents, else a circle of radius `rb`?
    const near = (
      x: number, y: number, r: number,
      b: { x: number; y: number; hw?: number; hh?: number; cos: number; sin: number },
      rb: number,
    ) => {
      const dx = x - b.x, dy = y - b.y;
      if (b.hw !== undefined) {
        const ux = Math.max(0, Math.abs(dx * b.cos + dy * b.sin) - b.hw);
        const uy = Math.max(0, Math.abs(-dx * b.sin + dy * b.cos) - b.hh!);
        const reach = r + BOUNCE_LOOKAHEAD;
        return ux * ux + uy * uy <= reach * reach;
      }
      const reach = r + rb + BOUNCE_LOOKAHEAD;
      return dx * dx + dy * dy <= reach * reach;
    };
    // Closing speed of A on B at world point (px, py) along n (out of A).
    const closing = (A: S, B: S, px: number, py: number, nx: number, ny: number) =>
      (A.vx - A.w * (py - A.cy) - (B.vx - B.w * (py - B.cy))) * nx +
      (A.vy + A.w * (px - A.cx) - (B.vy + B.w * (px - B.cx))) * ny;

    const fastest: number[] = [];
    for (const A of st) {
      if (!A.dyn) continue;
      const e = A.E.wrapper.restitution;
      if (e <= 0) continue; // nothing to suppress
      fastest.length = 0;
      for (let i = 0; i < A.cols.length; i++) fastest.push(-Infinity);
      for (const B of st) {
        if (B === A || !near(A.x, A.y, A.R, B, B.R)) continue;
        for (let i = 0; i < A.cols.length; i++) {
          const ca = A.cols[i];
          if (!near(ca.x, ca.y, ca.r, B, B.R)) continue;
          for (const cb of B.cols) {
            if (!near(ca.x, ca.y, ca.r, cb, cb.r)) continue;
            // Touching: closing speed at the manifold's solver points.
            let touching = false;
            world.contactPair(ca.c, cb.c, (man, flipped) => {
              const k = man.numSolverContacts();
              if (k === 0) return;
              touching = true;
              // The manifold normal points from its first collider to its
              // second; `flipped` means the first is `cb`, so turn it around.
              const nm = man.normal();
              const nx = flipped ? -nm.x : nm.x;
              const ny = flipped ? -nm.y : nm.y;
              for (let q = 0; q < k; q++) {
                const p = man.solverContactPoint(q);
                if (!p) continue;
                const ap = closing(A, B, p.x, p.y, nx, ny);
                if (ap > fastest[i]) fastest[i] = ap;
              }
            });
            if (touching) continue;
            // Not touching yet: closing speed at the closest points
            // (normal1 points out of `ca`, so positive = closing).
            const sc = ca.c.contactCollider(cb.c, BOUNCE_LOOKAHEAD);
            if (!sc) continue;
            const ap = closing(A, B, sc.point1.x, sc.point1.y, sc.normal1.x, sc.normal1.y);
            if (ap > fastest[i]) fastest[i] = ap;
          }
        }
      }
      // Box2D's rule: restitution only for a contact closing at `vt` or more.
      // A neighbour within reach that is closing slower, still, or opening
      // gets 0, which matters at t = 0, when a seated body is not yet moving.
      // No neighbour within reach: authored value, so an unseen fast impact bounces.
      for (let i = 0; i < A.cols.length; i++) {
        const f = fastest[i];
        A.E.wrapper.setAppliedRestitution(i, f > -Infinity && f < vt ? 0 : e);
      }
    }
  }

  step(dtSeconds: number): void {
    if (!this.world) return;
    if (this.bounceThreshold !== undefined) this.applyBounceThreshold(this.world, this.bounceThreshold);
    this.world.timestep = dtSeconds;
    this.world.step();
  }

  getAllBodies(): PhysicsBody[] {
    const out: PhysicsBody[] = [];
    for (const entry of this.bodyById.values()) out.push(entry.wrapper);
    return out;
  }

  snapshot(buf?: WorldSnapshot): WorldSnapshot {
    const bodies = buf?.bodies ?? [];
    let i = 0;
    for (const { wrapper } of this.bodyById.values()) {
      if (wrapper.isStatic) continue;
      const b: BodySnapshot = bodies[i] ?? {
        id: '',
        position: { x: 0, y: 0 },
        velocity: { x: 0, y: 0 },
        angle: 0,
        angularVelocity: 0,
      };
      b.id = wrapper.id;
      b.position.x = wrapper.position.x;
      b.position.y = wrapper.position.y;
      b.velocity.x = wrapper.velocity.x;
      b.velocity.y = wrapper.velocity.y;
      b.angle = wrapper.angle;
      b.angularVelocity = wrapper.angularVelocity;
      bodies[i] = b;
      i++;
    }
    bodies.length = i;
    return { t: buf?.t ?? 0, bodies };
  }

  restore(snap: WorldSnapshot): void {
    for (const b of snap.bodies) {
      const entry = this.bodyById.get(b.id);
      if (!entry) continue;
      const w = entry.wrapper;
      w.position.x = b.position.x;
      w.position.y = b.position.y;
      w.velocity.x = b.velocity.x;
      w.velocity.y = b.velocity.y;
      w.angle = b.angle;
      w.angularVelocity = b.angularVelocity;
    }
  }

  destroy(): void {
    this.destroyed = true;
    // Remove only this adapter's bodies from the shared world. Do NOT free
    // the world — it persists for the next adapter. Freeing and recreating
    // worlds within a single process corrupts Rapier's WASM state.
    if (this.world) {
      for (const { rigid } of this.bodyById.values()) {
        try {
          this.world.removeRigidBody(rigid);
        } catch {
          // Already removed or invalid — safe to ignore during teardown.
        }
      }
    }
    this.bodyById.clear();
    this.world = null;
  }
}

// Exported for tests/dev tooling: tear down the shared world entirely. Not
// used in app code — the world persists for the full page lifetime.
export function __resetRapierSharedWorld(): void {
  if (sharedWorld) {
    try { sharedWorld.free(); } catch { /* noop */ }
    sharedWorld = null;
  }
}
