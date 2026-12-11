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
 * `?simdebug=1` or with `?engine=` naming an experimental engine (2026-12-10).
 * The engine switcher ships in production inside the collapsed Advanced panel,
 * and an experiment should not be offered to teachers. A config or URL that
 * names one still resolves to it.
 */
export const EXPERIMENTAL_ENGINES: readonly PhysicsEngineKind[] = ['rapier_wbt'] as const;

/** True for every Rapier variant (`rapier`, `rapier_wbt`): same adapter, same knobs. */
export function isRapierFamily(kind: PhysicsEngineKind): boolean {
  return kind === 'rapier' || kind === 'rapier_wbt';
}

/**
 * `?engine=<kind>` overrides the config's engine for this page load. It is
 * also how the engine switcher switches (see `reloadWithEngine`). Same pattern
 * as `?colliders=1` / `?nosave=1`. Null when absent or not an enabled engine.
 */
export const ENGINE_URL_PRESET: PhysicsEngineKind | null = (() => {
  if (typeof window === 'undefined') return null;
  const v = new URLSearchParams(window.location.search).get('engine');
  return v && (ENABLED_ENGINES as readonly string[]).includes(v) ? (v as PhysicsEngineKind) : null;
})();

export const SHOW_EXPERIMENTAL_ENGINES: boolean =
  typeof window !== 'undefined' &&
  (new URLSearchParams(window.location.search).has('simdebug') ||
    (ENGINE_URL_PRESET !== null && EXPERIMENTAL_ENGINES.includes(ENGINE_URL_PRESET)));

/**
 * Switch engine by loading the page again with `?engine=<kind>`, keeping every
 * other query parameter (2026-12-10). The switcher used to rebuild the physics
 * world in place. On Rapier that could trap (`unreachable`, O9), and the next
 * Rapier world in the same page then failed and blanked it; fresh loads by
 * `?engine=` never did (VM drive 2026-12-10-engines, R3). A full load discards
 * the wasm instance, so that state cannot carry over.
 */
export function reloadWithEngine(kind: PhysicsEngineKind): void {
  const url = new URL(window.location.href);
  url.searchParams.set('engine', kind);
  window.location.assign(url.toString());
}

export const DEFAULT_ENGINE: PhysicsEngineKind = 'rapier';

export function isEngineEnabled(kind: PhysicsEngineKind): boolean {
  return ENABLED_ENGINES.includes(kind);
}

/** Resolve a possibly-disabled engine choice to one that's actually enabled. */
export function resolveEngine(requested: PhysicsEngineKind | undefined): PhysicsEngineKind {
  if (requested && isEngineEnabled(requested)) return requested;
  return DEFAULT_ENGINE;
}
