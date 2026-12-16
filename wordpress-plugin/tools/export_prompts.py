"""Export the simulation pipeline's prompt text for the WordPress plugin.

The Modal pipeline (modal_functions/) is the source of truth for every prompt.
The plugin's PHP port (wordpress-plugin/gist/includes/class-gist-pipeline.php)
does not copy them by hand; this script writes them into one JSON file, built
by the very functions the Modal stages call, so both back ends send the same
system prompts:

    python3 wordpress-plugin/tools/export_prompts.py <out.json>

Needs only the standard library (the pipeline imports its HTTP clients lazily).
"""

import json
import os
import sys

sys.dont_write_bytecode = True  # leave no __pycache__ in modal_functions/

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "modal_functions"))

import gist_instructions as gi  # noqa: E402
from sim_pipeline._context import (  # noqa: E402
    SIMULATION_HEIGHT_PX,
    SIMULATION_WIDTH_PX,
    manifest_names_block,
    schema_block,
)
from sim_pipeline.skeleton import DEFAULT_PIXELS_PER_UNIT  # noqa: E402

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
