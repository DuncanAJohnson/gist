import DocsLayout from './DocsLayout';
import { Note, TryIt } from './JsonGuideParts';
import { Choice, LiveLesson, Option, type Block, type ChangeBlock } from './LiveLesson';
import type { SimulationConfig } from '../../components/JsonSimulation';

/**
 * The first live guide page (Bill, 2026-12-28, under M6). It covers what
 * #containers and #seating cover in Facing.tsx; those sections stay until
 * Bill has driven this page.
 */

const START: SimulationConfig = {
  title: 'Where things start',
  objects: [
    { id: 'cup', x: 1.8, y: 3, container: { innerWidth: 1.2, wallHeight: 1.1 }, mass: 1 },
    { id: 'ball', svg: 'basketball', x: 3.9, y: 0, width: 0.8, height: 0.8, seatOn: 'ground', mass: 0.6, restitution: 0.6 },
    { id: 'table', x: 0, y: 0, bench: { y: 1.6, from: 4.9, to: 7.9, thickness: 0.16 } },
  ],
  environment: { walls: ['bottom'], gravity: 9.8, unit: 'm', pixelsPerUnit: 100, physicsEngine: 'rapier' },
};
const EDITABLE = ['cup', 'ball'] as const;
/** Beside the table, and on it with room for both. */
const PLACES: Record<string, { beside: number; onTable: number }> = {
  cup: { beside: 1.8, onTable: 6.9 },
  ball: { beside: 3.9, onTable: 5.5 },
};

/** Full height of the cup: its inside depth plus its floor (as thick as a wall by default). */
const cupHeight = (c: Record<string, unknown>) =>
  Number(c.wallHeight) + Number(c.floorThickness ?? c.wallThickness ?? 0.12 * Number(c.innerWidth));

function choices(b: Block, change: ChangeBlock) {
  const place = (seatOn: string | null) => change((n) => {
    if (seatOn) n.seatOn = seatOn; else delete n.seatOn;
    n.y = seatOn ? 0 : 3;
    n.x = PLACES[n.id][seatOn === 'table' ? 'onTable' : 'beside'];
  });
  return (
    <>
      <Choice label="1. Where does it start?">
        <Option on={!b.seatOn} onPick={() => place(null)}>Up in the air</Option>
        <Option on={b.seatOn === 'ground'} onPick={() => place('ground')}>On the floor</Option>
        <Option on={b.seatOn === 'table'} onPick={() => place('table')}>On the table</Option>
      </Choice>
      <Choice label="2. Does it stay there?">
        <Option on={!b.isStatic} onPick={() => change((n) => { delete n.isStatic; })}>No, it can move</Option>
        <Option on={!!b.isStatic} onPick={() => change((n) => { n.isStatic = true; })}>Yes, fixed</Option>
      </Choice>
    </>
  );
}

// Only the two forms that have been tried on the model: "#remix" and
// "#falling" in Facing.tsx say on which simulations. For the floor and the
// table there is no tried sentence, so none is shown.
function remix(b: Block): string | null {
  if (b.seatOn) return null;
  const height = b.container ? cupHeight(b.container) : b.height ?? 0;
  const bottom = Math.round((b.y - height / 2) * 10) / 10;
  if (!(bottom > 0)) return null;
  return b.isStatic
    ? `Lift the ${b.id} to ${bottom} meters and make sure it stays put.`
    : `Start the ${b.id} with its bottom ${bottom} meters above the floor.`;
}

function MiddlePicture() {
  return (
    <svg viewBox="0 0 520 210" role="img" aria-label="Two balls. With y at 2 the middle of the ball is 2 meters up. With y at 0 the ball is half below the floor." className="w-full max-w-xl">
      <rect width="520" height="210" fill="#e2e8f0" rx="8" />
      <rect y="160" width="520" height="50" fill="#666" />
      <g fontSize="15" fontFamily="ui-monospace, monospace" fill="#1f2937">
        <circle cx="130" cy="70" r="32" fill="#f97316" />
        <circle cx="130" cy="70" r="4" fill="#1f2937" />
        <path d="M130 74V160" stroke="#1f2937" strokeWidth="1.5" strokeDasharray="5 4" />
        <text x="176" y="75">"y": 2</text>
        <circle cx="370" cy="160" r="32" fill="#f97316" fillOpacity="0.75" stroke="#f97316" strokeWidth="2" />
        <circle cx="370" cy="160" r="4" fill="#1f2937" />
        <text x="416" y="150">"y": 0</text>
      </g>
      <text x="370" y="110" textAnchor="middle" fontSize="13" fill="#1f2937">half below the floor</text>
      <text x="138" y="128" fontSize="13" fill="#1f2937">2 m to its middle</text>
    </svg>
  );
}

function WhereThingsStart() {
  return (
    <DocsLayout title="Where things start" subtitle="The simulation below is a real one. Press the buttons, drag things or type in the block, then press ▶. Nothing here is saved.">
      <LiveLesson start={START} editable={EDITABLE} choices={choices} remix={remix} />

      <h2>Try these four</h2>
      <TryIt title="On the simulation above">
        <li>Press ▶ with the cup <b>up in the air</b>. It falls: being placed up there does not hold it up.</li>
        <li>Press <b>Yes, fixed</b>, then ▶. Now it stays. The block has a new line, <code>"isStatic": true</code>.</li>
        <li>Press <b>On the floor</b>. The block has another new line, <code>"seatOn": "ground"</code>. Now change <code>y</code> to 3. Nothing moves, because a seated object ignores its height. Delete the <code>seatOn</code> line and up it goes.</li>
        <li>Put the cup and the ball <b>on the table</b>. The amber box says what each one sits on. That box is the quickest way to check where things start in any simulation.</li>
      </TryIt>

      <h2>Two settings, two questions</h2>
      <div className="not-prose overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm [&_code]:rounded [&_code]:bg-gray-100 [&_code]:px-1 [&_td]:border-b [&_td]:border-gray-200 [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top [&_th]:border-b [&_th]:border-gray-300 [&_th]:py-2 [&_th]:pr-4">
          <thead><tr><th>You want it</th><th>In its block</th></tr></thead>
          <tbody>
            <tr><td className="font-semibold">On the floor</td><td><code>"seatOn": "ground"</code></td></tr>
            <tr><td className="font-semibold">On a table or ramp</td><td><code>"seatOn": "table"</code>, using the table's or ramp's own <code>id</code></td></tr>
            <tr><td className="font-semibold">Up in the air</td><td>No <code>seatOn</code> line, and a height in <code>y</code></td></tr>
            <tr><td className="font-semibold">Held where it is</td><td>Any of these, plus <code>"isStatic": true</code></td></tr>
          </tbody>
        </table>
      </div>

      <p>This works the same way for every picture, and for cups, hoops and wagons. Tables and ramps are the surfaces, so they need neither line: they never move.</p>

      <h2>The height is measured to the middle</h2>
      <p>When GIST seats an object it works out the height and ignores <code>y</code>. When it does not, <code>y</code> is the height of the object's middle.</p>
      <div className="not-prose"><MiddlePicture /></div>

      <Note title="If you see &quot;mode&quot; in a cup's block">
        It is an older way to say the same thing, and it still works. <code>"grounded"</code> means on the floor and <code>"free"</code> means use <code>y</code>. You do not need to write it.
      </Note>
      <Note title="If there is a height slider">
        The slider decides where the object starts, even when the object is set to sit on something. Set the height with the slider.
      </Note>
    </DocsLayout>
  );
}

export default WhereThingsStart;
