import { Link } from 'react-router-dom';
import DocsLayout from './DocsLayout';
import { GuideFoot, GuideSteps, Goal, Note, Says, TryIt } from './JsonGuideParts';

/**
 * JSON guide for teachers, page 2: change one thing.
 *
 * Every result stated on this page was driven on the built site on 2026-12-23
 * (`mvp_handoff` at 789913b, Chrome): the three edits, the five mistakes and
 * the messages quoted. The messages that begin "Invalid JSON:" end in the
 * browser's own words, so another browser words them differently.
 */

const PATH = '/docs/json-change';

const LOOP = [
  { title: 'Open a simulation', sub: 'that works' },
  { title: 'Open its text', sub: 'the Edit JSON button' },
  { title: 'Change one value', sub: '9.8 becomes 1.62' },
  { title: 'Save', sub: 'a new numbered copy' },
  { title: 'Play and compare', sub: 'did it do what you meant?' },
];

function EditLoop() {
  const w = 150, gap = 34, y = 20, h = 64;
  const x = (i: number) => 10 + i * (w + gap);
  return (
    <svg
      viewBox="0 0 930 160"
      role="img"
      aria-label="The edit loop: open a simulation that works, open its text, change one value, save, press Play and compare, then go round again for the next change."
      className="h-auto w-full min-w-[640px]"
    >
      <defs>
        <marker id="json-loop-arrow" markerWidth="9" markerHeight="8" refX="8" refY="4" orient="auto">
          <path d="M0,0 L9,4 L0,8 z" className="fill-gray-600" />
        </marker>
      </defs>
      {LOOP.map((s, i) => (
        <g key={s.title}>
          <rect x={x(i)} y={y} width={w} height={h} rx={5}
            className={i === 2 ? 'fill-indigo-50 stroke-primary stroke-[1.6]' : 'fill-white stroke-gray-400 stroke-[1.2]'} />
          <text x={x(i) + w / 2} y={y + 28} textAnchor="middle" className="fill-gray-900 text-[13px] font-semibold">{s.title}</text>
          <text x={x(i) + w / 2} y={y + 46} textAnchor="middle" className="fill-gray-500 text-[11px]">{s.sub}</text>
          {i < LOOP.length - 1 ? (
            <line x1={x(i) + w} y1={y + h / 2} x2={x(i + 1) - 2} y2={y + h / 2} className="stroke-gray-600 stroke-[1.4]" markerEnd="url(#json-loop-arrow)" />
          ) : null}
        </g>
      ))}
      <path d={`M${x(4) + w / 2},${y + h} V126 H${x(1) + w / 2} V${y + h + 2}`} className="fill-none stroke-gray-600 stroke-[1.4]" markerEnd="url(#json-loop-arrow)" />
      <text x={(x(1) + x(4) + w) / 2} y={146} textAnchor="middle" className="fill-gray-500 text-[11px]">one more change</text>
    </svg>
  );
}

const bad = 'rounded-sm border-b-2 border-red-500 bg-red-100 px-0.5 text-red-800';
const quiet = 'rounded-sm border-b-2 border-amber-500 bg-amber-100 px-0.5 text-amber-900';
const mark = 'align-super font-sans text-[10px] font-bold text-gray-700';
const chip = 'ml-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold';

