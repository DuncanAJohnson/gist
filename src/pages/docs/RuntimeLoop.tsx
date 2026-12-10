import DocsLayout from './DocsLayout';
import MermaidDiagram from '../../components/MermaidDiagram';

const chart = `
flowchart TB
  RAF{{"requestAnimationFrame"}}
  RAF --> MODE{Mode?}

  MODE -->|live| LIVE
  MODE -->|precompute| PRE
  MODE -->|replay| REP

  subgraph LIVE["Live mode — 1 step / frame"]
    direction TB
    L1["onUpdate(adapter, t)"]
    L2["adapter.step(FIXED_DT)"]
    L3["paint frame"]
    L1 --> L2 --> L3
  end

  subgraph PRE["Precompute mode — ~8 substeps / frame"]
    direction TB
    P1["onUpdate(adapter, t)"]
    P2["for i in substeps:<br/>adapter.step(substepDt)"]
    P3["snapshot batch every N frames"]
    P4["yield to rAF<br/>between batches"]
    P1 --> P2 --> P3 --> P4
  end

  subgraph REP["Replay mode — read snapshots, no engine call"]
    direction TB
    R1["read snapshot[t]"]
    R2["paint frame"]
    R1 --> R2
  end

  LIVE -->|next frame| RAF
  PRE -->|next batch| RAF
  REP -->|next frame| RAF

  classDef important fill:#fef3c7,stroke:#d97706,color:#92400e;
  class L1,P1 important;
`;

const forceChart = `
flowchart LR
  subgraph FRAME["One logical frame"]
    direction TB
    OU["onUpdate fires ONCE<br/>#40;both live and precompute#41;"]
    DECISION{What kind of<br/>per-frame work?}
    DRAG["Drag<br/>#40;air resistance refactor#41;"]
    FORCE["Applied force<br/>#40;applied-forces refactor#41;"]

    OU --> DECISION
    DECISION --> DRAG
    DECISION --> FORCE

    DRAG --> DRAGOK["body.setLinearDamping(<br/>(k/m)·|v|)<br/>← a body PROPERTY, so it<br/>survives all 8 substeps ✓"]
    FORCE --> FORCEN["userData.appliedForce = F<br/>#40;newtons, one compute site#41;"]
    FORCEN --> PRESTEP["onPreStep(adapter, dt)<br/>fires before EVERY step"]
    PRESTEP --> FORCEOK["body.setAppliedForce(F)<br/>engine integrates it inside<br/>its substeps, like gravity ✓<br/>#40;since 2026-12-09#41;"]
    PRESTEP -.->|"Why not an impulse?<br/>measured 2026-12-09"| IMPBAD["J = F · dt each step: leaks<br/>through static friction on<br/>Rapier core 0.36 #40;0.59 mm/s<br/>creep at half breakaway#41; ✗"]
    PRESTEP -.->|"Why not once per frame?<br/>measured 2026-08-09"| FRAMEBAD["J = F · FIXED_DT into a<br/>1/480 s step: breakaway<br/>collapsed 19.6 N → 6 N ✗"]
  end

  classDef good fill:#dcfce7,stroke:#16a34a,color:#166534;
  classDef bad fill:#fee2e2,stroke:#dc2626,color:#991b1b;
  classDef neutral fill:#fef3c7,stroke:#d97706,color:#92400e;

  class DRAGOK,FORCEOK good;
  class IMPBAD,FRAMEBAD bad;
  class OU,PRESTEP neutral;
`;

