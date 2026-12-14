# GIST LLM — Context & Prompting

How the LLM side of GIST is wired today, the latent issues in that wiring, and concrete next steps to improve output quality through better prompts and smarter context construction. Companion to [GIST_Physics_System_Topics.md](GIST_Physics_System_Topics.md) (system-level engineering concerns) and [GIST_Physics_Wishlist.md](GIST_Physics_Wishlist.md) (forward-looking features). This doc focuses on the AI/prompt layer.

**Status, rewritten 2026-12-12.** Search this note; do not read it end to end.
- **Model:** SkoleGPT is Gemma 4 with thinking off, sent under the full model name, JSON mode on (1.6, 3.9, 3.10). Live.
- **Last drive:** VM `2026-12-12-skolegpt` on live: 32 of 32 generations finished, 21 of 32 usable. Its repeated causes and what was done are in 3.11 to 3.13.
- **Shipped from that drive** (commit `6ff381c`, deployed, frontend and remix backend): partial vectors completed (3.11); faint graph lines recoloured (3.12); a slider is the starting setting; the information box on every sim; notes about the sim's derived state sent with every remix (3.13). Bill confirmed the remix notes on #1639: the hoop request now produces `"mode": "free"` inside `container`.
- **Beta notice** (3.14): built 2026-12-12, committed as `70bad86` and live since 2026-12-12 16:00 EST (bundle `index-ChdWeP7k.js`). A Beta tag in the nav bar, one line in the information box, a hint by every prompt field, and `/docs/facing#beta`. The Danish is a model's draft, not checked by a Danish speaker.
- **Open:** the gravity on/off button and the seating on/off button are not decided. The information box and the teacher sections are first-draft wording. The sentence that tells the model to match a graph line to its object stays (Bill). "10 feet" in a metre sim became `y: 10`: seen once, not acted on.
- **Standing stance:** a derived fact the JSON does not show goes to the model as per-request state (`app_notes`), not as a new sentence in `gist_instructions.py`.

---

## 1. What we have today

### 1.1 Architecture overview

Two pipelines, both running on Modal as serverless FastAPI handlers:

- **`sim_pipeline/`** — full generation from a natural-language prompt. Five stages: `skeleton` → `objects_fill` → `controls_fill` → `graphs_fill` → `outputs_fill` → `assemble`.
- **`sim_pipeline_remix/`** — slice-targeted edits to an existing sim. A `router` stage classifies which slices the edit touches; only those slices regenerate. Falls back to the full pipeline when `needs_skeleton: true`.

Streaming is SSE: the frontend ([CreateSimulation.tsx](src/components/CreateSimulation.tsx)) gets per-stage progress events, then the final assembled JSON.

### 1.2 The prompt is built per-stage, not monolithic

Each stage's system prompt is `shared_preamble + <stage>_fragment + schema_slice + renderables_manifest`. Source: [`modal_functions/gist_instructions.py`](modal_functions/gist_instructions.py).

- **`shared_preamble`** — common framing (canvas, coords, "output JSON only").
- **Stage fragments** — focused instructions for that stage's slice, with an exact JSON shape spec and rules.
- **Schema slice** — the relevant portion of `simulation_schema.json` (generated from Zod via [`scripts/generate-schema.ts`](scripts/generate-schema.ts)).
- **Renderables manifest** — `public/renderables/manifest.json` (drives both sprite and collider).

### 1.3 Schema is the source of truth

[`src/schemas/simulation.ts`](src/schemas/simulation.ts) defines the Zod schemas; `.describe()` strings on each field are the LLM-facing prose. The build step `npm run generate:schema` produces `modal_functions/simulation_schema.json`, which the Modal image bundles. **One source of truth**, two surfaces (TypeScript types for the runtime, JSON schema for the LLM).

The top-level `SimulationConfigSchema.describe(...)` carries a multi-section block covering coordinate system, canvas, objects, guidelines, and **two hardcoded few-shot examples** (`exampleTossBall`, `exampleTwoBoxes`).

### 1.4 The skeleton stage is doing real reasoning

