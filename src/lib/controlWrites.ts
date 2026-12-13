import type { ControlConfig } from '../schemas/simulation';
import { unitScaleFor, type SIObjectConfig } from './unitConversion';
import { isAirSwitch } from './airSwitch';

/**
 * ONE PLACE DECIDES WHAT A CONTROL WRITES TO A BODY (2026-12-11).
 *
 * Play, Reset, the re-application after a rebuild and a live control change all
 * ask `resolveControlWrites` for the number each (object, property) should
 * hold. Before this, each of those four sites looped over the controls itself:
 * a toggle wrote the number 1 or 0 (so a `friction` toggle meant µ = 1.0 when
 * on), a slider and a toggle on one property were settled by array order, and
 * Reset and the rebuild pass skipped toggles.
 *
 * The rule (Bill, 2026-12-11): a toggle on a NON-BOOLEAN property switches
 * between 0 and the value the property would otherwise have. That value is the
 * same property's slider value if the sim has one (including a value the user
 * has dragged it to), otherwise the value authored on the object. A toggle on
 * a boolean property keeps writing 1 or 0.
 *
 * Values here are in CONFIG units, on both sides. The caller converts to SI
 * once, in `applyControlToBody`.
 */

/** Body properties that really are booleans. Decided by the property, never by
 *  the toggle's `defaultValue` (every toggle's default is a boolean). */
const BOOLEAN_CONTROL_PROPERTIES: ReadonlySet<string> = new Set(['isStatic']);

export function isBooleanControlProperty(property: string): boolean {
  return BOOLEAN_CONTROL_PROPERTIES.has(property);
}

/** Expansion params, not body state: their sliders feed the seam and never
 *  reach a body, so they are not this module's business. */
export function isExpansionControlProperty(property: string | undefined): boolean {
  return !!property && (property.startsWith('ramp.') || property.startsWith('bench.'));
}

export interface ControlWrite {
  targetObj: string;
  property: string;
  /** Config units. */
  value: number;
  /** True for a boolean property (`isStatic`): 1 or 0, today's behaviour. */
  boolean: boolean;
}

/** Looks up the authored value of `property` on `targetObj`, in config units.
 *  Returns undefined when it cannot be read. */
export type AuthoredValueLookup = (targetObj: string, property: string) => number | undefined;

/**
 * One write per (targetObj, property), in order of first appearance. The order
 * of a slider and a toggle on the same property does not matter.
 *
 * Skipped: controls with no property, `ramp.*` / `bench.*` paths, the
 * air-resistance switch (`airSwitch.ts`), and a
 * numeric property whose toggle is on while no slider and no authored value
 * can be found (nothing to restore, so nothing is written).
 */
export function resolveControlWrites(
  controls: readonly ControlConfig[],
  values: Readonly<Record<string, number | boolean | undefined>>,
  authored: AuthoredValueLookup,
): ControlWrite[] {
  interface Group {
    targetObj: string;
    property: string;
    sliderValue?: number;
    hasToggle: boolean;
    anyToggleOff: boolean;
    lastRaw?: number;
  }
  const groups = new Map<string, Group>();
  for (const c of controls) {
    if (!c.property || isExpansionControlProperty(c.property)) continue;
    if (c.type !== 'slider' && c.type !== 'toggle') continue;
    // Aimed at the environment, not a body: it sets the air mode instead.
    if (isAirSwitch(c)) continue;
    const key = `${c.targetObj}\u0000${c.property}`;
    let g = groups.get(key);
    if (!g) {
      g = { targetObj: c.targetObj, property: c.property, hasToggle: false, anyToggleOff: false };
      groups.set(key, g);
    }
    // `values` is keyed by label and holds toggles as 1/0 (or a boolean, on
    // the first change from the Toggle component).
    const raw = values[c.label];
    if (c.type === 'slider') {
      const v = typeof raw === 'number' ? raw : c.defaultValue;
      if (typeof v === 'number') {
        g.sliderValue = v;
        g.lastRaw = v;
      }
    } else {
      const on = raw === undefined ? !!c.defaultValue : !!raw;
      g.hasToggle = true;
      if (!on) g.anyToggleOff = true;
      g.lastRaw = on ? 1 : 0;
    }
  }

  const writes: ControlWrite[] = [];
  for (const g of groups.values()) {
    const { targetObj, property } = g;
    if (isBooleanControlProperty(property)) {
      // Unchanged: the last control on the property writes its own number.
      if (g.lastRaw !== undefined) writes.push({ targetObj, property, value: g.lastRaw, boolean: true });
      continue;
    }
    let value: number | undefined;
    if (!g.hasToggle) value = g.sliderValue;
    else if (g.anyToggleOff) value = 0;
    else value = g.sliderValue ?? authored(targetObj, property);
    if (typeof value === 'number' && Number.isFinite(value)) {
      writes.push({ targetObj, property, value, boolean: false });
    }
  }
  return writes;
}

// What a body gets when the object does not author the property. These mirror
// the destructuring defaults in ObjectRenderer; keep the two in step.
const BODY_DEFAULTS: Readonly<Record<string, number>> = {
  friction: 0,
  restitution: 0.8,
  mass: 1,
  angle: 0,
  angularVelocity: 0,
};

const VECTOR_BASES = ['velocity', 'acceleration', 'appliedForce'] as const;

/**
 * The value of a control `property` as the object was authored, in CONFIG
 * units. Reads the post-seam SI object (so polar vectors are already cartesian
 * and `angle` is in radians) and converts back with the same `unitScaleFor`
 * that `applyControlToBody` multiplies by, so the round trip scales once.
 */
export function authoredControlValue(
  obj: SIObjectConfig | undefined,
  property: string,
  lengthScale: number,
  angleScale: number,
): number | undefined {
  if (!obj) return undefined;
  let si: number | undefined;
  if (property === 'position.x') si = obj.x;
  else if (property === 'position.y') si = obj.y;
  else {
    const dot = property.indexOf('.');
    const base = dot < 0 ? property : property.slice(0, dot);
    const leaf = dot < 0 ? '' : property.slice(dot + 1);
    if ((VECTOR_BASES as readonly string[]).includes(base)) {
      const v = obj[base as (typeof VECTOR_BASES)[number]] ?? { x: 0, y: 0 };
      if (leaf === 'x') si = v.x;
      else if (leaf === 'y') si = v.y;
      else if (leaf === 'magnitude') si = Math.hypot(v.x, v.y);
      else if (leaf === 'angle') si = Math.atan2(v.y, v.x);
    } else if (dot < 0) {
      const raw = (obj as unknown as Record<string, unknown>)[property];
      si = typeof raw === 'number' ? raw : BODY_DEFAULTS[property];
    }
  }
  if (typeof si !== 'number' || !Number.isFinite(si)) return undefined;
  return si / unitScaleFor(property, lengthScale, angleScale);
}
