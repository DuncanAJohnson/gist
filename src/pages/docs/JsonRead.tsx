import { useState } from 'react';
import DocsLayout from './DocsLayout';
import { GuideFoot, GuideSteps, Goal, JsonBlock, Note, TryIt } from './JsonGuideParts';
import tossBall from '../../simulations/tossBall.json';

/**
 * JSON guide for teachers, page 1: read a simulation.
 *
 * The page shows the built-in "Ball Thrown Straight Up" simulation as a
 * drawing with six numbered parts, beside the text of its own file
 * (`src/simulations/tossBall.json`, the file the simulation page runs). The
 * text is not retyped here: it is split from the file, so it is what the
 * teacher sees in the Edit JSON panel, line for line.
 */

const PATH = '/docs/json-read';

type PartNumber = 1 | 2 | 3 | 4 | 5 | 6;

const PARTS: { n: PartNumber; plain: string; word: string; say: string }[] = [
  { n: 1, plain: 'The label', word: 'title, description', say: 'The name at the top of the page and the sentence under it. Plain text for the reader; it changes nothing in the physics.' },
  { n: 2, plain: 'The world', word: 'environment', say: 'How big the scene is, which edges are solid walls, how strong gravity is, and which units the numbers are in.' },
  { n: 3, plain: 'The things', word: 'objects', say: 'Each thing in the scene: where it is, how big, which picture it uses and how it is moving at the start.' },
  { n: 4, plain: 'The sliders and switches', word: 'controls', say: 'What the student can change before pressing Play.' },
  { n: 5, plain: 'The readouts', word: 'outputs', say: 'The numbers shown while the simulation runs.' },
  { n: 6, plain: 'The graphs', word: 'graphs', say: 'Which quantities are plotted against time.' },
];

const KEY_TO_PART: Record<string, PartNumber> = {
  title: 1, description: 1, environment: 2, objects: 3, controls: 4, outputs: 5, graphs: 6,
};

/** The file's text, exactly as the editor shows it, cut into the six parts. */
const FILE_TEXT = JSON.stringify(tossBall, null, 2);
const SECTIONS: { n: PartNumber; text: string }[] = (() => {
  const out: { n: PartNumber; lines: string[] }[] = [];
  for (const line of FILE_TEXT.split('\n').slice(1, -1)) {
    const key = /^ {2}"(\w+)":/.exec(line)?.[1];
    const n = key ? KEY_TO_PART[key] : undefined;
    const last = out[out.length - 1];
    if (n !== undefined && (!last || last.n !== n)) out.push({ n, lines: [line] });
    else if (last) last.lines.push(line);
  }
  return out.map((s) => ({ n: s.n, text: s.lines.join('\n') }));
})();

// Numbers for the drawing, read from the file so the two cannot disagree.
const ball = tossBall.objects[0];
const slider = tossBall.controls[0];
const readouts = tossBall.outputs[0];
const graph = tossBall.graphs[0];
const PPU = tossBall.environment.pixelsPerUnit;
const WORLD_W = 800 / PPU;
const WORLD_H = 600 / PPU;
const CANVAS = { x: 160, y: 72, w: 320, h: 240 };
const PX = CANVAS.w / WORLD_W; // drawing pixels per metre
const ballCx = CANVAS.x + ball.x * PX;
const ballCy = CANVAS.y + CANVAS.h - ball.y * PX;
const ballR = (ball.width * PX) / 2;
const knobX = 22 + ((slider.defaultValue - slider.min) / (slider.max - slider.min)) * 112;
const shorten = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const GRID = [1, 2, 3, 4, 5, 6, 7];

function Badge({ n, x, y }: { n: number; x: number; y: number }) {
  return (
    <>
      <circle cx={x} cy={y} r={10} className="fill-primary" />
      <text x={x} y={y + 4} textAnchor="middle" className="fill-white text-[11px] font-semibold">{n}</text>
    </>
  );
}

