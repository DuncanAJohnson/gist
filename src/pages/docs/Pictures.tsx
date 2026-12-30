import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import DocsLayout from './DocsLayout';
import { JsonBlock, Note } from './JsonGuideParts';
import { loadManifest, MANIFEST_VIEWBOX } from '../../lib/renderableManifest';
import type { ManifestCollider, ManifestItem } from '../../lib/renderableManifest';

/**
 * Pictures and collision shapes: every picture an object can use, by the
 * exact name to write after "svg", with the shape GIST uses for its
 * collisions drawn over it.
 *
 * It reads the same manifest the simulations read (`loadManifest`), so the
 * list cannot name a picture the site does not have. The outline is the
 * manifest's collider as authored, in the picture's own viewBox (y down).
 * How that outline is fitted to an object's width and height is
 * `scaleManifestColliderToShape` in `src/physics/shapeHelpers.ts`; the
 * sentences about stretching and about circles on this page restate it.
 */

const FIRST_PICTURE = 'baseball';
const PAD = 4; // room around the picture, in its own units

type Size = { w: number; h: number };

function sizeOf(item: ManifestItem): Size {
  return { w: item.viewBox?.width ?? MANIFEST_VIEWBOX, h: item.viewBox?.height ?? MANIFEST_VIEWBOX };
}

function shapeInWords(c: ManifestCollider | null): string {
  if (!c) return 'None recorded. GIST uses a rectangle the size of the object.';
  if (c.type === 'circle') return 'A circle.';
  if (c.type === 'box') return 'A rectangle.';
  return `An outline with ${c.vertices.length} corners.`;
}

function Outline({ collider }: { collider: ManifestCollider | null }) {
  const common = {
    'data-testid': 'collider-outline',
    vectorEffect: 'non-scaling-stroke' as const,
    className: 'fill-red-500/15 stroke-red-600 stroke-2',
  };
  if (!collider) return null;
  if (collider.type === 'circle') {
    return <circle cx={collider.center[0]} cy={collider.center[1]} r={collider.radius} {...common} />;
  }
  if (collider.type === 'box') {
    return (
      <rect
        x={collider.center[0] - collider.width / 2}
        y={collider.center[1] - collider.height / 2}
        width={collider.width}
        height={collider.height}
        {...common}
      />
    );
  }
  return <polygon points={collider.vertices.map(([x, y]) => `${x},${y}`).join(' ')} {...common} />;
}

function CopyName({ name }: { name: string }) {
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(name);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // The browser refused. The name can still be selected and copied by hand.
    }
  };
  return (
    <button
      type="button"
      onClick={onCopy}
      className="rounded border border-primary bg-white px-2 py-0.5 text-xs font-medium text-primary hover:bg-indigo-50"
    >
      {copied ? 'Copied' : 'Copy the name'}
    </button>
  );
}

interface DetailProps {
  item: ManifestItem;
  variants: ManifestItem[];
  onSelect: (name: string) => void;
}

