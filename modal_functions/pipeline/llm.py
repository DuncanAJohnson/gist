"""LLM call primitives.

Two backends are supported: SkoleGPT (Gemma 4 since 2026-12; a thinking model,
see `stream_gemma`) and OpenAI Chat Completions.
The wire format on both sides is OpenAI-compatible (`messages` in, streamed
`choices[0].delta.content` out), which is what makes a single dispatcher viable.

Stages should call `call_llm` / `stream_llm`. Those pick the backend from
`PIPELINE_LLM_PROVIDER` (default `openai`) and the model from the call's `model`
arg, falling back to `OPENAI_MODEL` / `SKOLEGPT_MODEL` env vars.
"""

import json
import logging
import os
import time
from typing import AsyncIterator

logger = logging.getLogger(__name__)


def _approx_tokens(messages: list[dict]) -> int:
    """Rough chars/4 estimate so we can log prompt size without pulling a tokenizer."""
    return sum(len(m.get("content", "")) for m in messages) // 4


# ---------- SkoleGPT (Gemma) ----------


def _skolegpt_model() -> str:
    """Model name sent to the gateway. The default is the name FCL's CodeRobots uses.

    The older alias `skolegpt-v3` reaches the same thinking model but the gateway
    will not switch its thinking: `enable_thinking: false` is accepted and has no
    effect, `true` is refused (measured 2026-12-11).
    """
    return os.environ.get("SKOLEGPT_MODEL", "google/gemma-4-26B-A4B-it")


def _skolegpt_thinking() -> bool:
    """SKOLEGPT_ENABLE_THINKING, default off. GIST's stages are structured fills."""
    return os.environ.get("SKOLEGPT_ENABLE_THINKING", "").lower() in ("1", "true", "on", "yes")


async def stream_gemma(
    messages: list[dict],
    *,
    max_tokens: int | None = None,
    temperature: float = 0.7,
    json_mode: bool = False,
) -> AsyncIterator[str]:
    """Stream Gemma's response one content delta at a time.

    Reads SKOLEGPT_API_URL and SKOLEGPT_API_KEY from the environment.
    Raises RuntimeError on misconfiguration or upstream HTTP errors.

    Since FCL moved SkoleGPT to Gemma 4 (2026-12), the model can THINK before
    it answers. Thinking arrives as `delta.reasoning`, not `delta.content`, and
    it counts against `max_tokens`. It is switched by a top-level
    `enable_thinking`, which we always send (SKOLEGPT_ENABLE_THINKING, default
    off). So:
      - with thinking ON, `max_tokens` is sent as the stage's budget PLUS a
        thinking allowance, SKOLEGPT_REASONING_HEADROOM tokens (default 4000),
        so the budget still means "room for the answer". With thinking off the
        budget is sent as it is;
      - a response with no content raises an error that says how much reasoning
        arrived and why the stream ended, instead of yielding an empty string
        for extract_json to trip over.

    `json_mode` asks for `response_format: {"type": "json_object"}`. If the
    gateway refuses that request (HTTP 400), the call is repeated once without
    it. The caller still parses the text itself.

    The gateway DROPS UNKNOWN FIELDS WITHOUT AN ERROR (its accepted fields are
    in https://llm.dbc.dk/openapi.json), so a field that "does nothing" was
    probably never delivered. Check the spec before testing a new one.
    """
    import aiohttp

    api_url = os.environ.get("SKOLEGPT_API_URL")
    api_key = os.environ.get("SKOLEGPT_API_KEY")
    if not api_url or not api_key:
        raise RuntimeError("SKOLEGPT_API_URL and SKOLEGPT_API_KEY must be set")

    thinking = _skolegpt_thinking()
    payload: dict = {
        "messages": [{"role": m["role"], "content": m["content"]} for m in messages],
        "stream": True,
        "model": _skolegpt_model(),
        "temperature": temperature,
        "top_p": 0.95,
        "enable_thinking": thinking,
    }
    if max_tokens is not None:
        headroom = int(os.environ.get("SKOLEGPT_REASONING_HEADROOM", "4000")) if thinking else 0
        payload["max_tokens"] = max_tokens + max(0, headroom)
    if json_mode:
        payload["response_format"] = {"type": "json_object"}

    content_chars = 0
    reasoning_chars = 0
    finish_reason = None

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}",
        "Accept": "text/event-stream",
    }

    async with aiohttp.ClientSession() as session:
        while True:
            async with session.post(api_url, json=payload, headers=headers) as response:
                if response.status >= 400:
                    error_text = await response.text()
                    if response.status == 400 and "response_format" in payload:
                        logger.warning(
                            f"SkoleGPT refused response_format; repeating without it: {error_text[:200]}"
                        )
                        del payload["response_format"]
                        continue
                    logger.warning(
                        f"SkoleGPT API error {response.status}: {error_text[:200]}"
                    )
                    raise RuntimeError(
                        f"SkoleGPT API error {response.status}: {error_text[:200]}"
                    )

                buffer = b""
                async for chunk in response.content.iter_any():
                    buffer += chunk
                    while b"\n" in buffer:
                        line_bytes, buffer = buffer.split(b"\n", 1)
                        line_str = line_bytes.decode("utf-8", errors="ignore").strip()
                        if not line_str or not line_str.startswith("data: "):
                            continue
                        data_str = line_str[6:]
                        if data_str == "[DONE]":
                            break
                        try:
                            data = json.loads(data_str)
                        except json.JSONDecodeError as e:
                            logger.warning(
                                f"SkoleGPT stream: failed to parse JSON {data_str[:100]}: {e}"
                            )
                            continue
                        choices = data.get("choices") or []
                        if not choices:
                            continue
                        choice = choices[0]
                        delta = choice.get("delta") or {}
                        reasoning = delta.get("reasoning") or delta.get("reasoning_content")
                        if reasoning:
                            reasoning_chars += len(reasoning)
                        content = delta.get("content")
                        if content:
                            content_chars += len(content)
                            yield content
                        if choice.get("finish_reason"):
                            finish_reason = choice["finish_reason"]
                            break
                    else:
                        continue
                    break  # [DONE] or a finish_reason: stop reading the stream
            break  # one request is enough unless response_format was refused

    logger.info(
        "skolegpt.stream: content_chars=%d reasoning_chars=%d finish_reason=%s max_tokens=%s "
        "model=%s thinking=%s json_mode=%s",
        content_chars, reasoning_chars, finish_reason, payload.get("max_tokens"),
        payload["model"], thinking, "response_format" in payload,
    )
    if content_chars == 0:
        raise RuntimeError(
            f"SkoleGPT returned no answer text (finish_reason={finish_reason}, "
            f"{reasoning_chars} chars of reasoning, max_tokens={payload.get('max_tokens')}). "
            + (
                "The model spent its whole budget thinking; raise SKOLEGPT_REASONING_HEADROOM."
                if reasoning_chars and finish_reason == "length"
                else "Check the SkoleGPT endpoint."
            )
        )