interface HoverProps {
  active: PartNumber | null;
  setActive: (n: PartNumber | null) => void;
}

/** The simulation page as a drawing, laid out as the real page is on a wide screen. */
function SimDrawing({ active, setActive }: HoverProps) {
  const part = (n: PartNumber) => ({
    tabIndex: 0,
    onMouseEnter: () => setActive(n),
    onMouseLeave: () => setActive(null),
    onFocus: () => setActive(n),
    onBlur: () => setActive(null),
    className: 'outline-none',
  });
  const frame = (n: PartNumber) =>
    active === n ? 'fill-indigo-50 stroke-primary stroke-[3]' : 'fill-white stroke-gray-400 stroke-[1.2]';
  return (
    <svg
      viewBox="0 0 640 400"
      role="img"
      aria-label="A drawing of the Ball Thrown Straight Up simulation page with its six parts numbered: the label, the world, the things, the sliders, the readouts and the graphs."
      className="h-auto w-full"
    >
      <g {...part(1)}>
        <rect x={8} y={8} width={624} height={54} rx={4} className={frame(1)} />
        <text x={40} y={30} className="fill-gray-900 text-[14px] font-semibold">{tossBall.title}</text>
        <text x={40} y={49} className="fill-gray-500 text-[10.5px]">{shorten(tossBall.description, 82)}</text>
        <Badge n={1} x={22} y={30} />
      </g>

      {/* The two buttons at the top right. Edit JSON opens the text of the simulation. */}
      <rect x={506} y={22} width={64} height={24} rx={5} className="fill-white stroke-blue-500 stroke-[1.4]" />
      <text x={538} y={38} textAnchor="middle" className="fill-blue-600 text-[10.5px] font-semibold">Edit JSON</text>
      <rect x={576} y={22} width={48} height={24} rx={5} className="fill-blue-500" />
      <text x={600} y={38} textAnchor="middle" className="fill-white text-[10.5px] font-semibold">Remix</text>

      {/* Playback is on every simulation; no part of the file makes it. */}
      <rect x={8} y={72} width={142} height={84} rx={4} className="fill-gray-50 stroke-gray-300" />
      <text x={20} y={92} className="fill-gray-500 text-[11px]">Playback</text>
      <rect x={20} y={102} width={26} height={22} rx={3} className="fill-green-500" />
      <path d="M29,108 L39,113 L29,118 z" className="fill-white" />
      <rect x={52} y={102} width={26} height={22} rx={3} className="fill-blue-500" />
      <text x={20} y={144} className="fill-gray-400 text-[9.5px]">on every simulation</text>

      <g {...part(4)}>
        <rect x={8} y={166} width={142} height={84} rx={4} className={frame(4)} />
        <text x={36} y={186} className="fill-gray-500 text-[11px]">Controls</text>
        <text x={22} y={212} className="fill-gray-900 text-[11px]">{slider.label}: {slider.defaultValue}</text>
        <line x1={22} y1={230} x2={134} y2={230} className="stroke-gray-300 stroke-[3]" />
        <circle cx={knobX} cy={230} r={6} className="fill-primary" />
        <Badge n={4} x={22} y={182} />
      </g>

      <g {...part(2)}>
        <rect x={CANVAS.x} y={CANVAS.y} width={CANVAS.w} height={CANVAS.h} rx={2}
          className={active === 2 ? 'fill-slate-100 stroke-primary stroke-[3]' : 'fill-slate-100 stroke-gray-400 stroke-[1.2]'} />
        {GRID.map((i) => (
          <line key={`v${i}`} x1={CANVAS.x + i * 10 * PX} y1={CANVAS.y} x2={CANVAS.x + i * 10 * PX} y2={CANVAS.y + CANVAS.h} className="stroke-slate-300 stroke-[0.6]" />
        ))}
        {GRID.slice(0, 5).map((i) => (
          <line key={`h${i}`} x1={CANVAS.x} y1={CANVAS.y + CANVAS.h - i * 10 * PX} x2={CANVAS.x + CANVAS.w} y2={CANVAS.y + CANVAS.h - i * 10 * PX} className="stroke-slate-300 stroke-[0.6]" />
        ))}
        <text x={CANVAS.x + 3} y={CANVAS.y + CANVAS.h - 3} className="fill-gray-500 text-[9px]">0 m</text>
        <text x={CANVAS.x + 40 * PX + 3} y={CANVAS.y + CANVAS.h - 3} className="fill-gray-500 text-[9px]">40 m</text>
        <text x={CANVAS.x + CANVAS.w - 3} y={CANVAS.y + CANVAS.h - 3} textAnchor="end" className="fill-gray-500 text-[9px]">{WORLD_W} m wide</text>
        <text x={CANVAS.x + 3} y={CANVAS.y + CANVAS.h - 50 * PX - 3} className="fill-gray-500 text-[9px]">50 m</text>
        <text x={CANVAS.x + 3} y={CANVAS.y + 22} className="fill-gray-500 text-[9px]">{WORLD_H} m tall</text>
        <rect x={CANVAS.x + CANVAS.w - 104} y={CANVAS.y + 8} width={96} height={18} rx={3} className="fill-white stroke-gray-300" />
        <text x={CANVAS.x + CANVAS.w - 56} y={CANVAS.y + 20.5} textAnchor="middle" className="fill-gray-700 text-[9px]">GRAVITY {tossBall.environment.gravity} m/s²</text>
        <Badge n={2} x={CANVAS.x + 16} y={CANVAS.y + 42} />
      </g>

      <g {...part(3)}>
        <circle cx={ballCx} cy={ballCy} r={ballR}
          className={active === 3 ? 'fill-white stroke-primary stroke-[3.5]' : 'fill-white stroke-red-600 stroke-[1.6]'} />
        <line x1={ballCx} y1={ballCy - ballR - 3} x2={ballCx} y2={ballCy - ballR - 46} className="stroke-primary stroke-[2]" />
        <path d={`M${ballCx},${ballCy - ballR - 54} l-5,10 h10 z`} className="fill-primary" />
        <text x={ballCx + 9} y={ballCy - ballR - 26} className="fill-gray-600 text-[9.5px]">{ball.velocity.y} m/s up</text>
        <Badge n={3} x={ballCx + ballR + 14} y={ballCy} />
      </g>

      <g {...part(6)}>
        <rect x={490} y={72} width={142} height={178} rx={4} className={frame(6)} />
        <text x={518} y={92} className="fill-gray-900 text-[10.5px] font-semibold">{shorten(graph.title, 19)}</text>
        <path d="M512,104 V226 H622" className="fill-none stroke-gray-500" />
        <line x1={512} y1={165} x2={622} y2={165} className="stroke-gray-300 stroke-[0.8]" />
        <text x={508} y={108} textAnchor="end" className="fill-gray-500 text-[8.5px]">{graph.yAxisRange.max}</text>
        <text x={508} y={228} textAnchor="end" className="fill-gray-500 text-[8.5px]">{graph.yAxisRange.min}</text>
        <line x1={512} y1={124} x2={620} y2={204} style={{ stroke: graph.lines[0].color }} className="stroke-[2]" />
        <line x1={512} y1={185} x2={620} y2={185} style={{ stroke: graph.lines[1].color }} className="stroke-[2]" />
        <text x={567} y={242} textAnchor="middle" className="fill-gray-500 text-[8.5px]">time (s)</text>
        <Badge n={6} x={504} y={88} />
      </g>

      <g {...part(5)}>
        <rect x={CANVAS.x} y={322} width={CANVAS.w} height={68} rx={4} className={frame(5)} />
        <text x={CANVAS.x + 30} y={342} className="fill-gray-900 text-[11px] font-semibold">{readouts.title}</text>
        <text x={CANVAS.x + 30} y={362} className="fill-gray-600 text-[10.5px]">{readouts.values[0].label}:</text>
        <text x={CANVAS.x + 130} y={362} className="fill-primary font-mono text-[10.5px]">{slider.defaultValue.toFixed(2)} {readouts.values[0].unit}</text>
        <text x={CANVAS.x + 30} y={379} className="fill-gray-600 text-[10.5px]">{readouts.values[1].label}:</text>
        <text x={CANVAS.x + 130} y={379} className="fill-primary font-mono text-[10.5px]">0.00 {readouts.values[1].unit}</text>
        <Badge n={5} x={CANVAS.x + 14} y={338} />
      </g>

      <text x={8} y={340} className="fill-gray-500 text-[9.5px]">Edit JSON, top right,</text>
      <text x={8} y={353} className="fill-gray-500 text-[9.5px]">opens the text of the</text>
      <text x={8} y={366} className="fill-gray-500 text-[9.5px]">simulation.</text>
    </svg>
  );
}

