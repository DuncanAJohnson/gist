import { Link } from 'react-router-dom';
import DocsLayout from './DocsLayout';
import { JSON_GUIDE_PAGES } from './jsonGuidePages';

const startHere = [
  {
    to: '/docs/welcome',
    title: 'Welcome to GIST',
    blurb: 'Your first simulation in five steps, from a sentence to something you have checked.',
  },
  {
    to: '/docs/tour',
    title: 'Tour of the simulation window',
    blurb: 'What each part of the window does, in ten numbered stops.',
  },
];

const teacherGuide = {
  to: '/docs/facing',
  title: 'Teachers: facing, engines, containers, seating',
  blurb: 'DRAFT, written for teachers: how GIST turns a sprite (and its collision shape) to face the way it moves, which objects never turn on their own, and how to pin a facing in a prompt or in the JSON. A second section covers which physics engine to use: keep the default (Rapier), switch to Planck for collision and bounce-energy lessons, and what neither engine does well yet. A third section covers containers (cups, hoops): they start on the floor or up in the air like any other object, and need isStatic to stay up. A fourth covers seatOn: starting an object on the floor, a ramp or a table, and what to do when the AI seats something meant to start in the air. The seed of a future teacher guide.',
};

const startPage = {
  to: '/docs/where-things-start',
  title: 'Where things start',
  blurb: 'On the floor, on a table or up in the air, and whether it stays there. With a live simulation to try it on.',
};

const picturesPage = {
  to: '/docs/pictures',
  title: 'Pictures and collision shapes',
  blurb: 'Every picture an object can use, by the exact name to write after "svg". Press a name to see the picture and the shape GIST uses when it collides.',
};

const card = 'block p-5 bg-white rounded-lg border border-gray-200 hover:border-primary hover:shadow-md transition-all';
const heading = 'text-xs font-semibold uppercase tracking-wider text-gray-500 mt-8 mb-3 first:mt-0';

function DocsIndex() {
  return (
    <DocsLayout title="GIST docs" subtitle="For teachers: what to expect from GIST, and how to read and change a simulation's JSON.">
      <div className="not-prose">
        <div className={heading}>Start here</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {startHere.map((p) => (
            <Link key={p.to} to={p.to} className={card}>
              <div className="font-semibold text-gray-900 mb-1">{p.title}</div>
              <div className="text-sm text-gray-600 leading-relaxed">{p.blurb}</div>
            </Link>
          ))}
        </div>

        <div className={heading}>For teachers</div>
        <Link to={teacherGuide.to} className={card}>
          <div className="font-semibold text-gray-900 mb-1">{teacherGuide.title}</div>
          <div className="text-sm text-gray-600 leading-relaxed">{teacherGuide.blurb}</div>
        </Link>
        <Link to={startPage.to} className={`${card} mt-4`}>
          <div className="font-semibold text-gray-900 mb-1">{startPage.title}</div>
          <div className="text-sm text-gray-600 leading-relaxed">{startPage.blurb}</div>
        </Link>

        <div className={heading}>Writing simulation JSON, for teachers</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {JSON_GUIDE_PAGES.map((p, i) => (
            <Link key={p.to} to={p.to} className={card}>
              <div className="font-semibold text-gray-900 mb-1">{i + 1}. {p.label}</div>
              <div className="text-sm text-gray-600 leading-relaxed">{p.blurb}</div>
            </Link>
          ))}
        </div>
        <Link to={picturesPage.to} className={`${card} mt-4`}>
          <div className="font-semibold text-gray-900 mb-1">{picturesPage.title}</div>
          <div className="text-sm text-gray-600 leading-relaxed">{picturesPage.blurb}</div>
        </Link>
      </div>
    </DocsLayout>
  );
}

export default DocsIndex;
