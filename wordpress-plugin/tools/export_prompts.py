"""Export the simulation pipeline's prompt text for the WordPress plugin.

The prompts live in wordpress-plugin/prompts/:
  - gist_instructions.py      the per-stage prompt fragments (edit these)
  - simulation_schema.json    the SimulationConfig JSON Schema, generated from
                              src/schemas/simulation.ts by `npm run generate:schema`
and the SVG list comes from public/renderables/manifest.json.

This script writes them, with the schema and SVG blocks already formatted,
into one JSON file that the PHP pipeline
(wordpress-plugin/gist/includes/class-gist-pipeline.php) reads:

    python3 wordpress-plugin/tools/export_prompts.py <out.json>

Standard library only. `npm run build` runs it.
"""

import json
import os
import sys

sys.dont_write_bytecode = True  # leave no __pycache__ in wordpress-plugin/prompts/

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PROMPTS_DIR = os.path.join(ROOT, "wordpress-plugin", "prompts")
SCHEMA_PATH = os.path.join(PROMPTS_DIR, "simulation_schema.json")
MANIFEST_PATH = os.path.join(ROOT, "public", "renderables", "manifest.json")
sys.path.insert(0, PROMPTS_DIR)

import gist_instructions as gi  # noqa: E402

# The canvas size in src/components/BaseSimulation.tsx. The skeleton stage
# derives pixelsPerUnit from it; DEFAULT_PIXELS_PER_UNIT is the fallback when
# the model's scene_dimension is missing or malformed.
SIMULATION_WIDTH_PX = 800
SIMULATION_HEIGHT_PX = 600
DEFAULT_PIXELS_PER_UNIT = 100.0

FRAGMENTS = [
    "shared_preamble",
    "skeleton_fragment",
    "objects_fill_fragment",
    "controls_fill_fragment",
    "graphs_fill_fragment",
    "outputs_fill_fragment",
    "shared_router_preamble",
    "router_fragment",
    "objects_remix_fragment",
    "controls_remix_fragment",
    "graphs_remix_fragment",
    "outputs_remix_fragment",
]


def schema_block() -> str:
    """The SimulationConfig JSON Schema, formatted for a system prompt."""
    with open(SCHEMA_PATH, encoding="utf-8") as f:
        schema = json.load(f)
    return (
        "## JSON SCHEMA (full SimulationConfig — your output is a slice of this)\n\n"
        "```json\n" + json.dumps(schema, indent=2) + "\n```"
    )


def manifest_names_block() -> str:
    """The approved SVG names with display names, as a compact list.

    Object configs name an entry in their `svg` field; its sprite and collider
    come from the manifest, so the prompt needs only the names.
    """
    with open(MANIFEST_PATH, encoding="utf-8") as f:
        manifest = json.load(f)
    lines = []
    for item in manifest.get("items", []):
        if item.get("status") != "approved":
            continue
        name = item.get("name")
        display = item.get("display_name", name)
        if not name:
            continue
        lines.append(f"- {name} — {display}")
    return (
        "## AVAILABLE SVGs\n\n"
        "Pick the object's `svg` field verbatim from the left-hand identifier. "
        "Do not invent names. Each entry's collider shape and visual sprite "
        "are bundled together — choose by real-world resemblance to the user's "
        "request (e.g. `soccer_ball`, `brick_block`, `boat`).\n\n"
        + "\n".join(lines)
    )


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    out = {name: getattr(gi, name) for name in FRAGMENTS}
    out["schema_block"] = schema_block()
    out["manifest_names_block"] = manifest_names_block()
    out["canvas"] = {
        "width_px": SIMULATION_WIDTH_PX,
        "height_px": SIMULATION_HEIGHT_PX,
        "default_pixels_per_unit": DEFAULT_PIXELS_PER_UNIT,
    }
    with open(sys.argv[1], "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"Prompts:       {os.path.relpath(sys.argv[1], ROOT)} ({len(FRAGMENTS)} fragments + schema + svg list)")


if __name__ == "__main__":
    main()
