"""
Send the BYO-LLM prompt to SkoleGPT as ONE message (2026-12-13, a test tool).

The question: GIST's pipeline asks SkoleGPT (Gemma 4) for a simulation in six
staged calls. Would one call with one self-contained prompt do better? This
sends the prompt in `BYO_LLM_Prompt.md` (the text between its two COPY
markers) through the backend's own SkoleGPT call: same model name, thinking
off, the stages' temperature (0.7) and JSON mode.

It is NOT deployed and nothing calls it. `modal run` starts a temporary app,
uses the `gist-skolegpt-key` secret, and exits. Each run is one LLM call of
about 5,000 tokens in.

Run from the repo root (`gist/`):

    modal run modal_functions/byo_single_prompt.py
    modal run modal_functions/byo_single_prompt.py --n 5
    modal run modal_functions/byo_single_prompt.py --n 5 \
        --task "A ball dropped from 5 meters. Show its speed."

`--task` replaces the request under "## Your task" in the prompt; without it
the file's own task is sent. Each answer is saved as
`byo_runs/<time>_<n>.json` (untracked): paste one into GIST with Create New
Simulation, paste JSON. A summary line per run says what to look at first.

What it cannot tell you: the BYO prompt is much shorter than the production
prompt and carries no schema, so a better result here does not say whether the
single pass or the shorter text made the difference.
"""

import json
import os
import re
import time

import modal

app = modal.App("gist-byo-single-prompt-test")

_current_dir = os.path.dirname(os.path.abspath(__file__))

image = (
    modal.Image.debian_slim()
    .pip_install("openai", "aiohttp")
    .add_local_dir(
        local_path=os.path.join(_current_dir, "pipeline"), remote_path="/root/pipeline"
    )
)

START = "=== COPY FROM HERE ==="
END = "=== COPY TO HERE ==="
TASK_HEADING = "## Your task"
TASK_TAIL = "Output the JSON only, pretty-printed and comment-free."


def build_prompt(markdown: str, task: str) -> str:
    """The text between the COPY markers, with the task swapped if one is given."""
    if START not in markdown or END not in markdown:
        raise SystemExit("BYO_LLM_Prompt.md: the COPY markers were not found")
    prompt = markdown.split(START, 1)[1].split(END, 1)[0].strip()
    if task:
        if TASK_HEADING not in prompt:
            raise SystemExit('BYO_LLM_Prompt.md: no "## Your task" section to replace')
        head = prompt.split(TASK_HEADING, 1)[0]
        prompt = f"{head}{TASK_HEADING}\n\n{task.strip()}\n\n{TASK_TAIL}"
    return prompt


@app.function(
    image=image,
    secrets=[modal.Secret.from_name("gist-skolegpt-key")],
    timeout=300,
)
async def ask_skolegpt(prompt: str, max_tokens: int = 6000) -> dict:
    """One call, through the same `stream_gemma` the pipeline uses."""
    import sys

    sys.path.insert(0, "/root")
    from pipeline.llm import _skolegpt_model, _skolegpt_thinking, stream_gemma

    started = time.time()
    parts: list[str] = []
    async for delta in stream_gemma(
        [{"role": "user", "content": prompt}],
        max_tokens=max_tokens,
        temperature=0.7,
        json_mode=True,
    ):
        parts.append(delta)
    return {
        "content": "".join(parts),
        "seconds": round(time.time() - started, 1),
        "model": _skolegpt_model(),
        "thinking": _skolegpt_thinking(),
    }


def extract_json(text: str):
    """Strip a markdown fence if there is one, then parse. None if it does not parse."""
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        first, last = cleaned.find("{"), cleaned.rfind("}")
        if first == -1 or last <= first:
            return None
        try:
            return json.loads(cleaned[first : last + 1])
        except json.JSONDecodeError:
            return None


def summarize(config) -> str:
    """What to look at first: scale, seating, air, and controls on the environment."""
    if not isinstance(config, dict) or not isinstance(config.get("objects"), list):
        return "NOT A SIMULATION (no objects array)"
    env = config.get("environment") or {}
    ppu = env.get("pixelsPerUnit")
    width = f"{800 / ppu:.0f}" if isinstance(ppu, (int, float)) and ppu > 0 else "?"
    plain = [
        o
        for o in config["objects"]
        if isinstance(o, dict) and not (o.get("ramp") or o.get("bench") or o.get("container"))
    ]
    seated = [f'{o.get("id")} (y {o.get("y")})' for o in plain if o.get("seatOn") == "ground"]
    sizes = ", ".join(
        f'{o.get("id")} {o.get("width")}x{o.get("height")} at y {o.get("y")}' for o in plain
    )
    air = env.get("airResistance")
    env_controls = [
        c.get("property")
        for c in (config.get("controls") or [])
        if isinstance(c, dict) and c.get("targetObj") == "environment"
    ]
    return (
        f"scene {width} {env.get('unit', '?')} wide | objects: {sizes} | "
        f"seated on ground: {seated or 'none'} | "
        f"air: {'on' if isinstance(air, dict) and air.get('enabled') else 'off or absent'} | "
        f"controls on environment: {env_controls or 'none'}"
    )


@app.local_entrypoint()
def main(n: int = 1, task: str = "", prompt_file: str = "", out_dir: str = ""):
    repo_root = os.path.dirname(_current_dir)
    prompt_path = prompt_file or os.path.join(repo_root, "BYO_LLM_Prompt.md")
    out = out_dir or os.path.join(repo_root, "byo_runs")
    os.makedirs(out, exist_ok=True)

    with open(prompt_path, encoding="utf-8") as f:
        prompt = build_prompt(f.read(), task)
    request = prompt.split(TASK_HEADING, 1)[1].replace(TASK_TAIL, "").strip()
    print(f"prompt: {len(prompt)} characters from {prompt_path}")
    print(f"task:   {request[:200]}")

    stamp = time.strftime("%Y-%m-%d_%H%M%S")
    results = list(ask_skolegpt.starmap([(prompt,)] * n))
    for i, result in enumerate(results, start=1):
        config = extract_json(result["content"])
        path = os.path.join(out, f"{stamp}_{i}.json")
        with open(path, "w", encoding="utf-8") as f:
            if config is None:
                f.write(result["content"])
            else:
                json.dump(config, f, indent=2, ensure_ascii=False)
        verdict = "DID NOT PARSE AS JSON" if config is None else summarize(config)
        print(
            f"\nrun {i}: {result['seconds']} s, {result['model']}, "
            f"thinking {'on' if result['thinking'] else 'off'}\n  {verdict}\n  saved: {path}"
        )
