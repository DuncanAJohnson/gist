<?php
/**
 * REST routes, the same contract as the Modal endpoints they replace:
 *
 *   POST /wp-json/gist/v1/generate  { messages: [{role, content}] }
 *   POST /wp-json/gist/v1/remix     { messages, parent_json: {...}, app_notes?: [string] }
 *
 * `provider` and `model` in the body are accepted and ignored: the model is
 * the SkoleGPT proxy plugin's. The answer is text/event-stream of
 * `data: {json}` events (progress | plan | fallback | content | done | error),
 * read by runSseStream in src/components/CreateSimulation.tsx.
 *
 * Access: the wp_rest nonce from the app page (no login), a per-IP hourly
 * limit (Settings → GIST), and size limits. The `gist_allow_request` filter
 * may refuse a request by returning a WP_Error.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const GIST_MAX_BODY_BYTES  = 400000;
const GIST_MAX_MESSAGES    = 8;
const GIST_MAX_CHARS       = 120000; // The remix fallback sends the whole parent JSON as a message.
const GIST_MAX_PARENT_JSON = 250000;

add_action(
	'rest_api_init',
	function () {
		foreach ( array( 'generate', 'remix' ) as $route ) {
			register_rest_route(
				'gist/v1',
				'/' . $route,
				array(
					'methods'             => 'POST',
					'callback'            => function ( WP_REST_Request $request ) use ( $route ) {
						return gist_rest_run( $route, $request );
					},
					'permission_callback' => 'gist_rest_permission',
				)
			);
		}
	}
);

function gist_rest_permission( WP_REST_Request $request ) {
	$nonce = $request->get_header( 'X-WP-Nonce' );
	if ( ! $nonce || ! wp_verify_nonce( $nonce, 'wp_rest' ) ) {
		return new WP_Error( 'gist_bad_nonce', __( 'This page has expired. Reload the page and try again.', 'gist' ), array( 'status' => 403 ) );
	}
	return true;
}

function gist_rate_limit_ok() {
	$limit = (int) gist_settings()['rate_limit_per_hour'];
	if ( $limit <= 0 ) {
		return true;
	}
	$ip  = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : 'unknown';
	$key = 'gist_rl_' . md5( $ip . '|' . gmdate( 'YmdH' ) );
	$n   = (int) get_transient( $key );
	if ( $n >= $limit ) {
		return false;
	}
	set_transient( $key, $n + 1, HOUR_IN_SECONDS );
	return true;
}

/**
 * Validate and normalise the request body.
 *
 * @return array|WP_Error
 */
function gist_rest_request( $route, WP_REST_Request $request ) {
	$bad = function ( $msg, $status = 400 ) {
		return new WP_Error( 'gist_bad_request', $msg, array( 'status' => $status ) );
	};
	$raw = (string) $request->get_body();
	if ( strlen( $raw ) > GIST_MAX_BODY_BYTES ) {
		return $bad( __( 'This simulation is too large to send to the AI.', 'gist' ), 413 );
	}
	// Objects, not arrays: empty JSON objects in parent_json must stay objects.
	$body = json_decode( $raw );
	if ( ! $body instanceof stdClass ) {
		return $bad( 'Expected a JSON object.' );
	}

	if ( ! isset( $body->messages ) || ! is_array( $body->messages ) || ! $body->messages ) {
		return $bad( 'No messages provided' );
	}
	if ( count( $body->messages ) > GIST_MAX_MESSAGES ) {
		return $bad( sprintf( 'At most %d messages.', GIST_MAX_MESSAGES ) );
	}
	$messages = array();
	$chars    = 0;
	foreach ( $body->messages as $i => $m ) {
		if ( ! $m instanceof stdClass || ! isset( $m->role, $m->content ) || ! is_string( $m->content ) ) {
			return $bad( sprintf( 'messages[%d] must be { role, content } with string content.', $i ) );
		}
		if ( ! in_array( $m->role, array( 'user', 'assistant' ), true ) ) {
			return $bad( sprintf( 'messages[%d].role must be "user" or "assistant".', $i ) );
		}
		$chars     += mb_strlen( $m->content, 'UTF-8' );
		$messages[] = array(
			'role'    => $m->role,
			'content' => $m->content,
		);
	}
	if ( $chars > GIST_MAX_CHARS ) {
		return $bad( __( 'The request is too long for the AI.', 'gist' ), 413 );
	}

	$out = array( 'messages' => $messages );
	if ( 'remix' === $route ) {
		if ( ! isset( $body->parent_json ) || ! $body->parent_json instanceof stdClass ) {
			return $bad( 'parent_json (object) is required' );
		}
		if ( strlen( (string) wp_json_encode( $body->parent_json ) ) > GIST_MAX_PARENT_JSON ) {
			return $bad( __( 'This simulation is too large to send to the AI.', 'gist' ), 413 );
		}
		$out['parent_json'] = $body->parent_json;
		$out['app_notes']   = Gist_Pipeline::clean_app_notes( isset( $body->app_notes ) ? $body->app_notes : null );
	}
	return $out;
}

