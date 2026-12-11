import DocsLayout from './DocsLayout';

// ---------------------------------------------------------------------------
// TEACHER-FACING DRAFT (2026-12-09, Bill's request). The first page in these
// docs written for a teacher rather than the dev team. It is a seed for an
// eventual teacher guide, not that guide — do not grow it further without Bill.
// It holds TWO sections, each its own topic:
//   1. Which way objects face (2026-12-09). Mechanism: Notes_on_Facing_Refactor.md
//      and src/lib/facing.ts. If the facing rules change, change this page with them.
//   2. Which physics engine to use (#engines, 2026-12-10; Bill asked for it here
//      rather than on a page of its own). Every number in it comes from the VM
//      drive 2026-12-10-rapier-vs-planck (build 5ae21c8, 480 Hz x 8), copied into
//      Notes_on_Engine_Upgrades_Refactor.md. Re-measure before changing a number,
//      and re-check the section on any engine bump. It does not mention rapier_wbt.
// Keep both to what a teacher can see and change.
// ---------------------------------------------------------------------------

function Note({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="not-prose my-4 rounded-lg border border-blue-300 bg-blue-50 px-4 py-3 text-sm leading-relaxed text-blue-900">
      <div className="font-semibold mb-1">{title}</div>
      <div className="[&_code]:bg-black/10 [&_code]:px-1 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-[0.85em]">
        {children}
      </div>
    </div>
  );
}

function Snippet({ children }: { children: string }) {
  return (
    <pre className="not-prose my-4 overflow-x-auto rounded-lg bg-gray-900 px-4 py-3 text-sm leading-relaxed text-gray-100">
      <code className="!bg-transparent !p-0 text-gray-100">{children}</code>
    </pre>
  );
}

const rules: { situation: string; faces: string }[] = [
  { situation: 'Moving left', faces: 'Left' },
  { situation: 'Moving right', faces: 'Right' },
  { situation: 'At rest, then pushed left (or speeding up to the left)', faces: 'Left' },
  { situation: 'Moving straight up or down, or not moving at all', faces: 'Right' },
  { situation: 'Sitting on flat ground or a table, at rest', faces: 'Right' },
  { situation: 'Sitting on a ramp, at rest', faces: 'Down the slope' },
  { situation: 'On a ramp and pushed or launched up the slope', faces: 'Up the slope' },
  { situation: 'Moving one way while being pushed the other (slowing down)', faces: 'The way it is moving' },
];

// One row per classroom situation. `use` is the engine to pick; `other` is what
// a teacher would see on the engine NOT picked. Source rows of the VM table are
// named in the trailing comments.
const engineRows: { situation: string; use: string; other: string }[] = [
  {
    // Part 1 rows; 3-ramp-*, 8-*
    situation: 'Sliding on flat ground, ramps, thrown objects, pushes, and friction holding or letting go',
    use: 'Either',
    other: 'Nothing. The two engines agree with the textbook and with each other to better than 0.3%.',
  },
  {
    // 2-e1-1into1, 2-e1-1into3, 2-e1-3into1, 2-e0.5-1into1
    situation: 'Two blocks collide and bounce apart',
    use: 'Planck',
    other: 'On the default engine an "elastic" collision loses 4–13% of its kinetic energy. Momentum is still conserved.',
  },
  {
    // 2-e0-1into1, 2-e0-3into1
    situation: 'Two blocks collide and stick together',
    use: 'Either',
    other: 'Nothing. Both give the textbook speeds.',
  },
  {
    // 2-x-ballonbox-*
    situation: 'A ball bounces on a box, book or crate that is lying on the floor',
    use: 'Planck',
    other: 'On the default engine the ball bounces much too low: under half the expected height off a 1 kg box, about 90% off a 10 kg box.',
  },
  {
    // 1-box
    situation: 'A box dropped flat, bouncing',
    use: 'Planck',
    other: 'On the default engine the box starts to tumble after two or three bounces.',
  },
  {
    // 1-e0.2 .. 1-e0.9
    situation: 'A ball bouncing on the floor until it stops',
    use: 'Default',
    other: 'Planck stops the ball dead once its bounces fall below about 5 cm.',
  },
  {
    // 3-rest-20/100/280
    situation: 'Anything at rest, seen up close',
    use: 'Default',
    other: 'Planck holds blocks and carts 1.5 cm above what they sit on. You cannot see it at 20 pixels per metre; it is a 4 pixel gap at 280.',
  },
  {
    // 3-stack5-touch
    situation: 'A stack of boxes',
    use: 'Default',
    other: 'The stack stands on both, but on Planck there is daylight between the boxes: a stack of five is about 8 cm too tall.',
  },
  {
    // 4-slide-0.02, 4-drop-0.02, 6-baseball-*, 6-bowling_ball-*
    situation: 'Objects smaller than about 10 cm, and small balls rolling',
    use: 'Default',
    other: 'On Planck a 2 cm block slides tipped onto its corner, and a 20 cm ball rolls 1.7% slow. A 40 cm ball is fine on both.',
  },
  {
    // 10-cost
    situation: 'Scenes with many objects',
    use: 'Default',
    other: 'Planck needs about 2.7 times the computing per frame. In a 20-box scene that showed as a longer pause after pressing play (about half a second more).',
  },
];

