import { Link } from 'react-router-dom';
import DocsLayout from './DocsLayout';

const pages = [
  {
    to: '/docs/authoring-json',
    title: 'Authoring sim JSON',
    blurb: 'Soup-to-nuts developer guide to hand-writing the simulation JSON: the local workflow, the coordinate system, and a field-by-field tour of environment / objects / container / showVectors / controls / outputs / graphs, with a full worked example.',
  },
  {
    to: '/docs/facing',
    title: 'Teachers: facing, engines, containers, seating',
    blurb: 'DRAFT, written for teachers: how GIST turns a sprite (and its collision shape) to face the way it moves, which objects never turn on their own, and how to pin a facing in a prompt or in the JSON. A second section covers which physics engine to use: keep the default (Rapier), switch to Planck for collision and bounce-energy lessons, and what neither engine does well yet. A third section covers containers (cups, hoops): they sit on the floor unless given mode "free", and need isStatic to stay in the air. A fourth covers seatOn: starting an object on the floor, a ramp or a table, and what to do when the AI seats something meant to start in the air. The seed of a future teacher guide.',
  },
];

function DocsIndex() {
  return (
    <DocsLayout title="GIST docs" subtitle="Two guides: one for teachers, one for writing simulation JSON by hand.">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 not-prose">
        {pages.map((d) => (
          <Link
            key={d.to}
            to={d.to}
            className="block p-5 bg-white rounded-lg border border-gray-200 hover:border-primary hover:shadow-md transition-all"
          >
            <div className="font-semibold text-gray-900 mb-1">{d.title}</div>
            <div className="text-sm text-gray-600 leading-relaxed">{d.blurb}</div>
          </Link>
        ))}
      </div>
    </DocsLayout>
  );
}

export default DocsIndex;
