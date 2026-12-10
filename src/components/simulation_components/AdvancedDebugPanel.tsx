import { useState, useSyncExternalStore } from 'react';
import type { PhysicsEngineKind } from '../../physics';
import EngineSwitcher from './EngineSwitcher';
import { isRapierFamily } from '../../config/engines';
import {
  subscribeDiagnostics,
  getDiagnosticsSnapshot,
} from '../../lib/diagnosticsBus';

// Seam-diagnostics badge is dev-gated, like the warns it surfaces (the CC2
// producer only fires in dev builds anyway). Same idiom as shapeHelpers for
// reading Vite env without vite/client types.
const DEV = Boolean((import.meta as any).env?.DEV);

export type AirResistanceMode = 'off' | 'quadratic';

interface AdvancedDebugPanelProps {
  engine: PhysicsEngineKind;
  onEngineChange: (engine: PhysicsEngineKind) => void;
  engineDisabled: boolean;
  timestepHz: number;
  onTimestepChange: (hz: number) => void;
  timestepDisabled: boolean;
  solverIterations: number;
  onSolverIterationsChange: (iters: number) => void;
  solverIterationsDisabled: boolean;
  positionIterations: number;
  onPositionIterationsChange: (iters: number) => void;
  positionIterationsDisabled: boolean;
  airResistanceMode: AirResistanceMode;
  onAirResistanceModeChange: (mode: AirResistanceMode) => void;
  airResistanceDisabled: boolean;
  /** DEBUG applied force in Newtons, +X = rightward (Goal-2 Phase 1). */
  debugForceN: number;
  onDebugForceChange: (n: number) => void;
  /** Body id the debug force acts on; '' = none selected. */
  debugForceTargetId: string;
  onDebugForceTargetChange: (id: string) => void;
  /** Dynamic body ids available as force targets. */
  forceTargetOptions: string[];
  debugForceDisabled: boolean;
  showGrid: boolean;
  onShowGridChange: (v: boolean) => void;
  showColliders: boolean;
  onShowCollidersChange: (v: boolean) => void;
  showForces: boolean;
  onShowForcesChange: (v: boolean) => void;
  showLoupe: boolean;
  onShowLoupeChange: (v: boolean) => void;
  /**
   * Persist edits to the database. ON by default, so shipped behavior is
   * unchanged; OFF applies every edit IN PLACE instead, writing no row and
   * leaving the URL where it is. A testing-hygiene control, not a physics one
   * — see JsonSimulation's SAVE_TO_DB_INITIAL.
   */
  saveToDb: boolean;
  onSaveToDbChange: (v: boolean) => void;
  onTweakJSON?: () => void;
  onImportObject?: () => void;
}

const TIMESTEP_OPTIONS = [60, 120, 240, 480, 960, 1920];
const ITER_OPTIONS = [1, 2, 3, 4, 8, 16, 32, 64];
// Signed, spanning two decades. Discrete rather than a slider on purpose: a
// continuous control rewrites the frame-cache key on every drag tick, and the
// two-engine acceptance test needs the SAME force on both engines. ±1/±2 are
// kept because they probe the sub-breakaway band on a light test body.
const FORCE_OPTIONS = [-100, -50, -25, -10, -5, -2, -1, 0, 1, 2, 5, 10, 25, 50, 100];