[`gist_instructions.py:24-80`](modal_functions/gist_instructions.py#L24-L80). The skeleton stage is more than scaffolding:

- Picks the **dominant axis** and **scene size** in real units. The pipeline then derives `pixelsPerUnit` automatically — the LLM never sees pixels.
- Names every entity (`object_skeletons`, `control_intents`, `graph_intents`, `output_intents`) so downstream stages can reference IDs without inventing them.
- Forces the LLM to commit to a physics concept *before* writing any field values.

This is a smart decomposition. It cuts the LLM's per-call cognitive load and makes downstream stages near-mechanical.

### 1.5 The remix router is conservative-by-design

[`gist_instructions.py:215-249`](modal_functions/gist_instructions.py#L215-L249). The router is told: "include any slice you are at all unsure about." Better to over-regenerate than to miss a cross-slice dependency (e.g., a control's `defaultValue` referencing an object's velocity).

### 1.6 Models supported

Per [`generate_simulation.py`](modal_functions/generate_simulation.py): OpenAI (gpt-5-mini default) and Skole GPT (the frontend's `skolegpt-v3`; the gateway model is set by `SKOLEGPT_MODEL`, below). Provider auto-detected from model name when not explicit. No vendor lock-in — the prompt format is text + JSON-mode-or-equivalent.

**SkoleGPT is Gemma 4 since 2026-12 (found 2026-12-11), and it THINKS.** FCL moved `skolegpt-v3` from Gemma 3 12B to `google/gemma-4-26B-A4B-it` behind a new URL and key. The request format, the model name and the SSE stream are unchanged. What changed:
- The model reasons before answering. Reasoning arrives as `delta.reasoning`, not `delta.content`, and counts against `max_tokens`. On a real stage it used the whole budget, so every stage returned an empty string and failed as `extract_json: no parseable JSON ... ''`.
- **Fix (`62c7475`, `pipeline/llm.py` `stream_gemma`):** `max_tokens` is sent as the stage's `output_budget` plus `SKOLEGPT_REASONING_HEADROOM` tokens (Modal env var, default 4000, a guess). An answer with no content now raises an error naming the finish reason and the amount of reasoning, and each call logs `skolegpt.stream: content_chars / reasoning_chars / finish_reason`. Tune the headroom from that log line.
- ~~`chat_template_kwargs: {"enable_thinking": false}` is ignored by the gateway (curl, 2026-12-11). Open question for FCL: how to turn thinking off or cap it per request.~~ **Superseded the same day, below:** the field was dropped, not refused, and thinking can be switched.
- ~~A trivial request costs about 50 tokens of reasoning; real stages have not been measured yet.~~ Measured: about 200 tokens on a trivial request, and 3,000 to 15,000 characters per real stage (3.9).

**Thinking is OFF for the MVP (Bill, 2026-12-11).** What made that possible, all measured against the gateway on 2026-12-11:
- **The gateway is DBC's, at `llm.dbc.dk/v1/chat/completions`.** Its accepted request fields are in the public spec, `https://llm.dbc.dk/openapi.json`: `model`, `messages`, `temperature`, `top_p`, `max_tokens`, `stream`, `tools`, `tool_choice`, `response_format`, `enable_thinking`, `extra_body`. **Any other field is dropped without an error.** That is why the `chat_template_kwargs` test looked like a refusal, and why `presence_penalty` and `frequency_penalty` never reached the model. Check the spec before testing a new field.
- **Thinking is switched by a top-level `enable_thinking`, and only under the model name `google/gemma-4-26B-A4B-it`.** Under the alias `skolegpt-v3` the same model answers, but `enable_thinking: false` is accepted and has no effect, and `true` is refused ("does not support reasoning"). FCL's CodeRobots uses the full model name; GIST now does too, so the two hand-off projects share one pattern. Not known: whether the alias adds anything the full name lacks (a system prompt, filtering, a separate quota). A question for FCL.

| Model name sent | `enable_thinking` | Reasoning tokens | Time to answer |
|---|---|---|---|
| `skolegpt-v3` | absent | 202 | 2.4 s |
| `skolegpt-v3` | `false` | 264 | 2.7 s |
| `skolegpt-v3` | `true` | HTTP 400 | n/a |
| `google/gemma-4-26B-A4B-it` | absent | 206 | 1.6 s |
| `google/gemma-4-26B-A4B-it` | `false` | 0 | 0.17 s |
| `google/gemma-4-26B-A4B-it` | `true` | 181 | 1.4 s |

- **`response_format: {"type": "json_object"}` is accepted** and returns a bare object with no code fence. Strict `json_schema` is also offered and was not tried: GIST's schema is large and generated from Zod. A post-MVP option, with the remix router's small fixed shape as the first candidate.
- **The change (`pipeline/llm.py` `stream_gemma`, plus a `json_mode` flag carried from `Stage` to the call).** Three Modal env vars, all optional:
  - `SKOLEGPT_MODEL`, default `google/gemma-4-26B-A4B-it`. The frontend still sends `model: "skolegpt-v3"`; that value only selects the provider and is not what the gateway receives.
  - `SKOLEGPT_ENABLE_THINKING`, default off. Always sent as the top-level `enable_thinking`.
  - `SKOLEGPT_REASONING_HEADROOM`, default 4000. Added to `max_tokens` **only when thinking is on**. 4000 is too small for the outputs stage (3.9); raise it before turning thinking on.
  - Every `JsonStage` asks for `json_object`. If the gateway answers HTTP 400 the call repeats once without it. That retry has never run, because the gateway has not refused. `extract_json` is still the parser. The two helpers in `pipeline/extras.py` do not use it (the doc router returns an array).
  - Temperature stays 0.7. One B5 run at 1.0 showed no difference with thinking off or on.
- **This takes effect only after `modal deploy`** of the generate and remix apps (invariant #11: the deploy ships the working tree). **Deployed by Bill on 2026-12-11**, after the toggle fix (3.10). **Confirmed the same day from the Modal logs:** both apps were deployed at 18:09 EST from a clean `b427842` (generate v20, remix v19), and a real SkoleGPT call on each after that logs `model=google/gemma-4-26B-A4B-it thinking=False json_mode=True` with `reasoning_chars=0`. The last remix before the deploy took 41 s with 9,558 and 16,238 characters of reasoning; a small remix after it took 9 s end to end.
- **The prompt was tuned on Gemma 3.** See 3.9 for the first Gemma 4 specimen and the first batch.

---

## 2. What works well (don't break this)

- **Stage decomposition** — each stage's prompt is small, focused, and reasons about one schema slice. This is the single most important architectural choice.
- **Skeleton-first scene scaling** — `scene_dimension` (axis + size in real units) is much more reliable than asking the LLM to pick `pixelsPerUnit` directly.
- **Slice-targeted remixes** — fast, cheap, preserves user intent on parts of the sim they didn't ask to change.
- **Single source of truth** — Zod-to-JSON-Schema means the LLM and the runtime can never drift on field names/types.
- **Streaming UX** — SSE per-stage progress is real-feeling feedback while a multi-call pipeline runs.
- **Conservative routing** — the "include if unsure" rule probably saves more bugs than it costs in extra calls.

---

## 3. Known issues in current prompts

### 3.1 🟢 Y-velocity sign convention — FIXED (2026-05-11)
Resolved: `Vector2DSchema.y` now reads "Positive = upward, negative = downward (physics convention: Y-up, origin at bottom-left). Applies to position, velocity, and acceleration uniformly." Also rewrote the `x` description to drop the confusing "depends on pixelsPerUnit scale" parenthetical. Coordinate frames documented end-to-end: physics layer is Y-up everywhere; the Y-flip lives only inside the renderer (e.g., [VectorArrow.ts:52](src/components/simulation_components/renderables/visuals/VectorArrow.ts#L52)).

### 3.2 🟢 `frictionStatic` was advertised but unwired — REMOVED (2026-05-11)
Resolved: the field was removed from `BodyDef`, the schema, the `ObjectRenderer` pipeline, and the prompt. Saved configs that still carry `frictionStatic` continue to load — Zod silently strips unknown keys at parse time. The principled `μs ≠ μk` story will return as an opt-in `frictionDemo` mode in the [applied-forces refactor](Notes_on_Applied_Forces_Refactor.md).

### 3.3 🟢 `frictionAir` was calibrated to Matter, but Rapier is the default — REMOVED (2026-06-17)
Schema description used to say "0.01–0.05 = light damping, 0.1 = high drag" — those numbers were right for Matter's `v *= 1 − f` per-step decay, **wrong** for Planck/Rapier's `linearDamping` (`v / (1 + d·dt)`). Same number, different physics, so with Rapier as the default engine LLM-generated `frictionAir` values were effectively no-ops. Resolved by the [air-resistance refactor](Notes_on_Air_Resistance_Refactor.md) Phase 3, which **removed `frictionAir` end-to-end** in favor of the mass-dependent quadratic drag model (`environment.airResistance` + per-object `dragCoefficient` / `referenceArea`). Saved configs that still carry the field continue to load — Zod silently strips unknown keys.

### 3.4 🟡 Examples are static and global
Both example sims (`tossBall`, `twoBoxes`) are inlined into every generation, regardless of what the user asked for. For "build a pendulum" or "two-body collision," neither example is particularly relevant — they eat prompt budget without informing the output.
- **Fix:** retrieval-augmented examples (see §5.1).

### 3.5 🟢 Manifest is bundled in full every call — **CORRECTED 2026-08-14: it is names-only, and the real cost is the SCHEMA**
~~[`generate_simulation.py:31-34`](modal_functions/generate_simulation.py#L31-L34) bundles the full renderables manifest into every stage's prompt.~~ **Not true today** (and possibly not since `manifest_names_block()` landed): [`sim_pipeline/_context.py:66`](modal_functions/sim_pipeline/_context.py#L66) sends approved sprite **names + display names only**, explicitly "no vertices/colliders … keeps tokens low" — 244 sprites, **~1.7k tokens**. The full `manifest.json` is ~83k tokens, so quoting this issue as written overstates the cost ~50×.

**Measured per-call static context (2026-08-14):**

| block | ~tokens | sent |
|---|---|---|
| full JSON schema (`schema_block`) | **13,400** | every stage |
| sprite names (`manifest_names_block`) | 1,700 | ~~every stage~~ → **3 sprite-picking stages only** (stale; corrected 2026-08-29 below) |
| stage prose | ~1–2k | per stage |

**So the schema is the budget, not the manifest** — which is §3.7 ("schema description prose IS the prompt") stated in tokens. At 5–6 stages, one generation pays the schema ~70–80k tokens; the `appliedForce` `.describe()` alone is ~335 tokens on every one of them. This is the number that should discipline any proposal to add explanatory prose to a describe string, and it is the quantitative case for §5.4 (smaller schema for downstream stages) over per-stage manifest tailoring.

**Re-measured 2026-08-29** (prompted by the two-deploy manifest question — see `Local_Sim_Workflow.md` §6). Two things moved since 2026-08-14:

| block | ~tokens | sent to | per generation |
|---|---|---|---|
| `schema_block` | **14,018** | every stage (~6) | **~84,100** |
| `manifest_names_block` | 1,800 | **skeleton + objects_fill only** (remix: objects_remix) | ~3,600 |

- **The manifest half of §5.2 has SHIPPED.** `manifest_names_block()` is now pulled in via `extra_blocks` by [`skeleton.py:34`](modal_functions/sim_pipeline/skeleton.py#L34), [`objects_fill.py:31`](modal_functions/sim_pipeline/objects_fill.py#L31) and [`objects_remix.py:23`](modal_functions/sim_pipeline_remix/objects_remix.py#L23) — controls, graphs, outputs and assemble no longer receive it. The 2026-08-14 table's "every stage" is stale for that row.
- **The ratio is now measured, not estimated: the manifest is 4.1% of the combined static context; the schema is 96%.** Both grew (244 → 246 sprites; 13.4k → 14.0k schema tokens), so the gap widens as the schema does.
- **Consequence for new-stage proposals:** a dedicated "read the renderables" retrieval stage would attack the 4% *and* add an LLM round-trip. Not worth it at 246 sprites. If the library ever makes it worth it, the cheap form is a **non-LLM prefilter** (keyword/embedding match on the user prompt → pass ~20 candidates), which costs no extra call. Revisit around ~1,000 sprites, where the names block alone would rival one schema block.

- **Fix:** per-stage context tailoring (§5.2) still applies — the stages that don't reference SVGs don't need the names block either — but it is now a ~1.7k win, not a ~83k one. **§5.4 is the higher-value target.**
- **The general lesson:** a known-issues entry citing file:line is a claim about code and goes stale silently. Re-measure before quoting.

### 3.6 🟡 No engine-specific guidance in the prompt
The schema lists three engines but says nothing about which fields/ranges work well under each. Engine-specific quirks (e.g. per-fixture vs per-body restitution, and whatever comes with the upcoming joints/sensors features) can make the same config behave differently across engines with no warning in the prompt.
- **Fix:** add an engine-conditional section to the preamble, or have the skeleton stage pick the engine based on the physics concept (springs → Rapier; pulleys → Planck; default → Rapier).

### 3.7 📋 Schema description prose is the prompt
Already noted in [GIST_Physics_System_Topics.md](GIST_Physics_System_Topics.md). Every field's `.describe()` matters as much as its type. A description that's "correct for humans" can produce bad LLM behavior. Worth a periodic review pass — and worth treating as part of the same review surface as any new feature's documentation.

### 3.8 🔴 Remix does not inherit the scene it is editing — the 2026-12-04 bench specimens

**First exercise of the deployed `bench` vocabulary through GIST's own pipeline**
(R6's BN-C gate, run by Bill after `modal deploy` of generate + remix). Both
specimens are REMIXES of the v3 tilt-until-slip incline; both were expanded
through `expandObjects` to get these numbers, so they are measured, not read.

Source scene: `pixelsPerUnit` 32 → **25 × 18.75 m**. Ramp `board` occupies
x[3.11, 16.89].

**Remix A — "add a bench above the ramp with a block on it and an applied force
slider."**

| | |
|---|---|
| ✅ | `bench` emitted correctly: `{y, from, to}`, `friction: 0`, no width/height/svg, `x`/`y` as 0 placeholders |
| ✅ | `seatOn: "table"` on the new block; mass parity with the ramp block (2 kg both) |
| ✅ | `appliedForce: {magnitude: 0, angle: 0}` — polar form, correctly paired |
| ✅ | **Added the output the lesson needs unprompted**: `force-net.x` on the ramp block, plus a graph of it. The teacher said "calculate"; the model made it checkable |
| 🔴 | **The bench is authored in a scene that does not exist.** `from: 18, to: 62` in a **25 m** scene — 84% of the slab is off-canvas. The new block sits at x = 30, **entirely off-screen** |
| 🔴 | **The applied-force slider was never added** — one of three clauses dropped (the known multi-instruction remix failure, 2026-09-03 register) |
| 🟡 | `title`/`description` still describe only the tilt-until-slip lesson — the sim no longer matches its own description |

**Remix B — "put the box on the bench and give it an applied force slider."**

| | |
|---|---|
| 🔴 | **The slider went on the WRONG body** — `bench_block` (from remix A), not the `bench_box` just added. "It" was mis-resolved |
| 🔴 | `bench_box` instead got a HARDCODED `appliedForce.magnitude: 10` with no control: a 2 kg body under a permanent 10 N push the teacher cannot touch |
| 🔴 | **Unrequested mutation of an object it was not asked to edit**: the bench moved from `{y: 6, from: 18, to: 62}` to `{y: 7.5971, from: -0.5108, to: 43.4892}`. Note the span is preserved to the millimetre (44.0000 both times) — it re-centred the slab and invented four decimals of precision while doing it |
| 🔴 | The slider that DID appear drives the off-screen block, so a student moving it sees nothing |
| 🟡 | `bench_box` friction 0.1 against a µ 0 bench → contact runs at 0.1, which pollutes the very comparison the lesson is built on |
| 🟡 | Force graph range `[-10, 10]` N; with the mass slider at 10 kg and the angle at 45° the ramp block's `force-net.x` reaches ~46 N — **fourth instance** of "every control correct alone, wrong against the others" |

**The one-line diagnosis: remix edits the JSON, not the SCENE.** Every geometric
defect above is the same fault — new objects are placed in a coordinate space the
model invented rather than the one `environment.pixelsPerUnit` already fixed.
The generate pipeline gets `scene_dimension` from its skeleton stage; the remix
stages get the slice they are editing and the user's words, and nothing tells
them how big the world is. §6.1's skeleton-gate check *"object positions are
inside the implied canvas"* exists precisely for this and has no remix analogue.

**Corroboration for the held friction question:** the carried-over slider is
labelled "Surface friction coefficient (µ)" and targets the BLOCK. The model
conflated the two sides of the contact in the label itself — which is exactly
the vary-the-rider / vary-the-surface ambiguity recorded in
`Notes_on_Ramps_and_Tracks_Refactor.md` → Open questions (2026-12-04).

**One defect from this run WAS fixed, because it was ours, not the prompt's:**
both specimens tripped `ramp-derived-wins` — a seam diagnostic that fired on
`y: 0`, the placeholder the schema itself tells authors to write. It was the
only entry on the bus for either sim. Backported the bench pass's existing
zero-exemption to the ramp pass; both specimens now expand with an empty bus.
See `Notes_on_Ramps_and_Tracks_Refactor.md` Findings 2026-12-04 (later). Worth
noting for this doc's purposes: **the schema-conformant output is what exposed
it.** Our hand-authored exhibits omitted the required field and stayed silent;
the LLM wrote it because the schema says it is required.

**Bill's call (2026-12-04): note the rest, do not fix it.** No prompt edits from these
specimens; the dev-testing workflow stays on BYO-LLM, where the spec is one
hand-written file we can read in full. See §6.7 for the direction these feed.

### 3.9 📋 First Gemma 4 specimen — sim #1567, one sample, no prompt change (2026-12-11)

The first SkoleGPT run after the move to Gemma 4 (1.6). Bill remixed a block-on-incline sim with "change it to a skier". Two things, both the model's judgement:

1. **The router escalated a sprite swap to a full regenerate.** Console: `Remix fell back to full generate: Changing the simulation subject from a block to a skier constitutes replacing the entire physics scenario.` A block → skier edit is one object's `svg` and size. 1.5's "include any slice you are at all unsure about" invites over-inclusion; whether Gemma 4 reads it more aggressively than Gemma 3 did is not known from one run. The cost is the one 3.8 describes, at its extreme: the teacher's scene is discarded.
2. **The regenerated scene's scale and positions disagree.** An 8 × 6 m scene with the incline spanning x 12.2–25.4 m and the skier authored at x = 8. `seatRiders` clamped the skier to the ramp edge (`seat-off-span`) and `checkOffCanvas` reported both objects entirely off the right edge, so the seam checks worked and the user-visible off-canvas notice fired. Possibly an instance of "example numbers propagate" (the prompt's worked ramp is at `"x": 12`); not confirmed, the sim's JSON was not read.

**Not acted on, by the standing rule** (no prompt edits for singletons, 4.9). What would make it a pattern: a small batch through SkoleGPT, five or six benchmark prompts and three or four remixes, before the FCL beta. If the router escalation repeats, fix that first, in the router's instructions rather than the main prompt.

#### The batch, 2026-12-11: thinking off against thinking on

Run from the working tree in a throwaway Modal app (nothing deployed), with the 1.6 change in place, temperature 0.7, one run per cell. Generations: B1, B2, B5, B6, B11, B18, prompts verbatim. Remixes, each on a local fixture so both settings got the same parent: `rampSlide` + "change it to a skier", `appliedForce1D` + "make the block 10 kg", `tossBall` + "add a readout of the ball's speed", `twoBoxes` + "make the left box twice as heavy and add a graph of its speed over time". **Read from the JSON only; nothing was driven in a browser.**

| | Thinking off | Thinking on |
|---|---|---|
| Generations completed | 6 of 6 | 4 of 6 |
| Time per generation | 12 to 23 s | 60 to 153 s |
| Remixes completed | 4 of 4 | 4 of 4 |
| Time per remix | 3 to 7 s | 9 to 33 s |
| Router escalated to a full regenerate | 0 of 4 | 0 of 4 |
| Stages returning parseable JSON | 31 of 31 | 29 of 31 |

- **Both thinking-on failures were the outputs stage** (B1, B18): about 13,500 characters of reasoning, `finish_reason=length` at 5500 tokens (1500 budget + 4000 headroom), truncated JSON, and the whole sim lost after about two minutes.
- **The #1567 escalation did not repeat.** The skier remix here is an analogue (the original parent is in Supabase), so this does not prove the original would now pass. With thinking off the router chose `objects` only and the fill swapped the sprite and size and **kept the object's id**, so every control and graph survived. With thinking on it chose three slices and renamed the object to `skier`, which orphaned the initial-speed slider and the graph; assembly dropped both.
- **Every sprite name resolved** and every control, readout and graph targeted an existing object, in both settings.
- **Where thinking off was worse, one sample each.** None is acted on (4.9):
  - B5: the "switch to turn friction off" became a toggle on `friction` (3 of 3 thinking-off B5 runs that day). See 3.10. Thinking on gave a 0 to 1 slider instead (3 of 3).
  - B11: the speed slider is labelled km/h but writes `velocity.magnitude`, so "80" is 80 m/s. Thinking on labelled it m/s.
  - B2: readouts and a graph on `momentum.x` and `kinetic_energy`, which are not property paths. Thinking on left momentum and energy out without saying so. Neither is right; the capability does not exist.
  - B1: the cannon is drawn with the `cannonball` sprite and the ball is not placed at it. No thinking-on B1 to compare.
- **A floor that is not needed.** Five of the eight thinking-off generations seen that day (the batch plus the two B5 test runs), and two of the six completed thinking-on ones, add a flat `bench` at `y: 0` under objects already seated on `"ground"`. Effect not checked.
- Two remix results fail `validate.ts` in both settings because their parent fixtures already do (`rampSlide`, `appliedForce1D`).

**Decision (Bill, 2026-12-11): thinking off is the MVP setting.** It finished every run and is about five to eight times faster on a generation. No stage showed a need for thinking; the one stage thinking broke was outputs. Thinking stays available by env var for later comparison, after the headroom is raised.

### 3.10 ✅ A toggle on a numeric property wrote 1 or 0 — found 2026-12-11, fixed at runtime the same day

**The defect.** A toggle's value reached the body as the number 1 or 0. On `isStatic`, the only example the schema and prompt give, that is a correct switch. On `friction` it meant µ = 1.0 when on, not the authored value, re-applied at every Play. In the B5 specimens the crate was authored at µ 0.4 and 0.5 and ran at 1.0: a 50 kg crate then needs about 490 N to move, and one sim's push slider stops at 300 N. A teacher asking for "a switch to turn friction off" is a natural request, and the small model answers it literally (3 of 3 thinking-off B5 runs).

**The rule (Bill, 2026-12-11).** A toggle on a non-boolean property switches between 0 and the value the property would otherwise have. That value is:
1. the current value of a slider on the same object and property, if the sim has one, including a value the user has dragged it to;
2. otherwise the value authored on the object. If the object does not author the property, the value the body gets by default (friction 0, restitution 0.8, mass 1).

A toggle on a boolean property keeps writing 1 or 0. Boolean is decided from the property, not from the toggle's `defaultValue`; today that is `isStatic` only.

**Where it lives.** [`src/lib/controlWrites.ts`](src/lib/controlWrites.ts), `resolveControlWrites`: a pure function that returns one value per (object, property) from all the controls together. Play, Reset, the re-application after a rebuild and a live control change in [`JsonSimulation.tsx`](src/components/JsonSimulation.tsx) all call it. Three older defects closed with it:
- A slider and a toggle on one property were settled by the order the LLM wrote them in. Order no longer matters.
- Reset and the rebuild pass applied sliders only. An "off" toggle now still means 0 after Reset and after a ramp or bench slider rebuilds the scene.
- A slider and a toggle on one property shared a React key. The key now includes the control type.

Dragging a slider while its toggle is off stores the slider value and leaves the body at 0. The slider stays enabled.

**Checked.**
- [`scripts/controls/toggle_check.ts`](scripts/controls/toggle_check.ts), 32 of 32: toggle alone, both array orders, slider dragged while off, `isStatic` unchanged, and a `velocity.x` toggle in a cm sim scaled once.
- Fixture [`frictionToggle.json`](src/simulations/frictionToggle.json) at `/simulation/friction-toggle` (a skier on a 20° slope with µ 0 on the slope; the first local fixture with a toggle). Driven in a production build through Bill's sequence, with one Reset and two slope-slider rebuilds. Speed at 1 s matched g(sin θ − µ cos θ) to two decimals in every row but one: after a rebuild made with the toggle off, switching it on at µ 0.5 on 30° gave 0.72 m/s against 0.66 analytic, where two slider-only runs after a rebuild gave 0.67 and 0.68. Cause not found.
- The B5 specimen from the batch (crate 50 kg, µ 0.4, push slider to 300 N): with the toggle on the crate holds at 150 N and reaches 2.11 m/s after 1 s at 300 N (2.08 analytic).

**Live since 2026-12-11.** Committed as `b427842` and deployed by Bill the same day. Checked: the live bundle is `index-CPPP3K7j.js`, the same name a local build of `b427842` produces, and it contains the `/simulation/friction-toggle` route. Not yet driven on live; the VM drive of thinking-off sims is the place for it.

**Open.**
- **Schema and prompt wording: DECIDED, leave it (Bill, 2026-12-11).** [`simulation.ts`](src/schemas/simulation.ts) keeps "Toggle control for boolean properties" with `isStatic` as the only example, and the prompt says nothing more. For the MVP the LLM, and so the teacher, is told toggles are for booleans only. The runtime rule above is a safety net for when the model writes a numeric toggle anyway, not an advertised capability (three-places rule: deliberately not landed in schema or prompt). Revisit after the MVP.
- **"Friction off" is not frictionless when the surface has friction.** Contacts take the larger µ of the pair. In the B5 specimen the spare `bench` floor at `y: 0` carries µ 0.4, so with the toggle off the crate reached 3.54 m/s where a frictionless floor gives 6.00. The toggle did its job on the crate; the floor still grips. This is the "floor that is not needed" one-off from 3.9 having a visible effect, and it belongs with the friction-representation question, not here.
- **Not changed:** `controlValues` is keyed by label, so a slider and a toggle with the same label share one stored value. Toggles on `ramp.*` / `bench.*` and on read-only `force-*` paths behave as before. A `.magnitude` toggle falls out of the rule (off gives 0, direction kept); an `.angle` toggle off means angle 0.
- The default table in `controlWrites.ts` mirrors the destructuring defaults in `ObjectRenderer`. Keep the two in step.
- A readout of `friction` does not refresh until the next Play, so between runs it shows the previous run's value.

### 3.11 ✅ A vector with a missing component froze the body — found by VM drive `2026-12-12-skolegpt`, fixed at runtime 2026-12-11

**The defect.** The model sometimes writes `"velocity": {"x": 10}` with no `y`. Nothing parses the config at runtime, so the seam computed `undefined * scale`, the engine got NaN, and the body never moved. Nothing was reported. Both first-pass "two carts crash into each other" sims were unusable for this reason (#1603, #1605: four partial vectors, all `velocity: {x: …}`). A polar vector with one half missing (`{magnitude: 5}`) failed the same way, because it is not recognised as polar and falls into the cartesian branch.

**The rule (Bill, 2026-12-11).** A missing part of a vector counts as 0, for `velocity`, `acceleration` and `appliedForce` alike:
- a missing `x` or `y` reads as 0;
- with no `x` or `y` at all, a missing `angle` reads as 0 (along +x) and a missing `magnitude` reads as 0 (the direction is kept);
- if the two forms are mixed and neither is whole, cartesian wins;
- a whole vector is passed through untouched.

**Where it lives.** `completeVector` in [`src/lib/unitConversion.ts`](src/lib/unitConversion.ts). It is applied as a first pass in `expandObjects` ([`src/lib/objectExpansion.ts`](src/lib/objectExpansion.ts)), so facing, seat seeding and the chapter-split check all see a whole vector, and again inside `vectorToSI` as the guarantee. The first pass reports `partial-vector:<id>.<field>` on the diagnostics bus, which reaches the live console. The config is not rewritten, so Tweak JSON shows what the model wrote.

**One behaviour change, accepted by Bill.** A ramp rider authored with `velocity: {x: 0}` is now a whole zero vector, so it gets the down-slope direction seeding like any rider at rest. Before, it counted as having a direction.

**Not advertised.** Schema and prompt still ask for both parts. This is a safety net, like the numeric toggle (3.10).

**Checked.** [`scripts/controls/safety_net_check.ts`](scripts/controls/safety_net_check.ts), 50 of 50 (shared with 3.12). Driven in a production build with `?nosave=1`: in #1603 the carts collide near 1.8 s, 10 and −5 m/s become −1.15 and 6.15 m/s, momentum 25 kg·m/s before and after; #1605 moves likewise. Both carts tip after impact, which is the known head-on `dynamics_cart` behaviour on the engine guide. **Not committed or deployed as of this entry.**

### 3.12 ✅ Graph lines drawn in white — same drive, fixed at draw time 2026-12-11

**The defect.** 8 of 32 generations had a graph line coloured `#ffffff`, invisible on the white card: every "drop a ball" and "throw a ball" sim. One more had `#cccccc`. It also broke remix R8: the teacher asked for a height graph, the router answered "no changes needed" because the graph existed, and the teacher could not see it.

**The cause is our prompt.** [`gist_instructions.py`](modal_functions/gist_instructions.py) and [`sim_pipeline/graphs_fill.py`](modal_functions/sim_pipeline/graphs_fill.py) tell the model to match each line's colour to its object, and the ball sprite is white.

**The fix.** [`src/lib/graphLineColor.ts`](src/lib/graphLineColor.ts), `visibleLineColors`, used by [`LineGraph.tsx`](src/components/simulation_components/graphs/variants/LineGraph.tsx) for the stroke (the legend and tooltip take their colour from the same stroke). A colour whose contrast against white is under **2.0** (Bill, 2026-12-11) is drawn in the entry of a fixed dark palette that is furthest from the other lines in the graph. Display only: the config keeps what was written. Hex, `rgb()`/`rgba()` and a table of named colours are read; anything else is left alone.

Over every line colour in the drive's 39 specimens, the rule changes `#ffffff` (1.00, 13 lines), `#cccccc` (1.61, 1 line) and the tan `#d2b48c` (1.97, 2 lines), and keeps the other twelve colours, including the orange `#f5a623` (2.03) and the house pink `#ff6bff` (2.39).

**The prompt sentence stays (Bill, 2026-12-11).** Solving line colour in code is the chosen route; the "match the object's colour" sentence is not edited. If it is ever revisited, the candidate wording is "give each line a distinct dark colour, never white or a pale colour".

**Checked.** The same script as 3.11. Driven in a production build: `02-P1en-a`'s white line and its legend entry are drawn in `#2563eb`; `15-B19-a`'s `#cccccc` line is drawn in `#7c3aed` beside the kept `#444444`. **Not committed or deployed as of this entry.**

### 3.13 ✅ Three repair proposals from the same drive — assessed 2026-12-11; built, extended and deployed 2026-12-12; two buttons not decided

Bill's proposals for letting a teacher repair a common fault on the spot: a seating box with an on/off button, a gravity indicator with an on/off button, and drawing objects at their slider values before Play. The assessment, with what the code does today and a recommended order, is in [`Notes_on_SkoleGPT_Drive_Proposals.md`](Notes_on_SkoleGPT_Drive_Proposals.md).

**Built 2026-12-11 on Bill's instruction (not committed or deployed as of this entry):**

- **The slider is the starting setting from first load.** A first-load control pass in [`JsonSimulation.tsx`](src/components/JsonSimulation.tsx) waits for every object's body, applies the control values as Play, Reset and the post-rebuild pass already did, and recaptures the initial snapshot. First load had been the only moment the picture disagreed with the run (VM finding O1). Driven on `02-P1en-a` (ball seated on the ground, `position.y` slider at 25): before Play the ball is drawn and read out at 25.00 m; at 1 s it reads −9.80 m/s and 20.10 m (free fall gives 20.10); Reset returns it to 25.00 m; a second run repeats the first.
- **A slider that disagrees with its object is reported.** `checkSliderOverrides` in [`objectExpansion.ts`](src/lib/objectExpansion.ts), bus key `slider-overrides:<id>.<property>`. Only when the object writes the property, and not for `position.*` on a seated object. Over the 19 local fixtures and the drive's 38 readable specimens it fires once, on remix R7 (ramp written at 45°, slider at 30°), which is the case it was written for. The Tweak JSON panel also now carries one sentence: a slider on a property overrides the value written on the object.
- **Gravity indicator.** Drawn on the canvas in the upper right of the play area ([`CornerLabel.ts`](src/components/simulation_components/renderables/visuals/CornerLabel.ts), `synthesizeGravityLabelRenderable`), under the sprites so objects move over it: "9.8 m/s²", or "off (0 m/s²)" in the sim's unit, in neutral styling. Read only. It first sat under the scale readout; Bill moved it on 2026-12-12 so a teacher or student sees it.
- **The off-canvas check follows the position slider** (2026-12-12, from Bill's test of #1632). An object written at `y: 50` under a height slider was drawn in view at the slider's value and still raised the out-of-view notice. `atControlPositions` in [`offCanvas.ts`](src/lib/offCanvas.ts) now places each object where `resolveControlWrites` starts it. The notice and edge markers use the live slider values; the bus report uses the sliders' defaults.
- **A grounded container reports an ignored `y`** (2026-12-12, from Bill's #1635: a hoop written at `y: 20` sat on the floor). `container-y-ignored:<id>` in [`containerExpansion.ts`](src/lib/containerExpansion.ts), worded for a teacher and pointing at `/docs/facing#containers`, a new teacher section on that page (first-draft wording). Not reported for `y: 0` or for the seated centre. Bill decided the same day to show it on the canvas: `ContainerSeatedNotice.tsx`, an amber strip stacked under the off-canvas notice, from the same predicate and sentence as the bus report (`findIgnoredContainerY`). It is the second message to reach a user; the rest of the bus stays DEV-only.
- **One information box on every sim** (2026-12-12, Bill; first draft). [`SimInfoBox.tsx`](src/components/simulation_components/SimInfoBox.tsx) replaces the two amber strips with one closable amber box at the top of the canvas: gravity, who is seated on what ([`simInfo.ts`](src/lib/simInfo.ts); a seated object with a height slider is flagged, the drive's cause 3), the off-canvas notice and the container notice. Its icon is ⓘ, or ⚠ when a notice is present. Closing leaves a small button; a new notice reopens it. The canvas gravity readout stays and shows when the box is closed. Teacher sections `#containers` and `#seating` on `/docs/facing` are linked from it. This is Proposal A's seating information in list form, without the on/off button.
  - **Moved and reworded 2026-12-13 (punch list M9; VM findings O1, O3, O5).** The box is now in the page flow above the whole simulation area and never overlays the canvas. It collapses to one line (icon, "About this simulation", "Beta", the notice count) instead of closing; it still starts open and reopens on a new notice. The container and seated-object remix notes no longer say "set y to the height of its centre": they say `y` is the centre and give `h + half the height`, with the number when the height is known (`centreArithmetic` in [`simInfo.ts`](src/lib/simInfo.ts); `findSeating` takes the expanded objects for a container's height). Run by Bill on live the same day, on `cup-catch` (#1663 to #1667): "raise the cup to 3meters." gave `mode: "free"` and `y: 3.39` (3 plus the half-height), so the arithmetic was followed (O5), but the cup fell because nothing asked for `isStatic`. "make sure the cup stays put." on its own (#1664) added `isStatic: true` and also set `mode` back to `"grounded"`. "Lift the cup to 3 meters and make sure it stays put." (#1665) gave `free` plus `isStatic`. Bill's decision: do not chase this in prompt language before the MVP; teach the wording to teachers instead, in a new `#remix` section of `/docs/facing` (extends 4.8 from framing clauses to Remix requests). Once a container is `free` no note is sent about it, so the model had no state telling it that the cup would fall; a note for a free, non-static container is the structural option, not built.
  - **The model's air-resistance switch works (2026-12-13, punch list M8; built, waiting for Bill's drive).** For B19 the model writes a toggle with `targetObj: "environment"`, `property: "airResistance.enabled"` (2 of 2). Nothing handled it, and every remix deleted it. Now [`airSwitch.ts`](src/lib/airSwitch.ts) recognises exactly that toggle: it sets the same air mode as the Debug Mode menu, it is the starting setting when present, and the menu moves it. `resolveControlWrites` skips it. Not advertised in the schema or the prompt, like the numeric toggle. Backend: `_drop_orphaned_references` in `sim_pipeline_remix/assemble.py` keeps a control aimed at `environment` (graph lines and outputs unchanged); needs a Modal remix deploy. Driven on a local production build from #1652's JSON with the objects hand-placed bottoms at 3 m: switch off, ball 0.80 s and feather 0.78 s; switch on, 0.88 s and 5.1 s; flipped back off on the same page, 0.78 s (the cache key holds). Not driven: the remix itself, the backend change, #1653 (its 0.01 kg feather needs about 12 s with air, over the default 10 s run).
  - **M8 teacher path written (2026-12-13; waiting for Bill to read it).** `/docs/facing#falling`, "A worked example: falling with and without air": the first pass (#1652), what the amber box says, one remix ("Start the bowling ball and the feather with their bottoms 3 meters above the floor.", Bill's #1668), then the switch and the graph. Four headings meant to be reused by the next worked example. The library sim `bowlingBallAndFeather.json` got a high-school description and an "Air resistance" switch (the environment toggle, default on, so its run is unchanged). Driven on a local production build: air on, ball 0.63 s and feather 1.33 s at a terminal 1.63 m/s; air off, 0.63 s and 0.65 s. Seating finding of the same day, recorded in `BYO_LLM_Prompt.md` (v4 run log) and here: SkoleGPT seats dropped objects whether or not air is involved (VM drives: 11 of 13 drops and throws), and in a single pass with the BYO prompt too (6 of 6 runs, `modal_functions/byo_single_prompt.py`, sims #1677 to #1685); ChatGPT with the same paragraph did not (#1673). So the cause is the model's reading of the floor-seating wording (stated three times, in capitals, with no exception for objects that start in the air), not the staging. PROPOSED, not written, parked by Bill until after M8: one sentence of exception in the prompt and schema, or a runtime rule that trusts a `y` well above the floor over `seatOn: "ground"`.
  - **A remix note can only change `objects` (2026-12-14; VM findings O17, O18).** `app_notes` are shown to the objects remix stage alone (`include_app_notes` in `sim_pipeline_remix/_base.py`), and that stage writes only the `objects` slice. So a note cannot make the model change a control. Tried: the seated-object note was reworded to tell the model to set a `position.y` slider's `defaultValue` to the new `y`; Bill's remix of #1692 set `y: 6.5` and left the slider at 5, as the VM's #1693 had. The sentence is back to the fact. Bill's decision: teach it in `/docs/facing#remix` ("If the object has a height slider, use the slider"); the structural fix, a rule in `assemble.py` that copies the new `y` into the slider, is in `parking_lot.md`. Same day: `#falling` steps 4 and 5 re-measured on #1687's JSON (0.01 kg feather: 11.15 s with air; 1 kg: 1.33 s), step 5 now asks for mass and drag coefficient sliders by Remix (that sentence not run on a model), and a slider on an object's `dragCoefficient` works for the first time ([`dragCoefficient.ts`](src/lib/dragCoefficient.ts); the model writes one unasked, #1702; not advertised in schema or prompt). Numbers and what was not driven: `../Handoff_Note_from_gist_2026-12-14_slider_note_and_falling_text.md`.
- **The remix LLM is given the same facts** (2026-12-12, Bill). Specimen: on #1639, "I want the hoop to be at 10 feet and stay there" produced #1640 with `y: 10` and `isStatic: true` and the container still grounded, so the hoop stayed on the floor. The prompt already describes `mode`; what the model lacked was the STATE, which the JSON does not show. So the frontend now sends `app_notes` with a remix request ([`buildRemixNotes`](src/lib/simInfo.ts): gravity, each seated object or grounded container with the JSON change that unseats it, each object out of view), and the OBJECTS remix stage puts them in the user message just before the edit request (`app_notes_block` in `sim_pipeline_remix/_base.py`; capped at 12 notes of 900 characters; the container note spells out the object's own `container` field rewritten with `"mode":"free"`, so the model copies the placement instead of inferring it). No sentence was added to `gist_instructions.py`. The field is optional both ways: an old backend ignores it, an old frontend omits it. **Committed as `6ff381c` and deployed by Bill on 2026-12-12 (frontend and remix backend). He repeated the hoop request on #1639 and it worked.** That is one request, by hand; no batch was run. #1639's hoop also carried `"mode": "free"` on the object instead of inside `container`, where it does nothing. That is now reported: `container-mode-misplaced:<id>` on the bus, a ⚠ line in the information box, and a remix note telling the model to remove it. Seen and not acted on: "10 feet" in a metre sim became `y: 10`.

**Not driven:** dragging an object that has a position slider, and an in-place Tweak JSON edit, after the first-load pass. Both are expected to work from the code (a drag already moves the slider; an in-place edit already arms the post-rebuild pass).

**Not built, not decided:** the gravity button, the seating chip, and the remix-side handling of R7.
### 3.14 ✅ The beta notice — built, committed (`70bad86`) and live 2026-12-12 (working contract item Z)

**Deploy state.** Live. Fetched 2026-12-12 at 16:00 EST: `gist-bill-dev.vercel.app` serves `index-ChdWeP7k.js`, the same name as a local build of `a98bfa0`, and it holds `beta-tag`, `sim-info-beta-link`, `create-beta-hint` and both languages' box line, with the Modal and Supabase hosts inlined. A first deploy did not reach production: at 15:58 the site still served the `6ff381c` build, and Bill redeployed. Not driven on live.

The drive's faults that are not prevented (3.13) are covered by an honest notice. Brief: `../Handoff_Prompt_for_gist_2026-12-12_beta_notice.md`. Bill's decisions on 2026-12-12: four places; the box line on every simulation; the name is "GIST"; the information box keeps its closed state only until reload, as before.

| Place | File | `data-testid` |
|---|---|---|
| "Beta" tag after the app title, on every page, cannot be closed | `src/components/Navigation.tsx` | `beta-tag` |
| First line of the information box, a fact (ⓘ), with a link | `SimInfoBox.tsx` | `sim-info-beta`, `sim-info-beta-link` |
| Under the prompt field: Home box, nav-bar modal, Remix popup | `src/components/CreateSimulation.tsx` (both layouts) | `create-beta-hint` |
| "GIST is in beta: what to expect", first section of the teacher page | `src/pages/docs/Facing.tsx` | `#beta` |

**Rules for the wording.** The strings are `beta.*` in `src/locales/en.ts` and `da.ts`. They name kinds of error (wrong scene, approximate shapes, approximate motion), never a specific bug, so a fix does not make the notice false. The subject is GIST, not SkoleGPT. The box line is a fact: it must not join `noticeKey` or turn the box's icon to ⚠.

**Why the code shows the line on every sim.** A saved row's `user_prompt` is empty for a pasted or hand-tweaked sim, including a hand-tweak of an AI sim, so the page cannot tell AI-made from hand-made reliably.

**Also in this change.** `da.ts` is typed `Record<TranslationKey, string>` (it was `typeof en`, which with `as const` required each Danish string to equal the English one): 74 type errors to 0. The teacher page now scrolls to its hash on every navigation, because the tag can be clicked while the page is open. The "What neither engine does well yet" heading has the id `#neither`.

**Known gaps, accepted.** The rest of the information box is hardcoded English, so a Danish user sees one Danish line in an English box. `/docs/facing` is English only, so the Danish link lands on an English page. The Danish strings are a model's draft.

**Driven** on a production build (`vite preview`), in English and Danish: the tag on Home, Library, a sim, `/docs` and `/docs/facing`; nav-bar height unchanged at 1440, 1280 and 1024 px; the box line first with ⓘ on a sim with no notice, and present with ⚠ on `off-canvas-demo`; the hint in all three prompt surfaces (the Remix popup on saved sim #1639, nothing generated); the box link opening `#beta` in a new tab; the tag scrolling to `#beta` from a sim page and again after scrolling away. **Not driven:** the box reopening for a new notice after being closed (that code is unchanged), any generation or remix, and phone widths.

---

## 4. Improvements: prompt content

### 4.1 ⭐⭐⭐ Fix the three explicit bugs above (3.1, 3.2, 3.3)
Highest leverage; cheapest fixes; pure prompt-content edits. None require pipeline or runtime changes (except 3.2's schema-field removal, which is part of an existing refactor).

### 4.2 ⭐⭐⭐ Annotate the schema with units, signs, and "typical realistic ranges"
Some descriptions already do this well ("Default: 0.8", "Typical range: -30 to 30 m/s"). Apply systematically:
- Every numeric field: unit + typical range + sign convention.
- Every vector field: explicit basis (Y-up, X-right) + typical magnitude.
- Every enum: which value is the *recommended default* for the most common case.

The LLM does much better with concrete numeric anchors than with abstract field semantics. The cost is a few characters per field.

### 4.3 ⭐⭐⭐ Add a "physics realism" guardrail section to the preamble
A short list of sanity checks the LLM should run before emitting a config:

```
Before finalizing, verify:
- Mass is positive and matches the object preset (a soccer ball is ~0.45 kg, not 100 kg).
- Velocities are realistic for the scene (a thrown ball: ~10–30 m/s; a falling object: 0 initial, terminal ~50 m/s).
- Restitution is in [0, 1]. Use 1.0 only for "perfectly elastic" demos.
- Initial position keeps the object inside the canvas given its size.
- If gravity is on, "static" objects should be the floor/walls, not the moving body.
```

A handful of these catches a lot of LLM-generated weirdness. Costs ~10 lines of prompt.

### 4.4 ⭐⭐ Pull "anti-examples" from the feedback loop
[FeedbackModal.tsx](src/components/simulation_components/FeedbackModal.tsx) suggests user feedback is collected. If "this sim was wrong" reports are stored anywhere, the bad sims become candidates for **negative few-shot examples** — "don't generate sims like this." Even one or two hand-curated anti-examples in the preamble would help.

### 4.5 ⭐⭐ Engine-conditional guidance
A small block in the preamble:

```
Engine notes:
- "rapier" (default): SI-native; restitution and friction are per-fixture; for drag, enable environment.airResistance and set per-object dragCoefficient / referenceArea.
- "planck": same Box2D model as rapier; supports pulley/mouse joints when those land.
- "matter": legacy; new sims should not select this unless the user explicitly asks for it.
```

Tells the LLM what to expect under each engine without a separate prompt.

### 4.6 ⭐⭐ Concept-tagged guidance
Many user prompts cluster into a few concept categories: projectile, collision, free-fall, ramp, pendulum, energy. The skeleton stage already identifies the physics concept first; the rest of the pipeline could take a concept tag and adjust its behavior:

- "projectile" → realistic gravity, no walls (or just bottom), velocity in [10, 30] range.
- "collision" → walls on both sides, two objects, restitution explicit.
- "free-fall" → tall canvas, single object, walls only on bottom.
- "pendulum" → revolute joint (when it lands), specific anchor + bob structure.

Could be a per-concept fragment appended to the preamble after the skeleton stage tags the concept.

### 4.7 ⭐ Inline definitions for jargon
The output side has labels like "Vertical velocity" — fine. But the LLM occasionally introduces words like "momentum" or "kinetic energy" without being asked, in fields where they don't belong (e.g., a slider labeled "Kinetic energy" that's actually wired to `velocity.y`). Tell the LLM: "if you label a control as Kinetic Energy, the property *must* be a kineticEnergy computed (when those land), not a raw velocity component."

### 4.8 STANCE — teaching the USER prompt language is a legitimate move at the small-model tier *(Bill, 2026-08-09)*

Recorded because it cuts across every "should the model infer this?" argument, and because it has a first concrete instance.

**The instance.** `BENCHMARK_SIMS.md` B18 (1D kinematics) carries the framing clause *"Show this from the top down with no gravity, so the carts just glide."* Left to itself, "two carts on flat ground" invites a side view with gravity, a floor, contact and friction — an entire contact problem standing between the learner and the 1D kinematics the sim is about. Top-down with `gravity: 0` removes all of it by construction.

**The stance.** Ideally the model infers that framing from "1D kinematics", and **that remains the goal** — this is not a retreat from it. But GIST targets **low-cost and localized providers**, and SkoleGPT is a wired second backend running **Gemma 3 12B** ([pipeline/llm.py:3](modal_functions/pipeline/llm.py#L3)), not a frontier model. At that tier, spending a few user-facing words to state the frame is cheaper and far more reliable than engineering the system prompt until inference is dependable across every provider. **Teaching a teacher to say "top down, no gravity" is a product move, not a workaround** — and it is honest, since the teacher learns something transferable about how to ask.

**Where the line sits.** This applies to **framing** (view, what physics is in play, what to hold constant) — things a teacher can reasonably learn to say. It is NOT a licence to push schema mechanics onto users: nobody should have to type `referenceArea` or `showVectors`. If a clause starts naming schema fields, it has crossed from prompt education into authoring, and the fix belongs in `gist_instructions.py` instead.

**Consequences.**
- **Eval integrity:** a prompt carrying a framing clause tests authorability *given a well-framed request*. It cannot also measure unaided inference. If we want that measured, it is a **separate B-ID with the clause removed** — never a reword of the existing one (Protocol #2).
- **Provider spread:** the same prompt may need different amounts of framing per provider. Worth knowing whether we are tuning to the weakest backend by default — related to open question 4 below.
- **Candidate follow-on:** if framing clauses recur across benchmarks, that is evidence for surfacing framing hints in the *authoring UI* (a "top-down / side-on" affordance) rather than relying on every teacher to know the phrase.

---

### 4.9 📋 PROPOSED prompt edits — held, not authored (register T6 / T13, filed 2026-08-26)

**Stance (Bill, 2026-08-26): no prompt edits for singleton cases.** Each of
these was seen ONCE in the 2026-08-14 drive. A clause that fixes one observed
sim is a prohibition that "can only forbid what we thought to name" (the
argument on `/docs/design-philosophy`), and it costs tokens on every stage of
every generation. They are recorded here so the observation is not lost;
they become prompt prose only if the pattern recurs, and each has a
STRUCTURAL fix that would make the prose unnecessary.

| # | observed (once) | proposed clause, if it recurs | structural fix that retires it |
|---|---|---|---|
| **T6** | #1432 plotted a horizontal `appliedForce.x` line on a graph *titled* "vertical motion"; the scene had only a bottom wall, so the parachute blew off-screen. | FILL GRAPHS: "a graph's title must describe the axis/quantity its lines plot — do not put an `.x` line on a graph named for vertical motion." FILL OBJECTS/env: "a body pushed sideways needs side walls or a bounded scene." | **Derived labels** — `GIST_Physics_Wishlist.md` §1, "Derived titles & labels from property paths." If the title is computed from `property`, it cannot disagree with the lines. The off-screen half stays a scene-bounds concern (wishlist / scene-fit guidance in FILL OBJECTS). |
| **T13** | #1425 authored a `force-friction` arrow in a gravity-0 scene; with no normal force it draws permanently zero. Honest but noise. | FILL OBJECTS (`showVectors`): "only add `force-friction` / `force-normal` where a contact carries load — never in a gravity-0 scene without a pressing force." | A **zero-arrow suppression rule** in the renderer (sub-floor stub already exists for small arrows — a kind that is identically zero for the WHOLE run could be hidden or tagged on the diagnostics bus, config-truth style: "friction arrow on a body with g = 0 and no seatOn"). |

### 4.10 ⭐⭐⭐ 📋 Idealization-by-omission — PROPOSED, ratified as a CLASS (Bill, 2026-08-31), held pending authoring

**The convention the prompt never teaches:** an introductory textbook problem
declares its physics **by omission** — what it doesn't mention doesn't exist.
No "rough surface" / µ / "coefficient" → frictionless. No "air resistance" →
vacuum. "Constant velocity" → equilibrium. The sim's job for a stated numeric
problem (given F/m/a/t, asked for v) is to **reproduce the textbook answer**,
and today's prompts not only omit that rule — they actively prime AGAINST it
(the breakaway/µ-slider guidance in FILL OBJECTS celebrates friction with no
counterweight). Bill 2026-08-31: this is a **blanket rule, not a singleton** —
it "covers us for all physics topics for introductory physics," and it is "a
classic potential trap for intermediate and advanced physics" (where problems
deliberately UN-idealize; the rule must therefore stay an *inference from the
prompt's register*, not a hard-coded default).

**The two observed failures (2026-08-31), and why one is only half an
LLM-judgment problem:**

| prompt | expected | got | diagnosis |
|---|---|---|---|
| "Tom pulls a 45 kg wagon with 200 N at 15° from rest — how much faster after 2 s?" (Δv ≈ 8.59 m/s) | frictionless: a = 200·cos15°/45 ≈ 4.29 m/s² | wagon with µ > 0 | Skeleton routes "wagon" → `container: true`; an omitted container friction defaults to **0.7 grounded** ([src/lib/openContainer.ts:191](src/lib/openContainer.ts#L191), documented in FILL OBJECTS). µ = 0.7 → breakaway ≈ 309 N > 200·cos15° ≈ 193 N — the wagon shouldn't even MOVE. So the fix must demand `friction: 0` **explicitly authored**; omission loses to the runtime default. |
| "Driving at 12 m/s, accelerate at 3.2 m/s² for 60 m — final velocity?" (v_f ≈ 23.0 m/s) | pure 1D kinematics | cart sim with gravity on (and likely container-default friction / possibly no bottom wall) | Gravity per se is harmless on level frictionless ground (normal cancels); the wrongness is friction and/or falling. But **gravity: 0 IS the clean idealization for stipulated-acceleration kinematics** — `acceleration` is additive (invariant #9), so g = 0 + no walls + `acceleration.x` is the problem itself, with no contact artifacts. |

**Gravity on/off is a per-chapter judgment, which is why this can't be a
blanket environment default:** the wagon problem NEEDS gravity ON (the
200·sin15° ≈ 52 N vertical component must be eaten by the normal force; g = 0
would lift the wagon diagonally), while the car problem wants gravity OFF.
Same class, opposite settings — the judgment belongs where judgment already
happens.

**Proposed mechanism (when authored):**
1. **SKELETON fragment** (~10 lines of stage prose): after "Identify the
   physics concept first," an idealization rule — detect the textbook-problem
   register; friction/air exist only if named; gravity 0 for
   stipulated-acceleration kinematics on a level path (the B18 top-down frame,
   inferred instead of taught), gravity 9.8 wherever weight/normal/incline/
   angled force is doing work. The skeleton EMITS its call as an explicit
   scaffold field (e.g. `"idealizations": {"friction": false, "air": false}`)
   — scaffold fields are prompt-only, like `scene_dimension`: **no schema
   change, no three-places dance**.
2. **FILL OBJECTS fragment** (one line): when the skeleton says frictionless,
   author `friction: 0` **explicitly on every body, containers included** —
   an explicit 0 is the only thing that beats the 0.7 container default.

**Cost & placement:** ~200 tokens of per-stage prose — the cheap real estate
(§3.5: stage prose is ~1–2k/stage; the schema block is the 96%). Deliberately
NOT `.describe()` prose: this is per-prompt judgment, not field semantics.

**Audience judgment (the five-audience model):** touches the **LLM** (stage
fragments only) and the **dev team** (this entry). Unaffected: the **contract**
(scaffold fields never enter `simulation.ts`), the **teacher**, the
**student**. When it ships, the teacher-facing corollary ("GIST reads textbook
problems as idealized") may earn an `/about` line — noted, not owed.

**Relations:** the missing sibling of §4.6 (concept-tagged guidance) and the
inference-side answer to B18's framing-clause note ("ultimately we want the
LLM to infer that framing on its own — that remains the goal"). The eval bench
is **B20/B21 in `BENCHMARK_SIMS.md`** (PROPOSED) — Bill's two prompts
verbatim, with the textbook answers as pass criteria. Held per the §4.9
stance's spirit: the CLASS is ratified, the prose is not yet authored — author
it as a deliberate edit, test via `modal serve` against B20/B21, and remember
`modal deploy` ships the working tree (CLAUDE.md invariant #11).

## 5. Improvements: prompt construction

### 5.1 ⭐⭐⭐ Retrieval-augmented examples
Replace the two static few-shot examples with a small library (10–20 reference sims) and retrieve the 2–3 most relevant per request. Naive cosine similarity over the user's prompt + a per-sim concept tag works well for this scale.
- **Implementation:** add a `simulations/library/` directory of well-formed reference sims, each with a `concept: ['projectile' | 'collision' | ...]` tag and a one-line description. Skeleton stage picks the closest 2–3 based on the user prompt + identified concept and inlines them.
- **Why it's a big deal:** the LLM is much better at "make one of these but for X" than at "make X from scratch." Concrete examples beat abstract guidance every time.

### 5.2 ⭐⭐⭐ Per-stage context tailoring — 🟢 manifest half SHIPPED, 🔴 schema half open
**Status corrected 2026-08-29.** The manifest half of this item is DONE: only the sprite-picking stages receive the names block (`extra_blocks` in `skeleton.py` / `objects_fill.py` / `objects_remix.py`). The schema half is untouched — every stage still gets the full `simulation_schema.json`, which is where 96% of the static budget lives. The original analysis below is preserved; read "every stage gets the full manifest" as historical.

Stage by stage:
- **Skeleton:** needs full manifest (picks SVGs), needs schema for the top-level + scene_dimension.
- **Objects fill:** needs full manifest + ObjectConfigSchema only.
- **Controls fill:** needs the produced objects + ControlConfigSchema. **Doesn't need the manifest at all.**
- **Graphs fill / outputs fill:** same — produced objects + their slice's schema. No manifest.

Trimming non-load-bearing context from each stage saves prompt budget and reduces the noise the LLM has to attend over. Probably a 30–50% reduction for the fill stages.

### 5.3 ⭐⭐⭐ Aggressive prompt caching
The static portions of the prompt — preamble, schema, manifest — are constant across calls. With OpenAI's automatic prefix caching, structuring the prompt as `[CACHEABLE STATIC PREFIX][PER-REQUEST USER MESSAGE]` should yield free cache hits. Verify with token-billing telemetry that this is actually happening; if it's not, restructure the prompt order.
- **Same applies to the per-stage cache:** if every "objects_fill" call shares the same preamble + schema + fragment, that prefix is cacheable across users.
- **For Skole GPT** (the secondary provider), caching support varies — worth checking what's available.

### 5.4 ⭐⭐ Smaller schema for downstream stages
The full `simulation_schema.json` includes types for every config (controls, graphs, outputs, environment) — but the controls-fill stage only needs the `ControlConfigSchema` definition. Generate a per-stage schema slice (Zod → JSON-Schema for just the relevant subtree) and ship only that to each stage.

**Measured 2026-08-29 — the cheapest slice to cut first.** The schema's *top-level description string* is 7,366 chars, and **64% of it (4,707 chars) is the two worked EXAMPLES** ("Vertical Ball Toss", "Two Boxes Collision"). Those are full `SimulationConfig` documents — objects, controls, outputs and graphs — and they ship on **every** stage, including controls/graphs/outputs fill, which are each authoring only one slice and already receive the produced objects. Stripping or stage-selecting just the examples is a smaller change than a full Zod→JSON-Schema subtree slicer and recovers a meaningful share of the ~84k. Note §3.4 already flags these examples as "static and global" for a *quality* reason; this is the same target with a budget argument.

### 5.5 ⭐⭐ Validation feedback loop
When the LLM emits invalid JSON or a schema-incompat config, the current path is (presumably) "raise a Python exception → SSE error event → user starts over." Better:
- **Catch validation errors in the pipeline.**
- **Feed the error back to the same stage with a "your previous output had this error: …" turn.**
- **Cap retries at 2** to avoid runaway costs.

Most schema-validation errors are obvious to the LLM ("you wrote `velocity` instead of `velocity.y`"); a single retry with the error message hits a much higher success rate than a fresh call.

### 5.6 ⭐⭐ Critic / second-pass review
After the assemble stage emits a final SimulationConfig, run a *cheap* second LLM call that takes the assembled JSON and asks: "Does this sim faithfully demonstrate the user's requested concept? Are the numbers physically reasonable? Are there any internal inconsistencies (e.g., a slider's `defaultValue` doesn't match the object's initial state)?" If the critic flags issues, regenerate the affected slice.

This is a known-good pattern for LLM pipelines (verification > generation is cheaper than always-getting-it-right). Cost: one extra call per generation. Probably worth it.

### 5.7 ⭐ Multi-model fallback
If a generation fails validation twice in a row, fall back to a stronger model (gpt-5 instead of gpt-5-mini) for the retry. Cheap on average, much higher worst-case quality.

---

## 6. Improvements: pipeline architecture

### 6.1 ⭐⭐⭐ Skeleton-stage validation gate
Before kicking off the four fill stages in parallel/sequence, validate the skeleton:
- All `object_skeletons[i].svg` values exist in the manifest.
- `scene_dimension` is in a sensible range for the chosen unit (m: 0.1 to 1e6; cm: 1 to 1e8; etc.).
- Object positions are inside the implied canvas.
- Every `control_intents[i].target_id` references an existing object.

A skeleton failure can cause every downstream stage to silently produce garbage. Validating once, retrying the skeleton if it fails, is far cheaper than retrying after assemble.

### 6.2 ⭐⭐ State-aware remix prompts
Today the remix stages get the full slice they're editing + the user's request. They don't see *which other slices the router decided to regenerate alongside them*. If a remix changes both objects and controls, each stage runs with no knowledge of the parallel change.
- **Fix:** include a one-line "router decision summary" in each remix stage's user message — "the router also flagged `controls` for regeneration based on this edit." Lets a stage anticipate cross-slice consistency.

### 6.3 ⭐⭐ Multi-turn dialog state in remixes
Each remix is a single turn with no memory of prior edits. If the user has been iterating on object placement for three turns, the LLM doesn't see that context. A short rolling history (last N edits + their effects) in the system message would let the LLM track *what the user is converging on*.
- **Risk:** prompt budget grows linearly with conversation length. Cap at 3 prior turns.

### 6.4 ⭐⭐ Telemetry: per-stage token counts, success rates, retry rates
Modal logs are presumably available. Build a dashboard or even a daily summary script that surfaces:
- Tokens per stage (find bloat).
- Validation failure rate per stage (find prompt weak spots).
- Retry rate per stage (find genuinely-hard fields).
- End-to-end success rate per concept tag (find concepts the system handles poorly).

Without this, every prompt change is a guess at quality. With it, every change has a metric.

### 6.5 ⭐⭐ Prompt regression suite
A frozen set of "given prompt X, the resulting sim must satisfy properties Y" tests:
- "Generate a projectile motion sim" → must have gravity > 0, velocity.y > 0 on the ball, walls = ["bottom"] or [].
- "Generate a two-body collision" → must have ≥ 2 dynamic objects, walls bracketing both sides.
- "Generate a free fall sim" → must have one dynamic object with initial velocity = (0, 0).

Run the suite on every prompt change. Catches "tightening this rule fixed projectile motion but broke pendulums" before it ships.

### 6.6 ⭐ Cross-pipeline shared validator
Both the full pipeline and the remix pipeline assemble final configs and validate them. The validator should be the same code path — and ideally run *server-side, before SSE-emitting the final content* — so the frontend never receives a malformed config. Probably already this way; worth verifying.

### 6.7 ⭐⭐⭐ ONE prompt truth, three surfaces (BYO · generate · remix) — *direction set by Bill, 2026-12-04*

Today the same vocabulary is taught in three unrelated texts: the staged prompt
assembled from `gist_instructions.py` + the generated schema, the remix router's
stage prompts, and the hand-written `BYO_LLM_Prompt.md`. The 2026-12-04 bench
run showed all three teaching `bench` differently well — a cold ChatGPT handed
the BYO spec emitted a cleaner bench scene than GIST's own remix did.

**The target:** a single source of prompt truth, projected onto each surface,
with each surface adding only what is genuinely its own:

- **BYO** adds the paste-path framing and the curated subset (the full schema
  will never fit a free-tier context — §3.5).
- **Generate** adds the stage decomposition and the skeleton's `scene_dimension`.
- **Remix** adds the delta layer — and this is the part the specimens prove is
  missing: *what already exists, and what the user asked to change about it.*
  A remix that cannot see the scene's dimensions cannot place anything in it.

**Why this is the right shape rather than "fix the remix prompt":** a capability
lands in three places today (schema + prompt, docs, renderers — invariant #2),
and the BYO direction already reframed that by moving one prompt OUT of the repo.
If each surface keeps its own hand-maintained copy of the vocabulary, every
future capability lands in five places and drifts in four. One truth with
projections keeps the three-places rule intact as the surfaces multiply.

**Relation to existing items:** this subsumes §6.2 (state-aware remix prompts)
and gives §6.1's skeleton gate a remix-side twin; §5.2's per-stage tailoring is
the mechanism, not a competing idea. **Not scoped, not sequenced** — it is a
direction with two specimens behind it (§3.8), recorded so the next capability
does not get built against three prompts by reflex.

---

## 7. Improvements: feedback & evaluation loops

### 7.1 ⭐⭐⭐ User-feedback → prompt-improvement pipeline
[FeedbackModal.tsx](src/components/simulation_components/FeedbackModal.tsx) collects user feedback. If that data isn't already feeding back into prompt iteration, that's an enormous missed opportunity:
- **Negative examples:** sims users rated as "wrong" become candidates for negative few-shot or for prompt clarifications.
- **Concept gaps:** if "pendulum" requests fail repeatedly, that's a signal to add a pendulum example to the library.
- **Field-level corrections:** if users frequently edit the same field on LLM-generated sims (e.g., always lowering velocity), the prompt's typical-range guidance for that field is wrong.

### 7.2 ⭐⭐ Edited-sim → reference-library pipeline
When a user edits a generated sim into something they're happy with, the *edited* sim is by definition closer to what they wanted. With permission, those edited sims become candidates for the example library (§5.1). Closes the loop: today's edits become tomorrow's examples.

### 7.3 ⭐⭐ Concept-coverage audit
Periodically generate sims for every concept tag the system claims to support, run the regression suite, score the results. Find the concepts where the system is weakest and target prompt improvements there. The wishlist's [Physics_Chapters_with_Physics_Engines.md](Physics_Chapters_with_Physics_Engines.md) is the natural target list.

### 7.4 ⭐ A/B prompt testing
For prompt changes, run the regression suite (§6.5) on both the old and new prompts; ship the change only if the new prompt wins. With a few hundred test cases, A/B becomes meaningful.

### 7.5 ⭐ Cost / quality dashboard
Tokens spent per generation × success rate × user-edit rate = a single "quality per dollar" metric. Watch it move with every change. Useful both for catching cost regressions and for justifying spending more (better model / second-pass critic) when quality matters more than money.

---

## 8. Recommended priorities

If we picked the top five things to land in the next quarter:

1. **Fix the three prompt bugs** (§3.1, 3.2, 3.3). Cheapest, highest-leverage.
2. **Validation feedback loop** (§5.5). Single biggest reliability win — most LLM-output errors are recoverable with one retry.
3. **Per-stage context tailoring + prompt caching verification** (§5.2, 5.3). Biggest cost/latency win without changing behavior.
4. **Retrieval-augmented examples** (§5.1). Biggest quality win for the prompt engineering side.
5. **Telemetry + regression suite** (§6.4, 6.5). Without these, the next prompt change is a coin flip; with them, every change is measured.

Engine-specific guidance (§4.5), the critic pass (§5.6), and the user-feedback loop (§7.1) are strong runners-up. Save the architectural rebuilds (state-aware remixes, multi-turn dialog) for after the metrics are in place — those are the kind of changes you only justify with data.

---

## 9. Coordination with other refactors

- **Air resistance** ([Notes_on_Air_Resistance_Refactor.md](Notes_on_Air_Resistance_Refactor.md)) — Phase 2 adds new schema fields; the LLM prompt update is currently a "follow-on" footnote. Promote to an explicit checklist item in that refactor's Phase 2 (cross-ref §3.3 here).
- **Applied forces** ([Notes_on_Applied_Forces_Refactor.md](Notes_on_Applied_Forces_Refactor.md)) — Phase 2 adds `appliedForce` schema; same prompt-update story. Phase 2.5's `frictionDemo` mode introduces a new field that needs prompt guidance to avoid LLM confusion with regular friction.
- **Vector representation** ([Notes_on_Vector_Representation_Refactor.md](Notes_on_Vector_Representation_Refactor.md)) — Phase 1 adds `.magnitude` / `.angle` paths; Phase 2 adds polar input form. Both need schema-description updates *and* a paragraph in the preamble explaining when to pick polar vs. Cartesian.
- **Wishlist §10 (Expression-based bindings)** ([GIST_Physics_Wishlist.md](GIST_Physics_Wishlist.md)) — once expressions land, the LLM needs guidance on when to use named computeds (KE, GPE) vs. raw scalar paths (`velocity.y`). The prompt becomes the place where the system *teaches the LLM physics fluency*, not just JSON shape.
- **Topics doc** — items §2.1 (frictionStatic field), §3.1 (`frictionAir` Matter calibration), §6.1 (LLM prompt update as refactor checklist), and §6.3 (schema versioning) all directly relevant; this doc cross-references them rather than re-treating.

---

## 10. Open questions

1. **What does "LLM output quality" actually mean?** Schema-valid? Pedagogically correct? Visually appealing? Match user intent? The metric we choose drives everything else. Probably a weighted bundle, but worth being explicit.
2. **Do we have telemetry on which generations users *keep* vs. discard?** That signal is more honest than feedback forms.
3. **How often is the prompt updated today?** If it's every sprint, a regression suite is overdue. If it's rarely, the suite is less urgent.
4. **Provider-specific behavior** — does Skole GPT respect JSON-mode the same way OpenAI does? Does it cache prefixes? Does it validate against schemas? Different answers affect the right strategy per provider.
5. **Cost ceiling per generation** — if a critic pass + retry budget pushes past a threshold, when does that become a product problem vs. just a cost concern?
