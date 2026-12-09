import DocsLayout from './DocsLayout';
import MermaidDiagram from '../../components/MermaidDiagram';

const layersChart = `
flowchart TB
  subgraph REAL["Reality (SI, textbook values)"]
    direction TB
    RP["Real physics<br/>F = ½·ρ·Cd·A·v² (3D, A in m²)<br/>Cd from drag tables, A from geometry"]
  end

  subgraph SCOPING["Diorama scoping layer ← THE TUNING LIVES HERE"]
    direction TB
    SCH["Schema defaults &amp; descriptions<br/>(coefficients, shape-defaults, prose)"]
    PROMPT["LLM prompt prose<br/>(what values to pick)"]
    RUNTIME["Runtime computations<br/>(e.g., A = widest horizontal extent;<br/>k = ½·ρ·Cd·A as length, not area)"]
  end

  subgraph ENGINE["Engines (SI, deterministic, unaware)"]
    direction TB
    AD["PhysicsAdapter<br/>(Rapier / Planck)<br/>SI in, SI out — would behave identically<br/>in any other codebase given the same inputs"]
  end

  subgraph RENDER["Renderer (Y-flip, pixelsPerUnit)"]
    direction TB
    R["Per-frame state → canvas<br/>SI (Y-up) → canvas (Y-down)<br/>physics units → pixels at configured zoom"]
  end

  STUDENT["Student-visible motion<br/>(mass matters · shape matters ·<br/>terminal velocity exists)"]

  RP -.->|reference| SCH
  SCH --> PROMPT
  SCH --> RUNTIME
  RUNTIME --> AD
  AD --> R
  R --> STUDENT

  classDef real fill:#f3f4f6,stroke:#6b7280,color:#374151;
  classDef scope fill:#fef3c7,stroke:#d97706,color:#92400e;
  classDef engine fill:#dcfce7,stroke:#16a34a,color:#166534;
  classDef render fill:#dbeafe,stroke:#2563eb,color:#1e40af;
  classDef student fill:#fce7f3,stroke:#db2777,color:#9d174d;

  class RP real;
  class SCH,PROMPT,RUNTIME scope;
  class AD engine;
  class R render;
  class STUDENT student;
`;

const decisionChart = `
flowchart TB
  START["New physics affordance proposed<br/>(drag, restitution, gravity, time, etc.)"]
  Q1{"Is the SI / textbook formulation<br/>visible at our canvas scale<br/>(tens of meters, tens of seconds)?"}
  USE_SI["Use SI defaults.<br/>Schema describes physical reality."]
  Q2{"What's the simplest dimensional<br/>or coefficient swap that makes<br/>the qualitative claim visible?"}
  DOC["Document:<br/>1. The decision (what we changed)<br/>2. Why (what becomes visible)<br/>3. The trade (what's no longer Wikipedia-correct)<br/>4. The override path (explicit fields)"]
  PROMPT["Update LLM prompt prose<br/>so the model authors values<br/>that respect the scoping."]
  COMMUNICATE["Future: communicate the choice<br/>to users (HUGE To Do — deferred)"]

  START --> Q1
  Q1 -->|"yes"| USE_SI
  Q1 -->|"no"| Q2
  Q2 --> DOC
  DOC --> PROMPT
  PROMPT --> COMMUNICATE

  classDef question fill:#fef3c7,stroke:#d97706,color:#92400e;
  classDef result fill:#dcfce7,stroke:#16a34a,color:#166534;
  classDef todo fill:#fee2e2,stroke:#dc2626,color:#991b1b;

  class Q1,Q2 question;
  class USE_SI,DOC,PROMPT result;
  class COMMUNICATE todo;
`;