function IterRow({
  label,
  title,
  value,
  onChange,
  disabled,
}: {
  label: string;
  title: string;
  value: number;
  onChange: (n: number) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-gray-600" title={title}>
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        disabled={disabled}
        title={title}
        className={`px-2 py-1 rounded-md border border-gray-300 bg-white text-xs text-gray-700 focus:outline-none cursor-pointer disabled:cursor-not-allowed ${disabled ? 'opacity-50' : ''}`}
      >
        {ITER_OPTIONS.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </div>
  );
}

function AdvancedDebugPanel({
  engine,
  onEngineChange,
  engineDisabled,
  timestepHz,
  onTimestepChange,
  timestepDisabled,
  solverIterations,
  onSolverIterationsChange,
  solverIterationsDisabled,
  positionIterations,
  onPositionIterationsChange,
  positionIterationsDisabled,
  airResistanceMode,
  onAirResistanceModeChange,
  airResistanceDisabled,
  debugForceN,
  onDebugForceChange,
  debugForceTargetId,
  onDebugForceTargetChange,
  forceTargetOptions,
  debugForceDisabled,
  showGrid,
  onShowGridChange,
  showColliders,
  onShowCollidersChange,
  showForces,
  onShowForcesChange,
  showLoupe,
  onShowLoupeChange,
  saveToDb,
  onSaveToDbChange,
  onTweakJSON,
  onImportObject,
}: AdvancedDebugPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  // Seam diagnostics bus (module-level session store) — subscribe so the
  // amber badge appears the moment a producer reports, without prop plumbing.
  const diagnostics = useSyncExternalStore(
    subscribeDiagnostics,
    getDiagnosticsSnapshot,
  );
  const showDiagnostics = DEV && diagnostics.length > 0;

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        onClick={() => setExpanded((e) => !e)}
        className="px-3 py-1.5 bg-gray-700 text-white rounded-md hover:bg-gray-800 transition-colors text-xs font-medium shadow-sm"
        aria-expanded={expanded}
      >
        Debug Mode {expanded ? '▾' : '▸'}
        {showDiagnostics && (
          <span
            title={`${diagnostics.length} seam diagnostic(s) — expand Debug Mode for details`}
            className="ml-2 inline-flex items-center justify-center min-w-[18px] px-1 py-0.5 rounded-full bg-amber-400 text-amber-950 text-[10px] font-bold leading-none"
          >
            {diagnostics.length}
          </span>
        )}
      </button>
      {expanded && (
        <div className="flex flex-col gap-2 md:gap-3 px-3 py-2 md:px-4 md:py-3 bg-white border border-gray-300 rounded-lg shadow-md text-sm min-w-[200px] md:min-w-[240px]">
          <div className="font-semibold tracking-wide uppercase text-[10px] text-gray-500">
            Advanced Debug
          </div>
          {showDiagnostics && (
            <div className="rounded-md border border-amber-300 bg-amber-50">
              {/* The global base-layer `button` style (index.css: bg-primary
                  text-white, hover:bg-primary-dark) bleeds through any button
                  that doesn't set its own bg — so, per the codebase idiom,
                  pair an explicit bg-* AND hover:bg-* below. Dark amber text
                  reads against both light-amber states. */}
              <button
                onClick={() => setDiagnosticsOpen((o) => !o)}
                aria-expanded={diagnosticsOpen}
                title="Load-time authoring warnings from the gist seams (over-cap colliders, container-expansion drops). Same messages as the console warns."
                className="w-full flex items-center justify-between gap-2 px-2 py-1.5 text-xs font-medium bg-amber-50 text-amber-900 hover:bg-amber-100 rounded-md transition-colors"
              >
                <span>⚠ Diagnostics ({diagnostics.length})</span>
                <span>{diagnosticsOpen ? '▾' : '▸'}</span>
              </button>
              {diagnosticsOpen && (
                <ul className="px-2 pb-2 flex flex-col gap-1.5 max-h-48 max-w-[320px] overflow-y-auto">
                  {diagnostics.map((d) => (
                    <li
                      key={d.key}
                      className="text-[11px] leading-snug text-amber-900 break-words border-t border-amber-200 pt-1.5 first:border-t-0 first:pt-0"
                    >
                      {d.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-gray-600">Engine</span>
            <EngineSwitcher
              value={engine}
              onChange={onEngineChange}
              disabled={engineDisabled}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-gray-600" title="Physics integration step size used during precompute. Does not affect playback speed.">
              Timestep
            </span>
            <select
              value={timestepHz}
              onChange={(e) => onTimestepChange(Number(e.target.value))}
              disabled={timestepDisabled}
              className={`px-2 py-1 rounded-md border border-gray-300 bg-white text-xs text-gray-700 focus:outline-none cursor-pointer disabled:cursor-not-allowed ${timestepDisabled ? 'opacity-50' : ''}`}
            >
              {TIMESTEP_OPTIONS.map((hz) => (
                <option key={hz} value={hz}>
                  {hz} Hz (1/{hz} s)
                </option>
              ))}
            </select>
          </div>
          {isRapierFamily(engine) && (
            <IterRow
              label="Solver iters"
              title="Rapier integrationParameters.numSolverIterations (default 4). Higher = more stable, more CPU."
              value={solverIterations}
              onChange={onSolverIterationsChange}
              disabled={solverIterationsDisabled}
            />
          )}
          {engine === 'planck' && (
            <>
              <IterRow
                label="Velocity iters"
                title="Planck velocityIterations (default 8). Resolves contact and joint velocities."
                value={solverIterations}
                onChange={onSolverIterationsChange}
                disabled={solverIterationsDisabled}
              />
              <IterRow
                label="Position iters"
                title="Planck positionIterations (default 3). Resolves penetration and constraint drift."
                value={positionIterations}
                onChange={onPositionIterationsChange}
                disabled={positionIterationsDisabled}
              />
            </>
          )}
          <div className="flex items-center justify-between gap-3">
            <span
              className="text-xs text-gray-600"
              title="Phase-1 air-resistance toggle. Quadratic mode writes per-frame linearDamping = (k/m)·|v| to mimic mass-dependent v² drag, with k derived from each body's shape."
            >
              Air resistance
            </span>
            <select
              value={airResistanceMode}
              onChange={(e) => onAirResistanceModeChange(e.target.value as AirResistanceMode)}
              disabled={airResistanceDisabled}
              className={`px-2 py-1 rounded-md border border-gray-300 bg-white text-xs text-gray-700 focus:outline-none cursor-pointer disabled:cursor-not-allowed ${airResistanceDisabled ? 'opacity-50' : ''}`}
            >
              <option value="off">Off</option>
              <option value="quadratic">Quadratic (v²)</option>
            </select>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span
              className="text-xs text-gray-600"
              title="DEBUG-ONLY applied force (Newtons, +X = rightward), delivered as an impulse once per engine step — the same cadence gravity uses. Not authorable: no schema field, no LLM prompt. Phase 1 of the applied-forces refactor."
            >
              Applied force
            </span>
            <select
              value={debugForceN}
              onChange={(e) => onDebugForceChange(Number(e.target.value))}
              disabled={debugForceDisabled}
              className={`px-2 py-1 rounded-md border border-gray-300 bg-white text-xs text-gray-700 focus:outline-none cursor-pointer disabled:cursor-not-allowed ${debugForceDisabled ? 'opacity-50' : ''}`}
            >
              {FORCE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n > 0 ? `+${n} N` : `${n} N`}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span
              className="text-xs text-gray-600"
              title="Which dynamic body the applied force pushes. An id dropdown rather than canvas selection: once a sim has run, the bodies have left their authored poses and selection is locked until Reset."
            >
              Force on
            </span>
            <select
              value={debugForceTargetId}
              onChange={(e) => onDebugForceTargetChange(e.target.value)}
              disabled={debugForceDisabled || forceTargetOptions.length === 0}
              className={`px-2 py-1 rounded-md border border-gray-300 bg-white text-xs text-gray-700 focus:outline-none cursor-pointer disabled:cursor-not-allowed max-w-[9rem] truncate ${debugForceDisabled || forceTargetOptions.length === 0 ? 'opacity-50' : ''}`}
            >
              <option value="">(none)</option>
              {forceTargetOptions.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span
              className="text-xs text-gray-600"
              title="Background graph-paper grid with axis labels in the configured unit."
            >
              Show grid
            </span>
            <input
              type="checkbox"
              checked={showGrid}
              onChange={(e) => onShowGridChange(e.target.checked)}
              className="cursor-pointer"
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span
              className="text-xs text-gray-600"
              title="Collider observation overlay: draws each body's engine-truth collider geometry (the decomposed compound, for concave colliders) with per-part colors and vertex counts — red above Planck's silent 12-vertex cap. Also available as ?colliders=1."
            >
              Show colliders
            </span>
            <input
              type="checkbox"
              checked={showColliders}
              onChange={(e) => onShowCollidersChange(e.target.checked)}
              className="cursor-pointer"
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span
              className="text-xs text-gray-600"
              title="Force-vector observation overlay: draws the data-ready FBD force arrows — gravity (m·g), drag (−k·|v|·v, air-resistance mode only), and net (m·a) — on every dynamic body, regardless of its authored showVectors. In a gravity+drag-only scene the three visibly close. Also available as ?forces=1."
            >
              Show force vectors
            </span>
            <input
              type="checkbox"
              checked={showForces}
              onChange={(e) => onShowForcesChange(e.target.checked)}
              className="cursor-pointer"
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span
              className="text-xs text-gray-600"
              title="Force loupe (prototype): for any body whose WHOLE free-body diagram is under the 14 px render floor, draws a lens beside it showing that body as a DOT (particle model) with its force arrows rescaled so weight spans the lens, plus a labelled scale bar. Per-body rescaling made honest rather than silent. PAUSE-ONLY, and live while scrubbing. Also available as ?loupe=1."
            >
              Show force loupe (paused)
            </span>
            <input
              type="checkbox"
              checked={showLoupe}
              onChange={(e) => onShowLoupeChange(e.target.checked)}
              className="cursor-pointer"
            />
          </div>
          <div className="mt-1 border-t border-gray-200 pt-2">
            <div className="flex items-center justify-between gap-3">
              <span
                className="text-xs text-gray-600"
                title="Save edits to the database. ON (the shipped behavior): every edit — AI remix, Tweak JSON, or a direct move/resize — inserts a NEW simulations row and navigates to it, so one test pass leaves one row per iteration. OFF: the edit applies IN PLACE, physics re-precomputes from it, and nothing is written — the URL stays put and a reload discards the edit. Also available as ?nosave=1."
              >
                Save edits to database
              </span>
              <input
                type="checkbox"
                checked={saveToDb}
                onChange={(e) => onSaveToDbChange(e.target.checked)}
                className="cursor-pointer"
              />
            </div>
            {!saveToDb && (
              <p className="mt-1 text-[11px] leading-snug text-amber-700">
                Edits apply in place and are <strong>not</strong> written to the database. A
                reload discards them.
              </p>
            )}
          </div>
          {onTweakJSON && (
            <button
              onClick={onTweakJSON}
              className="px-3 py-1.5 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 transition-colors text-xs font-medium"
            >
              Tweak Simulation JSON
            </button>
          )}
          {onImportObject && (
            <button
              onClick={onImportObject}
              title="Load an SVG-generator export (zip or .svg + manifest .json) and drop it into this sim as a test object. Session-only."
              className="px-3 py-1.5 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 transition-colors text-xs font-medium"
            >
              Import Object
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default AdvancedDebugPanel;
