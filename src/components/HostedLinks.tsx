import { useEffect } from 'react';
import { routerBase } from '../config/runtime';

/**
 * When the app is served under a path (the WordPress plugin serves it at e.g.
 * `/gist/`), plain `<a href="/docs/facing#beta">` links would leave the app
 * for the site root. This catches clicks on such links and opens the same
 * address under the app's path instead, as a full page load, as before.
 *
 * Plain anchors rather than router `<Link>`s are kept on purpose: the docs
 * pages are checked byte-for-byte by `scripts/mvp/trim_check.ts`.
 * Renders nothing; does nothing at the site root.
 */
function HostedLinks() {
  useEffect(() => {
    if (!routerBase) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a');
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const href = a.getAttribute('href');
      if (!href || !href.startsWith('/') || href.startsWith('//')) return;
      if (href === routerBase || href.startsWith(routerBase + '/')) return;
      e.preventDefault();
      window.location.assign(routerBase + href);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
  return null;
}

export default HostedLinks;
