import type { ControlConfig, ObjectConfig } from '../schemas/simulation';
import { describeOffCanvas, type OffCanvasObject } from './offCanvas';
import type { IgnoredContainerY, MisplacedContainerMode } from './containerExpansion';

/**
 * Plain-language facts about a simulation's start, for the information box on
 * the canvas (`SimInfoBox`, 2026-12-12, first draft). Pure functions over the
 * config so `scripts/controls/safety_net_check.ts` can call them.
 */

export interface SeatingFact {
  id: string;
  /** "the floor", or the id of the ramp or bench it starts on. */
  on: string;
  /** True when a position slider moves the object off its seat at the start. */
  sliderWins: boolean;
  /** True for a container in its default "grounded" mode; false for `seatOn`. */
  container: boolean;
  /** For a container: its own `container` object rewritten with `mode: "free"`,
   *  as JSON text. The remix note shows it so the model copies the placement. */
  freeContainerJson?: string;
  /** The object's height in the sim's unit, when known: a container's comes
   *  from its expansion. The remix note uses half of it to turn "bottom at
   *  height h" into a centre `y` (VM finding O5, 2026-12-12). */
  height?: number;
}

/**
 * Who starts seated on what. Two sources: an object's `seatOn`, and a
 * container left in its default "grounded" mode. Ramps and benches are left
 * out: they are the surfaces, and listing them would be noise.
 *
 * An object with a `position.y` slider starts at the slider's value, not on its
 * seat (the first-load control pass), so it is flagged rather than listed as
 * seated. In the VM drive of 2026-12-12 the model wrote `seatOn: "ground"` on
 * objects meant to start in the air in 6 sims.
 */
export function findSeating(
  objects: readonly ObjectConfig[],
  controls: readonly ControlConfig[],
  /** The expanded objects, for heights the authored config does not carry. */
  expanded: readonly ObjectConfig[] = [],
): SeatingFact[] {
  const heightOf = (o: ObjectConfig): number | undefined => {
    const h = expanded.find((e) => e.id === o.id)?.height ?? o.height;
    return typeof h === 'number' && Number.isFinite(h) && h > 0 ? h : undefined;
  };
  const hasHeightSlider = (id: string) =>
    controls.some((c) => c.type === 'slider' && c.targetObj === id && c.property === 'position.y');
  const out: SeatingFact[] = [];
  for (const o of objects) {
    if (o.ramp || o.bench) continue;
    let on: string | undefined;
    const container = !!o.container;
    if (o.container) {
      if ((o.container.mode ?? 'grounded') === 'grounded') on = 'the floor';
    } else if (typeof o.seatOn === 'string' && o.seatOn) {
      on = o.seatOn === 'ground' ? 'the floor' : `"${o.seatOn}"`;
    }
    if (on) {
      out.push({
        id: o.id,
        on,
        sliderWins: hasHeightSlider(o.id),
        container,
        ...(o.container
          ? { freeContainerJson: JSON.stringify({ ...o.container, mode: 'free' }) }
          : {}),
        ...(heightOf(o) !== undefined ? { height: heightOf(o) } : {}),
      });
    }
  }
  return out;
}

export function describeSeating(f: SeatingFact): string {
  return f.sliderWins
    ? `"${f.id}" is set to sit on ${f.on}, but its height slider decides where it starts.`
    : `"${f.id}" starts sitting on ${f.on}.`;
}

