import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import DocsLayout from './DocsLayout';

// ---------------------------------------------------------------------------
// TEACHER-FACING DRAFT (2026-12-09, Bill's request). The first page in these
// docs written for a teacher rather than the dev team. It is a seed for an
// eventual teacher guide, not that guide — do not grow it further without Bill.
// It holds FIVE sections: `#beta` first (2026-12-12, the target of the beta
// notice; strings `beta.*` in src/locales), then four, each its own topic:
//   1. Which way objects face (2026-12-09). Mechanism: Notes_on_Facing_Refactor.md
//      and src/lib/facing.ts. If the facing rules change, change this page with them.
//   2. Which physics engine to use (#engines, 2026-12-10; Bill asked for it here
//      rather than on a page of its own). Every number in it comes from the VM
//      drive 2026-12-10-rapier-vs-planck (build 5ae21c8, 480 Hz x 8), copied into
//      Notes_on_Engine_Upgrades_Refactor.md. Re-measure before changing a number,
//      and re-check the section on any engine bump. It does not mention rapier_wbt.
//   3. Cups, hoops and other containers (#containers, 2026-12-12; Bill asked for
//      it after #1635, where a hoop written at y 20 sat on the floor). A first
//      draft of the wording, to be refined. It is where the `container-y-ignored`
//      message in src/lib/containerExpansion.ts sends the reader, so change the
//      two together.
//   4. Starting an object on a surface (#seating, 2026-12-12; Bill asked for it
//      alongside the information box, whose seating lines link here). First
//      draft. Mechanism: the seating pass in src/lib/objectExpansion.ts.
// Keep all four to what a teacher can see and change.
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
  // A link from outside the page (the container notice on the canvas) arrives
  // with a hash before the section exists, so the browser does not scroll.
  // It runs again on every navigation, because the Beta tag in the nav bar
  // links to `#beta` and can be clicked while this page is already open.
  const { hash, key } = useLocation();
  useEffect(() => {
    const id = hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, [hash, key]);
  return (
    <DocsLayout
      title="Which way objects face, which physics engine to use, containers, and seating"
      subtitle="Draft for teachers. How GIST decides whether a truck, a cart or a skater points left or right, when to switch the physics engine, how to place a cup or a hoop, and how to start an object resting on a surface."
    >
      <Note title="Draft page">
        This is an early, teacher-facing page. It says what to expect from a beta,
        and covers five things: which way
        objects face, <a href="#engines" className="underline">which physics
        engine to use</a>,{' '}
        <a href="#containers" className="underline">cups, hoops and other
        containers</a>,{' '}
        <a href="#seating" className="underline">starting an object on a
        surface</a>, and{' '}
        <a href="#remix" className="underline">how to word a Remix
        request</a>. It ends with{' '}
        <a href="#falling" className="underline">a worked example</a>: falling
        with and without air. GIST is in beta, and this page will become part of a
        fuller teacher guide later.
      </Note>

      {/* #beta is where the nav bar's Beta tag, the information box and the
          create hint all send the reader (strings `beta.*` in src/locales).
          Keep it short, and name kinds of error, not bugs. */}
      <h1 id="beta" className="!text-2xl !mb-2 scroll-mt-24">GIST is in beta: what to expect</h1>
      <p>
        A simulation here is written by an AI model from your prompt. It can
        look right and still be wrong, so{' '}
        <strong>check it before you teach with it</strong>: press play, and
        compare what happens with what you expect.
      </p>
      <ul>
        <li>
          <strong>The scene may not be the one you asked for.</strong> An object
          can start in the wrong place, out of view, or with a setting you did
          not ask for. The amber box above each simulation lists what GIST can
          tell about the start: gravity, what is resting on what, and any
          object entirely out of view.
        </li>
        <li>
          <strong>Shapes are approximate.</strong> Each picture collides as a
          simplified outline, so contact may not match the picture exactly.
        </li>
        <li>
          <strong>Motion is approximate.</strong> The physics engines are close
          to the textbook in most classroom cases and off in some. See{' '}
          <a href="#neither" className="underline">what neither engine does
          well yet</a>.
        </li>
      </ul>
      <p>
        Prompts that describe one setup work best. If the result is wrong,
        generate it again, or use Remix to fix one thing.
      </p>

      <hr />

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
          <strong>Clock faces, billiard balls and the milk carton</strong> are
          left alone, because turning them would write their numbers and
          letters backwards.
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

      <h2 id="neither" className="scroll-mt-24">What neither engine does well yet</h2>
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

      <hr />

      <h1 id="containers" className="!text-2xl !mb-2 scroll-mt-24">Cups, hoops and other containers</h1>
      <p>
        A <strong>container</strong> is an open shape that can catch or carry
        another object: a cup, a bucket, an open box, a wagon, a basketball
        hoop. GIST builds it from a few measurements instead of a picture, so
        that a ball really can drop into it.
      </p>
      <Note title="The rule">
        A container sits on the floor unless you say otherwise. To put one up in
        the air, it needs two things: <code>&quot;mode&quot;: &quot;free&quot;</code>{' '}
        so it goes where you place it, and{' '}
        <code>&quot;isStatic&quot;: true</code> so it stays there.
      </Note>

      <h2>What you will see</h2>
      <ul>
        <li>
          A container starts resting on the floor, whatever height is written for
          it. Changing its <code>y</code> in the JSON, or dragging it upward,
          does not lift it.
        </li>
        <li>
          When a height is written and ignored, GIST says so in an amber
          notice at the top of the simulation. The notice names the container
          and says its <code>y</code> is ignored.
        </li>
        <li>
          A container can still be moved left and right.
        </li>
      </ul>

      <h2>Why it works this way</h2>
      <p>
        Most containers in a physics lesson stand on something: a cup on the
        floor waiting for a ball, a wagon that rolls. Working out the exact
        height that puts a cup flush on the floor is fiddly, so GIST does it for
        you and ignores the height in the JSON. A hoop on a wall is the less
        common case, and you have to ask for it.
      </p>

      <h2>Putting a container up in the air</h2>
      <p>
        <strong>In your prompt</strong>, say where it is and that it does not
        move, for example{' '}
        <em>&ldquo;a hoop fixed in place 3 metres above the floor&rdquo;</em>. If
        the hoop still lands on the floor, use Remix and ask for it directly:{' '}
        <em>
          &ldquo;make the hoop a free container at a height of 3 m, and make it
          static&rdquo;
        </em>
        . There are worked examples under{' '}
        <a href="#remix" className="underline">how to word a Remix request</a>.
      </p>
      <p>
        <strong>In the simulation&apos;s JSON</strong>, make two changes to the
        container object:
      </p>
      <ul>
        <li>
          Inside <code>&quot;container&quot;</code>, add{' '}
          <code>&quot;mode&quot;: &quot;free&quot;</code>. Now <code>y</code> is
          used, and it is the height of the container&apos;s <em>centre</em>.
        </li>
        <li>
          On the object itself, add <code>&quot;isStatic&quot;: true</code>.
          Without it the container is an ordinary object with weight, and it
          falls as soon as you press Play.
        </li>
      </ul>
      <Snippet>{`{
  "id": "hoop",
  "x": 45,
  "y": 20,
  "container": {
    "innerWidth": 4,
    "wallHeight": 1,
    "mode": "free"
  },
  "isStatic": true
}`}</Snippet>
      <p>
        This hoop hangs with its centre 20 units above the floor and does not
        move when the ball hits it. Take out <code>&quot;isStatic&quot;: true</code>{' '}
        and it drops. Take out <code>&quot;mode&quot;: &quot;free&quot;</code>{' '}
        and it sits on the floor again.
      </p>
      <p>
        Where <code>&quot;mode&quot;</code> goes matters. It belongs inside the
        braces of <code>&quot;container&quot;</code>, as in the example. Written
        one level up, beside <code>&quot;id&quot;</code> and{' '}
        <code>&quot;x&quot;</code>, it does nothing, and the information box
        tells you so. <code>&quot;isStatic&quot;</code> is the other way round:
        it goes on the object, not inside <code>&quot;container&quot;</code>.
      </p>
      <p>
        Do not add <code>width</code>, <code>height</code> or <code>svg</code> to
        a container. GIST works those out from <code>innerWidth</code> and{' '}
        <code>wallHeight</code> and ignores anything written there.
      </p>

      <hr />

      <h1 id="seating" className="!text-2xl !mb-2 scroll-mt-24">Starting an object on a surface</h1>
      <p>
        An object can be told to start <strong>seated</strong>: resting on the
        floor, on a ramp, or on a table. In the JSON this is one line on the
        object, <code>seatOn</code>. GIST then works out the height for you, and
        on a ramp the tilt as well.
      </p>
      <Note title="The rule">
        A seated object ignores its own <code>y</code>. If an object is on the
        floor when you wanted it in the air, look for a <code>seatOn</code>{' '}
        line and take it out.
      </Note>

      <h2>What you will see</h2>
      <ul>
        <li>
          The information box above the simulation lists each seated
          object and what it sits on, for example{' '}
          <em>&ldquo;crate&rdquo; starts sitting on the floor</em>.
        </li>
        <li>
          Seating sets the <em>starting</em> position only. Once you press Play
          the object is free: it slides, rolls, falls off the end of the table.
        </li>
        <li>
          On a ramp, the object starts tilted to lie along the slope.
        </li>
        <li>
          Some objects settle by a small amount in the first instant. GIST seats
          an object by the box around its picture, and a picture with a curved
          or uneven underside sits a little above the surface.
        </li>
      </ul>

      <h2>Why it works this way</h2>
      <p>
        An object&apos;s <code>y</code> is the height of its <em>centre</em>, so{' '}
        <code>y: 0</code> puts it half below the floor. Resting a crate exactly
        on the floor would mean working out half its height by hand, and on a
        ramp it would take trigonometry. <code>seatOn</code> does that
        arithmetic.
      </p>

      <h2>The three places an object can sit</h2>
      <ul>
        <li>
          <code>&quot;seatOn&quot;: &quot;ground&quot;</code>: on the floor. The
          simulation needs a floor, which means <code>&quot;bottom&quot;</code>{' '}
          in the environment&apos;s <code>walls</code>.
        </li>
        <li>
          <code>&quot;seatOn&quot;: &quot;ramp1&quot;</code>, where{' '}
          <code>ramp1</code> is the <code>id</code> of a ramp: on the slope, at
          the object&apos;s <code>x</code>.
        </li>
        <li>
          <code>&quot;seatOn&quot;: &quot;table&quot;</code>, where{' '}
          <code>table</code> is the <code>id</code> of a bench or table: on its
          top, at the object&apos;s <code>x</code>.
        </li>
      </ul>
      <p>
        If the object&apos;s <code>x</code> is past the end of the ramp or
        table, GIST moves it to the nearest end.
      </p>
      <Snippet>{`{
  "id": "crate",
  "svg": "crate",
  "x": 12,
  "y": 0,
  "width": 2,
  "height": 2,
  "seatOn": "ground"
}`}</Snippet>
      <p>
        This crate starts resting on the floor at <code>x</code> = 12. The{' '}
        <code>y: 0</code> is a placeholder; any number there is ignored.
      </p>

      <h2>When the object should start in the air</h2>
      <p>
        The AI sometimes adds <code>seatOn</code> to an object that was meant to
        be dropped or thrown. Two ways to fix it:
      </p>
      <ul>
        <li>
          <strong>In your prompt or a Remix</strong>, give the height, for
          example <em>&ldquo;the ball starts 10 metres above the floor&rdquo;</em>.
        </li>
        <li>
          <strong>In the JSON</strong>, delete the <code>seatOn</code> line and
          set <code>y</code> to the height of the object&apos;s centre.
        </li>
      </ul>

      <h2>Seating and a height slider</h2>
      <p>
        If the simulation has a slider for the object&apos;s height, the slider
        decides where the object starts, even when the object has a{' '}
        <code>seatOn</code> line. The information box says so. To make the
        object start on the surface, either set the slider there or remove the
        slider.
      </p>
      <p>
        Cups and other containers are seated on the floor without a{' '}
        <code>seatOn</code> line. See{' '}
        <a href="#containers">Cups, hoops and other containers</a>.
      </p>

      <hr />

      {/* #remix (2026-12-13, Bill): the words that cue the model. Every
          example here was run on live; the sim numbers are in
          GIST_LLM_Context_and_Prompting.md. Add a row only for a request
          that has been tried, and say what it produced. */}
      <h1 id="remix" className="!text-2xl !mb-2 scroll-mt-24">How to word a Remix request</h1>
      <p>
        A simulation is a small program, and Remix is how you ask an AI model
        to edit it. The model reads your words literally and changes as little
        as it can. Some words reliably produce the change you want and some do
        not, so it helps to know a few of them.
      </p>
      <Note title="The rule">
        Say everything the object needs in one request: which object, where it
        goes (a number and a unit), and whether it stays there. Then read the
        amber box above the new simulation to check what you got.
      </Note>

      <h2>Three habits</h2>
      <ul>
        <li>
          <strong>Use the object&apos;s name</strong> as the amber box writes
          it, for example <em>the cup</em> for{' '}
          <em>&ldquo;cup&rdquo; starts sitting on the floor</em>.
        </li>
        <li>
          <strong>Give a number and a unit</strong>: <em>3 metres</em>, not{' '}
          <em>higher</em>.
        </li>
        <li>
          <strong>Ask for the position and for staying there together.</strong>{' '}
          To the model these are two separate settings. If you ask for one, it
          may leave the other as it was, or undo it.
        </li>
      </ul>

      <h2>Example: a cup up in the air</h2>
      <p>
        The starting simulation has a cup standing on the floor. The goal is a
        cup that hangs 3 metres up and does not fall.
      </p>
      <ul>
        <li>
          <em>&ldquo;Raise the cup to 3 meters.&rdquo;</em> The cup moved up to
          3 metres, and then fell when Play was pressed. Nothing in the request
          said it should stay.
        </li>
        <li>
          <em>&ldquo;Make sure the cup stays put.&rdquo;</em> Asked next, on its
          own. The model made the cup immovable and also set it back on the
          floor. It read &ldquo;stays put&rdquo; as &ldquo;resting on the
          floor&rdquo;.
        </li>
        <li>
          <em>
            &ldquo;Lift the cup to 3 meters and make sure it stays put.&rdquo;
          </em>{' '}
          This worked: the cup hangs with its bottom 3 metres up and does not
          move.
        </li>
      </ul>

      <h2>If the object has a height slider, use the slider</h2>
      <p>
        Some simulations come with a slider for an object&apos;s height. The
        amber box then says, for example,{' '}
        <em>
          &ldquo;ball&rdquo; is set to sit on the floor, but its height slider
          decides where it starts
        </em>
        . Set the height with that slider. A Remix request does not change the
        slider&apos;s setting, so the object still starts where the slider
        puts it.
      </p>
      <p>
        The slider sets the height of the object&apos;s centre, not of its
        bottom. In one test, a ball 3 metres across had a height slider at 5.
        The request{' '}
        <em>
          &ldquo;Start the ball with its bottom 5 meters above the floor.&rdquo;
        </em>{' '}
        left the slider at 5, so the ball still started with its bottom 3.5
        metres up. Moving the slider to 6.5 puts the bottom at 5 metres.
      </p>
      <p>
        If a request does not work after two tries, it is usually quicker to
        make the change yourself with Tweak JSON. The sections on{' '}
        <a href="#containers" className="underline">containers</a> and{' '}
        <a href="#seating" className="underline">seating</a> show the lines to
        change.
      </p>

      <hr />

      {/* #falling (2026-12-13, punch list M8): the first worked example of
          "first pass, then tweak". Benchmark B19; every step was run on a
          model (sims #1652 and #1668) and timed on a local build. Steps 4
          and 5 were re-measured 2026-12-14 on #1687's JSON (0.01 kg feather;
          VM finding O18). Keep the headings: the next worked example should
          reuse them. */}
      <h1 id="falling" className="!text-2xl !mb-2 scroll-mt-24">A worked example: falling with and without air</h1>
      <p>
        GIST rarely gets a lesson right in one go. The reliable way to work is
        a first pass from your prompt, then a few small changes. This example
        follows one lesson from start to finish: a heavy object and a light one
        dropped together, first without air and then with it.
      </p>
      <Note title="The pattern">
        Generate. Read the amber box. Fix the start with one Remix request.
        Then use the controls and read the graph.
      </Note>

      <h2>1. The first pass</h2>
      <p>
        The prompt was:{' '}
        <em>
          &ldquo;Drop a bowling ball and a feather from 3 meters at the same
          moment, first with no air and then with air resistance on. Graph the
          speed of each one against time and show me which hits first.&rdquo;
        </em>
      </p>
      <p>What came back, and what usually comes back for a dropped object:</p>
      <ul>
        <li>
          <strong>Nothing falls.</strong> Both objects start on the floor. The
          model often does this to anything that starts at rest.
        </li>
        <li>
          <strong>The objects are huge</strong>: a bowling ball 4 metres
          across. This is on purpose, so that you can see them, and it does not
          spoil this lesson. Gravity and the motion are still correct.
        </li>
        <li>
          There is a switch called <em>Air Resistance</em> and a graph of
          speed against time. Both are what was asked for.
        </li>
      </ul>

      <h2>2. What the amber box tells you</h2>
      <p>
        The box above the simulation says{' '}
        <em>&ldquo;bowling_ball&rdquo; starts sitting on the floor</em> and the
        same for the feather. That one line explains why pressing Play does
        nothing, and it gives you the names to use in the next step.
      </p>

      <h2>3. One Remix request</h2>
      <p>
        <em>
          &ldquo;Start the bowling ball and the feather with their bottoms 3
          meters above the floor.&rdquo;
        </em>
      </p>
      <p>
        Say <strong>bottoms</strong>. An object&apos;s position is the position
        of its centre, so &ldquo;start them 3 meters up&rdquo; puts both
        centres at 3 metres. The big ball then hangs lower than the small
        feather and lands first even with no air, which teaches the wrong
        thing. With &ldquo;bottoms&rdquo;, both have the same distance to fall.
      </p>

      <h2>4. Use the switch and read the graph</h2>
      <ul>
        <li>
          <strong>Air Resistance off, press Play.</strong> The two land
          together, after about 0.8 seconds. On the graph the two speed lines
          lie on top of each other and rise in a straight line.
        </li>
        <li>
          <strong>Raise Duration to 15 seconds.</strong> It is in the Playback
          panel. With air the feather takes several seconds to land, often
          longer than the 10-second run: about 5 seconds for a feather of
          0.05 kg and about 11 seconds for one of 0.01 kg. The model chooses
          the mass, so yours may differ. If the feather is still in the air
          when the run ends, raise Duration again.
        </li>
        <li>
          <strong>Reset, Air Resistance on, press Play.</strong> The ball
          lands a little later than before, at about 0.9 seconds, and more
          slowly. That is fair for this ball: it is 4 metres across, so it
          catches a lot of air. The feather drifts down at a slow, steady
          speed.
        </li>
        <li>
          <strong>Read the graph.</strong> The ball&apos;s line rises almost
          as before, curving a little. The feather&apos;s line is flat from
          the start, and so low that it runs along the time axis. A flat
          speed line means a steady speed: this is the feather&apos;s
          terminal velocity, about 0.3 metres per second for the 0.01 kg
          feather.
        </li>
      </ul>
      <p>
        If there is no air switch on the page, or if flipping it changes
        nothing on the graph, scroll down to the <em>Debug Mode</em> button
        below the simulation. Its <em>Air resistance</em> menu does the same
        job on every simulation. Use it in step 5 as well.
      </p>

      <h2>5. Add sliders for mass and drag</h2>
      <p>
        A very light feather reaches its terminal velocity in less than a
        tenth of a second, so the graph shows only the flat part. To see the
        whole curve, and to let students explore, ask for sliders:
      </p>
      <p>
        <em>
          &ldquo;Add sliders for the mass and the drag coefficient of the
          bowling ball and of the feather. Let each mass go from 0.01 kg to
          10 kg.&rdquo;
        </em>
      </p>
      <p>
        Give the range. Without one the model picks its own, and the
        feather&apos;s mass slider may stop well below 1 kg.
      </p>
      <p>
        Then set Duration to 3 seconds, so that the fall fills the graph, and
        try these with Air Resistance on. The sliders are greyed out while a
        run is playing. Wait for it to end, or press ⟲, before you move them.
        With the mouse a slider moves in coarse steps. Click it and use the
        arrow keys for an exact value.
      </p>
      <ul>
        <li>
          <strong>Raise the feather&apos;s mass to about 1 kg.</strong> A heavier
          object has a higher terminal velocity. The feather now lands after
          about 1.3 seconds. Its speed line rises, bends over during the
          first half second and goes flat at about 2.6 metres per second. The
          ball still lands at about 0.9 seconds.
        </li>
        <li>
          <strong>Lower the feather&apos;s drag coefficient</strong> from 1.5
          to 0.5. Less drag also means a higher terminal velocity: the 1 kg
          feather lands after about 1.0 seconds, at about 4.4 metres per
          second.
        </li>
        <li>
          <strong>Turn Air Resistance off.</strong> The two land together
          after about 0.8 seconds, wherever the sliders are. Without air,
          mass, drag coefficient and width make no difference.
        </li>
      </ul>
      <p>
        Width matters too. GIST uses an object&apos;s width as a stand-in for
        the area that faces the air as it falls. A feather with the same mass
        and drag coefficient but half the width feels half the air resistance
        at the same speed, so it speeds up for longer and reaches a higher
        terminal velocity: about 0.37 metres per second for the 0.01 kg
        feather, where the full-width one reaches about 0.26. Its height
        makes no difference.
      </p>
      <p>
        To check a setting, hold Shift and click an object. A small box shows
        the mass and the drag coefficient it has now.
      </p>
      <p>
        A feather of 1 kg is not much like a feather. That is the point of
        the comparison, not a trick. It has the same shape and size and 100
        times the mass, and only with air does that change how it falls.
      </p>

      <h2>The finished example</h2>
      <p>
        The library has a hand-made version of this lesson with smaller
        objects and force arrows:{' '}
        <a href="/simulation/bowling-ball-and-feather" className="underline">
          Bowling Ball and Feather Drop
        </a>
        . Its description explains what to look for, and its arrows show the
        drag on the feather growing until it cancels the weight.
      </p>
    </DocsLayout>
  );
}

export default Facing;