async def call_gemma(
    messages: list[dict],
    *,
    max_tokens: int | None = None,
    temperature: float = 0.7,
    json_mode: bool = False,
) -> str:
    """Call Gemma and return the full response as a single string."""
    chunks: list[str] = []
    async for token in stream_gemma(
        messages, max_tokens=max_tokens, temperature=temperature, json_mode=json_mode
    ):
        chunks.append(token)
    return "".join(chunks)


# ---------- OpenAI ----------


def _openai_default_model() -> str:
    return os.environ.get("OPENAI_MODEL", "gpt-5-mini")


def _supports_reasoning_effort(model: str) -> bool:
    """gpt-5/o-series accept `reasoning_effort`; gpt-4 and earlier reject it."""
    m = model.lower()
    return m.startswith(("o1", "o3", "o4", "gpt-5"))


def _default_reasoning_effort() -> str | None:
    """Default reasoning effort for OpenAI calls.

    Matters because `max_completion_tokens` is the cap on reasoning + output
    combined. With gpt-5-mini's default reasoning effort, a stage with a
    1500-token budget can spend all 1500 on reasoning and emit zero output.
    `low` keeps reasoning under ~400 tokens for JSON-emission workloads.

    Override via PIPELINE_REASONING_EFFORT (set to "minimal", "low", "medium",
    "high", or "none" to disable).
    """
    val = os.environ.get("PIPELINE_REASONING_EFFORT", "low").lower()
    return None if val in ("none", "off", "") else val


async def call_openai(
    messages: list[dict],
    *,
    max_tokens: int | None = None,
    temperature: float | None = None,
    model: str | None = None,
    reasoning_effort: str | None | object = ...,
) -> str:
    """Call OpenAI Chat Completions and return the full response as a string.

    Reads OPENAI_API_KEY from the environment. `temperature` is omitted from the
    request when None — gpt-5/o-series only accept the default and reject custom
    values. `reasoning_effort` is sent only for models that support it; pass
    None to suppress, omit to use the default (`PIPELINE_REASONING_EFFORT`).
    """
    from openai import AsyncOpenAI

    actual_model = model or _openai_default_model()
    actual_effort = (
        _default_reasoning_effort() if reasoning_effort is ... else reasoning_effort
    )
    client = AsyncOpenAI(api_key=os.environ["OPENAI_API_KEY"])
    kwargs: dict = {
        "model": actual_model,
        "messages": [{"role": m["role"], "content": m["content"]} for m in messages],
    }
    if max_tokens is not None:
        kwargs["max_completion_tokens"] = max_tokens
    if temperature is not None:
        kwargs["temperature"] = temperature
    if actual_effort and _supports_reasoning_effort(actual_model):
        kwargs["reasoning_effort"] = actual_effort

    logger.info(
        "openai.call: model=%s messages=%d approx_in_tokens=%d max_completion_tokens=%s reasoning_effort=%s",
        actual_model,
        len(messages),
        _approx_tokens(messages),
        max_tokens,
        kwargs.get("reasoning_effort"),
    )
    started = time.monotonic()
    try:
        completion = await client.chat.completions.create(**kwargs)
    except Exception:
        logger.exception(
            "openai.call: failed after %.2fs (model=%s)",
            time.monotonic() - started,
            actual_model,
        )
        raise
    elapsed = time.monotonic() - started
    content = completion.choices[0].message.content or ""
    usage = getattr(completion, "usage", None)
    logger.info(
        "openai.call: done in %.2fs model=%s out_chars=%d usage=%s",
        elapsed,
        actual_model,
        len(content),
        getattr(usage, "model_dump", lambda: usage)() if usage else None,
    )
    logger.debug("openai.call: output preview: %s", content[:300])
    return content


