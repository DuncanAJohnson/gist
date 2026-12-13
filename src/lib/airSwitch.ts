import type { ControlConfig } from '../schemas/simulation';

/**
 * THE MODEL'S AIR-RESISTANCE SWITCH (2026-12-13, punch list M8).
 *
 * Asked for "with and without air", the model writes a toggle aimed at the
 * environment, not at an object:
 *
 *   { "type": "toggle", "targetObj": "environment",
 *     "property": "airResistance.enabled", ... }
 *
 * (benchmark B19, 2 of 2 in the VM drive of 2026-12-12). Nothing handled a
 * control aimed at `environment`, so the switch rendered, moved, and changed
 * nothing. It now drives the same air mode as the Debug Mode menu.
 *
 * Fixed at runtime and NOT advertised: the schema and the prompt do not
 * describe controls on the environment (same stance as the numeric toggle in
 * `controlWrites.ts`). This is the only environment control that works.
 *
 * The air mode is in the frame-cache key (invariant #13), so a flip cannot
 * replay frames computed under the other mode.
 */
export const ENVIRONMENT_TARGET = 'environment';
const AIR_SWITCH_PROPERTY = 'airResistance.enabled';

type ControlLike = Pick<ControlConfig, 'type' | 'targetObj' | 'property' | 'defaultValue'>;

export function isAirSwitch(control: Partial<ControlLike> | null | undefined): boolean {
  return (
    !!control &&
    control.type === 'toggle' &&
    control.targetObj === ENVIRONMENT_TARGET &&
    control.property === AIR_SWITCH_PROPERTY
  );
}

/**
 * Whether air resistance is on when a sim loads. A switch on the page is the
 * starting setting (as a slider is for an object's value, 2026-12-12), so the
 * switch and the physics agree from the first frame; with no switch, the
 * environment decides.
 */
export function initialAirEnabled(
  environmentEnabled: boolean | undefined,
  controls: readonly Partial<ControlLike>[] | undefined,
): boolean {
  const sw = (controls ?? []).find(isAirSwitch);
  return sw ? !!sw.defaultValue : environmentEnabled === true;
}
