/**
 * Where the site's back end and files are, decided when the page loads.
 *
 * Two hosts:
 *  - The WordPress plugin (`wordpress-plugin/gist/`) injects
 *    `window.GIST_CONFIG` into the page it serves: the plugin's REST routes,
 *    the REST nonce, where the app's files are, and the address the app is
 *    served under.
 *  - Anywhere else (`npm run dev`, Vercel) there is no such object, and the
 *    Modal addresses from `.env.local` (`VITE_SIMULATION_AI_URL`,
 *    `VITE_SIMULATION_REMIX_URL`) are used as before.
 */

interface GistConfig {
  /** POST endpoint of the generate pipeline (SSE). */
  generateUrl?: string;
  /** POST endpoint of the remix pipeline (SSE). */
  remixUrl?: string;
  /** Extra request headers for both endpoints, e.g. the WordPress REST nonce. */
  headers?: Record<string, string>;
  /** URL of the folder that holds `renderables/`, ending in `/`. */
  assetBase?: string;
  /** Path the app is served under, e.g. `/gist`. Becomes the router basename. */
  routerBase?: string;
  /** Language to start in when the visitor has not picked one. */
  defaultLocale?: 'da' | 'en';
}

const injected: GistConfig =
  typeof window !== 'undefined' && (window as { GIST_CONFIG?: GistConfig }).GIST_CONFIG
    ? (window as unknown as { GIST_CONFIG: GistConfig }).GIST_CONFIG
    : {};

const env = ((import.meta as { env?: Record<string, string | undefined> }).env ?? {});

/** True when the page was served by the WordPress plugin. */
export const isHosted = Object.keys(injected).length > 0;

export const generateUrl: string | undefined = injected.generateUrl ?? env.VITE_SIMULATION_AI_URL;
export const remixUrl: string | undefined = injected.remixUrl ?? env.VITE_SIMULATION_REMIX_URL;
export const requestHeaders: Record<string, string> = injected.headers ?? {};
export const defaultLocale: 'da' | 'en' | undefined = injected.defaultLocale;

/** Router basename: '' at the site root, else e.g. '/gist' (no trailing slash). */
export const routerBase: string = (injected.routerBase ?? '').replace(/\/+$/, '');

/**
 * URL of a file from `public/`, given its root path (`/renderables/x.svg`).
 * At the site root this is the path itself.
 */
export function publicAsset(rootPath: string): string {
  if (!injected.assetBase) return rootPath;
  return injected.assetBase.replace(/\/+$/, '') + '/' + rootPath.replace(/^\/+/, '');
}
