import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { JSON_GUIDE_PAGES } from './jsonGuidePages';

/**
 * Shared pieces of the JSON guide for teachers (/docs/json-read,
 * /docs/json-change, /docs/json-help). The guide is written for a teacher who
 * does not program: plain words, one real simulation, one change at a time.
 */

/** The strip at the top of each page: where this page sits in the guide. */
export function GuideSteps({ current }: { current: string }) {
  return (
    <nav aria-label="JSON guide pages" className="not-prose mb-6 flex flex-wrap gap-2 text-sm">
      {JSON_GUIDE_PAGES.map((p, i) => (
        <Link
          key={p.to}
          to={p.to}
          aria-current={p.to === current ? 'page' : undefined}
          className={`rounded-full border px-3 py-1 no-underline transition-colors ${
            p.to === current
              ? 'border-primary bg-primary !text-white hover:!no-underline'
              : 'border-gray-300 bg-white text-gray-700 hover:border-primary'
          }`}
        >
          {i + 1}. {p.label}
        </Link>
      ))}
    </nav>
  );
}

/** The one sentence that opens a page: what the reader can do afterwards. */
export function Goal({ children }: { children: ReactNode }) {
  return (
    <p className="not-prose mb-6 rounded-lg border-l-4 border-primary bg-white px-4 py-3 text-base text-gray-800 shadow-sm">
      <span className="font-semibold">After this page you can </span>
      {children}
    </p>
  );
}

const TONES = {
  blue: 'border-blue-300 bg-blue-50 text-blue-900',
  amber: 'border-amber-300 bg-amber-50 text-amber-900',
  red: 'border-red-300 bg-red-50 text-red-900',
} as const;

export function Note({ title, tone = 'blue', children }: { title: string; tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <div className={`not-prose my-4 rounded-lg border px-4 py-3 text-sm leading-relaxed ${TONES[tone]}`}>
      <div className="mb-1 font-semibold">{title}</div>
      <div className="[&_code]:rounded [&_code]:bg-black/10 [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[0.85em]">
        {children}
      </div>
    </div>
  );
}

/** Numbered steps done on the live site. */
export function TryIt({ title = 'Try it', children }: { title?: string; children: ReactNode }) {
  return (
    <div className="not-prose my-5 rounded-lg border border-gray-200 bg-white px-5 py-4 shadow-sm">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">{title}</div>
      <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-gray-800 [&_code]:rounded [&_code]:bg-gray-100 [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[0.85em]">
        {children}
      </ol>
    </div>
  );
}

/** A block of JSON, with a Copy button when `copy` is set. */
export function JsonBlock({ children, copy = false }: { children: string; copy?: boolean }) {
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(children);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // The browser refused. The text can still be selected and copied by hand.
    }
  };
  return (
    <div className="not-prose relative my-4">
      {copy && (
        <button
          type="button"
          onClick={onCopy}
          className="absolute right-2 top-2 rounded border border-gray-500 bg-gray-800 px-2 py-0.5 text-xs font-medium text-gray-100 hover:bg-gray-700"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      )}
      <pre className="overflow-x-auto rounded-lg bg-gray-900 px-4 py-3 text-sm leading-relaxed text-gray-100">
        <code className="!bg-transparent !p-0 text-gray-100">{children}</code>
      </pre>
    </div>
  );
}

/** A message GIST shows, quoted exactly. */
export function Says({ children }: { children: ReactNode }) {
  return <span className="rounded bg-red-50 px-1.5 py-0.5 font-mono text-[0.85em] text-red-800">{children}</span>;
}

/** Forward and back links at the foot of a page. */
export function GuideFoot({ current }: { current: string }) {
  const i = JSON_GUIDE_PAGES.findIndex((p) => p.to === current);
  const prev = JSON_GUIDE_PAGES[i - 1];
  const next = JSON_GUIDE_PAGES[i + 1];
  return (
    <div className="not-prose mt-10 flex flex-wrap justify-between gap-3 border-t border-gray-200 pt-4 text-sm">
      {prev ? <Link to={prev.to} className="text-primary hover:underline">← {prev.label}</Link> : <span />}
      {next ? <Link to={next.to} className="font-semibold text-primary hover:underline">Next: {next.label} →</Link> : <span />}
    </div>
  );
}
