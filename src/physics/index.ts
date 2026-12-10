import type { AdapterOptions, PhysicsAdapter } from './types';

/**
 * `rapier_wbt` = Rapier With Bounce Threshold: the same RapierAdapter with
 * `bounceThreshold` set, so a contact slower than 1 m/s does not bounce, as on
 * Planck. EXPERIMENTAL (2026-12-10), for side-by-side VM drives: it is NOT in the
 * simulation schema or the prompt (three-places rule: deliberately not landed),
 * it is reachable only through the session-local engine switcher and the
 * `?engine=` URL preset, and the switcher shows it only with `?simdebug=1` or
 * `?engine=` (src/config/engines.ts). To drop it: delete this member, its case
 * below and its entry in ENABLED_ENGINES.
 */
export type PhysicsEngineKind = 'rapier' | 'planck' | 'rapier_wbt';

/** Planck's Settings.velocityThreshold, which `rapier_wbt` copies. */
export const RAPIER_WBT_BOUNCE_THRESHOLD = 1;

/**
 * Factory for physics adapters. Engines are dynamically imported so each
 * WASM/JS bundle is code-split and only loaded when its adapter is requested.
 */
export async function createPhysicsAdapter(
  kind: PhysicsEngineKind,
  opts: AdapterOptions = {},
): Promise<PhysicsAdapter> {
  let adapter: PhysicsAdapter;
  switch (kind) {
    case 'rapier': {
      const { RapierAdapter } = await import('./rapier/RapierAdapter');
      adapter = new RapierAdapter(opts);
      break;
    }
    case 'rapier_wbt': {
      const { RapierAdapter } = await import('./rapier/RapierAdapter');
      adapter = new RapierAdapter({ ...opts, bounceThreshold: opts.bounceThreshold ?? RAPIER_WBT_BOUNCE_THRESHOLD });
      break;
    }
    case 'planck': {
      const { PlanckAdapter } = await import('./planck/PlanckAdapter');
      adapter = new PlanckAdapter(opts);
      break;
    }
    default: {
      const _exhaustive: never = kind;
      throw new Error(`Unknown physics engine kind: ${_exhaustive}`);
    }
  }
  await adapter.init();
  return adapter;
}

export type { PhysicsAdapter, PhysicsBody, BodyDef, WallDef, ShapeDescriptor, Vec2, WorldSnapshot } from './types';
