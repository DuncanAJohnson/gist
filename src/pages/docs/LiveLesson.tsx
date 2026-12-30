import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import JsonSimulation, { type SimulationConfig } from '../../components/JsonSimulation';
import { ObjectConfigSchema, ContainerConfigSchema } from '../../schemas/simulation';

/**
 * A live simulation beside one object's block of its file, for a guide page
 * (Bill, 2026-12-28, under M6). The buttons, the block and the canvas change
 * the same simulation, and nothing is saved. Use ONE per page: see `embedded`
 * in JsonSimulation.
 */

/** One object as the reader sees it. Loose on purpose: the reader can type anything. */
export type Block = Record<string, unknown> & {
  id: string; x: number; y: number;
  height?: number; seatOn?: string; isStatic?: boolean;
  container?: Record<string, unknown>;
};
export type ChangeBlock = (change: (block: Block) => void) => void;

const OBJECT_WORDS = Object.keys((ObjectConfigSchema.out as unknown as { shape: object }).shape);
const CONTAINER_WORDS = Object.keys(ContainerConfigSchema.shape);

/** Words in the block that GIST does not know. It ignores them without a word anywhere else. */
function unknownWords(block: Block): string[] {
  const inside = block.container && typeof block.container === 'object' ? Object.keys(block.container) : [];
  return [
    ...Object.keys(block).filter((k) => !OBJECT_WORDS.includes(k)),
    ...inside.filter((k) => !CONTAINER_WORDS.includes(k)),
  ].map((k) => `"${k}"`);
}

/** The first thing wrong with a block, in plain words, or null when it can be used. */
function problemWith(block: unknown, id: string): string | null {
  if (!block || typeof block !== 'object' || (block as Block).id !== id) {
    return `Keep "id": "${id}", so the simulation can find this object.`;
  }
  const result = ObjectConfigSchema.safeParse(block);
  if (!result.success) {
    const issue = result.error.issues[0];
    const word = `"${issue.path.join('.')}"`;
    if (issue.code === 'invalid_type') {
      if (issue.expected === 'number') return `${word} must be a plain number, with no quotes and no unit.`;
      if (issue.expected === 'boolean') return `${word} must be true or false, with no quotes.`;
      if (issue.expected === 'string') return `${word} must be a name inside double quotes.`;
    }
    if (issue.code === 'too_small') return `${word} must be more than 0.`;
    return `${word} has a value GIST cannot use.`;
  }
  const b = block as Block;
  if (!b.container && !(typeof b.width === 'number' && b.width > 0 && typeof b.height === 'number' && b.height > 0 && b.svg)) {
    return 'This object needs "svg", and a "width" and "height" of more than 0.';
  }
  return null;
}

/** A drag gives positions like 4.799999974; show two decimals. */
const round2 = (n: number) => Math.round(n * 100) / 100;
const tidy = (block: Block): Block => ({ ...block, x: round2(block.x), y: round2(block.y) });
const show = (block: Block) => JSON.stringify(block, null, 2);
const find = (config: SimulationConfig, id: string) => (config.objects ?? []).find((o) => o.id === id) as unknown as Block;

type Message = { tone: 'ok' | 'warn' | 'bad'; text: string };
const TONES: Record<Message['tone'], string> = {
  ok: 'bg-white text-gray-700',
  warn: 'bg-amber-100 text-amber-950',
  bad: 'bg-red-50 text-red-900',
};
const START_MESSAGE: Message = { tone: 'ok', text: 'This block and the simulation match.' };

interface LiveLessonProps {
  /** Must keep the same identity between renders: declare it outside the component. */
  start: SimulationConfig;
  /** The ids of the objects whose block the reader can edit. */
  editable: readonly string[];
  /** The buttons for the chosen object. */
  choices: (block: Block, change: ChangeBlock) => ReactNode;
  /** A Remix sentence for the same change, or null when no tried one exists. */
  remix: (block: Block) => string | null;
}