/** `gravity` is `environment.gravity` as authored, in the sim's unit per s². */
export function describeGravity(gravity: number, unitLabel: string): string {
  if (gravity === 0) return `Gravity is off (0 ${unitLabel}/s²). Nothing falls.`;
  return `Gravity is ${Number(gravity.toPrecision(4))} ${unitLabel}/s².`;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * How to turn a resting height into `y`, for the remix model. `y` is the
 * CENTRE, so "raise the cup to 3 meters" must not become `y: 3`: that left a
 * tall cup through its shelf (VM finding O5) and put the centre of a 4 m ball
 * at 3 m. With the height known the note carries the number.
 */
function centreArithmetic(what: string, height: number | undefined, unitLabel: string): string {
  return height !== undefined
    ? `y is the height of the ${what}'s CENTRE, not of its bottom. It is ${r2(height)} ${unitLabel} ` +
        `tall, so for its bottom to be at height h, set y to h + ${r2(height / 2)} ` +
        `(for example, bottom at 3 ${unitLabel} means y = ${r2(3 + height / 2)}).`
    : `y is the height of the ${what}'s CENTRE, not of its bottom: for its bottom to be at ` +
        `height h, set y to h plus half its height.`;
}

export interface RemixNotesInput {
  gravity: number;
  unitLabel: string;
  seating: readonly SeatingFact[];
  offCanvas: readonly OffCanvasObject[];
  ignoredContainerY: readonly IgnoredContainerY[];
  misplacedContainerMode?: readonly MisplacedContainerMode[];
  sceneWidth: number;
  sceneHeight: number;
}

/**
 * The information box's content, reworded for the remix LLM (2026-12-12, Bill:
 * "raise the hoop to 10 feet and keep it there" on #1639 set `y` and
 * `isStatic` but left the container grounded, so nothing moved). Sent with a
 * remix request as `app_notes`; the objects remix stage puts it beside the
 * user's request.
 *
 * Same facts as the box, different register: the teacher lines say what is
 * happening, these also name the JSON change that fixes it, because the
 * derived state (seated, ignored, out of view) is not visible in the JSON the
 * model is editing. State, not rules: nothing here is added to the prompt
 * (`gist_instructions.py`), which already describes `mode` and `seatOn`.
 */
export function buildRemixNotes(i: RemixNotesInput): string[] {
  const notes: string[] = [];
  notes.push(
    i.gravity === 0
      ? `environment.gravity is 0 ${i.unitLabel}/s²: nothing falls.`
      : `environment.gravity is ${Number(i.gravity.toPrecision(4))} ${i.unitLabel}/s².`,
  );
  const ignored = new Map(i.ignoredContainerY.map((o) => [o.id, o.y]));
  for (const s of i.seating) {
    if (s.container) {
      const y = ignored.get(s.id);
      notes.push(
        `Container "${s.id}" is in the default "grounded" mode: it sits on the floor and the ` +
          `y written on it is ignored` +
          (y !== undefined ? ` (its y of ${r2(y)} has no effect)` : '') +
          `. To place it at a height, make three changes to object "${s.id}". ` +
          `(1) Its "container" field must become exactly: "container": ${s.freeContainerJson ?? '{..., "mode": "free"}'} ` +
          `— "mode" goes inside the braces of "container", next to "innerWidth"; a "mode" written ` +
          `directly on the object, beside "id" and "x", does nothing. ` +
          `(2) Set the object's y: ${centreArithmetic('container', s.height, i.unitLabel)} ` +
          `(3) If it should stay there instead of falling, add "isStatic": true directly on the ` +
          `object, beside "id" and "x" (not inside "container").`,
      );
    } else {
      notes.push(
        `Object "${s.id}" has seatOn, so it starts sitting on ${s.on}: its y is derived and ` +
          `the y written on it is ignored. To start it somewhere else, remove seatOn and set ` +
          `y: ${centreArithmetic('object', s.height, i.unitLabel)}` +
          (s.sliderWins
            ? // A fact, on purpose (VM finding O17): this note reaches only the
              // objects remix stage, which cannot write `controls`, so an
              // instruction to change the slider cannot be followed (tried
              // 2026-12-14). Taught on /docs/facing#remix; fix in parking_lot.md.
              ` It also has a position.y slider, and the slider's defaultValue decides where it starts.`
            : ''),
      );
    }
  }
  for (const m of i.misplacedContainerMode ?? []) {
    notes.push(
      `Object "${m.id}" has "mode": "${m.mode}" written directly on the object, beside "id" ` +
        `and "x", where it does nothing. Remove it from there. "mode" only works inside the ` +
        `braces of the object's "container" field.`,
    );
  }
  for (const o of i.offCanvas) {
    notes.push(
      `${describeOffCanvas(o, i.unitLabel)}: it is entirely outside the ` +
        `${r2(i.sceneWidth)} × ${r2(i.sceneHeight)} ${i.unitLabel} scene and cannot be seen. ` +
        `Move it inside the scene.`,
    );
  }
  return notes;
}