// Every case where both engines miss by more than 5% or misbehave visibly
// (VM findings section 3). The honest-beta list: do not soften it.
const neither: { title: string; body: string }[] = [
  {
    title: 'A "perfectly bouncy" ball does not keep its height.',
    body: 'With restitution set to 1, the default engine loses about 0.7% of the height on each bounce and Planck gains about 0.65%. Either way it is about 5% within a 10 second run, and it keeps growing.',
  },
  {
    title: 'Two dynamics carts meeting head-on pop a wheelie.',
    body: 'The carts tilt 8–19° on impact on both engines, and that rotation takes 9–14% of the energy an elastic collision should keep. For collision lessons, use blocks (for example the ice block), not carts.',
  },
  {
    title: 'Objects only a few centimetres across.',
    body: 'A 2 cm marble bounces 3–6% wrong on both engines, and on Planck it rests almost half its own diameter above the floor. At 20 cm and larger, both engines are within about 1%.',
  },
  {
    title: 'Very fast impacts into something that is itself resting on the ground.',
    body: 'A ball fired hard into a cup should bounce back at 0.3 of its speed. The default engine gives 0.1, so it barely bounces. Planck gives 0.25 but adds a sideways kick that, at the highest speed tried, carried the ball out of the cup.',
  },
  {
    title: 'Very fast objects are never drawn touching what they hit.',
    body: 'At 200 m/s an object moves 3.3 m between two frames, so you see it change direction somewhere between frames. The physics is still right: neither engine passed through a 5 cm wall at any speed up to 200 m/s.',
  },
];

