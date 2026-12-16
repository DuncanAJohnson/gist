<?php
/**
 * The simulation pipelines:
 *
 *   generate  skeleton → objects → controls, graphs, outputs
 *   remix     router → only the slices of the parent the edit touches;
 *             a skeleton-level edit answers `fallback` and the app re-runs generate
 *
 * Each stage asks the model for one JSON slice of a SimulationConfig
 * (src/schemas/simulation.ts), parses it leniently (extract_json) and the
 * slices are assembled into one config. Events go to the browser as SSE
 * (progress | plan | fallback | content | done | error), read by
 * runSseStream in src/components/CreateSimulation.tsx.
 *
 * Prompt text is not written here: prompts/gist-prompts.json is exported at
 * build time from wordpress-plugin/prompts/ (gist_instructions.py, the schema
 * and the SVG list) by wordpress-plugin/tools/export_prompts.py. Change
 * prompts THERE. The user messages each stage adds are below.
 *
 * Notes:
 *  - The model is reached only through the SkoleGPT proxy plugin
 *    (skolegpt_proxy_client()); this plugin holds no credentials.
 *  - Stages run one after another (PHP runs one request at a time). The
 *    three detail stages all report `started` first, then `done` each.
 *  - JSON mode uses the proxy's call_json (response_format json_schema with
 *    an any-object schema). If the gateway refuses it, the stage is asked
 *    again without it, and the rest of the run goes without.
 *
 * JSON from the request and from the model is decoded as stdClass objects, not
 * arrays, so empty objects ({}) stay objects when the result is encoded again.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Gist_Pipeline_Error extends RuntimeException {}

class Gist_Pipeline {

	/** Human-readable stage names shown in the progress bar (STAGE_LABELS). */
	const GENERATE_LABELS = array(
		'skeleton' => 'Drafting outline',
		'objects'  => 'Placing objects',
		'controls' => 'Configuring controls',
		'graphs'   => 'Designing graphs',
		'outputs'  => 'Adding readouts',
	);

	/** REMIX_STAGE_LABELS. */
	const REMIX_LABELS = array(
		'router'   => 'Planning edit',
		'objects'  => 'Updating objects',
		'controls' => 'Updating controls',
		'graphs'   => 'Updating graphs',
		'outputs'  => 'Updating outputs',
	);

	/** Each stage's output_budget (max_tokens), as in the Python stage classes. */
	const BUDGETS = array(
		'skeleton' => 2000,
		'objects'  => 3000,
		'controls' => 2500,
		'graphs'   => 2000,
		'outputs'  => 1500,
		'router'   => 600,
	);

	/** sim_pipeline_remix/router.py VALID_FILLS (also the remix run order). */
	const FILLS = array( 'objects', 'controls', 'graphs', 'outputs' );

	/** clean_app_notes limits. */
	const MAX_APP_NOTES      = 12;
	const MAX_APP_NOTE_CHARS = 900;

	/** Thinking allowance added to max_tokens when thinking is on (SKOLEGPT_REASONING_HEADROOM). */
	const REASONING_HEADROOM = 4000;

	/** @var object SkoleGPT_Proxy_Client */
	private $client;
	/** @var callable Receives one event array; returns false when the browser has gone. */
	private $emit;
	/** @var bool */
	private $thinking;
	/** @var array<string,mixed> */
	private $prompts;
	/** @var bool Set once the gateway refuses response_format. */
	private $json_mode_refused = false;

	/**
	 * @param object   $client   From skolegpt_proxy_client().
	 * @param callable $emit     function( array $event ): bool.
	 * @param bool     $thinking Let the model think before it answers (default off).
	 */
	public function __construct( $client, callable $emit, $thinking = false ) {
		$this->client   = $client;
		$this->emit     = $emit;
		$this->thinking = (bool) $thinking;
		$this->prompts  = self::prompts();
		if ( method_exists( $client, 'set_reasoning_effort' ) ) {
			$client->set_reasoning_effort( $this->thinking ? 'low' : 'none' );
		}
	}

	/**
	 * The exported prompt text (see the file header).
	 *
	 * @return array<string,mixed>
	 * @throws Gist_Pipeline_Error When the file is missing.
	 */
	public static function prompts() {
		static $cache = null;
		if ( null === $cache ) {
			$path = GIST_DIR . 'prompts/gist-prompts.json';
			$data = is_readable( $path ) ? json_decode( (string) file_get_contents( $path ), true ) : null; // phpcs:ignore WordPress.WP.AlternativeFunctions
			if ( ! is_array( $data ) || ! isset( $data['shared_preamble'], $data['schema_block'] ) ) {
				throw new Gist_Pipeline_Error( 'The plugin\'s prompt file (prompts/gist-prompts.json) is missing. Reinstall the plugin from the packaged gist.zip.' );
			}
			$cache = $data;
		}
		return $cache;
	}

	/* ---------------------------------------------------------------------
	 * Generate (sim_pipeline/__init__.py run_sim_pipeline_sse)
	 * ------------------------------------------------------------------ */

	/**
	 * Run the generate pipeline, emitting progress, content and done events.
	 * Errors propagate; the caller turns them into an error event.
	 *
	 * @param array $history [{role, content}] from the request.
	 */
	public function generate( array $history ) {
		$artifacts = array();

		foreach ( array( 'skeleton', 'objects' ) as $name ) {
			$this->progress( $name, 'started', self::GENERATE_LABELS[ $name ] );
			$artifacts[ $name ] = $this->run_generate_stage( $name, $history, $artifacts );
			$this->progress( $name, 'done', self::GENERATE_LABELS[ $name ] );
		}

		$details = array( 'controls', 'graphs', 'outputs' );
		foreach ( $details as $name ) {
			$this->progress( $name, 'started', self::GENERATE_LABELS[ $name ] );
		}
		foreach ( $details as $name ) {
			$artifacts[ $name ] = $this->run_generate_stage( $name, $history, $artifacts );
			$this->progress( $name, 'done', self::GENERATE_LABELS[ $name ] );
		}

		$config = self::assemble_simulation_config( $artifacts );
		$this->send(
			array(
				'type'    => 'content',
				'content' => self::encode( $config ),
			)
		);
		$this->send( array( 'type' => 'done' ) );
	}

	private function run_generate_stage( $name, array $history, array $artifacts ) {
		$p        = $this->prompts;
		$skeleton = isset( $artifacts['skeleton'] ) && is_object( $artifacts['skeleton'] ) ? $artifacts['skeleton'] : new stdClass();
		$objects  = self::get( isset( $artifacts['objects'] ) ? $artifacts['objects'] : null, 'objects', array() );

		switch ( $name ) {
			case 'skeleton':
				$system = $this->system_prompt( $p['skeleton_fragment'], $p['manifest_names_block'] );
				$user   = array();
				break;

			case 'objects':
				$env   = self::get( $skeleton, 'environment', new stdClass() );
				$ppu   = self::get( $env, 'pixelsPerUnit', 10 );
				$ppu   = $ppu ? $ppu : 10;
				$ppu   = is_numeric( $ppu ) && (float) $ppu != 0 ? (float) $ppu : 10.0; // phpcs:ignore Universal.Operators.StrictComparisons
				$unit  = self::get( $env, 'unit', 'm' );
				$unit  = is_scalar( $unit ) ? (string) $unit : 'm';
				$w_si  = self::py_g( $p['canvas']['width_px'] / $ppu );
				$h_si  = self::py_g( $p['canvas']['height_px'] / $ppu );
				$system = $this->system_prompt( $p['objects_fill_fragment'], $p['manifest_names_block'] );
				$user   = array(
					'The skeleton stage produced this outline. Use the object IDs, '
					. '`svg`, and (x, y) positions exactly as listed; produce one '
					. "ObjectConfig per entry in `object_skeletons`.\n\n"
					. "The scene's canvas spans 0 to {$w_si} {$unit} "
					. "horizontally and 0 to {$h_si} {$unit} vertically "
					. '(origin at bottom-left, Y up). This was sized for the '
					. "scene's dominant axis already — size each object's `width` "
					. 'and `height` with the DIORAMA rule from the FILL OBJECTS '
					. 'instructions (largest body ≈ 10% of the smaller canvas '
					. "dimension, smallest ≥ 4%; keep the svg's natural aspect "
					. 'ratio), NOT real-world sizes. Emit `width` and `height` in '
					. "the configured unit ({$unit}). Skeleton entries carrying "
					. '`"container": true` or `"ramp": true` have no svg — author '
					. 'their `container` / `ramp` parameters per the FILL OBJECTS '
					. 'instructions instead of width/height/svg (and seat a rider '
					. "on a ramp via its `seatOn` field).\n\n"
					. "```json\n" . self::py_json( $skeleton ) . "\n```",
				);
				break;

			case 'controls':
				$system = $this->system_prompt( $p['controls_fill_fragment'] );
				$user   = array(
					'Produce one ControlConfig per intent below. Use each intent\'s '
					. '`target_id` as the control\'s `targetObj`; pick a `property` '
					. 'consistent with the intent. The objects array is included so you '
					. "can match `defaultValue` to the object's actual initial state.\n\n"
					. "control_intents:\n```json\n" . self::py_json( self::get( $skeleton, 'control_intents', array() ) ) . "\n```\n\n"
					. "objects:\n```json\n" . self::py_json( $objects ) . "\n```",
				);
				break;

			case 'graphs':
				$system = $this->system_prompt( $p['graphs_fill_fragment'] );
				$user   = array(
					'Produce one GraphConfig per intent below. Each intent\'s `tracks` '
					. 'list maps directly to that graph\'s `lines`. Match each line\'s '
					. "color to the corresponding object's color when reasonable.\n\n"
					. "graph_intents:\n```json\n" . self::py_json( self::get( $skeleton, 'graph_intents', array() ) ) . "\n```\n\n"
					. "objects:\n```json\n" . self::py_json( $objects ) . "\n```",
				);
				break;

			case 'outputs':
				$system = $this->system_prompt( $p['outputs_fill_fragment'] );
				$user   = array(
					'Produce one OutputGroupConfig per intent below. Each intent\'s '
					. "`values` list maps directly to that group's `values`.\n\n"
					. "output_intents:\n```json\n" . self::py_json( self::get( $skeleton, 'output_intents', array() ) ) . "\n```",
				);
				break;

			default:
				throw new Gist_Pipeline_Error( 'Unknown stage ' . $name );
		}

		$messages = array_merge(
			array(
				array(
					'role'    => 'system',
					'content' => $system,
				),
			),
			$history,
			array_map(
				function ( $content ) {
					return array(
						'role'    => 'user',
						'content' => $content,
					);
				},
				$user
			)
		);

		$value = $this->call_stage( $name, $messages );
		if ( 'skeleton' === $name && is_object( $value ) ) {
			$this->inject_pixels_per_unit( $value );
		}
		return $value;
	}

	/** skeleton.py _inject_pixels_per_unit: derive environment.pixelsPerUnit from scene_dimension. */
	private function inject_pixels_per_unit( $skeleton ) {
		$canvas = $this->prompts['canvas'];
		if ( ! isset( $skeleton->environment ) || ! is_object( $skeleton->environment ) ) {
			$skeleton->environment = new stdClass();
		}
		$ppu   = null;
		$scene = isset( $skeleton->scene_dimension ) ? $skeleton->scene_dimension : null;
		if ( is_object( $scene ) ) {
			$axis = isset( $scene->axis ) ? $scene->axis : null;
			$size = isset( $scene->size ) && is_numeric( $scene->size ) ? (float) $scene->size : 0.0;
			if ( $size > 0 ) {
				if ( 'width' === $axis ) {
					$ppu = $canvas['width_px'] / $size;
				} elseif ( 'height' === $axis ) {
					$ppu = $canvas['height_px'] / $size;
				}
			}
		}
		if ( null === $ppu || $ppu <= 0 ) {
			$ppu = (float) $canvas['default_pixels_per_unit'];
		}
		$skeleton->environment->pixelsPerUnit = (float) $ppu;
	}

	/** sim_pipeline/assemble.py assemble_simulation_config. */
	public static function assemble_simulation_config( array $artifacts ) {
		$skeleton = isset( $artifacts['skeleton'] ) && is_object( $artifacts['skeleton'] ) ? $artifacts['skeleton'] : new stdClass();
		$pick     = function ( $stage ) use ( $artifacts ) {
			$v = self::get( isset( $artifacts[ $stage ] ) ? $artifacts[ $stage ] : null, $stage, array() );
			return is_array( $v ) ? array_values( $v ) : array();
		};
		$env = self::get( $skeleton, 'environment', new stdClass() );
		return (object) array(
			'title'       => self::get( $skeleton, 'title', 'Untitled simulation' ),
			'description' => self::get( $skeleton, 'description', '' ),
			'environment' => is_object( $env ) ? $env : new stdClass(),
			'objects'     => $pick( 'objects' ),
			'controls'    => $pick( 'controls' ),
			'outputs'     => $pick( 'outputs' ),
			'graphs'      => $pick( 'graphs' ),
		);
	}

	/* ---------------------------------------------------------------------
	 * Remix (sim_pipeline_remix/__init__.py run_remix_pipeline_sse)
	 * ------------------------------------------------------------------ */

	/**
	 * @param array    $history   [{role, content}]; the last user message is the edit.
	 * @param stdClass $parent    The parent SimulationConfig.
	 * @param string[] $app_notes Already cleaned (clean_app_notes).
	 */
	public function remix( array $history, $parent, array $app_notes ) {
		$edit = self::last_user_message( $history );

		// ---- Router.
		$label = self::REMIX_LABELS['router'];
		$this->progress( 'router', 'started', $label );
		$messages = array(
			array(
				'role'    => 'system',
				'content' => trim( $this->prompts['shared_router_preamble'] ) . "\n\n" . trim( $this->prompts['router_fragment'] ),
			),
			array(
				'role'    => 'user',
				'content' => "PARENT SIMULATION (summary):\n" . self::parent_summary_for_router( $parent ) . "\n\n"
					. "USER EDIT REQUEST:\n{$edit}\n\n"
					. 'Return only the JSON object described in your instructions.',
			),
		);
		$verdict = self::normalize_router_result( $this->call_stage( 'router', $messages ) );
		$this->progress( 'router', 'done', $label );

		if ( $verdict['needs_skeleton'] ) {
			$this->send(
				array(
					'type'   => 'fallback',
					'reason' => '' !== $verdict['reason'] ? $verdict['reason'] : 'Router determined skeleton must change; falling back to full generation.',
				)
			);
			$this->send( array( 'type' => 'done' ) );
			return;
		}

		$chosen = $verdict['fills'];
		$this->send(
			array(
				'type'         => 'plan',
				'fills'        => $chosen,
				'total_stages' => 1 + count( $chosen ),
			)
		);

		if ( ! $chosen ) {
			// No-op edit: the parent unchanged (the front end says "no changes needed").
			$this->send(
				array(
					'type'    => 'content',
					'content' => self::encode( $parent ),
				)
			);
			$this->send( array( 'type' => 'done' ) );
			return;
		}

		// ---- The chosen fills.
		foreach ( $chosen as $name ) {
			$this->progress( $name, 'started', self::REMIX_LABELS[ $name ] );
		}
		$artifacts = array();
		foreach ( $chosen as $name ) {
			$artifacts[ $name ] = $this->call_stage( $name, $this->remix_fill_messages( $name, $parent, $edit, $app_notes ) );
			$this->progress( $name, 'done', self::REMIX_LABELS[ $name ] );
		}

		$config = self::assemble_remix_config( $parent, $artifacts, $chosen );
		$this->send(
			array(
				'type'    => 'content',
				'content' => self::encode( $config ),
			)
		);
		$this->send( array( 'type' => 'done' ) );
	}

	/** sim_pipeline_remix/_base.py RemixFillStage.build_messages. */
	private function remix_fill_messages( $key, $parent, $edit, array $app_notes ) {
		$p      = $this->prompts;
		$system = $this->system_prompt(
			trim( $p[ $key . '_fill_fragment' ] ) . "\n\n" . trim( $p[ $key . '_remix_fragment' ] ),
			'objects' === $key ? $p['manifest_names_block'] : ''
		);

		$parts = array(
			"Current `{$key}` slice (the array you are editing):",
			"```json\n" . self::py_json( self::get( $parent, $key, array() ) ) . "\n```",
		);
		// include_objects_context: controls and graphs target objects.
		if ( in_array( $key, array( 'controls', 'graphs' ), true ) ) {
			$parts[] = 'Current `objects` (for reference only — do NOT include them '
				. "in your output, your output is the `{$key}` slice):";
			$parts[] = "```json\n" . self::py_json( self::get( $parent, 'objects', array() ) ) . "\n```";
		}
		// include_app_notes: objects only.
		if ( 'objects' === $key && $app_notes ) {
			$parts[] = self::app_notes_block( $app_notes );
		}
		$parts[] = "User edit request:\n{$edit}";
		$parts[] = "Emit the FULL updated `{$key}` slice (not a "
			. "diff). Preserve every entry the edit doesn't mention verbatim. "
			. "Output shape: { \"{$key}\": [...] }.";

		return array(
			array(
				'role'    => 'system',
				'content' => $system,
			),
			array(
				'role'    => 'user',
				'content' => implode( "\n\n", $parts ),
			),
		);
	}

	/** clean_app_notes: a short list of short strings, from untrusted input. */
	public static function clean_app_notes( $value ) {
		if ( ! is_array( $value ) ) {
			return array();
		}
		$out = array();
		foreach ( $value as $item ) {
			if ( ! is_string( $item ) ) {
				continue;
			}
			$text = trim( (string) preg_replace( '/\s+/u', ' ', $item ) );
			if ( '' === $text ) {
				continue;
			}
			$out[] = mb_substr( $text, 0, self::MAX_APP_NOTE_CHARS, 'UTF-8' );
			if ( count( $out ) >= self::MAX_APP_NOTES ) {
				break;
			}
		}
		return $out;
	}

	private static function app_notes_block( array $notes ) {
		$lines = implode(
			"\n",
			array_map(
				function ( $n ) {
					return '- ' . $n;
				},
				$notes
			)
		);
		return "What the app is showing the user about the CURRENT simulation (facts the "
			. "runtime derived; the JSON alone does not show them):\n"
			. "{$lines}\n"
			. 'If the edit request is about one of these, make the JSON change that note '
			. 'names. Otherwise leave these objects as they are.';
	}

	/** router.py _normalize_router_result. */
	public static function normalize_router_result( $value ) {
		if ( ! is_object( $value ) ) {
			return array(
				'needs_skeleton' => false,
				'fills'          => self::FILLS,
				'reason'         => 'router returned non-dict; running all fills as a safety net',
			);
		}
		$needs = ! empty( $value->needs_skeleton );
		$raw   = isset( $value->fills ) && is_array( $value->fills ) ? $value->fills : array();
		$fills = array();
		foreach ( $raw as $f ) {
			if ( ! is_string( $f ) ) {
				continue;
			}
			$f = strtolower( trim( $f ) );
			if ( in_array( $f, self::FILLS, true ) && ! in_array( $f, $fills, true ) ) {
				$fills[] = $f;
			}
		}
		return array(
			'needs_skeleton' => $needs,
			'fills'          => $needs ? array() : $fills,
			'reason'         => isset( $value->reason ) && is_string( $value->reason ) ? $value->reason : '',
		);
	}

	/** sim_pipeline_remix/assemble.py assemble_remix_config. */
	public static function assemble_remix_config( $parent, array $artifacts, array $chosen ) {
		$out = self::deep_copy( $parent );
		foreach ( self::FILLS as $key ) {
			if ( in_array( $key, $chosen, true ) ) {
				$slice = self::get( isset( $artifacts[ $key ] ) ? $artifacts[ $key ] : null, $key, null );
				if ( null !== $slice ) {
					$out->$key = $slice;
				} elseif ( ! isset( $out->$key ) ) {
					$out->$key = array();
				}
			}
		}
		self::drop_orphaned_references( $out );
		return $out;
	}

	/** Remove controls / graph lines / output values whose targetObj no longer exists. */
	private static function drop_orphaned_references( $config ) {
		$valid = array();
		foreach ( self::as_list( self::get( $config, 'objects', array() ) ) as $obj ) {
			if ( is_object( $obj ) && isset( $obj->id ) && is_scalar( $obj->id ) ) {
				$valid[ (string) $obj->id ] = true;
			}
		}
		$has = function ( $item, $extra = array() ) use ( $valid ) {
			if ( ! is_object( $item ) || ! isset( $item->targetObj ) || ! is_scalar( $item->targetObj ) ) {
				return false;
			}
			$t = (string) $item->targetObj;
			return isset( $valid[ $t ] ) || in_array( $t, $extra, true );
		};

		// A control aimed at "environment" is kept (the air-resistance switch).
		$controls = array();
		foreach ( self::as_list( self::get( $config, 'controls', array() ) ) as $ctrl ) {
			if ( $has( $ctrl, array( 'environment' ) ) ) {
				$controls[] = $ctrl;
			}
		}
		$config->controls = $controls;

		foreach ( array( 'graphs' => 'lines', 'outputs' => 'values' ) as $key => $inner ) {
			$kept = array();
			foreach ( self::as_list( self::get( $config, $key, array() ) ) as $group ) {
				if ( ! is_object( $group ) ) {
					continue;
				}
				$items = array_values( array_filter( self::as_list( self::get( $group, $inner, array() ) ), $has ) );
				if ( $items ) {
					$group->$inner = $items;
					$kept[]        = $group;
				}
			}
			$config->$key = $kept;
		}
	}

	/* ---------------------------------------------------------------------
	 * Router summary (sim_pipeline_remix/_base.py parent_summary_for_router)
	 * ------------------------------------------------------------------ */

	public static function parent_summary_for_router( $parent ) {
		$env   = self::get( $parent, 'environment', new stdClass() );
		$env   = is_object( $env ) ? $env : new stdClass();
		$lines = array( 'title: ' . self::py_str( self::get( $parent, 'title', 'Untitled' ) ) );
		$desc  = self::get( $parent, 'description', '' );
		if ( $desc ) {
			$lines[] = 'description: ' . self::py_str( $desc );
		}
		$env_parts = array();
		if ( property_exists( $env, 'gravity' ) ) {
			$env_parts[] = 'gravity=' . self::py_str( $env->gravity );
		}
		if ( property_exists( $env, 'unit' ) ) {
			$env_parts[] = 'unit=' . self::py_str( $env->unit );
		}
		if ( isset( $env->walls ) ) {
			$env_parts[] = 'walls=' . self::py_str( $env->walls );
		}
		if ( ! empty( $env->physicsEngine ) ) {
			$env_parts[] = 'engine=' . self::py_str( $env->physicsEngine );
		}
		if ( $env_parts ) {
			$lines[] = 'environment: ' . implode( ' ', $env_parts );
		}

		$sections = array(
			'objects'  => 'summarize_object',
			'controls' => 'summarize_control',
			'graphs'   => 'summarize_graph',
			'outputs'  => 'summarize_output_group',
		);
		foreach ( $sections as $key => $fn ) {
			$items   = self::as_list( self::get( $parent, $key, array() ) );
			$lines[] = $key . ' (' . count( $items ) . '):';
			foreach ( $items as $item ) {
				$lines[] = '  - ' . self::$fn( $item );
			}
		}
		return implode( "\n", $lines );
	}

	private static function s( $obj, $key ) {
		return self::py_str( self::get( $obj, $key, '?' ) );
	}

	private static function summarize_object( $obj ) {
		if ( ! is_object( $obj ) ) {
			return self::py_str( $obj );
		}
		$parts = array( 'id=' . self::s( $obj, 'id' ) );
		if ( property_exists( $obj, 'svg' ) ) {
			$parts[] = 'svg=' . self::py_str( $obj->svg );
		}
		if ( property_exists( $obj, 'x' ) || property_exists( $obj, 'y' ) ) {
			$parts[] = '@(' . self::s( $obj, 'x' ) . ',' . self::s( $obj, 'y' ) . ')';
		}
		if ( property_exists( $obj, 'width' ) || property_exists( $obj, 'height' ) ) {
			$parts[] = 'size=' . self::s( $obj, 'width' ) . 'x' . self::s( $obj, 'height' );
		}
		$vel = self::get( $obj, 'velocity', null );
		if ( is_object( $vel ) && ( ! empty( $vel->x ) || ! empty( $vel->y ) ) ) {
			$parts[] = 'v=(' . self::py_str( self::get( $vel, 'x', 0 ) ) . ',' . self::py_str( self::get( $vel, 'y', 0 ) ) . ')';
		}
		$extras = array();
		foreach ( array( 'mass', 'restitution', 'isStatic' ) as $k ) {
			if ( property_exists( $obj, $k ) ) {
				$extras[] = $k . '=' . self::py_str( $obj->$k );
			}
		}
		if ( $extras ) {
			$parts[] = implode( ' ', $extras );
		}
		return implode( ' ', $parts );
	}

	private static function summarize_control( $ctrl ) {
		if ( ! is_object( $ctrl ) ) {
			return self::py_str( $ctrl );
		}
		$label  = self::s( $ctrl, 'label' );
		$target = self::s( $ctrl, 'targetObj' ) . '.' . self::s( $ctrl, 'property' );
		$type   = self::get( $ctrl, 'type', '?' );
		if ( 'slider' === $type ) {
			return "slider \"{$label}\" → {$target} range=[" . self::s( $ctrl, 'min' ) . ',' . self::s( $ctrl, 'max' ) . '] default=' . self::s( $ctrl, 'defaultValue' );
		}
		if ( 'toggle' === $type ) {
			return "toggle \"{$label}\" → {$target} default=" . self::s( $ctrl, 'defaultValue' );
		}
		return self::py_str( $type ) . " \"{$label}\" → {$target}";
	}

	private static function summarize_graph( $graph ) {
		if ( ! is_object( $graph ) ) {
			return self::py_str( $graph );
		}
		$lines = array();
		foreach ( self::as_list( self::get( $graph, 'lines', array() ) ) as $ln ) {
			if ( is_object( $ln ) ) {
				$lines[] = self::s( $ln, 'targetObj' ) . '.' . self::s( $ln, 'property' );
			}
		}
		$y = self::get( $graph, 'yAxisRange', null );
		$y = is_object( $y ) ? $y : new stdClass();
		return '"' . self::s( $graph, 'title' ) . '" plots [' . ( $lines ? implode( ', ', $lines ) : '—' ) . '] '
			. 'yRange=[' . self::s( $y, 'min' ) . ',' . self::s( $y, 'max' ) . ']';
	}

	private static function summarize_output_group( $group ) {
		if ( ! is_object( $group ) ) {
			return self::py_str( $group );
		}
		$values = array();
		foreach ( self::as_list( self::get( $group, 'values', array() ) ) as $v ) {
			if ( is_object( $v ) ) {
				$values[] = self::s( $v, 'targetObj' ) . '.' . self::s( $v, 'property' );
			}
		}
		return '"' . self::s( $group, 'title' ) . '": [' . ( $values ? implode( ', ', $values ) : '—' ) . ']';
	}

	/* ---------------------------------------------------------------------
	 * Calling the model
	 * ------------------------------------------------------------------ */

	/** JsonStage.system_prompt: preamble + fragment + schema (+ svg list). */
	private function system_prompt( $fragment, $extra = '' ) {
		$parts = array( trim( $this->prompts['shared_preamble'] ), trim( $fragment ), $this->prompts['schema_block'] );
		if ( '' !== $extra ) {
			$parts[] = $extra;
		}
		return implode( "\n\n", $parts );
	}

	/**
	 * One stage: call the model and parse its reply as JSON.
	 *
	 * @return mixed The decoded JSON value (stdClass for an object).
	 */
	private function call_stage( $name, array $messages ) {
		// Each stage may take minutes; give each its own time allowance.
		@set_time_limit( 330 ); // phpcs:ignore WordPress.PHP.NoSilencedErrors

		$budget     = self::BUDGETS[ $name ];
		$max_tokens = $this->thinking ? $budget + self::REASONING_HEADROOM : $budget;
		$started    = microtime( true );
		$text       = '';

		if ( ! $this->json_mode_refused && method_exists( $this->client, 'call_json' ) ) {
			try {
				$text = (string) $this->client->call_json( $messages, array( 'type' => 'object' ), 'gist_' . $name, 0.7, $max_tokens );
			} catch ( Exception $e ) {
				if ( connection_aborted() || false === strpos( $e->getMessage(), 'API error 400' ) ) {
					throw $e;
				}
				// The gateway refused response_format: ask again without it, and
				// stop asking for it in this run.
				$this->json_mode_refused = true;
				error_log( 'gist: response_format refused, repeating without it: ' . $e->getMessage() ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions
			}
		}
		if ( $this->json_mode_refused || ! method_exists( $this->client, 'call_json' ) ) {
			$text = (string) $this->client->call( $messages, 0.7, $max_tokens );
		}

		if ( '' === trim( $text ) ) {
			if ( connection_aborted() ) {
				throw new Gist_Pipeline_Error( 'Request cancelled.' );
			}
			throw new Gist_Pipeline_Error( 'SkoleGPT returned no answer text.' );
		}
		$value = self::extract_json( $text );
		if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
			error_log( sprintf( 'gist: stage %s %.1fs, %d chars', $name, microtime( true ) - $started, strlen( $text ) ) ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions
		}
		return $value;
	}

	private function progress( $stage, $status, $label ) {
		$this->send(
			array(
				'type'   => 'progress',
				'stage'  => $stage,
				'status' => $status,
				'label'  => $label,
			)
		);
	}

	private function send( array $event ) {
		if ( false === call_user_func( $this->emit, $event ) ) {
			throw new Gist_Pipeline_Error( 'Request cancelled.' );
		}
	}

	/* ---------------------------------------------------------------------
	 * JSON helpers
	 * ------------------------------------------------------------------ */

	/**
	 * sim_pipeline/_base.py extract_json: the first parseable {...} block in
	 * free-form model output, after stripping ``` fences.
	 *
	 * @throws Gist_Pipeline_Error When nothing parses.
	 */
	public static function extract_json( $text ) {
		$s   = (string) preg_replace( '/```(?:json)?\s*([\s\S]*?)```/i', '$1', $text );
		$len = strlen( $s );
		$i   = 0;
		while ( $i < $len ) {
			if ( '{' !== $s[ $i ] ) {
				++$i;
				continue;
			}
			$depth  = 0;
			$in_str = false;
			$escape = false;
			$end    = -1;
			for ( $j = $i; $j < $len; $j++ ) {
				$ch = $s[ $j ];
				if ( $escape ) {
					$escape = false;
					continue;
				}
				if ( '\\' === $ch ) {
					$escape = true;
					continue;
				}
				if ( '"' === $ch ) {
					$in_str = ! $in_str;
					continue;
				}
				if ( $in_str ) {
					continue;
				}
				if ( '{' === $ch ) {
					++$depth;
				} elseif ( '}' === $ch ) {
					--$depth;
					if ( 0 === $depth ) {
						$end = $j;
						break;
					}
				}
			}
			if ( $end < 0 ) {
				break;
			}
			$value = json_decode( substr( $s, $i, $end - $i + 1 ) );
			if ( JSON_ERROR_NONE === json_last_error() ) {
				return $value;
			}
			$i = $end + 1;
		}
		throw new Gist_Pipeline_Error( 'The model\'s answer held no readable JSON (first 200 characters): ' . mb_substr( $text, 0, 200, 'UTF-8' ) );
	}

	/** dict.get for decoded JSON objects. */
	private static function get( $obj, $key, $default ) {
		return is_object( $obj ) && property_exists( $obj, $key ) ? $obj->$key : $default;
	}

	private static function as_list( $v ) {
		return is_array( $v ) ? array_values( $v ) : array();
	}

	private static function deep_copy( $value ) {
		return json_decode( self::encode( $value ) );
	}

	/** Compact JSON for the browser. */
	public static function encode( $value ) {
		return (string) wp_json_encode( $value, JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION );
	}

	/** Python json.dumps(value, indent=2), as the stages embed JSON in prompts. */
	public static function py_json( $value ) {
		$json = (string) wp_json_encode( $value, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION );
		return (string) preg_replace_callback(
			'/^( +)/m',
			function ( $m ) {
				return str_repeat( ' ', (int) ( strlen( $m[1] ) / 2 ) );
			},
			$json
		);
	}

	/** Python str() of a JSON value, near enough for the router summary. */
	private static function py_str( $v ) {
		if ( is_bool( $v ) ) {
			return $v ? 'True' : 'False';
		}
		if ( null === $v ) {
			return 'None';
		}
		if ( is_float( $v ) ) {
			return (string) wp_json_encode( $v, JSON_PRESERVE_ZERO_FRACTION );
		}
		if ( is_scalar( $v ) ) {
			return (string) $v;
		}
		return self::py_repr( $v );
	}

	/** Python repr() of a list or dict: ['a', 1, True], {'k': None}. */
	private static function py_repr( $v ) {
		if ( is_string( $v ) ) {
			return "'" . str_replace( array( '\\', "'" ), array( '\\\\', "\\'" ), $v ) . "'";
		}
		if ( is_array( $v ) ) {
			return '[' . implode( ', ', array_map( array( __CLASS__, 'py_repr' ), $v ) ) . ']';
		}
		if ( is_object( $v ) ) {
			$items = array();
			foreach ( get_object_vars( $v ) as $k => $item ) {
				$items[] = self::py_repr( (string) $k ) . ': ' . self::py_repr( $item );
			}
			return '{' . implode( ', ', $items ) . '}';
		}
		return self::py_str( $v );
	}

	/** Python f"{x:g}". */
	private static function py_g( $x ) {
		return sprintf( '%g', $x );
	}

	private static function last_user_message( array $history ) {
		for ( $i = count( $history ) - 1; $i >= 0; $i-- ) {
			if ( 'user' === $history[ $i ]['role'] ) {
				return (string) $history[ $i ]['content'];
			}
		}
		return '';
	}
}
