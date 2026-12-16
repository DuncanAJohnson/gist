import type { PhysicsBody } from '../../../physics/types';
import type { WorldToCanvas } from '../../../lib/worldToCanvas';
import type { PositionSource, ResolvedPosition } from './types';

export interface ResolveContext {
  objRefs: Record<string, PhysicsBody>;
  w2c: WorldToCanvas;
}

/**
 * Resolve a position source to canvas-pixel coordinates. Inputs (source coords,
 * body positions) are all in SI; the returned ResolvedPosition
 * is converted via the supplied WorldToCanvas.
 */
export function resolvePosition(
  source: PositionSource,
  ctx: ResolveContext
): { position: ResolvedPosition; body?: PhysicsBody } | null {
  const { w2c } = ctx;

  if (source.type === 'fixed') {
    return {
      position: {
        x: w2c.pointX(source.x),
        y: w2c.pointY(source.y),
        angle: w2c.angle(source.angle ?? 0),
      },
    };
  }
  // type === 'body'
  const body = ctx.objRefs[source.bodyId];
  if (!body) return null;
  // Runaway physics (e.g. Matter going NaN on unstable configs) would
  // otherwise draw at canvas origin via translate(NaN,NaN) → no-op.
  const sx = body.position.x;
  const sy = body.position.y;
  if (!Number.isFinite(sx) || !Number.isFinite(sy)) {
    if (!(window as any).__nanWarned) {
      console.warn('[nan guard] body position non-finite, skipping render', source.bodyId, { sx, sy });
      (window as any).__nanWarned = true;
    }
    return null;
  }
  const siAngle = source.followAngle === false ? 0 : body.angle;
  return {
    position: {
      x: w2c.pointX(sx),
      y: w2c.pointY(sy),
      angle: w2c.angle(Number.isFinite(siAngle) ? siAngle : 0),
    },
    body,
  };
}
