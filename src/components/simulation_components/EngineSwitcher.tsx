import type { PhysicsEngineKind } from '../../physics';
import { ENABLED_ENGINES, EXPERIMENTAL_ENGINES, SHOW_EXPERIMENTAL_ENGINES } from '../../config/engines';

interface EngineSwitcherProps {
  value: PhysicsEngineKind;
  onChange: (v: PhysicsEngineKind) => void;
  disabled: boolean;
}

const ENGINE_LABELS: Record<PhysicsEngineKind, string> = {
  rapier: 'Rapier',
  planck: 'Planck',
  rapier_wbt: 'Rapier + bounce threshold (experimental)',
};

function EngineSwitcher({ value, onChange, disabled }: EngineSwitcherProps) {
  // Experimental engines are hidden, except the one that is running: without
  // that exception the select has no matching option and shows "Rapier".
  const ENGINES = ENABLED_ENGINES
    .filter((e) => SHOW_EXPERIMENTAL_ENGINES || !EXPERIMENTAL_ENGINES.includes(e) || e === value)
    .map((e) => ({ value: e, label: ENGINE_LABELS[e] }));
  // Nothing to switch between if the site admin enabled only one engine.
  if (ENGINES.length <= 1) return null;
  return (
    <div
      className={`inline-flex items-center gap-2 px-2 py-1 rounded-md border border-gray-300 bg-white/70 text-xs text-gray-600 shadow-sm ${disabled ? 'opacity-50' : ''}`}
      title="Swap the physics engine. Reloads the page with ?engine= in the address; remove it to return to the simulation's own engine."
    >
      <span className="font-medium tracking-wide uppercase text-[10px] text-gray-500">Engine</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as PhysicsEngineKind)}
        disabled={disabled}
        className="bg-transparent text-xs text-gray-700 focus:outline-none cursor-pointer disabled:cursor-not-allowed"
      >
        {ENGINES.map((e) => (
          <option key={e.value} value={e.value}>{e.label}</option>
        ))}
      </select>
    </div>
  );
}

export default EngineSwitcher;
