import { useEffect, forwardRef } from 'react';
import { usePhysics } from '../../../contexts/PhysicsContext';
import type { SIObjectConfig } from './types';
import type { BodyDef, PhysicsBody, ShapeDescriptor } from '../../../physics/types';
import { getManifestItem } from '../../../lib/renderableManifest';
import { scaleManifestColliderToShape } from '../../../physics/shapeHelpers';
import { reportDiagnostic } from '../../../lib/diagnosticsBus';
import { setBodyDragCoefficient } from '../../../lib/dragCoefficient';

// Phase 2a air-resistance defaults. The per-frame quadratic drag model in
// JsonSimulation reads `userData.dragCdA` (= Cd · A, factored apart from
// air density so airDensity can vary at runtime) and multiplies by ½·ρ each
// frame to produce k.
//
// Reference-area default uses the diorama-scoped LINEAR-A rule: A is the
// body's widest horizontal extent (the bounding-box `width` in this layer),
// not the body's 2D area. Justified in the in-app "Design philosophy" doc
// and Notes_on_Air_Resistance_Refactor.md "Design rationale" section. The
// linear-A choice gives drag enough authority over motion to be visible at
// canvas-scale drops (10–30 m, 1–5 s); the trade is that absolute terminal
// velocities don't match Wikipedia, but qualitative ordering across objects
// (feather < baseball < bowling ball) is preserved.
//
// Cd default still dispatches by shape type; authors override via the
// per-object `dragCoefficient` field when they need a different value.
function defaultCd(shape: ShapeDescriptor): number {
  switch (shape.type) {
    case 'circle': return 0.47;       // smooth sphere
    case 'rectangle': return 1.05;    // cube broadside
    case 'polygon': return 1.0;       // generic
    case 'compound': return 1.0;      // generic
  }
}

