import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import DocsLayout from './DocsLayout';
import { GuideFoot, GuideSteps, Goal, Note, Says } from './JsonGuideParts';

/**
 * JSON guide for teachers, page 3: when it does not work.
 *
 * Organised by what the teacher sees. Every row in the first three tables was
 * produced on the built site on 2026-12-23 (`mvp_handoff` at 789913b, Chrome)
 * by making that mistake in "Ball Thrown Straight Up" in the JSON editor panel
 * (Edit JSON), and reading the page. The last table restates the teacher guide
 * (/docs/facing). When the site's behaviour changes, a row here is wrong
 * until it is driven again.
 */

const PATH = '/docs/json-help';

interface Row { see: ReactNode; cause: ReactNode; fix: ReactNode }

const REFUSED: Row[] = [
  {
    see: <><Says>Invalid JSON: Expected ',' or '{'}'}' after property value … (line 16 column 7)</Says></>,
    cause: 'A comma is missing between two lines, or a closing bracket is missing.',
    fix: 'Look at the end of the line before the one it names. If it names the very last line, a closing } or ] is missing.',
  },
  {
    see: <><Says>Invalid JSON: Expected double-quoted property name … (line 25 column 5)</Says></>,
    cause: <>A comma with nothing after it: a comma after the last item of a group, or a decimal comma such as <code>1,62</code>.</>,
    fix: <>Remove the comma after the last item. Write decimals with a point: <code>1.62</code>.</>,
  },
  {
    see: <><Says>Invalid JSON: Unexpected token 'b', ..."svg": baseball,... is not valid JSON</Says></>,
    cause: 'A word without quotes, or curly quotes “ ” pasted from a word processor. The message shows the text around the mistake and no line number.',
    fix: <>Type straight double quotes around the word: <code>"baseball"</code>.</>,
  },
  {
    see: <><Says>Invalid JSON: Missing required fields (title, objects)</Says><br />In Import: <Says>JSON must have "title" and "objects" fields</Says></>,
    cause: <>The text has no <code>"title"</code> or no <code>"objects"</code>. Usually only part of a simulation was pasted, or one of the two names is misspelled.</>,
    fix: <>Paste the whole text, from the first <code>{'{'}</code> to the last <code>{'}'}</code>.</>,
  },
  {
    see: <><Says>Invalid JSON: duplicate object id(s) "ball" — object ids must be unique …</Says></>,
    cause: <>Two things have the same <code>"id"</code>. This happens when you copy an object to make a second one.</>,
    fix: <>Give the copy its own id, such as <code>"ball2"</code>.</>,
  },
  {
    see: <><Says>This simulation would not open, so it was not saved: "environment" is missing.</Says></>,
    cause: <>A part that GIST cannot do without is missing, misspelled or the wrong kind. The end of the message names it.</>,
    fix: <>Put that part back. Here, the text needs a line that begins <code>"environment": {'{'}</code>.</>,
  },
];

const QUIET: Row[] = [
  {
    see: 'A thing is not drawn at all, and its readouts stay at 0.00.',
    cause: <>One of its numbers is not a plain number (<code>"y": "10 m"</code>), or one of <code>x</code>, <code>y</code>, <code>width</code>, <code>height</code>, <code>svg</code> is missing or misspelled (<code>"Width"</code>).</>,
    fix: 'Compare that object, name by name, with the same object in a simulation that works.',
  },
  {
    see: <>The amber box says <em>1 object is outside the view — you cannot see it at all</em>, and names the object and the edge.</>,
    cause: <>Its <code>x</code> or <code>y</code> is beyond the edge of the scene. The box also says how big the scene is.</>,
    fix: <>Move it inside, or lower <code>pixelsPerUnit</code> in <code>"environment"</code> so the scene covers more ground.</>,
  },
  {
    see: 'A plain grey rectangle where the picture should be. It still moves and collides, as a rectangle.',
    cause: <>The name after <code>"svg"</code> is not a picture GIST has.</>,
    fix: <>Copy a name from <Link to="/docs/pictures">Pictures and collision shapes</Link>. Names are lower case, with _ between words.</>,
  },
  {
    see: 'It starts from a different value than the one you wrote on the object.',
    cause: <>A slider on that quantity starts it from the slider's <code>"defaultValue"</code>.</>,
    fix: <>Change <code>"defaultValue"</code>. <Link to="/docs/json-change">Change one thing</Link> shows this.</>,
  },
  {
    see: 'A slider moves, but the simulation does not change.',
    cause: <>The slider's <code>"targetObj"</code> does not match any object's <code>"id"</code>.</>,
    fix: 'Make the two the same, letter for letter.',
  },
  {
    see: 'You press ▶ and nothing moves. The controls grey out, and no time bar appears.',
    cause: <>A slider's <code>"property"</code> is misspelled, such as <code>"velocty.y"</code>.</>,
    fix: <>Correct the word. The ones in <em>Ball Thrown Straight Up</em> are <code>velocity.y</code> and <code>acceleration.y</code>.</>,
  },
  {
    see: 'A readout shows — in place of a number.',
    cause: <>The readout's <code>"property"</code> is misspelled.</>,
    fix: 'Correct the word.',
  },
  {
    see: 'A readout stays at 0.00 while the thing moves, or one line is missing from a graph.',
    cause: <>That readout's or line's <code>"targetObj"</code> does not match any object's <code>"id"</code>.</>,
    fix: 'Make the two the same, letter for letter.',
  },
  {
    see: 'You changed gravity, but the amber box still says Gravity is 9.8 m/s².',
    cause: <>The name <code>"gravity"</code> is misspelled or missing, so GIST uses 9.8.</>,
    fix: 'Correct the name. The amber box always states the gravity GIST is using, so it is a quick check.',
  },
];

