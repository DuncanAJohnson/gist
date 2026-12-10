import type { ShapeDescriptor, Vec2 } from './types';

/**
 * Shape area, shared by both adapters to turn a body's `mass` into ONE density
 * for all of its parts (mass / total area), so each part's mass is proportional
 * to its area and the centre of mass is the area centroid. That is how both
 * engines' docs define a multi-collider body's mass.
 *
 * Kept dependency-free on purpose: shapeHelpers.ts imports the manifest loader,
 * which fetches at import time, and the adapters should not inherit that.
 * Moved here from PlanckAdapter.ts 2026-12-10, when RapierAdapter stopped
 * splitting a mass override evenly by part COUNT
 * (Notes_on_Engine_Upgrades_Refactor.md → Findings 2026-12-09, Planck 1.5.1, item 4).
 */
export function polygonArea(verts: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

export function shapeArea(shape: ShapeDescriptor): number {
  switch (shape.type) {
    case 'circle':    return Math.PI * shape.radius * shape.radius;
    case 'rectangle': return shape.width * shape.height;
    case 'polygon':   return polygonArea(shape.vertices);
    case 'compound':  return shape.parts.reduce((s, p) => s + shapeArea(p), 0);
  }
}
