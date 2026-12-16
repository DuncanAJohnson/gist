/**
 * The AI that writes simulations. The MVP supports one: SkoleGPT (Gemma 4).
 *
 * Both values are sent with every generate and remix request. The backend
 * (`modal_functions/pipeline/llm.py`) picks its SkoleGPT path from them and
 * maps this alias to the full model name it calls.
 */
export const AI_PROVIDER = 'skolegpt';
export const AI_MODEL = 'skolegpt-v3';
