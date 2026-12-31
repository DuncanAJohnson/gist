import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import DocsLayout from './DocsLayout';
import { GuideShot } from './GuideShot';
import shots from './guideShots.json';

/**
 * The tour of the simulation window: a numbered picture, not the live window
 * (Bill, 2026-12-28, M6). The picture and the box around each stop come from
 * scripts/mvp/guide_shots.mjs; only the words are written here.
 */

interface Stop {
  at: keyof typeof shots.stops;
  title: string;
  text: ReactNode;
}

const STOPS: Stop[] = [
  {
    at: 'amber',
    title: 'The amber box',
    text: <>Read this first. It says how the simulation starts: the gravity, and what sits on what. A ⚠ marks something to look at. Click its top line to fold it away.</>,
  },
  {
    at: 'canvas',
    title: 'The simulation',
    text: <>The grid shows real distances. Before you press ▶ you can drag an object to a new place. After a run, press ⟲ first. Hold Shift and click an object to see its mass.</>,
  },
  {
    at: 'playback',
    title: 'Playback',
    text: <>▶ runs it and ⟲ puts everything back to the start. Duration is how long a run lasts. After a run, drag the time bar to look at any moment. ¼x is slow motion.</>,
  },
  {
    at: 'controls',
    title: 'Controls',
    text: <>The sliders and switches for your students. They lock when a run starts, as in this picture. Press ⟲ to change them again.</>,
  },
  {
    at: 'graph',
    title: 'Graphs',
    text: <>Drawn as the simulation runs. In the top one the line falls straight: the box slows down steadily until it stops.</>,
  },
  {
    at: 'readouts',
    title: 'Readouts',
    text: <>The numbers at this moment. Pause, or move the time bar, and check one against a value you can work out yourself.</>,
  },
  {
    at: 'change',
    title: 'Export, Edit JSON and Remix',
    text: <>Export saves the simulation as a file, to send to another teacher. They open it with <strong>Import</strong> on the home page. The other two change the simulation. With Remix you <Link to="/docs/facing#remix">ask the AI in words</Link>. With Edit JSON you <Link to="/docs/json-change">change the text yourself</Link>. Both make a new copy and keep this one.</>,
  },
  {
    at: 'scale',
    title: 'Scale',
    text: <>Zooms in on the picture. The physics stays the same.</>,
  },
  {
    at: 'download',
    title: 'Download Data',
    text: <>Saves the graph&apos;s numbers for a spreadsheet. Let the run finish, choose what you want under Data Lines, then press Download CSV.</>,
  },
  {
    at: 'debug',
    title: 'Debug Mode',
    text: <>You can leave this closed. It holds extra settings, such as <Link to="/docs/facing#engines">which physics engine to use</Link> and an air resistance switch.</>,
  },
];

const { width: W, height: H } = shots.pictures.window;
/** The card's pinned distance from the top of the window, in px: `top-20`. */
const CARD_TOP = 80;
const pct = (n: number, of: number) => `${(n / of) * 100}%`;

function Tour() {
  const [i, setI] = useState(0);
  const picture = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const stop = STOPS[i];
  const [x, y, w, h] = shots.stops[stop.at];

  const go = (k: number) => { moved.current = true; setI(k); };

  // The lower stops can be below the window's edge or behind the card, so
  // bring the marked part into view. Nothing scrolls when the page opens. The
  // place is worked out from the picture: the marker itself is still sliding.
  useEffect(() => {
    if (!moved.current || !picture.current || !card.current) return;
    const p = picture.current.getBoundingClientRect();
    const from = p.top + (y / H) * p.height, to = from + (h / H) * p.height;
    const top = CARD_TOP + card.current.offsetHeight + 16; // where the card ends once it is pinned
    const over = to + 16 - window.innerHeight;
    const by = from < top ? from - top : over > 0 ? Math.min(over, from - top) : 0;
    if (by) window.scrollBy({ top: by, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [i, y, h]);

  return (
    <DocsLayout title="A tour of the simulation window" subtitle="Press a number on the picture, or step through with Next.">
      <div className="not-prose">
        <div ref={card} className="sticky top-20 z-20 rounded-lg border border-gray-200 bg-white px-5 py-4 shadow-md" data-testid="tour-card">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="min-w-0 flex-1 basis-80" aria-live="polite">
              <div className="text-sm text-gray-600">Stop {i + 1} of {STOPS.length}</div>
              <h2 className="!my-0 text-xl font-bold text-gray-900">{stop.title}</h2>
              <p className="!mb-0 !mt-1 min-h-[4.9rem] leading-relaxed text-gray-800 [&_a]:text-primary [&_a]:underline">{stop.text}</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={i === 0}
                onClick={() => go(i - 1)}
                className="rounded border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-100 disabled:opacity-40 disabled:hover:bg-white"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => go((i + 1) % STOPS.length)}
                className="rounded bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                {i === STOPS.length - 1 ? 'Start again' : 'Next'}
              </button>
            </div>
          </div>
        </div>

        <div ref={picture} className="relative mt-4 overflow-hidden rounded-lg border border-gray-300" data-testid="tour-picture">
          <GuideShot name="window" lazy={false} alt="The simulation window for a box sliding across a floor, paused 2 seconds into a run. The ten numbered parts are described above it, one at a time." />
          <div
            className="pointer-events-none absolute rounded transition-all duration-200 motion-reduce:transition-none"
            style={{ left: pct(x, W), top: pct(y, H), width: pct(w, W), height: pct(h, H), boxShadow: '0 0 0 3px #b45309, 0 0 0 3000px rgba(17,24,39,.4)' }}
          />
          {STOPS.map((s, k) => {
            const [sx, sy, , sh] = shots.stops[s.at];
            return (
              <button
                key={s.at}
                type="button"
                aria-label={`Stop ${k + 1}: ${s.title}`}
                aria-current={k === i ? 'step' : undefined}
                onClick={() => go(k)}
                className={`absolute flex h-6 w-6 ${
                  sh < 50 ? '-translate-x-[85%] -translate-y-1/4' : '-translate-x-1/3 -translate-y-1/3' // a lone button: do not cover its words
                } items-center justify-center rounded-full border-2 border-white p-0 text-xs font-bold text-white shadow sm:h-8 sm:w-8 sm:text-sm ${
                  k === i ? 'bg-amber-700 hover:bg-amber-700' : 'bg-gray-800 hover:bg-gray-600'
                }`}
                style={{ left: pct(sx, W), top: pct(sy, H) }}
              >
                {k + 1}
              </button>
            );
          })}
        </div>

        <p className="mt-6 text-gray-800">
          <Link to="/simulation/box-on-floor" className="font-semibold text-primary underline">Open this simulation</Link>{' '}
          and try each part, or go back to <Link to="/docs/welcome" className="text-primary underline">Welcome to GIST</Link>.
        </p>
      </div>
    </DocsLayout>
  );
}

export default Tour;