const GUIDE: Row[] = [
  {
    see: 'A thing sits on the floor although you gave it a height.',
    cause: <>It has <code>"seatOn": "ground"</code>, which puts it on the floor and ignores its <code>y</code>.</>,
    fix: <>Remove that line. See <a href="/docs/facing#seating">Starting an object on a surface</a>.</>,
  },
  {
    see: 'After a collision the speeds are a few percent off.',
    cause: 'The default engine, Rapier, is the weaker of the two for collisions.',
    fix: <>In <code>"environment"</code>, set <code>"physicsEngine": "planck"</code>. See <a href="/docs/facing#engines">Which physics engine to use</a>.</>,
  },
];

function Table({ rows, first }: { rows: Row[]; first: string }) {
  return (
    <div className="not-prose my-4 overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
      <table className="w-full min-w-[640px] border-collapse text-sm leading-relaxed [&_a]:text-primary [&_a]:underline [&_code]:rounded [&_code]:bg-gray-100 [&_code]:px-1 [&_code]:text-[0.85em]">
        <thead>
          <tr className="border-b-2 border-gray-300 text-left text-gray-900">
            <th className="w-[36%] px-4 py-2 font-semibold">{first}</th>
            <th className="w-[32%] px-4 py-2 font-semibold">Usual cause</th>
            <th className="px-4 py-2 font-semibold">What to change</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-gray-200 align-top text-gray-800 last:border-b-0">
              <td className="px-4 py-2.5">{r.see}</td>
              <td className="px-4 py-2.5">{r.cause}</td>
              <td className="px-4 py-2.5">{r.fix}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function JsonHelp() {
  return (
    <DocsLayout
      title="When it does not work"
      subtitle="Writing simulation JSON, for teachers. Page 3 of 3."
    >
      <GuideSteps current={PATH} />
      <Goal>match what you see on the screen to its cause, and get back to a simulation that works.</Goal>

      <h2 id="back">First: you can always get back</h2>
      <ul>
        <li>Every Save made a new numbered simulation. The one you started from is still there.</li>
        <li>
          Your saved simulations are under <strong>My simulations</strong> on the{' '}
          <a href="/">home page</a>, newest first. A built-in simulation is always at its own
          address, unchanged.
        </li>
        <li>
          The browser's Back button returns to the simulation you were on before the Save. If the
          page has gone <a href="#blank">blank</a>, press Back and then reload.
        </li>
      </ul>

      <h2 id="refused">GIST shows a red message and saves nothing</h2>
      <p>
        The panel stays open with your text in it. Fix the text and press Save again, or press
        Cancel to drop the change. The messages that begin <em>Invalid JSON:</em> end in your
        browser's own words; these are Chrome's, and the line numbers are examples.
      </p>
      <Table rows={REFUSED} first="The message" />

      <h2 id="quiet">It saved, but something is missing or wrong</h2>
      <p>
        GIST does not check spelling. A name it does not know is saved and then ignored, with no
        message on the page. These are the results you can see.
      </p>
      <Table rows={QUIET} first="What you see" />

      <h2 id="blank">The page is blank</h2>
      <p>
        After a Save the whole page turns white: no title, no simulation. GIST checks for the causes
        we know before it saves, so this should be rare.
      </p>
      <Note title="How to recover" tone="red">
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            Press the browser's Back button, then reload the page. Back alone leaves the page
            white; after the reload you are on the simulation you started from.
          </li>
          <li>
            The blank one was saved. Go to the home page and delete it from{' '}
            <strong>My simulations</strong>: it is the newest entry.
          </li>
          <li>
            Make the change again in smaller steps, and save after each one.
          </li>
        </ol>
      </Note>

      <h2 id="physics">It works, but the physics is not what you expected</h2>
      <p>
        These two are not mistakes in the text. They are choices GIST makes, explained in the{' '}
        <a href="/docs/facing">teacher guide</a>.
      </p>
      <Table rows={GUIDE} first="What you see" />

      <h2 id="share">Before you give it to a class</h2>
      <ul>
        <li>Press ▶ and watch it to the end. Press ⟲ and move every slider to both ends.</li>
        <li>Read the amber box. It lists what GIST noticed, and the gravity it is using.</li>
        <li>Read the title and description again. They are text you wrote; make sure the numbers in them are still true.</li>
        <li>Every readout shows a number, and every graph line is drawn.</li>
        <li>
          Remember that a saved simulation lives in this browser only. It does not appear on
          another computer. To give it to another teacher, press <strong>Export</strong> and send
          them the file. They open it with <strong>Import</strong> on the home page.
        </li>
      </ul>

      <GuideFoot current={PATH} />
    </DocsLayout>
  );
}

export default JsonHelp;
