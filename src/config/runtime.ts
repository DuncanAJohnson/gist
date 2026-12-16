/**
 * Where the site's back end and files are, decided when the page loads.
 *
 * The WordPress plugin (`wordpress-plugin/gist/gist.php`) injects
 * `window.GIST_CONFIG` into the page it serves: its REST routes, the REST
 * nonce, where the app's files are, and the address the app is served under.
 *
 * Without it (`npm run dev`, `vite preview`) the app runs at the site root
 * with its files from `public/`, and generating and remixing are not offered.
 * Built-in simulations and pasted JSON still work.
 */

interface GistConfig {
  /** POST endpoint of the generate pipeline (SSE). */
  generateUrl?: string;
  /** POST endpoint of the remix pipeline (SSE). */
  remixUrl?: string;
  /** Extra request headers for both endpoints: the WordPress REST nonce. */
  headers?: Record<string, string>;
  /** URL of the folder that holds `renderables/`, ending in `/`. */
  assetBase?: string;
  /** Path the app is served under, e.g. `/gist`. Becomes the router basename. */
  routerBase?: string;
  /** Language to start in when the visitor has not picked one. */
  defaultLocale?: 'da' | 'en';
}

const config: GistConfig =
  (typeof window !== 'undefined' && (window as { GIST_CONFIG?: GistConfig }).GIST_CONFIG) || {};

export const generateUrl: string | undefined = config.generateUrl;
export const remixUrl: string | undefined = config.remixUrl;
export const requestHeaders: Record<string, string> = config.headers ?? {};
export const defaultLocale: 'da' | 'en' | undefined = config.defaultLocale;

/** Router basename: '' at the site root, else e.g. '/gist' (no trailing slash). */
export const routerBase: string = (config.routerBase ?? '').replace(/\/+$/, '');

/**
 * URL of a file from `public/`, given its root path (`/renderables/x.svg`).
 * At the site root this is the path itself.
 */
export function publicAsset(rootPath: string): string {
  if (!config.assetBase) return rootPath;
  return config.assetBase.replace(/\/+$/, '') + '/' + rootPath.replace(/^\/+/, '');
}