export function LiveLesson({ start, editable, choices, remix }: LiveLessonProps) {
  const [config, setConfig] = useState(start);
  const [id, setId] = useState(editable[0]);
  const [text, setText] = useState(() => show(find(start, editable[0])));
  const [message, setMessage] = useState<Message>(START_MESSAGE);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const block = tidy(find(config, id));
  const put = (next: Block) => setConfig((c) => ({
    ...c, objects: (c.objects ?? []).map((o) => (o.id === id ? (next as unknown as typeof o) : o)),
  }));

  const choose = (nextId: string) => {
    window.clearTimeout(timer.current);
    setId(nextId); setText(show(tidy(find(config, nextId)))); setMessage(START_MESSAGE);
  };

  const change: ChangeBlock = (edit) => {
    window.clearTimeout(timer.current);
    const next = structuredClone(block);
    edit(next);
    const words = [...new Set([...Object.keys(block), ...Object.keys(next)])]
      .filter((k) => JSON.stringify(next[k]) !== JSON.stringify(block[k]));
    put(next); setText(show(next));
    setMessage({ tone: 'ok', text: words.length ? `The button changed ${words.map((w) => `"${w}"`).join(', ').replace(/, ([^,]*)$/, ' and $1')} in the block.` : START_MESSAGE.text });
  };

  const type = (value: string) => {
    setText(value); window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      let next: unknown;
      try { next = JSON.parse(value); } catch (e) {
        setMessage({ tone: 'bad', text: `Not applied. Invalid JSON: ${(e as Error).message}` }); return;
      }
      const problem = problemWith(next, id);
      if (problem) { setMessage({ tone: 'bad', text: `Not applied. ${problem}` }); return; }
      put(next as Block);
      const unknown = unknownWords(next as Block);
      setMessage(unknown.length
        ? { tone: 'warn', text: `Applied, but GIST does not know the word ${unknown.join(' or ')} there and ignores it. Check the spelling and the capitals.` }
        : { tone: 'ok', text: 'Applied. Press ▶ to see what it does.' });
    }, 500);
  };

  const fromCanvas = useCallback((next: SimulationConfig) => {
    window.clearTimeout(timer.current);
    setConfig(next); setText(show(tidy(find(next, id))));
    setMessage({ tone: 'ok', text: 'You changed it on the canvas. The block shows the new numbers.' });
  }, [id]);

  const reset = () => {
    window.clearTimeout(timer.current);
    // A copy, so the simulation sees a new object even if nothing was changed.
    const again = structuredClone(start);
    setConfig(again); setText(show(find(again, id))); setMessage(START_MESSAGE);
  };

  const sentence = remix(block);
  return (
    <div className="not-prose grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]" data-testid="live-lesson">
      {/* DocsLayout styles every list in a page; the information box has its own. */}
      <div className="[&_ul]:!my-0 [&_ul]:!list-none [&_ul]:!pl-0 [&_li]:!my-0">
        <JsonSimulation config={start} embedded liveConfig={config} onConfigChange={fromCanvas} />
      </div>
      <div className="flex flex-col gap-4">
        {editable.length > 1 && (
          <Choice label="Change this one">
            {editable.map((e) => <Option key={e} on={e === id} onPick={() => choose(e)}>The {e}</Option>)}
          </Choice>
        )}
        {choices(block, change)}
        <div>
          <label htmlFor="lesson-block" className="mb-1.5 block font-semibold text-gray-900">Its block in the file. You can type here</label>
          <textarea
            id="lesson-block"
            spellCheck={false}
            value={text}
            onChange={(e) => type(e.target.value)}
            rows={Math.min(18, text.split('\n').length + 1)}
            className="block w-full rounded-lg border-2 border-gray-300 bg-white p-3 font-mono text-sm leading-6 text-gray-900 focus:border-primary focus:outline-none"
          />
          <p role="status" data-testid="lesson-message" className={`mt-2 rounded px-3 py-2 text-sm ${TONES[message.tone]}`}>{message.text}</p>
        </div>
        {sentence && (
          <div>
            <div className="mb-1 font-semibold text-gray-900">Or ask for it with Remix</div>
            <p className="text-gray-800">&ldquo;{sentence}&rdquo;</p>
          </div>
        )}
        <button type="button" onClick={reset} className={`self-start ${optionClass(false)}`}>Start this page again</button>
      </div>
    </div>
  );
}

const optionClass = (on: boolean) =>
  `!rounded-lg !border !px-3.5 !py-2 !text-sm !font-medium ${on
    ? '!border-primary !bg-primary !text-white'
    : '!border-gray-300 !bg-white !text-gray-800 hover:!border-primary'}`;

export function Choice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <div className="mb-1.5 font-semibold text-gray-900">{label}</div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function Option({ on, onPick, children }: { on: boolean; onPick: () => void; children: ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={onPick} className={optionClass(on)}>{children}</button>;
}
