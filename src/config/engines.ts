import type { PhysicsEngineKind } from '../physics';

/**
 * Site-admin config: which physics engines are available in this deployment.
 *
 * - `ENABLED_ENGINES` controls which options appear in the in-app EngineSwitcher
 *   and which engines a simulation config is allowed to request. A config that
 *   names a disabled engine transparently falls back to `DEFAULT_ENGINE`.
 * - `DEFAULT_ENGINE` is used when a simulation config omits `environment.physicsEngine`
 *   and when the requested engine is disabled. Must be one of `ENABLED_ENGINES`.
 *
 * To disable an engine site-wide, remove it from `ENABLED_ENGINES`. Both fields
 * are imported at build time, so changes require a redeploy.
 */
export const ENABLED_ENGINES: readonly PhysicsEngineKind[] = [
  'rapier',
  'planck',
  'rapier_wbt',
] as const;

/**
 * Enabled, but hidden from the switcher unless the page was opened with
 * `?simdebug=1` or `?engine=<kind>` (2026-12-10). The engine switcher ships in
 * production inside the collapsed Advanced panel, and an experiment should not
 * be offered to teachers. A config or URL that names one still resolves to it.
 */
export const EXPERIMENTAL_ENGINES: readonly PhysicsEngineKind[] = ['rapier_wbt'] as const;

/** True for every Rapier variant (`rapier`, `rapier_wbt`): same adapter, same knobs. */
export function isRapierFamily(kind: PhysicsEngineKind): boolean {
  return kind === 'rapier' || kind === 'rapier_wbt';
}

/**
 * `?engine=<kind>` presets the session engine override at load, so a scripted
 * drive opens each engine on a fresh page instead of switching mid-session
 * (in-session switching is where the O9 Rapier trap lives). Same pattern as
 * `?colliders=1` / `?nosave=1`. Null when absent or not an enabled engine.
 */
export const ENGINE_URL_PRESET: PhysicsEngineKind | null = (() => {
  if (typeof window === 'undefined') return null;
  const v = new URLSearchParams(window.location.search).get('engine');
  return v && (ENABLED_ENGINES as readonly string[]).includes(v) ? (v as PhysicsEngineKind) : null;
})();

export const SHOW_EXPERIMENTAL_ENGINES: boolean =
  typeof window !== 'undefined' &&
  (new URLSearchParams(window.location.search).has('simdebug') || ENGINE_URL_PRESET !== null);

export const DEFAULT_ENGINE: PhysicsEngineKind = 'rapier';

export function isEngineEnabled(kind: PhysicsEngineKind): boolean {
  return ENABLED_ENGINES.includes(kind);
}

/** Resolve a possibly-disabled engine choice to one that's actually enabled. */
export function resolveEngine(requested: PhysicsEngineKind | undefined): PhysicsEngineKind {
  if (requested && isEngineEnabled(requested)) return requested;
  return DEFAULT_ENGINE;
}