function FiveMistakes() {
  return (
    <div className="not-prose my-5 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-primary">Find the five mistakes</div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <pre className="m-0 overflow-x-auto rounded-lg bg-gray-50 px-4 py-3 font-mono text-sm leading-7 text-gray-800">
{'{\n'}
{'  "id": "ball",\n'}
{'  "x": 40'}<span className={bad}>&nbsp;</span><span className={mark}>1</span>{'\n'}
{'  "y": '}<span className={quiet}>"10 m"</span><span className={mark}>2</span>{',\n'}
{'  "'}<span className={quiet}>Width</span>{'"'}<span className={mark}>3</span>{': 6,\n'}
{'  "height": 6,\n'}
{'  "svg": '}<span className={bad}>baseball</span><span className={mark}>4</span><span className={bad}>,</span><span className={mark}>5</span>{'\n'}
{'}'}
        </pre>
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-gray-800 [&_code]:rounded [&_code]:bg-gray-100 [&_code]:px-1 [&_code]:text-[0.85em]">
          <li>A comma is missing at the end of the line. <span className={`${chip} bg-red-100 text-red-800`}>refused</span></li>
          <li>A number is written in quotes, with a unit. Write <code>10</code>. <span className={`${chip} bg-amber-100 text-amber-900`}>accepted</span></li>
          <li>A capital letter. The word is <code>width</code>. <span className={`${chip} bg-amber-100 text-amber-900`}>accepted</span></li>
          <li>A word without quotes. Write <code>"baseball"</code>. <span className={`${chip} bg-red-100 text-red-800`}>refused</span></li>
          <li>A comma after the last line of a group. <span className={`${chip} bg-red-100 text-red-800`}>refused</span></li>
        </ol>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-2 border-t border-gray-200 pt-3 text-sm text-gray-700 sm:grid-cols-2">
        <div><span className={`${chip} ml-0 bg-red-100 text-red-800`}>refused</span> GIST shows a red message and saves nothing. Your text stays in the panel so you can fix it.</div>
        <div><span className={`${chip} ml-0 bg-amber-100 text-amber-900`}>accepted</span> GIST saves it with no message. Here mistakes 2 and 3 each make the ball disappear.</div>
      </div>
    </div>
  );
}