function DesignPhilosophy() {
  return (
    <DocsLayout
      title="8. Design philosophy"
      subtitle="Diorama-scoped physics — the principle behind every coefficient, default, and schema choice."
    >
      <p className="bg-amber-50 border-l-4 border-amber-400 pl-4 py-2 text-sm text-amber-900">
        <strong>Register:</strong> this page is written for the internal team
        (Duncan, Ethan, Bill, Claude). When the user-facing communication
        infrastructure is built out (see "Known follow-ons" at the bottom), a
        separate teacher-audience rewrite of this material will be needed —
        same principle, different vocabulary, different examples.
      </p>

      <h2>The principle</h2>
      <p>
        <strong>GIST simulations are not physics oracles; they are teaching
          dioramas.</strong> Each curriculum unit lives inside a bounded scene
        with affordances scoped to what students can see, manipulate, and learn
        from at that scene's spatial and temporal scale (tens of meters wide,
        tens of seconds long).
      </p>
      <p>
        Real-world classroom-lab physics is often invisible at those scales —
        air resistance is negligible for a 1-meter drop; the elasticity of a
        real basketball on hardwood gives an unwatchable single bounce; the
        gravitational interaction of two desk-scale masses is unmeasurable in a
        human lifetime. A sim that simulates reality faithfully would make the
        very lessons we want to teach imperceptible.
      </p>
      <p>
        GIST instead tunes its physics to make the <em>qualitative claims</em>{' '}
        visible within the diorama: <em>mass matters; shape matters; terminal
        velocity exists; heavier-thing-falls-faster-with-air; collisions
        conserve momentum; etc.</em> The qualitative lessons land within the
        canvas. The absolute numbers don't always match Wikipedia. That's the
        trade, and it's the right one for a teaching tool.
      </p>

      <h2>Where the tuning lives</h2>
      <p>
        Critically: the scoping is <strong>not</strong> in the physics engines.
        Rapier and Planck stay SI, deterministic, and unaware of the diorama
        framing. Tuning happens at the layer above — schema defaults, schema
        prose (which becomes LLM prompt prose), and the runtime computations
        that translate from "what the LLM wrote" to "what the engine receives."
      </p>
      <MermaidDiagram
        chart={layersChart}
        caption="Five layers. The diorama scoping is the yellow layer — schema defaults, prompt prose, and runtime helpers. Engines below it are pristine SI. Renderers below that handle the canvas-coordinate concerns."
      />
      <p>
        This separation matters because it means the scoping decisions are{' '}
        <em>visible and tunable</em>. They live in <code>simulation.ts</code>{' '}
        descriptions, in <code>ObjectRenderer</code> shape-default
        computations, in <code>gist_instructions.py</code> prompt prose. A
        future contributor (or a teacher who wants to fork the system for a
        different curriculum) can find them, read why, and change them. They're
        not buried in C++ inside Rapier.
      </p>

      <h2>The first concrete scoping: air resistance</h2>
      <p>
        Air resistance is the first physics affordance where we've articulated
        the scoping in writing. The full rationale lives in{' '}
        <code>Notes_on_Air_Resistance_Refactor.md</code> under "Design
        rationale: diorama scoping (why linear-in-A, not squared-in-A)." In
        brief:
      </p>
      <ul>
        <li>
          The textbook 3D formula <code>F = ½·ρ·Cd·A·v²</code> uses{' '}
          <code>A</code> as a 2D area (m²). At classroom scales with physically
          accurate <code>Cd</code> values, drag is invisible — the bowling ball
          and the feather both fall at ~g.
        </li>
        <li>
          GIST uses <code>A</code> as a <strong>linear</strong> stand-in (the
          widest horizontal extent of the body), treating the 2D world as a 1m-deep
          slice of a 3D world. This gives drag enough authority over motion to
          be visible at canvas-scale drops (10–30 m, 1–5 s).
        </li>
        <li>
          Qualitative behavior is preserved: feather falls slower than a
          baseball falls slower than a bowling ball, and a heavier-version of
          any object falls faster than the lighter version. Absolute terminal
          velocities are off by a factor of a few from real-world values.
        </li>
        <li>
          Schema's <code>referenceArea</code> field stays optional and
          explicit. When a sim author needs different physics (horizontal
          motion, a flat-plate broadside, an SI-calibrated demo), they set it
          directly.
        </li>
      </ul>

      <h3>Open next step: the extent should be perpendicular to travel</h3>
      <p>
        <em>HELD 2026-08-09 — surfaced deliberately, not yet scoped.</em> The
        linear-A decision above stands. What is <strong>not</strong> settled is{' '}
        <em>which</em> linear extent we use. For air resistance the physically
        relevant quantity is the cross-section{' '}
        <strong>perpendicular to the direction of motion</strong>, but the
        runtime default reads the body's authored <code>width</code>{' '}
        (<code>effectiveA = referenceArea ?? width</code>), which is a good
        stand-in only while motion is vertical.
      </p>
      <p>
        Two known consequences. A body travelling <em>horizontally</em>{' '}
        presents its vertical extent instead — the schema and the LLM prompt
        both already tell authors to override for this case, so it is manual
        but documented. A <em>rotated</em> body is the sharper one: the default
        is not rotation-aware, so an authored <code>angle</code> silently gives
        a frontal area that disagrees with the picture on screen. The feather in{' '}
        <code>bowlingBallAndFeather</code> is the worked specimen — rotated 90°,
        and until <code>referenceArea</code> was set by hand its terminal
        velocity was off by more than half (2.58 → 1.63 m/s).
      </p>
      <p>
        <strong>Current position:</strong> keep authoring{' '}
        <code>referenceArea</code> explicitly. Computing a per-frame projected
        extent from the collider outline is buildable — we already load the
        geometry — but doing it half-way injects more hand-calculation than it
        removes, so it is held rather than half-landed. The open decisions
        (per-frame vs. once-at-expansion, sprite box vs. collider outline) live
        in <code>Notes_on_Air_Resistance_Refactor.md</code>, open question 6.
        Whatever lands, <code>referenceArea</code> remains an author override —
        a computed default must never take away the ability to say otherwise.
      </p>

      <h2>The second concrete scoping: diorama composition (stage and actors)</h2>
      <p>
        The second affordance we've articulated in writing. <em>Landed
        2026-05-21.</em> Same pattern as air resistance — qualitative claim
        preserved, absolute physical fidelity traded for visibility.
      </p>
      <p>
        <strong>The pathology.</strong> Before this landed, the LLM picked
        scene dimensions by reasoning about real-world spans ("a runway is
        1000 m wide; a tabletop scene is 5 m wide") and object widths/heights
        from real bounding boxes ("a soccer ball is 0.22 m"). The two
        together routinely produced sims where a real-sized soccer ball
        occupied 0.4% of a 60 m canvas — a barely-visible dot in a stage
        too big for the action it contained. Hand-authored sims that read
        well (e.g., <code>tossBall</code>) had quietly broken the
        real-world rule: the ball was 6 m wide on a 60 m canvas, ~10% of
        the smaller dimension. Inspecting the sample showed the implicit
        "good" composition was 10× the absolute size of the realistic one.
      </p>
      <p>
        <strong>The principle.</strong> A GIST diorama is a stage
        composition, not a scale model. Like theatre: actors aren't built
        to scale with the set. The set is sized so the play resolves at a
        readable pace; the actors are sized so the audience can see them
        from the back row. The qualitative claims —{' '}
        <em>which object is bigger, what direction motion goes, how long
        the event takes</em> — are preserved. Absolute spatial scale is
        not.
      </p>
      <p>
        <strong>The two formulas.</strong> The LLM now picks scene scale
        from the action's time budget and object sizes from a fraction of
        the resulting scene dimension:
      </p>
      <ul>
        <li>
          <strong>Scene scale</strong> ← target action time <code>t</code>{' '}
          in 2–6 seconds. Then <code>span = </code>(dominant motion
          equation):
          <ul>
            <li>Free fall from rest: <code>span ≈ ½·g·t²</code>.</li>
            <li>Vertical toss: <code>span ≈ v₀²/(2·g)</code>.</li>
            <li>Horizontal projectile: <code>span ≈ v₀·t</code>.</li>
            <li>Collision / push: <code>span ≈ 2·v_avg·t</code>.</li>
          </ul>
          Add 20% padding. Clamp to [10, 80] configured-units. Most
          well-tuned dioramas land in 20–60.
        </li>
        <li>
          <strong>Object size</strong> ← <code>D = min(scene_width, scene_height)</code>{' '}
          in configured units.
          <ul>
            <li>Largest object: <code>width ≈ 0.10 · D</code>.</li>
            <li>Smallest object: <code>width ≥ 0.04 · D</code>.</li>
            <li>
              Relative ratio: preserve ordering (heavy &gt; light), compress
              range to ~2–3:1 even when reality demands 5:1+.
            </li>
            <li>
              Aspect ratio: match the svg's natural shape (boat wider than
              tall, person taller than wide).
            </li>
          </ul>
        </li>
      </ul>
      <p>
        <strong>What stays real.</strong> Gravity (9.8 m/s²), masses,
        restitution coefficients, drag coefficients, velocities — all
        textbook. The only diorama-scoped quantities are{' '}
        <code>scene_dimension.size</code> and per-object{' '}
        <code>width</code> / <code>height</code>. Physics integration is
        unaffected: a 5-meter "feather" with mass 0.05 kg still falls
        through air resistance at the right qualitative pace because the
        non-spatial inputs (mass, Cd, density) are honest. The visual is
        what changed, not the physics.
      </p>
      <p>
        <strong>What breaks.</strong> Anything that would have read the
        bounding-box width as if it were a real physical size. In practice,
        this affects only one current field:{' '}
        <code>referenceArea</code> for drag (the air-resistance refactor
        already noted this and gave authors an explicit override). Mass,
        inertia, restitution, and friction are all independent fields, so
        scaling visual sizes leaves them untouched. The override path
        absorbs the trade.
      </p>
      <p>
        <strong>Where the scoping lives</strong> (per the three-places
        rule):
      </p>
      <ul>
        <li>
          <strong>Schema describe</strong>: <code>ObjectConfig.width</code>
          {' '}/ <code>.height</code> describe text now reads
          "DIORAMA-SIZED, not real-world." Top-level{' '}
          <code>SimulationConfig</code> docstring gained a "DIORAMA
          SCOPING" section that states the principle plus the scene-scale
          and object-size formulas.
        </li>
        <li>
          <strong>LLM prompt</strong>:{' '}
          <code>shared_preamble</code> dropped its "use real-world
          bounding-box sizes" line.{' '}
          <code>skeleton_fragment</code>'s scene-scale section was
          replaced with action-time-first reasoning (target <code>t</code>{' '}
          → motion equation → span × 1.2 → clamp).{' '}
          <code>objects_fill_fragment</code> step 1 swapped the
          real-world reference list (soccer ball 0.22 m, person 1.8 m) for
          the 10%-of-D rule plus a worked example.
        </li>
        <li>
          <strong>Design philosophy doc</strong>: this section.
        </li>
      </ul>

      <h2>
        The third concrete scoping: forceless acceleration, and which chapter a
        field belongs to
      </h2>
      <p>
        <em>Ratified 2026-08-09 — and deliberately kept visible.</em>{' '}
        <code>ObjectConfig.acceleration</code> adds a constant acceleration on
        top of gravity, and on top of any other force acting on the body. It is
        a <strong>kinematic stipulation</strong> — "this body accelerates at{' '}
        <em>a</em>" — whose cause is deliberately unmodelled. That is not a
        shortcut; it is the point. Physics teachers cover acceleration{' '}
        <em>before</em> Newton's laws, so GIST needs sims that show constant
        acceleration without owing anyone a force story.
      </p>
      <p>
        The cost is that the same field is <strong>silently surprising in a
        forces scene</strong>. Motion it injects is real, so the
        finite-difference readback sees it and <code>force-net</code> renders{' '}
        <code>m·a</code> for it — but no component arrow explains it, because
        there is no force behind it. A 5 kg body with{' '}
        <code>acceleration: {'{x: 2}'}</code> shows a 10 N net force while
        gravity, normal, friction and drag all sum to zero. The free-body
        diagram cannot close, and it looks like a physics bug rather than an
        authoring choice.
      </p>
      <p>
        <strong>The split we settled on:</strong> the two vocabularies keep
        distinct pedagogical domains rather than being merged or policed.
      </p>
      <ul>
        <li>
          <code>acceleration</code> — kinematics chapter. Cause stipulated. A
          mass slider next to it does nothing, which is exactly right: mass is
          not part of that lesson. Free-body diagrams are not meaningful here.
        </li>
        <li>
          <code>appliedForce</code> (applied-forces Phase 2, SHIPPED 2026-08-13) —
          dynamics chapter. Cause named and on the diagram.{' '}
          <code>a = F/m</code> emerges, so the mass slider is <em>the</em>{' '}
          lesson. The FBD closes by construction.
        </li>
      </ul>
      <p>
        Using both on one body stays <strong>legal</strong> — it is honest
        physics (<code>a_total = a_cfg + F/m</code>) and the engine handles it.
        Forbidding it would need runtime validation the system deliberately
        does not do. So instead it is <strong>surfaced</strong>: the expansion
        seam's <code>checkChapterSplit</code> pass reports the mixed-chapter
        case on the diagnostics bus when forceless acceleration shares a body
        with friction, air resistance, or (soon) an applied force. Gravity
        alone is <em>not</em> a trigger — additivity over gravity is the
        field's ratified contract.
      </p>
      <p>
        <strong>Why this stays on the page:</strong> it is a design decision
        that reads as a bug to anyone who does not know the field exists. Like
        the reference-extent question above, it is held in the open on purpose
        rather than allowed to settle into silence.
      </p>
      <p>
        The invariant underneath it is worth stating separately, because it is
        what keeps any of this safe:{' '}
        <strong>net force is derived, never summed</strong>. Forces flow one
        way — into the solver. Causes produce motion; motion is then measured
        back out (<code>a_derived = Δv/Δt</code>,{' '}
        <code>force-net = m·a_derived</code>). Component forces exist for
        display, and closure onto the derived net is a{' '}
        <em>validation</em>, not a construction. Feed the solver honestly, let
        it do its job, and reconstruct the physics afterwards for display —
        never pre-calculate a sum and integrate it, which is how an early
        version of this codebase managed to count gravity twice.
      </p>

      <h2>
        The fourth concrete scoping: the free-body diagram is SINGLE-BODY —
        Newton&apos;s-3rd-law reaction chains are out of scope
      </h2>
      <p>
        <em>Ratified 2026-08-14 (Bill), prompted by the person-pulls-sled sims
        #1433/#1434.</em>
      </p>
      <p>
        <strong>The scoping.</strong> GIST draws the free-body diagram of{' '}
        <em>one body at a time</em>, and every force the schema can author is a
        force <em>on</em> that body. It does not model the reaction partner of
        that force, and it does not close the causal chain behind it.
      </p>
      <p>
        <strong>Why it has to be bounded, in Bill&apos;s words.</strong> Take
        &quot;a person pulls a sled.&quot; Tracking the force pair would mean
        also asking: on what surface is the person pushing, such that{' '}
        <em>that</em> surface pushes back and gives them traction? And then what
        holds that surface? The chain does not terminate anywhere useful for an
        intro-mechanics diorama. <strong>Out of scope at this point.</strong>
      </p>
      <p>
        <strong>This is what makes the authoring rule correct rather than
        arbitrary.</strong> A slider on a named object changes the forces in{' '}
        <em>that object&apos;s</em> FBD. So in the sled scene the{' '}
        <code>appliedForce</code> and both of its sliders target the{' '}
        <strong>sled</strong> — the body under study — and the person is
        scenery: a visual label for where the force comes from, carrying no
        physics of their own. The mechanical symptom of getting this wrong
        (sliders bound to a static person are silent no-ops) is real, but it is
        the consequence, not the reason.
      </p>
      <p>
        <strong>What stays in scope.</strong> Contact pairs are equal-and-opposite
        by construction inside both solvers, and we already read them out per
        body (<code>force-normal</code>, <code>force-friction</code>). So{' '}
        <em>displaying</em> the two sides of a single contact remains a live
        wishlist item — see the force-pair entry in{' '}
        <code>GIST_Physics_Wishlist.md</code>, which now carries this boundary
        explicitly. What is out of scope is <em>modelling</em> the reaction
        chain: closing the agent&apos;s own FBD, or inferring a force on body B
        from a force authored on body A.
      </p>

      <h2>Future scoping decisions</h2>
      <p>
        Air resistance is the first one, not the last. Other affordances will
        need the same treatment as we get to them. A rough enumeration of
        places where we'll likely need to make scoping decisions:
      </p>
      <ul>
        <li>
          <strong>Restitution defaults.</strong> Current default{' '}
          <code>0.8</code> makes bouncing visible; real basketballs on hardwood
          are <code>~0.5</code>. The <code>0.8</code> is already a
          diorama-scoped value — worth making that explicit in the schema
          description and on this page when we revisit collisions.
        </li>
        <li>
          <strong>Gravity scaling.</strong> Earth gravity (9.8 m/s²) is fine
          for terrestrial drops. Orbital-mechanics demos at planetary scale
          would need either real <code>G·M/r²</code> with planetary masses
          (orders of magnitude beyond our coordinate range) or a scaled-down
          analogue. Will need a decision.
        </li>
        <li>
          <strong>Time scaling.</strong> Some demonstrations only make sense
          slowed-down (oscillating springs at high frequency, fast collisions).
          We have <code>playbackSpeed</code> as a viewing-time knob; we may
          eventually need a sim-authored "this sim runs at 0.5× real time"
          field for didactic clarity.
        </li>
        <li>
          <strong>Friction coefficients.</strong> Schema currently uses generic
          ranges. Whether the defaults make sliding-versus-rolling visibly
          distinguishable at canvas scale is an open question; if not, we'll
          tune them and document.
        </li>
        <li>
          <strong>Spring stiffness / damping.</strong> When the joints work
          lands, picking defaults for <code>k</code> and <code>c</code> that
          produce visible oscillation in a 60-meter canvas without numerical
          instability will be a scoping decision.
        </li>
      </ul>
      <p>
        The pattern for each: <em>can the SI default be used, and is the
        physics visible at our scale?</em> If yes, use SI. If no, find the
        simplest swap that preserves the qualitative claim, document the trade,
        and provide an explicit override.
      </p>

      <h2>A decision template for new scoping</h2>
      <MermaidDiagram
        chart={decisionChart}
        caption="Walk new physics affordances through this template before locking the schema and prompt. Documenting in this order keeps the decisions visible and overridable."
      />

      <h2>What this design philosophy is NOT</h2>
      <ul>
        <li>
          <strong>Not a license to fudge.</strong> Each scoping decision is
          explicitly documented with its trade-offs. We don't quietly change
          coefficients; we change them, write down why, and provide an
          override.
        </li>
        <li>
          <strong>Not an engine modification.</strong> Rapier and Planck stay
          SI and pristine. The scoping is at the schema/runtime layer above
          them. Anyone could lift the engines into a non-GIST project and get
          textbook physics.
        </li>
        <li>
          <strong>Not a permanent compromise.</strong> The override path is
          first-class. A sim that needs realism for a specific lesson can set
          explicit values and get it. The scoped defaults exist to make the
          common case (a teaching diorama at canvas scale) work without
          authoring overhead.
        </li>
        <li>
          <strong>Not hidden from the system.</strong> Every scoping decision
          should be reflected in (a) the schema <code>.describe()</code> string
          for the field, (b) the LLM prompt prose, and (c) a section on this
          doc page. If a decision isn't in all three places, it isn't fully
          landed. <em>Generalized 2026-08-14</em> — these three are the audience
          set for a <em>scoping</em> decision specifically; see the audience
          model below for decisions whose audiences differ.
        </li>
      </ul>

      <h2>Where a decision has to land — the audience model</h2>
      <p>
        GIST has two &quot;three-places&quot; rules: invariant #2 in{' '}
        <code>CLAUDE.md</code> (for LLM-authorable capabilities: schema, prompt,
        docs/renderers) and the scoping-decision rule just above. Both assume
        the LLM is an affected audience, because for those decision types it
        always is. <strong>That assumption broke on 2026-08-14</strong>, on a
        decision whose whole content was that the LLM should be told nothing
        new.
      </p>
      <p>
        The rule generalizes. A decision lands when <strong>every affected
        audience has been updated, and the record states which audiences were
        judged unaffected and why.</strong> That keeps the teeth — you still
        cannot silently skip the prompt — while admitting decisions whose
        audience set is not the default three. The five audiences:
      </p>
      <ul>
        <li>
          <strong>The contract</strong> — <code>simulation.ts</code>{' '}
          <em>structure</em> (types, unions, optionality), consumed by the
          frontend and by the generated JSON schema. The LLM never sees this
          half.
        </li>
        <li>
          <strong>The LLM</strong> — <code>.describe()</code> prose plus{' '}
          <code>gist_instructions.py</code>. Note these are <em>one audience in
          two files</em>, not two places: the describe strings are shipped
          verbatim in the prompt (<code>GIST_LLM_Context_and_Prompting.md</code>{' '}
          §3.7, &quot;schema description prose is the prompt&quot;). Every
          sentence here is paid on every stage of every generation — the{' '}
          <code>appliedForce</code> describe alone is ~335 tokens.
        </li>
        <li>
          <strong>The dev team</strong> — these <code>/docs</code> pages and the
          refactor notes.
        </li>
        <li>
          <strong>The teacher</strong> — one surface as of 2026-12-04, and only
          one: the amber &ldquo;objects are outside the view&rdquo; strip on an
          off-canvas sim. Everything else is still pending; see Known
          follow-ons #1 below. <em>That one surface arrived sideways</em> — it
          was built because the seam diagnostics bus is hard-gated on{' '}
          <code>DEV</code>, so a defect a teacher must be able to see had
          nowhere to appear. Bill&rsquo;s ruling on it (sim #1529) is that the
          teacher register is <strong>premature rather than wrong</strong>:
          while the user base is dev-only, the strip is harmless and the
          scene-scale-vs-view-scale question it reports on is still open. It
          stops being premature the day real teachers arrive.{' '}
          <em>A second surface, written on purpose this time (2026-12-09):</em>{' '}
          the draft page <code>/docs/facing</code> (&ldquo;Which way objects
          face&rdquo;), the first docs page written for a teacher rather than the
          dev team. It is scoped to one feature by Bill&rsquo;s instruction, as
          the seed of a future teacher guide rather than that guide, and it has to
          change whenever the facing rules do.
        </li>
        <li>
          <strong>The student</strong> — in-sim labels, readouts and arrows;
          eventually <code>pedagogicalNotes</code> (follow-on #4).
        </li>
      </ul>

      <h3>State the primitives, not the verdicts</h3>
      <p>
        The rule governing what we say to the teacher (Bill, 2026-08-14).{' '}
        <strong>&quot;GIST can&apos;t do thrust&quot; is a prediction about user
        creativity, and it is a bet we lose.</strong> &quot;There are no ropes
        or pivots; a force does not change direction on its own&quot; is
        checkable, honest, and leaves the work-around discoverable.
      </p>
      <p>
        This is the diorama principle pointed at the teacher. A sim teaches a
        concept through a <em>representation</em>, not a mechanism through
        fidelity — so a capability register organized by mechanism
        systematically understates what GIST can teach. We cannot model
        continuous mass-ejection propulsion; two bodies pushing apart
        demonstrate the same law. And it is the teacher, who knows their lesson,
        who is best placed to find that substitution. Corollary for the
        wishlist: every gap carries a{' '}
        <code>Representable today as:</code> line naming the nearest thing
        already buildable (convention added to{' '}
        <code>GIST_Physics_Wishlist.md</code> the same day).
      </p>
      <p>
        There is a second, harder reason this cannot be solved in the prompt:{' '}
        <strong>a prohibition can only forbid what we thought to name.</strong>{' '}
        Nobody wrote &quot;don&apos;t fake centripetal force&quot; — nobody could
        have — and sims #1429/#1431 duly produced a constant world-frame force
        labelled as a perpendicular one. A register can be general where an
        enumeration cannot, at any model tier.
      </p>

      <h3>Worked example — no LLM-side capability refusal (decided 2026-08-14)</h3>
      <p>
        <strong>The decision:</strong> we will NOT build a feature where the LLM
        detects that a request needs a missing capability and tells the user the
        sim cannot be built. The system attempts the sim; the teacher is
        equipped, via the capability register, to recognize the shortfall — as
        in &quot;ah yes, constant force in magnitude and direction; that
        won&apos;t work for a centripetal force.&quot;
      </p>
      <ul>
        <li>
          <strong>Contract</strong> — not affected. No schema change; refusal is
          not a schema concept.
        </li>
        <li>
          <strong>LLM</strong> — affected as a <em>policy of restraint</em>, not
          as new text: the prompt stops accumulating capability-absence prose,
          and existing instances (e.g. the body-fixed-thruster clause at{' '}
          <code>gist_instructions.py</code>) become removal candidates once the
          teacher register exists. Recorded so this reads as a decision rather
          than an omission.
        </li>
        <li>
          <strong>Dev team</strong> — this section.
        </li>
        <li>
          <strong>Teacher</strong> — the reason the register moves from
          &quot;deferred&quot; to &quot;needed&quot;; see follow-on #1.
        </li>
        <li>
          <strong>Student</strong> — not affected.
        </li>
      </ul>
      <p>
        Every removed absence-clause is tracked in{' '}
        <code>GIST_Physics_Wishlist.md</code>, carrying the concept at stake, why
        the mechanism is hard, and its <code>Representable today as:</code> line
        — so a &quot;we can&apos;t&quot; stays a live question
        (&quot;why can&apos;t we?&quot;, &quot;what if we figure it out?&quot;)
        instead of hardening into a &quot;never.&quot;
      </p>

      <h2>Known follow-ons (deferred)</h2>
      <p>
        The internal team-facing version of this principle is what this page
        articulates. There's a parallel, much larger piece of work that lives
        ahead of us:
      </p>
      <ol>
        <li>
          <strong>User-facing communication of scoping decisions —{' '}
          <em>and of capability absence</em>.</strong> The teacher running the
          sim with their class currently has no way to know that air resistance
          is scoped, that restitution defaults privilege visibility, that{' '}
          <code>v_t</code> in this sim differs from Wikipedia. The system needs
          an "about the physics in this simulation" affordance — either in-sim
          (info button), in a separate <code>/about</code> page, or as a
          schema-level <code>pedagogicalNotes</code> field rendered
          prominently. <del>Deferred while the test user community is
          small.</del>
          <br />
          <strong>First piece landed sideways, 2026-12-04.</strong> One
          non-DEV, teacher-register surface now exists ahead of this item: the
          off-canvas notice strip. It is not the capability register this
          follow-on describes &mdash; it reports one geometric defect, not
          scoping or absence &mdash; but it is the precedent that a
          teacher-facing disclosure can ship without waiting for{' '}
          <code>/about</code>, and the first evidence about what that register
          should sound like. Worth knowing when this item is picked up: the
          diagnostics bus it sits beside is still <code>DEV</code>-only, so
          every <em>other</em> seam disclosure remains invisible in production.
          <br />
          <strong>Scope widened + mechanism chosen 2026-08-14.</strong> This
          item was written entirely around <em>scoped realism</em> — the number
          is deliberately unrealistic. The applied-forces drive surfaced the
          other half: <em>capability absence</em> — the physics is not there at
          all (no ropes or pivots, no force that changes direction on its own).
          Both answer the same teacher question, &quot;why didn&apos;t my sim
          deliver?&quot;, from opposite directions, and a register carrying only
          the first would send a teacher hunting for &quot;circular
          motion&quot; away empty-handed. <strong>Mechanism: the standalone{' '}
          <code>/about</code> page</strong> — it is the only one of the three
          that costs no schema field and no per-sim authoring, and{' '}
          <code>Home.tsx</code> / <code>Library.tsx</code> already provide the
          shell. Write it to the &quot;state the primitives, not the
          verdicts&quot; rule above, organized by physics vocabulary rather than
          by schema field (the §4.8 line in{' '}
          <code>GIST_LLM_Context_and_Prompting.md</code>: framing language for
          teachers, never schema mechanics). The existing{' '}
          <code>FeedbackModal</code> is the natural return path for &quot;I
          found a way to build X&quot; reports, which the register should invite
          rather than foreclose. <code>pedagogicalNotes</code> (#4 below) stays
          parked as the per-sim complement.
          <br />
          <strong>First named customer 2026-09-15 — the <code>bench</code>{' '}
          vocabulary.</strong> Scoping the <code>bench</code> element (ramps
          note R6) was the first decision to name the teacher as an{' '}
          <em>affected</em> audience: Bill&apos;s call is that a teacher should
          be able to ask for a bench by name, so the word — and its
          synonyms (table, counter, shelf, ledge, lane, track) — belongs in
          user-facing documentation, not only in the LLM&apos;s describe
          text. Held HERE until <code>/about</code> is built (Bill: &quot;we
          will get to /about later&quot;); it is the register&apos;s first
          entry when it opens. The general point stands for any future
          synthesized element: a name the LLM is taught is a name the
          teacher must be able to use.
        </li>
        <li>
          <strong>A teacher's guide.</strong> A single document a teacher can
          read before using GIST in a classroom that explains the diorama
          framing, lists the specific scoping decisions, and gives talking
          points for "why don't the numbers match my textbook?" Deferred for
          the same reason.
        </li>
        <li>
          <strong>Schema-description audit through the diorama lens.</strong>{' '}
          Many <code>.describe()</code> strings still read as "physics is
          realistic." A review pass should reword them so they're honest about
          which defaults are scoped — without making the LLM prompt verbose or
          confusing.
        </li>
        <li>
          <strong>Per-sim pedagogical notes.</strong> A schema-level{' '}
          <code>pedagogicalNotes</code> field on{' '}
          <code>SimulationConfig</code> so the LLM (and hand-authors) can
          articulate what a specific sim teaches and which scoping decisions
          are load-bearing for that lesson. Renders somewhere prominent in the
          sim UI.
        </li>
      </ol>

      <h2>Source documents</h2>
      <ul>
        <li>
          <code>Notes_on_Air_Resistance_Refactor.md</code> — first worked
          example of a scoping decision. The "Design rationale: diorama
          scoping" section is the model.
        </li>
        <li>
          <code>Physics_Chapters_with_Physics_Engines.md</code> — preamble
          stating the principle at the system level, before the per-chapter
          affordance maps.
        </li>
        <li>
          <a href="/docs/refactor-roadmap">5. Refactor roadmap</a> — touches
          the diorama framing in its "How the refactors compose" section.
        </li>
        <li>
          <a href="/docs/physics-stack">2. Physics stack</a> — confirms the
          engines stay SI; the scoping is at the schema/runtime layer above
          the adapter boundary.
        </li>
      </ul>
    </DocsLayout>
  );
}

export default DesignPhilosophy;
