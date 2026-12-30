import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import DocsLayout from './DocsLayout';
import { GuideShot, type ShotName } from './GuideShot';

/**
 * The quickstart (M6, Bill, 2026-12-28). One simulation runs through all five
 * steps: a box sliding across a floor (Bill, 2026-12-29). It is what
 * SkoleGPT wrote for the prompt in the first picture, unedited, and the
 * pictures are of it (scripts/mvp/guide_shots.mjs).
 *
 * The numbers were read off the built site on 2026-12-30: -2.94 m/s² and
 * 9.12 m/s at 2.00 s. By hand: 0.3 × 9.8 = 2.94, and 15 − 2.94 × 2 = 9.12.
 */

// Variables are italic, numbers and units upright, as in a textbook.
const V_F = <><i>v</i><sub>f</sub></>;
const V_I = <><i>v</i><sub>i</sub></>;

const EXAMPLE = '/simulation/box-on-floor';

interface Step {
  title: string;
  shot: ShotName;
  alt: string;
  /** The widest the picture is shown, so a small crop is not blown up. */
  maxWidth: number;
  text: ReactNode;
}

const STEPS: Step[] = [
  {
    title: 'Describe one setup',
    shot: 'home',
    maxWidth: 640,
    alt: 'The home page with this prompt typed in the box: A box slides across a floor and comes to a stop. Let me change its starting speed and the friction.',
    text: (
      <>
        <p>
          Imagine a simple scene with a box sliding across a floor. Eventually it stops. What would you want your students to tinker with as they explore 
          this scene? On the <Link to="/">home page</Link>, you can describe the scene and how you want students to tinker with it.
          Then press <strong>Generate</strong>. It usually takes about 20 seconds.
        </p>
        <p>
          For example: <em>A box slides across a floor and comes to a stop. Let me change its starting
          speed and the friction.</em>
        </p>
        <p>GIST is still in development. Short prompts work better than long ones.</p>
      </>
    ),
  },
  {
    title: 'Read the amber box',
    shot: 'amber',
    maxWidth: 892,
    alt: 'The amber box. It says gravity is 9.8 meters per second squared, and that the box starts sitting on the floor.',
    text: (
      <p>
        Every simulation comes with an amber colored information box. It provides important details about
        the simulation world. Do these details fit your goals for the simulation?
      </p>
    ),
  },
  {
    title: 'Press Play',
    shot: 'run',
    maxWidth: 1038,
    alt: 'The playback and controls panels beside the simulation. The box is part way across the floor, 2 seconds into a 6-second run.',
    text: (
      <>
        <p>
          Press ▶ and watch the whole run. If the run ends before the action does, make{' '}
          <strong>Duration</strong> longer. If nothing happens at the end, make it shorter. For this one, 6 seconds is enough: the box stops after about 5.
        </p>
        <p>
          To run it again with a different speed or friction, press ⟲ first. That unlocks the sliders.
          At 16 m/s or more with friction 0.3, the box hits the right wall before it can stop.
        </p>
      </>
    ),
  },
  {
    title: 'Check at least one numerical result in the simulation.',
    shot: 'readouts',
    maxWidth: 600,
    alt: 'The readouts at 2 seconds. The velocity is 9.12 meters per second and the acceleration is minus 2.94 meters per second squared.',
    text: (
      <>
        <p>
          GIST simulations are numerical models broken into tiny steps. In physics classrooms, we often use
          analytical equations such as <i>F</i> = <i>ma</i> or {V_F} = {V_I} + <i>at</i>. Pick one of the numerical readouts and compare 
          the simulation results with your own calculations.
        </p>
        <p>
          When the run has ended, drag the time bar under ▶ to 2.00s. The arrow keys move it one small
          step at a time. Then scroll down to the readouts under the picture.
        </p>
        <p>
          Here the box starts at 15 m/s and the friction is 0.3. If yours are different, use your own
          numbers. The acceleration, and then the velocity after 2 seconds:
        </p>
        <div className="my-3 space-y-1 pl-6 text-lg" data-testid="welcome-equations">
          <div><i>a</i> = −<i>µg</i> = −0.3 × 9.8 = <strong>−2.94 m/s²</strong></div>
          <div>{V_F} = {V_I} + <i>at</i> = 15 − 2.94 × 2 = <strong>9.12 m/s</strong></div>
        </div>
        <p>
          The analytical calculation agrees with the simulation's numerical readout! The two solve the same
          problem in very different ways: the equation goes straight to the answer, while the simulation adds up
          many tiny steps. So do not be surprised if the last digit is a little different.
        </p>
        <p>
          Notice how our readout includes the acceleration. If you do not see a readout that you want,
          press <strong>Remix</strong> and ask for it: <em>Show the horizontal acceleration values.</em> You get a
          new simulation. Play it and go to 2.00s again. The acceleration reads 0.00 before the run and after the
          box has stopped.
        </p>
      </>
    ),
  },
  {
    title: 'Change one thing',
    shot: 'remix',
    maxWidth: 448,
    alt: 'The Remix box, open under the Remix button, with this request typed: Make the box twice as heavy.',
    text: (
      <>
        <p>
          Press <strong>Remix</strong> and ask for something you want to change about the simulation. Ask for
          one change at a time. You get a new simulation. Press ▶ to run it. The old one is still there: use your
          browser&apos;s Back button, or find it on the home page under <strong>My simulations</strong>.
        </p>
        <p>
          Try this one with your class: <em>Make the box twice as heavy.</em> Does it slide just as far?
          To check the new mass, hold Shift and click the box.
        </p>
      </>
    ),
  },
];