function Detail({ item, variants, onSelect }: DetailProps) {
  const [showShape, setShowShape] = useState(true);
  const [showPicture, setShowPicture] = useState(true);
  const { w, h } = sizeOf(item);
  const collider = item.physical_properties.collider;
  const ratio = w / h;
  const square = Math.abs(ratio - 1) < 0.005;
  const exampleWidth = 4;
  const exampleHeight = Math.round((exampleWidth / ratio) * 100) / 100;
  const neverTurns = (item as ManifestItem & { mirrorable?: boolean }).mirrorable === false;
  const snippet = `"svg": "${item.name}",\n"width": ${exampleWidth},\n"height": ${exampleHeight}`;

  return (
    <div data-testid="picture-detail" className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="!m-0 font-mono !text-xl font-semibold text-gray-900">{item.name}</h2>
        <CopyName name={item.name} />
      </div>

      <div className="mt-3 rounded-lg bg-slate-100 p-3">
        <svg
          viewBox={`${-PAD} ${-PAD} ${w + 2 * PAD} ${h + 2 * PAD}`}
          role="img"
          aria-label={`The picture ${item.name} with its collision shape drawn over it in red.`}
          className="mx-auto block max-h-[420px] w-full"
        >
          <rect x={0} y={0} width={w} height={h} vectorEffect="non-scaling-stroke" className="fill-white stroke-slate-300" strokeDasharray="4 3" />
          {showPicture ? (
            <image href={`/renderables/${item.name}.svg`} x={0} y={0} width={w} height={h} preserveAspectRatio="none" />
          ) : null}
          {showShape ? <Outline collider={collider} /> : null}
        </svg>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-800">
        <label className="flex items-center gap-2">
          <input id="pictures-show-shape" type="checkbox" checked={showShape} onChange={(e) => setShowShape(e.target.checked)} />
          Show the collision shape
        </label>
        <label className="flex items-center gap-2">
          <input id="pictures-show-picture" type="checkbox" checked={showPicture} onChange={(e) => setShowPicture(e.target.checked)} />
          Show the picture
        </label>
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 text-sm leading-relaxed text-gray-800 sm:grid-cols-[auto_1fr]">
        <dt className="font-semibold text-gray-900">Collision shape</dt>
        <dd className="m-0">{shapeInWords(collider)}</dd>

        <dt className="font-semibold text-gray-900">Natural shape</dt>
        <dd className="m-0">
          {square
            ? 'Square: as wide as it is tall.'
            : ratio > 1
              ? `${ratio.toFixed(2)} times as wide as it is tall.`
              : `${(1 / ratio).toFixed(2)} times as tall as it is wide.`}{' '}
          The dashed box is the object's <code>width</code> by <code>height</code>.
        </dd>

        <dt className="font-semibold text-gray-900">Facing</dt>
        <dd className="m-0">
          {neverTurns
            ? 'GIST never flips this picture to face its motion, because that would write its numbers or letters backwards.'
            : 'Drawn facing right. If the object starts out moving left, GIST flips the picture and its collision shape together.'}
        </dd>

        {variants.length > 1 ? (
          <>
            <dt className="font-semibold text-gray-900">Same picture, other colours</dt>
            <dd className="m-0 flex flex-wrap gap-1.5">
              {variants.map((v) => (
                <button
                  key={v.name}
                  type="button"
                  onClick={() => onSelect(v.name)}
                  aria-current={v.name === item.name ? 'true' : undefined}
                  className={`rounded-full border px-2 py-0.5 font-mono text-xs ${
                    v.name === item.name ? 'border-primary bg-primary text-white hover:bg-primary' : 'border-gray-300 bg-white text-gray-700 hover:border-primary hover:bg-indigo-50'
                  }`}
                >
                  {v.name}
                </button>
              ))}
            </dd>
          </>
        ) : null}
      </dl>

      <div className="mt-4 text-sm leading-relaxed text-gray-800">
        <div className="font-semibold text-gray-900">In an object</div>
        <JsonBlock copy>{snippet}</JsonBlock>
        <p className="m-0 text-gray-600">
          Any width works. The height here keeps the picture's natural shape:{' '}
          {square ? 'height = width.' : `height = width ÷ ${ratio.toFixed(2)}.`}
        </p>
      </div>
    </div>
  );
}