function JsonChange() {
  return (
    <DocsLayout
      title="Change one thing"
      subtitle="Writing simulation JSON, for teachers. Page 2 of 3."
    >
      <GuideSteps current={PATH} />
      <Goal>change a number or a word in a simulation, save it, and tell whether it did what you meant.</Goal>

      <p>
        The habit that makes this safe is small: <strong>change one thing, save, press Play, and
        compare.</strong> If something goes wrong you know which change did it.
      </p>

      <div className="not-prose my-5 overflow-x-auto rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
        <EditLoop />
      </div>

      <Note title="Saving never overwrites">
        Every Save makes a <strong>new</strong> simulation with the next free number, and takes you
        to it. The one you started from is untouched: a built-in simulation stays at its address,
        and your own stay in <strong>My simulations</strong> on the home page. So you cannot break
        anything by trying. The list grows with every save; delete the ones you do not want.
      </Note>

      <h2>First change: gravity on the Moon</h2>
      <TryIt>
        <li>
          Open <a href="/simulation/toss-ball" target="_blank" rel="noreferrer" className="text-primary underline">Ball Thrown Straight Up</a> in
          a new tab. Press ▶ once and watch: the Acceleration readout shows −9.80 m/s².
        </li>
        <li>Press <strong>Edit JSON</strong>, at the top right beside Remix.</li>
        <li>
          In the <code>"environment"</code> part, find <code>"gravity": 9.8,</code> and change the
          number so the line reads <code>"gravity": 1.62,</code>. Keep the comma.
        </li>
        <li>
          Press <strong>Save</strong>. The page is now a new simulation: its title ends in a number,
          such as <em>Ball Thrown Straight Up - #1</em>, and the amber box says{' '}
          <em>Gravity is 1.62 m/s².</em>
        </li>
        <li>Press ▶. The ball rises much further, and the Acceleration readout shows −1.62 m/s².</li>
      </TryIt>
      <p>
        Look at the sentence under the title. It still says the acceleration stays at −9.8 m/s².
        The description is only text: GIST does not rewrite it when you change a number. Change
        the words yourself when they stop being true.
      </p>

      <h2>Second change: a gentler throw</h2>
      <p>
        The ball's own line says <code>"velocity": {'{ "x": 0, "y": 20 }'}</code>. Changing that 20
        to 10 does <strong>nothing</strong>: the ball still starts at 20 m/s. The reason is the
        slider. A slider sets its quantity when the simulation loads, from its{' '}
        <code>"defaultValue"</code>, and that replaces the number written on the object.
      </p>
      <TryIt>
        <li>On the simulation you just made, press <strong>Edit JSON</strong> again.</li>
        <li>
          In the <code>"controls"</code> part, change <code>"defaultValue": 20</code> to{' '}
          <code>"defaultValue": 10</code>.
        </li>
        <li>
          Press <strong>Save</strong>. The slider now reads <em>Initial Velocity: 10</em> and the
          Velocity readout shows 10.00 m/s.
        </li>
      </TryIt>
      <Note title="The rule to remember" tone="amber">
        If a quantity has a slider, the slider's <code>"defaultValue"</code> is the starting value.
        The editor panel says the same thing at its top. Keep the object's number and the
        slider's number equal so the text does not mislead the next reader.
      </Note>

      <h2>Third change: your own words</h2>
      <p>
        Change the text between the quotes after <code>"title"</code> or{' '}
        <code>"description"</code> to anything you like, and Save. Words in quotes are the safest
        thing to edit. Two things to keep: the quotes at both ends, and the comma after the
        closing quote.
      </p>

      <h2>The five rules of JSON</h2>
      <ol>
        <li><strong>Names and words go in straight double quotes:</strong> <code>"svg": "baseball"</code>. Curly quotes “ ” from a word processor do not work.</li>
        <li><strong>Numbers have no quotes and no units:</strong> <code>"y": 10</code>, never <code>"10 m"</code>. The decimal mark is a point: <code>1.62</code>, never <code>1,62</code>.</li>
        <li><strong>A comma goes between items, and never after the last one</strong> in a group.</li>
        <li><strong>Every bracket that opens must close:</strong> <code>{'{'}</code> with <code>{'}'}</code>, <code>[</code> with <code>]</code>.</li>
        <li><strong>Spelling and capitals are exact:</strong> <code>width</code> is a word GIST knows; <code>Width</code> is not.</li>
      </ol>
      <p>This object breaks all five. Find them before you read the answers.</p>
      <FiveMistakes />

      <h2>What GIST tells you, and what it does not</h2>
      <p>
        When you press Save, GIST checks three things: that the text follows the rules of JSON
        (rules 1, 3 and 4, and the decimal point), that it has a <code>"title"</code> and{' '}
        <code>"objects"</code>, and that no two things have the same <code>"id"</code>. If one of
        those fails you get a red message at the top of the panel, and nothing is saved.
      </p>
      <p>
        Two messages you are likely to meet, as Chrome words them. The numbers say where in the
        text the problem was noticed, so yours will differ.
      </p>
      <ul>
        <li>
          <Says>Invalid JSON: Expected ',' or '{'}'}' after property value in JSON at position 476 (line 16 column 7)</Says>
          <br />
          A comma is missing. The line it names is the line <em>after</em> the mistake: look at the
          end of the line above it.
        </li>
        <li>
          <Says>Invalid JSON: Expected double-quoted property name in JSON at position 639 (line 25 column 5)</Says>
          <br />
          There is a comma with nothing after it: a comma after the last item, or a decimal comma
          such as <code>1,62</code>.
        </li>
      </ul>
      <p>
        GIST does <strong>not</strong> check spelling, and it does not check that a value makes
        sense. A misspelled name is saved without a word and is then ignored. That is why the
        habit is one change, then Play.
      </p>

      <Note title="If it goes wrong">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            A red message, and you cannot see the mistake: press <strong>Cancel</strong> and start
            the change again. Nothing was saved.
          </li>
          <li>
            Clicking the dark area outside the panel closes it and throws away what you typed, the
            same as Cancel.
          </li>
          <li>
            It saved, but something is missing or the page is blank:{' '}
            <Link to="/docs/json-help" className="underline">When it does not work</Link> lists what
            you see and what to change.
          </li>
        </ul>
      </Note>

      <GuideFoot current={PATH} />
    </DocsLayout>
  );
}

export default JsonChange;