/** The file's text in six blocks, each lit together with its part of the drawing. */
function FileParts({ active, setActive }: HoverProps) {
  return (
    <div className="font-mono text-[12.5px] leading-relaxed">
      <div className="px-3 text-gray-500">{'{'}</div>
      {SECTIONS.map((s) => {
        const meta = PARTS[s.n - 1];
        return (
          <div
            key={s.n}
            tabIndex={0}
            onMouseEnter={() => setActive(s.n)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(s.n)}
            onBlur={() => setActive(null)}
            className={`my-1.5 rounded-lg border px-3 py-2 outline-none transition-colors ${
              active === s.n ? 'border-primary bg-indigo-50' : 'border-gray-200 bg-white'
            }`}
          >
            <div className="mb-1 flex flex-wrap items-baseline gap-x-2 font-sans text-sm">
              <span className="inline-flex h-5 w-5 flex-none items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-white">{s.n}</span>
              <span className="font-semibold text-gray-900">{meta.plain}</span>
              <span className="font-mono text-xs text-gray-500">{meta.word}</span>
            </div>
            <div className="mb-1.5 font-sans text-xs leading-snug text-gray-600">{meta.say}</div>
            <pre className="m-0 whitespace-pre-wrap break-words bg-transparent p-0 text-gray-800">{s.text}</pre>
          </div>
        );
      })}
      <div className="px-3 text-gray-500">{'}'}</div>
    </div>
  );
}

