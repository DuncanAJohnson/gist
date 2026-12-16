=== GIST Physics Simulations ===
Requires at least: 6.0
Requires PHP: 7.4
License: AGPL-3.0-or-later

Turn a prompt into an interactive physics simulation with controls, readouts and graphs.

== Description ==

GIST is served full-screen at https://your-site/gist/ (the address can be
changed under Settings → GIST). Every address below it belongs to the app,
e.g. /gist/simulation/3 and /gist/docs/facing.

Simulations are saved only in each visitor's browser (localStorage). Nothing
is stored on the site.

The AI runs on the site: the REST routes /wp-json/gist/v1/generate and
/wp-json/gist/v1/remix run the simulation pipeline and reach the model only
through the SkoleGPT proxy plugin. This plugin holds no credentials. Without
the proxy plugin the built-in simulations and pasted JSON still work, and
generating says the AI is not set up.

== Installation ==

1. Install and configure the SkoleGPT proxy plugin (it holds the API key).
2. Plugins → Add New → Upload Plugin → gist.zip, then activate.
3. Open https://your-site/gist/. To link to it from a page, add [gist].

Settings → GIST: address, default language (Danish or English; visitors
can switch), AI requests per IP per hour (default 300, 0 = no limit), and
whether the model may think before it answers (off by default).

== Hosting notes ==

* The app's addresses are caught before WordPress parses the request, so no
  rewrite rules or pages are needed, but the web server must pass unknown
  paths to WordPress (nginx `try_files ... /index.php?$args`, or Apache with
  pretty permalinks and WordPress's .htaccess).
* A generation is five model calls in a row (about 20 s with thinking off)
  and holds one PHP worker meanwhile. The route sends a keepalive every 10 s,
  so proxy read timeouts of 60 s are fine. Size PHP-FPM's pm.max_children
  for the number of people generating at the same time.
* Responses are streamed (Server-Sent Events). The route sends
  X-Accel-Buffering: no; other proxies or page caches in front of
  /wp-json/gist/ must not buffer it.

== Building ==

From the gist repository: `npm ci && npm run build:wordpress` (needs
python3) → dist-wordpress/gist.zip. The prompts are exported at build time
from modal_functions/, the source of truth for the pipeline.