function RuntimeLoop() {
  return (
    <DocsLayout
      title="3. Runtime loop"
      subtitle="Three modes (live / precompute / replay), where onUpdate sits in each, and the substep gotcha that shapes how drag and applied force are formulated."
    >
      <p>
        <code>BaseSimulation.tsx</code> is the heartbeat. A <code>requestAnimationFrame</code>{' '}
        loop dispatches to one of three modes. <strong>Live</strong> steps the engine once per
        rendered frame; <strong>precompute</strong> substeps for integration accuracy and
        snapshots every N frames; <strong>replay</strong> reads snapshots without touching the
        engine.
      </p>

      <MermaidDiagram chart={chart} caption="Three modes share the same rAF loop. Yellow = onUpdate hook." />

      <h2>The substep clearing gotcha</h2>
      <p>
        Planck clears accumulated forces after every <code>world.step()</code>. Precompute runs ~8
        substeps per logical frame, but <code>onUpdate</code> fires only once per logical frame
        (at the substep boundary). So a raw <code>applyForce</code> call in <code>onUpdate</code>{' '}
        would reach only the first substep, and the remaining 7 would see no force. (Rapier keeps a
        user force until it is reset; this page used to say both engines clear, which was true of
        Planck only.) This shaped the design of both physics refactors:
      </p>

      <MermaidDiagram chart={forceChart} caption="Why drag is set as damping and applied force is set as a force before every step." />

      <ul>
        <li>
          <strong>Drag (air resistance)</strong> — set as a body property (<code>linearDamping</code>),
          so the engine's substep integrator applies it consistently across all 8 substeps. Per-frame
          formula: <code>damping = (k/m)·|v|</code>.
        </li>
        <li>
          <strong>Applied force (PhET Forces and Motion)</strong> — handed to the engine{' '}
          <strong>as a force</strong>, <code>body.setAppliedForce(F)</code>, from the{' '}
          <code>onPreStep(adapter, dt)</code> hook before every engine step. The engine then
          integrates it inside its own substeps, exactly as it integrates gravity. Each adapter keeps
          the force in its own way: Rapier's user force persists until reset, and the Planck adapter
          re-applies it before each <code>world.step()</code> because Planck clears it.
        </li>
        <li>
          <strong>Why not an impulse any more</strong> (changed 2026-12-09). From 2026-08-09 the force
          went in as an impulse, <code>J = F · dt_of_the_NEXT_STEP</code>. After the Rapier 0.21.0
          upgrade (core 0.36) that impulse leaked through static friction: a box pushed at half its
          breakaway force crept 0.59 mm/s instead of holding. The force path holds to 0.00 mm and
          breaks away at the exact kinetic acceleration. On Planck the two paths are numerically
          identical. Evidence: <code>scripts/engine_upgrade/applied_force_creep.ts</code>.
        </li>
        <li>
          <strong>Do not convert over the logical frame dt</strong> (the 2026-08-09 lesson, still
          true of any impulse). Handing{' '}
          <code>F · FIXED_DT_SECONDS</code> (1/60 s) to a 1/480 s step dumps eight steps' worth of
          tangential impulse into one step's friction budget. Measured 2026-08-09: breakaway
          collapsed to <strong>6 N against a true 19.6 N</strong>, and a crate below threshold crept
          36 mm in 5 s. Per-step delivery restores breakaway to ~3% and the creep to 0.3 mm. This is{' '}
          <em>not</em> a solver-iteration concern — cranking iterations 1 → 32 leaves the wrong
          number unchanged.
        </li>
        <li>
          <code>onUpdate</code> is still strictly once per logical frame — graphs, outputs and the
          finite-difference acceleration all depend on that, so <code>onPreStep</code> is a separate
          lightweight hook rather than a relocation. An earlier revision of this page described the
          hook as "considered and deferred"; it shipped 2026-08-09 once the measurement above
          justified it.
        </li>
      </ul>

      <h2>Replay sidesteps the engine — and that forced a data-pipeline reframe</h2>
      <p>
        Two snapshot formats are at play in this codebase, and the distinction
        matters:
      </p>
      <ul>
        <li>
          <strong>Engine-level <code>WorldSnapshot</code></strong> (<code>src/physics/types.ts</code>)
          — <em>position, velocity, angle, angular velocity</em> per body.
          Used inside <code>BaseSimulation.precompute</code> for batch yielding;
          gets clobbered each batch. Not consumed by replay rendering directly.
        </li>
        <li>
          <strong>JsonSimulation-level <code>Frame[]</code></strong>{' '}
          (<code>frameCacheRef.current.frames</code>) — the actual replay storage.
          Today its <code>FrameBodySnap</code> carries only{' '}
          <code>{`{ id, x, y, angle }`}</code>. <strong>No velocity, no
            acceleration, no forces.</strong> Whatever <code>handleUpdate</code>{' '}
          last wrote to <code>body.userData</code> persists unchanged through
          every replay frame.
        </li>
      </ul>
      <p>
        That bit us as soon as the vector-arrow refactor fixed{' '}
        <code>F_net</code>'s gravity double-count (Phase 1b). The legacy formula
        <code>m · (a_derived + g)</code> had been accidentally serving as a
        replay safety net — the <code>+ g</code> term pulled gravity from{' '}
        <code>drawCtx.gravity</code> (a direct world-level read, not userData), so
        the arrow always rendered something during replay even when{' '}
        <code>a_derived</code> was stale. With the correct{' '}
        <code>F_net = m · a_derived</code>, that safety net is gone: derived
        state must actually exist per replay frame.
      </p>
      <p>
        The first-pass fix was "call <code>onUpdate</code> after replay snapshot
        restore, run the finite-diff there." That doesn't work — the replay path
        doesn't restore velocity to the body either, so the finite-diff would
        compare two stale values. The real fix is architectural:
      </p>
      <p>
        <strong>Phase 1c-rev (shipped 2026-05-15):</strong> extended{' '}
        <code>FrameBodySnap</code> with the kinematic fields (<code>vx, vy, omega,
        ax, ay, alpha</code>), populated during precompute, restored to the body
        during replay. Vector arrow source resolvers now read from the body in any
        mode and see fresh state — because either the engine just stepped it
        (live) or the replay loop just restored it from the recorded Frame
        (replay). Same code path; the body abstraction is mode-agnostic. A
        related runtime-loop fix landed in the same pass: the replay branch of
        the rAF accumulator now advances at most one frame per paint, so
        one-frame-wide events (collision F<sub>net</sub> spikes) can't be
        clobbered by catch-up iterations on rAF hiccups.
      </p>
      <p>
        This generalizes. Every derived quantity a visual layer wants to display
        — kinematic, dynamic (forces), momentum, energy — gets a place in a tiered
        Frame schema, computed during precompute, restored during replay. The
        Frame becomes the sealed deterministic artifact that drives all
        visualization. Replay does no physics calculation, only geometric
        transforms. The full design is in{' '}
        <a href="/docs/recordings-and-cameras">7. Recordings &amp; cameras</a> —
        same architectural shift, plus the recording-library and reference-frame
        camera capabilities it unlocks.
      </p>
      <p>
        <strong>Invariant for anything new the visual layer wants to display:</strong>{' '}
        if it has to be visible in replay, it belongs in the Frame schema for the
        relevant diorama tier. Putting it on <code>userData</code> alone — even
        with a write inside the pre-<code>isReplay</code>-return block — is the
        same bug class. Frames carry; userData doesn't.
      </p>

      <h2>Source files</h2>
      <ul>
        <li>
          <code>Notes_on_Air_Resistance_Refactor.md</code> — the damping-not-force formulation;
          analysis of the substep gotcha
        </li>
        <li>
          <code>Notes_on_Applied_Forces_Refactor.md</code> — the impulse-not-force formulation;
          static-friction demo mode lives here too
        </li>
        <li>
          <code>GIST_Physics_System_Topics.md</code> — &quot;loop-mode semantics&quot; section
          documents the live / precompute / replay invariants
        </li>
      </ul>
    </DocsLayout>
  );
}

export default RuntimeLoop;