function gist_rest_run( $route, WP_REST_Request $request ) {
	$req = gist_rest_request( $route, $request );
	if ( is_wp_error( $req ) ) {
		return $req;
	}
	$allowed = apply_filters( 'gist_allow_request', true, $route, $req, $request );
	if ( is_wp_error( $allowed ) ) {
		return $allowed;
	}
	if ( ! gist_rate_limit_ok() ) {
		return new WP_Error( 'gist_rate_limited', __( 'Too many simulations from this network right now. Wait a little and try again.', 'gist' ), array( 'status' => 429 ) );
	}
	if ( ! function_exists( 'skolegpt_proxy_client' ) ) {
		return new WP_Error( 'gist_no_llm', __( 'The AI is not set up on this site yet (the SkoleGPT proxy plugin is not active).', 'gist' ), array( 'status' => 503 ) );
	}

	// ---- Switch to a raw SSE stream.
	@set_time_limit( 330 ); // phpcs:ignore WordPress.PHP.NoSilencedErrors
	@ini_set( 'zlib.output_compression', '0' ); // phpcs:ignore
	if ( function_exists( 'apache_setenv' ) ) {
		@apache_setenv( 'no-gzip', '1' ); // phpcs:ignore
	}
	while ( ob_get_level() > 0 ) {
		ob_end_clean();
	}
	status_header( 200 );
	header( 'Content-Type: text/event-stream; charset=utf-8' );
	header( 'Cache-Control: no-cache, no-store' );
	header( 'X-Accel-Buffering: no' );
	header( 'X-Content-Type-Options: nosniff' );

	$send  = function ( $text ) {
		echo $text; // phpcs:ignore WordPress.Security.EscapeOutput -- SSE frames of JSON.
		flush();
		return ! connection_aborted();
	};
	$event = function ( array $e ) use ( $send ) {
		return $send( 'data: ' . wp_json_encode( $e, JSON_UNESCAPED_SLASHES ) . "\n\n" );
	};
	$send( ':' . str_repeat( ' ', 2048 ) . "\n\n" ); // Push headers past buffering proxies.

	$client = skolegpt_proxy_client(
		function () use ( $send ) {
			return $send( ": keepalive\n\n" );
		}
	);

	try {
		$pipeline = new Gist_Pipeline( $client, $event, (bool) gist_settings()['thinking'] );
		if ( 'remix' === $route ) {
			$pipeline->remix( $req['messages'], $req['parent_json'], $req['app_notes'] );
		} else {
			$pipeline->generate( $req['messages'] );
		}
	} catch ( Exception $e ) {
		if ( ! connection_aborted() ) {
			error_log( 'gist ' . $route . ': ' . $e->getMessage() ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions
			$event(
				array(
					'type'  => 'error',
					'error' => $e->getMessage(),
				)
			);
		}
	}
	exit;
}
