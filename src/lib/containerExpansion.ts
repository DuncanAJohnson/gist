/**
 * Container expansion — the JSON-authoring seam for open containers
 * (concave-colliders Phase 4, landed 2026-07-18).
 *
 * An object carrying a `container` field authors the open-container PARAMS
 * (innerWidth, wallHeight, walls, mode, …); this pass derives the rest at
 * load by delegating to makeOpenContainer — which synthesizes the flat-fill
 * sprite + concave collider, registers them session-side, and computes the
 * bounding box (and grounded seating). Because the authored JSON stays
 * compact, saves round-trip the `container` field and every reload
 * re-expands — the old "saved container sims fall back to a rectangle
 * collider" caveat is gone.
 *
 * This runs at the runtime ingestion boundary, directly ahead of
 * scaleObjectToSI (which requires width/height/svg — nothing Zod-parses at
 * runtime, so like that seam this pass is defensive about incomplete input).
 * It is called from a render-time useMemo ON PURPOSE: registration must
 * complete before the ObjectRenderers mount and look the sprite name up.
 * The signature cache below makes that safe — repeat calls with unchanged
 * params (re-renders, StrictMode double-invoke) reuse the prior factory
 * result without re-registering, so blob URLs stay stable and the sprite
 * imageCache stays warm.
 */

import type { ObjectConfig, ExpandedObjectConfig } from '../schemas/simulation';
import { makeOpenContainer, type OpenContainer } from './openContainer';
import { reportDiagnostic } from './diagnosticsBus';

export interface ExpansionEnv {
  /** Smaller scene dimension in configured units (wall-thickness clamp floor). */
  sceneMin: number;
  /** Whether environment.walls includes 'bottom' — grounded seating's floor. */
  hasBottomWall: boolean;
}

/**
 * Per-container-id cache of the last factory result, keyed by a full input
 * signature. A signature hit skips makeOpenContainer entirely (no
 * re-registration, no new blob URL). Authoring warnings live OUTSIDE the
 * cache (evaluated every call, deduped by the diagnostics bus) so they track
 * the current config after the expansion memo clears the bus.
 */
const cache = new Map<string, { sig: string; result: OpenContainer }>();

/** Exposed for tests/harnesses only. */
export function clearContainerExpansionCache(): void {
  cache.clear();
}

function isCompleteObject(obj: ObjectConfig): obj is ExpandedObjectConfig {
  return (
    typeof obj.width === 'number' &&
    typeof obj.height === 'number' &&
    typeof obj.svg === 'string'
  );
}

/**
 * Expand `container` objects into complete ObjectConfigs; pass ordinary
 * complete objects through untouched. Defensive drops (warn + exclude), in
 * the spirit of the ingestion seam:
 *  - ordinary object missing width/height/svg (would NaN-poison the SI
 *    scaling downstream — dropping loudly beats rendering garbage);
 *  - container object whose factory call throws (e.g. mode 'free' without y
 *    in unvalidated JSON).
 */
export function expandContainerObjects(
  objects: ObjectConfig[],
  env: ExpansionEnv,
): ExpandedObjectConfig[] {
  const seenIds = new Set<string>();
  const out: ExpandedObjectConfig[] = [];

  for (const obj of objects) {
    if (!obj.container) {
      if (!isCompleteObject(obj)) {
        reportDiagnostic(
          `container-drop-incomplete:${obj.id}`,
          `expandContainerObjects: object "${obj.id}" has no \`container\` and is missing ` +
            `width/height/svg — dropped (it would build a NaN-sized body).`,
        );
        continue;
      }
      out.push(obj);
      continue;
    }

    const c = obj.container;

    // Authoring checks run on EVERY call, outside the factory cache: the
    // expansion memo clears the diagnostics bus before each re-expansion, so
    // warnings must re-derive from current params or a fixed sim would keep
    // wearing a stale badge (and vice versa — e.g. hasBottomWall isn't in the
    // cache signature). The bus's keyed dedupe keeps repeat calls one entry.
    if ((c.mode ?? 'grounded') === 'grounded' && !env.hasBottomWall) {
      reportDiagnostic(
        `container-grounded-no-bottom:${obj.id}`,
        `expandContainerObjects: container "${obj.id}" is grounded but environment.walls ` +
          `has no 'bottom' — it will seat at y=0 over empty space and fall.`,
      );
    }
    if (obj.width !== undefined || obj.height !== undefined || obj.svg !== undefined) {
      reportDiagnostic(
        `container-derived-wins:${obj.id}`,
        `expandContainerObjects: container "${obj.id}" also authors width/height/svg — ` +
          `derived values win; the authored ones are ignored.`,
      );
    }
    if (seenIds.has(obj.id)) {
      // Outside the cache also for correctness: duplicate ids share one cache
      // slot, so the old cache-miss-only check missed same-signature dups.
      reportDiagnostic(
        `container-dup-id:${obj.id}`,
        `expandContainerObjects: duplicate container id "${obj.id}" — the later ` +
          `registration wins the renderable name (duplicate object ids are invalid sim-wide).`,
      );
    }

    const sig = JSON.stringify([
      obj.id, c.innerWidth, c.wallHeight, c.wallThickness, c.floorThickness,
      c.walls, c.mode, c.fill, c.stroke,
      obj.x, obj.y, env.sceneMin, obj.mass, obj.friction, obj.restitution,
    ]);
    const cached = cache.get(obj.id);
    let result: OpenContainer;
    if (cached && cached.sig === sig) {
      result = cached.result;
    } else {
      try {
        result = makeOpenContainer({
          id: obj.id,
          x: obj.x,
          y: obj.y,
          groundLevel: 0,
          sceneMin: env.sceneMin,
          mass: obj.mass,
          friction: obj.friction,
          restitution: obj.restitution,
          ...c,
        });
      } catch (err) {
        // String(err) inline so the badge entry carries the reason; the raw
        // error object still rides along to the console for stack inspection.
        reportDiagnostic(
          `container-synthesize-failed:${obj.id}`,
          `expandContainerObjects: container "${obj.id}" failed to synthesize — dropped ` +
            `(${String(err)}).`,
          err,
        );
        continue;
      }
      cache.set(obj.id, { sig, result });
    }
    seenIds.add(obj.id);

    // A `mode` written on the object instead of inside `container` does
    // nothing: report it. Same predicate and wording as the information box.
    const strayMode = misplacedContainerMode(obj);
    if (strayMode !== null) {
      reportDiagnostic(
        `container-mode-misplaced:${obj.id}`,
        `${describeMisplacedContainerMode({ id: obj.id, mode: strayMode })} Move it inside ` +
          `the braces of "container", next to "innerWidth". See /docs/facing#containers.`,
      );
    }

    // A grounded container ignores its authored y: report it. Outside the
    // cache, like the checks above. Same predicate and wording as the amber
    // strip on the canvas (`findIgnoredContainerY`).
    const ignoredY = ignoredContainerY(obj, result.object.y);
    if (ignoredY !== null) {
      reportDiagnostic(
        `container-y-ignored:${obj.id}`,
        `${describeIgnoredContainerY({ id: obj.id, y: ignoredY })} To place it at a height, ` +
          `add "mode": "free" inside its "container" settings, and "isStatic": true on the ` +
          `object if it should stay up instead of falling. See /docs/facing#containers.`,
      );
    }

    // Spread the authored object first so velocity, showVectors, drag fields,
    // angle, isStatic, etc. (and `container` itself) ride along; then override
    // the derived fields from the factory. `y` is the seated center when
    // grounded and the authored y when free. Authored isStatic wins over the
    // factory's hardcoded dynamic default (fixed-bucket case).
    out.push({
      ...obj,
      y: result.object.y,
      width: result.object.width,
      height: result.object.height,
      svg: result.object.svg,
      mass: result.object.mass,
      friction: result.object.friction,
      restitution: result.object.restitution,
      isStatic: obj.isStatic ?? false,
    });
  }

  return out;
}