function Facing() {
  return (
    <DocsLayout
      title="Which way objects face, and which physics engine to use"
      subtitle="Draft for teachers. How GIST decides whether a truck, a cart or a skater points left or right, and when to switch the physics engine."
    >
      <Note title="Draft page">
        This is an early, teacher-facing page about two features only: which way
        objects face, and <a href="#engines" className="underline">which physics
        engine to use</a>. GIST is in beta, and this page will become part of a
        fuller teacher guide later.
      </Note>

      <h1 className="!text-2xl !mb-2">Which way objects face</h1>

      <h2>What you will see</h2>
      <p>
        Every picture in GIST&apos;s object library is drawn pointing to the{' '}
        <strong>right</strong>. Without help, a car driving to the left would look
        like it was reversing. So GIST turns objects to face the way they are going.
      </p>
      <p>
        When an object is turned around, its picture <em>and</em> the shape it
        collides with are turned together. What you see is what bumps into things.
        Turning an object around never changes its size or where it starts.
      </p>

      <h2>How GIST decides</h2>
      <p>
        GIST looks at how the object starts moving: first its starting velocity,
        then any push (applied force) or acceleration you gave it. You do not have
        to do anything for the common cases:
      </p>
      <div className="not-prose my-4 overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-300">
              <th className="py-2 pr-4 font-semibold">The object is…</th>
              <th className="py-2 font-semibold">It faces</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.situation} className="border-b border-gray-100 align-top">
                <td className="py-2 pr-4">{r.situation}</td>
                <td className="py-2 font-medium text-gray-900">{r.faces}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        The facing is decided <strong>once, at the start</strong>. An object that
        turns around partway through the simulation keeps the facing it started
        with. A cart rolled up a ramp still faces up the ramp when it rolls back
        down.
      </p>

      <h2>Objects that do not turn on their own</h2>
      <ul>
        <li>
          <strong>Ramps and tables (benches)</strong> never turn around. A ramp
          slopes the way you set it. To make it slope the other way, change which
          side is high, not its facing.
        </li>
        <li>
          <strong>Cups, boxes and wagons built as containers</strong> do not turn
          on their own, so the open side stays where you put it. You can still turn
          one around yourself (see below).
        </li>
        <li>
          <strong>Arrows and clock faces</strong> are left alone, because turning
          them would change their meaning or write their numbers backwards.
        </li>
        <li>
          <strong>Balls, blocks and other symmetrical objects</strong> look the
          same either way, so you will not notice whether they turned.
        </li>
      </ul>

      <h2>Changing it yourself</h2>
      <p>
        Sometimes an object should face <em>against</em> its motion. The usual
        example is a truck backing up: it moves left while still pointing right.
      </p>
      <p>
        <strong>In your prompt</strong>, say so plainly, for example{' '}
        <em>&ldquo;the truck backs into the car behind it&rdquo;</em>. The AI that
        writes the simulation knows about facing and can set it for you.
      </p>
      <p>
        <strong>In the simulation&apos;s JSON</strong>, add a <code>facing</code>{' '}
        line to the object. It takes one of three values:
      </p>
      <ul>
        <li>
          <code>&quot;auto&quot;</code>: let GIST decide, as described above. This
          is what happens when there is no <code>facing</code> line.
        </li>
        <li>
          <code>&quot;right&quot;</code> or <code>&quot;left&quot;</code>: always
          face this way, whatever the object does.
        </li>
      </ul>
      <Snippet>{`{
  "id": "truck",
  "svg": "truck",
  "velocity": { "x": -6, "y": 0 },
  "facing": "right"
}`}</Snippet>
      <p>
        This truck moves to the left while pointing right, so it reads as reversing.
        Take the <code>facing</code> line out and it will face left, as if driving
        forward. Setting <code>facing</code> on a ramp or table has no effect.
      </p>

      <hr />

      <h1 id="engines" className="!text-2xl !mb-2 scroll-mt-24">Which physics engine to use</h1>
      <p>
        GIST can run a simulation on either of two physics engines. The default
        is called <strong>Rapier</strong>; the other is <strong>Planck</strong>.
        For most lessons you will never need to choose. The short rule:
      </p>
      <Note title="The rule">
        Keep the default. Switch to Planck for lessons about collisions and
        bounce energy between objects. Do not use Planck for close-ups or for
        objects smaller than about 10 cm.
      </Note>

      <h2>How to switch</h2>
      <ul>
        <li>
          Open <strong>Debug Mode</strong> below the simulation and choose from
          the <strong>Engine</strong> menu. The page reloads on the new engine.
          If you have changed the simulation without saving, GIST asks first,
          because a reload loses those changes.
        </li>
        <li>
          Or add <code>?engine=planck</code> to the end of the simulation&apos;s
          address (<code>&amp;engine=planck</code> if the address already has a{' '}
          <code>?</code>). Remove it to go back to the simulation&apos;s own
          engine.
        </li>
      </ul>
      <p>
        Both engines replay a simulation exactly the same way every time you
        reload it.
      </p>

      <h2>Which engine for which lesson</h2>
      <div className="not-prose my-4 overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-300">
              <th className="py-2 pr-4 font-semibold">The lesson shows…</th>
              <th className="py-2 pr-4 font-semibold">Use</th>
              <th className="py-2 font-semibold">What you would see on the other engine</th>
            </tr>
          </thead>
          <tbody>
            {engineRows.map((r) => (
              <tr key={r.situation} className="border-b border-gray-100 align-top">
                <td className="py-2 pr-4">{r.situation}</td>
                <td className="py-2 pr-4 font-medium text-gray-900 whitespace-nowrap">{r.use}</td>
                <td className="py-2">{r.other}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>What neither engine does well yet</h2>
      <p>
        GIST is in beta. These are the situations where both engines give a
        visibly wrong or misleading result today:
      </p>
      <ol>
        {neither.map((n) => (
          <li key={n.title}>
            <strong>{n.title}</strong> {n.body}
          </li>
        ))}
      </ol>

      <h2>Where these numbers come from</h2>
      <p>
        Everything in this section was measured on one GIST build (
        <code>5ae21c8</code>, December 2026) at the default settings, by running
        each situation on both engines and comparing with the textbook answer.
        The timings came from a test machine, not a Chromebook, so expect
        slower on classroom hardware.
      </p>
    </DocsLayout>
  );
}

export default Facing;
