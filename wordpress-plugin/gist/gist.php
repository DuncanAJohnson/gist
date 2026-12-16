<?php
/**
 * Plugin Name:       GIST Physics Simulations
 * Description:       Turn a prompt into an interactive physics simulation with controls, readouts and graphs. Served full-screen at /gist/ (Settings → GIST). Simulations are saved only in each visitor's browser. Needs the SkoleGPT proxy plugin for the AI.
 * Version:           0.1.0
 * Requires at least: 6.0
 * Requires PHP:      7.4
 * Text Domain:       gist
 *
 * How it works: the React app (built from the gist repository with
 * `npm run build:wordpress`) lives in app/. Every address under the app's
 * path (default /gist/, so /gist/simulation/3 and /gist/docs/facing too) is
 * served as a standalone document, the theme bypassed, with
 * window.GIST_CONFIG injected (src/config/runtime.ts reads it).
 *
 * The AI runs here, not in the browser: the REST routes gist/v1/generate and
 * gist/v1/remix (includes/rest.php) run the simulation pipeline
 * (includes/class-gist-pipeline.php, a port of the repository's
 * modal_functions/) and reach the model only through the SkoleGPT proxy
 * plugin (skolegpt_proxy_client()). This plugin holds no credentials.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'GIST_VERSION', '0.1.0' );
define( 'GIST_DIR', plugin_dir_path( __FILE__ ) );
define( 'GIST_URL', plugin_dir_url( __FILE__ ) );
define( 'GIST_OPTION', 'gist_settings' );
define( 'GIST_SHORTCODE', 'gist' );

require_once GIST_DIR . 'includes/class-gist-pipeline.php';
require_once GIST_DIR . 'includes/rest.php';

function gist_locales() {
	return array(
		'da' => 'Dansk',
		'en' => 'English',
	);
}

function gist_settings() {
	$saved = get_option( GIST_OPTION, array() );
	return wp_parse_args(
		is_array( $saved ) ? $saved : array(),
		array(
			'slug'                => 'gist',
			'default_locale'      => 'da',
			'rate_limit_per_hour' => 300,
			'thinking'            => false,
		)
	);
}

function gist_provider_available() {
	return function_exists( 'skolegpt_proxy_client' );
}

/** Path the app is served under, e.g. "/gist" (or "/blog/gist" in a subfolder install). */
function gist_app_path() {
	$home = (string) wp_parse_url( home_url( '/' ), PHP_URL_PATH );
	return rtrim( $home, '/' ) . '/' . gist_settings()['slug'];
}

function gist_app_url() {
	return home_url( '/' . gist_settings()['slug'] . '/' );
}

/* -------------------------------------------------------------------------
 * Front end: serve the app at /<slug>/ and every address below it
 * ---------------------------------------------------------------------- */

/**
 * Caught before WordPress parses the request, so the app's own addresses
 * (/gist/simulation/3) need no rewrite rules and no page.
 */
add_filter(
	'do_parse_request',
	function ( $do_parse ) {
		if ( is_admin() || wp_doing_ajax() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ) {
			return $do_parse;
		}
		$uri  = isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
		$path = (string) wp_parse_url( $uri, PHP_URL_PATH );
		$base = gist_app_path();
		if ( $path === $base || 0 === strpos( $path, $base . '/' ) ) {
			gist_render_app_page();
			exit;
		}
		return $do_parse;
	},
	1
);

/** In a page or post: a button that opens the app. */
add_shortcode(
	GIST_SHORTCODE,
	function () {
		return sprintf(
			'<p class="gist-launch"><a class="wp-element-button" href="%s">%s</a></p>',
			esc_url( gist_app_url() ),
			esc_html__( 'Open GIST physics simulations', 'gist' )
		);
	}
);

/**
 * Entry script, stylesheets and preloads from the Vite manifest.
 *
 * @return array{script:string, styles:string[], preload:string[]}|null
 */