function Pictures() {
  const [items, setItems] = useState<ManifestItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string>(() => decodeURIComponent(window.location.hash.slice(1)) || FIRST_PICTURE);

  useEffect(() => {
    let live = true;
    loadManifest()
      .then((map) => { if (live) setItems([...map.values()]); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);

  // A link to another picture on this same page changes only the part after #.
  useEffect(() => {
    const onHash = () => {
      const name = decodeURIComponent(window.location.hash.slice(1));
      if (name) setSelected(name);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const listRef = useRef<HTMLUListElement>(null);

  // When the list first appears, bring the chosen name to the middle of it (a
  // link such as /docs/pictures#xylophone chooses one far down). Only the list
  // moves, never the page.
  useEffect(() => {
    const ul = listRef.current;
    const row = ul?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!ul || !row) return;
    const u = ul.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    ul.scrollTop += r.top - u.top - (ul.clientHeight - r.height) / 2;
  }, [items]);

  const select = (name: string) => {
    setSelected(name);
    window.history.replaceState(null, '', `#${name}`);
  };

  const shown = useMemo(() => {
    if (!items) return [];
    const q = query.trim().toLowerCase().replace(/\s+/g, '_');
    if (!q) return items;
    return items.filter((i) => i.name.includes(q));
  }, [items, query]);

  const current = items?.find((i) => i.name === selected) ?? items?.find((i) => i.name === FIRST_PICTURE) ?? items?.[0];
  const variants = useMemo(() => {
    if (!items || !current) return [];
    const family = current.parent ?? current.name;
    return items.filter((i) => (i.parent ?? i.name) === family);
  }, [items, current]);

  // Up and down arrows, once a name has been pressed, move to the name above or
  // below and show it, in place of scrolling the list. The list scrolls only as
  // far as it must to keep the chosen name in view.
  const onListKey = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if (shown.length === 0) return;
    e.preventDefault();
    const at = shown.findIndex((i) => i.name === current?.name);
    const to = at < 0 ? 0 : Math.min(shown.length - 1, Math.max(0, at + (e.key === 'ArrowDown' ? 1 : -1)));
    const name = shown[to].name;
    select(name);
    const row = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[data-testid="picture-row"]')].find((b) => b.dataset.name === name);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <DocsLayout
      title="Pictures and collision shapes"
      subtitle="Every picture an object can use, by the exact name to write, with the shape GIST uses when it collides."
    >
      <p>
        An object's picture is chosen by one word: <code>"svg": "baseball"</code>. That word also
        chooses the <strong>collision shape</strong>, the outline other things actually hit. The
        two are not always the same: a picture with thin or fiddly parts gets a simpler outline.
        Press a name to see both.
      </p>

      {failed ? (
        <Note title="The list did not load" tone="red">Reload the page. If it still does not load, the site's picture list is missing.</Note>
      ) : null}

      <div className="not-prose my-5 grid grid-cols-1 gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div>
          <label htmlFor="pictures-search" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-gray-500">
            Find a picture
          </label>
          <input
            id="pictures-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (listRef.current) listRef.current.scrollTop = 0; // a new search starts at its first match
            }}
            placeholder="for example: ball"
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-primary focus:outline-none"
          />
          <div className="mt-1 text-xs text-gray-500">
            <span data-testid="picture-count">
              {items ? (query.trim() ? `${shown.length} of ${items.length} pictures` : `${items.length} pictures`) : 'Loading the list…'}
            </span>
            {items ? '. Press a name, then use ↑ and ↓ to step through.' : null}
          </div>
          <ul ref={listRef} onKeyDown={onListKey} className="!m-0 !mt-2 max-h-[260px] lg:max-h-[640px] !list-none overflow-y-auto rounded-lg border border-gray-200 bg-white !p-1">
            {shown.map((i) => (
              <li key={i.name} className="!m-0">
                <button
                  type="button"
                  data-testid="picture-row"
                  data-name={i.name}
                  // Safari does not give a pressed button the keyboard; take it, so the arrows work there too.
                  onClick={(e) => { e.currentTarget.focus({ preventScroll: true }); select(i.name); }}
                  aria-current={current?.name === i.name ? 'true' : undefined}
                  className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left font-mono text-[13px] font-normal ${
                    current?.name === i.name ? 'bg-primary text-white hover:bg-primary' : 'bg-white text-gray-800 hover:bg-gray-100'
                  }`}
                >
                  <img src={`/renderables/${i.name}.svg`} alt="" loading="lazy" className="h-6 w-8 flex-none rounded-sm bg-white object-contain" />
                  {i.name}
                </button>
              </li>
            ))}
            {items && shown.length === 0 ? <li className="!m-0 px-2 py-2 text-sm text-gray-500">No picture has that in its name.</li> : null}
          </ul>
        </div>

        <div className="min-w-0">
          {current ? <Detail key={current.name} item={current} variants={variants} onSelect={select} /> : null}
        </div>
      </div>

      <h2>What the red outline means</h2>
      <ul>
        <li>
          <strong>Things collide with the outline, not with the picture.</strong> Where the picture
          sticks out past the red, other objects pass through that part. Where the red is outside
          the picture, they stop short of it.
        </li>
        <li>
          <strong>The outline is stretched with the picture.</strong> GIST fits the picture into
          the object's <code>width</code> and <code>height</code>, whatever they are, and the
          outline is stretched the same way. Give a height that matches the natural shape to keep
          the picture from looking squashed.
        </li>
        <li>
          <strong>A circle stays a circle.</strong> For a picture whose collision shape is a
          circle, the circle is sized to the smaller of width and height. Make those two equal.
        </li>
        <li>
          <strong>To see the shape on a running simulation,</strong> open Debug Mode below the
          simulation and tick <em>Show colliders</em>. An outline with dents is drawn there as
          several simpler pieces; together they cover the same area.
        </li>
      </ul>

      <Note title="A name that is not on this list">
        If the word after <code>"svg"</code> is not one of these names, GIST draws a plain grey
        rectangle and collides as a rectangle. Names are lower case, with <code>_</code> between
        words.
      </Note>
    </DocsLayout>
  );
}

export default Pictures;
