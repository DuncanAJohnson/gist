import DocsLayout from './DocsLayout';

// ---------------------------------------------------------------------------
// TEACHER-FACING DRAFT (2026-12-09, Bill's request). The first page in these
// docs written for a teacher rather than the dev team, and deliberately scoped
// to ONE feature: which way objects face. It is a seed for an eventual teacher
// guide, not that guide — do not grow it into one here. Keep it to what a
// teacher can see and change; the mechanism lives in Notes_on_Facing_Refactor.md
// and src/lib/facing.ts. If the facing rules change, change this page with them.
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

function Facing() {
  return (
    <DocsLayout
      title="Which way objects face"
      subtitle="Draft for teachers. How GIST decides whether a truck, a cart or a skater points left or right, and how to change it."
    >
      <Note title="Draft page">
        This is an early, teacher-facing page about one feature only. GIST is in
        beta, and this page will become part of a fuller teacher guide later.
      </Note>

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
    </DocsLayout>
  );
}

export default Facing;