const NEXT = [
  { to: '/docs/tour', title: 'Take the tour', text: 'What each part of the simulation window does, in ten stops.' },
  { to: '/docs/where-things-start', title: 'It is not where I wanted it', text: 'Put things on the floor, on a table or up in the air.' },
  { to: '/docs/facing#remix', title: 'Remix did not do what I asked', text: 'How to word a request so the AI gets it.' },
  { to: '/docs/json-read', title: 'I want to change it myself', text: 'Read and edit the text behind a simulation. No programming needed.' },
];

function Welcome() {
  return (
    <DocsLayout
      title="Welcome to GIST"
      subtitle="GIST is a tool to help teachers create interactive simulations for a set of physics topics related to motion (kinematics) and forces (dynamics).
      Let's make an example simulation."
    >
      <div className="not-prose">
        <p className="!mt-0 rounded-lg bg-white px-5 py-4 text-gray-800 shadow-sm">
          Would you like to skip the steps and tinker with an example simulation?{' '}
          <Link to={EXAMPLE} className="font-semibold text-primary underline">Open it</Link>, tinker with it, and then come back here
          to see how it was made.
        </p>

        <ol className="mt-10 space-y-14">
          {STEPS.map((s, i) => (
            <li key={s.shot} data-testid="welcome-step">
              <h2 className="!my-0 !text-2xl !font-bold text-gray-900">{i + 1}. {s.title}</h2>
              <div className="mt-2 max-w-[68ch] leading-relaxed text-gray-800 [&_p]:!my-2 [&_a]:text-primary [&_a]:underline">
                {s.text}
              </div>
              <div className="mt-4 overflow-hidden rounded-lg border border-gray-300" style={{ maxWidth: s.maxWidth }}>
                <GuideShot name={s.shot} alt={s.alt} lazy={i > 0} />
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-14 rounded-lg border border-amber-300 bg-amber-50 px-5 py-4 leading-relaxed text-amber-950">
          <h2 className="!my-0 !text-base !font-bold">Your simulations stay in this browser</h2>
          <p className="!mb-0 !mt-1">
            They are listed on the home page under <strong>My simulations</strong>. They do not appear on
            another computer, and clearing the browser&apos;s data removes them. Before a lesson, open
            yours on the computer you will teach from.
          </p>
        </div>

        <h2 className="!mb-0 !mt-12 !text-2xl !font-bold text-gray-900">Where next?</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {NEXT.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              className="block rounded-lg border border-gray-200 bg-white p-5 transition-all hover:border-primary hover:shadow-md"
            >
              <div className="font-semibold text-primary">{n.title}</div>
              <div className="mt-1 text-sm leading-relaxed text-gray-600">{n.text}</div>
            </Link>
          ))}
        </div>
      </div>
    </DocsLayout>
  );
}

export default Welcome;