function gist_assets() {
	$manifest_path = GIST_DIR . 'app/.vite/manifest.json';
	if ( ! is_readable( $manifest_path ) ) {
		return null;
	}
	$manifest = json_decode( (string) file_get_contents( $manifest_path ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions
	if ( ! is_array( $manifest ) ) {
		return null;
	}
	$entry_key = null;
	foreach ( $manifest as $key => $chunk ) {
		if ( ! empty( $chunk['isEntry'] ) ) {
			$entry_key = $key;
			break;
		}
	}
	if ( null === $entry_key ) {
		return null;
	}
	$styles  = array();
	$preload = array();
	$seen    = array();
	$walk    = function ( $key, $is_entry ) use ( &$walk, &$styles, &$preload, &$seen, $manifest ) {
		if ( isset( $seen[ $key ] ) || ! isset( $manifest[ $key ] ) ) {
			return;
		}
		$seen[ $key ] = true;
		$chunk        = $manifest[ $key ];
		if ( ! $is_entry && ! empty( $chunk['file'] ) ) {
			$preload[] = $chunk['file'];
		}
		foreach ( isset( $chunk['css'] ) ? $chunk['css'] : array() as $css ) {
			$styles[] = $css;
		}
		foreach ( isset( $chunk['imports'] ) ? $chunk['imports'] : array() as $import ) {
			$walk( $import, false );
		}
	};
	$walk( $entry_key, true );
	return array(
		'script'  => $manifest[ $entry_key ]['file'],
		'styles'  => array_values( array_unique( $styles ) ),
		'preload' => array_values( array_unique( $preload ) ),
	);
}

function gist_render_app_page() {
	$assets   = gist_assets();
	$settings = gist_settings();
	$app_url  = GIST_URL . 'app/';

	// The page carries a nonce: never serve it from a page cache.
	if ( ! defined( 'DONOTCACHEPAGE' ) ) {
		define( 'DONOTCACHEPAGE', true );
	}
	nocache_headers();
	status_header( 200 );
	header( 'Content-Type: text/html; charset=' . get_option( 'blog_charset' ) );
	header( 'X-Content-Type-Options: nosniff' );
	header( 'Referrer-Policy: same-origin' );

	$config = array(
		'generateUrl'   => rest_url( 'gist/v1/generate' ),
		'remixUrl'      => rest_url( 'gist/v1/remix' ),
		'headers'       => array( 'X-WP-Nonce' => wp_create_nonce( 'wp_rest' ) ),
		'assetBase'     => $app_url,
		'routerBase'    => gist_app_path(),
		'defaultLocale' => $settings['default_locale'],
	);
	?>
<!doctype html>
<html lang="<?php echo esc_attr( $settings['default_locale'] ); ?>">
<head>
<meta charset="<?php echo esc_attr( get_option( 'blog_charset' ) ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GIST</title>
	<?php
	if ( function_exists( 'get_site_icon_url' ) && get_site_icon_url() ) {
		printf( '<link rel="icon" href="%s">' . "\n", esc_url( get_site_icon_url( 32 ) ) );
	}
	if ( $assets ) {
		foreach ( $assets['styles'] as $css ) {
			printf( '<link rel="stylesheet" href="%s">' . "\n", esc_url( $app_url . $css ) );
		}
		foreach ( $assets['preload'] as $js ) {
			printf( '<link rel="modulepreload" href="%s">' . "\n", esc_url( $app_url . $js ) );
		}
	}
	?>
<script>window.GIST_CONFIG = <?php echo wp_json_encode( $config ); ?>;</script>
	<?php do_action( 'gist_head' ); ?>
</head>
<body>
	<?php if ( $assets ) : ?>
<div id="root"></div>
<script type="module" src="<?php echo esc_url( $app_url . $assets['script'] ); ?>"></script>
	<?php else : ?>
<p style="font-family:sans-serif;padding:2em"><?php esc_html_e( 'GIST is installed, but its app files are missing. Reinstall the plugin from the packaged gist.zip.', 'gist' ); ?></p>
	<?php endif; ?>
</body>
</html>
	<?php
}

/* -------------------------------------------------------------------------
 * Admin: Settings → GIST
 * ---------------------------------------------------------------------- */

add_action(
	'admin_init',
	function () {
		register_setting(
			'gist',
			GIST_OPTION,
			array(
				'type'              => 'array',
				'sanitize_callback' => 'gist_sanitize_settings',
				'default'           => array(),
			)
		);
		add_settings_section( 'gist_main', '', '__return_false', 'gist' );

		add_settings_field(
			'slug',
			__( 'Address', 'gist' ),
			function () {
				$s = gist_settings();
				printf(
					'<code>%s</code><input type="text" class="regular-text" style="width:12em" name="%s[slug]" value="%s" pattern="[a-z0-9-]+"><code>/</code>',
					esc_html( home_url( '/' ) ),
					esc_attr( GIST_OPTION ),
					esc_attr( $s['slug'] )
				);
				echo '<p class="description">' . esc_html__( 'Lowercase letters, digits and dashes. Do not reuse the address of an existing page: the app takes over every address below it.', 'gist' ) . '</p>';
			},
			'gist',
			'gist_main'
		);

		add_settings_field(
			'default_locale',
			__( 'Default language', 'gist' ),
			function () {
				$s = gist_settings();
				printf( '<select name="%s[default_locale]">', esc_attr( GIST_OPTION ) );
				foreach ( gist_locales() as $code => $label ) {
					printf( '<option value="%s"%s>%s</option>', esc_attr( $code ), selected( $s['default_locale'], $code, false ), esc_html( $label ) );
				}
				echo '</select><p class="description">' . esc_html__( 'Visitors can switch between Danish and English in the app.', 'gist' ) . '</p>';
			},
			'gist',
			'gist_main'
		);

		add_settings_field(
			'rate_limit_per_hour',
			__( 'AI requests per hour', 'gist' ),
			function () {
				$s = gist_settings();
				printf(
					'<input type="number" min="0" step="1" class="small-text" name="%s[rate_limit_per_hour]" value="%d">',
					esc_attr( GIST_OPTION ),
					(int) $s['rate_limit_per_hour']
				);
				echo '<p class="description">' . esc_html__( 'Generations and remixes, counted per IP address. A whole school usually shares one address, so size this for a full class. 0 = no limit.', 'gist' ) . '</p>';
			},
			'gist',
			'gist_main'
		);

		add_settings_field(
			'thinking',
			__( 'Model thinking', 'gist' ),
			function () {
				$s = gist_settings();
				printf(
					'<label><input type="checkbox" name="%s[thinking]" value="1"%s> %s</label>',
					esc_attr( GIST_OPTION ),
					checked( (bool) $s['thinking'], true, false ),
					esc_html__( 'Let the model think before it answers', 'gist' )
				);
				echo '<p class="description">' . esc_html__( 'Off by default, as on the original back end: each stage writes a fixed piece of JSON, and thinking makes a simulation take several times longer.', 'gist' ) . '</p>';
			},
			'gist',
			'gist_main'
		);
	}
);

function gist_sanitize_settings( $input ) {
	$input = is_array( $input ) ? $input : array();
	$out   = gist_settings();

	$slug = isset( $input['slug'] ) ? sanitize_title( (string) $input['slug'] ) : '';
	$slug = (string) preg_replace( '/[^a-z0-9-]/', '', $slug );
	if ( '' !== $slug && 0 !== strpos( $slug, 'wp-' ) ) {
		$out['slug'] = $slug;
	} elseif ( isset( $input['slug'] ) ) {
		add_settings_error( GIST_OPTION, 'gist_slug', __( 'That address cannot be used; the old one is kept.', 'gist' ) );
	}

	$locale = isset( $input['default_locale'] ) ? (string) $input['default_locale'] : '';
	if ( isset( gist_locales()[ $locale ] ) ) {
		$out['default_locale'] = $locale;
	}
	if ( isset( $input['rate_limit_per_hour'] ) ) {
		$out['rate_limit_per_hour'] = max( 0, (int) $input['rate_limit_per_hour'] );
	}
	$out['thinking'] = ! empty( $input['thinking'] );
	return $out;
}

add_action(
	'admin_menu',
	function () {
		add_options_page( 'GIST', 'GIST', 'manage_options', 'gist', 'gist_render_settings_page' );
	}
);

function gist_render_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$url = gist_app_url();
	?>
	<div class="wrap">
		<h1><?php esc_html_e( 'GIST physics simulations', 'gist' ); ?></h1>
		<p>
			<?php esc_html_e( 'The app is at:', 'gist' ); ?>
			<a href="<?php echo esc_url( $url ); ?>" target="_blank" rel="noopener"><code><?php echo esc_html( $url ); ?></code></a>
		</p>
		<p>
			<?php
			printf(
				/* translators: %s: shortcode */
				esc_html__( 'To link to it from a page, add %s to the page.', 'gist' ),
				'<code>[gist]</code>'
			);
			?>
		</p>
		<p><?php esc_html_e( 'Simulations are saved only in each visitor\'s browser; nothing is saved on this site. The AI routes need no login.', 'gist' ); ?></p>
		<?php if ( ! gist_provider_available() ) : ?>
			<div class="notice notice-warning inline"><p><?php esc_html_e( 'The SkoleGPT proxy plugin is not active, so new simulations cannot be generated. Install and configure it. The built-in simulations and pasted JSON work without it.', 'gist' ); ?></p></div>
		<?php endif; ?>
		<?php if ( ! gist_assets() ) : ?>
			<div class="notice notice-error inline"><p><?php esc_html_e( 'App files are missing from the plugin folder (app/.vite/manifest.json). Reinstall from the packaged gist.zip.', 'gist' ); ?></p></div>
		<?php endif; ?>
		<form action="options.php" method="post">
			<?php
			settings_fields( 'gist' );
			do_settings_sections( 'gist' );
			submit_button();
			?>
		</form>
	</div>
	<?php
}

add_filter(
	'plugin_action_links_' . plugin_basename( __FILE__ ),
	function ( $links ) {
		array_unshift(
			$links,
			sprintf( '<a href="%s">%s</a>', esc_url( admin_url( 'options-general.php?page=gist' ) ), esc_html__( 'Settings', 'gist' ) )
		);
		return $links;
	}
);