const ObjectRenderer = forwardRef<PhysicsBody, SIObjectConfig>(function ObjectRenderer(
  {
    id,
    x,
    y,
    width,
    height,
    svg,
    velocity,
    acceleration,
    appliedForce,
    restitution = 0.8,
    friction = 0,
    dragCoefficient,
    referenceArea,
    isStatic = false,
    angularVelocity = 0,
    angle = 0,
    mass = 1,
    inertia,
    mirrored = false,
  },
  ref
) {
  const adapter = usePhysics();

  useEffect(() => {
    if (!adapter) return;

    // BaseSimulation holds children (and thus this effect) until
    // loadManifest() settles, so a null here means the name is genuinely
    // unknown or the manifest failed to load — not a fetch race.
    const item = getManifestItem(svg);
    let shape: ShapeDescriptor;
    if (item && item.physical_properties.collider) {
      // Map using the sprite's true authoring viewBox so non-square (rescaled)
      // sprites don't sink — see scaleManifestColliderToShape. `viewBox` is
      // attached by loadManifest; absent → defaults to 64×64 inside the mapper.
      // `mirrored` reflects the collider about the sprite box's vertical
      // centerline — the same axis and the same derived boolean the sprite
      // draw uses, so the picture and the physics cannot disagree
      // (src/lib/facing.ts). The rectangle fallback below needs no mirror: a
      // centered rectangle is its own reflection.
      shape = scaleManifestColliderToShape(
        item.physical_properties.collider,
        width,
        height,
        item.viewBox?.width,
        item.viewBox?.height,
        svg,
        mirrored,
      );
    } else {
      if (!item) {
        // On the bus, not a bare console.warn (VM finding O1, 2026-12-08): the
        // old warn reached the console only, so the badge never showed it. The
        // sprite draw falls back to a filled rectangle of the same footprint
        // (visuals/Renderable.ts), so the body is visible as well as reported.
        // Known gap, shared with A8's `collider-empty-decomp`: the bus clears on
        // every re-expansion, but this only re-reports when the body rebuilds.
        reportDiagnostic(
          `unknown-svg:${id}`,
          `ObjectRenderer: "${id}" asks for svg "${svg}", which is not in the ` +
            `manifest, so it is drawn as a plain grey rectangle with a rectangle ` +
            `collider of the same size. Use a name from the renderables list.`,
        );
      } else {
        // Manifest entry exists but lacks a collider definition (e.g. legacy
        // "basketball" entry). Fall back so the sim still loads.
        console.warn(
          `ObjectRenderer: svg "${svg}" has no collider in manifest; falling back to a plain rectangle collider.`,
        );
      }
      shape = { type: 'rectangle', width, height };
    }

    const def: BodyDef = {
      id,
      position: { x, y },
      shape,
      angle,
      velocity,
      angularVelocity,
      mass,
      inertia,
      restitution,
      friction,
      isStatic,
    };

    const created = adapter.createBody(def);
    created.userData.derivedAcceleration = { x: 0, y: 0 };
    // Persistent acceleration applied per-step by JsonSimulation's update loop.
    // Stored on userData so the adapter stays engine-agnostic — integration
    // happens above the adapter via velocity writes, not via engine forces.
    created.userData.configuredAcceleration = acceleration
      ? { x: acceleration.x, y: acceleration.y }
      : { x: 0, y: 0 };
    // Authored applied force in NEWTONS (applied-forces Phase 2). Like
    // acceleration this is a per-body config rather than an engine field, but
    // it reaches the solver very differently: handleUpdate resolves it into
    // userData.appliedForce each frame and handlePreStep hands it to the engine
    // as a force before every engine step (body.setAppliedForce). Sliders bound to
    // "appliedForce.*" write HERE; the resolved total is what the physics, the
    // arrow, the outputs and the replay snapshot all read.
    created.userData.configuredAppliedForce = appliedForce
      ? { x: appliedForce.x, y: appliedForce.y }
      : { x: 0, y: 0 };
    // Seed the RESOLVED value too. handleUpdate rewrites it every frame, but
    // its body loop is gated on deltaTime > 0, so without this the first frame
    // would deliver no force and a paused, never-stepped sim would draw no
    // force-applied arrow. Unlike contact forces (which genuinely do not exist
    // before the first step) an authored force is known at t = 0.
    created.userData.appliedForce = { ...(created.userData.configuredAppliedForce as object) };
    // Per-body drag coefficient combination (Cd · A), factored apart from
    // air density. JsonSimulation reads this each frame when air resistance is
    // active and computes k = ½ · airDensity · dragCdA, then writes
    // `setLinearDamping((k/m)·|v|)` to mimic quadratic, mass-dependent drag
    // through the engine's stable damping integrator. dragCdA = 0 (because
    // dragCoefficient = 0 or the shape gives 0 default) opts the body out of
    // air resistance entirely.
    const effectiveCd = dragCoefficient ?? defaultCd(shape);
    const effectiveA = referenceArea ?? width;   // linear-A default: widest horizontal extent
    setBodyDragCoefficient(created, effectiveCd, effectiveA);
    // What a toggle on `dragCoefficient` restores when the object authors
    // none: the shape's default, which only this site knows.
    created.userData.dragCdInitial = effectiveCd;

    if (ref) {
      if (typeof ref === 'function') {
        ref(created);
      } else {
        ref.current = created;
      }
    }

    return () => {
      adapter.removeBody(created);
      if (ref) {
        if (typeof ref === 'function') {
          ref(null);
        } else if (ref.current) {
          ref.current = null;
        }
      }
    };
    // EVERY config value this effect reads must appear below, or an edit to it
    // silently does nothing: the body is only rebuilt when a listed dep
    // changes, and nothing else ever re-applies these. That was invisible for
    // as long as every edit path ended in `createSimulation` + navigate, which
    // remounted the whole tree; the in-place edit path (debug panel → "Save
    // edits to database" OFF) is what exposed it. Found on Bill's drive
    // 2026-12-06: adding `restitution` did nothing until saving was turned
    // back on.
    //
    // ALL DEPS ARE PRIMITIVES, DELIBERATELY. `siObjects` re-runs
    // `scaleObjectToSI` on every re-expansion, so `velocity` / `acceleration` /
    // `appliedForce` arrive as FRESH OBJECTS with identical values whenever any
    // ramp or bench slider moves. Listing those by reference would destroy and
    // recreate every body on every slider tick; listing their components
    // compares by value, so a rebuild happens only when a number really
    // changed. Keep it that way — add `foo?.x`, never `foo`.
    //
    // `mirrored` is here because it changes the COLLIDER (an author toggling
    // `facing`, or a velocity edit that re-derives it). Material properties are
    // here rather than being pushed through live setters because at t = 0 a
    // rebuild is both simpler and safer — it sidesteps Planck's `setFriction`
    // caching quirk entirely (GIST_Physics_System_Topics → cross-engine).
    // ref is intentionally excluded — refs are stable callbacks/objects from the parent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    adapter, id, x, y, width, height, svg, angle, mass, isStatic, mirrored,
    // Materials + mass properties (were missing: a restitution/friction edit
    // was a no-op on the in-place path).
    restitution, friction, inertia,
    // Initial conditions.
    angularVelocity, velocity?.x, velocity?.y,
    // userData-only, but still read once at creation and never re-applied.
    acceleration?.x, acceleration?.y,
    appliedForce?.x, appliedForce?.y,
    dragCoefficient, referenceArea,
  ]);

  return null;
});

export default ObjectRenderer;