function JsonRead() {
  const [active, setActive] = useState<PartNumber | null>(null);
  return (
    <DocsLayout
      title="Read a simulation"
      subtitle="Writing simulation JSON, for teachers. Page 1 of 3."
    >
      <GuideSteps current={PATH} />
      <Goal>open the text behind any simulation and say which lines make which part of the screen.</Goal>

      <p>
        Every GIST simulation is a piece of text. When you type a prompt, the AI writes that text.
        When you press Remix, the AI rewrites it. You can also read and change it yourself. The
        text is in a format called <strong>JSON</strong>.
      </p>
      <p>Changing the text yourself is worth it when:</p>
      <ul>
        <li>you need an exact number, such as a ramp at 30 degrees or a ball thrown at 12 m/s;</li>
        <li>you want a slider, a readout or a graph that the AI did not give you;</li>
        <li>you want a second copy of a simulation with one thing different.</li>
      </ul>
      <p>
        You do not need to write a simulation from nothing. This guide starts from one that works
        and changes it a little at a time.
      </p>

      <h2>One simulation, six parts</h2>
      <p>
        This is the built-in simulation <a href="/simulation/toss-ball" target="_blank" rel="noreferrer">Ball Thrown Straight Up</a>,
        drawn as it appears on a wide screen, beside the whole of its text. Point at a numbered
        part on either side and its partner lights up.
      </p>

      <div className="not-prose my-5 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="xl:sticky xl:top-24 xl:self-start">
          <div className="rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
            <SimDrawing active={active} setActive={setActive} />
          </div>
          <p className="mt-2 text-xs leading-snug text-gray-500">
            A drawing, not the live simulation. Its numbers are read from the simulation's file.
            Playback (▶, ⟲, Duration) and the Edit JSON and Remix buttons are on every simulation
            and have no lines in the file.
          </p>
        </div>
        <FileParts active={active} setActive={setActive} />
      </div>

      <h2>How to read the text</h2>
      <p>Three marks do almost all the work.</p>
      <ul>
        <li>
          <strong>A name, a colon, a value.</strong> <code>"gravity": 9.8</code> says gravity is
          9.8. The name is always in double quotes. A value that is a word is in double quotes
          too, as in <code>"svg": "baseball"</code>. A number has no quotes.
        </li>
        <li>
          <strong>Curly brackets <code>{'{ }'}</code> hold one thing and what is true of it.</strong>{' '}
          Everything about the ball is between one <code>{'{'}</code> and its <code>{'}'}</code>.
        </li>
        <li>
          <strong>Square brackets <code>[ ]</code> hold a list.</strong> <code>"objects"</code> is a
          list of things. Here the list has one thing in it, the ball. A second ball would be a
          second <code>{'{ }'}</code> in the same list.
        </li>
      </ul>
      <p>
        Lines inside a bracket are pushed to the right. The spaces are only there to help you
        read; GIST ignores them.
      </p>

      <h2>Open the text on the real simulation</h2>
      <TryIt>
        <li>
          Open <a href="/simulation/toss-ball" target="_blank" rel="noreferrer" className="text-primary underline">Ball Thrown Straight Up</a> in
          a new tab.
        </li>
        <li>
          Press <strong>Edit JSON</strong>, at the top right beside Remix. A panel named{' '}
          <em>Edit simulation JSON</em> slides in from the left with the same text as on this
          page.
        </li>
        <li>Find each of the six parts in the panel.</li>
        <li>
          Press <strong>Cancel</strong>. Nothing is changed. This works the same way on every
          simulation, including the ones you make from a prompt.
        </li>
      </TryIt>

      <h2>Three questions you can now answer by reading</h2>
      <ul>
        <li>
          <strong>How fast is the ball thrown?</strong> At 20 m/s, straight up. The ball's line{' '}
          <code>"velocity"</code> has <code>"y": 20</code>, and the slider's{' '}
          <code>"defaultValue"</code> is 20 as well. Page 2 explains why there are two.
        </li>
        <li>
          <strong>How far can the student move the slider?</strong> From 0 to 30 m/s:{' '}
          <code>"min": 0</code> and <code>"max": 30</code>.
        </li>
        <li>
          <strong>What does the graph plot?</strong> Two lines, both about the ball: its{' '}
          <code>velocity.y</code> and its <code>acceleration.y</code>. Each line says which thing
          it watches with <code>"targetObj": "ball"</code>, and <code>"ball"</code> is the ball's{' '}
          <code>"id"</code>.
        </li>
      </ul>

      <Note title="The same panel has a second door">
        Below the simulation, under the Scale slider, a button named <strong>Debug Mode ▸</strong>{' '}
        opens a list of developer settings. Near the bottom of that list, <strong>Tweak Simulation JSON</strong>
        opens the same panel. You do not need it.
      </Note>

      <h2>The whole file</h2>
      <p>
        The same text in one piece, to copy. You can paste it into{' '}
        <strong>Create New Simulation → Import a simulation</strong> to make your own copy of this
        simulation.
      </p>
      <details className="not-prose my-4 rounded-lg border border-gray-200 bg-white px-4 py-2 shadow-sm">
        <summary className="cursor-pointer py-1 text-sm font-semibold text-primary">Show the whole file</summary>
        <JsonBlock copy>{FILE_TEXT}</JsonBlock>
      </details>

      <GuideFoot current={PATH} />
    </DocsLayout>
  );
}

export default JsonRead;