/** A container whose written height is ignored because it is seated. */
export interface IgnoredContainerY {
  id: string;
  /** The authored y, config units. */
  y: number;
}

/**
 * The authored `y` of a grounded container when that `y` is being ignored,
 * else null (2026-12-12, Bill's #1635: a hoop written at y 20 sat on the floor
 * and nothing said why). `y: 0` is the authored placeholder, and the seated
 * centre is the value the container already has, so neither counts.
 */
function ignoredContainerY(obj: ObjectConfig, seatedY: number): number | null {
  const c = obj.container;
  if (!c || (c.mode ?? 'grounded') !== 'grounded' || !Number.isFinite(obj.y)) return null;
  const tol = 1e-6 * Math.max(1, Math.abs(obj.y));
  if (Math.abs(obj.y) <= tol || Math.abs(obj.y - seatedY) <= tol) return null;
  return obj.y;
}

/** One sentence, in a teacher's register. Shared by the bus and the strip. */
export function describeIgnoredContainerY(o: IgnoredContainerY): string {
  return `Container "${o.id}" is seated on the floor, so its y of ` +
    `${Math.round(o.y * 100) / 100} is ignored.`;
}

/**
 * The structured twin of the `container-y-ignored` bus report, for the canvas
 * notice. `expanded` supplies each container's seated centre.
 */
export function findIgnoredContainerY(
  authored: readonly ObjectConfig[],
  expanded: readonly { id: string; y: number }[],
): IgnoredContainerY[] {
  const seated = new Map(expanded.map((o) => [o.id, o.y]));
  const out: IgnoredContainerY[] = [];
  for (const obj of authored) {
    const seatedY = seated.get(obj.id);
    if (seatedY === undefined) continue;
    const y = ignoredContainerY(obj, seatedY);
    if (y !== null) out.push({ id: obj.id, y });
  }
  return out;
}

/** A container object carrying `mode` at the top level, where it is ignored. */
export interface MisplacedContainerMode {
  id: string;
  /** The stray value, as text. */
  mode: string;
}

/**
 * The stray top-level `mode` on a container object, else null (2026-12-12,
 * #1639: the hoop carried `"mode": "free"` beside `id` and `x`, stayed
 * grounded, and nothing said why). `mode` belongs inside `container`.
 */
function misplacedContainerMode(obj: ObjectConfig): string | null {
  if (!obj.container) return null;
  const stray = (obj as unknown as { mode?: unknown }).mode;
  return stray === undefined ? null : String(stray);
}

/** One sentence, in a teacher's register. Shared by the bus and the box. */
export function describeMisplacedContainerMode(o: MisplacedContainerMode): string {
  return `Container "${o.id}" has "mode": "${o.mode}" written on the object itself, ` +
    `where it does nothing.`;
}

/** The structured twin of the `container-mode-misplaced` bus report. */
export function findMisplacedContainerMode(
  authored: readonly ObjectConfig[],
): MisplacedContainerMode[] {
  const out: MisplacedContainerMode[] = [];
  for (const obj of authored) {
    const mode = misplacedContainerMode(obj);
    if (mode !== null) out.push({ id: obj.id, mode });
  }
  return out;
}
