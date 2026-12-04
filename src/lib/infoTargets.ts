/**
 * ⇧-click info-box targets (InfoBoxes.tsx). A target is a physics object or
 * one of the environment walls — walls are not objects but are the contact
 * most friction questions are about, so they are addressable here.
 */

export type InfoTarget =
  | { kind: 'object'; id: string }
  | { kind: 'wall'; side: 'top' | 'bottom' | 'left' | 'right' };

export interface InfoAnchor {
  target: InfoTarget;
  /** Viewport (client) coordinates of the click / hover point. */
  x: number;
  y: number;
}

export function infoTargetKey(t: InfoTarget): string {
  return t.kind === 'object' ? `object:${t.id}` : `wall:${t.side}`;
}

export function sameInfoTarget(a: InfoTarget | null, b: InfoTarget | null): boolean {
  if (!a || !b) return a === b;
  return infoTargetKey(a) === infoTargetKey(b);
}


/**
 * THE DECLARED CONTACT (2026-12-04, Bill on the v3 BYO drive: "when I shift
 * click on the box, I should see the friction of the ramp as well").
 *
 * The ⇧-click box answers "what is this body made of"; the question a friction
 * lesson actually asks is "what µ does this CONTACT run at", and that needs two
 * bodies. The interaction box already computes it, but only via a second ⇧-hover
 * — a step that has to be discovered before it can help, which is exactly
 * backwards for a disclosure meant to make the MAX rule visible.
 *
 * So one ⇧-click resolves a partner by itself. The relation used is `seatOn`,
 * for three reasons: it is the pair the author DECLARED, it is config-state
 * truth that exists before the first step (live engine contacts do not — the
 * screenshot that prompted this was a pre-run scene), and it is already the
 * pair `reportSeatFrictionMasking` reasons about, so the box and the bus agree
 * by construction.
 *
 * It is a hint, not a claim about the solver: a seated rider may have left its
 * surface mid-run (seatOn is a start pose, never a constraint — invariant #1),
 * so the box says "declared contact", and a ⇧-hover on any other body still
 * overrides it. Resolution is one hop in either direction, surface-first:
 * clicking a rider finds its surface, clicking a surface finds its rider, and
 * an ambiguous surface (more than one rider) resolves to nothing rather than
 * picking a favourite.
 */
export const GROUND_SEAT_TARGET = 'ground';

export interface DeclaredContact {
  target: InfoTarget;
  /** How the partner relates to the clicked body, for the box's subtitle. */
  relation: string;
}

export function declaredContactFor(
  target: InfoTarget,
  objects: readonly { id: string; seatOn?: string }[],
): DeclaredContact | null {
  if (target.kind !== 'object') return null;
  const self = objects.find((o) => o.id === target.id);
  if (!self) return null;

  // Downhill first: the body names what it rests on.
  if (self.seatOn === GROUND_SEAT_TARGET) {
    return { target: { kind: 'wall', side: 'bottom' }, relation: 'rests on' };
  }
  if (self.seatOn && objects.some((o) => o.id === self.seatOn)) {
    return { target: { kind: 'object', id: self.seatOn }, relation: 'rests on' };
  }

  // Uphill: this body IS the surface. One rider only — a three-lane bench
  // stack would otherwise pick arbitrarily.
  const riders = objects.filter((o) => o.seatOn === target.id);
  return riders.length === 1 ? { target: { kind: 'object', id: riders[0].id }, relation: 'carries' } : null;
}