async def stream_openai(
    messages: list[dict],
    *,
    max_tokens: int | None = None,
    temperature: float | None = None,
    model: str | None = None,
    reasoning_effort: str | None | object = ...,
) -> AsyncIterator[str]:
    """Stream OpenAI Chat Completions one content delta at a time."""
    from openai import AsyncOpenAI

    actual_model = model or _openai_default_model()
    actual_effort = (
        _default_reasoning_effort() if reasoning_effort is ... else reasoning_effort
    )
    client = AsyncOpenAI(api_key=os.environ["OPENAI_API_KEY"])
    kwargs: dict = {
        "model": actual_model,
        "messages": [{"role": m["role"], "content": m["content"]} for m in messages],
        "stream": True,
    }
    if max_tokens is not None:
        kwargs["max_completion_tokens"] = max_tokens
    if temperature is not None:
        kwargs["temperature"] = temperature
    if actual_effort and _supports_reasoning_effort(actual_model):
        kwargs["reasoning_effort"] = actual_effort

    logger.info(
        "openai.stream: model=%s messages=%d approx_in_tokens=%d reasoning_effort=%s",
        actual_model,
        len(messages),
        _approx_tokens(messages),
        kwargs.get("reasoning_effort"),
    )
    started = time.monotonic()
    chunks_count = 0
    out_chars = 0
    try:
        stream = await client.chat.completions.create(**kwargs)
        async for chunk in stream:
            if not chunk.choices:
                continue
            delta = chunk.choices[0].delta
            if delta and delta.content:
                chunks_count += 1
                out_chars += len(delta.content)
                yield delta.content
    finally:
        logger.info(
            "openai.stream: done in %.2fs model=%s chunks=%d out_chars=%d",
            time.monotonic() - started,
            actual_model,
            chunks_count,
            out_chars,
        )


# ---------- Dispatcher ----------


def _resolve_provider(provider: str | None, model: str | None) -> str:
    """Per-call provider selection.

    Precedence: explicit `provider` arg > `PIPELINE_LLM_PROVIDER` env var > model
    name autodetect (`skolegpt-*` → skolegpt, `gpt-*` / `o*` → openai) > "openai".
    """
    if provider:
        return provider.lower()
    env = os.environ.get("PIPELINE_LLM_PROVIDER")
    if env:
        return env.lower()
    if model:
        m = model.lower()
        if m.startswith("skolegpt"):
            return "skolegpt"
        if m.startswith(("gpt-", "o1", "o3", "o4")):
            return "openai"
    return "openai"


async def call_llm(
    messages: list[dict],
    *,
    max_tokens: int | None = None,
    temperature: float | None = None,
    model: str | None = None,
    reasoning_effort: str | None | object = ...,
    provider: str | None = None,
    json_mode: bool = False,
) -> str:
    """Provider-agnostic non-streaming call.

    Picks backend via `_resolve_provider` (explicit arg > env var > model autodetect).
    `json_mode` is SkoleGPT-only for now; the OpenAI path ignores it.
    """
    backend = _resolve_provider(provider, model)
    logger.info("call_llm: provider=%s model=%s", backend, model)
    if backend == "skolegpt":
        return await call_gemma(
            messages,
            max_tokens=max_tokens,
            temperature=temperature if temperature is not None else 0.7,
            json_mode=json_mode,
        )
    return await call_openai(
        messages,
        max_tokens=max_tokens,
        temperature=temperature,
        model=model,
        reasoning_effort=reasoning_effort,
    )


async def stream_llm(
    messages: list[dict],
    *,
    max_tokens: int | None = None,
    temperature: float | None = None,
    model: str | None = None,
    reasoning_effort: str | None | object = ...,
    provider: str | None = None,
    json_mode: bool = False,
) -> AsyncIterator[str]:
    """Provider-agnostic streaming call. See `call_llm` for selection rules."""
    backend = _resolve_provider(provider, model)
    logger.info("stream_llm: provider=%s model=%s", backend, model)
    if backend == "skolegpt":
        async for token in stream_gemma(
            messages,
            max_tokens=max_tokens,
            temperature=temperature if temperature is not None else 0.7,
            json_mode=json_mode,
        ):
            yield token
        return
    async for token in stream_openai(
        messages,
        max_tokens=max_tokens,
        temperature=temperature,
        model=model,
        reasoning_effort=reasoning_effort,
    ):
        yield token
