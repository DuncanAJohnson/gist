import type { PhysicsBody } from '../physics/types';

/**
 * ONE PLACE SETS A BODY'S DRAG COEFFICIENT (2026-12-14).
 *
 * `ObjectRenderer` calls this when it creates a body, and a control on
 * `dragCoefficient` calls it through `setNestedValue` in JsonSimulation.
 * Before this the control wrote a stray `dragCoefficient` field on the body
 * that nothing read, so the slider moved and the fall did not change
 * (sim #1702; the silent-no-op write class).
 *
 * The air-resistance loop in JsonSimulation reads `userData.dragCdA`
 * (Cd times the reference extent). The ⇧-click info box reads
 * `userData.dragCd`. Both are written here, together, so they cannot disagree.
 *
 * `referenceArea` is given at creation and kept; a later call without it
 * reuses the kept value. A negative coefficient is treated as 0, and 0 opts
 * the body out of air resistance, as it always has.
 */
export function setBodyDragCoefficient(
  body: PhysicsBody,
  coefficient: number,
  referenceArea?: number,
): void {
  const u = body.userData;
  if (typeof referenceArea === 'number') u.dragRefArea = referenceArea;
  const cd = Number.isFinite(coefficient) ? Math.max(0, coefficient) : 0;
  u.dragCd = cd;
  u.dragCdA = cd * ((u.dragRefArea as number | undefined) ?? 0);
}
